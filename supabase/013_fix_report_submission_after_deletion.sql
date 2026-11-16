-- 013_fix_report_submission_after_deletion.sql
--
-- Fixes a safe-delete interaction bug:
-- create_and_submit_daily_report must ignore soft-deleted reports.
--
-- Without this, a worker could submit a replacement report for the same
-- job-site/date, but the function could update the old deleted row instead
-- of creating a new visible report.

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
