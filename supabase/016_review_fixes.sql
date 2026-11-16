-- Apply after migrations 001–015. Safe to rerun. No rows are deleted.
begin;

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

  if p_work_date is null or p_work_date > public.business_today() + 1 then
    raise exception 'Invalid work date';
  end if;

  if p_end_time <= p_start_time then
    raise exception 'End time must be after start time';
  end if;

  if p_break_minutes < 0 or p_break_minutes > 720 then
    raise exception 'Invalid break duration';
  end if;

  if not exists (
    select 1
    from public.job_assignments a
    where a.job_site_id = p_job_site_id
      and a.worker_id = auth.uid()
      and a.active = true
  ) then
    raise exception 'Worker is not assigned to this job site';
  end if;

  -- IMPORTANT:
  -- Only look for a CURRENT, visible report.
  -- Soft-deleted reports must never be reused.
  select id, status
  into v_report_id, v_existing_status
  from public.daily_reports
  where worker_id = auth.uid()
    and job_site_id = p_job_site_id
    and work_date = p_work_date
    and deleted_at is null
  for update;

  if
    v_report_id is not null
    and v_existing_status not in ('draft', 'rejected')
  then
    raise exception
      'A report for this job site and date is already submitted or approved';
  end if;

  if v_report_id is null then
    insert into public.daily_reports (
      worker_id,
      job_site_id,
      work_date,
      start_time,
      end_time,
      break_minutes,
      description,
      problems,
      notes,
      status,
      submitted_at
    )
    values (
      auth.uid(),
      p_job_site_id,
      p_work_date,
      p_start_time,
      p_end_time,
      p_break_minutes,
      trim(p_description),
      nullif(trim(coalesce(p_problems, '')), ''),
      nullif(trim(coalesce(p_notes, '')), ''),
      'submitted',
      now()
    )
    returning id into v_report_id;
  else
    update public.daily_reports
    set
      start_time = p_start_time,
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
    where id = v_report_id
      and deleted_at is null;

    delete from public.report_materials
    where report_id = v_report_id;
  end if;

  if jsonb_typeof(coalesce(p_materials, '[]'::jsonb)) <> 'array' then
    raise exception 'Materials must be a JSON array';
  end if;

  for v_material in
    select value
    from jsonb_array_elements(coalesce(p_materials, '[]'::jsonb))
  loop
    begin
      v_item_id := (v_material ->> 'item_id')::uuid;
      v_quantity := (v_material ->> 'quantity')::numeric;
    exception
      when others then
        raise exception 'Invalid material entry';
    end;

    if v_quantity is null or v_quantity <= 0 then
      raise exception 'Material quantity must be greater than zero';
    end if;

    if not exists (
      select 1
      from public.inventory_items i
      where i.id = v_item_id
        and i.active = true
    ) then
      raise exception 'Invalid inventory item';
    end if;

    insert into public.report_materials (
      report_id,
      item_id,
      quantity
    )
    values (
      v_report_id,
      v_item_id,
      v_quantity
    );
  end loop;

  insert into public.audit_log (
    actor_id,
    action,
    entity_type,
    entity_id
  )
  values (
    auth.uid(),
    case
      when v_existing_status = 'rejected'
        then 'report_resubmitted'
      else 'report_created_and_submitted'
    end,
    'daily_report',
    v_report_id::text
  );

  return v_report_id;
end;
$$;

revoke all on function public.create_and_submit_daily_report(
  uuid,
  date,
  time,
  time,
  integer,
  text,
  text,
  text,
  jsonb
) from public;

grant execute on function public.create_and_submit_daily_report(
  uuid,
  date,
  time,
  time,
  integer,
  text,
  text,
  text,
  jsonb
) to authenticated;


-- Dashboard "today" metrics must roll over at midnight Europe/Rome,
-- not midnight UTC.
create or replace function public.management_dashboard_metrics()
returns table (
  active_sites bigint,
  technicians_today bigint,
  hours_today numeric,
  materials_today numeric,
  low_stock_count bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_today date := public.business_today();
begin
  if not public.is_management() then
    raise exception 'Management permission required';
  end if;

  return query
  with today_reports as (
    select
      r.id,
      r.worker_id,
      greatest(
        0,
        extract(epoch from (r.end_time - r.start_time)) / 3600.0
        - r.break_minutes / 60.0
      ) as hours
    from public.daily_reports r
    where r.work_date = v_today
      and r.deleted_at is null
      and r.status in ('submitted', 'approved')
  ),
  material_value as (
    select coalesce(sum(rm.quantity * i.purchase_price), 0) as total
    from public.report_materials rm
    join public.daily_reports r on r.id = rm.report_id
    join public.inventory_items i on i.id = rm.item_id
    where r.work_date = v_today
      and r.deleted_at is null
      and r.status = 'approved'
  ),
  balances as (
    select
      i.id,
      i.min_stock,
      coalesce(sum(sm.quantity_delta), 0) as quantity
    from public.inventory_items i
    left join public.stock_movements sm on sm.item_id = i.id
    where i.active = true
    group by i.id
  )
  select
    (select count(*) from public.job_sites where status = 'active'),
    (select count(distinct worker_id) from today_reports),
    coalesce((select sum(hours) from today_reports), 0)::numeric,
    coalesce((select total from material_value), 0)::numeric,
    (select count(*) from balances where quantity < min_stock);
end;
$$;

revoke all on function public.management_dashboard_metrics() from public;
grant execute on function public.management_dashboard_metrics() to authenticated;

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

  if r.deleted_at is not null then
    raise exception 'Deleted reports cannot be approved';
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

-- Inventory catalogue edits must also trigger subscribed screens.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables where pubname = 'supabase_realtime'
       and schemaname = 'public' and tablename = 'inventory_items'
     ) then
    alter publication supabase_realtime add table public.inventory_items;
  end if;
end $$;

commit;
