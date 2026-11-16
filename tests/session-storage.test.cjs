const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");
const exportsObject = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync("src/lib/chunkedSessionStorage.ts","utf8"), {
  compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},
}).outputText, {exports:exportsObject});
function setup() {
  const protectedValues = new Map(), legacyValues = new Map();
  let generation = 0, failKey;
  const adapter = exportsObject.createChunkedSessionStorage({
    getItemAsync: async key => protectedValues.get(key) ?? null,
    setItemAsync: async (key,value) => {if(key===failKey) throw new Error("write failed"); protectedValues.set(key,value);},
    deleteItemAsync: async key => {protectedValues.delete(key);},
  }, {getItem:key=>legacyValues.get(key)??null,removeItem:key=>legacyValues.delete(key)}, ()=>"revision-"+(++generation));
  return {adapter,protectedValues,legacyValues,fail:key=>{failKey=key;}};
}
test("native sessions migrate out of legacy SQLite storage and preserve Unicode", async ()=>{
  const {adapter,protectedValues,legacyValues}=setup();
  const token="a".repeat(449)+"😀"+"ë".repeat(3000);
  legacyValues.set("session",token);
  assert.equal(await adapter.getItem("session"),token);
  assert.equal(legacyValues.has("session"),false);
  assert.ok(protectedValues.size>2);
  assert.equal(await adapter.getItem("session"),token);
  await adapter.removeItem("session");
  assert.equal(protectedValues.size,0);
});
test("interrupted writes preserve the previous committed native session", async ()=>{
  const {adapter,protectedValues,fail}=setup();
  await adapter.setItem("session","existing");
  fail("session-revision-2-1");
  await assert.rejects(adapter.setItem("session","x".repeat(1000)),/write failed/);
  assert.equal(await adapter.getItem("session"),"existing");
  assert.equal(protectedValues.size,2);
});
test("concurrent native session writes and removals are serialized", async ()=>{
  const {adapter,protectedValues}=setup();
  await Promise.all([adapter.setItem("session","first"),adapter.setItem("session","second"),adapter.removeItem("session")]);
  assert.equal(await adapter.getItem("session"),null);
  assert.equal(protectedValues.size,0);
});
