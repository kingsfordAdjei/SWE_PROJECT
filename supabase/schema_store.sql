-- Kingsford Homes & Beddings — store schema
-- Run in Supabase Dashboard -> SQL Editor. Safe to re-run.

create extension if not exists pgcrypto;

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  category text not null,
  description text not null default '',
  price numeric(10,2) not null check (price >= 0),
  stock integer not null default 0 check (stock >= 0),
  sizes text not null default '',
  colors text not null default '',
  image_url text not null default '',
  created_at timestamptz not null default now()
);

alter table public.products add column if not exists sizes text not null default '';
alter table public.products add column if not exists colors text not null default '';
alter table public.products add column if not exists image_url text not null default '';

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subtotal numeric(10,2) not null default 0 check (subtotal >= 0),
  delivery_fee numeric(10,2) not null default 0 check (delivery_fee >= 0),
  total numeric(10,2) not null check (total >= 0),
  status text not null default 'pending',
  payment_status text not null default 'pending',
  payment_ref text,
  payment_method text not null default 'paystack',
  customer_name text not null default '',
  customer_phone text not null default '',
  customer_address text not null default '',
  created_at timestamptz not null default now()
);

alter table public.orders add column if not exists subtotal numeric(10,2) not null default 0;
alter table public.orders add column if not exists delivery_fee numeric(10,2) not null default 0;
alter table public.orders add column if not exists fulfillment_status text not null default 'processing';

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  name text not null,
  unit_price numeric(10,2) not null,
  quantity integer not null check (quantity > 0),
  size text not null default '',
  color text not null default '',
  created_at timestamptz not null default now()
);

alter table public.order_items add column if not exists size text not null default '';
alter table public.order_items add column if not exists color text not null default '';

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  gateway text not null default 'paystack',
  amount numeric(10,2) not null,
  currency text not null default 'GHS',
  status text not null,
  gateway_ref text,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.payments enable row level security;

-- Public catalog
drop policy if exists "products_public_read" on public.products;
create policy "products_public_read" on public.products
  for select to anon, authenticated using (true);

-- Customers can see only their own orders, items, and payments
drop policy if exists "orders_own_read" on public.orders;
create policy "orders_own_read" on public.orders
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "order_items_own_read" on public.order_items;
create policy "order_items_own_read" on public.order_items
  for select to authenticated using (
    exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid())
  );

drop policy if exists "payments_own_read" on public.payments;
create policy "payments_own_read" on public.payments
  for select to authenticated using (
    exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid())
  );

-- Writes go through the Render server using the secret key, so no client insert policies.

-- Sample catalog (emoji/colour placeholders used for visuals)
insert into public.products (id, name, category, description, price, stock, sizes, colors, image_url) values
  ('11111111-1111-4111-8111-111111111101', 'Egyptian Cotton Duvet Set', 'Bedding', '600-thread-count cotton duvet cover with two pillowcases in warm ivory.', 420.00, 25, 'Double,Queen,King', 'Ivory,Sand', '/images/duvet.jpg'),
  ('11111111-1111-4111-8111-111111111102', 'Linen Duvet Cover', 'Bedding', 'Breathable stonewashed linen for cool, effortless nights.', 380.00, 18, 'Double,Queen,King', 'Oat,Clay', '/images/linen.jpg'),
  ('11111111-1111-4111-8111-111111111103', 'Flannel Sheet Set', 'Bedding', 'Brushed cotton flannel sheets that keep you cosy all winter.', 240.00, 30, 'Single,Double,Queen', 'Cream,Taupe', '/images/bedroom.jpg'),
  ('11111111-1111-4111-8111-111111111104', 'Memory Foam Pillow (Pair)', 'Pillows', 'Contouring memory foam with a removable washable bamboo cover.', 260.00, 22, 'Standard,King', 'White', '/images/pillows.jpg'),
  ('11111111-1111-4111-8111-111111111105', 'Goose Down Pillow', 'Pillows', 'Plush, hotel-style loft with a soft cotton shell.', 310.00, 14, 'Standard,King', 'White', '/images/hero.jpg'),
  ('11111111-1111-4111-8111-111111111106', 'Waffle Bath Towel Set', 'Bath', 'Four quick-drying waffle-weave towels in oatmeal.', 190.00, 26, 'One Size', 'Oatmeal,Stone', '/images/bath.jpg'),
  ('11111111-1111-4111-8111-111111111107', 'Cotton Bathrobe', 'Bath', 'Soft terry robe with a tie belt and roomy pockets.', 220.00, 15, 'S,M,L,XL', 'Ivory,Charcoal', '/images/towels.jpg'),
  ('11111111-1111-4111-8111-111111111108', 'Chunky Knit Throw', 'Throws', 'Hand-finished woven throw for the foot of the bed or sofa.', 280.00, 20, 'One Size', 'Caramel,Cream', '/images/throws.jpg'),
  ('11111111-1111-4111-8111-111111111109', 'Weighted Blanket 7kg', 'Throws', 'Evenly distributed glass beads for a calming, cosy feel.', 450.00, 12, 'Single,Double', 'Grey,Sand', '/images/knit.jpg'),
  ('11111111-1111-4111-8111-111111111110', 'Hybrid Pocket Spring Mattress', 'Mattress', 'Medium-firm support with individually wrapped springs and a pillow top.', 1850.00, 8, 'Double,Queen,King', 'White', '/images/mattress.jpg'),
  ('11111111-1111-4111-8111-111111111111', 'Bedsheets', 'Bedsheets', 'Breathable sateen bedsheets with a smooth, lustrous finish and deep fitted pockets.', 210.00, 40, 'Single,Double,Queen,King', 'Ivory,Sage,Blush,Sand', '/images/bedsheets.jpg'),
  ('11111111-1111-4111-8111-111111111112', 'Plain Bedsheets', 'Bedsheets', 'Minimalist plain cotton bedsheets — crisp, cool and effortless for everyday sleep.', 180.00, 45, 'Single,Double,Queen,King', 'White,Oat,Stone,Ivory', '/images/plain-bedsheets.jpg'),
  ('11111111-1111-4111-8111-111111111113', 'Duvet Set', 'Bedding', 'Three-piece duvet set with matching pillowcases, stitched for lasting softness.', 390.00, 28, 'Double,Queen,King', 'Ivory,Sand,Clay', '/images/duvet.jpg'),
  ('11111111-1111-4111-8111-111111111114', 'Sleep Wear', 'Sleepwear', 'Feather-soft cotton sleepwear set with a relaxed fit for cool, restful nights.', 165.00, 30, 'S,M,L,XL', 'Blush,Ivory,Sage', '/images/sleepwear.jpg'),
  ('11111111-1111-4111-8111-111111111115', 'Comfy Wear', 'Comfy Wear', 'Cosy brushed-knit loungewear for slow mornings and relaxed evenings at home.', 195.00, 25, 'S,M,L,XL', 'Oatmeal,Caramel,Stone', '/images/comfywear.jpg')
on conflict (id) do update set
  sizes = coalesce(nullif(public.products.sizes, ''), excluded.sizes),
  colors = coalesce(nullif(public.products.colors, ''), excluded.colors),
  image_url = coalesce(nullif(public.products.image_url, ''), excluded.image_url);
