const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const transpile=file=>ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
const functionSource=transpile('supabase/functions/reset-worker-password/index.ts');
const adminId='a0000000-0000-4000-8000-000000000001',workerId='b0000000-0000-4000-8000-000000000002';
const password='Cantiere-2026';
// Objects made inside the sandbox have their own prototypes: compare their contents.
const plain=value=>JSON.parse(JSON.stringify(value));

// The reset-worker-password function against a fake Supabase that records every step it takes.
function endpoint(options={}) {
  const steps=[];let handler;
  const actor={role:options.callerRole||'admin',active:!options.callerInactive,must_change_password:!!options.callerFirstLogin,
    account_deletion_requested_at:null,account_deleted_at:null};
  const target=options.noTarget?null:{full_name:'Luca Bianchi',role:options.targetRole||'worker',active:!options.targetInactive,
    account_deletion_requested_at:options.targetDeleting?'2026-12-01T10:00:00Z':null,account_deleted_at:null};
  const client={
    auth:{
      getUser:async()=>options.unauthenticated?{data:{user:null},error:{message:'Invalid JWT'}}:{data:{user:{id:adminId}},error:null},
      admin:{updateUserById:async(id,body)=>{
        steps.push({step:'password',id,body});
        return options.weak?{data:{user:null},error:{message:'Password is known to be weak and easy to guess',code:'weak_password'}}
          :{data:{user:{id}},error:null};
      }},
    },
    from(table){
      const query={filters:{}};
      query.select=()=>query;
      query.eq=(column,value)=>{query.filters[column]=value;return query;};
      query.update=values=>{query.values=values;return query;};
      query.single=async()=>{
        if(query.values){
          steps.push({step:'flag',table,id:query.filters.id,values:query.values});
          return options.flagFails?{data:null,error:{message:'denied'}}:{data:{must_change_password:query.values.must_change_password},error:null};
        }
        if(query.filters.id===adminId)return {data:actor,error:null};
        return target?{data:target,error:null}:{data:null,error:{message:'No rows'}};
      };
      query.insert=async row=>{steps.push({step:'audit',table,row});return {error:null};};
      return query;
    },
  };
  vm.runInNewContext(functionSource,{exports:{},require:()=>({createClient:()=>client}),Response,TextEncoder,console,
    Deno:{env:{get:()=>'configured'},serve:fn=>{handler=fn;}}});
  const run=async body=>{
    const response=await handler(new Request('https://example.invalid',{method:'POST',
      headers:{Authorization:'Bearer test','Content-Type':'application/json'},
      body:JSON.stringify(body===undefined?{workerId,temporaryPassword:password}:body)}));
    return {status:response.status,body:await response.json()};
  };
  return {steps,run};
}

test('only a fully active owner can set a temporary password',async()=>{
  for(const options of [{unauthenticated:true},{callerRole:'worker'},{callerRole:'supervisor'},{callerInactive:true},{callerFirstLogin:true}]){
    const e=endpoint(options);const result=await e.run();
    assert.ok([401,403].includes(result.status),`${JSON.stringify(options)} got ${result.status}`);
    assert.deepEqual(e.steps,[]);
  }
});

test('the password is set first, then the worker must replace it, and the log never sees it',async()=>{
  const e=endpoint();const result=await e.run();
  assert.equal(result.status,200);assert.deepEqual(result.body,{updated:true});
  assert.deepEqual(e.steps.map(s=>s.step),['password','flag','audit'],'a trigger clears the flag on every password change, so the flag must come second');
  assert.equal(e.steps[0].id,workerId);assert.deepEqual(plain(e.steps[0].body),{password});
  assert.equal(e.steps[1].table,'profiles');assert.equal(e.steps[1].id,workerId);assert.deepEqual(plain(e.steps[1].values),{must_change_password:true});
  const audit=e.steps[2].row;
  assert.equal(e.steps[2].table,'audit_log');assert.equal(audit.actor_id,adminId);assert.equal(audit.entity_id,workerId);
  assert.equal(audit.action,'worker_password_reset');assert.equal(audit.entity_type,'profile');
  assert.deepEqual(plain(audit.metadata),{full_name:'Luca Bianchi'});
  assert.ok(!JSON.stringify(e.steps[2]).includes(password),'the activity log must not contain the password');
});

test('supervisors can get a temporary password too',async()=>{
  assert.equal((await endpoint({targetRole:'supervisor'}).run()).status,200);
});

test('own account, malformed IDs, bad lengths and extra fields are refused before anything changes',async()=>{
  const bodies=[
    {workerId:adminId,temporaryPassword:password},
    {workerId:adminId.toUpperCase(),temporaryPassword:password},
    {workerId:'not-a-uuid',temporaryPassword:password},
    {workerId,temporaryPassword:'short12'},
    {workerId,temporaryPassword:'x'.repeat(73)},
    {workerId,temporaryPassword:'è'.repeat(40)}, // 40 characters but 80 bytes: bcrypt would cut it
    {workerId,temporaryPassword:12345678},
    {workerId,temporaryPassword:password,role:'admin'},
    {workerId},
    [],
    'text',
  ];
  for(const body of bodies){
    const e=endpoint();const result=await e.run(body);
    assert.equal(result.status,400,`${JSON.stringify(body)} got ${result.status}`);
    assert.deepEqual(e.steps,[]);
  }
  assert.equal((await endpoint().run({workerId:adminId,temporaryPassword:password})).body.code,'own_account');
});

test('owners, inactive accounts and accounts being deleted cannot get a temporary password',async()=>{
  for(const options of [{targetRole:'admin'},{targetInactive:true},{targetDeleting:true},{noTarget:true}]){
    const e=endpoint(options);const result=await e.run();
    assert.equal(result.status,409,`${JSON.stringify(options)} got ${result.status}`);
    assert.equal(result.body.code,'account_unavailable');assert.deepEqual(e.steps,[]);
  }
});

test('a refused or unconfirmed change is never reported as done',async()=>{
  const weak=endpoint({weak:true});const refused=await weak.run();
  assert.equal(refused.status,400);assert.equal(refused.body.code,'weak_password');
  assert.deepEqual(weak.steps.map(s=>s.step),['password']);
  const flag=endpoint({flagFails:true});const unconfirmed=await flag.run();
  assert.equal(unconfirmed.status,500);assert.notEqual(unconfirmed.body.updated,true);
  assert.deepEqual(flag.steps.map(s=>s.step),['password','flag'],'no activity entry for a change that did not finish');
});

// The app side: src/lib/adminWorkers.ts with a fake supabase.functions.invoke.
function appSide(result){
  const api={},invoked=[];
  const supabase={functions:{invoke:async(name,options)=>{invoked.push({name,options});return result;}}};
  vm.runInNewContext(transpile('src/lib/adminWorkers.ts'),{exports:api,require:name=>name==='@/lib/supabase'?{supabase}:{},Error,Promise,console});
  return {setTemporaryPassword:api.setTemporaryPassword,invoked};
}
const refusal=(status,body)=>({data:null,error:{message:'Edge Function returned a non-2xx status code',context:new Response(JSON.stringify(body),{status})}});

test('the app calls the function once and learns why a password was refused',async()=>{
  const ok=appSide({data:{updated:true},error:null});
  await ok.setTemporaryPassword(workerId,password);
  assert.deepEqual(plain(ok.invoked),[{name:'reset-worker-password',options:{body:{workerId,temporaryPassword:password}}}]);
  const cases=[
    [refusal(404,{code:'NOT_FOUND',message:'Requested function was not found'}),'not_deployed'],
    [refusal(400,{error:'Password is known to be weak',code:'weak_password'}),'weak_password'],
    [refusal(400,{error:'The temporary password needs 8 to 72 characters',code:'invalid_password'}),'invalid_password'],
    [refusal(409,{error:'Only active worker accounts can get a temporary password',code:'account_unavailable'}),'account_unavailable'],
    [refusal(500,{error:'The worker would not be asked to replace the password. Try again.',code:'update_failed'}),'failed'],
    [refusal(403,{error:'Admin permission required',code:'forbidden'}),'failed'],
    [{data:null,error:{message:'Failed to send a request to the Edge Function',context:new TypeError('Failed to fetch')}},'failed'],
    [{data:{},error:null},'failed'],
  ];
  for(const [result,problem] of cases){
    await assert.rejects(appSide(result).setTemporaryPassword(workerId,password),error=>error.problem===problem,`expected ${problem}`);
  }
});

test('every refusal the app can show has an English and an Italian message',()=>{
  const api={};
  vm.runInNewContext(transpile('src/i18n.ts'),{exports:api});
  const union=/export type TemporaryPasswordProblem\s*=([^;]+);/.exec(fs.readFileSync('src/lib/adminWorkers.ts','utf8'));
  const problems=[...union[1].matchAll(/"([a-z_]+)"/g)].map(match=>match[1]);
  assert.ok(problems.length>=5);
  for(const language of ['en','it'])for(const problem of problems)
    assert.equal(typeof api.translations[language].temporaryPassword.errors[problem],'string',`${language}: no message for ${problem}`);
  assert.notEqual(api.translations.it.temporaryPassword.button,api.translations.en.temporaryPassword.button);
});
