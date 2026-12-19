-- write_ledger check: ledger writes are atomic and refuse a stale version.
-- Runs inside a transaction and ROLLS BACK; any failed check raises an
-- exception, success prints 'LEDGER OK'. Run it like rls_check.sql.

begin;

insert into auth.users (id, email, aud, role)
values ('00000000-0000-0000-0000-00000000000a', 'ledger-a@test.invalid', 'authenticated', 'authenticated');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
insert into public.portfolios (id, name) values ('00000000-0000-0000-0000-0000000000a1', 'MyPort');

do $$
declare
  p constant uuid := '00000000-0000-0000-0000-0000000000a1';
  n int;
  buy uuid;
begin
  if (select ledger_version from public.portfolios where id = p) <> 0 then
    raise exception 'a new portfolio should start at version 0';
  end if;

  -- Insert two rows: they keep the array order (seq) and bump the version.
  n := public.write_ledger(p, 0, '[
    {"trade_date":"2026-01-02","type":"BUY","symbol":"NVDA","quantity":2,"price_usd":100,"usd_thb":33,"import_hash":"h1"},
    {"trade_date":"2026-01-02","type":"SELL","symbol":"NVDA","quantity":1,"price_usd":110,"usd_thb":33}
  ]');
  if n <> 2 then raise exception 'expected 2 inserted, got %', n; end if;
  if (select array_agg(type order by seq) from public.transactions) <> array['BUY', 'SELL'] then
    raise exception 'inserted rows lost their order';
  end if;
  if (select fee_usd from public.transactions where type = 'SELL') <> 0 then
    raise exception 'a missing fee should be 0';
  end if;
  if (select ledger_version from public.portfolios where id = p) <> 1 then
    raise exception 'a write should bump the version';
  end if;

  -- A write checked against the old version must change nothing.
  begin
    perform public.write_ledger(p, 0, '[{"trade_date":"2026-01-03","type":"BUY","symbol":"AAPL","quantity":1,"price_usd":1,"usd_thb":33}]');
    raise exception 'a stale version was accepted';
  exception when serialization_failure then null; -- expected
  end;
  if (select count(*) from public.transactions) <> 2 then
    raise exception 'the stale write inserted rows';
  end if;

  -- The same import again: its hash is skipped, nothing inserted.
  n := public.write_ledger(p, 1, '[{"trade_date":"2026-01-02","type":"BUY","symbol":"NVDA","quantity":2,"price_usd":100,"usd_thb":33,"import_hash":"h1"}]');
  if n <> 0 then raise exception 'a duplicate import_hash was inserted'; end if;

  -- Update by id keeps seq; delete by id.
  select id into buy from public.transactions where type = 'BUY';
  perform public.write_ledger(p, 2, jsonb_build_array(jsonb_build_object(
    'id', buy, 'trade_date', '2026-01-02', 'type', 'BUY', 'symbol', 'NVDA',
    'quantity', 3, 'price_usd', 100, 'fee_usd', 1, 'usd_thb', 33)));
  if (select quantity from public.transactions where id = buy) <> 3 then
    raise exception 'update by id did not apply';
  end if;
  if (select array_agg(type order by seq) from public.transactions) <> array['BUY', 'SELL'] then
    raise exception 'an update moved the row in the day';
  end if;
  perform public.write_ledger(p, 3, p_delete_ids => array[buy]);
  if exists (select 1 from public.transactions where id = buy) then
    raise exception 'delete by id did not apply';
  end if;
end $$;

-- A signed-out visitor can't call it.
set local role anon;
do $$
begin
  perform public.write_ledger('00000000-0000-0000-0000-0000000000a1', 4);
  raise exception 'anon called write_ledger';
exception when insufficient_privilege then null; -- expected: no execute
end $$;

reset role;
select 'LEDGER OK' as result;
rollback;
