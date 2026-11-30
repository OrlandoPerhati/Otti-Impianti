const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {OUTPUT,buildExpectedDb,expectedSnapshot,renderCheckSql}=require('../scripts/live-state-check.cjs');

const byArea=rows=>Object.fromEntries(rows.map(row=>[row.area,row]));

test('ops/live-state-check.sql matches the migrations and passes on a correctly built database', async () => {
  const db=await buildExpectedDb();
  try {
    const sql=renderCheckSql(await expectedSnapshot(db));
    assert.equal(fs.readFileSync(OUTPUT,'utf8').replace(/\r\n/g,'\n'),sql,
      'ops/live-state-check.sql is out of date: run node scripts/live-state-check.cjs');
    const rows=(await db.query(sql)).rows;
    assert.equal(rows.length,16);
    assert.deepEqual(rows.filter(row=>!['OK','INFO'].includes(row.status)),[]);
  } finally {await db.close();}
});

test('the live check reports an old function version, policy drift, anonymous access and demo data', async () => {
  const db=await buildExpectedDb();
  try {
    const sql=fs.readFileSync(OUTPUT,'utf8');
    // An older, weaker definition, as if an old SQL file had been re-run.
    await db.exec(`create or replace function public.complete_password_change() returns void
      language plpgsql security definer set search_path = public as $$
      begin update public.profiles set must_change_password = false where id = auth.uid(); end $$;`);
    const policy=(await db.query("select tablename, policyname from pg_policies where schemaname='public' order by 1,2 limit 1")).rows[0];
    await db.exec(`drop policy "${policy.policyname}" on public.${policy.tablename}`);
    await db.exec('create policy anyone_reads_sites on public.job_sites for select using (true)');
    await db.exec('grant execute on function public.is_management() to anon');
    // The demo seed, run by an admin.
    const admin='00000000-0000-4000-8000-000000000001';
    await db.query("insert into auth.users(id,email,raw_user_meta_data) values($1,'owner@example.invalid','{}')",[admin]);
    await db.query("update public.profiles set role='admin', active=true where id=$1",[admin]);
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",[admin]);
    await db.exec(fs.readFileSync(path.join(__dirname,'../supabase/002_demo_business_data.sql'),'utf8'));

    const rows=byArea((await db.query(sql)).rows);
    assert.equal(rows['Database functions match the repo'].status,'PROBLEM');
    assert.match(rows['Database functions match the repo'].details,/changed \(1\): complete_password_change\(\)/);
    assert.equal(rows['Access policies'].status,'PROBLEM');
    assert.match(rows['Access policies'].details,new RegExp(`missing \\(1\\): public\\.${policy.tablename} / ${policy.policyname}`));
    assert.match(rows['Access policies'].details,/unexpected \(1\): public\.job_sites \/ anyone_reads_sites/);
    assert.equal(rows['Protected functions open to anonymous users'].status,'PROBLEM');
    assert.equal(rows['Protected functions open to anonymous users'].details,'is_management');
    assert.equal(rows['Demo data (002_demo_business_data.sql)'].status,'PROBLEM');
    assert.equal(rows['Demo data (002_demo_business_data.sql)'].details,'3 demo job sites, 4 demo materials, 4 demo stock movements');
    assert.equal(rows['Table columns'].status,'OK');
    assert.equal(rows['Active accounts in a broken state'].status,'OK');
  } finally {await db.close();}
});
