const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
function load(file,requireStub){const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,{exports,require:requireStub,URL,Set,JSON,Date});return exports;}
const {updatePasswordVerified,validatePassword}=load('src/lib/accountSecurity.ts');
const input={userId:'worker-a',email:'worker@example.invalid',current:'old-pass-1',password:'new-pass-2',confirm:'new-pass-2',revokeOthers:true};
function setup(){const calls=[];let identity='worker-a';const auth={
 getUser:async()=>({data:{user:{id:identity}},error:null}),
 updateUser:async body=>{calls.push(['update',body]);return {error:null};},
 signOut:async options=>{calls.push(['main signout',options.scope]);return {error:null};},
};const verifier={signInWithPassword:async()=>({data:{user:{id:'worker-a'}},error:null}),signOut:async options=>{calls.push(['verifier signout',options.scope]);return {error:null};}};return {auth,verifier,calls,setIdentity:value=>{identity=value;}};}
test('password validation rejects short, mismatched and reused credentials before network calls',async()=>{
 assert.throws(()=>validatePassword('short','short'),e=>e.code==='weak_password');
 assert.throws(()=>validatePassword('new-pass-2','different'),e=>e.code==='password_mismatch');
 assert.throws(()=>validatePassword('old-pass-1','old-pass-1','old-pass-1'),e=>e.code==='same_password');
 const {auth,verifier,calls}=setup();await assert.rejects(updatePasswordVerified(auth,verifier,{...input,password:'short'}),e=>e.code==='weak_password');assert.equal(calls.length,0);
});
test('an incorrect current password cannot update the main account',async()=>{
 const {auth,verifier,calls}=setup();verifier.signInWithPassword=async()=>({data:{user:null},error:{code:'invalid_credentials',message:'Invalid credentials'}});
 await assert.rejects(updatePasswordVerified(auth,verifier,input),e=>e.code==='invalid_current_password');assert.equal(calls.length,0);
});
test('verification for a different account is rejected and its temporary session is closed',async()=>{
 const {auth,verifier,calls}=setup();verifier.signInWithPassword=async()=>({data:{user:{id:'worker-b'}},error:null});
 await assert.rejects(updatePasswordVerified(auth,verifier,input),e=>e.code==='account_mismatch');assert.deepEqual(calls,[['verifier signout','local']]);
});
test('a main session that changes while password verification is in progress cannot be updated',async()=>{
 const {auth,verifier,calls,setIdentity}=setup();verifier.signInWithPassword=async()=>{setIdentity('worker-b');return {data:{user:{id:'worker-a'}},error:null};};
 await assert.rejects(updatePasswordVerified(auth,verifier,input),e=>e.code==='session_expired');assert.deepEqual(calls,[['verifier signout','local']]);
});
test('a password change keeps the main session and closes only the requested other sessions',async()=>{
 const {auth,verifier,calls}=setup();const result=await updatePasswordVerified(auth,verifier,{...input,nonce:'123456'});
 assert.equal(result.otherSessionsRevoked,true);assert.equal(calls[0][0],'update');assert.equal(calls[0][1].nonce,'123456');assert.deepEqual(calls.slice(1),[['main signout','others'],['verifier signout','local']]);
});
test('a reauthentication requirement propagates and still closes the temporary verification session',async()=>{
 const {auth,verifier,calls}=setup();auth.updateUser=async()=>({error:{code:'reauthentication_needed',message:'Nonce required'}});
 await assert.rejects(updatePasswordVerified(auth,verifier,input),e=>e.code==='reauthentication_needed');assert.deepEqual(calls,[['verifier signout','local']]);
});
test('a session-revocation failure is reported separately after the password was changed',async()=>{
 const {auth,verifier,calls}=setup();auth.signOut=async()=>{throw new Error('Network unavailable');};
 const result=await updatePasswordVerified(auth,verifier,input);assert.equal(result.otherSessionsRevoked,false);assert.equal(calls.filter(c=>c[0]==='update').length,1);assert.equal(calls.at(-1)[0],'verifier signout');
});
test('leaving other sessions signed in does not trigger a main-client sign-out',async()=>{
 const {auth,verifier,calls}=setup();const result=await updatePasswordVerified(auth,verifier,{...input,revokeOthers:false});assert.equal(result.otherSessionsRevoked,null);assert.equal(calls.some(c=>c[0]==='main signout'),false);
});
const {recoveryCodeFromUrl}=load('src/lib/recovery.ts');
test('recovery codes are accepted only on recovery routes and the expected web origin',()=>{
 assert.equal(recoveryCodeFromUrl('https://app.example.invalid/recover-password?code=example-code','https://app.example.invalid'),'example-code');
 assert.equal(recoveryCodeFromUrl('https://other.example.invalid/recover-password?code=example-code','https://app.example.invalid'),null);
 assert.equal(recoveryCodeFromUrl('https://app.example.invalid/reports?code=example-code'),null);
 assert.equal(recoveryCodeFromUrl('javascript:alert(1)'),null);
 assert.equal(recoveryCodeFromUrl('ottoimpianti://recover-password?code=example-code'),'example-code');
 assert.equal(recoveryCodeFromUrl('exp://127.0.0.1:8081/--/recover-password?code=example-code'),'example-code');
 assert.equal(recoveryCodeFromUrl('https://app.example.invalid/recover-password?code='),null);
});
