const assert = require("node:assert/strict");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

const origin = new URL(process.argv[2]).origin;
assert.equal(new URL(origin).hostname, "127.0.0.1", "Use a local Jekyll preview");

async function run() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ reducedMotion: "reduce", serviceWorkers: "block" });
    page.setDefaultTimeout(3000);
    const requests = [];
    let serverError = false;
    await page.route("**/*", (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin === origin && request.method() === "GET") return route.continue();
      if (url.origin !== "https://script.google.com" || !url.pathname.startsWith("/macros/s/")) {
        return route.abort();
      }
      assert.equal(request.method(), "POST");
      requests.push(Object.fromEntries(new URLSearchParams(request.postData())));
      return route.fulfill({
        status: serverError ? 500 : 200,
        headers: { "Access-Control-Allow-Origin": origin },
        json: serverError ? { ok: false, error: "server_error" } : { ok: true },
      });
    });
    await page.goto(origin);
    const form = page.locator("#waitlist-form");
    assert.equal(await form.count(), 1, "Homepage should have the waitlist form");
    const input = form.getByRole("textbox", { name: "Email address" });
    const submit = form.getByRole("button", { name: "Join the waitlist" });
    const status = form.getByRole("status");
    const notice = page.locator("#waitlist-consent");
    await notice.waitFor();
    const noticeText = await notice.innerText();
    assert.match(noticeText, /only your email/i);
    assert.match(noticeText, /one launch message/i);
    assert.match(noticeText, /Google Sheet owned by Slowly Health/i);
    assert.match(noticeText, /remov/i);
    assert.equal(await notice.getByRole("link").getAttribute("href"), "mailto:support@slowly.health");

    for (const value of ["", "invalid"]) {
      await input.fill(value);
      await submit.click();
      await status.getByText(/check your email address/i).waitFor();
      assert.equal(await input.getAttribute("aria-invalid"), "true");
      assert.equal(requests.length, 0);
    }

    await input.fill("fixture@example.com");
    await submit.click();
    await status.getByText(/on the list/i).waitFor();
    assert.deepEqual(requests, [{ email: "fixture@example.com" }]);
    assert.equal(await input.inputValue(), "");

    serverError = true;
    await input.fill("fixture@example.com");
    await submit.click();
    await status.getByText(/try again/i).waitFor();
    assert.equal(requests.length, 2);
    assert.equal(await input.inputValue(), "fixture@example.com");
    assert.equal(await submit.isEnabled(), true);

    await page.context().setOffline(true);
    await submit.click();
    await status.getByText(/offline/i).waitFor();
    assert.equal(requests.length, 2);
    assert.equal(await input.inputValue(), "fixture@example.com");
    assert.equal(await submit.isEnabled(), true);
    await page.context().setOffline(false);

    await form.locator('[name="website"]').evaluate((field) => { field.value = "bot"; });
    await submit.click();
    await status.getByText(/on the list/i).waitFor();
    assert.equal(requests.length, 2, "Honeypot submits are never sent");

    const noJs = await browser.newPage({ javaScriptEnabled: false, serviceWorkers: "block" });
    await noJs.route("**/*", (route) =>
      new URL(route.request().url()).origin === origin && route.request().method() === "GET"
        ? route.continue()
        : route.abort()
    );
    await noJs.goto(origin);
    const fallback = noJs.getByRole("link", { name: /join the waitlist by email/i });
    await fallback.waitFor({ timeout: 3000 });
    assert.match(await fallback.getAttribute("href"), /^mailto:support@slowly\.health\?/);
    assert.equal(await noJs.locator("#waitlist-form").isVisible(), false);
    assert.equal(await noJs.locator("#waitlist-consent").isVisible(), true);

    console.log("PASS: empty, invalid, success, server error, offline, honeypot, notice and JS-off fallback");
  } finally {
    await browser.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
