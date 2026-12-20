const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm'), http = require('node:http'), ts = require('typescript');
const {AuthRetryableFetchError} = require('@supabase/auth-js');
const {createClient} = require('@supabase/supabase-js');

const compile = (file) => ts.transpileModule(fs.readFileSync(file, 'utf8'), {compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS}}).outputText;
const load = (file, deps = {}) => {
  const exports = {};
  vm.runInNewContext(compile(file), {exports, require: (id) => deps[id] ?? require(id)});
  return exports;
};
const authErrors = load('src/lib/authErrors.ts');
const errors = load('src/lib/errorMessages.ts', {'./authErrors': authErrors});
const {afterProfileFailure} = load('src/lib/sessionRecovery.ts', {'./errorMessages': errors});
const {translations} = load('src/i18n.ts');
const workerId = '11111111-2222-4333-8444-555555555555';

// A stand-in for Supabase: `answer` picks each reply, and 'drop' cuts the connection
// the way a lost signal does.
async function fakeSupabase(answer) {
  const server = http.createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      const reply = answer(req);
      if (reply === 'drop') return req.socket.destroy();
      res.writeHead(reply.status, {'Content-Type': 'application/json'});
      res.end(JSON.stringify(reply.body));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((resolve) => server.close(resolve))};
}

test('a lost signal never signs anyone out', async () => {
  let mode = 'drop';
  const replies = {
    down: {status: 503, body: {message: 'Service Unavailable'}},
    missing: {status: 406, body: {code: 'PGRST116', details: 'The result contains 0 rows', hint: null, message: 'JSON object requested, multiple (or no) rows returned'}},
    expired: {status: 401, body: {code: 'PGRST303', details: null, hint: null, message: 'JWT expired'}},
  };
  const supabase = await fakeSupabase(() => mode === 'drop' ? 'drop' : replies[mode]);
  const client = createClient(supabase.url, 'test-anon-key', {auth: {persistSession: false, autoRefreshToken: false, detectSessionInUrl: false}});
  // The request the app makes when it opens. The app keeps the client's retries (4 tries
  // over about 7 s, which helps on a weak signal); they end in this same error.
  const loadProfile = async () => (await client.from('profiles').select('id, role, active').eq('id', workerId).single().retry(false)).error;
  try {
    // No signal, or Supabase not answering: keep the saved sign-in.
    for (mode of ['drop', 'down']) {
      const error = await loadProfile();
      assert.equal(afterProfileFailure(error, false), 'offline', mode);
      assert.equal(afterProfileFailure(error, true), 'keep', mode);
    }
    // Supabase answered: this sign-in can't be used.
    for (mode of ['missing', 'expired']) {
      const error = await loadProfile();
      assert.equal(afterProfileFailure(error, false), 'signOut', mode);
      assert.equal(afterProfileFailure(error, true), 'signOut', mode);
    }
  } finally { await supabase.close(); }
  // Renewing the sign-in with no signal fails the same way.
  assert.equal(afterProfileFailure(new AuthRetryableFetchError('Failed to fetch', 0), false), 'offline');
  assert.equal(afterProfileFailure(new errors.TranslatedError(translations.it.login.profileMissing), false), 'signOut');
});

test('signing out with no signal deletes the saved sign-in, so the app must not do it', async () => {
  const saved = new Map();
  const storage = {getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => { saved.set(key, value); }, removeItem: (key) => { saved.delete(key); }};
  const now = Math.floor(Date.now() / 1000);
  const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const accessToken = `${part({alg: 'HS256', typ: 'JWT'})}.${part({sub: workerId, role: 'authenticated', aud: 'authenticated', exp: now + 3600, iat: now, session_id: 'test-session'})}.test-signature`;
  saved.set('test-auth', JSON.stringify({
    access_token: accessToken, refresh_token: 'test-refresh', token_type: 'bearer', expires_in: 3600, expires_at: now + 3600,
    user: {id: workerId, aud: 'authenticated', role: 'authenticated', email: 'operaio@example.test', app_metadata: {}, user_metadata: {}, created_at: '2026-12-01T08:00:00Z'},
  }));
  const supabase = await fakeSupabase(() => 'drop');
  const client = createClient(supabase.url, 'test-anon-key', {auth: {storage, storageKey: 'test-auth', persistSession: true, autoRefreshToken: false, detectSessionInUrl: false}});
  try {
    const {data} = await client.auth.getSession();
    assert.equal(data.session?.user.id, workerId, 'the saved sign-in opens without the network');
    const {error} = await client.auth.signOut({scope: 'local'});
    assert.ok(error, 'Supabase could not tell the server');
    assert.equal(afterProfileFailure(error, false), 'offline');
    assert.equal(saved.has('test-auth'), false, 'yet the saved sign-in is gone');
  } finally { await supabase.close(); }
});

test('the sign-in code asks the rule before signing anyone out', () => {
  const context = fs.readFileSync('src/context/AuthContext.tsx', 'utf8');
  // Opening the app, signing in and refreshing the profile all ask afterProfileFailure.
  assert.equal(context.match(/afterProfileFailure\(e, shownUserId\.current === /g)?.length, 3);
  const signOuts = [...context.matchAll(/supabase\.auth\.signOut\(\{scope: "local"\}\)/g)];
  assert.equal(signOuts.length, 3);
  for (const {index} of signOuts) {
    assert.match(context.slice(Math.max(0, index - 160), index), /next === "(signOut|offline)"/, 'every sign-out after a failed profile load needs a "signOut" decision');
  }
  // The start-up event repeats getSession() without its reason, so it can't undo "no connection".
  assert.match(context, /if \(event === "INITIAL_SESSION"\) return;/);
  // No signal while renewing the saved sign-in shows the no-connection screen.
  assert.match(context, /if \(isConnectionError\(sessionError\)\) \{[^}]*setOffline\(true\);/);
  // Refreshing the profile with no signal keeps whoever is on screen.
  const noSignal = context.match(/if \(identityError && isConnectionError\(identityError\)\) \{([^}]*)throw identityError;\s*\}/);
  assert.ok(noSignal, 'refreshProfile handles no signal on its own');
  assert.doesNotMatch(noSignal[1], /setUser\(null\)/);
});

test('the sign-in screen offers to try again instead of asking for the password', () => {
  const login = fs.readFileSync('src/app/login.tsx', 'utf8');
  assert.match(login, /if \(offline\) return <OfflineNotice\/>;/);
  assert.ok(login.indexOf('if (offline) return') < login.indexOf('if (loading && !email'), 'the notice stays up while trying again');
  assert.match(login, /onPress=\{retry\}/);
  // It keeps trying on its own, for a weak signal and when the network comes back.
  assert.match(login, /setInterval\(quietly,30000\)/);
  assert.match(login, /window\.addEventListener\("online",quietly\)/);
  assert.match(login, /await signOut\("local"\)/);
  // Its messages are translated when shown, so they follow a language switch.
  assert.match(login, /\{cantSwitch&&<Text accessibilityRole="alert" style=\{styles\.error\}>\{t\("login\.otherAccountOffline"\)\}/);
  assert.doesNotMatch(login.slice(login.indexOf("function OfflineNotice")), /set[A-Z]\w*\(t\(/);
});

test('the no-connection screen is worded in both languages', () => {
  for (const key of ['offlineTitle', 'offlineBody', 'stillOffline', 'retrying', 'otherAccount', 'otherAccountOffline']) {
    const it = translations.it.login[key], en = translations.en.login[key];
    assert.ok(it && en && it !== en, key);
  }
  assert.equal(translations.it.live.retry, 'Riprova');
  assert.equal(translations.en.live.retry, 'Try again');
});
