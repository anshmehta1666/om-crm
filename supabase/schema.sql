-- Om Agarbatti CRM : database setup (already applied to your Supabase project).
-- Keep this file in git so the database can be rebuilt on a new project.
-- Run in Supabase -> SQL Editor.

create table if not exists public.products (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null,
  barcode text not null default '',
  name text not null default '',
  category_id text not null default '',
  tags text not null default '',
  price numeric(12,2) not null default 0,
  cost numeric(12,2) not null default 0,
  godown_stock integer not null default 0 check (godown_stock >= 0),
  shop_stock integer not null default 0 check (shop_stock >= 0),
  created_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

create table if not exists public.categories (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null,
  name text not null default '',
  color text not null default '#64748b',
  created_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

create table if not exists public.customers (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null,
  name text not null default '',
  phone text not null default '',
  tags text not null default '',
  created_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);
create unique index if not exists customers_user_phone_uniq on public.customers (user_id, phone) where phone <> '';

create table if not exists public.sales (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null,
  date timestamptz not null default now(),
  customer jsonb,
  items jsonb not null default '[]'::jsonb,
  total numeric(12,2) not null default 0,
  profit numeric(12,2) not null default 0,
  created_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);
create index if not exists sales_user_date_idx on public.sales (user_id, date desc);

create table if not exists public.stock_history (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null,
  date timestamptz not null default now(),
  product_id text not null default '',
  product_name text not null default '',
  type text not null default '',
  qty_change text not null default '',
  godown_after integer not null default 0,
  shop_after integer not null default 0,
  note text not null default '',
  created_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);
create index if not exists stock_history_user_date_idx on public.stock_history (user_id, date desc);

-- Dashboard password (stored as a hash; the browser can only ask "is this correct?")
create table if not exists public.owner_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  pin_hash text not null
);

-- Row Level Security: every login sees ONLY its own rows
alter table public.products enable row level security;
alter table public.categories enable row level security;
alter table public.customers enable row level security;
alter table public.sales enable row level security;
alter table public.stock_history enable row level security;
alter table public.owner_settings enable row level security;   -- no policies = no direct access

do $$
declare t text;
begin
  foreach t in array array['products','categories','customers','sales','stock_history'] loop
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all to authenticated
                    using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
grant usage on schema public to authenticated;
revoke all on public.owner_settings from anon, authenticated;

create or replace function public.verify_dashboard_pin(p text)
returns boolean
language sql
security definer
set search_path = public, extensions
as $$
  select exists (
    select 1 from public.owner_settings
    where user_id = (select auth.uid()) and pin_hash = crypt(p, pin_hash)
  );
$$;
revoke all on function public.verify_dashboard_pin(text) from public, anon;
grant execute on function public.verify_dashboard_pin(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Change the dashboard password (run while logged in to the dashboard? no: run here in SQL Editor):
--   update public.owner_settings
--      set pin_hash = extensions.crypt('NEW-DASHBOARD-PASSWORD', extensions.gen_salt('bf'))
--    where user_id = (select id from auth.users where email = 'om@omagarbatti.app');
--
-- Change the main login password: Supabase -> Authentication -> Users -> om@omagarbatti.app -> Send password recovery / edit.
-- ---------------------------------------------------------------------------
