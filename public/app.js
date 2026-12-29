const $ = (id) => document.getElementById(id);
const TOKEN_KEY = 'khb_token';
const REFRESH_KEY = 'khb_refresh';
const CART_KEY = 'khb_cart';

const state = {
  token: localStorage.getItem(TOKEN_KEY) || '',
  refreshToken: localStorage.getItem(REFRESH_KEY) || '',
  user: null,
  products: [],
  cart: loadCart(),
  category: 'All',
  search: '',
  authMode: 'login',
  afterAuth: null,
  isAdmin: false,
  detailProduct: null,
  detailSize: '',
  detailColor: '',
  config: { currency: 'GHS', symbol: 'GH₵', deliveryFee: 25, freeDeliveryFrom: 500, paymentMode: 'demo' }
};

const artByCategory = {
  Bedding: '🛏️',
  Bedsheets: '🛏️',
  Pillows: '🛌',
  Bath: '🛁',
  Throws: '🧣',
  Mattress: '🛏️',
  Sleepwear: '👚',
  'Comfy Wear': '🧥'
};

const collectionMeta = {
  Bedsheets: { label: 'Bedsheets', image: '/images/bedsheets.jpg', blurb: 'Crisp, breathable sheets for everyday comfort.', alt: 'Soft white bed sheets styled on a bed' },
  Bedding: { label: 'Bedding', image: '/images/duvet.jpg', blurb: 'Duvets and layered sets for a restful night.', alt: 'Crisp white duvet bedding' },
  Pillows: { label: 'Pillows', image: '/images/pillows.jpg', blurb: 'Plush support that keeps you comfortable.', alt: 'Plush stacked bed pillows' },
  Bath: { label: 'Bath', image: '/images/bath.jpg', blurb: 'Towels and robes for a calm spa-at-home feel.', alt: 'Folded bath towels and natural soap' },
  Throws: { label: 'Throws', image: '/images/throws.jpg', blurb: 'Warm textures for sofas and the foot of the bed.', alt: 'Warm knitted throw blanket' },
  Mattress: { label: 'Mattress', image: '/images/mattress.jpg', blurb: 'Supportive foundations for better sleep.', alt: 'Made bed with neutral linens' },
  Sleepwear: { label: 'Sleep Wear', image: '/images/sleepwear.jpg', blurb: 'Light, easy pieces for cool, restful nights.', alt: 'Relaxed sleepwear in a bright bedroom' },
  'Comfy Wear': { label: 'Comfy Wear', image: '/images/comfywear.jpg', blurb: 'Cosy loungewear for slow mornings at home.', alt: 'Cosy loungewear on a sofa' }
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
  ['cart-overlay', 'cart-drawer', 'checkout-modal', 'orders-modal',
   'receipt-modal', 'detail-modal', 'admin-modal']
    .forEach((id) => show($(id), false));
}

function lockStorefront() {
  closeAll();
  document.body.classList.add('auth-locked');
  show($('auth-gate'), true);
}

function unlockStorefront() {
  show($('auth-gate'), false);
  document.body.classList.remove('auth-locked');
  // Elements were display:none while locked, so reveal those already in view.
  document.querySelectorAll('.reveal').forEach((el) => {
    if (el.getBoundingClientRect().top < window.innerHeight) el.classList.add('is-visible');
  });
}

function openCart() {
  closeAll();
  show($('cart-overlay'), true);
  show($('cart-drawer'), true);
}

function openAuth(mode = 'login', afterAuth = null) {
  lockStorefront();
  state.afterAuth = afterAuth;
  setAuthTab(mode);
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
  $('auth-subtitle').textContent = recovering
    ? 'Enter your email and we’ll send you a link to set a new password.'
    : mode === 'signup' ? 'Create your account to start shopping and tracking orders.'
    : 'Sign in to browse the collection and track your orders.';
  show($('auth-password-label'), !recovering);
  $('auth-password').required = !recovering;
  $('auth-password').autocomplete = mode === 'signup' ? 'new-password' : 'current-password';
  show($('forgot-btn'), mode === 'login');
  show($('back-to-login-btn'), recovering);
  show($('resend-btn'), false);
  show($('auth-hint'), false);
  show($('auth-error'), false);
}

function updateAuthUI() {
  const signedIn = Boolean(state.token && state.user);
  $('auth-btn').textContent = signedIn ? 'Sign out' : 'Sign in';
  show($('orders-btn'), signedIn);
  show($('admin-btn'), signedIn && state.isAdmin);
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

function storeSession(accessToken, refreshToken) {
  state.token = accessToken || '';
  state.refreshToken = refreshToken || '';
  if (state.token) localStorage.setItem(TOKEN_KEY, state.token);
  else localStorage.removeItem(TOKEN_KEY);
  if (state.refreshToken) localStorage.setItem(REFRESH_KEY, state.refreshToken);
  else localStorage.removeItem(REFRESH_KEY);
}

function clearSession() {
  storeSession('', '');
  state.user = null;
  state.isAdmin = false;
  setAuthTab('login');
  updateAuthUI();
  lockStorefront();
}

async function restoreSession() {
  if (!state.token && !state.refreshToken) {
    setAuthTab('login');
    updateAuthUI();
    lockStorefront();
    return;
  }
  let r = state.token ? await api('/api/auth/me') : { ok: false, status: 401 };
  if (!r.ok && state.refreshToken) {
    const refresh = await api('/api/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refresh_token: state.refreshToken })
    });
    if (refresh.ok && refresh.data.access_token) {
      storeSession(refresh.data.access_token, refresh.data.refresh_token);
      r = await api('/api/auth/me');
    } else {
      clearSession();
      return;
    }
  }
  if (r.ok && r.data.user) {
    state.user = r.data.user;
    state.isAdmin = Boolean(r.data.isAdmin);
    updateAuthUI();
    unlockStorefront();
  } else {
    clearSession();
  }
}

async function loadProducts() {
  const r = await api('/api/products');
  const notice = $('catalog-notice');
  if (r.data.tableReady === false) {
    state.products = r.data.products || [];
    renderCollections();
    renderCategories();
    renderProducts();
    // Show the setup hint only if there are no products to display.
    notice.textContent = r.data.hint || 'Catalog tables are not set up yet.';
    show(notice, state.products.length === 0);
    return;
  }
  if (!r.ok) {
    notice.textContent = (r.data.error || 'Could not load products') + (r.data.detail ? ': ' + JSON.stringify(r.data.detail) : '');
    show(notice, true);
    return;
  }
  show(notice, false);
  state.products = r.data.products || [];
  renderCollections();
  renderCategories();
  renderProducts();
}

function selectCategory(category, opts = {}) {
  state.category = category;
  state.search = '';
  const search = $('search');
  if (search) search.value = '';
  renderCategories();
  renderProducts();
  renderCollections();
  updateShopHeader();
  if (opts.scroll) {
    const target = $(opts.scroll === 'top' ? 'collections' : 'shop');
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function updateShopHeader() {
  const active = state.category !== 'All';
  const meta = collectionMeta[state.category] || {};
  const count = state.products.filter((p) => !active || p.category === state.category).length;
  $('shop-title').textContent = active ? (meta.label || state.category) : 'Shop homes & beddings';
  $('shop-subtitle').textContent = active
    ? `${count} item${count === 1 ? '' : 's'} in this collection. Choose a piece below to see details, sizes and colours.`
    : 'Thoughtfully made essentials for every room and every night.';
  show($('clear-filter'), active);
}

function renderCollections() {
  const grid = $('collection-grid');
  if (!grid) return;
  grid.innerHTML = '';
  const byCat = new Map();
  for (const p of state.products) {
    if (!byCat.has(p.category)) byCat.set(p.category, []);
    byCat.get(p.category).push(p);
  }
  const preferred = ['Bedding', 'Bedsheets', 'Pillows', 'Sleepwear', 'Comfy Wear', 'Bath', 'Throws', 'Mattress'];
  const cats = [...byCat.keys()].sort((a, b) => {
    const ia = preferred.indexOf(a);
    const ib = preferred.indexOf(b);
    return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib) || a.localeCompare(b);
  });
  for (const cat of cats) {
    const meta = collectionMeta[cat] || { label: cat, image: (byCat.get(cat)[0] || {}).image_url || '', blurb: 'Explore this collection.', alt: cat };
    const count = byCat.get(cat).length;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'collection-card' + (state.category === cat ? ' active' : '');
    btn.setAttribute('aria-label', `Browse ${meta.label || cat}`);
    btn.innerHTML = `
      <img src="${meta.image}" alt="${meta.alt || cat}" loading="lazy" />
      <div class="collection-overlay">
        <span class="collection-count">${count} item${count === 1 ? '' : 's'}</span>
        <h3>${meta.label || cat}</h3>
        <p>${meta.blurb}</p>
        <span class="collection-cta">Browse collection <span aria-hidden="true">→</span></span>
      </div>`;
    btn.addEventListener('click', () => selectCategory(cat, { scroll: 'shop' }));
    grid.appendChild(btn);
  }
}

function renderCategories() {
  const cats = ['All', ...new Set([...state.products.map((p) => p.category), ...(state.category !== 'All' ? [state.category] : [])])];
  const container = $('categories');
  container.innerHTML = '';
  for (const cat of cats) {
    const btn = document.createElement('button');
    btn.className = 'chip' + (state.category === cat ? ' active' : '');
    btn.textContent = cat === 'All' ? 'All products' : (collectionMeta[cat] ? collectionMeta[cat].label : cat);
    btn.addEventListener('click', () => selectCategory(cat));
    container.appendChild(btn);
  }
  updateShopHeader();
}

function splitOptions(value) {
  return String(value || '').split(',').map((s) => s.trim()).filter(Boolean);
}

function renderMedia(box, product) {
  box.innerHTML = '';
  const url = String(product.image_url || '').trim();
  if (/^(\/images\/[a-z0-9_-]+\.(jpg|jpeg|png|webp)|https:\/\/)/i.test(url)) {
    const img = document.createElement('img');
    img.src = url;
    img.alt = product.name || 'Product photo';
    img.loading = 'lazy';
    img.addEventListener('error', () => {
      box.innerHTML = '';
      box.textContent = artByCategory[product.category] || '🏠';
    });
    box.appendChild(img);
  } else {
    box.textContent = artByCategory[product.category] || '🏠';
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

  for (let i = 0; i < visible.length; i++) {
    const p = visible[i];
    const card = document.createElement('article');
    card.className = 'product';
    card.dataset.cat = p.category;
    card.style.animationDelay = Math.min(i, 8) * 45 + 'ms';

    const art = document.createElement('div');
    art.className = 'product-art clickable';
    renderMedia(art, p);
    art.title = 'View details';
    art.addEventListener('click', () => openDetail(p));

    const body = document.createElement('div');
    body.className = 'product-body';

    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.textContent = p.category;

    const name = document.createElement('div');
    name.className = 'product-name clickable';
    name.textContent = p.name;
    name.addEventListener('click', () => openDetail(p));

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

function showAuthError(message, canResend = false) {
  const err = $('auth-error');
  err.textContent = message;
  show(err, true);
  show($('resend-btn'), canResend);
}

async function submitAuth(e) {
  e.preventDefault();
  const email = $('auth-email').value.trim().toLowerCase();
  const password = $('auth-password').value;
  const wasSignup = state.authMode === 'signup';
  const err = $('auth-error');
  const hint = $('auth-hint');
  err.hidden = true;
  hint.hidden = true;
  show($('resend-btn'), false);

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    showAuthError('Please enter a valid email address.');
    return;
  }
  if (state.authMode !== 'recover' && password.length < 6) {
    showAuthError('Password must be at least 6 characters.');
    return;
  }
  $('auth-submit').disabled = true;
  $('auth-submit').textContent = state.authMode === 'recover' ? 'Sending…'
    : wasSignup ? 'Creating account…' : 'Signing in…';

  if (state.authMode === 'recover') {
    const r = await api('/api/auth/recover', {
      method: 'POST',
      body: JSON.stringify({ email })
    });
    $('auth-submit').disabled = false;
    $('auth-submit').textContent = state.authMode === 'recover' ? 'Send reset link'
      : wasSignup ? 'Create account' : 'Sign in';
    if (!r.ok) {
      showAuthError(r.data.error || 'Could not send reset email');
      return;
    }
    hint.textContent = 'If an account exists for that email, a password reset link is on its way. Check your inbox and spam folder.';
    show(hint, true);
    return;
  }

  try {
    const r = await api(wasSignup ? '/api/auth/signup' : '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    $('auth-submit').disabled = false;
    $('auth-submit').textContent = state.authMode === 'recover' ? 'Send reset link'
      : wasSignup ? 'Create account' : 'Sign in';

    if (!r.ok || !r.data.access_token) {
      if (r.data.needsConfirmation) {
        setAuthTab('login');
        $('auth-email').value = email;
        hint.textContent = wasSignup
          ? 'Account created! We sent a confirmation link to ' + email + '. Open it, then sign in — or resend the email below.'
          : 'Your email is not confirmed yet. Open the confirmation link we sent to ' + email + ', or resend it below.';
        show(hint, true);
        show($('resend-btn'), true);
        return;
      }
      if (r.status === 409 || /already exists/i.test(r.data.error || '')) {
        setAuthTab('login');
        $('auth-email').value = email;
      }
      showAuthError(r.data.error || 'Authentication failed', Boolean(r.data.needsConfirmation));
      return;
    }

    storeSession(r.data.access_token, r.data.refresh_token);
    state.user = r.data.user || { email };
    await restoreSession();
    $('auth-password').value = '';
    toast((state.authMode === 'signup' ? 'Account created! Signed in as ' : 'Signed in as ') + (state.user.email || email));

    const next = state.afterAuth;
    state.afterAuth = null;
    if (next === 'checkout') startCheckout();
    else if (next === 'orders') openOrders();
    else closeAll();
  } catch {
    $('auth-submit').disabled = false;
    $('auth-submit').textContent = state.authMode === 'recover' ? 'Send reset link'
      : wasSignup ? 'Create account' : 'Sign in';
    showAuthError('Could not reach the server. Check your connection and try again.');
  }
}

async function resendConfirmation() {
  const email = $('auth-email').value.trim().toLowerCase();
  if (!email) return;
  const btn = $('resend-btn');
  btn.disabled = true;
  btn.textContent = 'Sending…';
  const r = await api('/api/auth/resend', {
    method: 'POST',
    body: JSON.stringify({ email })
  });
  btn.disabled = false;
  btn.textContent = 'Resend confirmation email';
  const hint = $('auth-hint');
  if (r.ok) {
    hint.textContent = 'Confirmation email sent to ' + email + '. Check your inbox and spam folder, then sign in.';
    show(hint, true);
    show($('auth-error'), false);
  } else {
    showAuthError(r.data.error || 'Could not resend confirmation email');
  }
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
  feeLine.textContent = `Delivery: ${Number(o.delivery_fee) === 0 ? 'Free' : money(o.delivery_fee)}` +
    (o.fulfillment_status ? ` · Fulfilment: ${o.fulfillment_status}` : '');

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

function openDetail(product) {
  closeAll();
  state.detailProduct = product;
  state.detailSize = splitOptions(product.sizes)[0] || '';
  state.detailColor = splitOptions(product.colors)[0] || '';
  $('detail-title').textContent = product.name;
  renderMedia($('detail-art'), product);
  $('detail-tag').textContent = product.category;
  $('detail-desc').textContent = product.description || '';
  $('detail-price').textContent = money(product.price);
  $('detail-stock').textContent = product.stock > 0 ? `${product.stock} in stock` : 'Sold out';
  $('detail-add-btn').disabled = Number(product.stock) <= 0;

  const options = $('detail-options');
  options.innerHTML = '';
  const sizes = splitOptions(product.sizes);
  const colors = splitOptions(product.colors);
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
    select.addEventListener('change', () => { state.detailSize = select.value; });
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
    select.addEventListener('change', () => { state.detailColor = select.value; });
    label.appendChild(select);
    options.appendChild(label);
  }
  show($('detail-modal'), true);
}

async function openAdmin(tab = 'products') {
  if (!state.isAdmin) return;
  closeAll();
  setAdminTab(tab);
  show($('admin-modal'), true);
  if (tab === 'products') await loadAdminProducts();
  else await loadAdminOrders();
}

function setAdminTab(tab) {
  document.querySelectorAll('[data-admin-tab]').forEach((t) => {
    t.classList.toggle('active', t.dataset.adminTab === tab);
  });
  show($('admin-products'), tab === 'products');
  show($('admin-orders'), tab === 'orders');
}

function resetAdminForm() {
  $('admin-product-form').reset();
  $('ap-id').value = '';
  $('admin-form-title').textContent = 'Add a product';
  $('ap-submit').textContent = 'Save product';
  show($('ap-cancel'), false);
  show($('ap-error'), false);
}

async function loadAdminProducts() {
  const r = await api('/api/admin/products');
  const box = $('admin-product-list');
  if (!r.ok) { box.textContent = r.data.error || 'Could not load products'; return; }
  box.innerHTML = '';
  const products = r.data.products || [];
  if (!products.length) {
    box.innerHTML = r.data.demoMode
      ? `<p class="cart-empty">Store database tables are not set up yet. ${r.data.hint || ''}</p>`
      : '<p class="cart-empty">No products yet.</p>';
    return;
  }
  for (const p of products) {
    const row = document.createElement('div');
    row.className = 'admin-row';
    const info = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = p.name;
    const meta = document.createElement('small');
    meta.textContent = `${p.category} · ${money(p.price)} · ${p.stock} in stock`;
    info.append(title, meta);
    const actions = document.createElement('div');
    actions.className = 'admin-actions';
    const edit = document.createElement('button');
    edit.textContent = 'Edit';
    edit.addEventListener('click', () => {
      $('ap-id').value = p.id;
      $('ap-name').value = p.name;
      $('ap-category').value = p.category;
      $('ap-description').value = p.description || '';
      $('ap-price').value = p.price;
      $('ap-stock').value = p.stock;
      $('ap-sizes').value = p.sizes || '';
      $('ap-colors').value = p.colors || '';
      $('ap-image').value = p.image_url || '';
      $('admin-form-title').textContent = 'Edit product';
      $('ap-submit').textContent = 'Update product';
      show($('ap-cancel'), true);
      $('admin-product-form').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    const del = document.createElement('button');
    del.className = 'danger-btn';
    del.textContent = 'Delete';
    del.addEventListener('click', async () => {
      if (!confirm('Delete "' + p.name + '"? Existing order receipts keep their item details.')) return;
      const d = await api('/api/admin/products/' + encodeURIComponent(p.id), { method: 'DELETE' });
      if (!d.ok) toast(d.data.error || 'Could not delete product');
      else { toast('Product deleted'); await Promise.all([loadAdminProducts(), loadProducts()]); }
    });
    actions.append(edit, del);
    row.append(info, actions);
    box.appendChild(row);
  }
}

async function submitAdminProduct(e) {
  e.preventDefault();
  const err = $('ap-error');
  show(err, false);
  const id = $('ap-id').value;
  const body = {
    name: $('ap-name').value,
    category: $('ap-category').value,
    description: $('ap-description').value,
    price: $('ap-price').value,
    stock: $('ap-stock').value,
    sizes: $('ap-sizes').value,
    colors: $('ap-colors').value,
    image_url: $('ap-image').value
  };
  const r = await api(id ? '/api/admin/products/' + encodeURIComponent(id) : '/api/admin/products', {
    method: id ? 'PATCH' : 'POST',
    body: JSON.stringify(body)
  });
  if (!r.ok) {
    err.textContent = r.data.error || 'Could not save product';
    show(err, true);
    return;
  }
  toast(id ? 'Product updated' : 'Product added');
  resetAdminForm();
  await Promise.all([loadAdminProducts(), loadProducts()]);
}

async function loadAdminOrders() {
  const box = $('admin-order-list');
  box.innerHTML = '<p class="cart-empty">Loading orders…</p>';
  const r = await api('/api/admin/orders');
  if (!r.ok) { box.textContent = r.data.error || 'Could not load orders'; return; }
  box.innerHTML = '';
  const orders = r.data.orders || [];
  if (!orders.length) {
    box.innerHTML = r.data.demoMode
      ? `<p class="cart-empty">Store database tables are not set up yet. ${r.data.hint || ''}</p>`
      : '<p class="cart-empty">No orders yet.</p>';
    return;
  }
  for (const o of orders) {
    const card = renderOrderCard(o);
    const ctrl = document.createElement('div');
    ctrl.className = 'admin-order-ctrl';
    const label = document.createElement('label');
    label.className = 'option-label';
    label.textContent = 'Fulfilment';
    const select = document.createElement('select');
    ['processing', 'packed', 'shipped', 'delivered', 'cancelled'].forEach((s) => {
      const opt = document.createElement('option');
      opt.value = s;
      opt.textContent = s;
      if (s === o.fulfillment_status) opt.selected = true;
      select.appendChild(opt);
    });
    select.addEventListener('change', async () => {
      const u = await api('/api/admin/orders/' + encodeURIComponent(o.id), {
        method: 'PATCH',
        body: JSON.stringify({ fulfillment_status: select.value })
      });
      if (!u.ok) toast(u.data.error || 'Could not update order');
      else toast('Order status: ' + select.value);
    });
    label.appendChild(select);
    ctrl.appendChild(label);
    card.appendChild(ctrl);
    box.appendChild(card);
  }
}

function bindEvents() {
  $('cart-btn').addEventListener('click', openCart);
  $('checkout-btn').addEventListener('click', startCheckout);
  $('orders-btn').addEventListener('click', openOrders);
  $('admin-btn').addEventListener('click', () => openAdmin('products'));
  $('receipt-orders-btn').addEventListener('click', openOrders);
  $('detail-add-btn').addEventListener('click', () => {
    if (state.detailProduct) {
      addToCart(state.detailProduct, state.detailSize, state.detailColor);
      closeAll();
    }
  });
  $('admin-product-form').addEventListener('submit', submitAdminProduct);
  $('ap-cancel').addEventListener('click', resetAdminForm);
  document.querySelectorAll('[data-admin-tab]').forEach((t) => {
    t.addEventListener('click', () => {
      setAdminTab(t.dataset.adminTab);
      if (t.dataset.adminTab === 'products') loadAdminProducts();
      else loadAdminOrders();
    });
  });
  $('auth-btn').addEventListener('click', () => {
    if (state.token && state.user) {
      clearSession();
      toast('Signed out');
    } else {
      openAuth('login');
    }
  });
  $('toggle-password').addEventListener('click', () => {
    const input = $('auth-password');
    const showPassword = input.type === 'password';
    input.type = showPassword ? 'text' : 'password';
    $('toggle-password').textContent = showPassword ? 'Hide' : 'Show';
    $('toggle-password').setAttribute('aria-label', showPassword ? 'Hide password' : 'Show password');
  });
  $('resend-btn').addEventListener('click', resendConfirmation);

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
    if (state.search.trim()) {
      document.getElementById('shop').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });

  document.querySelectorAll('input[name="paymethod"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      if (!radio.checked) return;
      show($('pay-card'), radio.value === 'card');
      show($('pay-momo'), radio.value === 'momo');
    });
  });

  document.querySelectorAll('[data-jump-category]').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      selectCategory(link.dataset.jumpCategory, { scroll: 'shop' });
    });
  });

  bindJaki();

  const viewAll = $('view-all-collections');
  if (viewAll) viewAll.addEventListener('click', () => selectCategory('All', { scroll: 'shop' }));
  const clearFilter = $('clear-filter');
  if (clearFilter) clearFilter.addEventListener('click', () => selectCategory('All', { scroll: 'shop' }));

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeAll(); closeJakiWidget(); }
  });
}

function jakiReply(text) {
  const t = String(text || '').toLowerCase();
  const products = state.products || [];
  const categories = [...new Set(products.map((p) => p.category).filter(Boolean))];
  const findCategory = (name) => products.filter((p) => String(p.category).toLowerCase() === name.toLowerCase());
  const listNames = (items) => items.slice(0, 6).map((p) => p.name + ' (' + money(p.price) + ')').join(', ');

  if (/(hello|hi\b|hey|good morning|good afternoon|good evening)/.test(t)) {
    return "Hi! I'm JAKI, your Empire shopping assistant. I can help you find products, sizes, delivery info, payment options, or track your order.";
  }
  if (/(delivery|shipping|ship|deliver)/.test(t)) {
    return 'Delivery is GH₵' + Number(state.config.deliveryFee || 25).toFixed(2) + " across Ghana, and it's free on orders of GH₵" + Number(state.config.freeDeliveryFrom || 500).toFixed(0) + ' or more. Add your delivery details at checkout.';
  }
  if (/(pay|payment|momo|mobile money|card|paystack)/.test(t)) {
    return state.config.paymentMode === 'paystack'
      ? 'You can pay securely with card or Mobile Money through Paystack at checkout. After payment is confirmed, your order appears under My Orders.'
      : "Checkout is currently in demo mode (no real charge). When Paystack is enabled, you'll be able to pay securely with card or Mobile Money.";
  }
  if (/(order|track|status|my orders)/.test(t)) {
    return state.user
      ? 'To track your order, click "My Orders" at the top of the page. You\'ll see your payment and delivery status there.'
      : 'To view your orders, please sign in first. Once signed in, click "My Orders" at the top of the page.';
  }
  if (/(account|sign|login|log in|register|create account)/.test(t)) {
    return 'Use the account screen to sign in or create an account with your email. Once signed in, you can shop, checkout, and track your orders.';
  }
  if (/(size|sizes|colour|color|colors|colours)/.test(t)) {
    return 'Each product shows available sizes and colours on its detail view. Click a product, choose your preferred size/colour, then add it to cart.';
  }
  if (/(bedsheet|bed sheet|plain sheet|sheet)/.test(t)) {
    const items = products.filter((p) => /bedsheet|sheet/i.test((p.name || '') + ' ' + (p.category || '')));
    return items.length ? 'For bedsheets, we have: ' + listNames(items) + '. Open the Bedsheets collection to see details and choose your size.' : 'You can browse our Bedsheets collection from the Shop section.';
  }
  if (/(duvet)/.test(t)) {
    const items = products.filter((p) => /duvet/i.test((p.name || '') + ' ' + (p.category || '')));
    return items.length ? 'Our duvet options include: ' + listNames(items) + '. Click a product to pick size and colour.' : 'We have duvet options in the Bedding collection.';
  }
  if (/(sleep\s*wear|pajama|pyjama|night)/.test(t)) {
    const items = findCategory('Sleepwear');
    return items.length ? 'Our sleepwear includes: ' + listNames(items) + '. Great for cool, restful nights.' : 'Check the Sleep Wear collection for comfortable night options.';
  }
  if (/(comfy|lounge|home wear|homewear)/.test(t)) {
    const items = findCategory('Comfy Wear');
    return items.length ? 'Our comfy wear includes: ' + listNames(items) + '. Perfect for relaxed mornings and evenings.' : 'Check the Comfy Wear collection for cosy lounge options.';
  }
  if (/(pillow)/.test(t)) {
    const items = findCategory('Pillows');
    return items.length ? 'Our pillows include: ' + listNames(items) + '.' : 'Browse the Pillows collection for supportive options.';
  }
  if (/(bath|towel|robe)/.test(t)) {
    const items = findCategory('Bath');
    return items.length ? 'Our bath items include: ' + listNames(items) + '.' : 'Browse the Bath collection for towels and robes.';
  }
  if (/(throw|blanket)/.test(t)) {
    const items = findCategory('Throws');
    return items.length ? 'Our throws include: ' + listNames(items) + '.' : 'Browse the Throws collection for warm layers.';
  }
  if (/(mattress)/.test(t)) {
    const items = findCategory('Mattress');
    return items.length ? 'We currently have: ' + listNames(items) + '.' : 'Browse the Mattress collection for supportive options.';
  }
  if (/(product|category|categories|collection|what do you have|sell|available|stock)/.test(t)) {
    const summary = categories.map((c) => c + ' (' + findCategory(c).length + ')').join(', ');
    return summary
      ? 'We currently have: ' + summary + '. Tap a collection or ask me about a specific item like bedsheets, duvet set, sleep wear, or comfy wear.'
      : 'You can browse our collections on the page — bedding, bedsheets, sleep wear, comfy wear and more.';
  }
  if (/(recommend|help|choose|suggest|best)/.test(t)) {
    return 'Tell me what you need — for example "soft bedsheets", "a duvet set", "sleep wear", or "something comfy for home" — and I\'ll point you to the right collection.';
  }
  if (/(contact|support|human|person)/.test(t)) {
    return "I'm JAKI, your on-page assistant. For order-specific help, sign in and check My Orders. For shopping help, ask me any product or delivery question here.";
  }
  return 'I can help with products, sizes, delivery, payment, and orders. Try asking: "What products do you have?", "How much is delivery?", or "Help me choose bedsheets".';
}

function appendJakiMessage(containerId, role, text) {
  const box = $(containerId);
  if (!box) return;
  const msg = document.createElement('div');
  msg.className = 'jaki-msg ' + (role === 'user' ? 'user' : 'bot');
  const label = document.createElement('strong');
  label.textContent = role === 'user' ? 'You' : 'JAKI';
  const body = document.createElement('div');
  body.textContent = text;
  msg.appendChild(label);
  msg.appendChild(body);
  box.appendChild(msg);
  box.scrollTop = box.scrollHeight;
}

function jakiAction(text) {
  const t = String(text || '').toLowerCase();
  if (/(track|check|view|see|open).*(my |the )?order|my orders/.test(t)) {
    closeJakiWidget();
    openOrders();
    return true;
  }
  if (/(open|view|show).*(my |the )?cart|go to cart/.test(t)) {
    closeJakiWidget();
    openCart();
    return true;
  }
  if (/(show me|browse|take me to|open|go to|see)/.test(t)) {
    for (const [cat, meta] of Object.entries(collectionMeta)) {
      const label = String(meta.label || cat).toLowerCase();
      if (t.includes(cat.toLowerCase()) || t.includes(label)) {
        closeJakiWidget();
        selectCategory(cat, { scroll: 'shop' });
        return true;
      }
    }
  }
  return false;
}

function handleJakiSubmit(inputId, containerId) {
  const input = $(inputId);
  if (!input) return;
  const text = input.value.trim();
  if (!text) return;
  appendJakiMessage(containerId, 'user', text);
  const answer = jakiReply(text);
  window.setTimeout(() => appendJakiMessage(containerId, 'bot', answer), 220);
  input.value = '';
  window.setTimeout(() => jakiAction(text), 260);
}

function openJakiWidget() {
  const widget = $('jaki-widget');
  if (!widget) return;
  widget.hidden = false;
  const btn = $('jaki-launcher');
  if (btn) btn.setAttribute('aria-expanded', 'true');
  const input = $('jaki-widget-input');
  if (input) input.focus();
}
function closeJakiWidget() {
  const widget = $('jaki-widget');
  if (!widget) return;
  widget.hidden = true;
  const btn = $('jaki-launcher');
  if (btn) btn.setAttribute('aria-expanded', 'false');
}
function toggleJakiWidget() {
  const widget = $('jaki-widget');
  if (!widget) return;
  if (widget.hidden) openJakiWidget(); else closeJakiWidget();
}

function bindJaki() {
  const welcome = "Welcome to Empire Homes & Beddings! I'm JAKI. Ask me about products, delivery, payment, or how to place your order.";
  if ($('jaki-messages') && !$('jaki-messages').dataset.ready) {
    appendJakiMessage('jaki-messages', 'bot', welcome);
    $('jaki-messages').dataset.ready = '1';
  }
  if ($('jaki-widget-messages') && !$('jaki-widget-messages').dataset.ready) {
    appendJakiMessage('jaki-widget-messages', 'bot', welcome);
    $('jaki-widget-messages').dataset.ready = '1';
  }

  const form = $('jaki-form');
  if (form) form.addEventListener('submit', (e) => { e.preventDefault(); handleJakiSubmit('jaki-input', 'jaki-messages'); });
  const widgetForm = $('jaki-widget-form');
  if (widgetForm) widgetForm.addEventListener('submit', (e) => { e.preventDefault(); handleJakiSubmit('jaki-widget-input', 'jaki-widget-messages'); });

  document.querySelectorAll('[data-jaki-q]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const q = btn.getAttribute('data-jaki-q') || btn.textContent;
      const input = $('jaki-input');
      if (input) input.value = q;
      handleJakiSubmit('jaki-input', 'jaki-messages');
    });
  });

  const launcher = $('jaki-launcher');
  if (launcher) launcher.addEventListener('click', toggleJakiWidget);
  const close = $('jaki-close');
  if (close) close.addEventListener('click', closeJakiWidget);

  const nav = $('nav-jaki');
  if (nav) nav.addEventListener('click', (e) => { e.preventDefault(); openJakiWidget(); const s = document.getElementById('jaki-ai'); if (s) s.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  const footer = $('footer-jaki');
  if (footer) footer.addEventListener('click', (e) => { e.preventDefault(); openJakiWidget(); const s = document.getElementById('jaki-ai'); if (s) s.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
}

function initReveal() {
  const items = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) {
    items.forEach((el) => el.classList.add('is-visible'));
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: .12, rootMargin: '0px 0px -40px 0px' });
  items.forEach((el) => observer.observe(el));
}

async function init() {
  bindEvents();
  initReveal();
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
