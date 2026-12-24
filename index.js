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

function supabaseConfig() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return { base: url.replace(/\/$/, ''), key };
}

async function sbFetch(route, options = {}) {
  const cfg = supabaseConfig();
  if (!cfg) throw new Error('Supabase env vars missing');
  const response = await fetch(cfg.base + route, {
    ...options,
    headers: {
      apikey: cfg.key,
      Authorization: 'Bearer ' + cfg.key,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  const text = await response.text();
  let body;
  try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text }; }
  return { status: response.status, body };
}

async function handleApiItems(req, res, url) {
  const cfg = supabaseConfig();
  if (!cfg) return sendJson(res, 500, { error: 'Supabase env vars missing' });

  if (req.method === 'GET') {
    try {
      const r = await sbFetch('/rest/v1/swe_items?select=id,title,created_at&order=created_at.desc');
      if (r.status === 404 || (r.body && r.body.code === '42P01')) {
        return sendJson(res, 200, {
          items: [],
          tableReady: false,
          hint: 'Run supabase/schema.sql in your Supabase project to create swe_items.'
        });
      }
      if (r.status >= 400) {
        return sendJson(res, 502, { error: 'Supabase error', status: r.status, detail: r.body });
      }
      return sendJson(res, 200, { items: Array.isArray(r.body) ? r.body : [], tableReady: true });
    } catch (e) {
      const cause = e && e.cause ? e.cause : {};
      return sendJson(res, 502, {
        error: String(e),
        code: cause.code || null,
        reason: cause.message || null
      });
    }
  }

  if (req.method === 'POST') {
    let payload = '';
    for await (const chunk of req) payload += chunk;
    let title;
    try { title = JSON.parse(payload).title; } catch { title = null; }
    if (typeof title !== 'string' || !title.trim() || title.trim().length > 200) {
      return sendJson(res, 400, { error: 'title must be 1-200 characters' });
    }
    try {
      const r = await sbFetch('/rest/v1/swe_items', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ title: title.trim() })
      });
      if (r.status >= 400) return sendJson(res, 502, { error: 'Supabase insert failed', status: r.status, detail: r.body });
      return sendJson(res, 201, { item: Array.isArray(r.body) ? r.body[0] : r.body });
    } catch (e) {
      return sendJson(res, 502, { error: String(e) });
    }
  }

  return sendJson(res, 405, { error: 'Method not allowed' });
}

async function handleApiItemDelete(req, res, url) {
  const id = url.pathname.replace(/^\/api\/items\//, '');
  if (!/^[0-9a-f-]{36}$/i.test(id)) return sendJson(res, 400, { error: 'Invalid item id' });
  try {
    const r = await sbFetch(`/rest/v1/swe_items?id=eq.${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Prefer: 'return=representation' }
    });
    if (r.status >= 400) return sendJson(res, 502, { error: 'Supabase delete failed', status: r.status, detail: r.body });
    return sendJson(res, 200, { deleted: Array.isArray(r.body) ? r.body.length : 0 });
  } catch (e) {
    return sendJson(res, 502, { error: String(e) });
  }
}

const server = http.createServer(async (req, res) => {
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

  if (pathname === '/health') {
    return sendJson(res, 200, { status: 'ok', service: 'SWE_PROJECT' });
  }

  if (pathname === '/status') {
    return sendJson(res, 200, {
      status: 'ok',
      service: 'SWE_PROJECT',
      github: 'https://github.com/kingsfordAdjei/SWE_PROJECT',
      render: 'https://swe-project-1rpx.onrender.com',
      supabaseUrl: process.env.SUPABASE_URL || null,
      supabaseConfigured: Boolean(supabaseConfig())
    });
  }

  if (pathname === '/supabase') {
    const cfg = supabaseConfig();
    if (!cfg) return sendJson(res, 500, { status: 'error', error: 'Supabase env vars missing' });
    try {
      const r = await sbFetch('/rest/v1/');
      return sendJson(res, 200, { status: 'ok', supabase: 'connected', http: r.status });
    } catch (e) {
      const cause = e && e.cause ? e.cause : {};
      return sendJson(res, 502, {
        status: 'error',
        error: String(e),
        code: cause.code || null,
        reason: cause.message || null
      });
    }
  }

  if (pathname === '/api/items') return handleApiItems(req, res, url);
  if (pathname.startsWith('/api/items/') && req.method === 'DELETE') {
    return handleApiItemDelete(req, res, url);
  }

  return sendJson(res, 404, { error: 'Not found' });
});

server.listen(port, '0.0.0.0', () => {
  console.log(`SWE_PROJECT listening on port ${port}`);
});
