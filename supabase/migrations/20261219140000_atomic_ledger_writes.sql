-- Ledger writes that can't race. The app checks a change against the whole
-- ledger in TypeScript (the calc engine is the only place that knows average
-- cost), then writes. Two tabs saving at once could both pass the check on
-- the same old ledger and together oversell. So each write now names the
-- ledger_version it was checked against, and write_ledger applies it only if
-- no other write came first; otherwise the app re-reads and checks again.

alter table public.portfolios
  add column ledger_version bigint not null default 0;

-- p_rows: transactions as JSON objects keyed by column name. With "id" the row
-- is updated, without it inserted (in array order, so seq follows it).
-- Duplicate import_hash rows are skipped. Returns how many rows were inserted.
-- Security invoker: RLS still scopes every statement to the caller's rows.
create function public.write_ledger(
  p_portfolio_id uuid,
  p_version bigint,
  p_rows jsonb default '[]',
  p_delete_ids uuid[] default '{}'
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  inserted integer;
begin
  -- Check and bump in one statement: the row lock makes a second writer wait,
  -- then see the bumped version and stop here. Someone else's portfolio is
  -- invisible under RLS, so it lands here too.
  update public.portfolios
     set ledger_version = ledger_version + 1
   where id = p_portfolio_id and ledger_version = p_version;
  if not found then
    raise exception 'ledger changed since it was checked'
      using errcode = '40001'; -- serialization_failure: re-read and retry
  end if;

  delete from public.transactions
   where portfolio_id = p_portfolio_id and id = any (p_delete_ids);

  update public.transactions t set
    trade_date = r.trade_date,
    type = r.type,
    symbol = r.symbol,
    quantity = r.quantity,
    price_usd = r.price_usd,
    fee_usd = r.fee_usd,
    usd_thb = r.usd_thb
  from jsonb_array_elements(p_rows) e,
       jsonb_populate_record(null::public.transactions, e.value) r
  where r.id is not null and t.id = r.id and t.portfolio_id = p_portfolio_id;

  insert into public.transactions
    (portfolio_id, trade_date, type, symbol, quantity, price_usd, fee_usd, usd_thb, import_hash)
  select p_portfolio_id, r.trade_date, r.type, r.symbol, r.quantity,
         r.price_usd, coalesce(r.fee_usd, 0), r.usd_thb, r.import_hash
  from jsonb_array_elements(p_rows) with ordinality e (value, ord),
       jsonb_populate_record(null::public.transactions, e.value) r
  where r.id is null
  order by e.ord
  on conflict (portfolio_id, import_hash) do nothing;
  get diagnostics inserted = row_count;
  return inserted;
end;
$$;

revoke execute on function public.write_ledger(uuid, bigint, jsonb, uuid[])
  from public, anon;
grant execute on function public.write_ledger(uuid, bigint, jsonb, uuid[])
  to authenticated;
