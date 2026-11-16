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
