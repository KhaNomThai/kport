-- The secret key acts as service_role, which bypasses RLS but still needs table
-- privileges, and this project grants none by default. Grant only what the
-- price refresh job uses:
--   quotes / fx_rates: read the cache age and upsert fresh values
--   transactions:      read-only, so the daily cron can find every held symbol
grant select, insert, update on public.quotes, public.fx_rates to service_role;
grant select on public.transactions to service_role;
