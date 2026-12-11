const assert = require("node:assert/strict");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

const origin = process.argv[2];
const policyPages = new Map([
  ["/privacy", 12],
  ["/terms", 6],
  ["/delete-account", 2],
]);

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    const requests = [];
    let result = "success";
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin === origin) return route.continue();
      if (url.origin !== "https://script.google.com" || !url.pathname.startsWith("/macros/s/")) {
        return route.abort();
      }
      assert.equal(route.request().method(), "POST");
      requests.push(new URLSearchParams(route.request().postData()));
      if (result === "offline") return route.abort();
      return route.fulfill({
        status: result === "success" ? 200 : 500,
        headers: { "Access-Control-Allow-Origin": origin },
        json: result === "success" ? { ok: true } : { ok: false, error: "server_error" },
      });
    });

    for (const [path, blanks] of policyPages) {
      assert.equal((await page.goto(origin + path)).status(), 200, path);
      assert.equal(await page.locator("main .todo").count(), blanks, path);
    }
    await page.goto(origin);
    for (const path of policyPages.keys()) {
      assert.equal(await page.locator(`footer a[href="${path}"]`).count(), 1, path);
    }
    assert.equal(await page.locator('#waitlist-consent a[href="/privacy#waitlist"]').count(), 1);
    const email = page.locator("#waitlist-email");
    const status = page.locator("#waitlist-status");
    const submit = page.locator('#waitlist-form [type="submit"]');

    await submit.click();
    await status.getByText("Please check your email address", { exact: false }).waitFor();
    await email.fill("invalid");
    await submit.click();
    assert.equal(await email.getAttribute("aria-invalid"), "true");
    assert.equal(requests.length, 0);

    await page.waitForFunction(() => performance.now() >= 1700);
    await email.fill("fixture@example.com");
    await submit.click();
    await status.getByText("You’re on the list", { exact: false }).waitFor();
    assert.equal(requests.length, 1);
    assert.equal(requests[0].get("email"), "fixture@example.com");
    assert.equal(requests[0].get("consent"), "waitlist-v1");

    for (const failure of ["server", "offline"]) {
      result = failure;
      await email.fill("fixture@example.com");
      await submit.click();
      await status.getByText("That didn’t go through", { exact: false }).waitFor();
      assert.match(await status.innerText(), /support@slowly\.health/);
    }
    assert.equal(requests.length, 3);
    console.log("PASS: three legal pages, 20 legal blanks, footer links, and five mocked waitlist scenarios");
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
