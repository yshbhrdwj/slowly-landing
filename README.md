# Slowly Health landing page

A responsive, static product page for Slowly Health. Plain HTML, CSS, and vanilla JavaScript; Jekyll renders the shared contact address and the invite fallback.

## Preview

```sh
jekyll serve --host 127.0.0.1 --port 4173
```

Open `http://localhost:4173`. Deploy the repository root with the existing GitHub Pages configuration.

## Files

- `index.html`: product narrative, five-panel app tour, morning check-in, onboarding explanation, FAQ, and an email-link waitlist.
- `support.html`: styled support page, served at `/support`.
- `404.html`: generic missing page, with a browser fallback for codes at `/join/CODE`.
- `styles.css`: app-derived Nocturne colors, self-hosted Manrope and Space Grotesk, responsive layout, and reduced-motion styles.
- `script.js`: persistent system-aware theme selection, keyboard-accessible tabs, and one-time section reveals.
- `assets/screens/`: authentic current app renders with built-in demo data, in both themes and two resolutions.
- `assets/slowly-mark.svg`: current app badge, copied from the mobile app favicon.
- `assets/social-preview.png`: raster Open Graph card rendered from the website's visual language and an authentic app screen.
- `docs/verification.md`: completed checks, scores, screenshots, and remaining deployment decisions.

## Waitlist and deployment

The draft waitlist stores email addresses through the Google Apps Script documented in `waitlist/README.md`. The form points to the waitlist section of the draft privacy policy for consent information. `contact_email` in `_config.yml` supplies site-wide contact links.

Privacy, terms and account deletion have 20 open text blanks in these drafts. The legal copyright holder is also pending. Complete the review and resolve all placeholders before publishing. Run `node --test waitlist/apps-script.test.cjs` for the Apps Script tests and `node waitlist/verify-browser.cjs http://127.0.0.1:4173` against the local Jekyll preview for the mocked browser flow.

GitHub Pages publishes the root of `main` at `https://slowly.health/`. Canonical, Open Graph, social-image URLs, and `CNAME` use that verified production domain. `_config.yml` excludes development scripts and review artifacts from the deployed website.

Existing brand source files remain available. Old meaningful section anchors continue to resolve near their replacement content. The page makes no public store, pricing, chat, or Watch release promises.

The fallback shows a code for `/join/ABC123` with JavaScript enabled. GitHub Pages still serves the response with HTTP 404. Missing, malformed and unrelated paths show the generic error page.

## Verification

Install Jekyll 3.10.0 and put it on `PATH` before running the public-page checks.

These tools are for development only; serving the site does not need Node dependencies.

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node --check script.js
node scripts/verify.cjs
python3 scripts/verify-public-pages.py
python3 scripts/verify-public-pages.py --release
```

The browser checks cover five widths, both themes, horizontal overflow, assets, anchors, keyboard tabs, FAQ controls, theme persistence, JavaScript errors, and a no-JavaScript fallback. Screenshots and results go to ignored `.qa/`. `PREVIEW_URL` and `QA_OUTPUT` override the defaults. `PLAYWRIGHT_MODULE` can point to an existing installed Playwright module instead of installing another copy.

Set `AXE_PATH` to the absolute path to `axe-core/axe.min.js` to include accessibility scans of the home, support, invite and 404 pages.

Regenerate the social image while the static server is running:

```sh
node scripts/generate-social-preview.cjs
```

## Refresh app screenshots

The app checkout must have its existing development dependencies and Playwright browser installed:

```sh
node scripts/capture-app-screens.mjs --source /path/to/Slowly/frontend
```

The script creates an isolated temporary preview, uses the app's real routes and built-in mock adapter, and writes full-size plus 520px WebP images. It does not edit app UI or styles. Screens are 390×844 CSS pixels at DPR 2. It records source commit, route, seed, fixed demo clock, and any scroll position in `docs/screenshot-provenance.json`. Use `--only progress` to refresh one route, or `--url` to reuse a running mock preview. Example data is labelled on the page; these are browser-rendered app screens, not real account data or native device evidence.
