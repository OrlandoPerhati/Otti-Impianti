const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const exportsObject={};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/theme.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,{exports:exportsObject,require:name=>name==='react'?require('react'):name==='react-native'?{Platform:{OS:'web'}}:{}});
function luminance(hex){const values=hex.replace('#','').match(/../g).map(x=>parseInt(x,16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);return values[0]*0.2126+values[1]*0.7152+values[2]*0.0722;}
const {colors,referencePalette}=exportsObject;
for(const [name,foreground,background] of [
 ['Primary action',colors.primaryText,colors.primary],
 ['Main body text',colors.text,colors.bg],
 ['Secondary labels',colors.muted,colors.bg],
 ['Background labels',colors.muted,colors.backdropStart],
 ['Selected navigation',colors.primaryText,colors.primary],
 ['Links',colors.blue,colors.bg],
]) test(name+' text meets 4.5:1 contrast in the selected palette',()=>{
 const [lo,hi]=[luminance(foreground),luminance(background)].sort((a,b)=>a-b);assert.ok((hi+0.05)/(lo+0.05)>=4.5);
});
