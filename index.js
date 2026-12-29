const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const port = process.env.PORT || 3000;
const publicDir = path.join(__dirname, 'public');
const PAYSTACK_API = 'https://api.paystack.co';
const FREE_DELIVERY_FROM = 500;
const DELIVERY_FEE = 25;

const staticFiles = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/styles.css': ['styles.css', 'text/css; charset=utf-8'],
  '/app.js': ['app.js', 'application/javascript; charset=utf-8'],
  '/reset-password.html': ['reset-password.html', 'text/html; charset=utf-8']
};

// Shown when the Supabase products table has not been created yet, so the store
// is still browsable. Once schema_store.sql is run, the database catalog takes over.
const FALLBACK_PRODUCTS = [
  { id: '11111111-1111-4111-8111-111111111101', name: 'Egyptian Cotton Duvet Set', category: 'Bedding', description: '600-thread-count cotton duvet cover with two pillowcases in warm ivory.', price: 420, stock: 25, sizes: 'Double,Queen,King', colors: 'Ivory,Sand', image_url: '/images/duvet.jpg' },
  { id: '11111111-1111-4111-8111-111111111102', name: 'Linen Duvet Cover', category: 'Bedding', description: 'Breathable stonewashed linen for cool, effortless nights.', price: 380, stock: 18, sizes: 'Double,Queen,King', colors: 'Oat,Clay', image_url: '/images/linen.jpg' },
  { id: '11111111-1111-4111-8111-111111111103', name: 'Flannel Sheet Set', category: 'Bedding', description: 'Brushed cotton flannel sheets that keep you cosy all winter.', price: 240, stock: 30, sizes: 'Single,Double,Queen', colors: 'Cream,Taupe', image_url: '/images/bedroom.jpg' },
  { id: '11111111-1111-4111-8111-111111111113', name: 'Duvet Set', category: 'Bedding', description: 'Three-piece duvet set with matching pillowcases, stitched for lasting softness.', price: 390, stock: 28, sizes: 'Double,Queen,King', colors: 'Ivory,Sand,Clay', image_url: '/images/duvet.jpg' },
  { id: '11111111-1111-4111-8111-111111111111', name: 'Bedsheets', category: 'Bedsheets', description: 'Breathable sateen bedsheets with a smooth, lustrous finish and deep fitted pockets.', price: 210, stock: 40, sizes: 'Single,Double,Queen,King', colors: 'Ivory,Sage,Blush,Sand', image_url: '/images/bedsheets.jpg' },
  { id: '11111111-1111-4111-8111-111111111112', name: 'Plain Bedsheets', category: 'Bedsheets', description: 'Minimalist plain cotton bedsheets â€” crisp, cool and effortless for everyday sleep.', price: 180, stock: 45, sizes: 'Single,Double,Queen,King', colors: 'White,Oat,Stone,Ivory', image_url: '/images/plain-bedsheets.jpg' },
  { id: '11111111-1111-4111-8111-111111111104', name: 'Memory Foam Pillow (Pair)', category: 'Pillows', description: 'Contouring memory foam with a removable washable bamboo cover.', price: 260, stock: 22, sizes: 'Standard,King', colors: 'White', image_url: '/images/pillows.jpg' },
  { id: '11111111-1111-4111-8111-111111111105', name: 'Goose Down Pillow', category: 'Pillows', description: 'Plush, hotel-style loft with a soft cotton shell.', price: 310, stock: 14, sizes: 'Standard,King', colors: 'White', image_url: '/images/hero.jpg' },
  { id: '11111111-1111-4111-8111-111111111106', name: 'Waffle Bath Towel Set', category: 'Bath', description: 'Four quick-drying waffle-weave towels in oatmeal.', price: 190, stock: 26, sizes: 'One Size', colors: 'Oatmeal,Stone', image_url: '/images/bath.jpg' },
  { id: '11111111-1111-4111-8111-111111111107', name: 'Cotton Bathrobe', category: 'Bath', description: 'Soft terry robe with a tie belt and roomy pockets.', price: 220, stock: 15, sizes: 'S,M,L,XL', colors: 'Ivory,Charcoal', image_url: '/images/towels.jpg' },
  { id: '11111111-1111-4111-8111-111111111108', name: 'Chunky Knit Throw', category: 'Throws', description: 'Hand-finished woven throw for the foot of the bed or sofa.', price: 280, stock: 20, sizes: 'One Size', colors: 'Caramel,Cream', image_url: '/images/throws.jpg' },
  { id: '11111111-1111-4111-8111-111111111109', name: 'Weighted Blanket 7kg', category: 'Throws', description: 'Evenly distributed glass beads for a calming, cosy feel.', price: 450, stock: 12, sizes: 'Single,Double', colors: 'Grey,Sand', image_url: '/images/knit.jpg' },
  { id: '11111111-1111-4111-8111-111111111110', name: 'Hybrid Pocket Spring Mattress', category: 'Mattress', description: 'Medium-firm support with individually wrapped springs and a pillow top.', price: 1850, stock: 8, sizes: 'Double,Queen,King', colors: 'White', image_url: '/images/mattress.jpg' },
  { id: '11111111-1111-4111-8111-111111111114', name: 'Sleep Wear', category: 'Sleepwear', description: 'Feather-soft cotton sleepwear set with a relaxed fit for cool, restful nights.', price: 165, stock: 30, sizes: 'S,M,L,XL', colors: 'Blush,Ivory,Sage', image_url: '/images/sleepwear.jpg' },
  { id: '11111111-1111-4111-8111-111111111115', name: 'Comfy Wear', category: 'Comfy Wear', description: 'Cosy brushed-knit loungewear for slow mornings and relaxed evenings at home.', price: 195, stock: 25, sizes: 'S,M,L,XL', colors: 'Oatmeal,Caramel,Stone', image_url: '/images/comfywear.jpg' }
];

// Until schema_store.sql is applied, demo checkouts and orders are kept in memory
// so the full shopping flow works even without the database tables.
const demoStock = new Map();
const demoOrders = new Map();

function fallbackProducts() {
  return FALLBACK_PRODUCTS.map((p) => ({ ...p, stock: demoStock.has(p.id) ? demoStock.get(p.id) : p.stock }));
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function redirect(res, location) {
  res.writeHead(302, { Location: location });
  res.end();
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let text = '';
    req.on('data', (chunk) => {
      text += chunk;
      if (text.length > 1_000_000) reject(new Error('Body too large'));
    });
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

function paystackSecret() {
  return (process.env.PAYSTACK_SECRET_KEY || '').trim();
}

function paystackConfigured() {
  return Boolean(paystackSecret());
}

function adminEmails() {
  return (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

function isAdmin(user) {
  if (!user || !user.email) return false;
  return adminEmails().includes(user.email.toLowerCase());
}

function publicBaseUrl(req) {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, '');
  const proto = (req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
  return `${proto}://${req.headers.host}`;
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

async function sbAdmin(route, options = {}) {
  const url = process.env.SUPABASE_URL;
  const secret = (process.env.SUPABASE_SECRET_KEY || '').trim();
  if (!url || !secret) throw new Error('Supabase admin key missing');
  return callApi(url.replace(/\/$/, ''), route, options, {
    apikey: secret,
    Authorization: 'Bearer ' + secret
  });
}

async function paystack(route, options = {}) {
  return callApi(PAYSTACK_API, route, options, {
    Authorization: 'Bearer ' + paystackSecret()
  });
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
      sendJson(res, 401, { error: 'Session expired â€” please sign in again' });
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

function paymentReference() {
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `KHB-${Date.now().toString(36).toUpperCase()}-${rand}`;
}

function normalizePhone(phone) {
  return String(phone || '').replace(/[\s\-()]/g, '');
}

function validGhanaPhone(phone) {
  return /^(?:\+?233|0)\d{9}$/.test(normalizePhone(phone));
}

async function validateCart(items, rowsOverride = null) {
  let rows = rowsOverride;
  let demoCatalog = false;
  if (!rows) {
    const catalog = await sbRest('/rest/v1/products?select=id,name,price,stock');
    const missing = describeDbError(catalog);
    if (missing) {
      rows = fallbackProducts();
      demoCatalog = true;
    } else if (catalog.status >= 400 || !Array.isArray(catalog.body)) {
      return null;
    } else {
      rows = catalog.body;
    }
  }
  const byId = new Map(rows.map((p) => [p.id, p]));
  const orderItems = [];
  let subtotal = 0;

  for (const entry of items) {
    const qty = Number(entry.quantity);
    const product = byId.get(entry.productId);
    if (!product || !Number.isInteger(qty) || qty < 1 || qty > 20) {
      return { error: 'Invalid item in cart' };
    }
    if (Number(product.stock) < qty) {
      return { error: `Only ${product.stock} left of ${product.name}` };
    }
    const unitPrice = Number(product.price);
    subtotal += unitPrice * qty;
    orderItems.push({
      product_id: product.id,
      name: product.name,
      unit_price: unitPrice,
      quantity: qty,
      size: entry.size ? String(entry.size).slice(0, 40) : '',
      color: entry.color ? String(entry.color).slice(0, 40) : '',
      stock: Number(product.stock)
    });
  }
  subtotal = Math.round(subtotal * 100) / 100;
  const deliveryFee = subtotal >= FREE_DELIVERY_FROM ? 0 : DELIVERY_FEE;
  const total = Math.round((subtotal + deliveryFee) * 100) / 100;
  return { orderItems, subtotal, deliveryFee, total, demoCatalog };
}

async function insertOrderItems(orderId, orderItems) {
  return sbRest('/rest/v1/order_items', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify(orderItems.map((it) => ({
      order_id: orderId,
      product_id: it.product_id,
      name: it.name,
      unit_price: it.unit_price,
      quantity: it.quantity,
      size: it.size,
      color: it.color
    })))
  });
}

async function decrementStock(orderItems) {
  for (const it of orderItems) {
    await sbRest(`/rest/v1/products?id=eq.${encodeURIComponent(it.product_id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ stock: Math.max(0, it.stock - it.quantity) })
    });
  }
}

async function finalizePaidOrder(reference, paidAmountPesewas) {
  const ref = encodeURIComponent(reference);
  const lookup = await sbRest(`/rest/v1/orders?select=id,total,payment_status&payment_ref=eq.${ref}`);
  if (lookup.status >= 400 || !Array.isArray(lookup.body) || !lookup.body[0]) {
    return { ok: false, error: 'Order not found for reference' };
  }
  const order = lookup.body[0];
  const expectedPesewas = Math.round(Number(order.total) * 100);
  if (paidAmountPesewas != null && Number(paidAmountPesewas) !== expectedPesewas) {
    await sbRest(`/rest/v1/orders?id=eq.${encodeURIComponent(order.id)}&payment_status=eq.pending`, {
      method: 'PATCH',
      body: JSON.stringify({ payment_status: 'failed', status: 'cancelled' })
    });
    return { ok: false, error: 'Payment amount does not match order total' };
  }

  // Conditional claim makes webhook + callback + retries idempotent.
  const claim = await sbRest(`/rest/v1/orders?id=eq.${encodeURIComponent(order.id)}&payment_status=eq.pending`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ status: 'confirmed', payment_status: 'paid' })
  });
  if (claim.status >= 400) return { ok: false, error: 'Could not confirm order' };
  if (!Array.isArray(claim.body) || !claim.body.length) return { ok: true, alreadyFinalized: true, order };

  await sbRest('/rest/v1/payments', {
    method: 'POST',
    body: JSON.stringify({
      order_id: order.id,
      gateway: 'paystack',
      amount: Number(order.total),
      currency: 'GHS',
      status: 'paid',
      gateway_ref: reference,
      verified_at: new Date().toISOString()
    })
  });

  const items = await sbRest(`/rest/v1/order_items?select=product_id,quantity&order_id=eq.${encodeURIComponent(order.id)}`);
  const productStock = await sbRest('/rest/v1/products?select=id,stock');
  if (Array.isArray(items.body) && Array.isArray(productStock.body)) {
    const stockById = new Map(productStock.body.map((p) => [p.id, Number(p.stock)]));
    const toDecrement = items.body
      .filter((it) => it.product_id && stockById.has(it.product_id))
      .map((it) => ({
        product_id: it.product_id,
        quantity: Number(it.quantity),
        stock: stockById.get(it.product_id)
      }));
    await decrementStock(toDecrement);
  }
  return { ok: true, order };
}

async function handleProducts(req, res) {
  try {
    const r = await sbRest('/rest/v1/products?select=id,name,category,description,price,stock,sizes,colors,image_url&order=created_at.desc');
    const missing = describeDbError(r);
    if (missing) return sendJson(res, 200, { products: fallbackProducts(), ...missing });
    if (r.status >= 400) return sendJson(res, 502, { error: 'Could not load products', detail: r.body });
    return sendJson(res, 200, { products: Array.isArray(r.body) ? r.body : [], tableReady: true });
  } catch (e) {
    const cause = e && e.cause ? e.cause : {};
    return sendJson(res, 502, { error: String(e), code: cause.code || null, reason: cause.message || null });
  }
}

function supabaseMessage(body) {
  return (body && (body.msg || body.message || body.error_description || body.error)) || '';
}

function friendlyAuthError(body, fallback) {
  const raw = (supabaseMessage(body) + ' ' + (body && body.error_code ? body.error_code : '')).toLowerCase();
  if (raw.includes('email not confirmed') || raw.includes('not confirmed')) {
    return 'Your email is not confirmed yet. Use "Resend confirmation email" below, then sign in.';
  }
  if (raw.includes('already confirmed')) {
    return 'Your email is already confirmed. You can sign in now.';
  }
  if (raw.includes('already been registered') || raw.includes('already registered') || raw.includes('already exists') || raw.includes('email_exists') || raw.includes('duplicate')) {
    return 'An account with this email already exists. Switch to Sign in instead.';
  }
  if (raw.includes('invalid login credentials') || raw.includes('invalid credentials')) {
    return 'Incorrect email or password. Check your details or create an account.';
  }
  if (raw.includes('is invalid')) {
    return 'That email address canâ€™t receive mail. Use a valid email such as Gmail or Outlook.';
  }
  if (raw.includes('password')) {
    return 'Password must be at least 6 characters.';
  }
  if (raw.includes('rate limit') || raw.includes('too many')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  return supabaseMessage(body) || fallback;
}

function validEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && !/\s/.test(email);
}

async function signInWithPassword(email, password) {
  return sbAuth('/auth/v1/token?grant_type=password', {
    method: 'POST',
    body: JSON.stringify({ email, password })
  });
}

async function handleAuth(req, res, action) {
  const body = await readJson(req);

  if (action === 'refresh') {
    const refreshToken = body && typeof body.refresh_token === 'string' ? body.refresh_token.trim() : '';
    if (!refreshToken) return sendJson(res, 400, { error: 'Refresh token required' });
    try {
      const r = await sbAuth('/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        body: JSON.stringify({ refresh_token: refreshToken })
      });
      if (r.status >= 400 || !r.body?.access_token) {
        return sendJson(res, 401, { error: 'Session expired â€” please sign in again' });
      }
      return sendJson(res, 200, {
        access_token: r.body.access_token,
        refresh_token: r.body.refresh_token || refreshToken,
        user: r.body.user || null
      });
    } catch (e) {
      return sendJson(res, 502, { error: 'Could not refresh session' });
    }
  }

  if (!body || typeof body.email !== 'string' || !validEmail(body.email.trim())) {
    return sendJson(res, 400, { error: 'Please enter a valid email address' });
  }
  const email = body.email.trim().toLowerCase();

  if (action === 'resend') {
    try {
      const r = await sbAuth('/auth/v1/resend', {
        method: 'POST',
        body: JSON.stringify({ type: 'signup', email })
      });
      if (r.status >= 400) {
        return sendJson(res, r.status, { error: friendlyAuthError(r.body, 'Could not resend confirmation email') });
      }
      return sendJson(res, 200, { sent: true });
    } catch {
      return sendJson(res, 502, { error: 'Could not resend confirmation email' });
    }
  }

  if (action === 'recover') {
    try {
      const r = await sbAuth('/auth/v1/recover', {
        method: 'POST',
        body: JSON.stringify({ email })
      });
      if (r.status >= 400) {
        return sendJson(res, r.status, { error: friendlyAuthError(r.body, 'Could not send reset email') });
      }
      return sendJson(res, 200, { sent: true });
    } catch {
      return sendJson(res, 502, { error: 'Could not send reset email' });
    }
  }

  if (action === 'password') {
    const user = await requireUser(req, res);
    if (!user) return;
    if (typeof body.password !== 'string' || body.password.length < 6) {
      return sendJson(res, 400, { error: 'Password must be at least 6 characters' });
    }
    const token = bearerToken(req);
    const r = await sbAuth('/auth/v1/user', {
      method: 'PUT',
      headers: { Authorization: 'Bearer ' + token },
      body: JSON.stringify({ password: body.password })
    });
    if (r.status >= 400) return sendJson(res, r.status, { error: friendlyAuthError(r.body, 'Could not update password') });
    return sendJson(res, 200, { updated: true });
  }

  if (typeof body.password !== 'string' || body.password.length < 6) {
    return sendJson(res, 400, { error: 'Password must be at least 6 characters' });
  }

  try {
    if (action === 'signup') {
      // Create the account immediately with a confirmed email when the server has
      // the Supabase secret key, so customers can sign in without waiting on
      // Supabase's rate-limited built-in confirmation email.
      if ((process.env.SUPABASE_SECRET_KEY || '').trim()) {
        const created = await sbAdmin('/auth/v1/admin/users', {
          method: 'POST',
          body: JSON.stringify({ email, password: body.password, email_confirm: true })
        });
        if (created.status >= 200 && created.status < 300 && created.body?.id) {
          const session = await signInWithPassword(email, body.password);
          if (session.status === 200 && session.body?.access_token) {
            return sendJson(res, 200, {
              user: session.body.user || created.body,
              access_token: session.body.access_token,
              refresh_token: session.body.refresh_token || ''
            });
          }
          return sendJson(res, 200, { user: created.body, needsConfirmation: true });
        }
        const msg = (supabaseMessage(created.body) + ' ' + (created.body && created.body.error_code ? created.body.error_code : '')).toLowerCase();
        if (msg.includes('already been registered') || msg.includes('already registered') || msg.includes('already exists') || msg.includes('email_exists') || msg.includes('duplicate')) {
          return sendJson(res, 409, { error: friendlyAuthError(created.body, 'Account already exists') });
        }
        if (created.status !== 401 && created.status !== 403) {
          return sendJson(res, created.status >= 400 ? created.status : 502, {
            error: friendlyAuthError(created.body, 'Could not create account')
          });
        }
      }

      const r = await sbAuth('/auth/v1/signup', {
        method: 'POST',
        body: JSON.stringify({ email, password: body.password })
      });
      if (r.status >= 400) {
        return sendJson(res, r.status, { error: friendlyAuthError(r.body, 'Could not create account') });
      }
      return sendJson(res, 200, {
        user: r.body.user || null,
        access_token: r.body.access_token || null,
        refresh_token: r.body.refresh_token || '',
        needsConfirmation: !r.body.access_token
      });
    }

    const r = await signInWithPassword(email, body.password);
    if (r.status >= 400) {
      const needsConfirmation = supabaseMessage(r.body).toLowerCase().includes('not confirmed');
      return sendJson(res, r.status, {
        error: friendlyAuthError(r.body, 'Could not sign in'),
        needsConfirmation
      });
    }
    return sendJson(res, 200, {
      user: r.body.user || null,
      access_token: r.body.access_token || null,
      refresh_token: r.body.refresh_token || ''
    });
  } catch (e) {
    return sendJson(res, 502, { error: 'Authentication service unavailable. Please try again.' });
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
  if (!customer.name || String(customer.name).trim().length < 2 || !customer.address || String(customer.address).trim().length < 8) {
    return sendJson(res, 400, { error: 'Delivery name and full address are required' });
  }
  if (!validGhanaPhone(customer.phone)) {
    return sendJson(res, 400, { error: 'Enter a valid Ghanaian phone number (e.g. 0241234567 or +233241234567)' });
  }

  try {
    const validated = await validateCart(body.items);
    if (!validated) return sendJson(res, 502, { error: 'Could not load catalog for checkout' });
    if (validated.error) return sendJson(res, 400, { error: validated.error });

    const orderData = {
      user_id: user.id,
      subtotal: validated.subtotal,
      delivery_fee: validated.deliveryFee,
      total: validated.total,
      status: paystackConfigured() ? 'pending' : 'confirmed',
      payment_status: paystackConfigured() ? 'pending' : 'paid_demo',
      fulfillment_status: 'processing',
      payment_ref: paymentReference(),
      payment_method: paystackConfigured() ? 'paystack' : (body.paymentMethod || 'card'),
      customer_name: String(customer.name).slice(0, 120),
      customer_phone: normalizePhone(customer.phone).slice(0, 40),
      customer_address: String(customer.address).slice(0, 300)
    };

    if (validated.demoCatalog) {
      if (paystackConfigured()) {
        return sendJson(res, 503, { error: 'Store tables are not ready yet. Run supabase/schema_store.sql to enable live payments.' });
      }
      const order = {
        ...orderData,
        id: crypto.randomUUID(),
        created_at: new Date().toISOString(),
        order_items: validated.orderItems.map((it) => ({
          id: crypto.randomUUID(),
          name: it.name,
          unit_price: it.unit_price,
          quantity: it.quantity,
          size: it.size,
          color: it.color
        }))
      };
      if (!demoOrders.has(user.id)) demoOrders.set(user.id, []);
      demoOrders.get(user.id).unshift(order);
      for (const it of validated.orderItems) {
        demoStock.set(it.product_id, Math.max(0, it.stock - it.quantity));
      }
      return sendJson(res, 201, { mode: 'demo', order, items: order.order_items });
    }

    const orderInsert = await sbRest('/rest/v1/orders', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(orderData)
    });
    if (orderInsert.status >= 400 || !Array.isArray(orderInsert.body) || !orderInsert.body[0]) {
      return sendJson(res, 502, { error: 'Could not create order', detail: orderInsert.body });
    }
    const order = orderInsert.body[0];

    const itemsInsert = await insertOrderItems(order.id, validated.orderItems);
    if (itemsInsert.status >= 400) {
      await sbRest(`/rest/v1/orders?id=eq.${encodeURIComponent(order.id)}`, { method: 'DELETE' });
      return sendJson(res, 502, { error: 'Could not save order items', detail: itemsInsert.body });
    }

    if (!paystackConfigured()) {
      await decrementStock(validated.orderItems);
      return sendJson(res, 201, { mode: 'demo', order, items: itemsInsert.body });
    }

    const init = await paystack('/transaction/initialize', {
      method: 'POST',
      body: JSON.stringify({
        email: user.email,
        amount: Math.round(Number(order.total) * 100),
        currency: 'GHS',
        reference: order.payment_ref,
        callback_url: `${publicBaseUrl(req)}/api/payments/callback`,
        metadata: { order_id: order.id, user_id: user.id, custom_fields: [{ display_name: 'Order Ref', variable_name: 'order_ref', value: order.payment_ref }] }
      })
    });
    if (init.status >= 400 || !init.body || !init.body.status || !init.body.data?.authorization_url) {
      await sbRest(`/rest/v1/orders?id=eq.${encodeURIComponent(order.id)}`, { method: 'DELETE' });
      return sendJson(res, 502, { error: 'Could not start Paystack payment', detail: init.body });
    }

    return sendJson(res, 201, {
      mode: 'paystack',
      authorization_url: init.body.data.authorization_url,
      reference: order.payment_ref,
      order
    });
  } catch (e) {
    return sendJson(res, 502, { error: String(e) });
  }
}

async function handlePaymentCallback(req, res, url) {
  if (!paystackConfigured()) {
    return redirect(res, '/?pay=demo');
  }
  const reference = url.searchParams.get('reference') || url.searchParams.get('trxref');
  if (!reference) return redirect(res, '/?pay=failed&reason=missing_reference');

  try {
    const verify = await paystack('/transaction/verify/' + encodeURIComponent(reference));
    const data = verify.body && verify.body.data;
    if (verify.status === 200 && data && data.status === 'success') {
      const result = await finalizePaidOrder(reference, data.amount);
      return redirect(res, result.ok ? `/?pay=success&ref=${encodeURIComponent(reference)}` : '/?pay=failed&reason=verification');
    }
    await sbRest(`/rest/v1/orders?payment_ref=eq.${encodeURIComponent(reference)}&payment_status=eq.pending`, {
      method: 'PATCH',
      body: JSON.stringify({ payment_status: 'failed', status: 'cancelled' })
    });
    return redirect(res, '/?pay=failed&reason=not_successful');
  } catch {
    return redirect(res, '/?pay=pending');
  }
}

async function handleWebhook(req, res) {
  if (!paystackConfigured()) return sendJson(res, 200, { received: true, mode: 'demo' });
  const raw = await readBody(req);
  const signature = req.headers['x-paystack-signature'] || '';
  const expected = crypto.createHmac('sha512', paystackSecret()).update(raw).digest('hex');
  const a = Buffer.from(signature, 'hex');
  const b = Buffer.from(expected, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return sendJson(res, 401, { error: 'Invalid signature' });
  }
  let event;
  try { event = JSON.parse(raw); } catch { return sendJson(res, 400, { error: 'Invalid JSON' }); }
  if (event.event === 'charge.success') {
    const data = event.data || {};
    if (data.reference) {
      try { await finalizePaidOrder(data.reference, data.amount); }
      catch (e) { console.error('Webhook finalize error:', e); }
    }
  }
  return sendJson(res, 200, { received: true });
}

async function handleOrders(req, res) {
  const user = await requireUser(req, res);
  if (!user) return;
  try {
    const r = await sbRest(
      `/rest/v1/orders?select=id,subtotal,delivery_fee,total,status,payment_status,fulfillment_status,payment_ref,payment_method,customer_name,customer_phone,customer_address,created_at,order_items(id,name,unit_price,quantity,size,color)&user_id=eq.${encodeURIComponent(user.id)}&order=created_at.desc`
    );
    const missing = describeDbError(r);
    if (missing) return sendJson(res, 200, { orders: demoOrders.get(user.id) || [], demoMode: true });
    if (r.status >= 400) return sendJson(res, 502, { error: 'Could not load orders', detail: r.body });
    return sendJson(res, 200, { orders: Array.isArray(r.body) ? r.body : [] });
  } catch (e) {
    return sendJson(res, 502, { error: String(e) });
  }
}

async function requireAdmin(req, res) {
  const user = await requireUser(req, res);
  if (!user) return null;
  if (!isAdmin(user)) {
    sendJson(res, 403, { error: 'Admin access required' });
    return null;
  }
  return user;
}

function parseProductFields(body, partial = false) {
  const fields = {};
  if (!partial || body.name !== undefined) {
    if (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 160) return null;
    fields.name = body.name.trim();
  }
  if (!partial || body.category !== undefined) {
    if (typeof body.category !== 'string' || !body.category.trim() || body.category.trim().length > 60) return null;
    fields.category = body.category.trim();
  }
  if (!partial || body.description !== undefined) {
    fields.description = String(body.description || '').trim().slice(0, 600);
  }
  if (!partial || body.price !== undefined) {
    const price = Number(body.price);
    if (!Number.isFinite(price) || price < 0 || price > 999999) return null;
    fields.price = Math.round(price * 100) / 100;
  }
  if (!partial || body.stock !== undefined) {
    const stock = Number(body.stock);
    if (!Number.isInteger(stock) || stock < 0 || stock > 100000) return null;
    fields.stock = stock;
  }
  if (!partial || body.sizes !== undefined) fields.sizes = String(body.sizes || '').trim().slice(0, 200);
  if (!partial || body.colors !== undefined) fields.colors = String(body.colors || '').trim().slice(0, 200);
  if (!partial || body.image_url !== undefined) {
    const img = String(body.image_url || '').trim().slice(0, 500);
    if (img && !/^(\/images\/[a-z0-9_-]+\.(jpg|jpeg|png|webp)|https:\/\/)/i.test(img)) return null;
    fields.image_url = img;
  }
  return fields;
}

async function handleAdminProducts(req, res, url) {
  const admin = await requireAdmin(req, res);
  if (!admin) return;

  if (req.method === 'GET') {
    const r = await sbRest('/rest/v1/products?select=*&order=created_at.desc');
    const missing = describeDbError(r);
    if (missing) return sendJson(res, 200, { products: [], demoMode: true, hint: missing.hint });
    if (r.status >= 400) return sendJson(res, 502, { error: 'Could not load products', detail: r.body });
    return sendJson(res, 200, { products: Array.isArray(r.body) ? r.body : [] });
  }

  const id = url.pathname.split('/').pop();

  if (req.method === 'POST') {
    const body = await readJson(req);
    const fields = body ? parseProductFields(body) : null;
    if (!fields) return sendJson(res, 400, { error: 'Invalid product fields' });
    const r = await sbRest('/rest/v1/products', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(fields)
    });
    if (r.status >= 400) return sendJson(res, 502, { error: 'Could not create product', detail: r.body });
    return sendJson(res, 201, { product: Array.isArray(r.body) ? r.body[0] : r.body });
  }

  if (req.method === 'PATCH' && id !== 'products') {
    const body = await readJson(req);
    const fields = body ? parseProductFields(body, true) : null;
    if (!fields || !Object.keys(fields).length) return sendJson(res, 400, { error: 'Invalid product fields' });
    const r = await sbRest(`/rest/v1/products?id=eq.${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(fields)
    });
    if (r.status >= 400) return sendJson(res, 502, { error: 'Could not update product', detail: r.body });
    return sendJson(res, 200, { product: Array.isArray(r.body) ? r.body[0] : r.body });
  }

  if (req.method === 'DELETE' && id !== 'products') {
    const r = await sbRest(`/rest/v1/products?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (r.status >= 400) return sendJson(res, 502, { error: 'Could not delete product', detail: r.body });
    return sendJson(res, 200, { deleted: true });
  }

  return sendJson(res, 405, { error: 'Method not allowed' });
}

async function handleAdminOrders(req, res, url) {
  const admin = await requireAdmin(req, res);
  if (!admin) return;
  const id = url.pathname.split('/').pop();

  if (req.method === 'GET') {
    const r = await sbRest(
      '/rest/v1/orders?select=id,user_id,total,status,payment_status,fulfillment_status,payment_ref,customer_name,customer_phone,customer_address,created_at,order_items(id,name,unit_price,quantity,size,color)&order=created_at.desc&limit=100'
    );
    const missing = describeDbError(r);
    if (missing) return sendJson(res, 200, { orders: [], demoMode: true, hint: missing.hint });
    if (r.status >= 400) return sendJson(res, 502, { error: 'Could not load orders', detail: r.body });
    return sendJson(res, 200, { orders: Array.isArray(r.body) ? r.body : [] });
  }

  if (req.method === 'PATCH' && id !== 'orders') {
    const body = await readJson(req);
    const allowed = ['processing', 'packed', 'shipped', 'delivered', 'cancelled'];
    if (!body || !allowed.includes(body.fulfillment_status)) {
      return sendJson(res, 400, { error: 'Invalid fulfilment status' });
    }
    const r = await sbRest(`/rest/v1/orders?id=eq.${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ fulfillment_status: body.fulfillment_status })
    });
    if (r.status >= 400) return sendJson(res, 502, { error: 'Could not update order', detail: r.body });
    return sendJson(res, 200, { order: Array.isArray(r.body) ? r.body[0] : r.body });
  }

  return sendJson(res, 405, { error: 'Method not allowed' });
}

async function handleApiItems(req, res) {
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

    if (pathname.startsWith('/images/')) {
      const file = path.basename(pathname);
      if (!/^[a-z0-9_-]+\.(jpg|jpeg|png|webp)$/i.test(file)) {
        return sendJson(res, 404, { error: 'Not found' });
      }
      const type = file.toLowerCase().endsWith('.png') ? 'image/png'
        : file.toLowerCase().endsWith('.webp') ? 'image/webp' : 'image/jpeg';
      fs.readFile(path.join(publicDir, 'images', file), (err, data) => {
        if (err) return sendJson(res, 404, { error: 'Image not found' });
        res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'public, max-age=86400' });
        res.end(data);
      });
      return;
    }

    if (staticFiles[pathname]) {
      const [file, type] = staticFiles[pathname];
      fs.readFile(path.join(publicDir, file), (err, data) => {
        if (err) return sendJson(res, 500, { error: 'Failed to load static file' });
        res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
        res.end(data);
      });
      return;
    }

    if (pathname === '/health') return sendJson(res, 200, { status: 'ok', service: 'SWE_PROJECT' });

    if (pathname === '/status') {
      return sendJson(res, 200, {
        status: 'ok',
        service: 'Empire Homes & Beddings',
        github: 'https://github.com/kingsfordAdjei/SWE_PROJECT',
        render: 'https://swe-project-1rpx.onrender.com',
        supabaseUrl: process.env.SUPABASE_URL || null,
        supabaseConfigured: Boolean(supabaseConfig()),
        paymentMode: paystackConfigured() ? 'paystack' : 'demo',
        adminConfigured: adminEmails().length > 0
      });
    }

    if (pathname === '/api/config') {
      return sendJson(res, 200, {
        currency: 'GHS',
        symbol: 'GH₵',
        deliveryFee: DELIVERY_FEE,
        freeDeliveryFrom: FREE_DELIVERY_FROM,
        paymentMode: paystackConfigured() ? 'paystack' : 'demo'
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
    if (pathname === '/api/auth/recover' && req.method === 'POST') return handleAuth(req, res, 'recover');
    if (pathname === '/api/auth/resend' && req.method === 'POST') return handleAuth(req, res, 'resend');
    if (pathname === '/api/auth/refresh' && req.method === 'POST') return handleAuth(req, res, 'refresh');
    if (pathname === '/api/auth/password' && req.method === 'PUT') return handleAuth(req, res, 'password');
    if (pathname === '/api/auth/me' && req.method === 'GET') {
      const user = await requireUser(req, res);
      if (user) return sendJson(res, 200, { user: { id: user.id, email: user.email }, isAdmin: isAdmin(user) });
      return;
    }
    if (pathname === '/api/checkout' && req.method === 'POST') return handleCheckout(req, res);
    if (pathname === '/api/payments/callback' && req.method === 'GET') return handlePaymentCallback(req, res, url);
    if (pathname === '/api/payments/webhook' && req.method === 'POST') return handleWebhook(req, res);
    if (pathname === '/api/orders' && req.method === 'GET') return handleOrders(req, res);
    if (pathname.startsWith('/api/admin/products')) return handleAdminProducts(req, res, url);
    if (pathname.startsWith('/api/admin/orders')) return handleAdminOrders(req, res, url);
    if (pathname === '/api/items') return handleApiItems(req, res);

    return sendJson(res, 404, { error: 'Not found' });
  } catch (e) {
    return sendJson(res, 500, { error: 'Unexpected server error' });
  }
});

server.listen(port, '0.0.0.0', () => {
  console.log(`Empire Homes & Beddings listening on port ${port}`);
});

