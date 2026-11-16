-- 015_business_day_and_date_format_support.sql
--
-- Standardizes all "today" logic on the company's business timezone.
-- PostgreSQL/Supabase commonly runs in UTC; Ottoimpianti operates on
-- Europe/Rome calendar days.

create or replace function public.business_today()
returns date
language sql
stable
set search_path = public
as $$
  select (now() at time zone 'Europe/Rome')::date;
$$;

grant execute on function public.business_today() to authenticated;

-- New assignments created through normal inserts also receive the Italian
-- business date rather than the database server's UTC current_date.
alter table public.job_assignments
  alter column assigned_on
  set default public.business_today();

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
  v_today date := public.business_today();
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

  update public.job_assignments
  set active = false
  where worker_id = p_worker_id
    and active = true;

  select id into v_existing_id
  from public.job_assignments
  where job_site_id = p_job_site_id
    and worker_id = p_worker_id
    and assigned_on = v_today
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
      v_today,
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
