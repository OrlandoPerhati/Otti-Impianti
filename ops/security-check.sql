-- Read-only checks for the deployed Supabase project.
-- Run as project owner in the SQL Editor or through the connected project.
-- The SQL Editor only shows the LAST query's result when you run them all:
-- select one query at a time and press Run. For a one-table summary that also
-- compares the project with the repo's migrations, use live-state-check.sql.
select schemaname, tablename, rowsecurity
from pg_tables
where schemaname='public' and tablename in
('profiles','job_sites','job_assignments','inventory_items','daily_reports',
 'report_materials','report_photos','stock_movements','audit_log')
order by tablename;

select id, public, file_size_limit, allowed_mime_types
from storage.buckets where id='report-photos';

select tablename, policyname, permissive, roles, cmd
from pg_policies
where schemaname in ('public','storage')
order by schemaname, tablename, policyname;

select p.proname, p.prosecdef as security_definer,
  has_function_privilege('anon',p.oid,'execute') as anonymous_execute,
  has_function_privilege('authenticated',p.oid,'execute') as authenticated_execute
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.prosecdef
order by p.proname;

-- Review any active user without an Auth identity, pending deletion, or active
-- account with a deleted Auth identity. Expected count after completed work is 0.
select count(*) as inconsistent_account_count
from public.profiles p left join auth.users u on u.id=p.id
where p.active and (u.id is null or u.deleted_at is not null or p.account_deletion_requested_at is not null);
