const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), http = require('node:http'), ts = require('typescript');
const {AuthApiError, AuthRetryableFetchError, AuthSessionMissingError} = require('@supabase/auth-js');
const {StorageApiError, StorageUnknownError} = require('@supabase/storage-js');
const {FunctionsFetchError, FunctionsHttpError, FunctionsRelayError} = require('@supabase/functions-js');
const {createClient} = require('@supabase/supabase-js');

const compile = (file) => ts.transpileModule(fs.readFileSync(file, 'utf8'), {compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS}}).outputText;
const auth = {}; vm.runInNewContext(compile('src/lib/authErrors.ts'), {exports: auth});
const lib = {}; vm.runInNewContext(compile('src/lib/errorMessages.ts'), {exports: lib, require: (id) => id === './authErrors' ? auth : require(id)});
const i18n = {}; vm.runInNewContext(compile('src/i18n.ts'), {exports: i18n});
const {errorMeaning, errorMessage, isConnectionError, TranslatedError} = lib, {translations} = i18n;
const t = (language) => (key) => {
  const value = key.split('.').reduce((node, part) => node?.[part], translations[language]);
  return typeof value === 'string' ? value : key;
};
const it = t('it'), en = t('en');
const keyOf = (error) => errorMeaning(error)?.key ?? null;
const translatedInBoth = (key) => it(key) !== key && en(key) !== key;
const files = (dir, pattern) => fs.readdirSync(dir, {recursive: true}).map(String).filter((f) => pattern.test(f)).map((f) => path.join(dir, f));

test('every message our database can raise has Italian and English text', () => {
  let raises = 0, parsed = 0;
  for (const file of files('supabase', /^\d+_.*\.sql$/)) {
    const sql = fs.readFileSync(file, 'utf8');
    raises += (sql.match(/raise\s+exception/gi) || []).length;
    for (const [, quoted] of sql.matchAll(/raise\s+exception\s+'((?:[^']|'')*)'/gi)) {
      parsed++;
      const message = quoted.replaceAll("''", "'").replaceAll('%', '7');
      const key = keyOf({code: 'P0001', message, details: null, hint: null});
      assert.ok(key, `${file}: no translation for "${message}"`);
      assert.ok(translatedInBoth(key), `${file}: ${key} is missing a translation`);
    }
  }
  // A new kind of raise (format(), USING MESSAGE) must be added to this test.
  assert.equal(parsed, raises, 'some raise exception statements were not read');
  assert.ok(parsed > 50);
});

test('every error the server functions send has Italian and English text', () => {
  const fallbackIsFine = new Set(['Could not create worker']);
  for (const name of ['create-worker', 'delete-worker', 'update-account-email']) {
    const source = fs.readFileSync(`supabase/functions/${name}/index.ts`, 'utf8');
    const messages = [...source.matchAll(/(?:error:\s*|new Error\(\s*)"([^"]+)"/g)].map((m) => m[1]);
    assert.ok(messages.length > 3, name);
    for (const message of messages.filter((m) => !fallbackIsFine.has(m))) {
      const key = keyOf({message});
      assert.ok(key && translatedInBoth(key), `${name}: no translation for "${message}"`);
    }
  }
  const id = '123e4567-e89b-12d3-a456-426614174000';
  const partial = new Error(`Account setup failed. Account ${id} needs administrator cleanup before retrying.`);
  assert.equal(errorMessage(partial, it, 'x'), `L’account è stato creato solo in parte. L’account ${id} va sistemato prima di riprovare.`);
  // Supabase Auth's own words when create-worker cannot make the account.
  assert.equal(keyOf(new Error('A user with this email address has already been registered')), 'errors.emailTaken');
  assert.equal(keyOf(new Error('Password should be at least 8 characters.')), 'authErrors.weak_password');
  assert.equal(keyOf(new Error('Unable to validate email address: invalid format')), 'errors.invalidEmail');
});

test('English messages the app throws itself are translated', () => {
  for (const file of ['accountProfiles', 'accountEmail', 'admin', 'adminWorkers', 'chunkedSessionStorage'].map((n) => `src/lib/${n}.ts`)) {
    const source = fs.readFileSync(file, 'utf8');
    const messages = [...source.matchAll(/new Error\(\s*(?:[\w?.]+\s*\|\|\s*)?(["'])([^"']+)\1\s*\)/g)].map((m) => m[2]);
    assert.ok(messages.length, file);
    for (const message of messages) {
      const key = keyOf(new Error(message));
      assert.ok(key && translatedInBoth(key), `${file}: no translation for "${message}"`);
    }
  }
});

test('library errors are worded by what went wrong', () => {
  const cases = [
    [new AuthRetryableFetchError('Failed to fetch', 0), 'authErrors.network'],
    [new AuthRetryableFetchError('Bad Gateway', 502), 'errors.server'],
    [new AuthSessionMissingError(), 'authErrors.session'],
    [new AuthApiError('User already registered', 422, 'user_already_exists'), 'errors.emailTaken'],
    [new AuthApiError('A user with this email address has already been registered', 422, 'email_exists'), 'errors.emailTaken'],
    [new AuthApiError('Unable to validate email address: invalid format', 400, 'email_address_invalid'), 'errors.invalidEmail'],
    [new AuthApiError('Email rate limit exceeded', 429, 'over_email_send_rate_limit'), 'authErrors.rate_limit'],
    [new FunctionsFetchError({}), 'authErrors.network'],
    [new FunctionsRelayError({}), 'errors.server'],
    [new StorageApiError('The object exceeded the maximum allowed size', 413, '413'), 'errors.photoTooLarge'],
    [new StorageApiError('mime type image/heic is not supported', 415, '415'), 'errors.photoType'],
    [new StorageApiError('new row violates row-level security policy', 403, '403'), 'errors.permission'],
    [new StorageApiError('jwt expired', 400, 'InvalidJWT'), 'authErrors.session'],
    [new StorageUnknownError('Load failed', new TypeError('Load failed')), 'authErrors.network'],
    // The database library's own error objects (plain objects, not Error).
    [{message: 'TypeError: Load failed', details: '', hint: '', code: ''}, 'authErrors.network'],
    [{message: 'TypeError: Failed to fetch', details: '', hint: '', code: ''}, 'authErrors.network'],
    [{code: '42501', message: 'new row violates row-level security policy for table "job_sites"'}, 'errors.permission'],
    [{code: '23505', message: 'duplicate key value violates unique constraint "inventory_items_sku_key"', details: 'Key (sku)=(CAV-1) already exists.'}, 'errors.skuTaken'],
    [{code: '23505', message: 'duplicate key value violates unique constraint "job_assignments_pkey"'}, 'errors.duplicate'],
    [{code: '23503', message: 'update or delete on table "job_sites" violates foreign key constraint'}, 'errors.linked'],
    [{code: '22001', message: 'value too long for type character varying(120)'}, 'errors.tooLong'],
    [{code: '22P02', message: 'invalid input syntax for type uuid: "x"'}, 'errors.invalidData'],
    [{code: 'PGRST116', message: 'Cannot coerce the result to a single JSON object'}, 'errors.notFound'],
    [{code: 'PGRST303', message: 'JWT expired'}, 'authErrors.session'],
    [{code: 'PGRST002', message: 'Could not query the database for the schema cache. Retrying.'}, 'errors.server'],
    [{code: '57014', message: 'canceling statement due to statement timeout'}, 'errors.server'],
    // What browsers and the phone app say with no signal.
    [new TypeError('Failed to fetch'), 'authErrors.network'],
    [new TypeError('Load failed'), 'authErrors.network'],
    [new TypeError('NetworkError when attempting to fetch resource.'), 'authErrors.network'],
    [new TypeError('Network request failed'), 'authErrors.network'],
    ['Load failed', 'authErrors.network'],
  ];
  for (const [error, key] of cases) assert.equal(keyOf(error), key, `${error?.name || ''} ${error?.code || ''} ${error?.message ?? error}`);
  for (const value of [new FunctionsHttpError({}), {code: 'P0001', message: 'Something new'}, new Error('Reload failed'), new Error('Download failed'),
    {message: 'constructor'}, {message: 'toString'}, {code: 'constructor'}, {code: 42}, null, undefined, 42, {}]) {
    assert.equal(keyOf(value), null, String(value?.message ?? value?.code ?? value));
  }
  assert.equal(isConnectionError(new TypeError('Load failed')), true);
  assert.equal(isConnectionError(new FunctionsRelayError({})), true);
  assert.equal(isConnectionError({code: 'P0001', message: 'Report not found'}), false);
  assert.equal(isConnectionError(null), false);
});

test('screens get the app language, their own fallback, or text that is already translated', () => {
  const overlap = {code: 'P0001', message: 'These hours overlap another entry for this day'};
  assert.equal(errorMessage(overlap, it, 'x'), 'Questi orari si sovrappongono a un’altra attività dello stesso giorno.');
  assert.equal(errorMessage(overlap, en, 'x'), 'These hours overlap another entry on the same day.');
  const stock = {code: 'P0001', message: 'Insufficient stock for Cavo 3x2,5: available 2, requested 5'};
  assert.equal(errorMessage(stock, it, 'x'), 'Scorte insufficienti per Cavo 3x2,5: disponibili 2, richiesti 5.');
  assert.equal(errorMessage(new TypeError('Load failed'), it, 'x'), translations.it.authErrors.network);
  assert.equal(errorMessage(new Error('Something odd'), it, 'Salvataggio non riuscito.'), 'Salvataggio non riuscito.');
  assert.equal(errorMessage(null, it, 'Impossibile caricare i dati'), 'Impossibile caricare i dati');
  assert.equal(errorMessage(new TranslatedError('Controlla data, orari e pausa.'), it, 'x'), 'Controlla data, orari e pausa.');
  // A key with no text yet falls back instead of showing the key.
  assert.equal(errorMessage(overlap, (key) => key, 'fallback'), 'fallback');
});

test('the real Supabase client errors come out in Italian', async () => {
  const server = http.createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      const send = (status, body) => { res.writeHead(status, {'Content-Type': 'application/json'}); res.end(JSON.stringify(body)); };
      if (req.url.startsWith('/rest/v1/rpc/save_work_entry')) return send(400, {code: 'P0001', details: null, hint: null, message: 'These hours overlap another entry for this day'});
      if (req.url.startsWith('/rest/v1/job_sites')) return send(401, {code: 'PGRST303', details: null, hint: null, message: 'JWT expired'});
      if (req.url.startsWith('/storage/v1/object/report-photos/')) return send(413, {statusCode: '413', error: 'Payload too large', message: 'The object exceeded the maximum allowed size'});
      send(404, {});
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  const options = {auth: {persistSession: false, autoRefreshToken: false, detectSessionInUrl: false}};
  const client = createClient(url, 'test-anon-key', options);
  try {
    const saved = await client.rpc('save_work_entry', {p_entry: {}});
    assert.equal(errorMessage(saved.error, it, 'x'), translations.it.errors.hoursOverlap);
    const sites = await client.from('job_sites').select('id');
    assert.equal(errorMessage(sites.error, it, 'x'), translations.it.authErrors.session);
    const photo = await client.storage.from('report-photos').upload('w/r/after-1.jpg', new Uint8Array([1, 2, 3]), {contentType: 'image/jpeg'});
    assert.equal(errorMessage(photo.error, it, 'x'), translations.it.errors.photoTooLarge);
  } finally { await new Promise((resolve) => server.close(resolve)); }
  // The server is gone: requests fail the way they do with no signal.
  const offline = await client.rpc('save_work_entry', {p_entry: {}});
  assert.equal(errorMessage(offline.error, it, 'x'), translations.it.authErrors.network);
  const offlinePhoto = await client.storage.from('report-photos').upload('w/r/after-2.jpg', new Uint8Array([1]), {contentType: 'image/jpeg'});
  assert.equal(errorMessage(offlinePhoto.error, it, 'x'), translations.it.authErrors.network);
});

test('every error text exists in both languages with the same placeholders', () => {
  const source = fs.readFileSync('src/lib/errorMessages.ts', 'utf8');
  const used = new Set([...source.matchAll(/"((?:errors|authErrors)\.[A-Za-z_]+)"/g)].map((m) => m[1]));
  for (const key of used) assert.ok(translatedInBoth(key), `missing text for ${key}`);
  assert.deepEqual(Object.keys(translations.it.errors).sort(), Object.keys(translations.en.errors).sort());
  for (const key of Object.keys(translations.en.errors)) {
    const holes = (text) => (text.match(/\{\w+\}/g) || []).sort().join();
    assert.equal(holes(translations.it.errors[key]), holes(translations.en.errors[key]), key);
    assert.notEqual(translations.it.errors[key], translations.en.errors[key], key);
  }
});

test('screens never show an error’s own text', () => {
  const screens = ['src/app', 'src/components', 'src/context', 'src/hooks'].flatMap((dir) => files(dir, /\.tsx?$/));
  for (const file of screens) {
    const source = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(source, /\b(e|err|error|authError|sessionError|identityError|profileError)\??\.message\b/, file);
    assert.doesNotMatch(source, /readableSupabaseError|String\((e|err|error)\)/, file);
  }
  assert.doesNotMatch(fs.readFileSync('src/lib/data.ts', 'utf8'), /readableSupabaseError/);
  // Photo failures keep the original problem so the report screen can word it.
  assert.match(fs.readFileSync('src/lib/photos.ts', 'utf8'), /failures\.push\(\{ photo, error: e \}\)/);
  assert.match(fs.readFileSync('src/components/WorkEntryEditor.tsx', 'utf8'), /errorMessage\(failures\[0\]\.error, t, t\("errors\.photoUpload"\)\)/);
  // No signal while loading the profile is reported as no signal, not as a missing profile.
  assert.match(fs.readFileSync('src/context/AuthContext.tsx', 'utf8'), /if \(profileError && isConnectionError\(profileError\)\) throw profileError;/);
});
