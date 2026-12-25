-- Kingsford Homes & Beddings — store schema
-- Run in Supabase Dashboard -> SQL Editor.

create extension if not exists pgcrypto;

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  category text not null,
  description text not null default '',
  price numeric(10,2) not null check (price >= 0),
  stock integer not null default 0 check (stock >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  total numeric(10,2) not null check (total >= 0),
  status text not null default 'confirmed',
  payment_status text not null default 'paid_demo',
  payment_ref text,
  payment_method text not null default 'card',
  customer_name text not null default '',
  customer_phone text not null default '',
  customer_address text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  name text not null,
  unit_price numeric(10,2) not null,
  quantity integer not null check (quantity > 0),
  created_at timestamptz not null default now()
);

alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

-- Public catalog
drop policy if exists "products_public_read" on public.products;
create policy "products_public_read" on public.products
  for select to anon, authenticated using (true);

-- Customers can see only their own orders and order items
drop policy if exists "orders_own_read" on public.orders;
create policy "orders_own_read" on public.orders
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "order_items_own_read" on public.order_items;
create policy "order_items_own_read" on public.order_items
  for select to authenticated using (
    exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid())
  );

-- Writes go through the Render server using the secret key, so no client insert policies.

-- Sample catalog
insert into public.products (id, name, category, description, price, stock) values
  ('11111111-1111-4111-8111-111111111101', 'Egyptian Cotton Duvet Set', 'Bedding', '600-thread-count cotton duvet cover with two pillowcases in warm ivory.', 420.00, 25),
  ('11111111-1111-4111-8111-111111111102', 'Linen Duvet Cover', 'Bedding', 'Breathable stonewashed linen for cool, effortless nights.', 380.00, 18),
  ('11111111-1111-4111-8111-111111111103', 'Flannel Sheet Set', 'Bedding', 'Brushed cotton flannel sheets that keep you cosy all winter.', 240.00, 30),
  ('11111111-1111-4111-8111-111111111104', 'Memory Foam Pillow (Pair)', 'Pillows', 'Contouring memory foam with a removable washable bamboo cover.', 260.00, 22),
  ('11111111-1111-4111-8111-111111111105', 'Goose Down Pillow', 'Pillows', 'Plush, hotel-style loft with a soft cotton shell.', 310.00, 14),
  ('11111111-1111-4111-8111-111111111106', 'Waffle Bath Towel Set', 'Bath', 'Four quick-drying waffle-weave towels in oatmeal.', 190.00, 26),
  ('11111111-1111-4111-8111-111111111107', 'Cotton Bathrobe', 'Bath', 'Soft terry robe with a tie belt and roomy pockets.', 220.00, 15),
  ('11111111-1111-4111-8111-111111111108', 'Chunky Knit Throw', 'Throws', 'Hand-finished woven throw for the foot of the bed or sofa.', 280.00, 20),
  ('11111111-1111-4111-8111-111111111109', 'Weighted Blanket 7kg', 'Throws', 'Evenly distributed glass beads for a calming, cosy feel.', 450.00, 12),
  ('11111111-1111-4111-8111-111111111110', 'Hybrid Pocket Spring Mattress', 'Mattress', 'Medium-firm support with individually wrapped springs and a pillow top.', 1850.00, 8)
on conflict (id) do nothing;
