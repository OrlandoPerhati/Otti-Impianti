-- Otti Impianti: remove the test work entries that used a demo material, then
-- the demo materials themselves.
--
-- Use it only if every work entry that used Cavo NYM 3x2,5, Scatola 503,
-- Quadro 12 moduli or Tubo corrugato Ø20 was a test (ops/demo-data-usage.sql
-- lists them). All at once, or not at all, it deletes:
--   * those work entries, with their materials, photo records and stock
--     movements. Any other material they used gets back the stock they took;
--   * every stock movement of the demo materials, then the materials.
-- It deletes nothing if another material would be left with negative stock.
-- Deleted rows cannot be brought back. Photo files stay in Storage: the
-- result lists the folders to delete in Storage > report-photos.
--
-- How to use: Supabase dashboard > SQL Editor > New query, paste this whole
-- file, press Run. Running it again finds nothing more to delete.
drop table if exists pg_temp.test_cleanup;
create temp table test_cleanup(sort integer, what text, details text);

do $$
declare
  demo_items uuid[];
  entries uuid[];
  blocked text;
  other_moves bigint;
  moves bigint;
  removed_entries bigint;
  removed_items bigint;
begin
  select coalesce(array_agg(id), '{}') into demo_items
  from public.inventory_items
  where (sku, name) in (('CAV-NYM-325', 'Cavo NYM 3x2,5'), ('BOX-503', 'Scatola 503'),
                        ('QDR-12', 'Quadro 12 moduli'), ('TUB-020', 'Tubo corrugato Ø20'));

  -- The test entries: every work entry that lists a demo material or moved its stock.
  select coalesce(array_agg(r.id), '{}') into entries
  from public.daily_reports r
  where exists (select 1 from public.report_materials m where m.report_id = r.id and m.item_id = any(demo_items))
     or exists (select 1 from public.stock_movements sm where sm.report_id = r.id and sm.item_id = any(demo_items));

  -- Stop if another material would end up below zero without these entries.
  select string_agg(i.name, ', ' order by i.name) into blocked
  from public.inventory_items i
  where i.id <> all(demo_items)
    and exists (select 1 from public.stock_movements sm where sm.item_id = i.id and sm.report_id = any(entries))
    and (select coalesce(sum(sm.quantity_delta), 0) from public.stock_movements sm
         where sm.item_id = i.id and not coalesce(sm.report_id = any(entries), false)) < 0;
  if blocked is not null then
    raise exception 'Nothing was deleted: without the test entries, % would have negative stock.', blocked;
  end if;

  insert into test_cleanup
  select 1, 'Work entry deleted',
         format('%s · %s · %s · %s%s', r.work_date, coalesce(p.full_name, '?'),
                coalesce(s.name, nullif(r.intervention_title, ''), r.work_kind), r.status,
                case when r.deleted_at is not null then ' · deleted earlier' else '' end)
  from public.daily_reports r
  left join public.profiles p on p.id = r.worker_id
  left join public.job_sites s on s.id = r.job_site_id
  where r.id = any(entries);

  -- Photo files can only be deleted through Storage, so list their folders.
  insert into test_cleanup
  select 4, 'Photo folder to delete in Storage', format('report-photos/%s (%s files)', folder, files)
  from (select folder,
               (select count(*) from storage.objects o
                where o.bucket_id = 'report-photos' and o.name like (folder || '/%')) as files
        from (select r.worker_id || '/' || r.id as folder
              from public.daily_reports r where r.id = any(entries)
              union
              select regexp_replace(ph.storage_path, '/[^/]*$', '')
              from public.report_photos ph where ph.report_id = any(entries)) folders) counted
  where files > 0;

  select count(*) into other_moves
  from public.stock_movements
  where report_id = any(entries) and item_id <> all(demo_items);
  delete from public.stock_movements
  where item_id = any(demo_items) or report_id = any(entries);
  get diagnostics moves = row_count;

  -- Their materials and photo records are deleted with them.
  delete from public.daily_reports where id = any(entries);
  get diagnostics removed_entries = row_count;

  insert into test_cleanup
  select 3, 'Material deleted', name from public.inventory_items where id = any(demo_items);
  delete from public.inventory_items where id = any(demo_items);
  get diagnostics removed_items = row_count;

  if moves > 0 then
    insert into test_cleanup values (2, 'Stock movements deleted',
      case when other_moves = 0 then format('%s', moves)
           else format('%s (%s of them for other materials, whose stock no longer counts the test entries)',
                       moves, other_moves) end);
  end if;

  if removed_entries + moves + removed_items = 0 then
    insert into test_cleanup values (0, 'Nothing to delete',
      'No work entry or stock movement uses a demo material, and the demo materials are gone.');
  else
    insert into public.audit_log(action, entity_type, metadata)
    values ('test_entries_removed', 'daily_report',
            jsonb_build_object('work_entries', removed_entries, 'stock_movements', moves,
                               'materials', removed_items, 'entry_ids', to_jsonb(entries)));
  end if;
end $$;

-- What is left, so you can see whether any other test data remains.
insert into test_cleanup
select 5, 'Work entries left',
       format('%s: %s%s',
              p.full_name || case when p.account_deleted_at is not null then ' (deleted account)'
                                  when not p.active then ' (inactive)' else '' end,
              count(r.id),
              case when count(r.id) = 0 then ''
                   when min(r.work_date) = max(r.work_date) then format(' (%s)', min(r.work_date))
                   else format(' (%s to %s)', min(r.work_date), max(r.work_date)) end)
from public.profiles p
left join public.daily_reports r on r.worker_id = p.id and r.deleted_at is null
group by p.id, p.full_name, p.account_deleted_at, p.active;

insert into test_cleanup
select 6, 'Job site with a demo name (not touched)', format('%s · client %s, %s · %s', name, client_name, city, status)
from public.job_sites
where name in ('Residenza Aurora', 'Galleria Nord', 'Villa Rossi');

select what, details from test_cleanup order by sort, details;
