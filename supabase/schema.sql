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

-- Fixed invoice issuer details printed on every bill.
create table if not exists public.billing_profile (
  id text primary key check (id = 'main'),
  business_name text not null,
  branch_name text not null,
  address text not null,
  phone text not null default '',
  gstin text not null default '',
  pan text not null default ''
);

insert into public.billing_profile (id, business_name, branch_name, address, phone, gstin, pan)
values (
  'main',
  'MAA SARADA INTERNATIONAL',
  'M/S MAA SARADA INTERNATIONAL',
  'ROOM NO. 7 , 109 LENIN SARANI KOLKATA 700 013',
  '2215-6922,2283-7578',
  '19AFYPD7039M1ZL',
  'AFYPD7039M'
)
on conflict (id) do nothing;

revoke all on public.billing_profile from public, anon, authenticated;
grant select on public.billing_profile to anon, authenticated;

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

-- Normalized tables mirrored from the app's shared workspace JSON.
create table if not exists public.billing_companies (
  company_id text primary key,
  customer_code text not null default '',
  company_name text not null,
  address text not null default '',
  gstin text not null default '',
  phone text not null default '',
  fuel_percent numeric(8,3) not null default 0,
  tax_percent numeric(8,3) not null default 18,
  is_igst boolean not null default false
);

create table if not exists public.bill_records (
  bill_key text primary key,
  company_id text not null references public.billing_companies(company_id) on delete cascade,
  billing_month text not null check (billing_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  bill_number text not null,
  invoice_number text,
  updated_at timestamptz not null default now(),
  unique (company_id, billing_month, bill_number)
);

create table if not exists public.bill_entries (
  entry_id text primary key,
  bill_key text not null references public.bill_records(bill_key) on delete cascade,
  company_id text not null references public.billing_companies(company_id) on delete cascade,
  billing_month text not null check (billing_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  cn_number text not null,
  booking_date date,
  destination text not null default '',
  distance_km numeric(12,2) not null default 0,
  pieces integer not null default 1,
  weight_kg numeric(12,3) not null default 0,
  cargo_type text not null default '',
  freight_amount numeric(14,2) not null default 0,
  pod_received boolean not null default false,
  updated_at timestamptz not null default now()
);

create index if not exists bill_entries_bill_key_idx on public.bill_entries(bill_key);
create index if not exists bill_entries_company_month_idx on public.bill_entries(company_id, billing_month);

-- One summary row per invoice; GST, fuel and rounding are derived from the entries.
create or replace view public.bill_reports as
with bill_totals as (
  select
    b.bill_key,
    b.company_id,
    c.company_name,
    b.billing_month,
    b.bill_number,
    b.invoice_number,
    c.fuel_percent,
    c.tax_percent,
    c.is_igst,
    count(e.entry_id)::integer as entry_count,
    coalesce(sum(e.freight_amount), 0)::numeric(14,2) as freight_total
  from public.bill_records b
  join public.billing_companies c on c.company_id = b.company_id
  left join public.bill_entries e on e.bill_key = b.bill_key
  group by b.bill_key, b.company_id, c.company_name, b.billing_month,
           b.bill_number, b.invoice_number, c.fuel_percent, c.tax_percent, c.is_igst
), charges as (
  select *,
    round(freight_total * fuel_percent / 100, 2) as fuel_total
  from bill_totals
), tax as (
  select *,
    round((freight_total + fuel_total) * tax_percent / 100, 2) as gst_total
  from charges
)
select
  bill_key,
  company_id,
  company_name,
  billing_month,
  bill_number,
  invoice_number,
  entry_count,
  freight_total,
  fuel_percent,
  fuel_total,
  tax_percent,
  is_igst,
  case when is_igst then gst_total else 0 end as igst_total,
  case when is_igst then 0 else round(gst_total / 2, 2) end as cgst_total,
  case when is_igst then 0 else gst_total - round(gst_total / 2, 2) end as sgst_total,
  freight_total + fuel_total + gst_total as total_before_rounding,
  round(freight_total + fuel_total + gst_total, 0) as grand_total,
  round(freight_total + fuel_total + gst_total, 0) -
    (freight_total + fuel_total + gst_total) as coin_adjustment
from tax;

-- Only the aggregate view is exposed via the Data API. Base tables are maintained
-- by the trigger below and remain directly writable only by database admins.
revoke all on public.billing_companies, public.bill_records, public.bill_entries
  from public, anon, authenticated;
grant select on public.bill_reports to anon, authenticated;

create or replace function public.sync_billing_workspace_tables()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $sync$
declare
  company jsonb;
  entry jsonb;
  bill record;
  company_id_value text;
  month_value text;
  bill_number_value text;
  bill_key_value text;
  invoice_value text;
  bill_type_value text;
begin
  delete from public.bill_entries where entry_id is not null;
  delete from public.bill_records where bill_key is not null;
  delete from public.billing_companies where company_id is not null;

  for company in
    select value from jsonb_array_elements(coalesce(new.data->'companies', '[]'::jsonb))
  loop
    insert into public.billing_companies (
      company_id, customer_code, company_name, address, gstin, phone,
      fuel_percent, tax_percent, is_igst
    ) values (
      company->>'id', coalesce(company->>'code', ''), coalesce(company->>'name', ''),
      coalesce(company->>'addr', ''), coalesce(company->>'gst', ''), coalesce(company->>'phone', ''),
      coalesce(nullif(company->>'fuel', '')::numeric, 0),
      coalesce(nullif(company->>'tax', '')::numeric, 18),
      coalesce(nullif(company->>'ig', '')::boolean, false)
    );
  end loop;

  for company in
    select value from jsonb_array_elements(coalesce(new.data->'cashCustomers', '[]'::jsonb))
  loop
    insert into public.billing_companies (
      company_id, customer_code, company_name, address, gstin, phone,
      fuel_percent, tax_percent, is_igst
    ) values (
      company->>'id', '', coalesce(company->>'name', ''), coalesce(company->>'addr', ''),
      coalesce(company->>'gst', ''), '', 0, 18, false
    );
  end loop;

  for bill in
    select key, value from jsonb_each(coalesce(new.data->'bills', '{}'::jsonb))
  loop
    company_id_value := split_part(bill.key, '|', 1);
    month_value := split_part(bill.key, '|', 2);
    bill_type_value := split_part(bill.key, '|', 3);
    bill_number_value := case
      when bill_type_value = 'cash' then 'cash-' || coalesce(nullif(split_part(bill.key, '|', 4), ''), '1')
      when array_length(string_to_array(bill.key, '|'), 1) > 2 then split_part(bill.key, '|', 3)
      else '1'
    end;
    bill_key_value := company_id_value || '|' || month_value || '|' || bill_number_value;
    invoice_value := bill.value #>> '{}';

    if exists (select 1 from public.billing_companies where company_id = company_id_value) then
      insert into public.bill_records (bill_key, company_id, billing_month, bill_number, invoice_number)
      values (bill_key_value, company_id_value, month_value, bill_number_value, invoice_value)
      on conflict (bill_key) do update set invoice_number = coalesce(excluded.invoice_number, public.bill_records.invoice_number), updated_at = now();
    end if;
  end loop;

  for entry in
    select value from jsonb_array_elements(coalesce(new.data->'entries', '[]'::jsonb))
  loop
    company_id_value := entry->>'co';
    month_value := entry->>'month';
    bill_type_value := coalesce(nullif(entry->>'billType', ''), 'credit');
    bill_number_value := case
      when bill_type_value = 'cash' then 'cash-' || coalesce(nullif(entry->>'billId', ''), '1')
      else coalesce(nullif(entry->>'billId', ''), '1')
    end;
    bill_key_value := company_id_value || '|' || month_value || '|' || bill_number_value;

    if exists (select 1 from public.billing_companies where company_id = company_id_value) then
      invoice_value := case
        when bill_type_value = 'cash' then new.data->'bills'->>(company_id_value || '|' || month_value || '|cash|' || coalesce(nullif(entry->>'billId', ''), '1'))
        else coalesce(new.data->'bills'->>bill_key_value, new.data->'bills'->>(company_id_value || '|' || month_value))
      end;
      insert into public.bill_records (bill_key, company_id, billing_month, bill_number, invoice_number)
      values (bill_key_value, company_id_value, month_value, bill_number_value, invoice_value)
      on conflict (bill_key) do update set invoice_number = coalesce(excluded.invoice_number, public.bill_records.invoice_number);

      insert into public.bill_entries (
        entry_id, bill_key, company_id, billing_month, cn_number, booking_date,
        destination, distance_km, pieces, weight_kg, cargo_type, freight_amount, pod_received
      ) values (
        entry->>'id', bill_key_value, company_id_value, month_value,
        coalesce(entry->>'cn', ''), nullif(entry->>'date', '')::date,
        coalesce(entry->>'loc', ''), coalesce(nullif(entry->>'distance', '')::numeric, 0),
        coalesce(nullif(entry->>'pcs', '')::integer, 1), coalesce(nullif(entry->>'wt', '')::numeric, 0),
        coalesce(entry->>'type', ''), coalesce(nullif(entry->>'amt', '')::numeric, 0),
        coalesce(nullif(entry->>'pod', '')::boolean, false)
      );
    end if;
  end loop;

  return new;
end;
$sync$;

drop trigger if exists sync_billing_workspace_tables on public.billing_workspace;
create trigger sync_billing_workspace_tables
  after insert or update of data on public.billing_workspace
  for each row execute function public.sync_billing_workspace_tables();

-- Backfill normalized tables from a shared workspace that already exists.
update public.billing_workspace set data = data where id = 'main';
