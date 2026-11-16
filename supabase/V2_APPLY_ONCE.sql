-- 004_admin_jobsite_management.sql
-- Atomic job-site assignment helpers for management users.

create or replace function public.assign_worker_to_job_site(
  p_job_site_id uuid,
  p_worker_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_existing_id uuid;
begin
  if not public.is_management() then
    raise exception 'Management permission required';
  end if;

  select role into v_role
  from public.profiles
  where id = p_worker_id
    and active = true;

  if v_role is null or v_role not in ('worker', 'supervisor') then
    raise exception 'Worker not found or inactive';
  end if;

  if not exists (
    select 1
    from public.job_sites
    where id = p_job_site_id
      and status <> 'cancelled'
  ) then
    raise exception 'Job site not found';
  end if;

  -- A worker has one active job-site assignment in the current app model.
  update public.job_assignments
  set active = false
  where worker_id = p_worker_id
    and active = true;

  select id into v_existing_id
  from public.job_assignments
  where job_site_id = p_job_site_id
    and worker_id = p_worker_id
    and assigned_on = current_date
  limit 1;

  if v_existing_id is not null then
    update public.job_assignments
    set active = true
    where id = v_existing_id;
  else
    insert into public.job_assignments (
      job_site_id,
      worker_id,
      assigned_on,
      active
    )
    values (
      p_job_site_id,
      p_worker_id,
      current_date,
      true
    );
  end if;

  insert into public.audit_log(
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata
  )
  values (
    auth.uid(),
    'worker_assigned',
    'job_site',
    p_job_site_id::text,
    jsonb_build_object('worker_id', p_worker_id)
  );
end;
$$;

revoke all on function public.assign_worker_to_job_site(uuid, uuid) from public;
grant execute on function public.assign_worker_to_job_site(uuid, uuid) to authenticated;


create or replace function public.remove_worker_from_job_site(
  p_job_site_id uuid,
  p_worker_id uuid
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

  update public.job_assignments
  set active = false
  where job_site_id = p_job_site_id
    and worker_id = p_worker_id
    and active = true;

  insert into public.audit_log(
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata
  )
  values (
    auth.uid(),
    'worker_unassigned',
    'job_site',
    p_job_site_id::text,
    jsonb_build_object('worker_id', p_worker_id)
  );
end;
$$;

revoke all on function public.remove_worker_from_job_site(uuid, uuid) from public;
grant execute on function public.remove_worker_from_job_site(uuid, uuid) to authenticated;
-- Worker account lifecycle + first-login password change.

alter table public.profiles
  add column if not exists must_change_password boolean not null default false;

create or replace function public.complete_password_change()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  update public.profiles
  set must_change_password = false,
      updated_at = now()
  where id = auth.uid();

  insert into public.audit_log(actor_id, action, entity_type, entity_id)
  values (auth.uid(), 'password_changed', 'profile', auth.uid()::text);
end;
$$;

revoke all on function public.complete_password_change() from public;
grant execute on function public.complete_password_change() to authenticated;

create or replace function public.set_worker_active(
  p_worker_id uuid,
  p_active boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.current_user_role() is distinct from 'admin' then
    raise exception 'Admin permission required';
  end if;

  if p_worker_id = auth.uid() and p_active = false then
    raise exception 'You cannot deactivate your own account';
  end if;

  update public.profiles
  set active = p_active,
      updated_at = now()
  where id = p_worker_id
    and role in ('worker', 'supervisor');

  if not found then
    raise exception 'Worker not found';
  end if;

  if p_active = false then
    update public.job_assignments
    set active = false
    where worker_id = p_worker_id
      and active = true;
  end if;

  insert into public.audit_log(actor_id, action, entity_type, entity_id, metadata)
  values (
    auth.uid(),
    case when p_active then 'worker_activated' else 'worker_deactivated' end,
    'profile',
    p_worker_id::text,
    jsonb_build_object('active', p_active)
  );
end;
$$;

revoke all on function public.set_worker_active(uuid, boolean) from public;
grant execute on function public.set_worker_active(uuid, boolean) to authenticated;

create or replace function public.set_worker_role(
  p_worker_id uuid,
  p_role public.user_role
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.current_user_role() is distinct from 'admin' then
    raise exception 'Admin permission required';
  end if;

  if p_role not in ('worker', 'supervisor') then
    raise exception 'Only worker or supervisor roles are allowed here';
  end if;

  update public.profiles
  set role = p_role,
      updated_at = now()
  where id = p_worker_id
    and role in ('worker', 'supervisor');

  if not found then
    raise exception 'Worker not found';
  end if;

  insert into public.audit_log(actor_id, action, entity_type, entity_id, metadata)
  values (
    auth.uid(),
    'worker_role_changed',
    'profile',
    p_worker_id::text,
    jsonb_build_object('role', p_role)
  );
end;
$$;

revoke all on function public.set_worker_role(uuid, public.user_role) from public;
grant execute on function public.set_worker_role(uuid, public.user_role) to authenticated;
-- Secure inventory movement entry from management UI.

create or replace function public.record_stock_movement(
  p_item_id uuid,
  p_movement_type public.stock_movement_type,
  p_quantity_delta numeric,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_balance numeric;
begin
  if not public.is_management() then
    raise exception 'Management permission required';
  end if;

  if p_quantity_delta is null or p_quantity_delta = 0 then
    raise exception 'Quantity cannot be zero';
  end if;

  if p_movement_type = 'delivery' and p_quantity_delta < 0 then
    raise exception 'Delivery quantity must be positive';
  end if;

  if p_movement_type = 'return' and p_quantity_delta < 0 then
    raise exception 'Return quantity must be positive';
  end if;

  if p_movement_type in ('job_use', 'damage') and p_quantity_delta > 0 then
    raise exception 'Usage/damage quantity must be negative';
  end if;

  perform 1 from public.inventory_items where id = p_item_id and active = true for update;
  if not found then raise exception 'Inventory item not found'; end if;

  select coalesce(sum(quantity_delta), 0)
  into v_balance
  from public.stock_movements
  where item_id = p_item_id;

  if v_balance + p_quantity_delta < 0 then
    raise exception 'Movement would make stock negative';
  end if;

  insert into public.stock_movements(
    item_id,
    movement_type,
    quantity_delta,
    notes,
    created_by
  ) values (
    p_item_id,
    p_movement_type,
    p_quantity_delta,
    nullif(trim(coalesce(p_notes, '')), ''),
    auth.uid()
  ) returning id into v_id;

  insert into public.audit_log(actor_id, action, entity_type, entity_id, metadata)
  values (
    auth.uid(),
    'stock_movement_created',
    'stock_movement',
    v_id::text,
    jsonb_build_object(
      'item_id', p_item_id,
      'movement_type', p_movement_type,
      'quantity_delta', p_quantity_delta
    )
  );

  return v_id;
end;
$$;

revoke all on function public.record_stock_movement(uuid, public.stock_movement_type, numeric, text) from public;
grant execute on function public.record_stock_movement(uuid, public.stock_movement_type, numeric, text) to authenticated;
-- Private report-photo storage and registration.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'report-photos',
  'report-photos',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Worker uploads only inside their own top-level folder. Management may upload too.
drop policy if exists report_photos_storage_insert on storage.objects;
create policy report_photos_storage_insert
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'report-photos'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.is_management()
  )
);

drop policy if exists report_photos_storage_select on storage.objects;
create policy report_photos_storage_select
on storage.objects for select
to authenticated
using (
  bucket_id = 'report-photos'
  and (
    owner_id = auth.uid()::text
    or public.is_management()
  )
);

drop policy if exists report_photos_storage_delete on storage.objects;
create policy report_photos_storage_delete
on storage.objects for delete
to authenticated
using (
  bucket_id = 'report-photos'
  and (
    owner_id = auth.uid()::text
    or public.is_management()
  )
);

create or replace function public.register_report_photo(
  p_report_id uuid,
  p_storage_path text,
  p_phase text default 'during'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_worker_id uuid;
begin
  if p_phase not in ('before', 'during', 'after') then
    raise exception 'Invalid photo phase';
  end if;

  select worker_id into v_worker_id
  from public.daily_reports
  where id = p_report_id;

  if v_worker_id is null then
    raise exception 'Report not found';
  end if;

  if auth.uid() <> v_worker_id and not public.is_management() then
    raise exception 'Not allowed';
  end if;

  if auth.uid() = v_worker_id and split_part(p_storage_path, '/', 1) <> auth.uid()::text then
    raise exception 'Invalid storage path';
  end if;

  insert into public.report_photos(report_id, storage_path, phase)
  values (p_report_id, p_storage_path, p_phase)
  returning id into v_id;

  insert into public.audit_log(actor_id, action, entity_type, entity_id, metadata)
  values (
    auth.uid(),
    'report_photo_added',
    'daily_report',
    p_report_id::text,
    jsonb_build_object('photo_id', v_id, 'phase', p_phase)
  );

  return v_id;
end;
$$;

revoke all on function public.register_report_photo(uuid, text, text) from public;
grant execute on function public.register_report_photo(uuid, text, text) to authenticated;
-- Allow workers to correct and resubmit a rejected/draft report for the same day.

create or replace function public.create_and_submit_daily_report(
  p_job_site_id uuid,
  p_work_date date,
  p_start_time time,
  p_end_time time,
  p_break_minutes integer,
  p_description text,
  p_problems text default null,
  p_notes text default null,
  p_materials jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_report_id uuid;
  v_existing_status public.report_status;
  v_material jsonb;
  v_item_id uuid;
  v_quantity numeric;
begin
  if auth.uid() is null or public.current_user_role() is distinct from 'worker' then
    raise exception 'Worker authentication required';
  end if;

  if p_work_date is null or p_work_date > current_date + 1 then raise exception 'Invalid work date'; end if;
  if p_end_time <= p_start_time then raise exception 'End time must be after start time'; end if;
  if p_break_minutes < 0 or p_break_minutes > 720 then raise exception 'Invalid break duration'; end if;
  if char_length(trim(coalesce(p_description, ''))) < 10 then raise exception 'Description is too short'; end if;

  if not exists (
    select 1 from public.job_assignments a
    where a.job_site_id = p_job_site_id and a.worker_id = auth.uid() and a.active = true
  ) then raise exception 'Worker is not assigned to this job site'; end if;

  select id, status into v_report_id, v_existing_status
  from public.daily_reports
  where worker_id = auth.uid()
    and job_site_id = p_job_site_id
    and work_date = p_work_date
  for update;

  if v_report_id is not null and v_existing_status not in ('draft', 'rejected') then
    raise exception 'A report for this job site and date is already submitted or approved';
  end if;

  if v_report_id is null then
    insert into public.daily_reports (
      worker_id, job_site_id, work_date, start_time, end_time, break_minutes,
      description, problems, notes, status, submitted_at
    ) values (
      auth.uid(), p_job_site_id, p_work_date, p_start_time, p_end_time, p_break_minutes,
      trim(p_description), nullif(trim(coalesce(p_problems, '')), ''),
      nullif(trim(coalesce(p_notes, '')), ''), 'submitted', now()
    ) returning id into v_report_id;
  else
    update public.daily_reports
    set start_time = p_start_time,
        end_time = p_end_time,
        break_minutes = p_break_minutes,
        description = trim(p_description),
        problems = nullif(trim(coalesce(p_problems, '')), ''),
        notes = nullif(trim(coalesce(p_notes, '')), ''),
        status = 'submitted',
        submitted_at = now(),
        rejection_note = null,
        approved_by = null,
        approved_at = null
    where id = v_report_id;

    delete from public.report_materials where report_id = v_report_id;
  end if;

  if jsonb_typeof(coalesce(p_materials, '[]'::jsonb)) <> 'array' then
    raise exception 'Materials must be a JSON array';
  end if;

  for v_material in select value from jsonb_array_elements(coalesce(p_materials, '[]'::jsonb))
  loop
    begin
      v_item_id := (v_material ->> 'item_id')::uuid;
      v_quantity := (v_material ->> 'quantity')::numeric;
    exception when others then
      raise exception 'Invalid material entry';
    end;

    if v_quantity is null or v_quantity <= 0 then raise exception 'Material quantity must be greater than zero'; end if;
    if not exists (select 1 from public.inventory_items i where i.id = v_item_id and i.active = true) then raise exception 'Invalid inventory item'; end if;

    insert into public.report_materials(report_id, item_id, quantity)
    values (v_report_id, v_item_id, v_quantity);
  end loop;

  insert into public.audit_log(actor_id, action, entity_type, entity_id)
  values (
    auth.uid(),
    case when v_existing_status = 'rejected' then 'report_resubmitted' else 'report_created_and_submitted' end,
    'daily_report',
    v_report_id::text
  );

  return v_report_id;
end;
$$;

revoke all on function public.create_and_submit_daily_report(uuid, date, time, time, integer, text, text, text, jsonb) from public;
grant execute on function public.create_and_submit_daily_report(uuid, date, time, time, integer, text, text, text, jsonb) to authenticated;
-- Enable realtime database-change events for operational tables.

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'daily_reports') then
    alter publication supabase_realtime add table public.daily_reports;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'stock_movements') then
    alter publication supabase_realtime add table public.stock_movements;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'job_assignments') then
    alter publication supabase_realtime add table public.job_assignments;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'job_sites') then
    alter publication supabase_realtime add table public.job_sites;
  end if;
end $$;
