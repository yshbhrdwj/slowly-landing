const assert = require("node:assert/strict");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

const origin = process.argv[2];
const contact = "support@slowly.health";
const consentUrl = "/privacy#waitlist";

async function verifyAppDisclosures(page) {
  await page.goto(origin + "/privacy");
  const family = await page.getByRole("heading", { name: "What your family can see" })
    .locator("+ p").innerText();
  const privacy = page.locator("main");
  const policy = await privacy.innerText();
  const ownerNotes = await privacy.locator(".todo").allTextContents();
  const waitlistDestination = await privacy.locator("#waitlist + p + p").innerText();

  await page.goto(origin + "/support");
  const passwordHelp = await page.getByText("I forgot my password.", { exact: true })
    .locator("..").innerText();

  await page.goto(origin + "/delete-account");
  const deleted = await page.getByRole("heading", { name: "What is deleted" })
    .locator("+ p").innerText();
  const kept = await page.getByRole("heading", { name: "What is kept" })
    .locator("+ ul").innerText();
  const deletionNotes = await page.locator("main .todo").allTextContents();

  assert.deepEqual({
    sharingRequiresOptIn: /every switch starts off/i.test(family) &&
      /switch on and tap Share/i.test(family) && !/start ticked/i.test(family),
    rosterDetailsVisibleWithSharingOff:
      /name, age group, household role and whether you eat at home, even when all sharing switches are off/i.test(family) &&
      !/see only the details you switch on/i.test(family),
    sleepHoursStayPrivate: /own login.*family members never see your sleep hours/i.test(family),
    householdAccessForProfilesWithoutLogin:
      /any adult in the same home can view a profile without its own login/i.test(family),
    sleepLogsRequireAnAccount:
      /sleep logs are saved only for members with their own login/i.test(family) &&
      !/can see sleep logs for a profile they manage/i.test(family),
    sentryStatusIsDraftOnly: ownerNotes.some((note) =>
      /^\[OWNER:.*Sentry.*disabled.*server and iOS.*shipped binary.*unchecked.*\]$/i.test(note)) &&
      (policy.match(/\bSentry\b/gi) || []).length === 1,
    passwordResetStatusIsDisclosed: ownerNotes.some((note) =>
      /^\[OWNER:.*no app email provider or SMTP.*production.*password.reset.*unavailable.*\]$/i.test(note)) &&
      /password reset by email is currently unavailable/i.test(passwordHelp),
    atlasRegionIsOpen: ownerNotes.some((note) => /^\[OWNER:.*MongoDB Atlas region.*unconfirmed.*\]$/i.test(note)),
    inboxReceiptIsOpen: ownerNotes.some((note) => /^\[OWNER:.*support inbox receipt.*DNS change.*unconfirmed.*\]$/i.test(note)),
    fallbackOpensEmailWithoutDeliveryPromise: /email signup link opens your email app/i.test(waitlistDestination) &&
      !/goes to our inbox|reaches? (?:our|the) inbox/i.test(policy),
    auditAndPurchaseRecordsAreDisclosed: /IP address/.test(kept) &&
      /device details/.test(kept) && /account ID/.test(kept) &&
      /purchase.*refunds and tax/i.test(kept) && /billing account token and household link/i.test(kept),
    familyAndCommunityCheersAreDeleted: /cheers you gave on family and community wins/i.test(deleted) &&
      !/cheers.*family updates can remain/i.test(await page.locator("main").innerText()),
  }, {
    sharingRequiresOptIn: true,
    rosterDetailsVisibleWithSharingOff: true,
    sleepHoursStayPrivate: true,
    householdAccessForProfilesWithoutLogin: true,
    sleepLogsRequireAnAccount: true,
    sentryStatusIsDraftOnly: true,
    passwordResetStatusIsDisclosed: true,
    atlasRegionIsOpen: true,
    inboxReceiptIsOpen: true,
    fallbackOpensEmailWithoutDeliveryPromise: true,
    auditAndPurchaseRecordsAreDisclosed: true,
    familyAndCommunityCheersAreDeleted: true,
  });

  const backups = /^\[OWNER REVIEW: proposed up to 30 days for backups.*recovery.*Confirm the Atlas backup setting before publishing\./i;
  const proposedPeriods = [
    ["email deletion", deletionNotes, /^\[OWNER REVIEW: proposed .*within 30 days.*verify your identity/i],
    ["server logs", ownerNotes, /^\[OWNER REVIEW: proposed 30 days for server logs.*Cloud Logging _Default/i],
    ["error reports", ownerNotes, /^\[OWNER REVIEW: proposed 30 days if error reporting is enabled.*match.*server log.*disabled.*production/i],
    ["privacy backups", ownerNotes, backups],
    ["deletion backups", deletionNotes, backups],
  ];
  const missing = proposedPeriods
    .filter(([, notes, pattern]) => !notes.some((note) => pattern.test(note)))
    .map(([label]) => label);
  assert.deepEqual(missing, [], "Missing highlighted owner-review periods");
  const inApp = page.getByRole("note").filter({ hasText: "In the app:" });
  assert.match(await inApp.innerText(), /sends your deletion request immediately/i);
}

async function verifyLegalPages(page) {
  const legalPages = [
    ["/privacy", "Privacy", "Privacy policy"],
    ["/terms", "Terms", "Terms of use"],
    ["/delete-account", "Delete your account", "Delete your account"],
  ];
  for (const [path, , heading] of legalPages) {
    assert.equal((await page.goto(origin + path)).status(), 200, path);
    assert.equal(await page.getByRole("heading", { name: heading, level: 1 }).isVisible(), true, path);
    assert.equal(await page.locator("#draft-banner").isVisible(), true, path);
  }

  await page.goto(origin + consentUrl);
  const waitlist = page.locator("#waitlist");
  assert.equal(await waitlist.isVisible(), true);
  assert.match(await waitlist.locator("+ p").innerText(), /only your email address for one launch message/i);
  assert.match(
    await waitlist.locator("+ p + p").innerText(),
    /Google Apps Script.*Google Sheet/i,
  );

  for (const path of ["/", "/support", "/404.html", ...legalPages.map(([route]) => route)]) {
    await page.goto(origin + path);
    const footer = page.getByRole("navigation", { name: "Legal and support" });
    for (const [href, name] of legalPages) {
      assert.equal(await footer.getByRole("link", { name, exact: true }).getAttribute("href", { timeout: 2000 }), href);
    }
  }

  await verifyAppDisclosures(page);
  await page.goto(origin);
  const consent = page.locator("#waitlist-fallback + p.waitlist-consent").getByRole("link", { name: "Privacy policy" });
  assert.equal(await consent.isVisible(), true);
  assert.equal(await consent.getAttribute("href", { timeout: 2000 }), consentUrl);
}

async function verifyPages(browser) {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400 && response.request().resourceType() !== "document") {
      errors.push(`${response.status()} ${response.url()}`);
    }
  });

  try {
    assert.equal((await page.goto(origin)).status(), 200);
    assert.equal(await page.locator('[role="tab"]').count(), 5);
    const socialImage = new URL(await page.locator('meta[property="og:image"]').getAttribute("content"));
    const imageResponse = await page.request.get(origin + socialImage.pathname);
    assert.equal(imageResponse.status(), 200);
    assert.match(imageResponse.headers()["content-type"], /^image\/png\b/);
    await page.getByText("Who is Slowly Health for?").click();
    assert.equal(await page.getByText(
      "Accounts are for adults 18+. Adults can add profiles for children they look after.",
    ).isVisible(), true);
    assert.equal((await page.goto(origin + "/support")).status(), 200);
    assert.equal(await page.getByRole("heading", { name: "Support", level: 1 }).count(), 1);
    assert.doesNotMatch(await page.locator("main").innerText(), /\b(?:free|no in-app purchases)\b/i);
    assert.equal(await page.getByText(/We email you a code/i).count(), 0, "/support promises a password-reset email");
    const passwordAnswer = page.getByText("I forgot my password.", { exact: true }).locator("..");
    assert.equal(
      await passwordAnswer.innerText(),
      "I forgot my password. Password reset by email is currently unavailable. Email support@slowly.health.",
      "Password-reset FAQ answer",
    );
    assert.equal(
      await passwordAnswer.getByRole("link", { name: contact, exact: true }).getAttribute("href"),
      `mailto:${contact}`,
      "Password-reset FAQ support link",
    );
    assert.equal(await page.getByRole("link", { name: contact }).first().getAttribute("href"), `mailto:${contact}`);
    assert.equal((await page.goto(origin + "/404.html")).status(), 200);
    assert.equal(await page.getByRole("heading", { name: "Page not found" }).isVisible(), true);

    for (const path of ["/join/ABC123", "/join/aBc123/"]) {
      assert.equal((await page.goto(origin + path)).status(), 404, path);
      assert.equal(await page.getByRole("heading", { name: "You've been invited to Slowly" }).isVisible(), true, path);
      assert.equal(await page.locator("#code").innerText(), "ABC123", path);
      assert.equal(await page.getByRole("heading", { name: "Page not found" }).count(), 0, path);
    }

    for (const path of ["/join/", "/join/ABC%21123", "/join/12345678901234567", "/other/ABC123", "/join/ABC123/extra"]) {
      assert.equal((await page.goto(origin + path)).status(), 404, path);
      assert.equal(await page.getByRole("heading", { name: "Page not found" }).isVisible(), true, path);
      assert.equal(await page.locator("#code:visible").count(), 0, path);
    }

    await page.goto(origin + "/join/ABC123");
    assert.equal(await page.locator('link[href="/styles.css"]').evaluate((link) => !!link.sheet), true);
    await verifyLegalPages(page);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }

  const noJs = await browser.newPage({ javaScriptEnabled: false });
  try {
    assert.equal((await noJs.goto(origin + "/join/ABC123")).status(), 404);
    assert.equal(await noJs.getByRole("heading", { name: "Page not found" }).isVisible(), true);
    const inviteHelp = noJs.getByRole("link", { name: "get help with your invite" });
    assert.equal(await inviteHelp.isVisible(), true);
    assert.equal(await inviteHelp.getAttribute("href"), "/support");
    await noJs.goto(origin);
    const waitlist = noJs.locator("#waitlist a.button");
    assert.equal(await waitlist.isVisible(), true);
    assert.equal(await waitlist.getAttribute("href"), `mailto:${contact}?subject=Slowly%20waitlist`);
    assert.equal(await noJs.getByRole("link", { name: contact }).first().getAttribute("href"), `mailto:${contact}`);
    const consent = noJs.locator("#waitlist-fallback + p.waitlist-consent").getByRole("link", { name: "Privacy policy" });
    assert.equal(await consent.isVisible(), true);
    assert.equal(await consent.getAttribute("href"), consentUrl);
  } finally {
    await noJs.close();
  }
}

async function verifyAccessibility(browser, axePath) {
  let count = 0;
  for (const colorScheme of ["light", "dark"]) {
    for (const width of [390, 1440]) {
      const context = await browser.newContext({
        colorScheme, viewport: { width, height: 900 }, reducedMotion: "reduce",
      });
      try {
        for (const path of ["/", "/support", "/join/ABC123", "/404.html"]) {
          const page = await context.newPage();
          await page.goto(origin + path, { waitUntil: "networkidle" });
          await page.addScriptTag({ path: axePath });
          const violations = await page.evaluate(async () => {
            const result = await axe.run({
              runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"],
            });
            return result.violations.map(({ id, nodes }) => ({
              id, targets: nodes.map(({ target }) => target),
            }));
          });
          assert.deepEqual(violations, [], `${path} ${width}px ${colorScheme}`);
          await page.close();
          count++;
        }
      } finally {
        await context.close();
      }
    }
  }
  console.log(`PASS: axe, zero violations across ${count} page/viewport/theme combinations`);
}

(async () => {
  const browser = await chromium.launch();
  try {
    await verifyPages(browser);
    if (process.env.AXE_PATH) await verifyAccessibility(browser, process.env.AXE_PATH);
    console.log("PASS: home, support, 404, invite routes, CSS and no-JavaScript fallback");
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
