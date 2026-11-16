-- Ottoimpianti V1 database foundation
-- Run in a NEW Supabase project's SQL Editor.
-- Security model: roles are database-controlled; all business tables use RLS.

create extension if not exists pgcrypto;

do $$ begin
  create type public.user_role as enum ('worker', 'supervisor', 'admin');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.job_status as enum ('planned', 'active', 'completed', 'cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.report_status as enum ('draft', 'submitted', 'approved', 'rejected');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.stock_movement_type as enum (
    'delivery',
    'job_use',
    'return',
    'damage',
    'adjustment'
  );
exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  phone text,
  role public.user_role not null default 'worker',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.job_sites (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  client_name text not null,
  address text not null,
  city text not null,
  status public.job_status not null default 'planned',
  start_date date,
  end_date date,
  notes text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.job_assignments (
  id uuid primary key default gen_random_uuid(),
  job_site_id uuid not null references public.job_sites(id) on delete cascade,
  worker_id uuid not null references public.profiles(id) on delete cascade,
  assigned_on date not null default current_date,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(job_site_id, worker_id, assigned_on)
);

create table if not exists public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  sku text not null unique,
  name text not null,
  category text not null,
  unit text not null,
  min_stock numeric(14,3) not null default 0 check (min_stock >= 0),
  purchase_price numeric(14,4) not null default 0 check (purchase_price >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.daily_reports (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.profiles(id),
  job_site_id uuid not null references public.job_sites(id),
  work_date date not null,
  start_time time not null,
  end_time time not null,
  break_minutes integer not null default 0 check (break_minutes between 0 and 720),
  description text not null check (char_length(description) >= 10),
  problems text,
  notes text,
  status public.report_status not null default 'draft',
  submitted_at timestamptz,
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  rejection_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_time > start_time),
  unique(worker_id, job_site_id, work_date)
);

create table if not exists public.report_materials (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.daily_reports(id) on delete cascade,
  item_id uuid not null references public.inventory_items(id),
  quantity numeric(14,3) not null check (quantity > 0),
  created_at timestamptz not null default now(),
  unique(report_id, item_id)
);

create table if not exists public.report_photos (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.daily_reports(id) on delete cascade,
  storage_path text not null,
  phase text check (phase in ('before', 'during', 'after')),
  created_at timestamptz not null default now()
);

create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.inventory_items(id),
  movement_type public.stock_movement_type not null,
  quantity_delta numeric(14,3) not null check (quantity_delta <> 0),
  job_site_id uuid references public.job_sites(id),
  worker_id uuid references public.profiles(id),
  report_id uuid references public.daily_reports(id),
  notes text,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id),
  action text not null,
  entity_type text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_assignments_worker_active
  on public.job_assignments(worker_id, active);

create index if not exists idx_reports_worker_date
  on public.daily_reports(worker_id, work_date desc);

create index if not exists idx_reports_site_date
  on public.daily_reports(job_site_id, work_date desc);

create index if not exists idx_stock_item_date
  on public.stock_movements(item_id, created_at desc);

create or replace view public.inventory_balance
with (security_invoker = true)
as
select
  i.id,
  i.sku,
  i.name,
  i.category,
  i.unit,
  i.min_stock,
  i.purchase_price,
  i.active,
  coalesce(sum(m.quantity_delta), 0)::numeric(14,3) as quantity,
  (coalesce(sum(m.quantity_delta), 0) * i.purchase_price)::numeric(16,2) as stock_value
from public.inventory_items i
left join public.stock_movements m on m.item_id = i.id
group by i.id;

create or replace function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid() and active = true
$$;

create or replace function public.is_management()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_user_role() in ('supervisor', 'admin'), false)
$$;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated on public.profiles;
create trigger trg_profiles_updated
before update on public.profiles
for each row execute function public.touch_updated_at();

drop trigger if exists trg_job_sites_updated on public.job_sites;
create trigger trg_job_sites_updated
before update on public.job_sites
for each row execute function public.touch_updated_at();

drop trigger if exists trg_inventory_updated on public.inventory_items;
create trigger trg_inventory_updated
before update on public.inventory_items
for each row execute function public.touch_updated_at();

drop trigger if exists trg_reports_updated on public.daily_reports;
create trigger trg_reports_updated
before update on public.daily_reports
for each row execute function public.touch_updated_at();

-- Automatically create a safe worker profile when a new auth user is created.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(coalesce(new.email, 'Tecnico'), '@', 1)),
    'worker'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- RLS
alter table public.profiles enable row level security;
alter table public.job_sites enable row level security;
alter table public.job_assignments enable row level security;
alter table public.inventory_items enable row level security;
alter table public.daily_reports enable row level security;
alter table public.report_materials enable row level security;
alter table public.report_photos enable row level security;
alter table public.stock_movements enable row level security;
alter table public.audit_log enable row level security;

-- Profiles: users can see themselves. Management can see all.
drop policy if exists profiles_select_self_or_management on public.profiles;
create policy profiles_select_self_or_management
on public.profiles for select
to authenticated
using (id = auth.uid() or public.is_management());

-- Only admins manage roles/profile records directly.
drop policy if exists profiles_admin_write on public.profiles;
create policy profiles_admin_write
on public.profiles for all
to authenticated
using (public.current_user_role() = 'admin')
with check (public.current_user_role() = 'admin');

-- Job sites: management sees all; workers see assigned sites.
drop policy if exists job_sites_select_allowed on public.job_sites;
create policy job_sites_select_allowed
on public.job_sites for select
to authenticated
using (
  public.is_management()
  or exists (
    select 1
    from public.job_assignments a
    where a.job_site_id = job_sites.id
      and a.worker_id = auth.uid()
      and a.active = true
  )
);

drop policy if exists job_sites_management_write on public.job_sites;
create policy job_sites_management_write
on public.job_sites for all
to authenticated
using (public.is_management())
with check (public.is_management());

-- Assignments.
drop policy if exists assignments_select_allowed on public.job_assignments;
create policy assignments_select_allowed
on public.job_assignments for select
to authenticated
using (worker_id = auth.uid() or public.is_management());

drop policy if exists assignments_management_write on public.job_assignments;
create policy assignments_management_write
on public.job_assignments for all
to authenticated
using (public.is_management())
with check (public.is_management());

-- Inventory catalogue can be read by authenticated active users.
drop policy if exists inventory_select_authenticated on public.inventory_items;
create policy inventory_select_authenticated
on public.inventory_items for select
to authenticated
using (public.current_user_role() is not null);

drop policy if exists inventory_management_write on public.inventory_items;
create policy inventory_management_write
on public.inventory_items for all
to authenticated
using (public.is_management())
with check (public.is_management());

-- Reports.
drop policy if exists reports_select_allowed on public.daily_reports;
create policy reports_select_allowed
on public.daily_reports for select
to authenticated
using (worker_id = auth.uid() or public.is_management());

drop policy if exists reports_worker_insert on public.daily_reports;
create policy reports_worker_insert
on public.daily_reports for insert
to authenticated
with check (
  worker_id = auth.uid()
  and status = 'draft'
  and exists (
    select 1 from public.job_assignments a
    where a.job_site_id = daily_reports.job_site_id
      and a.worker_id = auth.uid()
      and a.active = true
  )
);

-- Workers can only edit their own editable report states.
-- The new row may be draft or submitted, allowing submission but not approval.
drop policy if exists reports_worker_update_editable on public.daily_reports;
create policy reports_worker_update_editable
on public.daily_reports for update
to authenticated
using (
  worker_id = auth.uid()
  and status in ('draft', 'rejected')
)
with check (
  worker_id = auth.uid()
  and status in ('draft', 'submitted')
  and approved_by is null
  and approved_at is null
);

drop policy if exists reports_management_update on public.daily_reports;
create policy reports_management_update
on public.daily_reports for update
to authenticated
using (public.is_management())
with check (public.is_management());

-- Report materials inherit report access.
drop policy if exists report_materials_select_allowed on public.report_materials;
create policy report_materials_select_allowed
on public.report_materials for select
to authenticated
using (
  exists (
    select 1 from public.daily_reports r
    where r.id = report_materials.report_id
      and (r.worker_id = auth.uid() or public.is_management())
  )
);

drop policy if exists report_materials_worker_insert on public.report_materials;
create policy report_materials_worker_insert
on public.report_materials for insert
to authenticated
with check (
  exists (
    select 1 from public.daily_reports r
    where r.id = report_materials.report_id
      and r.worker_id = auth.uid()
      and r.status in ('draft', 'rejected')
  )
);

drop policy if exists report_materials_worker_delete on public.report_materials;
create policy report_materials_worker_delete
on public.report_materials for delete
to authenticated
using (
  exists (
    select 1 from public.daily_reports r
    where r.id = report_materials.report_id
      and r.worker_id = auth.uid()
      and r.status in ('draft', 'rejected')
  )
);

drop policy if exists report_materials_management_write on public.report_materials;
create policy report_materials_management_write
on public.report_materials for all
to authenticated
using (public.is_management())
with check (public.is_management());

-- Photos inherit report access.
drop policy if exists report_photos_select_allowed on public.report_photos;
create policy report_photos_select_allowed
on public.report_photos for select
to authenticated
using (
  exists (
    select 1 from public.daily_reports r
    where r.id = report_photos.report_id
      and (r.worker_id = auth.uid() or public.is_management())
  )
);

drop policy if exists report_photos_worker_insert on public.report_photos;
create policy report_photos_worker_insert
on public.report_photos for insert
to authenticated
with check (
  exists (
    select 1 from public.daily_reports r
    where r.id = report_photos.report_id
      and r.worker_id = auth.uid()
      and r.status in ('draft', 'rejected')
  )
);

drop policy if exists report_photos_worker_delete on public.report_photos;
create policy report_photos_worker_delete
on public.report_photos for delete
to authenticated
using (
  exists (
    select 1 from public.daily_reports r
    where r.id = report_photos.report_id
      and r.worker_id = auth.uid()
      and r.status in ('draft', 'rejected')
  )
);

-- Stock movement history: management only in V1.
drop policy if exists stock_movements_management_select on public.stock_movements;
create policy stock_movements_management_select
on public.stock_movements for select
to authenticated
using (public.is_management());

drop policy if exists stock_movements_management_insert on public.stock_movements;
create policy stock_movements_management_insert
on public.stock_movements for insert
to authenticated
with check (public.is_management() and created_by = auth.uid());

-- Audit log: admins can read it; direct client writes are not allowed.
drop policy if exists audit_admin_select on public.audit_log;
create policy audit_admin_select
on public.audit_log for select
to authenticated
using (public.current_user_role() = 'admin');

-- Submit a report without allowing workers to approve it.
create or replace function public.submit_daily_report(p_report_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.daily_reports;
begin
  select * into r
  from public.daily_reports
  where id = p_report_id
  for update;

  if not found then
    raise exception 'Report not found';
  end if;

  if r.worker_id <> auth.uid() then
    raise exception 'Not allowed';
  end if;

  if r.status not in ('draft', 'rejected') then
    raise exception 'Report cannot be submitted from current state';
  end if;

  update public.daily_reports
  set status = 'submitted',
      submitted_at = now(),
      rejection_note = null
  where id = p_report_id;

  insert into public.audit_log(actor_id, action, entity_type, entity_id)
  values (auth.uid(), 'report_submitted', 'daily_report', p_report_id::text);
end;
$$;

revoke all on function public.submit_daily_report(uuid) from public;
grant execute on function public.submit_daily_report(uuid) to authenticated;

-- Approval is atomic:
-- locks the report + inventory item rows, checks available balances,
-- records stock usage and approves the report in one transaction.
create or replace function public.approve_daily_report(p_report_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.daily_reports;
  material record;
  available numeric(14,3);
begin
  if not public.is_management() then
    raise exception 'Management permission required';
  end if;

  select * into r
  from public.daily_reports
  where id = p_report_id
  for update;

  if not found then
    raise exception 'Report not found';
  end if;

  if r.status <> 'submitted' then
    raise exception 'Only submitted reports can be approved';
  end if;

  for material in
    select rm.item_id, rm.quantity, i.name
    from public.report_materials rm
    join public.inventory_items i on i.id = rm.item_id
    where rm.report_id = p_report_id
    order by rm.item_id
  loop
    perform 1
    from public.inventory_items
    where id = material.item_id
    for update;

    select coalesce(sum(sm.quantity_delta), 0)
    into available
    from public.stock_movements sm
    where sm.item_id = material.item_id;

    if available < material.quantity then
      raise exception 'Insufficient stock for %: available %, requested %',
        material.name, available, material.quantity;
    end if;
  end loop;

  insert into public.stock_movements (
    item_id,
    movement_type,
    quantity_delta,
    job_site_id,
    worker_id,
    report_id,
    notes,
    created_by
  )
  select
    rm.item_id,
    'job_use',
    -rm.quantity,
    r.job_site_id,
    r.worker_id,
    r.id,
    'Generated from approved daily report',
    auth.uid()
  from public.report_materials rm
  where rm.report_id = r.id;

  update public.daily_reports
  set status = 'approved',
      approved_by = auth.uid(),
      approved_at = now(),
      rejection_note = null
  where id = r.id;

  insert into public.audit_log(actor_id, action, entity_type, entity_id)
  values (auth.uid(), 'report_approved', 'daily_report', r.id::text);
end;
$$;

revoke all on function public.approve_daily_report(uuid) from public;
grant execute on function public.approve_daily_report(uuid) to authenticated;

create or replace function public.reject_daily_report(
  p_report_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_management() then
    raise exception 'Management permission required';
  end if;

  if p_reason is null or char_length(trim(p_reason)) < 3 then
    raise exception 'A rejection reason is required';
  end if;

  update public.daily_reports
  set status = 'rejected',
      rejection_note = trim(p_reason),
      approved_by = null,
      approved_at = null
  where id = p_report_id
    and status = 'submitted';

  if not found then
    raise exception 'Submitted report not found';
  end if;

  insert into public.audit_log(actor_id, action, entity_type, entity_id, metadata)
  values (
    auth.uid(),
    'report_rejected',
    'daily_report',
    p_report_id::text,
    jsonb_build_object('reason', trim(p_reason))
  );
end;
$$;

revoke all on function public.reject_daily_report(uuid, text) from public;
grant execute on function public.reject_daily_report(uuid, text) to authenticated;
