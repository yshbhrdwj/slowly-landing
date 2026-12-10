# Slowly landing page

A responsive, static product page for Slowly. Plain HTML, CSS, and vanilla JavaScript; no production dependencies or build step.

## Preview

```sh
python3 -m http.server 4173 --bind 127.0.0.1
```

Open `http://localhost:4173`. Deploy the repository root with the existing GitHub Pages configuration.

## Files

- `index.html`: product narrative, four-panel app tour, morning check-in, onboarding explanation, FAQ, and beta contact.
- `styles.css`: app-derived Nocturne colors, self-hosted Manrope and Space Grotesk, responsive layout, and reduced-motion styles.
- `script.js`: persistent system-aware theme selection, keyboard-accessible tabs, and one-time section reveals.
- `assets/screens/`: authentic current app renders with built-in demo data, in both themes and two resolutions.
- `assets/slowly-mark.svg`: current app badge, copied from the mobile app favicon.
- `assets/social-preview.png`: raster Open Graph card rendered from the website's visual language and an authentic app screen.
- `docs/verification.md`: completed checks, scores, screenshots, and remaining deployment decisions.

## Beta requests and deployment

The old form submitted to the placeholder `https://formspree.io/f/your-id-here`. There was no working signup backend or analytics integration in this checkout. The waitlist implementation is paused; its draft is preserved locally and is not deployed. The page explicitly opens an email request to the existing `hi@slowly.app` contact. It never pretends an address has been subscribed or an invite sent. To introduce a hosted waitlist, configure a real endpoint and its success/error behavior first.

GitHub Pages publishes the root of `main` at `https://slowly.health/`. Canonical, Open Graph, social-image URLs, and `CNAME` use that verified production domain. `_config.yml` excludes development scripts and review artifacts from the deployed website.

The launch pages `/privacy/`, `/terms/`, `/support/`, `/delete-account/`, and `/join/` come from `Slowly/docs/compliance/public/`. With Jekyll 3.10.0 on `PATH`, run `python3 scripts/verify-public-pages.py` to verify the preview build.

Before publishing, confirm the legal details and complete review. Fill in `REPLACE_WITH_TEAM_ID` in `.well-known/apple-app-site-association` once the Team ID is approved for use.

For an invite link such as `/join/AB12CD34`, GitHub Pages serves `404.html` with status 404. The page shows the invite and code in the browser. Other missing URLs show the usual page-not-found message. Use `jekyll serve` to preview this behavior.

Existing brand source files remain available. Old meaningful section anchors continue to resolve near their replacement content. The page makes no public store, pricing, chat, or Watch release promises.

## Optional verification tools

These tools are for development only; serving the site does not need Node dependencies.

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node --check script.js
node scripts/verify.cjs
```

The browser checks cover five widths, both themes, horizontal overflow, assets, anchors, keyboard tabs, FAQ controls, theme persistence, JavaScript errors, and a no-JavaScript fallback. Screenshots and results go to ignored `.qa/`. `PREVIEW_URL` and `QA_OUTPUT` override the defaults. `PLAYWRIGHT_MODULE` can point to an existing installed Playwright module instead of installing another copy.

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
