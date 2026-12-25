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
  afterAuth: null,
  config: { currency: 'GHS', symbol: 'GH₵', deliveryFee: 25, freeDeliveryFrom: 500, paymentMode: 'demo' }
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
  return state.config.symbol + Number(value || 0).toFixed(2);
}

function lineKey(productId, size, color) {
  return `${productId}|${size || ''}|${color || ''}`;
}

function toast(message) {
  const el = $('toast');
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => { el.hidden = true; }, 4200);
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
  ['cart-overlay', 'cart-drawer', 'auth-modal', 'checkout-modal', 'orders-modal', 'receipt-modal']
    .forEach((id) => show($(id), false));
}

function openCart() {
  closeAll();
  show($('cart-overlay'), true);
  show($('cart-drawer'), true);
}

function openAuth(mode = 'login', afterAuth = null) {
  closeAll();
  state.afterAuth = afterAuth;
  setAuthTab(mode);
  show($('auth-modal'), true);
  $('auth-email').focus();
}

function setAuthTab(mode) {
  state.authMode = mode;
  const recovering = mode === 'recover';
  show($('auth-tabs'), !recovering);
  $('auth-title').textContent = recovering ? 'Reset your password'
    : mode === 'signup' ? 'Create your account' : 'Welcome back';
  $('auth-submit').textContent = recovering ? 'Send reset link'
    : mode === 'signup' ? 'Create account' : 'Sign in';
  show($('auth-password-label'), !recovering);
  $('auth-password').required = !recovering;
  $('auth-password').autocomplete = mode === 'signup' ? 'new-password' : 'current-password';
  show($('forgot-btn'), mode === 'login');
  show($('back-to-login-btn'), recovering);
  show($('auth-hint'), false);
  show($('auth-error'), false);
}

function updateAuthUI() {
  const signedIn = Boolean(state.token && state.user);
  $('auth-btn').textContent = signedIn ? 'Sign out' : 'Sign in';
  show($('orders-btn'), signedIn);
}

function updatePaymentUI() {
  const live = state.config.paymentMode === 'paystack';
  $('pay-note').textContent = live
    ? 'Secure payment via Paystack (Card & Mobile Money).'
    : 'Demo checkout — no real payment is charged.';
  $('checkout-banner').textContent = live
    ? 'You will be redirected to Paystack to pay securely with card or Mobile Money (GHS).'
    : 'Demo payment mode — no real charge will be made. Order is saved to Supabase.';
  $('checkout-banner').className = live ? 'demo-banner live-banner' : 'demo-banner';
  $('co-submit').textContent = live ? 'Continue to Paystack' : 'Pay & place order';
  show($('pay-methods'), !live);
  show($('pay-card'), !live);
  show($('pay-momo'), false);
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

function splitOptions(value) {
  return String(value || '').split(',').map((s) => s.trim()).filter(Boolean);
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

    const options = document.createElement('div');
    options.className = 'options';
    const sizes = splitOptions(p.sizes);
    const colors = splitOptions(p.colors);
    let selectedSize = sizes[0] || '';
    let selectedColor = colors[0] || '';

    if (sizes.length) {
      const label = document.createElement('label');
      label.className = 'option-label';
      label.textContent = 'Size';
      const select = document.createElement('select');
      sizes.forEach((s) => {
        const opt = document.createElement('option');
        opt.value = s;
        opt.textContent = s;
        select.appendChild(opt);
      });
      select.addEventListener('change', () => { selectedSize = select.value; });
      label.appendChild(select);
      options.appendChild(label);
    }
    if (colors.length) {
      const label = document.createElement('label');
      label.className = 'option-label';
      label.textContent = 'Colour';
      const select = document.createElement('select');
      colors.forEach((c) => {
        const opt = document.createElement('option');
        opt.value = c;
        opt.textContent = c;
        select.appendChild(opt);
      });
      select.addEventListener('change', () => { selectedColor = select.value; });
      label.appendChild(select);
      options.appendChild(label);
    }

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
    add.addEventListener('click', () => addToCart(p, selectedSize, selectedColor));

    body.append(tag, name, desc, options, priceRow, add);
    card.append(art, body);
    grid.appendChild(card);
  }
}

function addToCart(product, size, color) {
  const key = lineKey(product.id, size, color);
  const existing = state.cart.find((line) => line.key === key);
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
      key,
      productId: product.id,
      name: product.name,
      price: Number(product.price),
      size: size || '',
      color: color || '',
      quantity: 1
    });
  }
  saveCart();
  toast(`Added ${product.name} to cart`);
}

function changeQty(key, delta) {
  const line = state.cart.find((l) => l.key === key);
  if (!line) return;
  const product = state.products.find((p) => p.id === line.productId);
  const max = product ? Number(product.stock) : 20;
  const next = line.quantity + delta;
  if (next < 1) {
    state.cart = state.cart.filter((l) => l.key !== key);
  } else if (next > max) {
    toast(`Only ${max} left in stock`);
    return;
  } else {
    line.quantity = next;
  }
  saveCart();
}

function cartSubtotal() {
  return state.cart.reduce((sum, line) => sum + Number(line.price) * line.quantity, 0);
}

function cartDelivery() {
  if (!state.cart.length) return 0;
  return cartSubtotal() >= state.config.freeDeliveryFrom ? 0 : Number(state.config.deliveryFee);
}

function cartTotal() {
  return cartSubtotal() + cartDelivery();
}

function renderCart() {
  const count = state.cart.reduce((sum, line) => sum + line.quantity, 0);
  $('cart-count').textContent = String(count);
  $('cart-subtotal').textContent = money(cartSubtotal());
  const delivery = cartDelivery();
  $('cart-delivery').textContent = delivery === 0 ? 'Free' : money(delivery);
  $('cart-total').textContent = money(cartTotal());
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
    const variant = [line.size, line.color].filter(Boolean).join(' · ');
    unit.textContent = money(line.price) + ' each' + (variant ? ' · ' + variant : '');
    const qty = document.createElement('div');
    qty.className = 'qty';
    const minus = document.createElement('button');
    minus.textContent = '−';
    minus.setAttribute('aria-label', 'Decrease quantity');
    minus.addEventListener('click', () => changeQty(line.key, -1));
    const num = document.createElement('span');
    num.textContent = String(line.quantity);
    const plus = document.createElement('button');
    plus.textContent = '+';
    plus.setAttribute('aria-label', 'Increase quantity');
    plus.addEventListener('click', () => changeQty(line.key, 1));
    qty.append(minus, num, plus);
    left.append(title, unit, qty);

    const right = document.createElement('div');
    right.className = 'line-right';
    const amount = document.createElement('strong');
    amount.textContent = money(Number(line.price) * line.quantity);
    const remove = document.createElement('button');
    remove.className = 'remove-btn';
    remove.textContent = 'Remove';
    remove.addEventListener('click', () => changeQty(line.key, -line.quantity));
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
  updatePaymentUI();
  show($('checkout-modal'), true);
}

async function submitAuth(e) {
  e.preventDefault();
  const email = $('auth-email').value.trim();
  const password = $('auth-password').value;
  const err = $('auth-error');
  const hint = $('auth-hint');
  err.hidden = true;
  hint.hidden = true;
  $('auth-submit').disabled = true;

  if (state.authMode === 'recover') {
    const r = await api('/api/auth/recover', {
      method: 'POST',
      body: JSON.stringify({ email })
    });
    $('auth-submit').disabled = false;
    if (!r.ok) {
      err.textContent = r.data.error || 'Could not send reset email';
      show(err, true);
      return;
    }
    hint.textContent = 'If an account exists for that email, a password reset link is on its way. Check your inbox and spam folder.';
    show(hint, true);
    return;
  }

  const r = await api(state.authMode === 'signup' ? '/api/auth/signup' : '/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password })
  });
  $('auth-submit').disabled = false;

  if (!r.ok || !r.data.access_token) {
    if (r.data.needsConfirmation) {
      hint.textContent = 'Account created! Please open the confirmation email we sent to ' + email + ', then sign in.';
      show(hint, true);
      setAuthTab('login');
      $('auth-email').value = email;
      return;
    }
    err.textContent = r.data.error || 'Authentication failed';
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
      items: state.cart.map((l) => ({
        productId: l.productId,
        quantity: l.quantity,
        size: l.size,
        color: l.color
      })),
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

  if (r.data.mode === 'paystack' && r.data.authorization_url) {
    window.location.href = r.data.authorization_url;
    return;
  }

  state.cart = [];
  saveCart();
  await loadProducts();
  showReceipt(r.data.order, 'Order confirmed');
}

function renderOrderCard(o) {
  const card = document.createElement('div');
  card.className = 'order-card';
  const head = document.createElement('div');
  head.className = 'order-head';
  const amount = document.createElement('span');
  amount.textContent = money(o.total);
  const status = document.createElement('span');
  status.className = o.payment_status === 'paid' || o.payment_status === 'paid_demo' ? 'status-paid' : 'status-pending';
  status.textContent = o.payment_status;
  head.append(amount, status);

  const meta = document.createElement('p');
  meta.className = 'order-meta';
  meta.textContent = `${o.payment_ref || ''} · ${new Date(o.created_at).toLocaleString()} · ${o.customer_name || ''}` +
    (o.customer_address ? ` · ${o.customer_address}` : '');

  const ul = document.createElement('ul');
  for (const it of o.order_items || []) {
    const li = document.createElement('li');
    const variant = [it.size, it.color].filter(Boolean).join(' / ');
    li.textContent = `${it.quantity} × ${it.name}${variant ? ' (' + variant + ')' : ''} — ${money(Number(it.unit_price) * it.quantity)}`;
    ul.appendChild(li);
  }

  const feeLine = document.createElement('p');
  feeLine.className = 'order-meta';
  feeLine.textContent = `Delivery: ${Number(o.delivery_fee) === 0 ? 'Free' : money(o.delivery_fee)}`;

  card.append(head, meta, ul, feeLine);
  return card;
}

function showReceipt(order, title) {
  closeAll();
  $('receipt-title').textContent = title;
  const body = $('receipt-body');
  body.innerHTML = '';
  if (!order) {
    body.textContent = 'Order details are not available right now. Check My Orders.';
  } else {
    body.appendChild(renderOrderCard(order));
  }
  show($('receipt-modal'), true);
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
  for (const o of orders) box.appendChild(renderOrderCard(o));
}

async function handlePaymentReturn() {
  const params = new URLSearchParams(window.location.search);
  const status = params.get('pay');
  const ref = params.get('ref') || '';
  if (!status) return;
  history.replaceState({}, '', '/');

  if (status === 'success') {
    state.cart = [];
    saveCart();
    await restoreSession();
    const r = await api('/api/orders');
    const order = (r.data.orders || []).find((o) => o.payment_ref === ref) || (r.data.orders || [])[0];
    showReceipt(order, 'Payment received — order confirmed');
    toast('Payment confirmed! Thank you for your order.');
    await loadProducts();
  } else if (status === 'failed') {
    toast('Payment was not completed. Your cart is still saved — you can try again.');
  } else if (status === 'pending') {
    toast('Payment is being verified. Check My Orders shortly.');
  }
}

function bindEvents() {
  $('cart-btn').addEventListener('click', openCart);
  $('checkout-btn').addEventListener('click', startCheckout);
  $('orders-btn').addEventListener('click', openOrders);
  $('receipt-orders-btn').addEventListener('click', openOrders);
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
  $('forgot-btn').addEventListener('click', () => setAuthTab('recover'));
  $('back-to-login-btn').addEventListener('click', () => setAuthTab('login'));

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

async function init() {
  bindEvents();
  updateAuthUI();
  renderCart();
  try {
    const cfg = await api('/api/config');
    if (cfg.ok) state.config = { ...state.config, ...cfg.data };
  } catch {}
  updatePaymentUI();
  renderCart();
  await restoreSession();
  await Promise.all([handlePaymentReturn(), loadProducts()]);
}

init();
