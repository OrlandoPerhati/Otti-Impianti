const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm'), ts = require('typescript');
function load(file, globals = {}) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions:{target:ts.ScriptTarget.ES2022, module:ts.ModuleKind.CommonJS},
  }).outputText, {exports, ...globals});
  return exports;
}
const safety = load('src/lib/appUpdateSafety.ts');
const tick = async () => {for(let i=0;i<12;i++) await Promise.resolve();};
function web({path='/dashboard', release='release-new-123', offline=false, dev=false, id='release-old-123', fail=false} = {}) {
  let now = 1_000_000, reloads = 0, requests = 0, interval, cleanup;
  const events = new Map(), refs = [], states = [];
  const document = {visibilityState:'visible', activeElement:null,
    addEventListener:(name, fn) => events.set(name,fn), removeEventListener:name => events.delete(name)};
  const navigator = {onLine:!offline};
  const window = {location:{reload:()=>reloads++}, addEventListener:(n,f)=>events.set(n,f), removeEventListener:n=>events.delete(n)};
  const react = {useRef:value=>{const ref={current:value}; refs.push(ref); return ref;},
    useState:value=>[value, next=>states.push(next)], useEffect:effect=>{cleanup=effect();}};
  const api = load('src/hooks/useAppUpdates.web.ts', {
    require:name=>name==='react' ? react : safety, __DEV__:dev,
    process:{env:{EXPO_PUBLIC_WEB_RELEASE_ID:id}}, window, document, navigator, AbortController,
    Date:class extends Date {static now(){return now;}},
    setInterval:fn=>{interval=fn;return 1;},clearInterval:()=>{interval=null;},
    setTimeout:()=>2,clearTimeout:()=>{},
    fetch:async()=>{requests++;if(fail)throw new Error('offline');return {ok:true,json:async()=>({schemaVersion:1,releaseId:release})};},
  });
  const hook = api.useAppUpdates(path);
  return {hook, document, navigator, events, states,
    advance:async(ms)=>{now+=ms;interval?.();await tick();},
    cleanup:()=>cleanup?.(), get reloads(){return reloads;}, get requests(){return requests;}};
}

test('editing and authentication routes stay protected; new routes default to protected', () => {
  for (const path of ['/report','/edit-report/123','/profile','/edit-account','/login','/auth-callback','/recover-password','/cantiere/new','/worker/new','/future-screen']) {
    assert.equal(safety.isUpdateSafeRoute(path),false,path);
  }
  assert.equal(safety.isUpdateSafeRoute('/home'),true);
});
test('multiple mounted editors retain independent restart blockers', () => {
  const a=Symbol(),b=Symbol();let changes=0;
  const unsubscribe=safety.subscribeUpdateBlockers(()=>changes++);
  safety.setUpdateBlocker(a,true);safety.setUpdateBlocker(a,true);safety.setUpdateBlocker(b,true);
  safety.setUpdateBlocker(a,false);assert.equal(safety.hasUpdateBlockers(),true);
  safety.setUpdateBlocker(b,false);assert.equal(safety.hasUpdateBlockers(),false);
  unsubscribe();assert.equal(changes,4);
});
test('release manifest rejects malformed IDs, HTML and unsupported schemas', () => {
  for(const data of [null, '<html>', {}, {schemaVersion:2,releaseId:'release123'}, {schemaVersion:1,releaseId:'../../bad'}, {schemaVersion:1,releaseId:'a'.repeat(101)}]) {
    assert.equal(safety.parseWebRelease(data),null);
  }
  assert.equal(safety.parseWebRelease({schemaVersion:1,releaseId:'release-123'}).releaseId,'release-123');
});
test('a running website updates automatically only after an idle pause', async () => {
  const app=web();await tick();assert.equal(app.reloads,0);
  app.events.get('pointerdown')();
  await app.advance(30_000);assert.equal(app.reloads,0);
  await app.advance(31_000);assert.equal(app.reloads,1);
  await app.advance(61_000);assert.equal(app.reloads,1);app.cleanup();
});
test('a report editor is never automatically or manually restarted', async () => {
  const app=web({path:'/report'});await tick();await app.advance(300_000);
  app.hook.apply();assert.equal(app.reloads,0);app.cleanup();
});
test('an unfinished report on another tab also blocks a dashboard reload', async () => {
  const token=Symbol();safety.setUpdateBlocker(token,true);
  const app=web();await tick();await app.advance(61_000);app.hook.apply();assert.equal(app.reloads,0);
  safety.setUpdateBlocker(token,false);app.hook.apply();assert.equal(app.reloads,1);app.cleanup();
});
test('hidden, offline and focused-input browser states prevent automatic restarts', async () => {
  for(const state of ['hidden','offline','focused']) {
    const app=web();await tick();
    if(state==='hidden') app.document.visibilityState='hidden';
    if(state==='offline') app.navigator.onLine=false;
    if(state==='focused') app.document.activeElement={matches:()=>true};
    await app.advance(61_000);app.hook.apply();assert.equal(app.reloads,0,state);app.cleanup();
  }
});
test('unchanged releases, missing manifests, failed network and development builds do not reload', async () => {
  for(const options of [{release:'release-old-123'}, {release:'invalid/id'}, {fail:true}, {offline:true}, {dev:true}, {id:undefined,dev:true}]) {
    const app=web(options);await tick();await app.advance(120_000);assert.equal(app.reloads,0);app.cleanup();
  }
});

function native({path='/home',enabled=true,dev=false}={}) {
  let now=1_000_000, onState, checks=0, downloads=0, reloads=0;
  const cleanups=[];
  const react={useRef:v=>({current:v}),useState:v=>[v,()=>{}],useEffect:fn=>{const c=fn();if(c)cleanups.push(c);}};
  const updates={isEnabled:enabled,useUpdates:()=>({isUpdatePending:true,isStartupProcedureRunning:false}),
    checkForUpdateAsync:async()=>{checks++;return {isAvailable:true};},
    fetchUpdateAsync:async()=>{downloads++;},reloadAsync:async()=>{reloads++;}};
  const appState={currentState:'active',addEventListener:(_,fn)=>{onState=fn;return {remove:()=>{onState=null;}};}};
  const api=load('src/hooks/useAppUpdates.ts', {__DEV__:dev,
    Date:class extends Date {static now(){return now;}},
    require:name=>name==='react'?react:name==='react-native'?{AppState:appState}:name==='expo-updates'?updates:safety});
  return {hook:api.useAppUpdates(path), resume:async(ms)=>{now+=ms;onState?.('active');await tick();},
    cleanup:()=>cleanups.forEach(fn=>fn()),get checks(){return checks;},get downloads(){return downloads;},get reloads(){return reloads;}};
}
test('native resume downloads are throttled and never automatically restart the app', async () => {
  const app=native();assert.equal(app.checks,0);
  await app.resume(301_000);assert.equal(app.checks,1);assert.equal(app.downloads,1);assert.equal(app.reloads,0);
  await app.resume(100);assert.equal(app.checks,1);
  app.hook.apply();app.hook.apply();assert.equal(app.reloads,1);app.cleanup();
});
test('native editing routes, Expo Go and development builds cannot trigger an update restart', async () => {
  for(const options of [{path:'/report'},{enabled:false},{dev:true}]) {
    const app=native(options);await app.resume(301_000);app.hook.apply();assert.equal(app.reloads,0);app.cleanup();
  }
});
