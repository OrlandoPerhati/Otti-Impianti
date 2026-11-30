const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
function load(platform,{available=false,reduce=false}={}){
 const effects=[],contexts=[],calls={availability:0};
 const react={createContext:value=>{const c={value,Provider:'Provider'};contexts.push(c);return c;},useContext:c=>c.value,
  useRef:current=>({current}),useState:value=>[value,()=>{}],useEffect:fn=>effects.push(fn),
  createElement:(type,props,...children)=>({type,props:props||{},children})};
 const native={Platform:{OS:platform},StyleSheet:{absoluteFill:{position:'absolute'}},Animated:{},View:'View',AccessibilityInfo:platform==='web'?{}:{isReduceTransparencyEnabled:()=>Promise.resolve(false),addEventListener:()=>({remove(){}})}};
 const theme={colors:{card:'rgba(255,255,255,.82)',sidebarGlass:'rgba(7,23,40,.58)',navyDeep:'#071728',ice:'#E8F3FF'},glassStyle:{},useTheme:()=>({colors:theme.colors})};
 const exports={};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/components/Glass.tsx','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText,{
  exports,window:{matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}})},
  require:name=>name==='react'?react:name==='react-native'?native:name==='expo-blur'?{BlurView:'BlurView',BlurTargetView:'BlurTargetView'}:
   name==='expo-glass-effect'?{GlassView:'GlassView',isGlassEffectAPIAvailable:()=>{calls.availability++;return available;},isLiquidGlassAvailable:()=>available}:
   name==='expo-linear-gradient'?{LinearGradient:'LinearGradient'}:name==='@/theme'?theme:name.includes('useReducedMotion')?{useReducedMotion:()=>true}:{WorkspaceBackdrop:'Backdrop'}
 });
 contexts[0].value={current:{}};contexts[1].value=reduce;
 return {exports,effects,calls};
}
function nodes(tree,type){if(!tree||typeof tree!=='object')return[];return [...(tree.type===type?[tree]:[]),...(tree.children||[]).flat(Infinity).flatMap(child=>nodes(child,type))];}
test('web mounts without native-only accessibility APIs or Liquid Glass checks',()=>{
 const {exports,effects,calls}=load('web');exports.GlassBackdrop({children:null});for(const effect of effects){const cleanup=effect();cleanup?.();}
 assert.equal(calls.availability,0);assert.equal(nodes(exports.GlassLayer({}),'GlassView').length,0);
});
test('Android uses the shared target and efficient blur fallback',()=>{
 const {exports,calls}=load('android');const blur=nodes(exports.GlassLayer({}),'BlurView');
 assert.equal(calls.availability,0);assert.equal(blur.length,1);assert.equal(blur[0].props.blurMethod,'dimezisBlurViewSdk31Plus');assert.ok(blur[0].props.blurTarget);
});
test('iOS uses Liquid Glass only with an available native API',()=>{
 assert.equal(nodes(load('ios',{available:true}).exports.GlassLayer({}),'GlassView').length,1);
 const fallback=load('ios').exports.GlassLayer({});assert.equal(nodes(fallback,'GlassView').length,0);assert.equal(nodes(fallback,'BlurView').length,1);
});
test('Reduce Transparency keeps both native effects disabled',()=>{
 const tree=load('ios',{available:true,reduce:true}).exports.GlassLayer({});
 assert.equal(nodes(tree,'GlassView').length,0);assert.equal(nodes(tree,'BlurView').length,0);
});
