-- Otti Impianti: remove the demo rows that 002_demo_business_data.sql added.
--
-- Deletes only exact demo rows (same name, client and city for job sites;
-- same code and name for materials), and only when nothing uses them: no
-- worker assignment, report, report material or stock movement. Anything
-- still in use is kept and listed, so no real record is lost. A real job site
-- that happens to share a demo name is not touched.
-- Deleted rows cannot be brought back.
--
-- How to use: Supabase dashboard > SQL Editor > New query, paste this whole
-- file, press Run. The result lists every demo row and what happened to it.
drop table if exists pg_temp.demo_cleanup;
create temp table demo_cleanup(kind text, name text, outcome text);

do $$
declare
  demo record;
  link record;
  uses bigint;
  total bigint;
  removed bigint;
begin
  -- The demo deliveries only exist to give the demo materials some stock.
  delete from public.stock_movements
  where notes = 'Initial demo stock' and report_id is null
    and item_id in (select id from public.inventory_items
                    where (sku, name) in (('CAV-NYM-325', 'Cavo NYM 3x2,5'), ('BOX-503', 'Scatola 503'),
                                          ('QDR-12', 'Quadro 12 moduli'), ('TUB-020', 'Tubo corrugato Ø20')));
  get diagnostics removed = row_count;
  if removed > 0 then
    insert into demo_cleanup values ('stock movement', 'Initial demo stock', format('%s deleted', removed));
  end if;

  for demo in
    select 'job site' as kind, 'public.job_sites'::regclass as tbl, id, name
    from public.job_sites
    where (name, client_name, city) in (('Residenza Aurora', 'Immobiliare Nord', 'Milano'),
                                        ('Galleria Nord', 'Retail Group', 'Bergamo'),
                                        ('Villa Rossi', 'Famiglia Rossi', 'Como'))
    union all
    select 'material', 'public.inventory_items'::regclass, id, name
    from public.inventory_items
    where (sku, name) in (('CAV-NYM-325', 'Cavo NYM 3x2,5'), ('BOX-503', 'Scatola 503'),
                          ('QDR-12', 'Quadro 12 moduli'), ('TUB-020', 'Tubo corrugato Ø20'))
  loop
    -- Count every row in any table that points at this demo row.
    total := 0;
    for link in
      select k.conrelid::regclass as ref_table, a.attname as ref_column
      from pg_constraint k
      join pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1]
      where k.contype = 'f' and k.confrelid = demo.tbl
    loop
      execute format('select count(*) from %s where %I = $1', link.ref_table, link.ref_column)
        into uses using demo.id;
      total := total + uses;
    end loop;

    if total = 0 then
      execute format('delete from %s where id = $1', demo.tbl) using demo.id;
      insert into demo_cleanup values (demo.kind, demo.name, 'deleted');
    else
      insert into demo_cleanup values (demo.kind, demo.name,
        format('kept: still used by %s record(s) such as assignments, reports or stock movements', total));
    end if;
  end loop;
end $$;

select kind, name, outcome from demo_cleanup order by kind, name, outcome;
