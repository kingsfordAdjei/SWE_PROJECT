# Kingsford Homes & Beddings (SWE_PROJECT)

Homes and beddings B2C storefront for Ghana: email-verified customer accounts, scrollable catalog, cart, Paystack checkout (card + Mobile Money, GHS), and order history.

## Stack
- Node.js `http` server (`index.js`) serving static assets in `public/`
- Supabase Auth (email/password + email confirmation + password reset) and Postgres (`products`, `orders`, `order_items`, `payments`)
- Paystack hosted checkout with HMAC-SHA512 verified webhook
- All privileged Supabase and Paystack calls run server-side; no secrets in browser code

## Setup
1. In Supabase Dashboard → SQL Editor, run `supabase/schema_store.sql` (safe to re-run). It creates tables, RLS policies, and seeds 10 sample beddings products.
2. In Supabase → Authentication → URL Configuration:
   - Site URL: `https://swe-project-1rpx.onrender.com`
   - Additional redirect URLs: `https://swe-project-1rpx.onrender.com/reset-password.html`, `https://swe-project-1rpx.onrender.com/`
   - Enable **Confirm email**; configure SMTP (or use Supabase's built-in emails for testing).
3. Set environment variables on Render (and in local `.env` for local runs):
   - `SUPABASE_URL`
   - `SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SECRET_KEY`
   - `PAYSTACK_SECRET_KEY` (test key `sk_test_...` first; when unset, checkout runs in demo mode)
   - `ADMIN_EMAILS` (comma-separated emails allowed to use the Admin panel, e.g. `owner@example.com`)
   - Optional `APP_URL` (defaults to the incoming request origin)
4. In Paystack Dashboard → Settings → Webhooks, add:
   `https://swe-project-1rpx.onrender.com/api/payments/webhook`
5. `npm install && npm start` (Render uses `npm start`, port from `PORT`).

## Routes
- `/` — storefront (catalog, categories, search, sizes/colours, cart, auth, checkout, receipts, orders)
- `/reset-password.html` — set a new password from a recovery link
- `/api/config` — currency, delivery fee, payment mode
- `/api/products` — public catalog
- `/api/auth/signup`, `/api/auth/login`, `/api/auth/me`, `/api/auth/recover`, `/api/auth/password` — Supabase Auth
- `/api/checkout` — validates cart server-side; creates pending order and initializes Paystack transaction (or demo order if Paystack is not configured)
- `/api/payments/callback`, `/api/payments/webhook` — verify payment, confirm order once, decrement stock
- `/api/orders` — authenticated order history
- `/api/admin/products` (GET/POST/PATCH/DELETE), `/api/admin/orders` (GET/PATCH) — admin-only product management and fulfilment status updates (`processing`, `packed`, `shipped`, `delivered`, `cancelled`)
- `/health`, `/status`, `/supabase` — infrastructure checks
- `/api/items` — original starter items endpoint (kept for compatibility)

## Delivery pricing
Flat `GH₵25.00` delivery, free on orders of `GH₵500.00` or more (configured in `index.js`).

## Payment safety
Prices, quantities, and stock are verified on the server from `public.products`. Payment amount is checked against the order total before confirmation. Order confirmation is idempotent across webhook, callback, and retries; stock is decremented only once after payment succeeds.
