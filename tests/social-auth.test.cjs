const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'), vm=require('node:vm'), ts=require('typescript');
function load(file,requireStub=()=>{throw new Error('Unexpected import');},extra={}) {
 const exports={};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,
  {exports,require:requireStub,URL,Set,Map,JSON,Date,AbortController,setTimeout,clearTimeout,...extra});
 return exports;
}
const security=load('src/lib/socialAuthSecurity.ts');
const {readSocialIntent,socialCallbackCode,completeSocialAuth}=security;
const now=1794780000000;
const intent={provider:'google',mode:'signin',redirectTo:'https://app.example.invalid/auth-callback',startedAt:now};
const callback=intent.redirectTo+'?code=one-time-example';
const worker={id:'worker-a',identities:[{provider:'email'},{provider:'google'}]};
function authFixture(){const calls=[];return {calls,auth:{
 exchangeCodeForSession:async(code,options)=>{calls.push(['exchange',code,options]);return {data:{user:worker},error:null};},
 getUser:async()=>({data:{user:worker},error:null}),
 signOut:async options=>{calls.push(['signout',options.scope]);return {error:null};}
}};}
test('OAuth callback requires an app-created, recent intent with a supported provider and route',()=>{
 assert.equal(readSocialIntent(JSON.stringify(intent),now).provider,'google');
 for(const value of [null,'{}',JSON.stringify({...intent,provider:'github'}),JSON.stringify({...intent,startedAt:now-16*60000}),JSON.stringify({...intent,startedAt:now+60000}),JSON.stringify({...intent,mode:'link'}),JSON.stringify({...intent,redirectTo:'https://app.example.invalid/reports'}),JSON.stringify({...intent,pkceFlowId:'../other-key'})]){
  assert.throws(()=>readSocialIntent(value,now),e=>e.code==='flow_expired');
 }
});
test('OAuth callbacks reject other origins, schemes, ports, paths and userinfo',()=>{
 for(const value of ['https://attacker.invalid/auth-callback?code=x','http://app.example.invalid/auth-callback?code=x','https://app.example.invalid:444/auth-callback?code=x','https://app.example.invalid/reports?code=x','https://attacker@app.example.invalid/auth-callback?code=x','javascript:alert(1)']){
  assert.throws(()=>socialCallbackCode(value,intent),e=>e.code==='invalid_callback');
 }
});
test('only one PKCE code is accepted; tokens and OAuth errors never establish sessions',()=>{
 assert.equal(socialCallbackCode(callback+'&next=https://attacker.invalid',intent),'one-time-example');
 for(const value of ['?code=','?code=x&code=y','?access_token=x&refresh_token=y','?code=x&access_token=y','?code=x#access_token=y','?code='+('x'.repeat(2049))]){
  assert.throws(()=>socialCallbackCode(intent.redirectTo+value,intent),e=>e.code==='invalid_callback');
 }
 assert.throws(()=>socialCallbackCode(intent.redirectTo+'?error=access_denied&error_description=unsafe',intent),e=>e.code==='provider_declined');
});
test('mobile custom schemes and Expo Go callbacks must match the saved return location exactly',()=>{
 for(const redirectTo of ['ottoimpianti://auth-callback','ottoimpianti:///auth-callback','exp://192.0.2.1:8081/--/auth-callback']){
  const saved=readSocialIntent(JSON.stringify({...intent,redirectTo}),now);
  assert.equal(socialCallbackCode(redirectTo+'?code=mobile-code',saved),'mobile-code');
  assert.throws(()=>socialCallbackCode(redirectTo.replace('auth-callback','recover-password')+'?code=x',saved),e=>e.code==='invalid_callback');
 }
});
test('a successful OAuth exchange verifies the server identity and leaves role/approval decisions to profiles',async()=>{
 const {auth,calls}=authFixture();const result=await completeSocialAuth(auth,callback,intent,now);
 assert.equal(result.userId,'worker-a');assert.equal(result.mode,'signin');assert.equal(calls.length,1);
 assert.equal(calls[0][1],'one-time-example');
});
test('PKCE uses the verifier for the saved SDK flow and rejects a different callback flow',async()=>{
 const {auth,calls}=authFixture();const saved={...intent,pkceFlowId:'example_flow_012345'};
 await completeSocialAuth(auth,callback,saved,now);
 assert.equal(calls[0][2].flowId,saved.pkceFlowId);
 assert.throws(()=>socialCallbackCode(callback+'&sb_flow_id=other_flow_012345',saved),e=>e.code==='invalid_callback');
 assert.equal(socialCallbackCode(callback+'&sb_flow_id=example_flow_012345',saved),'one-time-example');
});
test('an account-link return cannot replace the original user with another account',async()=>{
 const {auth,calls}=authFixture();
 await assert.rejects(completeSocialAuth(auth,callback,{...intent,mode:'link',expectedUserId:'worker-b'},now),e=>e.code==='account_mismatch');
 assert.equal(calls.at(-1)[0],'signout');assert.equal(calls.at(-1)[1],'local');
});
test('a failed exchange or mismatched server verification cannot complete sign-in',async()=>{
 const {auth,calls}=authFixture();auth.exchangeCodeForSession=async()=>({data:{user:null},error:{message:'used code'}});
 await assert.rejects(completeSocialAuth(auth,callback,intent,now),e=>e.code==='exchange_failed');assert.equal(calls.length,0);
 const other=authFixture();other.auth.getUser=async()=>({data:{user:{...worker,id:'worker-b'}},error:null});
 await assert.rejects(completeSocialAuth(other.auth,callback,intent,now),e=>e.code==='account_mismatch');assert.equal(other.calls.at(-1)[0],'signout');
});
test('link completion verifies that the requested provider is actually connected',async()=>{
 const {auth}=authFixture();
 await assert.rejects(completeSocialAuth(auth,callback,{...intent,provider:'apple',mode:'link',expectedUserId:worker.id},now),e=>e.code==='link_failed');
});

function adapterFixture({os='web',available=true,authUser=worker}={}) {
 const calls=[],storage=new Map();let intentValue;
 const result={data:{user:authUser},error:null};
 const auth={getUser:async()=>result,exchangeCodeForSession:async(code)=>{calls.push(['exchange',code]);return result;},signOut:async()=>({error:null}),
 signInWithOAuth:async arg=>{calls.push(['oauth',arg]);return {data:{url:'https://project.supabase.co/auth/v1/authorize?provider='+arg.provider,flowId:'stored_flow_01234'},error:null};},
 linkIdentity:async arg=>{calls.push(['link',arg]);return 'token' in arg?result:{data:{url:'https://accounts.google.com/o/oauth2/v2/auth',flowId:'stored_flow_01234'},error:null};},
 signInWithIdToken:async arg=>{calls.push(['id-token',arg]);return result;}
 };
 const win={location:{origin:'https://app.example.invalid',assign:value=>calls.push(['redirect',value])},sessionStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>{storage.set(key,value);intentValue=value;},removeItem:key=>storage.delete(key)}};
 const apple={isAvailableAsync:async()=>true,AppleAuthenticationScope:{EMAIL:0},signInAsync:async args=>{calls.push(['apple',args]);return {identityToken:'test-only-token',state:args.state};}};
 const browser={openAuthSessionAsync:async(url,redirect)=>{calls.push(['browser',url,redirect]);return {type:'cancel'};}};
 const imports={
  'react-native':{Platform:{OS:os}},'expo-linking':{createURL:()=> 'ottoimpianti://auth-callback'},
  'expo-web-browser':browser,'expo-secure-store':{getItemAsync:async key=>storage.get(key)||null,setItemAsync:async(key,value)=>{storage.set(key,value);intentValue=value;},deleteItemAsync:async key=>storage.delete(key)},
  'expo-crypto':{randomUUID:()=> 'random-nonce-or-state',CryptoDigestAlgorithm:{SHA256:'SHA256'},digestStringAsync:async(algorithm,value)=>{calls.push(['hash',algorithm,value]);return 'hashed-nonce';}},
  'expo-apple-authentication':apple,'./supabase':{supabase:{auth},supabaseConfigured:true,demoMode:false},'./socialAuthSecurity':security,
 };
 const api=load('src/lib/socialAuth.ts',name=>{assert.ok(name in imports,name);return imports[name];},{window:win,process:{env:{EXPO_PUBLIC_SUPABASE_URL:'https://project.supabase.co',EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'test-public-key'}},fetch:async()=>({ok:true,json:async()=>({external:{google:available,apple:available}})})});
 return {api,auth,apple,browser,calls,storage,getIntent:()=>JSON.parse(intentValue)};
}
test('an unavailable provider shows app feedback before any browser redirect or OAuth request',async()=>{
 const {api,calls}=adapterFixture({available:false});
 await assert.rejects(api.beginSocialAuth('google'),e=>e.code==='provider_unavailable');assert.equal(calls.length,0);
});
test('web Google login uses PKCE, saves its flow, requests an account choice and no additional API scopes',async()=>{
 const {api,calls,getIntent}=adapterFixture();assert.equal(await api.beginSocialAuth('google'),'redirect');
 const options=calls.find(c=>c[0]==='oauth')[1].options;
 assert.equal(options.skipBrowserRedirect,true);assert.equal(options.redirectTo,intent.redirectTo);assert.equal(options.queryParams.prompt,'select_account');assert.equal(options.scopes,undefined);
 assert.equal(getIntent().pkceFlowId,'stored_flow_01234');assert.equal(calls.at(-1)[0],'redirect');
});
test('linking with a different signed-in user fails before touching an identity',async()=>{
 const {api,calls}=adapterFixture();await assert.rejects(api.beginSocialAuth('google','another-user'),e=>e.code==='account_mismatch');assert.equal(calls.length,0);
});
test('cancelling Android browser sign-in leaves no pending intent and exchanges no code',async()=>{
 const {api,calls,storage}=adapterFixture({os:'android'});assert.equal(await api.beginSocialAuth('google'),'cancelled');assert.equal(storage.size,0);assert.equal(calls.some(c=>c[0]==='exchange'),false);
});
test('native Apple login passes the hashed nonce to Apple and original nonce to Supabase',async()=>{
 const {api,calls}=adapterFixture({os:'ios'});assert.equal(await api.beginSocialAuth('apple'),'complete');
 const apple=calls.find(c=>c[0]==='apple')[1],token=calls.find(c=>c[0]==='id-token')[1];
 assert.equal(apple.nonce,'hashed-nonce');assert.equal(token.nonce,'random-nonce-or-state');assert.equal(token.token,'test-only-token');assert.equal(calls.some(c=>c[0]==='oauth'),false);
});
test('native Apple linking uses linkIdentity rather than creating another login session',async()=>{
 const {api,calls}=adapterFixture({os:'ios'});await api.beginSocialAuth('apple',worker.id);
 assert.equal(calls.some(c=>c[0]==='link'),true);assert.equal(calls.some(c=>c[0]==='id-token'),false);
});
test('Apple cancellation returns quietly and a mismatched state never reaches Supabase',async()=>{
 const cancelled=adapterFixture({os:'ios'});cancelled.apple.signInAsync=async()=>{throw {code:'ERR_REQUEST_CANCELED'};};
 assert.equal(await cancelled.api.beginSocialAuth('apple'),'cancelled');assert.equal(cancelled.calls.some(c=>c[0]==='id-token'),false);
 const invalid=adapterFixture({os:'ios'});invalid.apple.signInAsync=async()=>({identityToken:'test-token',state:'wrong-state'});
 await assert.rejects(invalid.api.beginSocialAuth('apple'),e=>e.code==='invalid_callback');assert.equal(invalid.calls.some(c=>c[0]==='id-token'),false);
});
test('concurrent Android and Router callbacks exchange a single-use code only once',async()=>{
 const {api,browser,calls}=adapterFixture({os:'android'});
 browser.openAuthSessionAsync=async(_url,redirect)=>{
  const url=redirect+'?code=shared-one-time-code';
  const [first,second]=await Promise.all([api.finishSocialAuth(url),api.finishSocialAuth(url)]);
  assert.equal(first.userId,worker.id);assert.equal(second.userId,worker.id);
  return {type:'success',url};
 };
 assert.equal(await api.beginSocialAuth('google'),'complete');assert.equal(calls.filter(c=>c[0]==='exchange').length,1);
});
test('web account linking preserves the original user and uses the identity-link API',async()=>{
 const {api,calls,getIntent}=adapterFixture();
 assert.equal(await api.beginSocialAuth('google',worker.id),'redirect');assert.equal(calls.some(c=>c[0]==='oauth'),false);
 assert.equal(calls.some(c=>c[0]==='link'),true);assert.equal(getIntent().mode,'link');assert.equal(getIntent().expectedUserId,worker.id);
});
