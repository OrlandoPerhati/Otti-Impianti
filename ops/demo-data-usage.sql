-- Otti Impianti: what still uses the demo rows (read-only; it changes nothing).
--
-- ops/remove-demo-data.sql keeps any demo row that something still uses. This
-- lists those uses, so you can tell test entries from real work:
--   * every work entry and stock movement that involves a demo material,
--   * every job site with a demo name (a demo row still in use, or a different
--     site that only shares the name),
--   * how many work entries each account has.
--
-- How to use: Supabase dashboard > SQL Editor > New query, paste this whole
-- file, press Run.
with demo_item as (
  select id, name, unit
  from public.inventory_items
  where (sku, name) in (('CAV-NYM-325', 'Cavo NYM 3x2,5'), ('BOX-503', 'Scatola 503'),
                        ('QDR-12', 'Quadro 12 moduli'), ('TUB-020', 'Tubo corrugato Ø20'))
),
person as (
  select id, role::text as role,
         full_name || case when account_deleted_at is not null then ' (deleted account)'
                           when not active then ' (inactive)' else '' end as label
  from public.profiles
),
entry as (
  select r.id, r.worker_id, r.work_date, r.status::text as status, r.deleted_at,
         coalesce(s.name, nullif(r.intervention_title, ''), r.work_kind) as place
  from public.daily_reports r
  left join public.job_sites s on s.id = r.job_site_id
),
listing as (
  select 1 as sort, 'Demo material in a work entry' as what, i.name, e.work_date::text as day,
         w.label as person,
         format('%s %s · %s · %s%s', trim_scale(m.quantity), i.unit, e.place, e.status,
                case when e.deleted_at is not null then ' · entry deleted' else '' end) as details
  from public.report_materials m
  join demo_item i on i.id = m.item_id
  join entry e on e.id = m.report_id
  left join person w on w.id = e.worker_id
  union all
  select 2, 'Demo material stock movement', i.name, sm.created_at::date::text, c.label,
         format('%s %s %s%s%s', sm.movement_type, trim_scale(sm.quantity_delta), i.unit,
                coalesce(' · ' || nullif(sm.notes, ''), ''),
                case when e.id is null then ''
                     else format(' · entry by %s on %s', coalesce(w.label, '?'), e.work_date) end)
  from public.stock_movements sm
  join demo_item i on i.id = sm.item_id
  left join person c on c.id = sm.created_by
  left join entry e on e.id = sm.report_id
  left join person w on w.id = e.worker_id
  union all
  select 3, 'Job site with a demo name', s.name, s.created_at::date::text, c.label,
         format('%s · client %s, %s · %s · assignments: %s, work entries: %s, stock movements: %s',
                case when (s.name, s.client_name, s.city) in (('Residenza Aurora', 'Immobiliare Nord', 'Milano'),
                                                              ('Galleria Nord', 'Retail Group', 'Bergamo'),
                                                              ('Villa Rossi', 'Famiglia Rossi', 'Como'))
                     then 'demo row still in use' else 'not the demo row (different client or city)' end,
                s.client_name, s.city, s.status,
                (select count(*) from public.job_assignments a where a.job_site_id = s.id),
                (select count(*) from public.daily_reports r where r.job_site_id = s.id),
                (select count(*) from public.stock_movements sm where sm.job_site_id = s.id))
  from public.job_sites s
  left join person c on c.id = s.created_by
  where s.name in ('Residenza Aurora', 'Galleria Nord', 'Villa Rossi')
  union all
  select 4, 'Work entries per account', p.label,
         case when min(e.work_date) = max(e.work_date) then min(e.work_date)::text
              else min(e.work_date)::text || ' to ' || max(e.work_date)::text end,
         null,
         format('%s · work entries: %s%s', p.role, count(e.id),
                case when count(e.deleted_at) > 0 then format(' (deleted: %s)', count(e.deleted_at)) else '' end)
  from person p
  left join entry e on e.worker_id = p.id
  group by p.id, p.label, p.role
)
select what, name, coalesce(day, '') as "date", coalesce(person, '') as "by", details
from listing
order by sort, name, day, details;
