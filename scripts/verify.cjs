// Optional developer tool; see README.md for running the browser checks.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const fs = require("node:fs");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ headless: true });
  const out =
    process.env.QA_OUTPUT || require("node:path").resolve(__dirname, "../.qa");
  fs.mkdirSync(out, { recursive: true });
  const results = [];
  for (const width of [320, 390, 768, 1024, 1440])
    for (const theme of ["dark", "light"]) {
      const context = await browser.newContext({
        viewport: { width, height: width > 600 ? 1000 : 844 },
        colorScheme: theme,
        reducedMotion: "reduce",
      });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("response", (r) => {
        if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`);
      });
      await page.goto(process.env.PREVIEW_URL || "http://127.0.0.1:4173", {
        waitUntil: "networkidle",
      });
      await page.evaluate(() => document.fonts.ready);
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth
        ),
        true,
        `overflow ${width} ${theme}`
      );
      for (const tab of ["move", "fuel", "family", "progress", "calendar"]) {
        await page.locator(`#tab-${tab}`).click();
        await page.waitForLoadState("networkidle");
        assert.equal(await page.locator(`#panel-${tab}`).isVisible(), true);
        assert.equal(await page.locator("[role=tabpanel]:visible").count(), 1);
      }
      await page.locator("#tab-calendar").press("Home");
      assert.equal(
        await page.locator("#tab-move").getAttribute("aria-selected"),
        "true"
      );
      await page.locator("#tab-move").press("ArrowRight");
      assert.equal(
        await page.locator("#tab-fuel").getAttribute("aria-selected"),
        "true"
      );
      await page.locator("#tab-fuel").press("End");
      assert.equal(
        await page.locator("#tab-calendar").getAttribute("aria-selected"),
        "true"
      );
      await page.locator("#tab-move").click();
      await page.locator("details").first().locator("summary").click();
      assert.equal(
        await page.locator("details").first().getAttribute("open"),
        ""
      );
      await page.locator("details").first().locator("summary").click();
      const anchors = await page
        .locator('a[href^="#"]')
        .evaluateAll((as) =>
          as.map((a) => a.hash).filter((h) => h && !document.querySelector(h))
        );
      assert.deepEqual(anchors, []);
      await page.evaluate(() => {
        document
          .querySelectorAll('img[loading="lazy"]')
          .forEach((i) => (i.loading = "eager"));
      });
      await page.waitForLoadState("networkidle");
      const broken = await page
        .locator("img")
        .evaluateAll((imgs) =>
          imgs.filter((i) => !i.complete || !i.naturalWidth).map((i) => i.src)
        );
      assert.deepEqual(broken, []);
      await page.evaluate(() => scrollTo(0, 0));
      await page.screenshot({
        path: `${out}/${width}-${theme}-full.png`,
        fullPage: true,
      });
      if (width === 1440 || width === 390)
        await page.screenshot({ path: `${out}/${width}-${theme}-hero.png` });
      await page.locator(".theme-toggle").click();
      assert.equal(
        await page.locator("html").getAttribute("data-theme"),
        theme === "dark" ? "light" : "dark"
      );
      await page.reload({ waitUntil: "networkidle" });
      assert.equal(
        await page.locator("html").getAttribute("data-theme"),
        theme === "dark" ? "light" : "dark"
      );
      assert.deepEqual(errors, []);
      results.push({ width, theme, status: "pass" });
      await context.close();
    }
  const nojs = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  });
  const page = await nojs.newPage();
  await page.goto(process.env.PREVIEW_URL || "http://127.0.0.1:4173");
  assert.equal(await page.locator("[role=tabpanel]:visible").count(), 5);
  assert.equal(
    await page.locator('a[href^="mailto:"]').first().isVisible(),
    true
  );
  await nojs.close();
  fs.writeFileSync(
    `${out}/results.json`,
    JSON.stringify(
      {
        viewports: results,
        javascriptDisabled: "pass",
        checks: [
          "no horizontal overflow",
          "all five tabs",
          "keyboard arrow/Home/End",
          "FAQ disclosure",
          "local anchors",
          "image loads",
          "theme persistence",
          "console and HTTP errors",
        ],
      },
      null,
      2
    )
  );
  console.log(JSON.stringify(results));
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
