const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {PGlite} = require("@electric-sql/pglite");
test("anonymous legacy report submission is blocked by the launch permission fix", async () => {
  const db = new PGlite();
  const dir = path.join(__dirname, "../supabase");
  await db.exec(`create publication supabase_realtime;create role authenticated;create role anon;create role service_role;
 create schema auth;create schema storage;
 create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb,encrypted_password text,deleted_at timestamptz);
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key,name text,bucket_id text,owner_id text);
 create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;`);
  await db.exec("alter default privileges in schema public grant execute on functions to anon,authenticated,service_role;");
  for (const file of fs
    .readdirSync(dir)
    .filter((f) => /^\d.*sql$/.test(f) && !f.startsWith("002") && !f.startsWith("019"))
    .sort())
    await db.exec(
      fs
        .readFileSync(path.join(dir, file), "utf8")
        .replace("create extension if not exists pgcrypto;", ""),
    );
  await db.exec(
    fs.readFileSync(path.join(dir, "017_work_entries.sql"), "utf8"),
  );

  const worker = "00000000-0000-4000-8000-000000000002";
  const report = "00000000-0000-4000-8000-000000000011";
  await db.query("insert into auth.users(id,email,raw_user_meta_data) values($1,'worker@test.local','{}')", [worker]);
  await db.query("insert into daily_reports(id,worker_id,work_kind,intervention_title,work_date,start_time,end_time,description,status) values($1,$2,'intervento','Test customer',current_date,'08:00','10:00','Electrical work','draft')", [report,worker]);
  await db.exec("grant usage on schema public,auth to anon; set role anon");
  await db.query("select public.submit_daily_report($1)", [report]);
  await db.exec("reset role");
  assert.equal((await db.query("select status from daily_reports where id=$1",[report])).rows[0].status,"submitted");
  await db.exec(fs.readFileSync(path.join(dir,"019_launch_access_controls.sql"),"utf8"));
  await db.exec("set role anon");
  await assert.rejects(db.query("select public.submit_daily_report($1)",[report]), /permission denied/);
  await db.close();
});
