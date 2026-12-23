const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const code = ts.transpileModule(fs.readFileSync('src/lib/photos.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
}).outputText;
function setup({ upload, register, remove } = {}) {
  const calls = { uploaded: [], registered: [], removed: [] };
  const exports = {};
  const supabase = {
    storage: { from: () => ({
      upload: async (path) => { calls.uploaded.push(path); return upload ? upload(path) : { error: null }; },
      remove: async (paths) => { calls.removed.push(...paths); return remove ? remove(paths) : { error: null }; }
    }) },
    rpc: async (_, args) => { calls.registered.push(args); return register ? register(args) : { error: null }; }
  };
  vm.runInNewContext(code, { exports, require: () => ({ supabase, smallerPhoto: async () => null }),
    fetch: async () => ({ arrayBuffer: async () => new ArrayBuffer(1) }), Date, Math, Error });
  return { run: exports.uploadReportPhotos, calls };
}
const photos = [{ uri: 'one.jpg', phase: 'after' }, { uri: 'two.jpg', phase: 'after' }];
const input = { workerId: 'worker', reportId: 'report', photos };
test('successful uploads leave no retry photos', async () => {
  const { run, calls } = setup();
  assert.equal((await run(input)).length, 0);
  assert.equal(calls.registered.length, 2);
});
test('retry uploads only the failed photo to the same report', async () => {
  let attempt = 0;
  const { run, calls } = setup({ upload: () => ({ error: ++attempt === 1 ? new Error('offline') : null }) });
  const failures = await run(input);
  assert.equal(failures.length, 1);
  assert.equal(failures[0].photo, photos[0]);
  assert.equal((await run({ ...input, photos: failures.map(f => f.photo) })).length, 0);
  assert.equal(calls.uploaded.length, 3);
  assert.equal(calls.registered.length, 2);
  assert.ok(calls.registered.every(r => r.p_report_id === 'report'));
});
test('registration failure cleans up the uploaded object and retains the photo', async () => {
  const { run, calls } = setup({ register: () => ({ error: new Error('registration failed') }) });
  const failures = await run({ ...input, photos: photos.slice(0, 1) });
  assert.equal(failures[0].photo, photos[0]);
  assert.equal(calls.removed[0], calls.uploaded[0]);
});
test('cleanup failure does not discard failed photos or stop later uploads', async () => {
  let count = 0;
  const { run, calls } = setup({ register: () => ({ error: ++count === 1 ? new Error('registration failed') : null }), remove: () => { throw new Error('offline'); } });
  const failures = await run(input);
  assert.equal(failures.length, 1);
  assert.equal(failures[0].photo, photos[0]);
  assert.equal(calls.uploaded.length, 2);
});
