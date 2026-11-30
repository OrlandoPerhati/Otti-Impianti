const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const source=ts.transpileModule(fs.readFileSync('src/lib/accountEmail.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
function setup() {
 const store=new Map(),calls=[];let identity={id:'worker',email:'old@example.invalid'};
 const auth={getUser:async()=>({data:{user:identity},error:null}),updateUser:async(body,options)=>{calls.push({type:'request',body,options});return {error:null};},
  exchangeCodeForSession:async code=>{calls.push({type:'exchange',code});return {error:null};},signOut:async()=>{calls.push({type:'signout'});return {error:null};}};
 const exports={};vm.runInNewContext(source,{exports,URL,Date,JSON,Number,
  window:{location:{origin:'https://app.example.invalid'},sessionStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}},
  require:name=>name==='react-native'?{Platform:{OS:'web'}}:name==='expo-linking'?{}:name==='expo-secure-store'?{}:name==='./supabase'?{demoMode:false,supabase:{auth}}:{changeOtherAccountEmail:()=>{throw new Error('Own email must not use admin API');}},
 });
 return {api:exports,calls,store,setIdentity:value=>{identity=value;}};
}
test('own email updates request verification and keep the account identity',async()=>{
 const e=setup();await e.api.requestOwnEmailChange('worker','new@example.invalid');
 assert.equal(e.calls[0].body.email,'new@example.invalid');assert.equal(e.calls[0].options.emailRedirectTo,'https://app.example.invalid/account-email-callback');
 assert.equal(JSON.parse([...e.store.values()][0]).userId,'worker');
});
test('a changed session cannot request an email update for the previous user',async()=>{
 const e=setup();e.setIdentity({id:'other',email:'other@example.invalid'});
 await assert.rejects(e.api.requestOwnEmailChange('worker','new@example.invalid'),/sign in again/);assert.equal(e.calls.length,0);
});
test('email confirmation rejects another site before exchanging its code',async()=>{
 const e=setup();await e.api.requestOwnEmailChange('worker','new@example.invalid');
 await assert.rejects(e.api.finishAccountEmailChange('https://other.example.invalid/account-email-callback?code=bad'),/Invalid email confirmation address/);
 assert.equal(e.calls.some(c=>c.type==='exchange'),false);
});
test('email confirmation rejects stale or missing device intent',async()=>{
 const e=setup();await assert.rejects(e.api.finishAccountEmailChange('https://app.example.invalid/account-email-callback?code=bad'),/device/);
 await e.api.requestOwnEmailChange('worker','new@example.invalid');
 const key=[...e.store.keys()][0],intent=JSON.parse(e.store.get(key));intent.startedAt=Date.now()-3600001;e.store.set(key,JSON.stringify(intent));
 await assert.rejects(e.api.finishAccountEmailChange('https://app.example.invalid/account-email-callback?code=bad'),/device/);
 assert.equal(e.calls.some(c=>c.type==='exchange'),false);
});
test('email confirmation signs out a mismatched identity and clears completed intent for the correct identity',async()=>{
 const bad=setup();await bad.api.requestOwnEmailChange('worker','new@example.invalid');bad.setIdentity({id:'other',email:'other@example.invalid'});
 await assert.rejects(bad.api.finishAccountEmailChange('https://app.example.invalid/account-email-callback?code=ok'),/sign in again/);
 assert.equal(bad.calls.at(-1).type,'signout');
 const good=setup();await good.api.requestOwnEmailChange('worker','new@example.invalid');good.setIdentity({id:'worker',email:'new@example.invalid'});
 await good.api.finishAccountEmailChange('https://app.example.invalid/account-email-callback?code=ok');assert.equal(good.store.size,0);
});
test('duplicate Android and router callbacks exchange a confirmation code once',async()=>{
 const e=setup();await e.api.requestOwnEmailChange('worker','new@example.invalid');e.setIdentity({id:'worker',email:'new@example.invalid'});
 const url='https://app.example.invalid/account-email-callback?code=one-use';
 await Promise.all([e.api.finishAccountEmailChange(url),e.api.finishAccountEmailChange(url)]);
 await e.api.finishAccountEmailChange(url);
 assert.equal(e.calls.filter(c=>c.type==='exchange').length,1);
});
