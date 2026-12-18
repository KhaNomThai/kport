-- Username sign-in. Supabase Auth only knows email + password, so each user has
-- a profile row mapping their username to their auth user. The login action
-- looks the username up here (with the secret key) to find the email to sign in
-- with. This survives the user later swapping their placeholder email for a real one.

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- Same rule as the app's zod schema (src/lib/auth/username.ts).
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles: read own" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = user_id);

-- No insert/update policy on purpose: only the trigger below writes usernames.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
-- Login runs before there is a session, so it resolves username → user with the secret key.
grant select on public.profiles to service_role;

-- Creating the profile in the same transaction as the auth user means a taken
-- username fails the whole sign-up: no half-created accounts.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.raw_user_meta_data ? 'username' then
    insert into public.profiles (user_id, username)
    values (new.id, new.raw_user_meta_data ->> 'username');
  end if;
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
