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
