-- Shared, no-login billing workspace.
-- This intentionally gives the public anon API role read/write access to the
-- single app workspace. Anyone who can reach this Supabase project can read
-- and change its billing data. Do not use this policy for private deployments.

create table if not exists public.billing_workspace (
  id text primary key check (id = 'main'),
  data jsonb not null default '{"companies":[],"entries":[],"bills":{},"seq":{},"prefix":"INV"}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.billing_workspace enable row level security;
grant select, insert, update on public.billing_workspace to anon, authenticated;

drop policy if exists "Public can read shared billing workspace" on public.billing_workspace;
create policy "Public can read shared billing workspace"
  on public.billing_workspace for select to anon, authenticated
  using (id = 'main');

drop policy if exists "Public can create shared billing workspace" on public.billing_workspace;
create policy "Public can create shared billing workspace"
  on public.billing_workspace for insert to anon, authenticated
  with check (id = 'main');

drop policy if exists "Public can update shared billing workspace" on public.billing_workspace;
create policy "Public can update shared billing workspace"
  on public.billing_workspace for update to anon, authenticated
  using (id = 'main')
  with check (id = 'main');

-- If the earlier per-user table exists with exactly one billing record, copy
-- it into the new shared workspace once. The old table and its RLS stay intact.
do $$
declare
  prior_record_count integer;
begin
  if to_regclass('public.billing_data') is not null then
    execute 'select count(*) from public.billing_data' into prior_record_count;
    if prior_record_count = 1 then
      execute $migrate$
        insert into public.billing_workspace (id, data, updated_at)
        select 'main', data, updated_at
        from public.billing_data
        where true
        limit 1
        on conflict (id) do nothing
      $migrate$;
    end if;
  end if;
end
$$;
