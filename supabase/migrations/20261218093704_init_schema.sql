-- KPort initial schema.
-- Transactions are the source of truth; holdings are computed in the app, never stored.
-- Every user-owned table has RLS: a user can only see and change rows where user_id = auth.uid().

-- ─── helpers ────────────────────────────────────────────────────────────────

-- Keeps updated_at honest without trusting the client to send it.
create function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ─── portfolios ─────────────────────────────────────────────────────────────

create table public.portfolios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  base_currency text not null default 'THB',
  created_at timestamptz not null default now(),
  unique (user_id, name),
  -- Target for the composite FK below: lets transactions prove portfolio ownership.
  unique (id, user_id)
);

-- ─── securities (per user, so each user can set their own sectors) ──────────

create table public.securities (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  symbol text not null check (symbol <> '' and symbol = upper(symbol)),
  name text not null default '',
  asset_type text not null default 'Stock' check (asset_type in ('Stock', 'ETF')),
  sector text not null default 'Unknown',
  exchange text not null default '',
  primary key (user_id, symbol)
);

-- ─── transactions (the ledger) ──────────────────────────────────────────────

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  portfolio_id uuid not null,
  trade_date date not null,
  type text not null check (type in ('BUY', 'SELL')),
  symbol text not null check (symbol <> '' and symbol = upper(symbol)),
  quantity numeric(20, 10) not null check (quantity > 0),
  price_usd numeric(20, 6) not null check (price_usd > 0),
  fee_usd numeric(20, 6) not null default 0 check (fee_usd >= 0),
  usd_thb numeric(12, 6) not null check (usd_thb > 0),
  note text,
  -- Hash of an imported CSV row: re-importing the same file can't create duplicates.
  import_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, import_hash),
  -- (portfolio_id, user_id) must match a portfolio of the SAME user. RLS alone only
  -- checks user_id, so without this a row could point at someone else's portfolio.
  foreign key (portfolio_id, user_id) references public.portfolios (id, user_id) on delete cascade
);

create index transactions_user_date_idx on public.transactions (user_id, trade_date);
create index transactions_user_symbol_idx on public.transactions (user_id, symbol);
create index transactions_portfolio_idx on public.transactions (portfolio_id, user_id);

create trigger transactions_set_updated_at
before update on public.transactions
for each row execute function public.set_updated_at();

-- ─── manual price overrides (per user) ──────────────────────────────────────

create table public.manual_prices (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  symbol text not null check (symbol <> '' and symbol = upper(symbol)),
  price numeric(20, 6) not null check (price > 0),
  prev_close numeric(20, 6) check (prev_close > 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, symbol)
);

create trigger manual_prices_set_updated_at
before update on public.manual_prices
for each row execute function public.set_updated_at();

-- ─── shared market-data cache (written only by the server's secret key) ─────

create table public.quotes (
  symbol text primary key,
  price numeric(20, 6) not null,
  prev_close numeric(20, 6),
  fetched_at timestamptz not null default now()
);

create table public.fx_rates (
  pair text primary key, -- e.g. 'USDTHB'
  rate numeric(12, 6) not null check (rate > 0),
  fetched_at timestamptz not null default now()
);

-- ─── access control ─────────────────────────────────────────────────────────

alter table public.portfolios enable row level security;
alter table public.securities enable row level security;
alter table public.transactions enable row level security;
alter table public.manual_prices enable row level security;
alter table public.quotes enable row level security;
alter table public.fx_rates enable row level security;

-- Table-level grants (RLS then filters rows). Signed-out visitors (anon) get nothing.
revoke all on public.portfolios, public.securities, public.transactions,
  public.manual_prices, public.quotes, public.fx_rates from anon, authenticated;
grant select, insert, update, delete on public.portfolios, public.securities,
  public.transactions, public.manual_prices to authenticated;
grant select on public.quotes, public.fx_rates to authenticated;

-- One policy per command keeps intent explicit. `(select auth.uid())` is evaluated
-- once per query instead of once per row (Supabase performance advice).
do $$
declare
  t text;
begin
  foreach t in array array['portfolios', 'securities', 'transactions', 'manual_prices'] loop
    execute format(
      'create policy "own rows: select" on public.%I for select to authenticated
         using ((select auth.uid()) = user_id)', t);
    execute format(
      'create policy "own rows: insert" on public.%I for insert to authenticated
         with check ((select auth.uid()) = user_id)', t);
    -- WITH CHECK too, so a row can't be handed over to another user_id.
    execute format(
      'create policy "own rows: update" on public.%I for update to authenticated
         using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format(
      'create policy "own rows: delete" on public.%I for delete to authenticated
         using ((select auth.uid()) = user_id)', t);
  end loop;
end;
$$;

-- Market data isn't private: any signed-in user may read it; no client writes.
create policy "signed-in read" on public.quotes for select to authenticated using (true);
create policy "signed-in read" on public.fx_rates for select to authenticated using (true);
