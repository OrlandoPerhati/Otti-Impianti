const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');

const api={};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/i18n.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,{exports:api});
const {translations,activityActionLabel,activityEntityLabel}=api;

function files(dir,pattern){
  return fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
    const file=path.join(dir,entry.name);
    return entry.isDirectory()?files(file,pattern):pattern.test(entry.name)?[file]:[];
  });
}
// Index just past the bracket that closes the one opened right before `start`; skips quoted text.
function closing(text,start){
  let depth=1,quote=null,i=start;
  for(;i<text.length&&depth;i++){
    const c=text[i];
    if(quote){if(c===quote)quote=null;}
    else if(c==="'"||c==='"')quote=c;
    else if(c==='('||c==='{')depth++;
    else if(c===')'||c==='}')depth--;
  }
  assert.equal(depth,0,'unclosed bracket');
  return i;
}
// "a, f(b, c), 'd,e'" -> ["a", "f(b, c)", "'d,e'"]
function topLevel(list){
  const parts=[];let depth=0,quote=false,current='';
  for(const c of list){
    if(c==="'")quote=!quote;
    if(!quote&&c==='(')depth++;
    if(!quote&&c===')')depth--;
    if(!quote&&!depth&&c===','){parts.push(current.trim());current='';}
    else current+=c;
  }
  return [...parts,current.trim()];
}
// The values an SQL expression can produce: one literal, or every outcome of a CASE.
function outcomes(expression,where){
  const literal=/^'([^']*)'$/.exec(expression);
  if(literal)return [literal[1]];
  const found=[...expression.matchAll(/\b(?:then|else)\s+'([^']*)'/gi)].map(match=>match[1]);
  assert.ok(found.length,`${where}: cannot read the value of ${expression}`);
  return found;
}
// Every action code and record type that the database files, scripts and functions write to audit_log.
function writtenToActivityLog(){
  const actions=new Set(),entities=new Set();let inserts=0;
  for(const file of [...files('supabase',/\.sql$/),...files('ops',/\.sql$/)]){
    const sql=fs.readFileSync(file,'utf8');
    const readable=[...sql.matchAll(/insert\s+into\s+public\.audit_log\s*\(([^)]*)\)\s*values\s*\(/gi)];
    assert.equal(readable.length,(sql.match(/insert\s+into\s+public\.audit_log\b/gi)||[]).length,`${file}: an audit_log insert this test cannot read`);
    for(const match of readable){
      const where=`${file}:${sql.slice(0,match.index).split('\n').length}`;
      const columns=match[1].split(',').map(column=>column.trim());
      const start=match.index+match[0].length;
      const values=topLevel(sql.slice(start,closing(sql,start)-1));
      assert.equal(values.length,columns.length,`${where}: columns and values do not line up`);
      outcomes(values[columns.indexOf('action')],where).forEach(action=>actions.add(action));
      outcomes(values[columns.indexOf('entity_type')],where).forEach(entity=>entities.add(entity));
      inserts++;
    }
  }
  for(const file of files(path.join('supabase','functions'),/\.ts$/)){
    const code=fs.readFileSync(file,'utf8');
    for(const match of code.matchAll(/from\(\s*["']audit_log["']\s*\)\s*\.insert\(\s*\{/g)){
      const start=match.index+match[0].length;
      const body=code.slice(start,closing(code,start));
      const action=/\baction\s*:\s*["']([a-z_]+)["']/.exec(body),entity=/\bentity_type\s*:\s*["']([a-z_]+)["']/.exec(body);
      assert.ok(action&&entity,`${file}: audit_log insert without a plain action and entity_type`);
      actions.add(action[1]);entities.add(entity[1]);inserts++;
    }
  }
  return {actions,entities,inserts};
}
function leaves(tree,prefix=''){
  return Object.entries(tree).flatMap(([key,value])=>typeof value==='object'?leaves(value,`${prefix}${key}.`):[`${prefix}${key}`]);
}
const lookup=(language,key)=>key.split('.').reduce((value,part)=>value?.[part],translations[language]);

test('every activity the database writes has an English and an Italian label',()=>{
  const {actions,entities,inserts}=writtenToActivityLog();
  assert.ok(inserts>=40,`only ${inserts} audit_log inserts found: the scan no longer matches the files`);
  for(const known of ['worker_created','account_email_changed','report_resubmitted','worker_activated','work_data_cleared'])assert.ok(actions.has(known),`scan missed ${known}`);
  for(const language of ['en','it']){
    for(const action of actions)assert.ok(Object.hasOwn(translations[language].activity.actions,action),`${language}: no label for action ${action}`);
    for(const entity of entities)assert.ok(Object.hasOwn(translations[language].activity.entities,entity),`${language}: no label for record type ${entity}`);
  }
});
test('Italian activity labels are translated, not copied from English',()=>{
  for(const [action,english] of Object.entries(translations.en.activity.actions))
    assert.notEqual(translations.it.activity.actions[action],english,`${action} is still English in Italian`);
});
test('English and Italian translations have the same texts',()=>{
  assert.deepEqual(leaves(translations.it).sort(),leaves(translations.en).sort());
});
test('activity labels follow the chosen language',()=>{
  assert.equal(activityActionLabel('worker_role_changed','it'),'Ruolo modificato');
  assert.equal(activityActionLabel('worker_role_changed','en'),'Role changed');
  assert.equal(activityEntityLabel('job_site','it'),'Cantiere');
  assert.equal(activityEntityLabel('job_site','en'),'Job site');
  assert.equal(activityActionLabel('something_new','it'),'something new');
  assert.equal(activityActionLabel('toString','it'),'toString');
});
test('the activity screen takes every text from the translations',()=>{
  const screen=fs.readFileSync(path.join('src','app','(admin)','activity.tsx'),'utf8');
  assert.doesNotMatch(screen,/\bit\s*\?|language\s*===\s*["']/,'inline Italian/English text skips the translations file');
  const keys=[...screen.matchAll(/\bt\(\s*["']([^"']+)["']\s*\)/g)].map(match=>match[1]);
  assert.ok(keys.length>=10);
  for(const key of keys)for(const language of ['en','it'])assert.equal(typeof lookup(language,key),'string',`${language}: missing text ${key}`);
  assert.doesNotMatch(fs.readFileSync(path.join('src','lib','activity.ts'),'utf8'),/["']System["']/);
});
