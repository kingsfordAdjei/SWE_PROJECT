-- Run this in Supabase Dashboard -> SQL Editor, or with sb-sql once
-- SUPABASE_ACCESS_TOKEN is set in .env.

create table if not exists public.swe_items (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 200),
  created_at timestamptz not null default now()
);

-- Server-side code uses the secret key, so anonymous clients cannot
-- read or write this table directly. Add policies only if you need that.
alter table public.swe_items enable row level security;
