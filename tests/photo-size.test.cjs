const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm'), ts = require('typescript');
const compile = (file) => ts.transpileModule(fs.readFileSync(file, 'utf8'), {compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS}}).outputText;

// A browser with one photo of the given size. `result` is the size of the JPEG it makes.
function browser({width, height, result, os = 'web', broken = false, noCanvas = false}) {
  const drawn = {};
  const canvas = {
    getContext: () => noCanvas ? null : {fillRect: () => { drawn.background = true; }, drawImage: (_image, _x, _y, w, h) => { assert.ok(drawn.background, 'white goes under the photo first'); drawn.size = [w, h]; }},
    toBlob: (done, type, quality) => { drawn.type = type; drawn.quality = quality; done(result === null ? null : {size: result, arrayBuffer: async () => new ArrayBuffer(result)}); },
  };
  class Image {
    naturalWidth = width; naturalHeight = height;
    set src(value) { drawn.source = value; queueMicrotask(() => broken ? this.onerror(new Error('cannot open')) : this.onload()); }
  }
  const exports = {};
  vm.runInNewContext(compile('src/lib/photoSize.ts'), {exports, require: () => ({Platform: {OS: os}}), Image, document: {createElement: () => canvas}});
  return {smallerPhoto: exports.smallerPhoto, drawn, canvas};
}

test('a phone photo is made smaller before it is sent', async () => {
  const {smallerPhoto, drawn, canvas} = browser({width: 4032, height: 3024, result: 600_000});
  const copy = await smallerPhoto('blob:photo', 4_200_000);
  assert.equal(copy.size, 600_000);
  assert.deepEqual(drawn.size, [2000, 1500], 'same shape, longest side 2000');
  assert.equal(drawn.type, 'image/jpeg');
  assert.equal(canvas.width, 0, 'the memory is given back');
  const portrait = browser({width: 3024, height: 4032, result: 600_000});
  await portrait.smallerPhoto('blob:photo', 4_200_000);
  assert.deepEqual(portrait.drawn.size, [1500, 2000]);
  // A heavy file with few pixels is compressed, never enlarged.
  const small = browser({width: 1200, height: 900, result: 300_000});
  await small.smallerPhoto('blob:photo', 3_000_000);
  assert.deepEqual(small.drawn.size, [1200, 900]);
});

test('the original photo is sent whenever a smaller copy is not better', async () => {
  const none = async (options, size = 4_000_000) => (await browser({width: 4000, height: 3000, result: 600_000, ...options}).smallerPhoto('blob:photo', size));
  assert.equal(await none({}, 400_000), null, 'already small');
  assert.equal(await none({result: 4_100_000}), null, 'the copy came out bigger');
  assert.equal(await none({result: null}), null, 'the browser could not make a copy');
  assert.equal(await none({broken: true}), null, 'the browser can not open this file');
  assert.equal(await none({noCanvas: true}), null, 'no canvas');
  assert.equal(await none({os: 'ios'}), null, 'the phone app compresses photos itself');
});

test('the smaller copy is what gets uploaded, as a JPEG', async () => {
  const uploads = [];
  const supabase = {
    storage: {from: () => ({upload: async (path, body, options) => { uploads.push({path, size: body.byteLength, type: options.contentType}); return {error: null}; }})},
    rpc: async () => ({error: null}),
  };
  const run = async (smaller) => {
    const exports = {};
    vm.runInNewContext(compile('src/lib/photos.ts'), {exports, require: () => ({supabase, smallerPhoto: async (_uri, size) => { assert.equal(size, 4_000_000); return smaller; }}), fetch: async () => ({arrayBuffer: async () => new ArrayBuffer(4_000_000)})});
    const failures = await exports.uploadReportPhotos({workerId: 'w', reportId: 'r', photos: [{uri: 'blob:x', mimeType: 'image/png', fileName: 'foto.png', phase: 'after'}]});
    assert.equal(failures.length, 0);
    return uploads.pop();
  };
  const small = await run({size: 500_000, arrayBuffer: async () => new ArrayBuffer(500_000)});
  assert.equal(small.size, 500_000);
  assert.equal(small.type, 'image/jpeg');
  assert.match(small.path, /\.jpg$/);
  const original = await run(null);
  assert.equal(original.size, 4_000_000);
  assert.equal(original.type, 'image/png');
  assert.match(original.path, /\.png$/);
});

// 23 Dec 2026: the job site page asked for a link to every photo before showing anything,
// so one missing photo kept the whole page from opening.
test('the job site page opens without waiting for its photos', () => {
  assert.doesNotMatch(fs.readFileSync('src/lib/data.ts', 'utf8'), /signedReportPhotoUrl/);
  const photo = fs.readFileSync('src/components/ReportPhoto.tsx', 'utf8');
  assert.match(photo, /if \(uri \|\| !storagePath \|\| !near\) return;/);
  assert.match(photo, /\.catch\(\(\) => \{ if \(!cancelled\) setMissing\(true\); \}\)/);
});
