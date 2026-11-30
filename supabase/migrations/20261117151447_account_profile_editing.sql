-- Apply after 019_launch_access_controls.sql. Safe to run again.
begin;

create or replace function public.get_account_details(p_user_id uuid)
returns jsonb language plpgsql stable security definer
set search_path = public, pg_temp as $$
declare result jsonb; actor_role public.user_role;
begin
  actor_role := public.current_user_role();
  if auth.uid() is null or actor_role is null then raise exception 'Authentication required'; end if;
  if p_user_id is distinct from auth.uid() and actor_role <> 'admin' then raise exception 'Admin permission required'; end if;
  select jsonb_build_object('id',p.id,'full_name',p.full_name,'phone',coalesce(p.phone,''),
    'email',u.email,'pending_email',coalesce(u.email_change,''),'role',p.role,'active',p.active,
    'employment_level',p.employment_level)
  into result from public.profiles p join auth.users u on u.id=p.id
  where p.id=p_user_id and p.account_deletion_requested_at is null and p.account_deleted_at is null;
  if result is null then raise exception 'Account not found or deletion is pending'; end if;
  return result;
end $$;
revoke all on function public.get_account_details(uuid) from public, anon, authenticated;
grant execute on function public.get_account_details(uuid) to authenticated;

create or replace function public.list_company_accounts()
returns jsonb language plpgsql stable security definer
set search_path = public, pg_temp as $$
declare result jsonb;
begin
  if auth.uid() is null or public.current_user_role() is distinct from 'admin' then raise exception 'Admin permission required'; end if;
  select coalesce(jsonb_agg(to_jsonb(a) order by a.role='admin' desc,a.full_name,a.id),'[]'::jsonb)
  into result from (
    select p.id,p.full_name,coalesce(p.phone,'') as phone,u.email,''::text as pending_email,
      p.role,p.active,p.employment_level
    from public.profiles p join auth.users u on u.id=p.id
    where p.account_deletion_requested_at is null and p.account_deleted_at is null
  ) a;
  return result;
end $$;
revoke all on function public.list_company_accounts() from public, anon, authenticated;
grant execute on function public.list_company_accounts() to authenticated;

create or replace function public.update_account_details(p_user_id uuid,p_full_name text,p_phone text,p_employment_level text default null)
returns void language plpgsql security definer
set search_path = public, pg_temp as $$
declare old_profile public.profiles; actor_role public.user_role; next_name text; next_phone text; next_level text;
begin
  actor_role := public.current_user_role();
  if auth.uid() is null or actor_role is null then raise exception 'Authentication required'; end if;
  if p_user_id is distinct from auth.uid() and actor_role <> 'admin' then raise exception 'Admin permission required'; end if;
  if p_employment_level is not null and actor_role <> 'admin' then raise exception 'Admin permission required'; end if;
  next_name := btrim(coalesce(p_full_name,'')); next_phone := btrim(coalesce(p_phone,''));
  if length(next_name)<1 or length(next_name)>120 or next_name ~ '[[:cntrl:]]' then raise exception 'Enter a full name (up to 120 characters)'; end if;
  if length(next_phone)>40 or next_phone ~ '[[:cntrl:]]' then raise exception 'Enter a valid phone number (up to 40 characters)'; end if;
  select * into old_profile from public.profiles where id=p_user_id for update;
  if not found or old_profile.account_deletion_requested_at is not null or old_profile.account_deleted_at is not null then raise exception 'Account not found or deletion is pending'; end if;
  if p_employment_level is not null and (old_profile.role='admin' or p_employment_level not in ('apprendista','operaio_1','operaio_2','operaio_3','caposquadra')) then raise exception 'Invalid employment level'; end if;
  next_level := coalesce(p_employment_level,old_profile.employment_level);
  if next_name is not distinct from old_profile.full_name and next_phone is not distinct from coalesce(old_profile.phone,'') and next_level is not distinct from old_profile.employment_level then return; end if;
  update public.profiles set full_name=next_name,phone=nullif(next_phone,''),employment_level=next_level where id=p_user_id;
  insert into public.audit_log(actor_id,action,entity_type,entity_id,metadata)
  values(auth.uid(),'account_details_updated','profile',p_user_id::text,
    jsonb_build_object('full_name',next_name,'before',jsonb_build_object('full_name',old_profile.full_name,'phone',old_profile.phone,'employment_level',old_profile.employment_level),
      'after',jsonb_build_object('full_name',next_name,'phone',next_phone,'employment_level',next_level)));
end $$;
revoke all on function public.update_account_details(uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.update_account_details(uuid,text,text,text) to authenticated;
commit;
