-- RLS check: proves one user cannot see or touch another user's data.
-- Runs entirely inside a transaction and ROLLS BACK, so it leaves no data behind.
-- Any failed check raises an exception (the whole script errors); success prints 'RLS OK'.
--
-- Run it (as the postgres role) with either:
--   • Supabase dashboard → SQL Editor → paste this file → Run
--   • psql "$DATABASE_URL" -f supabase/tests/rls_check.sql

begin;

-- Two throwaway users (rolled back at the end).
insert into auth.users (id, email, aud, role)
values
  ('00000000-0000-0000-0000-00000000000a', 'rls-a@test.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000b', 'rls-b@test.invalid', 'authenticated', 'authenticated');

-- Act as a signed-in user: this is exactly what PostgREST does with a user's JWT.
set local role authenticated;

-- ── as user A: create a portfolio, a transaction, a security ──
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
insert into public.portfolios (id, name) values ('00000000-0000-0000-0000-0000000000a1', 'MyPort');
insert into public.transactions (portfolio_id, trade_date, type, symbol, quantity, price_usd, usd_thb)
values ('00000000-0000-0000-0000-0000000000a1', '2026-01-02', 'BUY', 'NVDA', 1, 100, 33);
insert into public.securities (symbol, name) values ('NVDA', 'NVIDIA Corp');

do $$
begin
  if (select count(*) from public.transactions) <> 1 then
    raise exception 'A should see exactly their own 1 transaction';
  end if;
end $$;

-- ── as user B: must see nothing of A's and be unable to change it ──
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);

do $$
declare
  n int;
begin
  if (select count(*) from public.transactions) <> 0 then raise exception 'LEAK: B can read A''s transactions'; end if;
  if (select count(*) from public.portfolios) <> 0 then raise exception 'LEAK: B can read A''s portfolios'; end if;
  if (select count(*) from public.securities) <> 0 then raise exception 'LEAK: B can read A''s securities'; end if;

  update public.transactions set quantity = 999;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'B updated A''s transaction'; end if;

  delete from public.transactions;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'B deleted A''s transaction'; end if;

  -- B forging a row owned by A must be rejected by the INSERT policy.
  begin
    insert into public.portfolios (user_id, name)
    values ('00000000-0000-0000-0000-00000000000a', 'forged');
    raise exception 'B inserted a row owned by A';
  exception when insufficient_privilege then null; -- expected: RLS violation
  end;

  -- B writing into A's portfolio (with B's own user_id) must fail the composite FK.
  begin
    insert into public.transactions (portfolio_id, trade_date, type, symbol, quantity, price_usd, usd_thb)
    values ('00000000-0000-0000-0000-0000000000a1', '2026-01-02', 'BUY', 'AAPL', 1, 1, 33);
    raise exception 'B added a transaction to A''s portfolio';
  exception when foreign_key_violation then null; -- expected
  end;

  -- B can't write into A's ledger through write_ledger either: A's portfolio
  -- is invisible, so the version check fails before anything is written.
  begin
    perform public.write_ledger('00000000-0000-0000-0000-0000000000a1', 0,
      p_delete_ids => array(select id from public.transactions));
    raise exception 'B called write_ledger on A''s portfolio';
  exception when serialization_failure then null; -- expected
  end;

  -- Shared market cache: readable, but not writable from a client.
  begin
    insert into public.quotes (symbol, price) values ('NVDA', 1);
    raise exception 'client wrote to quotes';
  exception when insufficient_privilege then null; -- expected: no grant
  end;

  -- Sign-in/sign-up counters: a client must not read or reset them.
  begin
    perform 1 from public.rate_limits;
    raise exception 'client read rate_limits';
  exception when insufficient_privilege then null; -- expected: no grant
  end;
  begin
    perform public.hit_rate_limit('sign-in:x', 1000, 1);
    raise exception 'client called hit_rate_limit';
  exception when insufficient_privilege then null; -- expected: no execute
  end;
end $$;

-- ── new rows get the next seq (order within a day), after existing ones ──
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
insert into public.transactions (portfolio_id, trade_date, type, symbol, quantity, price_usd, usd_thb)
values ('00000000-0000-0000-0000-0000000000a1', '2026-01-02', 'SELL', 'NVDA', 1, 110, 33);
do $$
begin
  if (select array_agg(type order by seq) from public.transactions) <> array['BUY', 'SELL'] then
    raise exception 'seq does not follow entry order';
  end if;
end $$;

-- ── signed-out visitor (anon): no access to any table ──
set local role anon;
do $$
begin
  perform 1 from public.transactions;
  raise exception 'anon can read transactions';
exception when insufficient_privilege then null; -- expected
end $$;

reset role;
select 'RLS OK' as result;
rollback;
