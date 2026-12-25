const $ = (id) => document.getElementById(id);
const TOKEN_KEY = 'khb_token';
const CART_KEY = 'khb_cart';

const state = {
  token: localStorage.getItem(TOKEN_KEY) || '',
  user: null,
  products: [],
  cart: loadCart(),
  category: 'All',
  search: '',
  authMode: 'login',
  afterAuth: null
};

const artByCategory = {
  Bedding: '🛏️',
  Pillows: '🛌',
  Bath: '🛁',
  Throws: '🧣',
  Mattress: '🛏️'
};

function loadCart() {
  try {
    const parsed = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCart() {
  localStorage.setItem(CART_KEY, JSON.stringify(state.cart));
  renderCart();
}

function money(value) {
  return 'GH₵' + Number(value || 0).toFixed(2);
}

function toast(message) {
  const el = $('toast');
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => { el.hidden = true; }, 3800);
}

function authHeaders() {
  return state.token ? { Authorization: 'Bearer ' + state.token } : {};
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...authHeaders(), ...(options.headers || {}) }
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

function show(el, visible) {
  el.hidden = !visible;
}

function closeAll() {
  show($('cart-overlay'), false);
  show($('cart-drawer'), false);
  show($('auth-modal'), false);
  show($('checkout-modal'), false);
  show($('orders-modal'), false);
}

function openCart() {
  closeAll();
  show($('cart-overlay'), true);
  show($('cart-drawer'), true);
}

function openAuth(mode = 'login', afterAuth = null) {
  closeAll();
  state.authMode = mode;
  state.afterAuth = afterAuth;
  setAuthTab(mode);
  $('auth-error').hidden = true;
  show($('auth-modal'), true);
  $('auth-email').focus();
}

function setAuthTab(mode) {
  state.authMode = mode;
  document.querySelectorAll('[data-auth-tab]').forEach((t) => {
    t.classList.toggle('active', t.dataset.authTab === mode);
  });
  $('auth-title').textContent = mode === 'signup' ? 'Create your account' : 'Welcome back';
  $('auth-submit').textContent = mode === 'signup' ? 'Create account' : 'Sign in';
  $('auth-password').autocomplete = mode === 'signup' ? 'new-password' : 'current-password';
  $('auth-error').hidden = true;
}

function updateAuthUI() {
  const signedIn = Boolean(state.token && state.user);
  $('auth-btn').textContent = signedIn ? 'Sign out' : 'Sign in';
  show($('orders-btn'), signedIn);
}

async function restoreSession() {
  if (!state.token) return;
  const r = await api('/api/auth/me');
  if (r.ok && r.data.user) {
    state.user = r.data.user;
  } else {
    state.token = '';
    state.user = null;
    localStorage.removeItem(TOKEN_KEY);
  }
  updateAuthUI();
}

async function loadProducts() {
  const r = await api('/api/products');
  const notice = $('catalog-notice');
  if (r.data.tableReady === false) {
    notice.textContent = r.data.hint || 'Catalog tables are not set up yet.';
    show(notice, true);
    return;
  }
  if (!r.ok) {
    notice.textContent = (r.data.error || 'Could not load products') + (r.data.detail ? ': ' + JSON.stringify(r.data.detail) : '');
    show(notice, true);
    return;
  }
  show(notice, false);
  state.products = r.data.products || [];
  renderCategories();
  renderProducts();
}

function renderCategories() {
  const cats = ['All', ...new Set(state.products.map((p) => p.category))];
  const container = $('categories');
  container.innerHTML = '';
  for (const cat of cats) {
    const btn = document.createElement('button');
    btn.className = 'chip' + (state.category === cat ? ' active' : '');
    btn.textContent = cat;
    btn.addEventListener('click', () => {
      state.category = cat;
      renderCategories();
      renderProducts();
    });
    container.appendChild(btn);
  }
}

function renderProducts() {
  const grid = $('product-grid');
  grid.innerHTML = '';
  const q = state.search.trim().toLowerCase();
  const visible = state.products.filter((p) => {
    const catOk = state.category === 'All' || p.category === state.category;
    const text = (p.name + ' ' + p.category + ' ' + (p.description || '')).toLowerCase();
    return catOk && (!q || text.includes(q));
  });

  if (!visible.length) {
    grid.innerHTML = '<p class="notice">No products found. Try another category or search term.</p>';
    return;
  }

  for (const p of visible) {
    const card = document.createElement('article');
    card.className = 'product';
    card.dataset.cat = p.category;

    const art = document.createElement('div');
    art.className = 'product-art';
    art.textContent = artByCategory[p.category] || '🏠';
    art.setAttribute('aria-hidden', 'true');

    const body = document.createElement('div');
    body.className = 'product-body';

    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.textContent = p.category;

    const name = document.createElement('div');
    name.className = 'product-name';
    name.textContent = p.name;

    const desc = document.createElement('p');
    desc.className = 'product-desc';
    desc.textContent = p.description || '';

    const priceRow = document.createElement('div');
    priceRow.className = 'price-row';
    const price = document.createElement('span');
    price.className = 'price';
    price.textContent = money(p.price);
    const stock = document.createElement('span');
    stock.className = 'stock';
    stock.textContent = p.stock > 0 ? `${p.stock} in stock` : 'Sold out';
    priceRow.append(price, stock);

    const add = document.createElement('button');
    add.className = 'add-btn';
    add.textContent = 'Add to cart';
    add.disabled = Number(p.stock) <= 0;
    add.addEventListener('click', () => addToCart(p));

    body.append(tag, name, desc, priceRow, add);
    card.append(art, body);
    grid.appendChild(card);
  }
}

function productById(id) {
  return state.products.find((p) => p.id === id);
}

function addToCart(product) {
  const existing = state.cart.find((line) => line.productId === product.id);
  const qty = (existing ? existing.quantity : 0) + 1;
  if (qty > Number(product.stock)) {
    toast(`Only ${product.stock} left of ${product.name}`);
    return;
  }
  if (existing) {
    existing.quantity = qty;
    existing.name = product.name;
    existing.price = Number(product.price);
  } else {
    state.cart.push({
      productId: product.id,
      name: product.name,
      price: Number(product.price),
      quantity: 1
    });
  }
  saveCart();
  toast(`Added ${product.name} to cart`);
}

function changeQty(productId, delta) {
  const line = state.cart.find((l) => l.productId === productId);
  if (!line) return;
  const product = productById(productId);
  const max = product ? Number(product.stock) : 20;
  const next = line.quantity + delta;
  if (next < 1) {
    state.cart = state.cart.filter((l) => l.productId !== productId);
  } else if (next > max) {
    toast(`Only ${max} left in stock`);
    return;
  } else {
    line.quantity = next;
  }
  saveCart();
}

function cartTotal() {
  return state.cart.reduce((sum, line) => sum + Number(line.price) * line.quantity, 0);
}

function renderCart() {
  const count = state.cart.reduce((sum, line) => sum + line.quantity, 0);
  $('cart-count').textContent = String(count);
  $('cart-subtotal').textContent = money(cartTotal());
  $('co-total').textContent = money(cartTotal());
  $('checkout-btn').disabled = state.cart.length === 0;

  const box = $('cart-items');
  box.innerHTML = '';
  if (!state.cart.length) {
    box.innerHTML = '<p class="cart-empty">Your cart is empty. Add something cosy to get started.</p>';
    return;
  }
  for (const line of state.cart) {
    const row = document.createElement('div');
    row.className = 'cart-line';

    const left = document.createElement('div');
    const title = document.createElement('h4');
    title.textContent = line.name;
    const unit = document.createElement('small');
    unit.textContent = money(line.price) + ' each';
    const qty = document.createElement('div');
    qty.className = 'qty';
    const minus = document.createElement('button');
    minus.textContent = '−';
    minus.setAttribute('aria-label', 'Decrease quantity');
    minus.addEventListener('click', () => changeQty(line.productId, -1));
    const num = document.createElement('span');
    num.textContent = String(line.quantity);
    const plus = document.createElement('button');
    plus.textContent = '+';
    plus.setAttribute('aria-label', 'Increase quantity');
    plus.addEventListener('click', () => changeQty(line.productId, 1));
    qty.append(minus, num, plus);
    left.append(title, unit, qty);

    const right = document.createElement('div');
    right.className = 'line-right';
    const amount = document.createElement('strong');
    amount.textContent = money(Number(line.price) * line.quantity);
    const remove = document.createElement('button');
    remove.className = 'remove-btn';
    remove.textContent = 'Remove';
    remove.addEventListener('click', () => changeQty(line.productId, -line.quantity));
    right.append(amount, remove);

    row.append(left, right);
    box.appendChild(row);
  }
}

function startCheckout() {
  if (!state.cart.length) return;
  if (!state.token || !state.user) {
    openAuth('login', 'checkout');
    toast('Sign in to complete your order');
    return;
  }
  closeAll();
  $('checkout-error').hidden = true;
  $('co-total').textContent = money(cartTotal());
  show($('checkout-modal'), true);
}

async function submitAuth(e) {
  e.preventDefault();
  const email = $('auth-email').value.trim();
  const password = $('auth-password').value;
  const err = $('auth-error');
  err.hidden = true;
  $('auth-submit').disabled = true;

  const r = await api(state.authMode === 'signup' ? '/api/auth/signup' : '/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password })
  });
  $('auth-submit').disabled = false;

  if (!r.ok || !r.data.access_token) {
    err.textContent = r.data.error || (r.data.needsConfirmation ? 'Please confirm your email, then sign in.' : 'Authentication failed');
    show(err, true);
    return;
  }

  state.token = r.data.access_token;
  state.user = r.data.user || { email };
  localStorage.setItem(TOKEN_KEY, state.token);
  updateAuthUI();
  $('auth-password').value = '';
  toast('Signed in as ' + (state.user.email || email));

  const next = state.afterAuth;
  state.afterAuth = null;
  if (next === 'checkout') startCheckout();
  else if (next === 'orders') openOrders();
  else closeAll();
}

async function submitCheckout(e) {
  e.preventDefault();
  const err = $('checkout-error');
  err.hidden = true;
  const btn = $('co-submit');
  btn.disabled = true;

  const paymentMethod = document.querySelector('input[name="paymethod"]:checked')?.value || 'card';
  const r = await api('/api/checkout', {
    method: 'POST',
    body: JSON.stringify({
      items: state.cart.map((l) => ({ productId: l.productId, quantity: l.quantity })),
      paymentMethod,
      customer: {
        name: $('co-name').value.trim(),
        phone: $('co-phone').value.trim(),
        address: $('co-address').value.trim()
      }
    })
  });

  btn.disabled = false;
  if (!r.ok) {
    err.textContent = r.data.error || 'Checkout failed';
    show(err, true);
    return;
  }

  state.cart = [];
  saveCart();
  await loadProducts();
  toast('Order placed! Ref: ' + (r.data.order?.payment_ref || 'confirmed'));
  openOrders();
}

async function openOrders() {
  if (!state.token) {
    openAuth('login', 'orders');
    return;
  }
  closeAll();
  const box = $('orders-list');
  box.innerHTML = '<p class="cart-empty">Loading orders…</p>';
  show($('orders-modal'), true);
  const r = await api('/api/orders');
  if (!r.ok) {
    box.textContent = r.data.error || 'Could not load orders';
    return;
  }
  box.innerHTML = '';
  const orders = r.data.orders || [];
  if (!orders.length) {
    box.innerHTML = '<p class="cart-empty">No orders yet.</p>';
    return;
  }
  for (const o of orders) {
    const card = document.createElement('div');
    card.className = 'order-card';
    const head = document.createElement('div');
    head.className = 'order-head';
    const amount = document.createElement('span');
    amount.textContent = money(o.total);
    const status = document.createElement('span');
    status.textContent = o.payment_status;
    head.append(amount, status);

    const meta = document.createElement('p');
    meta.className = 'order-meta';
    meta.textContent = `${o.payment_ref || ''} · ${new Date(o.created_at).toLocaleString()} · ${o.customer_name || ''}`;

    const ul = document.createElement('ul');
    for (const it of o.order_items || []) {
      const li = document.createElement('li');
      li.textContent = `${it.quantity} × ${it.name} — ${money(Number(it.unit_price) * it.quantity)}`;
      ul.appendChild(li);
    }
    card.append(head, meta, ul);
    box.appendChild(card);
  }
}

function bindEvents() {
  $('cart-btn').addEventListener('click', openCart);
  $('checkout-btn').addEventListener('click', startCheckout);
  $('orders-btn').addEventListener('click', openOrders);
  $('auth-btn').addEventListener('click', () => {
    if (state.token && state.user) {
      state.token = '';
      state.user = null;
      localStorage.removeItem(TOKEN_KEY);
      updateAuthUI();
      toast('Signed out');
    } else {
      openAuth('login');
    }
  });

  $('cart-overlay').addEventListener('click', closeAll);
  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', closeAll);
  });
  document.querySelectorAll('[data-auth-tab]').forEach((t) => {
    t.addEventListener('click', () => setAuthTab(t.dataset.authTab));
  });

  $('auth-form').addEventListener('submit', submitAuth);
  $('checkout-form').addEventListener('submit', submitCheckout);
  $('search').addEventListener('input', (e) => {
    state.search = e.target.value;
    renderProducts();
  });

  document.querySelectorAll('input[name="paymethod"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      if (!radio.checked) return;
      show($('pay-card'), radio.value === 'card');
      show($('pay-momo'), radio.value === 'momo');
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeAll();
  });
}

bindEvents();
updateAuthUI();
renderCart();
restoreSession().then(loadProducts);
