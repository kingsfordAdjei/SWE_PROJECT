# Kingsford Homes & Beddings (SWE_PROJECT)

Homes and beddings storefront with customer sign-up/sign-in, product catalog, shopping cart, order history, and demo checkout.

## Stack
- Node.js `http` server (`index.js`) serving static assets in `public/`
- Supabase Auth (email/password) and Postgres (`products`, `orders`, `order_items`)
- Server-side Supabase REST calls using `SUPABASE_SECRET_KEY`; the browser never sees the secret key

## Setup
1. In Supabase Dashboard → SQL Editor, run `supabase/schema_store.sql`. It creates the store tables, RLS policies, and seeds 10 sample products.
2. Set environment variables on Render (or locally):
   - `SUPABASE_URL`
   - `SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SECRET_KEY`
3. `npm install && npm start` (Render uses `npm start`, port from `PORT`).

## Routes
- `/` — storefront (catalog, categories, search, cart, auth, checkout, orders)
- `/api/products` — public catalog
- `/api/auth/signup`, `/api/auth/login`, `/api/auth/me` — Supabase Auth
- `/api/checkout` — authenticated order creation (validates prices and stock server-side)
- `/api/orders` — authenticated order history
- `/health`, `/status`, `/supabase` — infrastructure checks
- `/api/items` — original starter items endpoint (kept for compatibility)

## Payment mode
Checkout currently runs in **demo mode**: no real payment is charged, and each order is recorded with a `DEMO-...` reference and `payment_status = paid_demo`. To accept real payments, connect a gateway (e.g. Stripe or Paystack) in `/api/checkout` using gateway credentials stored server-side.
