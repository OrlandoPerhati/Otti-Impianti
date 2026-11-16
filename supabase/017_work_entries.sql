-- Run after 001–016, before publishing the updated app. Transactional and rerunnable.
begin;
alter table public.daily_reports alter column job_site_id drop not null;
drop index if exists public.uq_daily_reports_active_worker_site_date;
alter table public.daily_reports add column if not exists work_kind text not null default 'cantiere' check(work_kind in ('cantiere','intervento','permesso','ferie','malattia'));
alter table public.daily_reports add column if not exists intervention_title text not null default '';
alter table public.daily_reports add column if not exists material_notes text not null default '';
alter table public.daily_reports add column if not exists material_review jsonb not null default '[]';
alter table public.daily_reports add column if not exists material_reviewed_at timestamptz;
alter table public.daily_reports add column if not exists revision integer not null default 0;
alter table public.profiles add column if not exists employment_level text not null default 'operaio_1' check(employment_level in ('apprendista','operaio_1','operaio_2','operaio_3','caposquadra'));
-- Existing approved reports already changed stock under the previous workflow.
update public.daily_reports set material_reviewed_at=approved_at where status='approved' and revision=0 and material_reviewed_at is null;

-- All report writes go through guarded RPCs, including management writes.
drop policy if exists reports_worker_insert on public.daily_reports;
drop policy if exists reports_worker_update_editable on public.daily_reports;
drop policy if exists reports_management_update on public.daily_reports;
drop policy if exists report_materials_worker_insert on public.report_materials;
drop policy if exists report_materials_worker_delete on public.report_materials;
drop policy if exists report_materials_management_write on public.report_materials;

create or replace function public.save_work_entry(p_entry jsonb, p_submit boolean default false)
returns public.daily_reports language plpgsql security definer set search_path=public as $$
declare
 r public.daily_reports; v public.daily_reports; w uuid; rid uuid := (p_entry->>'id')::uuid;
 k text := p_entry->>'work_kind'; d date := (p_entry->>'work_date')::date;
 st time := (p_entry->>'start_time')::time; en time := (p_entry->>'end_time')::time;
 br integer := coalesce((p_entry->>'break_minutes')::integer,0); site uuid := nullif(p_entry->>'job_site_id','')::uuid;
 management boolean := public.is_management();
begin
 if public.current_user_role() is null then raise exception 'Session expired or account disabled'; end if;
 select * into r from public.daily_reports where id=rid;
 w := coalesce(r.worker_id,auth.uid());
 -- Serialize all entries for this worker: concurrent requests cannot create overlapping hours.
 perform 1 from public.profiles where id=w for update;
 select * into r from public.daily_reports where id=rid for update;
 if r.id is not null then
   if r.deleted_at is not null or (not management and (r.worker_id<>auth.uid() or r.status not in ('draft','rejected'))) then raise exception 'Report cannot be edited'; end if;
   if r.revision <> coalesce((p_entry->>'revision')::integer,-1) then raise exception 'Report changed. Reload before saving.'; end if;
 end if;
 if k is null or k not in ('cantiere','intervento','permesso','ferie','malattia') then raise exception 'Choose a work category'; end if;
 if d is null or st is null or en is null or en<=st or br<0 or br>=extract(epoch from(en-st))/60 then raise exception 'Check date, hours and break'; end if;
 if d > (now() at time zone 'Europe/Rome')::date then raise exception 'Future reports are not allowed'; end if;
 if k='cantiere' then
   if site is null or not exists(select 1 from public.job_sites where id=site and status<>'cancelled') then raise exception 'Choose a job site'; end if;
   if not management and not exists(select 1 from public.job_assignments where worker_id=w and job_site_id=site and active) then raise exception 'You are not assigned to this site'; end if;
 else site := null;
 end if;
 if k='intervento' and length(trim(coalesce(p_entry->>'intervention_title','')))<3 then raise exception 'Enter customer / address / job title'; end if;
 if k in ('permesso','ferie','malattia') and r.id is not null and (exists(select 1 from public.report_materials where report_id=r.id) or exists(select 1 from public.stock_movements where report_id=r.id group by item_id having sum(quantity_delta)<>0)) then
   raise exception 'Clear the material review before changing this report to leave';
 end if;
 if exists(select 1 from public.daily_reports x where x.worker_id=w and x.work_date=d and x.deleted_at is null and x.id<>rid and x.start_time<en and x.end_time>st) then raise exception 'These hours overlap another entry for this day'; end if;
 insert into public.daily_reports(id,worker_id,job_site_id,work_date,start_time,end_time,break_minutes,description,problems,work_kind,intervention_title,material_notes,status,submitted_at,revision)
 values(rid,w,site,d,st,en,br,coalesce(p_entry->>'description',''),nullif(p_entry->>'problems',''),k,coalesce(p_entry->>'intervention_title',''),coalesce(p_entry->>'material_notes',''),case when p_submit then 'submitted'::public.report_status else 'draft'::public.report_status end,case when p_submit then now() end,1)
 on conflict(id) do update set job_site_id=excluded.job_site_id, work_date=excluded.work_date,start_time=excluded.start_time,end_time=excluded.end_time,break_minutes=excluded.break_minutes,description=excluded.description,problems=excluded.problems,work_kind=excluded.work_kind,intervention_title=excluded.intervention_title,material_notes=excluded.material_notes,
 material_reviewed_at=case when daily_reports.material_notes is distinct from excluded.material_notes then null else daily_reports.material_reviewed_at end,
 status=case when management then daily_reports.status when p_submit then 'submitted'::public.report_status else 'draft'::public.report_status end,
 submitted_at=case when p_submit then now() else daily_reports.submitted_at end,
 rejection_note=case when p_submit then null else daily_reports.rejection_note end,revision=daily_reports.revision+1
 returning * into v;
 insert into public.audit_log(actor_id,action,entity_type,entity_id,metadata) values(auth.uid(),case when management then 'report_edited_by_management' else 'work_entry_saved' end,'daily_report',rid::text,jsonb_build_object('before',to_jsonb(r),'after',to_jsonb(v)));
 return v;
end $$;
revoke all on function public.save_work_entry(jsonb,boolean) from public;
grant execute on function public.save_work_entry(jsonb,boolean) to authenticated;

-- Work approval is independent of inventory reconciliation.
create or replace function public.approve_daily_report(p_report_id uuid) returns void language plpgsql security definer set search_path=public as $$
begin
 if not public.is_management() then raise exception 'Management permission required'; end if;
 update public.daily_reports set status='approved',approved_by=auth.uid(),approved_at=now(),rejection_note=null,revision=revision+1 where id=p_report_id and deleted_at is null and status in ('submitted','rejected');
 if not found then raise exception 'Report is not awaiting approval'; end if;
 insert into public.audit_log(actor_id,action,entity_type,entity_id) values(auth.uid(),'report_approved','daily_report',p_report_id::text);
end $$;

create or replace function public.reject_daily_report(p_report_id uuid,p_reason text) returns void language plpgsql security definer set search_path=public as $$
begin
 if not public.is_management() then raise exception 'Management permission required'; end if;
 if length(trim(coalesce(p_reason,'')))<3 then raise exception 'Write a reason for the worker'; end if;
 update public.daily_reports set status='rejected',rejection_note=trim(p_reason),revision=revision+1 where id=p_report_id and status='submitted' and deleted_at is null;
 if not found then raise exception 'Submitted report not found'; end if;
 insert into public.audit_log(actor_id,action,entity_type,entity_id,metadata) values(auth.uid(),'report_rejected','daily_report',p_report_id::text,jsonb_build_object('reason',p_reason));
end $$;

create or replace function public.review_entry_materials(p_report_id uuid,p_revision integer,p_lines jsonb)
returns void language plpgsql security definer set search_path=public as $$
declare r public.daily_reports; x record; ln jsonb; desired numeric; previous numeric; delta numeric; balance numeric;
begin
 if not public.is_management() then raise exception 'Management permission required'; end if;
 select * into r from public.daily_reports where id=p_report_id for update;
 if r.id is null or r.deleted_at is not null or r.status<>'approved' then raise exception 'Approve the work before reviewing materials'; end if;
 if r.revision<>p_revision then raise exception 'Report changed. Reload before reviewing materials.'; end if;
 if p_lines is null or jsonb_typeof(p_lines)<>'array' or jsonb_array_length(p_lines)>200 then raise exception 'Invalid material list'; end if;
 for ln in select value from jsonb_array_elements(p_lines) loop
   if coalesce(ln->>'kind','') not in ('warehouse','purchase','return','direct') or coalesce((ln->>'quantity')::numeric,0)<=0 or not exists(select 1 from public.inventory_items where id=(ln->>'item_id')::uuid and active) then raise exception 'Select an active item, positive quantity and movement type'; end if;
 end loop;
 -- Lock every affected item in stable order. Store only the difference from all previous movements.
 for x in select id from public.inventory_items where id in (select (value->>'item_id')::uuid from jsonb_array_elements(p_lines) union select item_id from public.stock_movements where report_id=r.id) order by id for update loop
   select coalesce(sum(case value->>'kind' when 'warehouse' then -(value->>'quantity')::numeric when 'direct' then 0 else (value->>'quantity')::numeric end),0) into desired from jsonb_array_elements(p_lines) where (value->>'item_id')::uuid=x.id;
   select coalesce(sum(quantity_delta),0) into previous from public.stock_movements where report_id=r.id and item_id=x.id;
   delta := desired-previous;
   select coalesce(sum(quantity_delta),0) into balance from public.stock_movements where item_id=x.id;
   if delta<0 and balance+delta<0 then raise exception 'Insufficient warehouse stock. Check the item and movement type.'; end if;
   if delta<>0 then insert into public.stock_movements(item_id,movement_type,quantity_delta,job_site_id,worker_id,report_id,notes,created_by) values(x.id,'adjustment',delta,r.job_site_id,r.worker_id,r.id,'Report material reconciliation',auth.uid()); end if;
 end loop;
 delete from public.report_materials where report_id=r.id;
 insert into public.report_materials(report_id,item_id,quantity) select r.id,(value->>'item_id')::uuid,sum((value->>'quantity')::numeric) from jsonb_array_elements(p_lines) where value->>'kind' in ('warehouse','direct') group by (value->>'item_id')::uuid;
 update public.daily_reports set material_review=p_lines,material_reviewed_at=now(),revision=revision+1 where id=r.id;
 insert into public.audit_log(actor_id,action,entity_type,entity_id,metadata) values(auth.uid(),'materials_reviewed','daily_report',r.id::text,jsonb_build_object('before',r.material_review,'after',p_lines));
end $$;
revoke all on function public.review_entry_materials(uuid,integer,jsonb) from public;
grant execute on function public.review_entry_materials(uuid,integer,jsonb) to authenticated;

create or replace function public.delete_daily_report(p_report_id uuid) returns void language plpgsql security definer set search_path=public as $$
declare r public.daily_reports; x record; balance numeric;
begin
 if not public.is_management() then raise exception 'Management permission required'; end if;
 select * into r from public.daily_reports where id=p_report_id for update;
 if r.id is null then raise exception 'Report not found'; end if;
 if r.deleted_at is not null then return; end if;
 for x in select i.id, sum(sm.quantity_delta) as delta from public.stock_movements sm join public.inventory_items i on i.id=sm.item_id where sm.report_id=r.id group by i.id order by i.id loop
   perform 1 from public.inventory_items where id=x.id for update;
   select coalesce(sum(quantity_delta),0) into balance from public.stock_movements where item_id=x.id;
   if x.delta>0 and balance-x.delta<0 then raise exception 'Cannot reverse materials already consumed. Correct inventory first.'; end if;
   if x.delta<>0 then insert into public.stock_movements(item_id,movement_type,quantity_delta,job_site_id,worker_id,report_id,notes,created_by) values(x.id,'adjustment',-x.delta,r.job_site_id,r.worker_id,r.id,'Deleted report reversal',auth.uid()); end if;
 end loop;
 update public.daily_reports set deleted_at=now(),deleted_by=auth.uid(),revision=revision+1 where id=r.id;
 insert into public.audit_log(actor_id,action,entity_type,entity_id,metadata) values(auth.uid(),'report_deleted','daily_report',r.id::text,jsonb_build_object('before',to_jsonb(r)));
end $$;

create or replace function public.assign_worker_to_job_site(p_job_site_id uuid,p_worker_id uuid) returns void language plpgsql security definer set search_path=public as $$
begin
 if not public.is_management() then raise exception 'Management permission required'; end if;
 if not exists(select 1 from public.profiles where id=p_worker_id and active and role in ('worker','supervisor')) then raise exception 'Active worker required'; end if;
 if not exists(select 1 from public.job_sites where id=p_job_site_id and status<>'cancelled') then raise exception 'Job site not available'; end if;
 insert into public.job_assignments(worker_id,job_site_id,assigned_on,active) values(p_worker_id,p_job_site_id,(now() at time zone 'Europe/Rome')::date,true) on conflict(job_site_id,worker_id,assigned_on) do update set active=true;
 insert into public.audit_log(actor_id,action,entity_type,entity_id,metadata) values(auth.uid(),'worker_assigned','profile',p_worker_id::text,jsonb_build_object('job_site_id',p_job_site_id));
end $$;

-- Disable obsolete write APIs after all clients have been upgraded.
revoke execute on function public.create_and_submit_daily_report(uuid,date,time,time,integer,text,text,text,jsonb) from authenticated;
revoke execute on function public.submit_daily_report(uuid) from authenticated;

drop policy if exists report_photos_worker_insert on public.report_photos;
drop policy if exists report_photos_worker_delete on public.report_photos;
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

create or replace function public.set_employment_level(p_worker_id uuid,p_level text) returns void language plpgsql security definer set search_path=public as $$
begin
 if public.current_user_role() is distinct from 'admin' then raise exception 'Admin required'; end if;
 update public.profiles set employment_level=p_level where id=p_worker_id;
 if not found then raise exception 'Worker not found'; end if;
 insert into public.audit_log(actor_id,action,entity_type,entity_id,metadata) values(auth.uid(),'employment_level_changed','profile',p_worker_id::text,jsonb_build_object('level',p_level));
end $$;
revoke all on function public.set_employment_level(uuid,text) from public;
grant execute on function public.set_employment_level(uuid,text) to authenticated;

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

revoke all on function public.management_dashboard_metrics() from public;
grant execute on function public.management_dashboard_metrics() to authenticated;

notify pgrst, 'reload schema';
commit;
