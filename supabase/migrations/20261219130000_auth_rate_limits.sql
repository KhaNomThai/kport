-- Per-visitor limits on sign-in and sign-up attempts.
-- Sign-up uses the Auth admin API, which Supabase doesn't rate limit, and
-- sign-in is called from the server, where Supabase only sees Vercel's IPs
-- (one visitor could use up the limit for everyone). So the app limits by
-- the visitor's IP itself. The count lives in Postgres because serverless
-- instances share no memory.

create table public.rate_limits (
  key text primary key, -- action and visitor, e.g. 'sign-in:203.0.113.7'
  window_start timestamptz not null default now(),
  hits integer not null default 0
);

alter table public.rate_limits enable row level security;
-- No policies: only the server's secret key (service_role) uses it.
revoke all on public.rate_limits from anon, authenticated;
grant select, insert, update, delete on public.rate_limits to service_role;

-- Counts one hit for p_key in a fixed window of p_window_seconds and says
-- whether it is still within p_max. The upsert locks the row, so two
-- requests at once can't both slip under the limit. Rows idle for a day are
-- removed on the way (every window is far shorter than that).
create function public.hit_rate_limit(
  p_key text,
  p_max integer,
  p_window_seconds integer
)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  delete from public.rate_limits where window_start < now() - interval '1 day';

  insert into public.rate_limits as r (key, window_start, hits)
  values (p_key, now(), 1)
  on conflict (key) do update set
    -- Both expressions read the row as it was before this hit.
    window_start = case
      when r.window_start <= now() - make_interval(secs => p_window_seconds)
        then now()
      else r.window_start
    end,
    hits = case
      when r.window_start <= now() - make_interval(secs => p_window_seconds)
        then 1
      else r.hits + 1
    end
  returning hits <= p_max;
$$;

revoke execute on function public.hit_rate_limit(text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.hit_rate_limit(text, integer, integer)
  to service_role;
