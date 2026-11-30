const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {PGlite}=require('@electric-sql/pglite');

test('profile editing permits own details and admin edits without exposing or changing roles',async()=>{
 const db=new PGlite();
 try {
  await db.exec(`create publication supabase_realtime;create role authenticated;create role anon;create role service_role;
   create schema auth;create schema storage;
   create table auth.users(id uuid primary key,email text unique,email_change text,raw_user_meta_data jsonb,encrypted_password text,deleted_at timestamptz);
   create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
   create table storage.objects(id uuid primary key,name text,bucket_id text,owner_id text);
   create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;`);
  const dir=path.join(__dirname,'../supabase');
  for(const name of fs.readdirSync(dir).filter(n=>/^\d.*\.sql$/.test(n)&&!n.startsWith('002')).sort())
   await db.exec(fs.readFileSync(path.join(dir,name),'utf8').replace('create extension if not exists pgcrypto;',''));
  for(const name of fs.readdirSync(path.join(dir,'migrations')).filter(n=>n.endsWith('_account_profile_editing.sql')).sort())
   await db.exec(fs.readFileSync(path.join(dir,'migrations',name),'utf8'));
  const ids=['00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000004'];
  const [admin,worker,otherAdmin,archived]=ids;
  for(let i=0;i<ids.length;i++) await db.query("insert into auth.users(id,email,raw_user_meta_data) values($1,$2,'{}')",[ids[i],`user${i}@example.invalid`]);
  await db.exec('update profiles set active=true');
  await db.query("update profiles set role='admin' where id in ($1,$2)",[admin,otherAdmin]);
  async function as(id,role='authenticated') {await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec(`set role ${role}`);}
  await as(worker);
  assert.equal((await db.query('select get_account_details($1) as value',[worker])).rows[0].value.email,'user1@example.invalid');
  await assert.rejects(db.query('select get_account_details($1)',[admin]),/Admin permission/);
  await assert.rejects(db.query('select list_company_accounts()'),/Admin permission/);
  await assert.rejects(db.query('select update_account_details($1,$2,$3)',[otherAdmin,'Hacked admin','']),/Admin permission/);
  await assert.rejects(db.query('select update_account_details($1,$2,$3,$4)',[worker,'Worker','123','caposquadra']),/Admin permission/);
  await db.query('select update_account_details($1,$2,$3)',[worker,'  Worker updated  ','  +39 333 1234567  ']);
  const own=(await db.query('select get_account_details($1) as value',[worker])).rows[0].value;
  assert.equal(own.full_name,'Worker updated');assert.equal(own.phone,'+39 333 1234567');assert.equal(own.role,'worker');assert.equal(own.email,'user1@example.invalid');
  await as(admin);
  const all=(await db.query('select list_company_accounts() as value')).rows[0].value;
  assert.equal(all.length,4);assert.equal(all.filter(a=>a.role==='admin').length,2);
  await db.query('select update_account_details($1,$2,$3)',[admin,'Admin updated','+49 123']);
  await db.query('select update_account_details($1,$2,$3)',[otherAdmin,'Second admin updated','+39 456']);
  await db.query('select update_account_details($1,$2,$3,$4)',[worker,'Worker updated','+39 333 1234567','operaio_3']);
  assert.equal((await db.query('select get_account_details($1) as value',[otherAdmin])).rows[0].value.role,'admin');
  await assert.rejects(db.query('select update_account_details($1,$2,$3)',[worker,'   ','']),/full name/);
  await assert.rejects(db.query('select update_account_details($1,$2,$3)',[worker,'A'.repeat(121),'']),/full name/);
  await assert.rejects(db.query('select update_account_details($1,$2,$3)',[worker,'Name','1'.repeat(41)]),/phone number/);
  await assert.rejects(db.query('select update_account_details($1,$2,$3,$4)',[admin,'Admin','123','operaio_1']),/employment level/);
  await as(admin,'anon');
  await assert.rejects(db.query('select get_account_details($1)',[admin]),/permission denied/);
  await assert.rejects(db.query('select update_account_details($1,$2,$3)',[admin,'Anon edit','']),/permission denied/);
  await db.exec('reset role');
  await db.query('update profiles set account_deletion_requested_at=now(),active=false where id=$1',[archived]);
  await as(admin);
  await assert.rejects(db.query('select update_account_details($1,$2,$3)',[archived,'Archived edit','']),/deletion is pending/);
  assert.equal((await db.query('select list_company_accounts() as value')).rows[0].value.length,3);
  await db.exec('reset role');
  await db.query('update profiles set must_change_password=true where id=$1',[worker]);
  await as(worker);
  await assert.rejects(db.query('select update_account_details($1,$2,$3)',[worker,'Blocked edit','']),/Authentication required/);
  await db.exec('reset role');
  assert.equal((await db.query("select count(*)::int as n from audit_log where action='account_details_updated'")).rows[0].n,4);
  assert.equal((await db.query('select role from profiles where id=$1',[admin])).rows[0].role,'admin');
 } finally {await db.close();}
});
