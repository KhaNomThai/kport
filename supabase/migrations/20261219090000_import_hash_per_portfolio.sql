-- Multi-portfolio: the same CSV may be imported into two different portfolios,
-- so duplicate detection is per portfolio, not per user.
-- A unique index (not a constraint) so it can be created ahead of the deploy
-- with "if not exists"; ON CONFLICT (portfolio_id, import_hash) uses it the same way.
create unique index if not exists transactions_portfolio_id_import_hash_key
  on public.transactions (portfolio_id, import_hash);
alter table public.transactions
  drop constraint if exists transactions_user_id_import_hash_key;
