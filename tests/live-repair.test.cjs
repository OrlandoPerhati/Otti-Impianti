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
const one=async (db,sql,params=[])=>(await db.query(sql,params)).rows[0];

const admin='00000000-0000-4000-8000-000000000001', worker='00000000-0000-4000-8000-000000000002';
// An active admin (the one running the SQL, as in the demo seed) and an active worker.
async function seedAccounts(db) {
  await db.query(`insert into auth.users(id,email,raw_user_meta_data) values
    ($1,'a@example.invalid','{"full_name":"Test Admin"}'),($2,'w@example.invalid','{"full_name":"Test Worker"}')`,[admin,worker]);
  await db.query("update public.profiles set role='admin', active=true where id=$1",[admin]);
  await db.query("update public.profiles set active=true where id=$1",[worker]);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[admin]);
}
const itemId=async (db,sku)=>(await one(db,'select id from public.inventory_items where sku=$1',[sku])).id;
async function addEntry(db,{date,site=null,kind='cantiere',title='',deleted=false}) {
  return (await one(db,`insert into public.daily_reports(worker_id, job_site_id, work_kind, intervention_title, work_date,
      start_time, end_time, description, status, deleted_at)
    values ($1,$2,$3,$4,$5,'08:00','16:00','Lavoro di prova','approved',$6) returning id`,
    [worker,site,kind,title,date,deleted?'2026-11-25 10:00+00':null])).id;
}
async function useMaterial(db,entry,item,quantity) {
  await db.query('insert into public.report_materials(report_id, item_id, quantity) values ($1,$2,$3)',[entry,item,quantity]);
  await addMovement(db,{item,type:'job_use',delta:-quantity,entry,notes:'Generated from approved daily report'});
}
async function addMovement(db,{item,type,delta,entry=null,notes}) {
  await db.query(`insert into public.stock_movements(item_id, movement_type, quantity_delta, worker_id, report_id, notes, created_by)
    values ($1,$2,$3,$4,$5,$6,$7)`,[item,type,delta,entry?worker:null,entry,notes,admin]);
}
const stockOf=async (db,item)=>Number((await one(db,'select coalesce(sum(quantity_delta),0) as n from public.stock_movements where item_id=$1',[item])).n);
const counts=async db=>(await one(db,`select (select count(*) from public.daily_reports)::int as entries,
  (select count(*) from public.report_materials)::int as materials, (select count(*) from public.stock_movements)::int as movements,
  (select count(*) from public.inventory_items)::int as items, (select count(*) from public.report_photos)::int as photos,
  (select count(*) from storage.objects)::int as files`));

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
    await seedAccounts(db);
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

test('removing the test entries deletes them with the demo materials and gives other materials their stock back', async () => {
  const db=await buildExpectedDb();
  try {
    await seedAccounts(db);
    await db.exec(read('supabase/002_demo_business_data.sql'));
    const site=(await one(db,"insert into public.job_sites(name, client_name, address, city, status) values ('Cantiere Via Verdi', 'Bianchi', 'Via Verdi 3', 'Lecco', 'active') returning id")).id;
    await db.exec("insert into public.job_sites(name, client_name, address, city, status) values ('Villa Rossi', 'Mario Bianchi', 'Via Roma 1', 'Lecco', 'active')");
    const real=(await one(db,"insert into public.inventory_items(sku, name, category, unit) values ('FG16-325', 'Cavo FG16 3G2,5', 'Cavi', 'm') returning id")).id;
    await addMovement(db,{item:real,type:'delivery',delta:100,notes:'Real delivery'});
    const cable=await itemId(db,'CAV-NYM-325'), panel=await itemId(db,'QDR-12'), box=await itemId(db,'BOX-503'), tube=await itemId(db,'TUB-020');

    // Test entry with demo and real materials and two photo files (one never registered).
    const first=await addEntry(db,{date:'2026-11-20',site});
    await useMaterial(db,first,panel,2); await useMaterial(db,first,cable,15); await useMaterial(db,first,real,10);
    await db.query("insert into public.report_photos(report_id, storage_path, phase) values ($1,$2,'after')",[first,`${worker}/${first}/after-1.jpg`]);
    for (const file of ['after-1.jpg','after-2.jpg'])
      await db.query("insert into storage.objects(id, name, bucket_id) values (gen_random_uuid(),$1,'report-photos')",[`${worker}/${first}/${file}`]);
    // Test intervention already deleted in the app, which put its stock back.
    const second=await addEntry(db,{date:'2026-11-21',kind:'intervento',title:'Prova',deleted:true});
    await useMaterial(db,second,box,5);
    await addMovement(db,{item:box,type:'adjustment',delta:5,entry:second,notes:'Deleted report reversal'});
    // Test delivery of a demo material, not linked to any entry.
    await addMovement(db,{item:tube,type:'delivery',delta:10,notes:'Test delivery'});
    // Real work with the real material only: must stay exactly as it is.
    const kept=await addEntry(db,{date:'2026-11-22',site});
    await useMaterial(db,kept,real,3);
    await db.query("insert into public.report_photos(report_id, storage_path, phase) values ($1,$2,'after')",[kept,`${worker}/${kept}/after-1.jpg`]);
    await db.query("insert into storage.objects(id, name, bucket_id) values (gen_random_uuid(),$1,'report-photos')",[`${worker}/${kept}/after-1.jpg`]);

    // As on the live project: the demo cleanup ran first and kept all four demo materials.
    const demoCleanup=lastRows(await db.exec(read('ops/remove-demo-data.sql')));
    assert.equal(demoCleanup.filter(row=>row.kind==='material'&&row.outcome.startsWith('kept')).length,4);

    const removal=read('ops/remove-test-entries.sql');
    assert.deepEqual(lastRows(await db.exec(removal)).map(row=>[row.what,row.details]),[
      ['Work entry deleted','2026-11-20 · Test Worker · Cantiere Via Verdi · approved'],
      ['Work entry deleted','2026-11-21 · Test Worker · Prova · approved · deleted earlier'],
      ['Stock movements deleted','6 (1 of them for other materials, whose stock no longer counts the test entries)'],
      ['Material deleted','Cavo NYM 3x2,5'],
      ['Material deleted','Quadro 12 moduli'],
      ['Material deleted','Scatola 503'],
      ['Material deleted','Tubo corrugato Ø20'],
      ['Photo folder to delete in Storage',`report-photos/${worker}/${first} (2 files)`],
      ['Work entries left','Test Admin: 0'],
      ['Work entries left','Test Worker: 1 (2026-11-22)'],
      ['Job site with a demo name (not touched)','Villa Rossi · client Mario Bianchi, Lecco · active'],
    ]);
    assert.equal(await stockOf(db,real),97);
    assert.deepEqual((await db.query('select id from public.daily_reports')).rows,[{id:kept}]);
    assert.deepEqual(await counts(db),{entries:1,materials:1,movements:2,items:1,photos:1,files:3});
    const audit=(await db.query("select metadata from public.audit_log where action='test_entries_removed'")).rows;
    assert.equal(audit.length,1);
    const {entry_ids,...removed}=audit[0].metadata;
    assert.deepEqual(removed,{work_entries:2,stock_movements:6,materials:4});
    assert.deepEqual([...entry_ids].sort(),[first,second].sort());
    const check=byArea((await db.query(read('ops/live-state-check.sql'))).rows);
    assert.equal(check['Demo data (002_demo_business_data.sql)'].status,'OK');

    // Running it again deletes nothing and only reports what is left.
    assert.deepEqual(lastRows(await db.exec(removal)).map(row=>row.what),
      ['Nothing to delete','Work entries left','Work entries left','Job site with a demo name (not touched)']);
    assert.equal((await one(db,"select count(*)::int as n from public.audit_log where action='test_entries_removed'")).n,1);
  } finally {await db.close();}
});

test('removing the test entries deletes nothing if another material would be left with negative stock', async () => {
  const db=await buildExpectedDb();
  try {
    await seedAccounts(db);
    await db.exec(read('supabase/002_demo_business_data.sql'));
    const breaker=(await one(db,"insert into public.inventory_items(sku, name, category, unit) values ('MT-16', 'Magnetotermico 16A', 'Protezioni', 'pz') returning id")).id;
    // The test entry booked 20 breakers as bought for the job; real work then used 15 of them.
    const trial=await addEntry(db,{date:'2026-11-20',kind:'intervento',title:'Prova'});
    await useMaterial(db,trial,await itemId(db,'QDR-12'),1);
    await addMovement(db,{item:breaker,type:'adjustment',delta:20,entry:trial,notes:'Report material reconciliation'});
    const work=await addEntry(db,{date:'2026-11-21',kind:'intervento',title:'Quadro cliente'});
    await useMaterial(db,work,breaker,15);

    const before=await counts(db);
    await assert.rejects(db.exec(read('ops/remove-test-entries.sql')),
      /Nothing was deleted: without the test entries, Magnetotermico 16A would have negative stock\./);
    assert.deepEqual(await counts(db),before);
    assert.equal(await stockOf(db,breaker),5);
  } finally {await db.close();}
});

test('clearing all work data lists everything first, then deletes it all and keeps the accounts', async () => {
  const db=await buildExpectedDb();
  try {
    await seedAccounts(db);
    await db.exec(read('supabase/002_demo_business_data.sql'));
    const site=(await one(db,"select id from public.job_sites where name='Residenza Aurora'")).id;
    await db.query('insert into public.job_assignments(job_site_id, worker_id) values ($1,$2)',[site,worker]);
    const entry=await addEntry(db,{date:'2026-09-23',site});
    await useMaterial(db,entry,await itemId(db,'QDR-12'),1);
    await db.query("insert into public.report_photos(report_id, storage_path, phase) values ($1,$2,'after')",[entry,`${worker}/${entry}/after-1.jpg`]);
    await db.query("insert into storage.objects(id, name, bucket_id) values (gen_random_uuid(),$1,'report-photos')",[`${worker}/${entry}/after-1.jpg`]);
    await addEntry(db,{date:'2026-09-22',kind:'intervento',title:'photo test',deleted:true});

    // Run as it is: a preview that deletes nothing.
    const preview=read('ops/clear-all-work-data.sql');
    const before=await counts(db);
    const listed=lastRows(await db.exec(preview)).map(row=>[row.what,row.details]);
    assert.deepEqual(listed,[
      ['PREVIEW: nothing deleted','Everything listed below would be deleted. To do it, change false to true on the DELETE SWITCH line and run again.'],
      ['Job site','Galleria Nord · client Retail Group, Bergamo · planned'],
      ['Job site','Residenza Aurora · client Immobiliare Nord, Milano · active'],
      ['Job site','Villa Rossi · client Famiglia Rossi, Como · completed'],
      ['Worker assignments to job sites','1'],
      ['Material','Cavo NYM 3x2,5 (CAV-NYM-325) · stock 40 m'],
      ['Material','Quadro 12 moduli (QDR-12) · stock 5 pz'],
      ['Material','Scatola 503 (BOX-503) · stock 320 pz'],
      ['Material','Tubo corrugato Ø20 (TUB-020) · stock 120 m'],
      ['Work entries','Test Worker: 2 (2026-09-22 to 2026-09-23), 1 of them deleted earlier'],
      ['Stock movements','5'],
      ['Photo files in Storage','1 file(s) in 1 folder(s) in report-photos: delete these folders in Storage once the rest is cleared'],
      ['Accounts (kept)','Test Admin (admin), Test Worker'],
    ]);
    assert.deepEqual(await counts(db),before);

    // Flip the switch: the same list, now deleted.
    const switchLine='delete_now constant boolean := false;';
    assert.equal(preview.split(switchLine).length,2);
    const clear=preview.replace(switchLine,'delete_now constant boolean := true;');
    assert.deepEqual(lastRows(await db.exec(clear)).map(row=>[row.what,row.details]),
      [['DELETED','Everything listed below was deleted.'],...listed.slice(1)]);
    const tables=(await db.query("select tablename from pg_tables where schemaname='public' and tablename not in ('profiles','audit_log') order by 1")).rows;
    for (const {tablename} of tables) assert.equal((await one(db,`select count(*)::int as n from public.${tablename}`)).n,0,tablename);
    assert.equal((await one(db,'select count(*)::int as n from public.profiles')).n,2);
    assert.equal((await one(db,'select count(*)::int as n from storage.objects')).n,1);
    assert.deepEqual((await db.query("select metadata from public.audit_log where action='work_data_cleared'")).rows.map(row=>row.metadata),
      [{job_sites:3,assignments:1,materials:4,work_entries:2,stock_movements:5}]);
    assert.deepEqual(notOk((await db.query(read('ops/live-state-check.sql'))).rows),[]);

    // Running it again finds nothing more; only the photo file waits to be deleted in Storage.
    assert.deepEqual(lastRows(await db.exec(clear)).map(row=>row.what),['Nothing to delete','Photo files in Storage','Accounts (kept)']);
    assert.equal((await one(db,"select count(*)::int as n from public.audit_log where action='work_data_cleared'")).n,1);
  } finally {await db.close();}
});
