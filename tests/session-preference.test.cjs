const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const api={};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/sessionPreference.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,{exports:api,Map});
const {createRememberedStorage,memoryStore}=api;
test('remembered sign-in preserves existing persistent sessions',async()=>{
 const disk=memoryStore();disk.setItem('session','existing');const auth=createRememberedStorage(disk,memoryStore(),()=>true);
 assert.equal(await auth.getItem('session'),'existing');
});
test('unchecked sign-in removes persistent credentials and lasts only in its temporary store',async()=>{
 const disk=memoryStore(),tab=memoryStore();disk.setItem('session','old');
 const auth=createRememberedStorage(disk,tab,()=>false);await auth.setItem('session','current');
 assert.equal(disk.getItem('session'),null);assert.equal(await auth.getItem('session'),'current');
 assert.equal(await createRememberedStorage(disk,tab,()=>false).getItem('session'),'current');
 assert.equal(await createRememberedStorage(disk,memoryStore(),()=>false).getItem('session'),null);
});
test('unremembered native restarts cannot reload credentials from protected storage',async()=>{
 const disk=memoryStore();disk.setItem('session','old-remembered-session');
 const restarted=createRememberedStorage(disk,memoryStore(),()=>false);
 assert.equal(await restarted.getItem('session'),null);
});
test('remembering a later session moves it to persistent storage and clears the temporary copy',async()=>{
 const disk=memoryStore(),temporary=memoryStore();let remember=false;
 const auth=createRememberedStorage(disk,temporary,()=>remember);await auth.setItem('session','temporary');
 remember=true;await auth.setItem('session','remembered');
 assert.equal(temporary.getItem('session'),null);assert.equal(disk.getItem('session'),'remembered');
 assert.equal(await createRememberedStorage(disk,memoryStore(),()=>true).getItem('session'),'remembered');
});
test('a failed protected write keeps the previous temporary session available',async()=>{
 const temporary=memoryStore();temporary.setItem('session','working');
 const disk={...memoryStore(),setItem:async()=>{throw new Error('protected write failed');}};
 const auth=createRememberedStorage(disk,temporary,()=>true);
 await assert.rejects(auth.setItem('session','replacement'),/protected write failed/);
 assert.equal(await auth.getItem('session'),'working');
});
test('logout clears both session stores and queued writes cannot restore a removed session',async()=>{
 const disk=memoryStore(),temporary=memoryStore();const auth=createRememberedStorage(disk,temporary,()=>false);
 await Promise.all([auth.setItem('session','one'),auth.setItem('session','two'),auth.removeItem('session')]);
 assert.equal(await auth.getItem('session'),null);assert.equal(disk.getItem('session'),null);assert.equal(temporary.getItem('session'),null);
});
