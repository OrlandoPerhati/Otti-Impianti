const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");
const path = require("node:path");
const source = ts.transpileModule(fs.readFileSync(path.join(__dirname,
  "../supabase/functions/delete-worker/index.ts"), "utf8"), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;
const workerId = "00000000-0000-4000-8000-000000000002";
function endpoint(options = {}) {
  const calls = [];
  let handler;
  let selects = 0;
  const db = {
    auth: {
      getUser: async () => ({data: {user: options.unauthenticated ? null : {id: "admin"}}, error: null}),
      admin: {deleteUser: async (...args) => {
        calls.push(args);
        return {error: options.failDelete ? new Error("API unavailable") : null};
      }},
    },
    from() {
      const q = { select() { return q; }, eq() { return q; }, async single() {
        selects++;
        return {data: selects === 1
          ? {role: options.workerCaller ? "worker" : "admin", active: true}
          : {account_deleted_at: options.unconfirmed ? null : "2026-11-07"}, error: null};
      }};
      return q;
    },
    rpc: async () => ({data: !options.alreadyDeleted, error: null}),
  };
  vm.runInNewContext(source, {
    exports: {}, require: () => ({createClient: () => db}),
    Deno: {env: {get: () => "configured"}, serve: fn => {handler = fn;}},
    Response,
  });
  return { calls, run: () => handler(new Request("https://example.test", {
    method: "POST", headers: {Authorization: "Bearer test", "Content-Type": "application/json"},
    body: JSON.stringify({workerId}),
  })) };
}
test("delete-worker only permits an authenticated administrator", async () => {
  for (const options of [{unauthenticated: true}, {workerCaller: true}]) {
    const endpointMock = endpoint(options);
    assert.ok([401,403].includes((await endpointMock.run()).status));
    assert.equal(endpointMock.calls.length, 0);
  }
});
test("delete-worker preserves referenced identity and confirms completion", async () => {
  const endpointMock = endpoint();
  assert.equal((await endpointMock.run()).status, 200);
  assert.deepEqual(endpointMock.calls, [[workerId, true]]);
});
test("delete-worker retries completed requests without deleting twice", async () => {
  const endpointMock = endpoint({alreadyDeleted: true});
  assert.equal((await endpointMock.run()).status, 200);
  assert.equal(endpointMock.calls.length, 0);
});
test("delete-worker does not report success after API or confirmation failure", async () => {
  for (const options of [{failDelete: true}, {unconfirmed: true}]) {
    const endpointMock = endpoint(options);
    const response = await endpointMock.run();
    assert.equal(response.status, 500);
    assert.equal((await response.json()).pending, true);
  }
});
