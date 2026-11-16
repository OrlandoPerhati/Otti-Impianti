-- Phase 2 live-client API.
-- Run AFTER 001_schema.sql.
-- Safe to keep in source control: this file contains no project secrets.

-- Authenticated users can retrieve the inventory catalogue and current balance
-- without being given direct access to every raw stock movement.
create or replace function public.inventory_catalog()
returns table (
  id uuid,
  sku text,
  name text,
  category text,
  unit text,
  min_stock numeric,
  purchase_price numeric,
  quantity numeric
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if public.current_user_role() is null then
    raise exception 'Authentication required';
  end if;

  return query
  select
    i.id,
    i.sku,
    i.name,
    i.category,
    i.unit,
    i.min_stock,
    i.purchase_price,
    coalesce(sum(m.quantity_delta), 0)::numeric as quantity
  from public.inventory_items i
  left join public.stock_movements m on m.item_id = i.id
  where i.active = true
  group by i.id
  order by i.category, i.name;
end;
$$;

revoke all on function public.inventory_catalog() from public;
grant execute on function public.inventory_catalog() to authenticated;

-- One atomic worker action: create a report, add material rows, and submit it.
-- We explicitly check the authenticated worker and assignment because this is
-- SECURITY DEFINER and therefore does not rely on RLS inside the function.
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
  v_material jsonb;
  v_item_id uuid;
  v_quantity numeric;
begin
  if auth.uid() is null or public.current_user_role() is distinct from 'worker' then
    raise exception 'Worker authentication required';
  end if;

  if p_work_date is null or p_work_date > current_date + 1 then
    raise exception 'Invalid work date';
  end if;

  if p_end_time <= p_start_time then
    raise exception 'End time must be after start time';
  end if;

  if p_break_minutes < 0 or p_break_minutes > 720 then
    raise exception 'Invalid break duration';
  end if;

  if char_length(trim(coalesce(p_description, ''))) < 10 then
    raise exception 'Description is too short';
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
  ) values (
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

  if jsonb_typeof(coalesce(p_materials, '[]'::jsonb)) <> 'array' then
    raise exception 'Materials must be a JSON array';
  end if;

  for v_material in
    select value from jsonb_array_elements(coalesce(p_materials, '[]'::jsonb))
  loop
    begin
      v_item_id := (v_material ->> 'item_id')::uuid;
      v_quantity := (v_material ->> 'quantity')::numeric;
    exception when others then
      raise exception 'Invalid material entry';
    end;

    if v_quantity is null or v_quantity <= 0 then
      raise exception 'Material quantity must be greater than zero';
    end if;

    if not exists (
      select 1 from public.inventory_items i
      where i.id = v_item_id and i.active = true
    ) then
      raise exception 'Invalid inventory item';
    end if;

    insert into public.report_materials(report_id, item_id, quantity)
    values (v_report_id, v_item_id, v_quantity);
  end loop;

  insert into public.audit_log(actor_id, action, entity_type, entity_id)
  values (auth.uid(), 'report_created_and_submitted', 'daily_report', v_report_id::text);

  return v_report_id;
end;
$$;

revoke all on function public.create_and_submit_daily_report(uuid, date, time, time, integer, text, text, text, jsonb) from public;
grant execute on function public.create_and_submit_daily_report(uuid, date, time, time, integer, text, text, text, jsonb) to authenticated;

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
        extract(epoch from (r.end_time - r.start_time)) / 3600.0 - r.break_minutes / 60.0
      ) as hours
    from public.daily_reports r
    where r.work_date = current_date
      and r.status in ('submitted', 'approved')
  ),
  material_value as (
    select coalesce(sum(rm.quantity * i.purchase_price), 0) as total
    from public.report_materials rm
    join public.daily_reports r on r.id = rm.report_id
    join public.inventory_items i on i.id = rm.item_id
    where r.work_date = current_date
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
