const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validateReleaseEnvironment } = require('../scripts/release-check.cjs');
const good = {
  EXPO_PUBLIC_SUPABASE_URL: 'https://test-project.supabase.co',
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_only_fake_key',
  EXPO_PUBLIC_DEMO_MODE: 'false',
  EXPO_PUBLIC_PRIVACY_URL: 'https://otti-impianti.expo.app/privacy',
  EXPO_PUBLIC_SUPPORT_URL: 'https://otti-impianti.expo.app/support',
  EXPO_PUBLIC_ACCOUNT_REQUEST_URL: 'https://otti-impianti.expo.app/account-request',
  // Made-up company details: the real ones live only in the Expo environment.
  EXPO_PUBLIC_LEGAL_COMPANY: 'Azienda di Prova',
  EXPO_PUBLIC_LEGAL_ADDRESS: 'Via di Prova 1, 00100 Roma',
  EXPO_PUBLIC_PRIVACY_EMAIL: 'privacy@azienda.invalid',
  EXPO_PUBLIC_LEGAL_VAT: '12345678901',
};
test('release guard rejects missing backend instead of shipping demo mode', () => {
  assert.throws(() => validateReleaseEnvironment({}), /Release configuration incomplete/);
  assert.throws(() => validateReleaseEnvironment({ ...good, EXPO_PUBLIC_DEMO_MODE: 'true' }), /DEMO_MODE/);
});
test('release guard rejects privileged keys without printing them', () => {
  for (const key of ['sb_secret_do_not_print_me', 'x.' + Buffer.from(JSON.stringify({ role: 'service_role' })).toString('base64url') + '.x']) {
    try { validateReleaseEnvironment({ ...good, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key }); assert.fail('accepted privileged key'); }
    catch (error) { assert.match(error.message, /publishable\/anon/); assert.ok(!error.message.includes(key)); }
  }
});
test('release guard permits public credentials and refuses insecure policy links', () => {
  assert.doesNotThrow(() => validateReleaseEnvironment(good));
  assert.throws(() => validateReleaseEnvironment({ ...good, EXPO_PUBLIC_PRIVACY_URL: 'http://localhost/privacy' }), /PRIVACY_URL/);
});
test('release guard rejects server secrets in any public variable', () => {
  const env = {
    EXPO_PUBLIC_SUPABASE_URL: 'https://production.supabase.co',
    EXPO_PUBLIC_PRIVACY_URL: 'https://otti-impianti.expo.app/privacy',
    EXPO_PUBLIC_SUPPORT_URL: 'https://otti-impianti.expo.app/support',
    EXPO_PUBLIC_ACCOUNT_REQUEST_URL: 'https://otti-impianti.expo.app/account-request',
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_abcdefghijklmnopqrstuvwxyz',
    EXPO_PUBLIC_DEMO_MODE: 'false',
    EXPO_PUBLIC_EXTRA: 'sb_secret_hidden-server-key',
    EXPO_PUBLIC_LEGAL_COMPANY: 'Azienda di Prova', EXPO_PUBLIC_LEGAL_ADDRESS: 'Via di Prova 1, 00100 Roma',
    EXPO_PUBLIC_PRIVACY_EMAIL: 'privacy@azienda.invalid', EXPO_PUBLIC_LEGAL_VAT: '12345678901',
  };
  assert.throws(()=>validateReleaseEnvironment(env), /server credential/);
});

test('release guard can use the built-in legal pages on a real app origin', () => {
  const { EXPO_PUBLIC_PRIVACY_URL, EXPO_PUBLIC_SUPPORT_URL, EXPO_PUBLIC_ACCOUNT_REQUEST_URL, ...base } = good;
  assert.doesNotThrow(() => validateReleaseEnvironment({ ...base, EXPO_PUBLIC_APP_URL: 'https://otti-impianti.expo.app' }));
  assert.throws(() => validateReleaseEnvironment({ ...base, EXPO_PUBLIC_APP_URL: 'http://localhost:8081' }), /PRIVACY_URL/);
  assert.throws(() => validateReleaseEnvironment({ ...base, EXPO_PUBLIC_APP_URL: 'https://otti-impianti.expo.app', EXPO_PUBLIC_PRIVACY_URL: 'http://localhost/privacy' }), /PRIVACY_URL/);
});

test('release guard requires the company details shown on the legal pages', () => {
  for (const name of ['EXPO_PUBLIC_LEGAL_COMPANY', 'EXPO_PUBLIC_LEGAL_ADDRESS', 'EXPO_PUBLIC_PRIVACY_EMAIL', 'EXPO_PUBLIC_LEGAL_VAT']) {
    const { [name]: _removed, ...withoutIt } = good;
    assert.throws(() => validateReleaseEnvironment(withoutIt), new RegExp(name), name);
  }
  assert.throws(() => validateReleaseEnvironment({ ...good, EXPO_PUBLIC_PRIVACY_EMAIL: 'privacy@example.com' }), /PRIVACY_EMAIL/);
  assert.throws(() => validateReleaseEnvironment({ ...good, EXPO_PUBLIC_LEGAL_VAT: '[VAT number]' }), /LEGAL_VAT/);
});

test('the legal pages read every company detail from the Expo environment', () => {
  const source = require('node:fs').readFileSync('src/lib/legal.ts', 'utf8');
  const fields = /export const legal = \{([\s\S]*?)\};/.exec(source)[1];
  for (const [field, name] of [['company', 'LEGAL_COMPANY'], ['address', 'LEGAL_ADDRESS'], ['email', 'PRIVACY_EMAIL'], ['vat', 'LEGAL_VAT']]) {
    assert.match(fields, new RegExp(`${field}: process\\.env\\.EXPO_PUBLIC_${name} \\|\\| "`), field);
  }
  // Placeholders only: no email address other than the reserved example domain, no VAT number.
  assert.deepEqual(fields.match(/[\w.+-]+@[\w-]+\.[\w.]+/g), ['privacy@example.com']);
  assert.doesNotMatch(fields, /\d{11}/);
});
