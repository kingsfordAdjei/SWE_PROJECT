const renderEl = document.getElementById('render-status');
const supabaseEl = document.getElementById('supabase-status');
const hintEl = document.getElementById('table-hint');
const form = document.getElementById('item-form');
const input = document.getElementById('item-title');
const list = document.getElementById('item-list');

async function checkStatus() {
  try {
    await fetch('/health').then((r) => {
      renderEl.textContent = r.ok ? 'Online' : 'Error';
      renderEl.className = r.ok ? 'ok' : 'bad';
    });
    const sb = await fetch('/supabase').then((r) => r.json());
    const ok = sb.status === 'ok';
    supabaseEl.textContent = ok ? 'Connected' : 'Disconnected';
    supabaseEl.className = ok ? 'ok' : 'bad';
  } catch {
    renderEl.textContent = 'Error';
    renderEl.className = 'bad';
    supabaseEl.textContent = 'Error';
    supabaseEl.className = 'bad';
  }
}

function renderItems(items) {
  list.innerHTML = '';
  if (!items.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'No items yet — add one above.';
    list.appendChild(li);
    return;
  }
  for (const item of items) {
    const li = document.createElement('li');
    const span = document.createElement('span');
    span.textContent = item.title;
    const button = document.createElement('button');
    button.className = 'del';
    button.textContent = 'Delete';
    button.addEventListener('click', () => removeItem(item.id));
    li.append(span, button);
    list.appendChild(li);
  }
}

async function loadItems() {
  try {
    const data = await fetch('/api/items').then((r) => r.json());
    if (data.tableReady === false) {
      hintEl.textContent = data.hint || 'Database table not created yet.';
      hintEl.hidden = false;
    } else {
      hintEl.hidden = true;
    }
    renderItems(data.items || []);
  } catch {
    list.innerHTML = '<li class="empty">Could not load items.</li>';
  }
}

async function addItem(title) {
  const res = await fetch('/api/items', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    alert(err.error || 'Could not add item');
    return;
  }
  input.value = '';
  await loadItems();
}

async function removeItem(id) {
  const res = await fetch('/api/items/' + encodeURIComponent(id), { method: 'DELETE' });
  if (!res.ok) alert('Could not delete item');
  else await loadItems();
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const title = input.value.trim();
  if (title) addItem(title);
});

checkStatus();
loadItems();
