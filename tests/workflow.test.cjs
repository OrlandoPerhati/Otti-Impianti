const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { PGlite } = require("@electric-sql/pglite");

test("work-entry migration and permission/inventory lifecycle", async (t) => {
  const db = new PGlite();
  const dir = path.join(__dirname, "../supabase");
  await db.exec(`create publication supabase_realtime;create role authenticated;create role anon;create role service_role;
 create schema auth;create schema storage;
 create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb,encrypted_password text,deleted_at timestamptz);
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
  const admin = "00000000-0000-4000-8000-000000000001",
    worker = "00000000-0000-4000-8000-000000000002",
    other = "00000000-0000-4000-8000-000000000003";
  const site = "00000000-0000-4000-8000-000000000010",
    site2 = "00000000-0000-4000-8000-000000000011",
    item = "00000000-0000-4000-8000-000000000020";
  const id = (n) =>
    `00000000-0000-4000-8000-${String(100 + n).padStart(12, "0")}`;
  await db.query(
    `insert into auth.users(id,email,raw_user_meta_data) values($1,'admin@test.local','{}'),($2,'worker@test.local','{}'),($3,'other@test.local','{}')`,
    [admin, worker, other],
  );
  await db.exec("update profiles set active=true");
  await db.query(`update public.profiles set role='admin' where id=$1`, [
    admin,
  ]);
  await db.query(
    `insert into public.job_sites(id,name,client_name,address,city) values($1,'Site A','Customer','Street','Roma'),($2,'Site B','Customer','Street','Roma')`,
    [site, site2],
  );
  await db.query(
    `insert into public.inventory_items(id,sku,name,category,unit) values($1,'cable','Cable','Electrical','m')`,
    [item],
  );
  await db.query(
    `insert into public.stock_movements(item_id,movement_type,quantity_delta,created_by) values($1,'delivery',100,$2)`,
    [item, admin],
  );
  await db.exec(
    "grant usage on schema public,auth to authenticated; grant select,insert,update,delete on all tables in schema public to authenticated; grant usage,select on all sequences in schema public to authenticated;",
  );
  async function as(user) {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
      user,
    ]);
    await db.exec("set role authenticated");
  }
  const date = (await db.query("select public.business_today()::text as d"))
    .rows[0].d;
  const entry = (n, more = {}) => ({
    id: id(n),
    revision: 0,
    work_kind: "intervento",
    job_site_id: null,
    intervention_title: "Light replacement",
    work_date: date,
    start_time: "08:00",
    end_time: "10:00",
    break_minutes: 0,
    description: "Replace lamp",
    material_notes: "2 lamps purchased",
    ...more,
  });
  async function save(e, submit = true) {
    return (
      await db.query(
        "select to_jsonb(public.save_work_entry($1::jsonb,$2)) as e",
        [JSON.stringify(e), submit],
      )
    ).rows[0].e;
  }
  const balance = async () =>
    Number(
      (
        await db.query(
          "select sum(quantity_delta) as n from public.stock_movements where item_id=$1",
          [item],
        )
      ).rows[0].n,
    );
  let a;
  await t.test("multiple assignments are preserved", async () => {
    await as(admin);
    await db.query("select public.assign_worker_to_job_site($1,$2)", [
      site,
      worker,
    ]);
    await db.query("select public.assign_worker_to_job_site($1,$2)", [
      site2,
      worker,
    ]);
    assert.equal(
      (
        await db.query(
          "select count(distinct job_site_id)::int as n from public.job_assignments where worker_id=$1 and active",
          [worker],
        )
      ).rows[0].n,
      2,
    );
  });
  await t.test("worker can submit a site-less service call", async () => {
    await as(worker);
    a = await save(entry(1));
    assert.equal(a.status, "submitted");
    assert.equal(a.worker_id, worker);
  });
  await t.test(
    "overlap is rejected but adjacent hours are accepted",
    async () => {
      await assert.rejects(
        save(entry(2, { start_time: "09:00", end_time: "11:00" })),
        /overlap/,
      );
      await save(
        entry(2, {
          start_time: "10:00",
          end_time: "12:00",
          work_kind: "cantiere",
          job_site_id: site,
        }),
      );
    },
  );
  await t.test(
    "foreign site assignment and other worker edit are denied",
    async () => {
      await as(other);
      await assert.rejects(
        save(entry(3, { work_kind: "cantiere", job_site_id: site })),
        /not assigned/,
      );
      await assert.rejects(
        save({ ...a, description: "Malicious edit" }),
        /cannot be edited/,
      );
    },
  );
  await t.test("return reason is required, retained and editable", async () => {
    await as(admin);
    await assert.rejects(
      db.query("select public.reject_daily_report($1,$2)", [a.id, ""]),
      /reason/,
    );
    await db.query("select public.reject_daily_report($1,$2)", [
      a.id,
      "Please add customer address",
    ]);
    await as(worker);
    a = (
      await db.query("select * from public.daily_reports where id=$1", [a.id])
    ).rows[0];
    assert.match(a.rejection_note, /customer/);
    a = await save({ ...a, intervention_title: "Customer, Via Roma 1" });
    assert.equal(a.status, "submitted");
    assert.equal(a.rejection_note, null);
  });
  await t.test("approval does not change warehouse stock", async () => {
    await as(admin);
    await db.query("select public.approve_daily_report($1)", [a.id]);
    assert.equal(await balance(), 100);
    a = (
      await db.query("select * from public.daily_reports where id=$1", [a.id])
    ).rows[0];
  });
  await t.test(
    "worker cannot edit approved report or approve it directly",
    async () => {
      await as(worker);
      await assert.rejects(
        save({ ...a, description: "changed" }),
        /cannot be edited/,
      );
      await assert.rejects(
        db.query("select public.approve_daily_report($1)", [id(2)]),
        /permission/,
      );
    },
  );
  await t.test(
    "admin edits preserve audit history and reject stale revision",
    async () => {
      await as(admin);
      let old = a;
      a = await save({ ...a, description: "Corrected by admin" }, false);
      assert.equal(a.status, "approved");
      await assert.rejects(
        save({ ...old, description: "stale" }, false),
        /changed/,
      );
      assert.ok(
        (
          await db.query(
            "select count(*)::int as n from public.audit_log where action='report_edited_by_management' and entity_id=$1",
            [a.id],
          )
        ).rows[0].n > 0,
      );
    },
  );
  async function review(lines) {
    await db.query("select public.review_entry_materials($1,$2,$3::jsonb)", [
      a.id,
      a.revision,
      JSON.stringify(lines),
    ]);
    a = (
      await db.query("select * from public.daily_reports where id=$1", [a.id])
    ).rows[0];
  }
  await t.test(
    "inventory review changes stock only once and applies corrections as differences",
    async () => {
      await review([{ item_id: item, quantity: 10, kind: "warehouse" }]);
      assert.equal(await balance(), 90);
      await review([{ item_id: item, quantity: 10, kind: "warehouse" }]);
      assert.equal(await balance(), 90);
      await review([{ item_id: item, quantity: 4, kind: "warehouse" }]);
      assert.equal(await balance(), 96);
    },
  );
  await t.test(
    "direct purchase does not consume warehouse stock; receipts and returns increase it",
    async () => {
      await review([{ item_id: item, quantity: 20, kind: "direct" }]);
      assert.equal(await balance(), 100);
      await review([
        { item_id: item, quantity: 10, kind: "purchase" },
        { item_id: item, quantity: 3, kind: "return" },
      ]);
      assert.equal(await balance(), 113);
    },
  );
  await t.test(
    "insufficient stock rollback preserves previous reconciliation",
    async () => {
      await assert.rejects(
        review([{ item_id: item, quantity: 500, kind: "warehouse" }]),
        /Insufficient/,
      );
      assert.equal(await balance(), 113);
    },
  );
  await t.test(
    "soft deletion reverses the net movement exactly once",
    async () => {
      await db.query("select public.delete_daily_report($1)", [a.id]);
      assert.equal(await balance(), 100);
      await db.query("select public.delete_daily_report($1)", [a.id]);
      assert.equal(await balance(), 100);
      assert.equal(
        (
          await db.query("select * from public.daily_reports where id=$1", [
            a.id,
          ])
        ).rows.length,
        0,
      );
    },
  );
  await t.test(
    "leave does not inflate worked hours; worker cannot change permission level",
    async () => {
      await as(worker);
      await save(
        entry(4, {
          work_kind: "ferie",
          start_time: "13:00",
          end_time: "17:00",
        }),
      );
      await assert.rejects(
        db.query("select public.set_employment_level($1,$2)", [
          worker,
          "caposquadra",
        ]),
        /Admin/,
      );
      await as(admin);
      await db.query("select public.set_employment_level($1,$2)", [
        worker,
        "caposquadra",
      ]);
      assert.equal(
        (
          await db.query("select role from public.profiles where id=$1", [
            worker,
          ])
        ).rows[0].role,
        "worker",
      );
      assert.equal(
        Number(
          (
            await db.query(
              "select * from public.management_dashboard_metrics()",
            )
          ).rows[0].hours_today,
        ),
        2,
      );
    },
  );
  await t.test(
    "returned older reports can be corrected and resubmitted",
    async () => {
      await as(worker);
      const past = (
        await db.query("select (public.business_today()-1)::text as d")
      ).rows[0].d;
      let old = await save(entry(7, { work_date: past }));
      await as(admin);
      await db.query("select public.reject_daily_report($1,$2)", [
        old.id,
        "Add missing details",
      ]);
      await as(worker);
      old = (
        await db.query("select * from public.daily_reports where id=$1", [
          old.id,
        ])
      ).rows[0];
      old = await save({ ...old, description: "Added missing details" });
      assert.equal(old.status, "submitted");
      assert.equal(old.work_date, past);
    },
  );
  await t.test(
    "photo registration enforces report ownership, state and path",
    async () => {
      await as(worker);
      const draft = await save(
        entry(10, { start_time: "18:00", end_time: "19:00" }),
        false,
      );
      await assert.rejects(
        db.query("select public.register_report_photo($1,$2,$3)", [
          draft.id,
          `${worker}/${id(99)}/after-x.jpg`,
          "after",
        ]),
        /Invalid photo path/,
      );
      await assert.rejects(
        db.query("select public.register_report_photo($1,$2,$3)", [
          draft.id,
          `${worker}/${draft.id}/after-x.jpg`,
          "after",
        ]),
        /Upload the photo/,
      );
      await as(other);
      await assert.rejects(
        db.query("select public.register_report_photo($1,$2,$3)", [
          draft.id,
          `${worker}/${draft.id}/after-x.jpg`,
          "after",
        ]),
        /not editable/,
      );
      await as(worker);
      await assert.rejects(
        db.query("select public.register_report_photo($1,$2,$3)", [
          id(2),
          `${worker}/${id(2)}/after-x.jpg`,
          "after",
        ]),
        /not editable/,
      );
    },
  );
  await t.test(
    "obsolete write RPC and direct table updates cannot bypass checks",
    async () => {
      await as(worker);
      assert.equal(
        (
          await db.query(
            "select has_function_privilege('authenticated','public.create_and_submit_daily_report(uuid,date,time,time,integer,text,text,text,jsonb)','execute') as ok",
          )
        ).rows[0].ok,
        false,
      );
      const res = await db.query(
        "update public.daily_reports set status='approved' where id=$1 returning id",
        [id(4)],
      );
      assert.equal(res.rows.length, 0);
    },
  );
  await t.test(
    "unauthenticated and disabled accounts cannot save",
    async () => {
      await as("");
      await assert.rejects(save(entry(9)), /Session/);
      await db.exec("reset role");
      await db.query("update public.profiles set active=false where id=$1", [
        other,
      ]);
      await as(other);
      await assert.rejects(save(entry(8)), /Session/);
    },
  );
  await db.close();
});
