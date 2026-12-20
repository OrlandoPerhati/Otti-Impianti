const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),http=require('node:http'),ts=require('typescript');
const {AuthApiError,AuthWeakPasswordError,AuthRetryableFetchError,AuthSessionMissingError}=require('@supabase/auth-js');
const {createClient}=require('@supabase/supabase-js');

const compile=(file)=>ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
const errorsSource=fs.readFileSync('src/lib/authErrors.ts','utf8');
const auth={};vm.runInNewContext(compile('src/lib/authErrors.ts'),{exports:auth});
const i18n={};vm.runInNewContext(compile('src/i18n.ts'),{exports:i18n});
const {authErrorKey,authErrorMessage}=auth,{translations}=i18n;
const t=(language)=>(key)=>key.split('.').reduce((node,part)=>node?.[part],translations[language])??key;
const keys=/export type AuthErrorKey = ([^;]+);/.exec(errorsSource)[1].match(/"([a-z_]+)"/g).map((s)=>s.slice(1,-1));

test('Supabase error codes and library error types map to app messages',()=>{
  const cases=[
    [new AuthApiError('Invalid login credentials',400,'invalid_credentials'),'invalid_credentials'],
    [new AuthApiError('New password should be different from the old password.',422,'same_password'),'same_password'],
    [new AuthWeakPasswordError('Password should be at least 8 characters.',422,['length']),'weak_password'],
    [new AuthApiError('Request rate limit reached',429,'over_request_rate_limit'),'rate_limit'],
    [new AuthApiError('Email rate limit exceeded',429,'over_email_send_rate_limit'),'rate_limit'],
    [new AuthApiError('Session not found',403,'session_not_found'),'session'],
    [new AuthApiError('Reauthentication required',400,'reauthentication_needed'),'session'],
    [new AuthSessionMissingError(),'session'],
    [new AuthRetryableFetchError('Failed to fetch',0),'network'],
    [new AuthRetryableFetchError('Bad Gateway',502),'network'],
  ];
  for (const [error,key] of cases) assert.equal(authErrorKey(error),key,`${error.name} ${error.code||''}`);
});

test('unknown errors and odd values get no key',()=>{
  for (const value of [new AuthApiError('Database error querying schema',500,'unexpected_failure'),{code:'constructor'},{code:'toString'},{code:42},{message:'Invalid login credentials'},new Error('Failed to fetch'),null,undefined,'same_password',42])
    assert.equal(authErrorKey(value),null,String(value?.code??value?.message??value));
});

test('screens show the app language, never Supabase English',()=>{
  const it=t('it'),en=t('en');
  const same=new AuthApiError('New password should be different from the old password.',422,'same_password');
  assert.equal(authErrorMessage(same,it,'fallback'),translations.it.authErrors.same_password);
  assert.equal(authErrorMessage(same,en,'fallback'),translations.en.authErrors.same_password);
  const wrong=new AuthApiError('Invalid login credentials',400,'invalid_credentials');
  assert.equal(authErrorMessage(wrong,it,'fallback'),'Email o password non corretti.');
  const unknown=new AuthApiError('Database error querying schema',500,'unexpected_failure');
  assert.equal(authErrorMessage(unknown,it,'Accesso non riuscito'),'Accesso non riuscito');
  assert.equal(authErrorMessage(null,it,'Accesso non riuscito'),'Accesso non riuscito');
});

test('the real Supabase client turns server answers into these keys',async()=>{
  const server=http.createServer((req,res)=>{
    let body='';req.on('data',(c)=>body+=c);req.on('end',()=>{
      const {email}=JSON.parse(body||'{}');
      if (req.method==='POST'&&req.url.startsWith('/auth/v1/token')&&email==='current@example.test') {
        // Current answer format, marked with the API version header.
        res.writeHead(400,{'Content-Type':'application/json','X-Supabase-Api-Version':'2024-01-01'});
        return res.end(JSON.stringify({code:'invalid_credentials',message:'Invalid login credentials'}));
      }
      if (req.method==='POST'&&req.url.startsWith('/auth/v1/token')&&email==='legacy@example.test') {
        res.writeHead(422,{'Content-Type':'application/json'});
        return res.end(JSON.stringify({code:422,error_code:'same_password',msg:'New password should be different from the old password.'}));
      }
      res.writeHead(404,{'Content-Type':'application/json'});res.end('{}');
    });
  });
  await new Promise((resolve)=>server.listen(0,'127.0.0.1',resolve));
  const url=`http://127.0.0.1:${server.address().port}`;
  const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
  try {
    const client=createClient(url,'test-anon-key',options);
    const current=await client.auth.signInWithPassword({email:'current@example.test',password:'not-the-password'});
    assert.equal(authErrorKey(current.error),'invalid_credentials');
    const legacy=await client.auth.signInWithPassword({email:'legacy@example.test',password:'not-the-password'});
    assert.equal(authErrorKey(legacy.error),'same_password');
  } finally {await new Promise((resolve)=>server.close(resolve));}
  // The server is gone now: the request fails the way it does with no signal.
  const offline=createClient(url,'test-anon-key',options);
  const failed=await offline.auth.signInWithPassword({email:'current@example.test',password:'not-the-password'});
  assert.equal(authErrorKey(failed.error),'network');
});

test('every error key and the eye button have Italian and English text',()=>{
  assert.ok(keys.length>=6);
  for (const key of keys) {
    for (const language of ['it','en']) assert.ok(translations[language].authErrors?.[key],`${language} authErrors.${key}`);
    assert.notEqual(translations.it.authErrors[key],translations.en.authErrors[key],key);
  }
  assert.deepEqual(Object.keys(translations.it.authErrors).sort(),[...keys].sort());
  assert.equal(translations.it.common.showPassword,'Mostra password');
  assert.equal(translations.en.common.showPassword,'Show password');
});

test('sign-in and password screens use the translated messages',()=>{
  const change=fs.readFileSync('src/app/change-password.tsx','utf8');
  assert.match(change,/authErrorMessage\(e, t, labels\.error\)/);
  assert.doesNotMatch(change,/\.message\b/,'change-password must not show an error\'s own text');
  const context=fs.readFileSync('src/context/AuthContext.tsx','utf8');
  assert.match(context,/authErrorMessage\(authError, t, t\("login\.signInFailed"\)\)/);
  assert.doesNotMatch(context,/authError\?\.message|sessionError\.message/);
  // signIn sits in a memo: without t in its dependencies it keeps the old language after a switch.
  assert.match(context,/\[user, loading, error, offline, recoveringPassword, t\]/);
  assert.match(fs.readFileSync('src/app/recover-password.tsx','utf8'),/authErrorMessage\(e,t,fallback\)/);
});

test('every password field has a way to show what was typed',()=>{
  // These files bring their own show button; every other password field must use PasswordField.
  const ownToggle={'src/components/ui.tsx':'secureTextEntry={!visible}','src/app/login.tsx':'secureTextEntry={!showPassword}','src/components/PasswordSettings.tsx':'secureTextEntry={!show}'};
  const files=[];const walk=(dir)=>{for (const entry of fs.readdirSync(dir,{withFileTypes:true})) {const full=path.join(dir,entry.name);if (entry.isDirectory()) walk(full);else if (/\.tsx?$/.test(entry.name)) files.push(full.split(path.sep).join('/'));}};
  walk('src');
  const offenders=files.filter((file)=>/secureTextEntry/.test(fs.readFileSync(file,'utf8'))&&!ownToggle[file]);
  assert.deepEqual(offenders,[],`password fields without a show button: ${offenders.join(', ')}`);
  for (const [file,toggle] of Object.entries(ownToggle)) assert.ok(fs.readFileSync(file,'utf8').includes(toggle),`${file} lost its show button`);
  for (const file of ['src/app/change-password.tsx','src/app/recover-password.tsx','src/app/(admin)/worker/new.tsx'])
    assert.match(fs.readFileSync(file,'utf8'),/<PasswordField/,file);
});

test('Edge shows only the app\'s own eye button',()=>{
  assert.match(fs.readFileSync('public/index.html','utf8'),/input::-ms-reveal\s*\{\s*display:\s*none;\s*\}/);
});
