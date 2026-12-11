#!/usr/bin/env node
/**
 * Capture the real Slowly React screens against its built-in mock adapter.
 * Requires the app's installed @playwright/test, Chromium, and sharp packages.
 *
 * node scripts/capture-app-screens.mjs --source /path/to/Slowly/frontend
 * node scripts/capture-app-screens.mjs --source /path/to/Slowly/frontend --only progress
 *
 * Optional: --url http://127.0.0.1:5187 reuses a running MOCK app preview.
 * Otherwise an isolated temporary copy is served on --port (default 5187).
 * --output changes the WebP directory; --png-dir keeps raw PNGs somewhere else.
 *
 * No source UI, styles, rendered text, or element visibility is changed.
 * Mock state follows frontend/e2e/helpers/fixtures.ts. consentResponded is a
 * persisted native mock field. The fixed browser clock matches DEFAULT_DAY
 * in frontend/src/api/mock/data.ts so Progress's date range uses demo history.
 * ?day=8 is the documented mock program-position lever in mock/adapter.ts.
 * Progress is scrolled to its Fuel/Water/Rest charts through normal DOM scroll.
 */
import { createRequire } from "node:module";
import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  symlink,
  writeFile,
} from "node:fs/promises";
import { existsSync } from "node:fs";
import { spawn, execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const args = new Map();
for (let i = 2; i < process.argv.length; i++) {
  const [key, inline] = process.argv[i].split("=");
  args.set(key, inline ?? process.argv[++i]);
}
if (!args.get("--source") && !process.env.SLOWLY_APP_SOURCE) {
  throw new Error(
    "Pass --source /path/to/Slowly/frontend (or set SLOWLY_APP_SOURCE)."
  );
}
let source = resolve(args.get("--source") ?? process.env.SLOWLY_APP_SOURCE);
if (
  !existsSync(resolve(source, "src")) &&
  existsSync(resolve(source, "frontend/src"))
)
  source = resolve(source, "frontend");
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const output = resolve(args.get("--output") ?? resolve(repo, "assets/screens"));
const pngDir = resolve(
  args.get("--png-dir") ??
    (await mkdtemp(resolve(tmpdir(), "slowly-captures-")))
);
const provenanceFile = resolve(repo, "docs/screenshot-provenance.json");
const requireApp = createRequire(resolve(source, "package.json"));
const { chromium } = requireApp("@playwright/test");
const sharp = requireApp("sharp");
const viewport = { width: 390, height: 844 };
const clock = "2026-06-26T08:00:00.000Z";
const routes = [
  ["today", "/"],
  ["fuel", "/fuel"],
  ["family", "/family"],
  ["progress", "/progress?day=8"],
  ["calendar", "/progress?day=8"],
  ["checkin", "/checkin"],
  ["onboarding", "/onboarding-v3"],
  ["no-equipment", "/move/no-equipment"],
].filter(
  ([name]) =>
    !args.get("--only") || args.get("--only").split(",").includes(name)
);
if (!routes.length) throw new Error("No capture routes matched --only.");
let commit = "unknown";
try {
  commit = execFileSync("git", ["-C", source, "rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim();
} catch {}
let server;
let browser;
let baseUrl = args.get("--url");
try {
  if (!baseUrl) {
    const preview = await mkdtemp(resolve(tmpdir(), "slowly-app-preview-"));
    for (const entry of [
      "src",
      "public",
      "scripts",
      "package.json",
      "index.html",
      "vite.config.ts",
      "tailwind.config.ts",
      "postcss.config.js",
      "tsconfig.json",
      "tsconfig.app.json",
      "tsconfig.node.json",
    ]) {
      await cp(resolve(source, entry), resolve(preview, entry), {
        recursive: true,
      });
    }
    await symlink(
      resolve(source, "node_modules"),
      resolve(preview, "node_modules"),
      "dir"
    );
    const configPath = resolve(preview, "vite.config.ts");
    const config = await readFile(configPath, "utf8");
    await writeFile(
      configPath,
      config.replace(
        "defineConfig({",
        `defineConfig({\n  cacheDir: ${JSON.stringify(
          resolve(preview, "vite-cache")
        )},`
      )
    );
    const port = args.get("--port") ?? "5187";
    baseUrl = `http://127.0.0.1:${port}`;
    server = spawn(
      process.execPath,
      [
        resolve(source, "node_modules/vite/bin/vite.js"),
        "--configLoader",
        "runner",
        "--host",
        "127.0.0.1",
        "--port",
        port,
        "--strictPort",
      ],
      {
        cwd: preview,
        env: { ...process.env, VITE_API_BASE_URL: "" },
        stdio: ["ignore", "pipe", "pipe"],
      }
    );
    let serverLog = "";
    server.stdout.on("data", (data) => {
      serverLog += data;
    });
    server.stderr.on("data", (data) => {
      serverLog += data;
    });
    let ready = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      if (server.exitCode !== null)
        throw new Error(`Preview failed: ${serverLog}`);
      try {
        if ((await fetch(baseUrl)).ok) {
          ready = true;
          break;
        }
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    if (!ready) throw new Error(`Preview never became ready: ${serverLog}`);
    console.log(`Isolated preview: ${preview}`);
  }
  await Promise.all([
    mkdir(output, { recursive: true }),
    mkdir(pngDir, { recursive: true }),
    mkdir(dirname(provenanceFile), { recursive: true }),
  ]);
  browser = await chromium.launch({ headless: true });
  const results = [];
  for (const theme of ["dark", "light"]) {
    for (const [name, route] of routes) {
      const context = await browser.newContext({
        viewport,
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
        colorScheme: theme,
      });
      await context.addInitScript(
        ({ theme, name }) => {
          if (name !== "onboarding")
            localStorage.setItem("slowly.onboarded", "1");
          localStorage.setItem("slowly.lang", "en");
          localStorage.setItem("slowly.theme", theme);
          localStorage.setItem(
            "slowly.mock.v1",
            JSON.stringify({ checkinDone: true, consentResponded: true })
          );
        },
        { theme, name }
      );
      const page = await context.newPage();
      await page.clock.setFixedTime(new Date(clock));
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(new URL(route, baseUrl).href);
      await page.waitForLoadState("networkidle");
      await page
        .getByLabel("Loading", { exact: true })
        .waitFor({ state: "hidden", timeout: 15000 });
      await page.evaluate(() => document.fonts.ready);
      if (name === "progress") {
        await page
          .locator("article")
          .filter({ has: page.getByText(/^(fuel|savour)$/i, { exact: true }) })
          .first()
          .evaluate((node) => node.scrollIntoView({ block: "start" }));
      }
      await page.waitForTimeout(500);
      const png = resolve(pngDir, `${name}-${theme}.png`);
      const webp = resolve(output, `${name}-${theme}.webp`);
      await page.screenshot({ path: png, fullPage: false });
      await sharp(png).webp({ quality: 88 }).toFile(webp);
      await sharp(png)
        .resize({ width: 520 })
        .webp({ quality: 86 })
        .toFile(resolve(output, `${name}-${theme}-520.webp`));
      results.push({
        name,
        theme,
        route,
        url: page.url(),
        png,
        webp,
        errors,
        text: await page.locator("body").innerText(),
        capturedAt: new Date().toISOString(),
        source,
        commit,
        adapter: "mock",
        viewport,
        deviceScaleFactor: 2,
        fixedBrowserTime: clock,
        scrollTarget:
          name === "progress"
            ? "Savour article, followed by Sip and Settle charts"
            : name === "calendar"
            ? "Page top: History month calendar"
            : "Page top",
        mockSeed: { checkinDone: true, consentResponded: true },
        note: "Unmodified React app rendered in Chromium with built-in demo data; not native device evidence.",
      });
      await context.close();
      console.log(`${name}-${theme}.webp (${errors.length} page errors)`);
    }
  }
  let previous = [];
  if (args.get("--only") && existsSync(provenanceFile))
    previous = JSON.parse(await readFile(provenanceFile, "utf8"));
  const keys = new Set(results.map(({ name, theme }) => `${name}-${theme}`));
  await writeFile(
    provenanceFile,
    JSON.stringify(
      [
        ...previous.filter(({ name, theme }) => !keys.has(`${name}-${theme}`)),
        ...results,
      ],
      null,
      2
    ) + "\n"
  );
  console.log(`PNGs: ${pngDir}\nProvenance: ${provenanceFile}`);
  if (results.some((result) => result.errors.length)) process.exitCode = 1;
} finally {
  await browser?.close();
  server?.kill("SIGTERM");
}
