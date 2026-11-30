#!/usr/bin/env node
// Writes ops/live-state-check.sql: one read-only query that compares a live
// Supabase project with the database this repo's SQL files produce.
//
// The expected state comes from applying 001, 003-019 and supabase/migrations
// (in that order, 002 demo data excluded) to an in-memory Postgres, exactly as
// the tests do. Run `node scripts/live-state-check.cjs` after adding a
// migration; `npm test` fails while the SQL file is out of date.
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const OUTPUT = path.join(root, 'ops', 'live-state-check.sql');

// Minimal stand-ins for what Supabase provides (same as the tests).
const SUPABASE_STUBS = `create publication supabase_realtime;
create role authenticated; create role anon; create role service_role;
create schema auth; create schema storage;
create table auth.users(id uuid primary key, email text unique, email_change text, raw_user_meta_data jsonb, encrypted_password text, deleted_at timestamptz);
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid$$;
create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(id uuid primary key, name text, bucket_id text, owner_id text);
create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1, '/')$$;`;

// Everything the check compares, as (kind, key, value) rows. The same query
// runs on the in-memory database (expected) and on the live project.
const SNAPSHOT_SQL = `select 'function' as kind,
         p.proname || '(' || oidvectortypes(p.proargtypes) || ')' as key,
         md5(concat_ws('|', replace(p.prosrc, chr(13), ''), p.prosecdef::text,
             coalesce(array_to_string(p.proconfig, ','), ''), pg_get_function_result(p.oid))) as value
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prokind in ('f', 'p')
    and p.prorettype <> 'event_trigger'::regtype
    and not exists (select 1 from pg_depend d
                    where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
  union all
  select 'app_can_call', p.proname || '(' || oidvectortypes(p.proargtypes) || ')', 'yes'
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef and p.prorettype <> 'event_trigger'::regtype
    and has_function_privilege('authenticated', p.oid, 'execute')
  union all
  select 'constraint', c.relname || ' / ' || k.conname, pg_get_constraintdef(k.oid)
  from pg_constraint k
  join pg_class c on c.oid = k.conrelid
  where c.relnamespace = 'public'::regnamespace and k.contype <> 'n'
  union all
  select 'default', c.relname || '.' || a.attname, pg_get_expr(d.adbin, d.adrelid)
  from pg_attrdef d
  join pg_attribute a on a.attrelid = d.adrelid and a.attnum = d.adnum
  join pg_class c on c.oid = d.adrelid
  where c.relnamespace = 'public'::regnamespace and not a.attisdropped
  union all
  select 'index', i.relname, pg_get_indexdef(i.oid)
  from pg_index x
  join pg_class i on i.oid = x.indexrelid
  where i.relnamespace = 'public'::regnamespace
  union all
  select 'table', c.relname,
         c.relkind::text || case when c.relkind in ('r', 'p') then ' rls=' || c.relrowsecurity::text else '' end
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')
  union all
  select 'column', c.relname || '.' || a.attname,
         format_type(a.atttypid, a.atttypmod) || case when a.attnotnull then ' not null' else '' end
  from pg_attribute a
  join pg_class c on c.oid = a.attrelid
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm') and a.attnum > 0 and not a.attisdropped
  union all
  select 'policy', schemaname || '.' || tablename || ' / ' || policyname,
         concat_ws('|', cmd, permissive, array_to_string(roles, ','),
                   md5(coalesce(qual, '') || '|' || coalesce(with_check, '')))
  from pg_policies
  where schemaname in ('public', 'storage')
  union all
  select 'trigger', c.relname || ' / ' || t.tgname, p.proname || '|' || t.tgtype::text || '|' || t.tgenabled::text
  from pg_trigger t
  join pg_class c on c.oid = t.tgrelid
  join pg_proc p on p.oid = t.tgfoid
  join pg_namespace pn on pn.oid = p.pronamespace
  where not t.tgisinternal and pn.nspname = 'public'
  union all
  select 'enum', t.typname, string_agg(e.enumlabel, ',' order by e.enumsortorder)
  from pg_type t
  join pg_enum e on e.enumtypid = t.oid
  join pg_namespace n on n.oid = t.typnamespace
  where n.nspname = 'public'
  group by t.typname
  union all
  select 'view', c.relname, md5(pg_get_viewdef(c.oid))
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('v', 'm')
  union all
  select 'realtime', schemaname || '.' || tablename, 'yes'
  from pg_publication_tables
  where pubname = 'supabase_realtime'
  union all
  select 'bucket', id, concat_ws('|', public::text, coalesce(file_size_limit::text, '-'),
                                 coalesce(array_to_string(allowed_mime_types, ','), '-'))
  from storage.buckets
  where id = 'report-photos'`;

function migrationFiles() {
  const dir = path.join(root, 'supabase');
  const numbered = fs.readdirSync(dir)
    .filter((name) => /^\d.*\.sql$/.test(name) && !name.startsWith('002'))
    .sort()
    .map((name) => path.join(dir, name));
  const migrations = fs.readdirSync(path.join(dir, 'migrations'))
    .filter((name) => name.endsWith('.sql'))
    .sort()
    .map((name) => path.join(dir, 'migrations', name));
  return [...numbered, ...migrations];
}

async function buildExpectedDb() {
  const { PGlite } = require('@electric-sql/pglite');
  const db = new PGlite();
  await db.exec(SUPABASE_STUBS);
  for (const file of migrationFiles()) {
    await db.exec(fs.readFileSync(file, 'utf8').replace('create extension if not exists pgcrypto;', ''));
  }
  return db;
}

async function expectedSnapshot(db) {
  const rows = (await db.query(`select kind, key, value from (${SNAPSHOT_SQL}) snapshot order by kind, key`)).rows;
  const major = (await db.query("select current_setting('server_version_num')::int / 10000 as major")).rows[0].major;
  return { rows, major };
}

const sqlText = (value) => `'${String(value).replace(/'/g, "''")}'`;

// Exact rows from 002_demo_business_data.sql, so a real "Villa Rossi" job
// site or "Scatola 503" stock item is never mistaken for demo data.
const DEMO_SITES = "('Residenza Aurora', 'Immobiliare Nord', 'Milano'), ('Galleria Nord', 'Retail Group', 'Bergamo'), ('Villa Rossi', 'Famiglia Rossi', 'Como')";
const DEMO_ITEMS = "('CAV-NYM-325', 'Cavo NYM 3x2,5'), ('BOX-503', 'Scatola 503'), ('QDR-12', 'Quadro 12 moduli'), ('TUB-020', 'Tubo corrugato Ø20')";

function renderCheckSql({ rows, major }) {
  const expected = rows.map((row) => `  (${sqlText(row.kind)}, ${sqlText(row.key)}, ${sqlText(row.value)})`).join(',\n');
  // Postgres prints policies, constraints and defaults as text; another major
  // version can print the same rule differently, so then a change needs a look.
  const sameMajor = `case when current_setting('server_version_num')::int / 10000 = ${major} then 'PROBLEM' else 'CHECK' end`;
  return `-- Otti Impianti: live database check (read-only; it changes nothing).
--
-- Compares this Supabase project with the database the repo's SQL files
-- produce (001, 003-019 and supabase/migrations, in order; 002 demo data
-- excluded), and looks for demo data and accounts in a broken state.
--
-- How to use: Supabase dashboard > SQL Editor > New query, paste this whole
-- file, press Run. It returns one short table (status OK / CHECK / PROBLEM).
--
-- Generated by scripts/live-state-check.cjs from the migrations. After adding
-- a migration, run: node scripts/live-state-check.cjs
with expected(kind, key, value) as (values
${expected}
),
live as (
  ${SNAPSHOT_SQL}
),
diff as (
  select coalesce(e.kind, l.kind) as kind, coalesce(e.key, l.key) as key,
         case when l.key is null then 'missing' when e.key is null then 'unexpected' else 'changed' end as change
  from expected e
  full join live l on l.kind = e.kind and l.key = e.key
  where e.value is distinct from l.value
),
rules(kind, sort, area, if_missing, if_changed, if_unexpected) as (values
  ('function', 10, 'Database functions match the repo', 'PROBLEM', 'PROBLEM', 'CHECK'),
  ('app_can_call', 20, 'Protected functions logged-in users can call', 'PROBLEM', 'PROBLEM', 'PROBLEM'),
  ('table', 30, 'Tables and row-level security', 'PROBLEM', 'PROBLEM', 'CHECK'),
  ('column', 40, 'Table columns', 'PROBLEM', 'PROBLEM', 'CHECK'),
  ('constraint', 42, 'Constraints (rules on stored data)', 'PROBLEM', ${sameMajor}, 'CHECK'),
  ('default', 44, 'Column default values', 'PROBLEM', ${sameMajor}, 'CHECK'),
  ('policy', 50, 'Access policies', 'PROBLEM', ${sameMajor}, 'PROBLEM'),
  ('trigger', 60, 'Triggers', 'PROBLEM', 'PROBLEM', 'CHECK'),
  ('enum', 70, 'Fixed value lists (roles, statuses)', 'PROBLEM', 'PROBLEM', 'CHECK'),
  ('view', 80, 'Views', 'PROBLEM', 'CHECK', 'CHECK'),
  ('index', 85, 'Indexes (speed only)', 'CHECK', 'CHECK', 'CHECK'),
  ('realtime', 90, 'Live-update (realtime) tables', 'PROBLEM', 'PROBLEM', 'CHECK'),
  ('bucket', 100, 'Photo storage bucket', 'PROBLEM', 'PROBLEM', 'CHECK')
),
ranked as (
  select d.kind, d.change, d.key,
         case d.change when 'missing' then r.if_missing when 'changed' then r.if_changed else r.if_unexpected end as level,
         row_number() over (partition by d.kind, d.change order by d.key) as rn,
         count(*) over (partition by d.kind, d.change) as n
  from diff d
  join rules r on r.kind = d.kind
),
per_change as (
  select kind, change, level,
         case when kind = 'app_can_call' and change = 'missing' then 'app cannot call'
              when kind = 'app_can_call' and change = 'unexpected' then 'callable but should not be'
              else change end
           || ' (' || max(n) || '): ' || string_agg(key, ', ' order by key) filter (where rn <= 8)
           || case when max(n) > 8 then ', ...' else '' end as text
  from ranked
  where level <> 'OK'
  group by kind, change, level
),
compared as (
  select r.sort, r.area,
         case when bool_or(p.level = 'PROBLEM') then 'PROBLEM'
              when bool_or(p.level = 'CHECK') then 'CHECK'
              else 'OK' end as status,
         coalesce(string_agg(p.text, ' | ' order by p.change),
                  format('%s checked, all match', (select count(*) from expected e where e.kind = r.kind))) as details
  from rules r
  left join per_change p on p.kind = r.kind
  group by r.sort, r.area, r.kind
),
protected as (
  select p.proname, p.proconfig, has_function_privilege('anon', p.oid, 'execute') as anon_can_call
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef
),
demo as (
  select (select count(*) from public.job_sites where (name, client_name, city) in (${DEMO_SITES})) as sites,
         (select count(*) from public.inventory_items where (sku, name) in (${DEMO_ITEMS})) as items,
         (select count(*) from public.stock_movements where notes = 'Initial demo stock') as movements
),
broken_accounts as (
  select count(*) as n
  from public.profiles p
  left join auth.users u on u.id = p.id
  where p.active and (u.id is null or u.deleted_at is not null or p.account_deletion_requested_at is not null)
),
extra as (
  select 110 as sort, 'Protected functions open to anonymous users' as area,
         case when count(*) filter (where anon_can_call) = 0 then 'OK' else 'PROBLEM' end as status,
         coalesce(string_agg(proname, ', ' order by proname) filter (where anon_can_call), 'none') as details
  from protected
  union all
  select 120, 'Protected functions without a fixed search_path',
         case when count(*) filter (where not coalesce(proconfig::text, '') like '%search_path=%') = 0 then 'OK' else 'PROBLEM' end,
         coalesce(string_agg(proname, ', ' order by proname)
                    filter (where not coalesce(proconfig::text, '') like '%search_path=%'), 'none')
  from protected
  union all
  select 130, 'Demo data (002_demo_business_data.sql)',
         case when sites + items + movements = 0 then 'OK' else 'PROBLEM' end,
         format('%s demo job sites, %s demo materials, %s demo stock movements', sites, items, movements)
  from demo
  union all
  select 140, 'Active accounts in a broken state',
         case when n = 0 then 'OK' else 'PROBLEM' end, format('%s', n)
  from broken_accounts
  union all
  select 150, 'Accounts (information only)', 'INFO',
         format('%s active admins, %s other active accounts, %s inactive',
                count(*) filter (where active and role::text = 'admin'),
                count(*) filter (where active and role::text <> 'admin'),
                count(*) filter (where not active))
  from public.profiles
  union all
  select 160, 'Postgres version (information only)', 'INFO',
         format('live %s; the repo tests use %s', current_setting('server_version'), ${major})
  union all
  -- Not from the repo: e.g. Supabase's optional rls_auto_enable helper, which
  -- turns on row-level security for every new table.
  select 170, 'Event-trigger helpers in public (information only)', 'INFO',
         coalesce(string_agg(e.evtname || ' runs ' || p.proname || '() on ' || e.evtevent
                             || case when e.evtenabled = 'D' then ' (disabled)' else '' end, ', '), 'none')
  from pg_event_trigger e
  join pg_proc p on p.oid = e.evtfoid
  where p.pronamespace = 'public'::regnamespace
)
select area, status, details
from (select sort, area, status, details from compared
      union all
      select sort, area, status, details from extra) checks
order by sort;
`;
}

async function main() {
  const db = await buildExpectedDb();
  try {
    fs.writeFileSync(OUTPUT, renderCheckSql(await expectedSnapshot(db)));
  } finally {
    await db.close();
  }
  console.log(`Wrote ${path.relative(root, OUTPUT)}`);
}

module.exports = { OUTPUT, DEMO_SITES, DEMO_ITEMS, buildExpectedDb, expectedSnapshot, renderCheckSql };
if (require.main === module) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
