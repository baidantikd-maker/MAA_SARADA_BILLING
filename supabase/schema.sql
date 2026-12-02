-- Run this once in the Supabase SQL Editor for the project.
create table if not exists public.billing_data (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{"companies":[],"entries":[],"bills":{},"seq":{},"prefix":"INV"}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.billing_data enable row level security;

grant select, insert, update, delete on public.billing_data to authenticated;

drop policy if exists "Users can read their own billing data" on public.billing_data;
create policy "Users can read their own billing data"
  on public.billing_data for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their own billing data" on public.billing_data;
create policy "Users can create their own billing data"
  on public.billing_data for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own billing data" on public.billing_data;
create policy "Users can update their own billing data"
  on public.billing_data for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own billing data" on public.billing_data;
create policy "Users can delete their own billing data"
  on public.billing_data for delete to authenticated
  using ((select auth.uid()) = user_id);
