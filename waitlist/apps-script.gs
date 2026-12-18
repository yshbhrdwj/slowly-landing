/**
 * Slowly Health waitlist: receives the landing-page form and appends one row
 * per new email to the "Waitlist" tab of the configured Google Sheet.
 * Setup steps: waitlist/README.md. Tests: node --test waitlist/apps-script.test.cjs
 */
const SHEET_NAME = "Waitlist";
const HEADER = ["email"];
const MAX_PER_MINUTE = 30; // shortcut: global cap, not per sender; Apps Script never sees the sender IP

function doPost(e) {
  const p = (e && e.parameter) || {};
  // Bots that fill the hidden field get a normal-looking success and are not stored.
  if (p.website) return reply_({ ok: true });

  const email = String(p.email || "").trim().toLowerCase();
  if (!isValidEmail_(email)) return reply_({ ok: false, error: "invalid_email" });

  const sheetId = PropertiesService.getScriptProperties().getProperty("WAITLIST_SHEET_ID");
  if (!sheetId) return reply_({ ok: false, error: "not_configured" });

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const cache = CacheService.getScriptCache();
    const bucket = "rate_" + Math.floor(Date.now() / 60000);
    const count = Number(cache.get(bucket) || 0) + 1;
    cache.put(bucket, String(count), 120);
    if (count > MAX_PER_MINUTE) return reply_({ ok: false, error: "busy" });

    const book = SpreadsheetApp.openById(sheetId);
    const sheet = book.getSheetByName(SHEET_NAME) || book.insertSheet(SHEET_NAME);
    if (sheet.getLastRow() === 0) sheet.appendRow(HEADER);
    const rows = sheet.getLastRow() - 1;
    const known = rows > 0 ? sheet.getRange(2, 1, rows, 1).getValues().flat() : [];
    if (known.indexOf(email) === -1) {
      sheet.appendRow([email]);
    }
  } finally {
    lock.releaseLock();
  }
  // Same reply for new and repeat emails, so the form never reveals who is on the list.
  return reply_({ ok: true });
}

function isValidEmail_(email) {
  return (
    email.length <= 254 &&
    // Leading = + - @ would run as a spreadsheet formula.
    !/^[=+\-@]/.test(email) &&
    /^[^\s@"'<>(),;:]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(email)
  );
}

function reply_(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(
    ContentService.MimeType.JSON
  );
}
