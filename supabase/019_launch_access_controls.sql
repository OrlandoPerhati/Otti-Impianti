-- Apply after 018. Safe to rerun.
begin;

-- Report descriptions may be short or empty, as supported by the editor.
alter table public.daily_reports drop constraint if exists daily_reports_description_check;

-- Auth signup may be enabled at the provider. Activation requires the
-- server-authorized create-worker flow, which updates the new profile.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.profiles(id, full_name, role, active)
  values (new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(coalesce(new.email, 'Operaio'), '@', 1)),
    'worker', false)
  on conflict(id) do nothing;
  return new;
end $$;
revoke all on function public.handle_new_user() from public;

create or replace function public.current_user_role()
returns public.user_role language sql stable security definer set search_path = public, pg_temp as $$
  select role from public.profiles
  where id = auth.uid() and active = true
    and must_change_password = false
    and account_deletion_requested_at is null
    and account_deleted_at is null
$$;
revoke all on function public.current_user_role() from public;
grant execute on function public.current_user_role() to authenticated, service_role;
revoke all on function public.is_management() from public;
grant execute on function public.is_management() to authenticated, service_role;

-- An authenticated token alone cannot keep disabled or first-login users in the
-- company tables. Restrictive policies are ANDed with existing ownership rules.
do $$
declare table_name text;
begin
  foreach table_name in array array[
    'job_sites','job_assignments','inventory_items','daily_reports',
    'report_materials','report_photos','stock_movements','audit_log'
  ] loop
    execute format('drop policy if exists active_account_required on public.%I', table_name);
    execute format(
      'create policy active_account_required on public.%I as restrictive for all to authenticated
       using (public.current_user_role() is not null)
       with check (public.current_user_role() is not null)', table_name);
  end loop;
end $$;

drop policy if exists active_account_required on storage.objects;
create policy active_account_required on storage.objects as restrictive for all to authenticated
using (bucket_id <> 'report-photos' or public.current_user_role() is not null)
with check (bucket_id <> 'report-photos' or public.current_user_role() is not null);

drop policy if exists report_photos_storage_select on storage.objects;
create policy report_photos_storage_select on storage.objects for select to authenticated
using (
  bucket_id = 'report-photos'
  and (
    public.is_management() or owner_id = auth.uid()::text
    or exists (
      select 1 from public.report_photos p
      join public.daily_reports r on r.id = p.report_id
      where p.storage_path = storage.objects.name and r.worker_id = auth.uid()
    )
  )
);

-- Upload cleanup remains possible before registration. Attached evidence is
-- retained and can be removed only by management.
drop policy if exists report_photos_storage_delete on storage.objects;
create policy report_photos_storage_delete on storage.objects for delete to authenticated
using (
  bucket_id = 'report-photos'
  and (
    public.is_management() or (
      owner_id = auth.uid()::text
      and (storage.foldername(name))[1] = auth.uid()::text
      and not exists (select 1 from public.report_photos where storage_path = storage.objects.name)
    )
  )
);

-- A client cannot clear the first-login flag without an actual Auth password
-- update. A password removal during account deletion does not complete it.
create or replace function public.record_password_change()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.encrypted_password is distinct from old.encrypted_password
     and length(coalesce(new.encrypted_password, '')) > 0 then
    update public.profiles set must_change_password = false where id = new.id and active;
  end if;
  return new;
end $$;
drop trigger if exists record_password_change on auth.users;
create trigger record_password_change after update of encrypted_password on auth.users
for each row execute function public.record_password_change();
revoke all on function public.record_password_change() from public;

create or replace function public.complete_password_change()
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (
    select 1 from public.profiles where id = auth.uid() and active
    and not must_change_password and account_deletion_requested_at is null
  ) then
    raise exception 'Change your password before continuing';
  end if;
  insert into public.audit_log(actor_id,action,entity_type,entity_id)
  values(auth.uid(),'password_changed','profile',auth.uid()::text);
end $$;
revoke all on function public.complete_password_change() from public;
grant execute on function public.complete_password_change() to authenticated;
-- Supabase may grant anon/authenticated EXECUTE directly through its default
-- privileges. Revoking PUBLIC alone does not remove those explicit grants.
do $$
declare function_record record;
begin
  for function_record in
    select p.oid::regprocedure::text as signature,
      p.prorettype in ('trigger'::regtype, 'event_trigger'::regtype) as trigger_only
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.prosecdef and p.prokind='f'
  loop
    execute format('revoke execute on function %s from public, anon', function_record.signature);
    if function_record.trigger_only then
      execute format('revoke execute on function %s from authenticated', function_record.signature);
    end if;
  end loop;
end $$;
commit;
