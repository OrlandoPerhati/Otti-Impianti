const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { PGlite } = require("@electric-sql/pglite");
test("launch security policies reject stale sessions and preserve evidence", async () => {
  const db = new PGlite();
  const dir = path.join(__dirname, "../supabase");
  await db.exec(`create publication supabase_realtime;create role authenticated;create role anon;create role service_role;
 create schema auth;create schema storage;
 create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb,encrypted_password text,deleted_at timestamptz);
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key,name text,bucket_id text,owner_id text);
 create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;`);
  await db.exec("alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;");
  for (const file of fs
    .readdirSync(dir)
    .filter((f) => /^\d.*sql$/.test(f) && !f.startsWith("002"))
    .sort())
    await db.exec(
      fs
        .readFileSync(path.join(dir, file), "utf8")
        .replace("create extension if not exists pgcrypto;", ""),
    );
  await db.exec(
    fs.readFileSync(path.join(dir, "017_work_entries.sql"), "utf8"),
  );

  assert.equal((await db.query("select count(*)::int as n from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef and has_function_privilege('anon',p.oid,'execute')")).rows[0].n, 0);
  assert.equal((await db.query("select has_function_privilege('authenticated','public.handle_new_user()','execute') as allowed")).rows[0].allowed, false);
  const admin = "00000000-0000-4000-8000-000000000001";
  const worker = "00000000-0000-4000-8000-000000000002";
  const other = "00000000-0000-4000-8000-000000000003";
  const report = "00000000-0000-4000-8000-000000000011";
  const attached = worker + "/" + report + "/evidence.jpg";
  const loose = worker + "/" + report + "/retry.jpg";
  await db.query("insert into auth.users(id,email,encrypted_password,raw_user_meta_data) values($1,'admin@test.local','initial','{}'),($2,'worker@test.local','initial','{}'),($3,'other@test.local','initial','{}')", [admin,worker,other]);
  await db.exec("update profiles set active=true");
  await db.query("update profiles set role='admin' where id=$1", [admin]);
  await db.query("insert into daily_reports(id,worker_id,work_kind,intervention_title,work_date,start_time,end_time,description,status) values($1,$2,'intervento','Customer',current_date,'08:00','10:00','Electrical work','approved')", [report,worker]);
  await db.query("insert into report_photos(report_id,storage_path,phase) values($1,$2,'after')", [report,attached]);
  for (const name of [attached,loose]) await db.query("insert into storage.objects(id,bucket_id,name,owner_id) values(gen_random_uuid(),'report-photos',$1,$2)", [name,worker]);
  await db.exec("alter table storage.objects enable row level security; grant usage on schema public,auth,storage to authenticated; grant select,insert,update,delete on all tables in schema public,storage to authenticated; grant usage,select on all sequences in schema public to authenticated;");
  async function as(id) {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
    await db.exec("set role authenticated");
  }
  await as(other);
  assert.equal((await db.query("select count(*)::int as n from daily_reports")).rows[0].n,0);
  assert.equal((await db.query("select count(*)::int as n from storage.objects")).rows[0].n,0);
  await as(worker);
  assert.equal((await db.query("select count(*)::int as n from daily_reports")).rows[0].n,1);
  assert.equal((await db.query("delete from storage.objects where name=$1 returning id",[attached])).rows.length,0);
  assert.equal((await db.query("delete from storage.objects where name=$1 returning id",[loose])).rows.length,1);
  await db.exec("reset role");
  await db.query("update profiles set active=false where id=$1",[worker]);
  await as(worker);
  assert.equal((await db.query("select count(*)::int as n from daily_reports")).rows[0].n,0);
  assert.equal((await db.query("select count(*)::int as n from storage.objects")).rows[0].n,0);
  await assert.rejects(db.query("select inventory_catalog()"), /Authentication/);
  await db.exec("reset role");
  await db.query("update profiles set active=true,must_change_password=true where id=$1",[worker]);
  await as(worker);
  assert.equal((await db.query("select count(*)::int as n from daily_reports")).rows[0].n,0);
  await assert.rejects(db.query("select complete_password_change()"),/Change your password/);
  await db.exec("reset role");
  await db.query("update auth.users set raw_user_meta_data=$2 where id=$1",[worker, JSON.stringify({role:"admin"})]);
  await as(worker);
  await assert.rejects(db.query("select complete_password_change()"),/Change your password/);
  await db.exec("reset role");
  await db.query("update auth.users set encrypted_password='new hash' where id=$1",[worker]);
  await as(worker);
  await db.query("select complete_password_change()");
  assert.equal((await db.query("select current_user_role()::text as role")).rows[0].role,"worker");
  assert.equal((await db.query("select count(*)::int as n from daily_reports")).rows[0].n,1);
  await db.exec("reset role");
  const signup = "00000000-0000-4000-8000-000000000004";
  await db.query("insert into auth.users(id,email,raw_user_meta_data) values($1,'signup@test.local',$2)",[signup, JSON.stringify({role:"admin",active:true})]);
  await as(signup);
  assert.equal((await db.query("select current_user_role()::text as role")).rows[0].role,null);
  await assert.rejects(db.query("select inventory_catalog()"),/Authentication/);
  await db.close();
});
