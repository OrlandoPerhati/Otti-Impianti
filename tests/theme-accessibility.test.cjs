const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const exportsObject={};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/theme.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,{exports:exportsObject,require:name=>name==='react'?require('react'):name==='react-native'?{Platform:{OS:'web'}}:{}});
const {colors}=exportsObject;
function rgb(value){
 if(value.startsWith('#'))return value.slice(1).match(/../g).map(v=>parseInt(v,16));
 return value.match(/[\d.]+/g).map(Number);
}
function over(foreground,background){const f=rgb(foreground),b=Array.isArray(background)?background:rgb(background),a=f[3]??1;return f.slice(0,3).map((v,i)=>v*a+b[i]*(1-a));}
function luminance(value){const c=(Array.isArray(value)?value:rgb(value)).slice(0,3).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return c[0]*.2126+c[1]*.7152+c[2]*.0722;}
function contrast(foreground,background){const [lo,hi]=[luminance(foreground),luminance(background)].sort((a,b)=>a-b);return(hi+.05)/(lo+.05);}
for(const background of [colors.backdropStart,colors.backdropMid,colors.backdropEnd,colors.backdropBottom]){
 for(const [name,foreground] of [['body',colors.text],['labels',colors.muted],['links',colors.blue]]){
  test(`${name} remains readable through white glass over ${background}`,()=>{
   for(const surface of [colors.card,colors.surface,colors.input])assert.ok(contrast(foreground,over(surface,background))>=4.5);
  });
 }
 const veiled=over('rgba(7,23,40,0.22)',background);
 test(`workspace copy remains readable above ${background}`,()=>{
  for(const foreground of [colors.onBackdrop,colors.mutedOnBackdrop,colors.linkOnBackdrop])assert.ok(contrast(foreground,veiled)>=4.5);
 });
}
for(const [name,foreground,background] of [
 ['Primary action',colors.primaryText,colors.primary],['Primary hover',colors.primaryText,colors.primaryHover],
 ['Delete action',colors.dangerText,colors.danger],['Delete hover',colors.dangerText,colors.dangerHover],
 ['Sign out',colors.red,over(colors.redSoft,colors.bg)],['Row hover',colors.text,over(colors.hover,colors.bg)],
 ['Success status',colors.green,over(colors.greenSoft,colors.bg)],['Warning status',colors.orange,over(colors.orangeSoft,colors.bg)],
 ['Error status',colors.red,over(colors.redSoft,colors.bg)],['Navigation',colors.mutedOnBackdrop,colors.bg],
])test(name+' meets 4.5:1 contrast',()=>assert.ok(contrast(foreground,background)>=4.5));
