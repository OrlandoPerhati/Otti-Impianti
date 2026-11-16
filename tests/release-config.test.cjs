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
  };
  assert.throws(()=>validateReleaseEnvironment(env), /server credential/);
});

test('release guard can use the built-in legal pages on a real app origin', () => {
  const { EXPO_PUBLIC_PRIVACY_URL, EXPO_PUBLIC_SUPPORT_URL, EXPO_PUBLIC_ACCOUNT_REQUEST_URL, ...base } = good;
  assert.doesNotThrow(() => validateReleaseEnvironment({ ...base, EXPO_PUBLIC_APP_URL: 'https://otti-impianti.expo.app' }));
  assert.throws(() => validateReleaseEnvironment({ ...base, EXPO_PUBLIC_APP_URL: 'http://localhost:8081' }), /PRIVACY_URL/);
  assert.throws(() => validateReleaseEnvironment({ ...base, EXPO_PUBLIC_APP_URL: 'https://otti-impianti.expo.app', EXPO_PUBLIC_PRIVACY_URL: 'http://localhost/privacy' }), /PRIVACY_URL/);
});
