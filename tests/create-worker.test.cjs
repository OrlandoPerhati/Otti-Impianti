const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");
const source = ts.transpileModule(
  fs.readFileSync(
    require("node:path").join(
      __dirname,
      "../supabase/functions/create-worker/index.ts",
    ),
    "utf8",
  ),
  {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
    },
  },
).outputText;
function endpoint(options = {}) {
  const events = [];
  let handler;
  const db = {
    auth: {
      getUser: async () => ({ data: { user: { id: "admin" } }, error: null }),
      admin: {
        createUser: async () => {
          events.push("created");
          return { data: { user: { id: "new-worker" } }, error: null };
        },
        deleteUser: async () => {
          events.push("deleted");
          return {
            error: options.cleanupFails ? new Error("cleanup failed") : null,
          };
        },
      },
    },
    from(table) {
      let action, value;
      const q = {
        select() {
          action = "select";
          return q;
        },
        update(v) {
          action = "update";
          value = v;
          return q;
        },
        eq() {
          if (action === "update") {
            events.push(value.active === false ? "disabled" : "profile");
            return Promise.resolve({
              error:
                options.profileFails && value.active !== false
                  ? new Error("profile failed")
                  : null,
            });
          }
          return q;
        },
        neq() {
          return q;
        },
        single: async () =>
          table === "profiles"
            ? { data: { role: options.role || "admin", active: true } }
            : {
                data: options.siteMissing ? null : { id: "site" },
                error: null,
              },
        insert: async () => {
          events.push(table);
          return {
            error:
              table === "job_assignments" && options.assignmentFails
                ? new Error("assignment failed")
                : null,
          };
        },
      };
      return q;
    },
  };
  vm.runInNewContext(source, {
    exports: {},
    require: () => ({ createClient: () => db }),
    Deno: {
      env: {
        get: (n) =>
          n === "SUPABASE_URL" ? "https://test.invalid" : "test-secret",
      },
      serve: (f) => (handler = f),
    },
    Response,
    Request,
    Date,
    Intl,
    Error,
    JSON,
  });
  return {
    events,
    call: () =>
      handler(
        new Request("https://test.invalid", {
          method: "POST",
          headers: {
            Authorization: "Bearer test",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: "worker@test.local",
            fullName: "Test Worker",
            temporaryPassword: "password8",
            jobSiteId: "site",
          }),
        }),
      ),
  };
}
test("account success includes a completed initial assignment", async () => {
  const e = endpoint();
  const r = await e.call();
  assert.equal(r.status, 200);
  assert.ok(e.events.includes("job_assignments"));
  assert.equal((await r.json()).id, "new-worker");
});
test("assignment failure removes the newly created account", async () => {
  const e = endpoint({ assignmentFails: true });
  const r = await e.call();
  assert.equal(r.status, 400);
  assert.ok(e.events.includes("deleted"));
});
test("failed cleanup attempts to disable incomplete account and reports its ID", async () => {
  const e = endpoint({ assignmentFails: true, cleanupFails: true });
  const r = await e.call();
  assert.equal(r.status, 400);
  assert.ok(e.events.includes("disabled"));
  assert.match((await r.json()).error, /new-worker/);
});
test("missing initial site is rejected before creating an account", async () => {
  const e = endpoint({ siteMissing: true });
  assert.equal((await e.call()).status, 400);
  assert.ok(!e.events.includes("created"));
});
test("worker accounts cannot create other accounts", async () => {
  const e = endpoint({ role: "worker" });
  assert.equal((await e.call()).status, 403);
  assert.ok(!e.events.includes("created"));
});
