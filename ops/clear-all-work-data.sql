-- Otti Impianti: clear ALL work data, keeping the accounts.
--
-- Deletes every job site, worker assignment, material, work entry (with its
-- materials and photo records) and stock movement. Accounts and the activity
-- log are kept. Use it only while all of that is test data, before the pilot.
-- Deleted rows cannot be brought back.
--
-- How to use (Supabase dashboard > SQL Editor > New query):
--   1. Paste this whole file and press Run. Nothing is deleted: the result
--      lists everything that would be.
--   2. If all of it is test data, change false to true on the DELETE SWITCH
--      line below and press Run again.
--   3. Then delete the photo files in Storage > report-photos (the result says
--      how many there are). The database cannot delete files itself.
drop table if exists pg_temp.work_data;
create temp table work_data(sort integer, what text, details text);

do $$
declare
  delete_now constant boolean := false;  -- DELETE SWITCH: false = only list, true = delete
  sites bigint;
  assignments bigint;
  items bigint;
  entries bigint;
  movements bigint;
begin
  select count(*) into sites from public.job_sites;
  select count(*) into assignments from public.job_assignments;
  select count(*) into items from public.inventory_items;
  select count(*) into entries from public.daily_reports;
  select count(*) into movements from public.stock_movements;

  if sites + assignments + items + entries + movements = 0 then
    insert into work_data values (0, 'Nothing to delete',
      'There are no job sites, materials, work entries or stock movements.');
  elsif delete_now then
    insert into work_data values (0, 'DELETED', 'Everything listed below was deleted.');
  else
    insert into work_data values (0, 'PREVIEW: nothing deleted',
      'Everything listed below would be deleted. To do it, change false to true on the DELETE SWITCH line and run again.');
  end if;

  insert into work_data
  select 1, 'Job site', format('%s · client %s, %s · %s', name, client_name, city, status)
  from public.job_sites;

  if assignments > 0 then
    insert into work_data values (1, 'Worker assignments to job sites', format('%s', assignments));
  end if;

  insert into work_data
  select 2, 'Material', format('%s (%s) · stock %s %s', i.name, i.sku,
         trim_scale(coalesce((select sum(m.quantity_delta) from public.stock_movements m where m.item_id = i.id), 0)),
         i.unit)
  from public.inventory_items i;

  insert into work_data
  select 3, 'Work entries',
         format('%s: %s%s%s', coalesce(p.full_name, '?'), count(*),
                case when min(r.work_date) = max(r.work_date) then format(' (%s)', min(r.work_date))
                     else format(' (%s to %s)', min(r.work_date), max(r.work_date)) end,
                case when count(r.deleted_at) > 0 then format(', %s of them deleted earlier', count(r.deleted_at)) else '' end)
  from public.daily_reports r
  left join public.profiles p on p.id = r.worker_id
  group by p.id, p.full_name;

  if movements > 0 then
    insert into work_data values (4, 'Stock movements', format('%s', movements));
  end if;

  if delete_now and sites + assignments + items + entries + movements > 0 then
    delete from public.stock_movements;
    delete from public.daily_reports;  -- their materials and photo records go with them
    delete from public.job_assignments;
    delete from public.job_sites;
    delete from public.inventory_items;
    insert into public.audit_log(action, entity_type, metadata)
    values ('work_data_cleared', 'project',
            jsonb_build_object('job_sites', sites, 'assignments', assignments, 'materials', items,
                               'work_entries', entries, 'stock_movements', movements));
  end if;
end $$;

-- Photo files belong to work entries, so once those are cleared every file is left over.
insert into work_data
select 5, 'Photo files in Storage',
       format('%s file(s) in %s folder(s) in report-photos: delete these folders in Storage once the rest is cleared',
              count(*), count(distinct split_part(name, '/', 1)))
from storage.objects
where bucket_id = 'report-photos'
having count(*) > 0;

insert into work_data
select 6, 'Accounts (kept)',
       string_agg(full_name || case when account_deleted_at is not null then ' (deleted account)'
                                    when not active then ' (inactive)'
                                    when role::text = 'admin' then ' (admin)' else '' end,
                  ', ' order by full_name)
from public.profiles;

select what, details from work_data order by sort, what, details;
