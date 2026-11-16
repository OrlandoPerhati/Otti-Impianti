-- 012_safe_report_deletion.sql
--
-- Adds safe, auditable report deletion.
-- "Delete" is a soft delete:
--   * report disappears from normal application views
--   * audit/history remains intact
--   * if an approved report consumed stock, matching return movements restore it
--   * a worker may create a replacement report for the same site/date afterward

alter table public.daily_reports
  add column if not exists deleted_at timestamptz;

alter table public.daily_reports
  add column if not exists deleted_by uuid references public.profiles(id);

alter table public.daily_reports
  add column if not exists delete_reason text;

-- Replace the original all-rows unique constraint with an active-row-only rule.
alter table public.daily_reports
  drop constraint if exists daily_reports_worker_id_job_site_id_work_date_key;

create unique index if not exists uq_daily_reports_active_worker_site_date
  on public.daily_reports(worker_id, job_site_id, work_date)
  where deleted_at is null;

create index if not exists idx_daily_reports_not_deleted
  on public.daily_reports(deleted_at)
  where deleted_at is null;

-- Hide deleted reports from authenticated table reads.
drop policy if exists reports_select_allowed on public.daily_reports;
create policy reports_select_allowed
on public.daily_reports for select
to authenticated
using (
  deleted_at is null
  and (
    worker_id = auth.uid()
    or public.is_management()
  )
);

drop policy if exists reports_worker_update_editable on public.daily_reports;
create policy reports_worker_update_editable
on public.daily_reports for update
to authenticated
using (
  deleted_at is null
  and worker_id = auth.uid()
  and status in ('draft', 'rejected')
)
with check (
  deleted_at is null
  and worker_id = auth.uid()
  and status in ('draft', 'submitted')
  and approved_by is null
  and approved_at is null
);

drop policy if exists reports_management_update on public.daily_reports;
create policy reports_management_update
on public.daily_reports for update
to authenticated
using (
  public.is_management()
  and deleted_at is null
)
with check (public.is_management());

-- Child records should not be exposed through normal reads after a report is deleted.
drop policy if exists report_materials_select_allowed on public.report_materials;
create policy report_materials_select_allowed
on public.report_materials for select
to authenticated
using (
  exists (
    select 1
    from public.daily_reports r
    where r.id = report_materials.report_id
      and r.deleted_at is null
      and (
        r.worker_id = auth.uid()
        or public.is_management()
      )
  )
);

drop policy if exists report_photos_select_allowed on public.report_photos;
create policy report_photos_select_allowed
on public.report_photos for select
to authenticated
using (
  exists (
    select 1
    from public.daily_reports r
    where r.id = report_photos.report_id
      and r.deleted_at is null
      and (
        r.worker_id = auth.uid()
        or public.is_management()
      )
  )
);

create or replace function public.delete_daily_report(
  p_report_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.daily_reports;
  v_restored_count integer := 0;
begin
  if not public.is_management() then
    raise exception 'Management permission required';
  end if;

  select *
  into r
  from public.daily_reports
  where id = p_report_id
  for update;

  if not found then
    raise exception 'Report not found';
  end if;

  -- Idempotent: a repeated request cannot restore stock twice.
  if r.deleted_at is not null then
    return;
  end if;

  if r.status = 'approved' then
    insert into public.stock_movements (
      item_id,
      movement_type,
      quantity_delta,
      job_site_id,
      worker_id,
      report_id,
      notes,
      created_by
    )
    select
      sm.item_id,
      'return',
      abs(sm.quantity_delta),
      sm.job_site_id,
      sm.worker_id,
      sm.report_id,
      'Stock restored because approved daily report was deleted',
      auth.uid()
    from public.stock_movements sm
    where sm.report_id = p_report_id
      and sm.movement_type = 'job_use'
      and sm.quantity_delta < 0;

    get diagnostics v_restored_count = row_count;
  end if;

  update public.daily_reports
  set
    deleted_at = now(),
    deleted_by = auth.uid(),
    delete_reason = 'Deleted by management'
  where id = p_report_id;

  insert into public.audit_log (
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata
  )
  values (
    auth.uid(),
    'report_deleted',
    'daily_report',
    p_report_id::text,
    jsonb_build_object(
      'previous_status',
      r.status,
      'worker_id',
      r.worker_id,
      'job_site_id',
      r.job_site_id,
      'work_date',
      r.work_date,
      'stock_return_movements',
      v_restored_count
    )
  );
end;
$$;

revoke all on function public.delete_daily_report(uuid) from public;
grant execute on function public.delete_daily_report(uuid) to authenticated;

-- Dashboard calculations must ignore deleted reports.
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
        extract(epoch from (r.end_time - r.start_time)) / 3600.0
        - r.break_minutes / 60.0
      ) as hours
    from public.daily_reports r
    where r.work_date = current_date
      and r.deleted_at is null
      and r.status in ('submitted', 'approved')
  ),
  material_value as (
    select coalesce(sum(rm.quantity * i.purchase_price), 0) as total
    from public.report_materials rm
    join public.daily_reports r on r.id = rm.report_id
    join public.inventory_items i on i.id = rm.item_id
    where r.work_date = current_date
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
