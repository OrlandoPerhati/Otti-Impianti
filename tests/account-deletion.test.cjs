const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { PGlite } = require("@electric-sql/pglite");

test("account deletion permissions, retries and preserved worker history", async () => {
  const db = new PGlite();
  const dir = path.join(__dirname, "../supabase");
  await db.exec(`create publication supabase_realtime;create role authenticated;create role anon;create role service_role;
 create schema auth;create schema storage;
 create table auth.users(id uuid primary key,email text unique,raw_user_meta_data jsonb,encrypted_password text,deleted_at timestamptz);
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key,name text,bucket_id text,owner_id text);
 create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;`);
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

  const admin = "00000000-0000-4000-8000-000000000001";
  const worker = "00000000-0000-4000-8000-000000000002";
  const replacement = "00000000-0000-4000-8000-000000000003";
  await db.query("insert into auth.users(id,email,raw_user_meta_data) values ($1,'admin@test.local','{}'),($2,'worker@test.local','{}')", [admin, worker]);
  await db.exec("update profiles set active=true");
  await db.query("update profiles set role='admin' where id=$1", [admin]);
  await db.query("insert into daily_reports(worker_id,work_kind,intervention_title,work_date,start_time,end_time,break_minutes,description) values ($1,'intervento','Customer',current_date,'08:00','10:00',0,'Electrical work')", [worker]);
  await db.query("insert into storage.objects(id,name,bucket_id,owner_id) values(gen_random_uuid(),'photo.jpg','report-photos',$1)", [worker]);
  await db.exec("grant usage on schema public to authenticated, service_role");
  await db.exec("set role authenticated");
  await assert.rejects(db.query("select prepare_worker_deletion($1,$2)", [worker, admin]), /permission denied/);
  await db.exec("reset role");
  await db.exec("set role service_role");
  await assert.rejects(db.query("select prepare_worker_deletion($1,$2)", [admin, admin]), /own account/);
  await assert.rejects(db.query("select prepare_worker_deletion($1,$2)", [worker, worker]), /Admin permission/);
  await db.query("select prepare_worker_deletion($1,$2)", [worker, admin]);
  await db.query("select prepare_worker_deletion($1,$2)", [worker, admin]);
  await db.exec("reset role");
  assert.equal((await db.query("select count(*)::int as n from audit_log where action='worker_deletion_requested'")).rows[0].n, 1);
  assert.equal((await db.query("select active from profiles where id=$1", [worker])).rows[0].active, false);
  await assert.rejects(db.query("update profiles set active=true where id=$1", [worker]), /pending or complete/);
  // Emulate the Auth API update. The real hosted Auth API must also be smoke-tested.
  await db.query("update auth.users set deleted_at=now(), email='deleted-id' where id=$1", [worker]);
  await db.query("update auth.users set deleted_at=deleted_at where id=$1", [worker]);
  assert.equal((await db.query("select count(*)::int as n from audit_log where action='worker_deleted'")).rows[0].n, 1);
  const logged = (await db.query("select actor_id,metadata from audit_log where action='worker_deleted'")).rows[0];
  assert.equal(logged.actor_id, admin);
  assert.equal(logged.metadata.email, "worker@test.local");
  assert.equal((await db.query("select count(*)::int as n from daily_reports where worker_id=$1", [worker])).rows[0].n, 1);
  assert.equal((await db.query("select count(*)::int as n from storage.objects")).rows[0].n, 1);
  await db.query("insert into auth.users(id,email,raw_user_meta_data) values ($1,'worker@test.local','{}')", [replacement]);
  assert.equal((await db.query("select count(*)::int as n from daily_reports where worker_id=$1", [replacement])).rows[0].n, 0);
  assert.equal((await db.query("select prepare_worker_deletion($1,$2) as needed", [worker, admin])).rows[0].needed, false);
  await db.exec(fs.readFileSync(path.join(dir, "018_worker_account_deletion.sql"), "utf8"));
  await db.close();
});
