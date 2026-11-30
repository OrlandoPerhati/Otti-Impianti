const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const source=ts.transpileModule(fs.readFileSync('supabase/functions/update-account-email/index.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
const adminId='a0000000-0000-4000-8000-000000000001',targetId='b0000000-0000-4000-8000-000000000002';
function endpoint(options={}) {
 const updates=[],audits=[];let handler;
 const client={auth:{getUser:async()=>({data:{user:options.unauthenticated?null:{id:adminId}},error:null}),admin:{
  getUserById:async()=>({data:{user:{id:targetId,email:'old@example.invalid'}},error:null}),
  updateUserById:async(id,body)=>{updates.push({id,body});return options.duplicate?{data:{},error:{message:'Email already registered'}}:{data:{user:{id,email:body.email}},error:null};}
 }},from(table) {
  const query={select(fields){query.fields=fields;return query;},eq(){return query;},async single(){
   return {error:null,data:query.fields.includes('must_change_password')?{role:options.worker?'worker':'admin',active:!options.inactive,must_change_password:!!options.firstLogin,account_deleted_at:null,account_deletion_requested_at:null}
    :{full_name:'Target',account_deletion_requested_at:options.deleted?'2026-11-17':null,account_deleted_at:null}};
  },async insert(row){audits.push(row);return {error:null};}};return query;
 }};
 vm.runInNewContext(source,{exports:{},require:()=>({createClient:()=>client}),Response,console,Deno:{env:{get:()=> 'configured'},serve:fn=>{handler=fn;}}});
 return {updates,audits,run:body=>handler(new Request('https://example.invalid',{method:'POST',headers:{Authorization:'Bearer test','Content-Type':'application/json'},body:JSON.stringify(body||{userId:targetId,email:' NEW@example.invalid '})}))};
}
test('account email changes require a fully active administrator',async()=>{
 for(const options of [{unauthenticated:true},{worker:true},{inactive:true},{firstLogin:true}]) {
  const e=endpoint(options);assert.ok([401,403].includes((await e.run()).status));assert.equal(e.updates.length,0);
 }
});
test('admin email changes preserve the identity and write an audit entry',async()=>{
 const e=endpoint();assert.equal((await e.run()).status,200);
 assert.equal(e.updates.length,1);assert.equal(e.updates[0].id,targetId);assert.equal(e.updates[0].body.email,'new@example.invalid');
 assert.deepEqual(Object.keys(e.updates[0].body),['email']);assert.equal(e.audits[0].entity_id,targetId);assert.equal(e.audits[0].actor_id,adminId);
});
test('email endpoint does not bypass own-email verification or allow arbitrary fields',async()=>{
 for(const body of [{userId:adminId,email:'new@example.invalid'},{userId:adminId.toUpperCase(),email:'new@example.invalid'},{userId:targetId,email:'invalid'},{userId:targetId,email:'new@example.invalid',role:'admin'}]) {
  const e=endpoint();assert.equal((await e.run(body)).status,400);assert.equal(e.updates.length,0);
 }
});
test('archived users and duplicate addresses cannot be reported as successful changes',async()=>{
 for(const options of [{deleted:true},{duplicate:true}]) {const e=endpoint(options);assert.ok((await e.run()).status>=400);assert.equal(e.audits.length,0);}
});
