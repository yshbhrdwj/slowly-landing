const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function load(sheetId = "fixture-sheet") {
  const rows = [];
  const cache = new Map();
  const sheet = {
    getLastRow: () => rows.length,
    appendRow: (row) => rows.push(Array.from(row)),
    getRange: (row, column, count) => ({
      getValues: () => rows.slice(row - 1, row - 1 + count).map((cells) => [cells[column - 1]]),
    }),
  };
  const context = vm.createContext({
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (name) => name === "WAITLIST_SHEET_ID" ? sheetId : null,
      }),
    },
    SpreadsheetApp: {
      openById: (id) => {
        assert.equal(id, "fixture-sheet");
        return { getSheetByName: () => sheet, insertSheet: () => sheet };
      },
      getActiveSpreadsheet: () => { throw new Error("No active spreadsheet in a web app"); },
    },
    CacheService: {
      getScriptCache: () => ({ get: (key) => cache.get(key), put: (key, value) => cache.set(key, value) }),
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: {
      MimeType: { JSON: "json" },
      createTextOutput: (text) => ({ setMimeType: () => JSON.parse(text) }),
    },
  });
  const source = process.env.WAITLIST_SCRIPT || path.join(__dirname, "apps-script.gs");
  vm.runInContext(fs.readFileSync(source, "utf8"), context);
  return { post: (parameter) => context.doPost({ parameter }), rows };
}

test("opens the configured sheet and stores the normalized email only, once", () => {
  const { post, rows } = load();
  assert.deepEqual(post({ email: " Asha@Example.in ", consent: "old", source: "old" }), { ok: true });
  assert.deepEqual(post({ email: "asha@example.in" }), { ok: true });
  assert.deepEqual(rows, [["email"], ["asha@example.in"]]);
});

test("fails closed if the sheet ID has not been configured", () => {
  const { post, rows } = load("");
  assert.deepEqual(post({ email: "asha@example.in" }), { ok: false, error: "not_configured" });
  assert.deepEqual(rows, []);
});

test("drops a honeypot submission and rejects invalid addresses without writing", () => {
  const { post, rows } = load();
  assert.deepEqual(post({ email: "bot@example.com", website: "bot" }), { ok: true });
  for (const email of ["", "nope", "a@b", "=HYPERLINK(1)@x.com", "a b@x.com", "a@x.c", "x".repeat(250) + "@x.com"]) {
    assert.deepEqual(post({ email }), { ok: false, error: "invalid_email" }, email);
  }
  assert.deepEqual(rows, []);
});

test("rejects email prefixes that could turn the Sheet cell into a formula", () => {
  const { post, rows } = load();
  for (const email of ["=1+1@example.com", "+1@example.com", "-2@example.com"]) {
    assert.deepEqual(post({ email }), { ok: false, error: "invalid_email" }, email);
  }
  assert.deepEqual(rows, []);
});

test("keeps the signup rate cap", () => {
  const { post, rows } = load();
  for (let index = 0; index < 30; index++) {
    assert.deepEqual(post({ email: "fixture@example.com" }), { ok: true });
  }
  assert.deepEqual(post({ email: "later@example.com" }), { ok: false, error: "busy" });
  assert.deepEqual(rows, [["email"], ["fixture@example.com"]]);
});
