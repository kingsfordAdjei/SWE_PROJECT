const http = require('http');
const fs = require('fs');
const path = require('path');

const port = process.env.PORT || 3000;
const publicDir = path.join(__dirname, 'public');

const staticFiles = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/styles.css': ['styles.css', 'text/css; charset=utf-8'],
  '/app.js': ['app.js', 'application/javascript; charset=utf-8']
};

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let text = '';
    req.on('data', (chunk) => { text += chunk; });
    req.on('end', () => resolve(text));
    req.on('error', reject);
  });
}

async function readJson(req) {
  try { return JSON.parse((await readBody(req)) || '{}'); } catch { return null; }
}

function supabaseConfig() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return { base: url.replace(/\/$/, ''), key };
}

function publishableKey() {
  return process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_SECRET_KEY;
}

async function callApi(base, route, options = {}, headers = {}) {
  const res = await fetch(base + route, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...headers, ...(options.headers || {}) }
  });
  const text = await res.text();
  let body;
  try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text }; }
  return { status: res.status, body };
}

async function sbRest(route, options = {}) {
  const cfg = supabaseConfig();
  if (!cfg) throw new Error('Supabase env vars missing');
  return callApi(cfg.base, route, options, {
    apikey: cfg.key,
    Authorization: 'Bearer ' + cfg.key
  });
}

async function sbAuth(route, options = {}) {
  const cfg = supabaseConfig();
  if (!cfg) throw new Error('Supabase env vars missing');
  return callApi(cfg.base, route, options, { apikey: publishableKey() });
}

function bearerToken(req) {
  const header = req.headers.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7).trim() : null;
}

async function requireUser(req, res) {
  const token = bearerToken(req);
  if (!token) { sendJson(res, 401, { error: 'Please sign in first' }); return null; }
  try {
    const r = await sbAuth('/auth/v1/user', { headers: { Authorization: 'Bearer ' + token } });
    if (r.status !== 200 || !r.body || !r.body.id) {
      sendJson(res, 401, { error: 'Session expired — please sign in again' });
      return null;
    }
    return r.body;
  } catch {
    sendJson(res, 502, { error: 'Could not verify session' });
    return null;
  }
}

function describeDbError(r) {
  if (r.status === 404 || (r.body && r.body.code === '42P01')) {
    return { tableReady: false, hint: 'Run supabase/schema_store.sql in your Supabase project.' };
  }
  return null;
}

async function handleProducts(req, res) {
  try {
    const r = await sbRest('/rest/v1/products?select=id,name,category,description,price,stock&order=created_at.desc');
    const missing = describeDbError(r);
    if (missing) return sendJson(res, 200, { products: [], ...missing });
    if (r.status >= 400) return sendJson(res, 502, { error: 'Could not load products', detail: r.body });
    return sendJson(res, 200, { products: Array.isArray(r.body) ? r.body : [], tableReady: true });
  } catch (e) {
    const cause = e && e.cause ? e.cause : {};
    return sendJson(res, 502, { error: String(e), code: cause.code || null, reason: cause.message || null });
  }
}

async function handleAuth(req, res, action) {
  const body = await readJson(req);
  if (!body || typeof body.email !== 'string' || typeof body.password !== 'string' ||
      !body.email.includes('@') || body.password.length < 6) {
    return sendJson(res, 400, { error: 'Valid email and password (6+ characters) required' });
  }

  const route = action === 'signup' ? '/auth/v1/signup' : '/auth/v1/token?grant_type=password';
  try {
    const r = await sbAuth(route, { method: 'POST', body: JSON.stringify({ email: body.email.trim(), password: body.password }) });
    if (r.status >= 400) {
      return sendJson(res, r.status, { error: (r.body && (r.body.msg || r.body.message)) || 'Authentication failed' });
    }
    return sendJson(res, 200, {
      user: r.body.user || null,
      access_token: r.body.access_token || null,
      needsConfirmation: !r.body.access_token
    });
  } catch (e) {
    return sendJson(res, 502, { error: String(e) });
  }
}

async function handleCheckout(req, res) {
  const user = await requireUser(req, res);
  if (!user) return;

  const body = await readJson(req);
  if (!body || !Array.isArray(body.items) || body.items.length === 0 || body.items.length > 50) {
    return sendJson(res, 400, { error: 'Cart is empty or invalid' });
  }
  const customer = body.customer || {};
  if (!customer.name || !customer.phone || !customer.address) {
    return sendJson(res, 400, { error: 'Delivery name, phone, and address are required' });
  }

  try {
    const catalog = await sbRest('/rest/v1/products?select=id,name,price,stock');
    if (catalog.status >= 400 || !Array.isArray(catalog.body)) {
      return sendJson(res, 502, { error: 'Could not load catalog for checkout' });
    }
    const byId = new Map(catalog.body.map((p) => [p.id, p]));
    const orderItems = [];
    let total = 0;

    for (const entry of body.items) {
      const qty = Number(entry.quantity);
      const product = byId.get(entry.productId);
      if (!product || !Number.isInteger(qty) || qty < 1 || qty > 20) {
        return sendJson(res, 400, { error: 'Invalid item in cart' });
      }
      if (product.stock < qty) {
        return sendJson(res, 400, { error: `Only ${product.stock} left of ${product.name}` });
      }
      const unitPrice = Number(product.price);
      total += unitPrice * qty;
      orderItems.push({
        product_id: product.id,
        name: product.name,
        unit_price: unitPrice,
        quantity: qty
      });
    }
    total = Math.round(total * 100) / 100;

    const paymentRef = 'DEMO-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const orderInsert = await sbRest('/rest/v1/orders', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        user_id: user.id,
        total,
        status: 'confirmed',
        payment_status: 'paid_demo',
        payment_ref: paymentRef,
        payment_method: body.paymentMethod || 'card',
        customer_name: String(customer.name).slice(0, 120),
        customer_phone: String(customer.phone).slice(0, 40),
        customer_address: String(customer.address).slice(0, 300)
      })
    });
    if (orderInsert.status >= 400 || !Array.isArray(orderInsert.body) || !orderInsert.body[0]) {
      return sendJson(res, 502, { error: 'Could not create order', detail: orderInsert.body });
    }
    const order = orderInsert.body[0];

    const itemsInsert = await sbRest('/rest/v1/order_items', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(orderItems.map((it) => ({ ...it, order_id: order.id })))
    });
    if (itemsInsert.status >= 400) {
      return sendJson(res, 502, { error: 'Could not save order items', detail: itemsInsert.body });
    }

    for (const it of orderItems) {
      const product = byId.get(it.product_id);
      await sbRest(`/rest/v1/products?id=eq.${encodeURIComponent(it.product_id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ stock: Math.max(0, Number(product.stock) - it.quantity) })
      });
    }

    return sendJson(res, 201, { order, items: itemsInsert.body });
  } catch (e) {
    return sendJson(res, 502, { error: String(e) });
  }
}

async function handleOrders(req, res) {
  const user = await requireUser(req, res);
  if (!user) return;
  try {
    const r = await sbRest(
      `/rest/v1/orders?select=id,total,status,payment_status,payment_ref,payment_method,customer_name,customer_address,created_at,order_items(id,name,unit_price,quantity)&user_id=eq.${encodeURIComponent(user.id)}&order=created_at.desc`
    );
    if (r.status >= 400) return sendJson(res, 502, { error: 'Could not load orders', detail: r.body });
    return sendJson(res, 200, { orders: Array.isArray(r.body) ? r.body : [] });
  } catch (e) {
    return sendJson(res, 502, { error: String(e) });
  }
}

async function handleApiItems(req, res, url) {
  if (req.method === 'GET') {
    const r = await sbRest('/rest/v1/swe_items?select=id,title,created_at&order=created_at.desc');
    const missing = describeDbError(r);
    if (missing) return sendJson(res, 200, { items: [], ...missing });
    if (r.status >= 400) return sendJson(res, 502, { error: 'Supabase error', detail: r.body });
    return sendJson(res, 200, { items: Array.isArray(r.body) ? r.body : [], tableReady: true });
  }
  if (req.method === 'POST') {
    const body = await readJson(req);
    const title = body && typeof body.title === 'string' ? body.title.trim() : '';
    if (!title || title.length > 200) return sendJson(res, 400, { error: 'title must be 1-200 characters' });
    const r = await sbRest('/rest/v1/swe_items', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ title })
    });
    if (r.status >= 400) return sendJson(res, 502, { error: 'Supabase insert failed', detail: r.body });
    return sendJson(res, 201, { item: Array.isArray(r.body) ? r.body[0] : r.body });
  }
  return sendJson(res, 405, { error: 'Method not allowed' });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const pathname = url.pathname;

    if (staticFiles[pathname]) {
      const [file, type] = staticFiles[pathname];
      fs.readFile(path.join(publicDir, file), (err, data) => {
        if (err) return sendJson(res, 500, { error: 'Failed to load static file' });
        res.writeHead(200, { 'Content-Type': type });
        res.end(data);
      });
      return;
    }

    if (pathname === '/health') return sendJson(res, 200, { status: 'ok', service: 'SWE_PROJECT' });

    if (pathname === '/status') {
      return sendJson(res, 200, {
        status: 'ok',
        service: 'Kingsford Homes & Beddings',
        github: 'https://github.com/kingsfordAdjei/SWE_PROJECT',
        render: 'https://swe-project-1rpx.onrender.com',
        supabaseUrl: process.env.SUPABASE_URL || null,
        supabaseConfigured: Boolean(supabaseConfig()),
        paymentMode: 'demo'
      });
    }

    if (pathname === '/supabase') {
      const cfg = supabaseConfig();
      if (!cfg) return sendJson(res, 500, { status: 'error', error: 'Supabase env vars missing' });
      try {
        const r = await sbRest('/rest/v1/');
        return sendJson(res, 200, { status: 'ok', supabase: 'connected', http: r.status });
      } catch (e) {
        const cause = e && e.cause ? e.cause : {};
        return sendJson(res, 502, { status: 'error', error: String(e), code: cause.code || null, reason: cause.message || null });
      }
    }

    if (pathname === '/api/products' && req.method === 'GET') return handleProducts(req, res);
    if (pathname === '/api/auth/signup' && req.method === 'POST') return handleAuth(req, res, 'signup');
    if (pathname === '/api/auth/login' && req.method === 'POST') return handleAuth(req, res, 'login');
    if (pathname === '/api/auth/me' && req.method === 'GET') {
      const user = await requireUser(req, res);
      if (user) return sendJson(res, 200, { user: { id: user.id, email: user.email } });
      return;
    }
    if (pathname === '/api/checkout' && req.method === 'POST') return handleCheckout(req, res);
    if (pathname === '/api/orders' && req.method === 'GET') return handleOrders(req, res);
    if (pathname === '/api/items') return handleApiItems(req, res, url);

    return sendJson(res, 404, { error: 'Not found' });
  } catch (e) {
    return sendJson(res, 500, { error: 'Unexpected server error' });
  }
});

server.listen(port, '0.0.0.0', () => {
  console.log(`Kingsford Homes & Beddings listening on port ${port}`);
});
