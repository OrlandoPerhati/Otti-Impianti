const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {OUTPUT,buildExpectedDb}=require('../scripts/live-state-check.cjs');

const root=path.join(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const migration=prefix=>read(path.join('supabase',fs.readdirSync(path.join(root,'supabase')).find(n=>n.startsWith(prefix+'_'))))
  .replace('create extension if not exists pgcrypto;','');
const notOk=rows=>rows.filter(row=>!['OK','INFO'].includes(row.status));
const byArea=rows=>Object.fromEntries(rows.map(row=>[row.area,row]));
const lastRows=results=>results.at(-1).rows;

test('re-running old migrations is detected and the repair script restores the 017 state', async () => {
  const db=await buildExpectedDb();
  try {
    // What happened on the live project: older files run again after 017/018, then 019.
    for (const prefix of ['005','006','007','008','009','010','014','016','019']) await db.exec(migration(prefix));
    const check=read('ops/live-state-check.sql');
    const before=byArea((await db.query(check)).rows);
    assert.equal(before['Database functions match the repo'].details,
      'changed (3): approve_daily_report(uuid), management_dashboard_metrics(), register_report_photo(uuid, text, text)');
    assert.equal(before['Protected functions logged-in users can call'].status,'PROBLEM');
    assert.match(before['Protected functions logged-in users can call'].details,
      /^callable but should not be \(1\): create_and_submit_daily_report\(/);

    const repair=read('ops/repair-2026-11-30-function-versions.sql');
    assert.equal(lastRows(await db.exec(repair))[0].result,'Repair applied. Now run ops/live-state-check.sql again.');
    assert.deepEqual(notOk((await db.query(check)).rows),[]);
    await db.exec(repair); // running it twice is harmless
    assert.deepEqual(notOk((await db.query(check)).rows),[]);
  } finally {await db.close();}
});

test('demo cleanup deletes unused demo rows, keeps real or still-used ones, and lists what uses them', async () => {
  const db=await buildExpectedDb();
  try {
    const admin='00000000-0000-4000-8000-000000000001', worker='00000000-0000-4000-8000-000000000002';
    await db.query(`insert into auth.users(id,email,raw_user_meta_data) values
      ($1,'a@example.invalid','{"full_name":"Test Admin"}'),($2,'w@example.invalid','{"full_name":"Test Worker"}')`,[admin,worker]);
    await db.query("update public.profiles set role='admin', active=true where id=$1",[admin]);
    await db.query("update public.profiles set active=true where id=$1",[worker]);
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",[admin]);
    const demoSeed=read('supabase/002_demo_business_data.sql');
    await db.exec(demoSeed); await db.exec(demoSeed); // run twice: job sites get duplicated
    // A real job site that shares a demo name, a worker assigned to one demo
    // site, a real delivery of one demo material and an approved work entry
    // that used it: all must survive.
    const villa=(await db.query("insert into public.job_sites(name, client_name, address, city, status) values ('Villa Rossi', 'Mario Bianchi', 'Via Roma 1', 'Lecco', 'active') returning id")).rows[0].id;
    const site=(await db.query("select id from public.job_sites where name='Galleria Nord' order by id limit 1")).rows[0].id;
    await db.query('insert into public.job_assignments(job_site_id, worker_id) values ($1,$2)',[site,worker]);
    const item=(await db.query("select id from public.inventory_items where sku='QDR-12'")).rows[0].id;
    await db.query("insert into public.stock_movements(item_id, movement_type, quantity_delta, notes, created_by, created_at) values ($1,'delivery',5,'Real delivery',$2,'2026-11-18 09:00+00')",[item,admin]);
    const entry=(await db.query(`insert into public.daily_reports(worker_id, job_site_id, work_date, start_time, end_time, description, status)
      values ($1,$2,'2026-11-20','08:00','16:00','Montaggio quadro elettrico','approved') returning id`,[worker,villa])).rows[0].id;
    await db.query('insert into public.report_materials(report_id, item_id, quantity) values ($1,$2,2)',[entry,item]);
    await db.query(`insert into public.stock_movements(item_id, movement_type, quantity_delta, job_site_id, worker_id, report_id, notes, created_by, created_at)
      values ($1,'job_use',-2,$2,$3,$4,'Generated from approved daily report',$5,'2026-11-20 17:00+00')`,[item,villa,worker,entry,admin]);

    const outcome=lastRows(await db.exec(read('ops/remove-demo-data.sql')));
    const summary=outcome.map(row=>`${row.kind}: ${row.name}: ${row.outcome.startsWith('kept') ? 'kept' : row.outcome}`);
    assert.deepEqual(summary,[
      'job site: Galleria Nord: deleted',
      'job site: Galleria Nord: kept',
      'job site: Residenza Aurora: deleted',
      'job site: Residenza Aurora: deleted',
      'job site: Villa Rossi: deleted',
      'job site: Villa Rossi: deleted',
      'material: Cavo NYM 3x2,5: deleted',
      'material: Quadro 12 moduli: kept',
      'material: Scatola 503: deleted',
      'material: Tubo corrugato Ø20: deleted',
      'stock movement: Initial demo stock: 4 deleted',
    ]);
    const left=(await db.query('select name, client_name from public.job_sites order by name')).rows;
    assert.deepEqual(left,[{name:'Galleria Nord',client_name:'Retail Group'},{name:'Villa Rossi',client_name:'Mario Bianchi'}]);
    assert.equal((await db.query('select count(*)::int as n from public.job_assignments')).rows[0].n,1);
    assert.equal((await db.query("select count(*)::int as n from public.stock_movements where notes='Real delivery'")).rows[0].n,1);
    const demoRow=byArea((await db.query(fs.readFileSync(OUTPUT,'utf8'))).rows)['Demo data (002_demo_business_data.sql)'];
    assert.equal(demoRow.details,'1 demo job sites, 1 demo materials, 0 demo stock movements');

    // What keeps the remaining demo rows in use, and how much work each account entered.
    const today=(await db.query('select current_date::text as d')).rows[0].d;
    const usage=lastRows(await db.exec(read('ops/demo-data-usage.sql'))).map(row=>[row.what,row.name,row.date,row.by,row.details]);
    assert.deepEqual(usage,[
      ['Demo material in a work entry','Quadro 12 moduli','2026-11-20','Test Worker','2 pz · Villa Rossi · approved'],
      ['Demo material stock movement','Quadro 12 moduli','2026-11-18','Test Admin','delivery 5 pz · Real delivery'],
      ['Demo material stock movement','Quadro 12 moduli','2026-11-20','Test Admin',
        'job_use -2 pz · Generated from approved daily report · entry by Test Worker on 2026-11-20'],
      ['Job site with a demo name','Galleria Nord',today,'',
        'demo row still in use · client Retail Group, Bergamo · planned · assignments: 1, work entries: 0, stock movements: 0'],
      ['Job site with a demo name','Villa Rossi',today,'',
        'not the demo row (different client or city) · client Mario Bianchi, Lecco · active · assignments: 0, work entries: 1, stock movements: 1'],
      ['Work entries per account','Test Admin','','','admin · work entries: 0'],
      ['Work entries per account','Test Worker','2026-11-20','','worker · work entries: 1'],
    ]);
  } finally {await db.close();}
});
