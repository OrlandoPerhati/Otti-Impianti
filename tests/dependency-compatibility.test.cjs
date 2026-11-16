const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const query = require('query-string');

test('router query values round-trip Unicode, arrays and URL characters', () => {
  const input = { name: 'Impianto città ë', site: 'A/B & C', repeated: ['uno', 'due'], blank: '', flag: null };
  assert.deepEqual({ ...query.parse(query.stringify(input)) }, input);
});
test('malformed percent-encoded query remains responsive', { timeout: 2000 }, () => {
  const input = '%FF'.repeat(20000) + '%C3%A8';
  const start = performance.now();
  assert.equal(query.parse('q=' + input).q, '%FF'.repeat(20000) + 'è');
  assert.ok(performance.now() - start < 1500);
});
test('xcode still generates valid project IDs using patched UUID', () => {
  const xcode = require('xcode');
  const project = xcode.project('unused.pbxproj');
  project.hash = { project: { objects: {} } };
  const a = project.generateUuid();
  assert.match(a, /^[A-F0-9]{24}$/);
  assert.notEqual(project.generateUuid(), a);
});
test('ngrok retains the UUID v4 API without opening a tunnel', () => {
  const ngrokRequire = createRequire(require.resolve('@expo/ngrok'));
  const uuid = ngrokRequire('uuid');
  assert.equal(ngrokRequire('uuid/package.json').version, '11.1.1');
  assert.equal(uuid.validate(uuid.v4()), true);
  assert.equal(typeof require('@expo/ngrok').connect, 'function');
});
test('decoder handles many distinct malformed runs in linear time', {timeout: 2000}, () => {
  const decode = require('decode-uri-component');
  let payload = '';
  for (let i=0;i<8000;i++) payload += '%' + Math.floor(i/256).toString(16).padStart(2,'0') + '%' + (i%256).toString(16).padStart(2,'0') + 'x';
  payload += '%zz';
  const start=performance.now();
  assert.ok(decode(payload).endsWith('%zz'));
  assert.ok(performance.now()-start<1000);
});
test('Expo fingerprint uses patched Minimatch with glob and negation support', () => {
  const fingerprintRequire = createRequire(require.resolve('@expo/fingerprint'));
  const {Minimatch} = fingerprintRequire('minimatch');
  assert.equal(new Minimatch('src/**/*.tsx').match('src/app/dashboard.tsx'),true);
  assert.equal(new Minimatch('!node_modules/**').match('src/app.tsx'),true);
  assert.equal(new Minimatch('!node_modules/**').match('node_modules/package/index.js'),false);
});
