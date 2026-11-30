const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');

const code=ts.transpileModule(fs.readFileSync('src/lib/alert.ts','utf8'),{
  compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},
}).outputText;

function load(os,{confirmResult=true}={}) {
  const calls={native:[],alert:[],confirm:[]};
  const api={};
  vm.runInNewContext(code,{exports:api,
    require:name=>{
      assert.equal(name,'react-native');
      return {Platform:{OS:os},Alert:{alert:(...args)=>calls.native.push(args)}};
    },
    window:{alert:text=>calls.alert.push(text),confirm:text=>{calls.confirm.push(text);return confirmResult;}},
  });
  return {Alert:api.Alert,calls};
}

test('on web, messages appear in a browser dialog instead of disappearing', () => {
  const {Alert,calls}=load('web');
  Alert.alert('Operazione non riuscita.','Stock cannot go below zero');
  assert.deepEqual(calls.alert,['Operazione non riuscita.\n\nStock cannot go below zero']);
  assert.equal(calls.native.length,0);
});

test('on web, confirming runs the action and cancelling does not', () => {
  for (const confirmResult of [true,false]) {
    const {Alert,calls}=load('web',{confirmResult});
    let deleted=0,cancelled=0;
    Alert.alert('Elimina report','Questa azione non si può annullare.',[
      {text:'Annulla',style:'cancel',onPress:()=>{cancelled++;}},
      {text:'Elimina',style:'destructive',onPress:()=>{deleted++;}},
    ]);
    assert.equal(calls.confirm.length,1);
    assert.equal(deleted,confirmResult?1:0);
    assert.equal(cancelled,confirmResult?0:1);
  }
});

test('phones keep the native alert unchanged', () => {
  const {Alert,calls}=load('ios');
  const buttons=[{text:'OK'}];
  Alert.alert('Title','Body',buttons,{cancelable:true});
  assert.equal(calls.native.length,1);
  assert.equal(calls.native[0][2],buttons);
  assert.equal(calls.alert.length+calls.confirm.length,0);
});

test('no screen imports React Native Alert directly (it does nothing on web)', () => {
  const src=path.join(__dirname,'..','src');
  const files=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
    const full=path.join(dir,entry.name);
    return entry.isDirectory()?files(full):/\.tsx?$/.test(entry.name)?[full]:[];
  });
  const offenders=files(src)
    .filter(file=>path.relative(src,file)!==path.join('lib','alert.ts'))
    .filter(file=>/import\s*\{[^}]*\bAlert\b[^}]*\}\s*from\s*["']react-native["']/.test(fs.readFileSync(file,'utf8')))
    .map(file=>path.relative(src,file));
  assert.deepEqual(offenders,[]);
});
