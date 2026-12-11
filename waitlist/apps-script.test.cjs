// Runs apps-script.gs against in-memory fakes of the Apps Script services.
// node waitlist/apps-script.test.cjs
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function load() {
  const rows = [];
  const cache = new Map();
  const sheet = {
    getLastRow: () => rows.length,
    appendRow: (r) => rows.push(r),
    getRange: (r, c, n) => ({ getValues: () => rows.slice(r - 1, r - 1 + n).map((x) => [x[c - 1]]) }),
  };
  const ctx = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => sheet, insertSheet: () => sheet }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache.get(k), put: (k, v) => cache.set(k, v) }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: {
      MimeType: { JSON: "json" },
      createTextOutput: (t) => ({ setMimeType: () => JSON.parse(t) }),
    },
    Date,
    Math,
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "apps-script.gs"), "utf8"), ctx);
  return { post: (parameter) => ctx.doPost({ parameter }), rows };
}

const t = load();
assert.deepStrictEqual(t.post({ email: " Asha@Example.in ", consent: "waitlist-v1", source: "landing" }), { ok: true });
assert.deepEqual([...t.rows[0]], ["email", "joined_at", "consent", "source"]);
assert.strictEqual(t.rows[1][0], "asha@example.in");
assert.deepStrictEqual(t.post({ email: "asha@example.in" }), { ok: true }, "repeat looks the same");
assert.strictEqual(t.rows.length, 2, "repeat not stored twice");
assert.deepStrictEqual(t.post({ email: "bot@example.com", website: "x" }), { ok: true });
assert.strictEqual(t.rows.length, 2, "honeypot not stored");
for (const bad of ["", "nope", "a@b", "=HYPERLINK(1)@x.com", "a b@x.com", "a@x.c", "x".repeat(250) + "@x.com"])
  assert.deepStrictEqual(t.post({ email: bad }), { ok: false, error: "invalid_email" }, bad);

const flood = load();
let last;
for (let i = 0; i < 31; i++) last = flood.post({ email: `p${i}@example.com` });
assert.deepStrictEqual(last, { ok: false, error: "busy" });
console.log("waitlist apps-script: all checks passed");
