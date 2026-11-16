-- Apply after 017_work_entries.sql, before deploying delete-worker.
begin;

alter table public.profiles
  add column if not exists account_deletion_requested_at timestamptz,
  add column if not exists account_deleted_at timestamptz,
  add column if not exists account_deleted_by uuid references public.profiles(id),
  add column if not exists account_deleted_email text;

-- A pending/deleted identity cannot regain access through an older app.
create or replace function public.guard_deleted_worker()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.account_deletion_requested_at is not null and new.active then
    raise exception 'Account deletion is pending or complete';
  end if;
  if old.account_deletion_requested_at is not null and
    (new.account_deletion_requested_at is distinct from old.account_deletion_requested_at
     or new.role is distinct from old.role) then
    raise exception 'Account deletion is pending or complete';
  end if;
  if old.account_deleted_at is not null and new.account_deleted_at is distinct from old.account_deleted_at then
    raise exception 'Deleted accounts cannot be restored';
  end if;
  return new;
end;
$$;
drop trigger if exists guard_deleted_worker on public.profiles;
create trigger guard_deleted_worker before update on public.profiles
for each row execute function public.guard_deleted_worker();

create or replace function public.prepare_worker_deletion(p_worker_id uuid, p_actor_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  worker public.profiles;
  original_email text;
begin
  -- Only the server function can supply the verified administrator identity.
  if not exists (select 1 from public.profiles where id = p_actor_id and active and role = 'admin') then
    raise exception 'Admin permission required';
  end if;
  if p_worker_id = p_actor_id then raise exception 'Cannot delete your own account'; end if;
  select * into worker from public.profiles where id = p_worker_id for update;
  if not found or worker.role not in ('worker', 'supervisor') then
    raise exception 'Worker not found';
  end if;
  if worker.account_deleted_at is not null then return false; end if;
  if worker.account_deletion_requested_at is null then
    select email into original_email from auth.users where id = p_worker_id;
    if not found then raise exception 'Login account not found'; end if;
    update public.profiles
      set active = false, account_deletion_requested_at = now(),
          account_deleted_by = p_actor_id, account_deleted_email = original_email
      where id = p_worker_id;
    update public.job_assignments set active = false where worker_id = p_worker_id and active;
    insert into public.audit_log(actor_id, action, entity_type, entity_id, metadata)
    values (p_actor_id, 'worker_deletion_requested', 'profile', p_worker_id::text,
      jsonb_build_object('full_name', worker.full_name, 'email', original_email));
  end if;
  return true;
end;
$$;
revoke all on function public.prepare_worker_deletion(uuid, uuid) from public, anon, authenticated;
grant execute on function public.prepare_worker_deletion(uuid, uuid) to service_role;

-- Supabase's soft-delete API removes login credentials and sessions while retaining
-- the ID referenced by company reports. Finalize the log in the SAME transaction.
create or replace function public.record_worker_account_deleted()
returns trigger language plpgsql security definer set search_path = public as $$
declare worker public.profiles;
begin
  if new.deleted_at is null or old.deleted_at is not null then return new; end if;
  select * into worker from public.profiles where id = new.id for update;
  if not found or worker.account_deletion_requested_at is null then return new; end if;
  update public.profiles set active = false, account_deleted_at = new.deleted_at where id = new.id;
  insert into public.audit_log(actor_id, action, entity_type, entity_id, metadata)
  values (worker.account_deleted_by, 'worker_deleted', 'profile', new.id::text,
    jsonb_build_object('full_name', worker.full_name, 'email', worker.account_deleted_email));
  return new;
end;
$$;
drop trigger if exists record_worker_account_deleted on auth.users;
create trigger record_worker_account_deleted after update of deleted_at on auth.users
for each row execute function public.record_worker_account_deleted();

revoke all on function public.guard_deleted_worker() from public;
revoke all on function public.record_worker_account_deleted() from public;
commit;
