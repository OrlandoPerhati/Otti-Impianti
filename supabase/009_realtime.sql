-- Enable realtime database-change events for operational tables.

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'daily_reports') then
    alter publication supabase_realtime add table public.daily_reports;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'stock_movements') then
    alter publication supabase_realtime add table public.stock_movements;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'job_assignments') then
    alter publication supabase_realtime add table public.job_assignments;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'job_sites') then
    alter publication supabase_realtime add table public.job_sites;
  end if;
end $$;
