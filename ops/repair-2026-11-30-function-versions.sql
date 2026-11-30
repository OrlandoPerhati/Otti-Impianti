-- Otti Impianti: one-time repair for the live project (30 Nov 2026).
--
-- What happened: after 017 and 018 had been applied, older files (005-010,
-- 014, 016) were run again. That brought back older versions of three
-- functions, and let any logged-in user call the retired report-submission
-- function again. This restores exactly what 017 defines. It changes no data.
--
-- How to use: Supabase dashboard > SQL Editor > New query, paste this whole
-- file, press Run. Then run ops/live-state-check.sql again to confirm.
-- Safe to run twice. Never re-run the numbered files in supabase/ on a
-- project that is already set up.
begin;

-- 1. Approving work no longer changes stock: the materials review does that.
create or replace function public.approve_daily_report(p_report_id uuid) returns void language plpgsql security definer set search_path=public as $$
begin
 if not public.is_management() then raise exception 'Management permission required'; end if;
 update public.daily_reports set status='approved',approved_by=auth.uid(),approved_at=now(),rejection_note=null,revision=revision+1 where id=p_report_id and deleted_at is null and status in ('submitted','rejected');
 if not found then raise exception 'Report is not awaiting approval'; end if;
 insert into public.audit_log(actor_id,action,entity_type,entity_id) values(auth.uid(),'report_approved','daily_report',p_report_id::text);
end $$;
revoke all on function public.approve_daily_report(uuid) from public, anon;
grant execute on function public.approve_daily_report(uuid) to authenticated;

-- 2. Photos only on your own report while it can still be edited, after-work
--    photos only, and only for a file that was really uploaded. Recreated from
--    scratch so nothing from an older version (such as a default) survives.
drop function if exists public.register_report_photo(uuid, text, text);
create or replace function public.register_report_photo(p_report_id uuid,p_storage_path text,p_phase text) returns uuid language plpgsql security definer set search_path=public as $$
declare r public.daily_reports; photo_id uuid;
begin
 if public.current_user_role() is null then raise exception 'Authentication required'; end if;
 select * into r from public.daily_reports where id=p_report_id for update;
 if r.id is null or r.deleted_at is not null then raise exception 'Report not found'; end if;
 if not public.is_management() and (r.worker_id<>auth.uid() or r.status not in ('draft','rejected')) then raise exception 'Report is not editable'; end if;
 if p_phase is distinct from 'after' or split_part(p_storage_path,'/',1)<>r.worker_id::text or split_part(p_storage_path,'/',2)<>r.id::text then raise exception 'Invalid photo path'; end if;
 if not exists(select 1 from storage.objects where bucket_id='report-photos' and name=p_storage_path) then raise exception 'Upload the photo first'; end if;
 select id into photo_id from public.report_photos where report_id=r.id and storage_path=p_storage_path;
 if photo_id is not null then return photo_id; end if;
 insert into public.report_photos(report_id,storage_path,phase) values(r.id,p_storage_path,'after') returning id into photo_id;
 update public.daily_reports set material_reviewed_at=null,revision=revision+1 where id=r.id;
 insert into public.audit_log(actor_id,action,entity_type,entity_id,metadata) values(auth.uid(),'report_photo_added','daily_report',r.id::text,jsonb_build_object('photo_id',photo_id));
 return photo_id;
end $$;
revoke all on function public.register_report_photo(uuid, text, text) from public, anon;
grant execute on function public.register_report_photo(uuid, text, text) to authenticated;

-- 3. Dashboard: holiday, leave and sick days do not count as hours worked.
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
      and r.work_kind in ('cantiere','intervento')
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
revoke all on function public.management_dashboard_metrics() from public, anon;
grant execute on function public.management_dashboard_metrics() to authenticated;

-- 4. The retired report-submission functions stay closed.
revoke execute on function public.create_and_submit_daily_report(uuid,date,time,time,integer,text,text,text,jsonb) from public, anon, authenticated;
revoke execute on function public.submit_daily_report(uuid) from public, anon, authenticated;

commit;
notify pgrst, 'reload schema';

select 'Repair applied. Now run ops/live-state-check.sql again.' as result;
