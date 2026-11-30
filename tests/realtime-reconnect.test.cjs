const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const code=ts.transpileModule(fs.readFileSync('src/hooks/useRealtimeRefresh.ts','utf8'),{
  compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},
}).outputText;
const tick=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
function setup() {
  let cleanup,status,foreground,removed=false,calls=0,effects=0,scheduled;
  const handlers=[],ref={current:null};
  const channel={on:(_,filter,fn)=>{handlers.push(fn);return channel;},subscribe:fn=>{status=fn;return channel;}};
  const react={useRef:()=>ref,useEffect:fn=>{effects++;if(effects===1)cleanup=fn();}};
  const api={};
  vm.runInNewContext(code,{exports:api,
    require:name=>name==='react'?react:name==='react-native'?{
      Platform:{OS:'android'},AppState:{currentState:'active',addEventListener:(_,fn)=>{foreground=fn;return {remove:()=>{foreground=null;}};}},
    }:{demoMode:false,supabase:{channel:()=>channel,removeChannel:async()=>{removed=true;}}},
    setTimeout:fn=>{scheduled=fn;return 1;},clearTimeout:()=>{scheduled=null;},
  });
  const render=callback=>api.useRealtimeRefresh('test',['daily_reports','stock_movements'],callback);
  render(()=>{calls++;});
  return {render,handlers,subscribe:()=>status('SUBSCRIBED'),resume:()=>foreground?.('active'),
    flush:async()=>{const fn=scheduled;scheduled=null;fn?.();await tick();},cleanup:()=>cleanup(),
    get calls(){return calls;},get removed(){return removed;}};
}
test('initial realtime subscription does not duplicate initial screen loading; reconnect catches missed changes',async()=>{
  const app=setup();app.subscribe();await app.flush();assert.equal(app.calls,0);
  app.subscribe();await app.flush();assert.equal(app.calls,1);app.cleanup();
});
test('multiple row changes coalesce and use the newest screen callback',async()=>{
  const app=setup();let latest=0;
  for(const event of app.handlers){event();event();}
  app.render(()=>{latest++;});await app.flush();
  assert.equal(app.calls,0);assert.equal(latest,1);app.cleanup();
});
test('returning to the app refreshes current authorized data',async()=>{
  const app=setup();app.resume();await app.flush();assert.equal(app.calls,1);app.cleanup();
});
test('unmount removes listeners, cancels scheduled reads and closes the channel',async()=>{
  const app=setup();app.handlers[0]();app.cleanup();await app.flush();
  assert.equal(app.calls,0);assert.equal(app.removed,true);
});
test('a failed refresh can be retried after a later realtime notification',async()=>{
  const app=setup();let attempts=0;
  app.render(()=>{attempts++;throw new Error('connection interrupted');});
  app.handlers[0]();await app.flush();app.handlers[0]();await app.flush();
  assert.equal(attempts,2);app.cleanup();
});
