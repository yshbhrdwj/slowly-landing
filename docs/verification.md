# Verification

Completed September 23, 2026 against the local static preview. The mobile app checkout remains clean and unchanged. The redesign is prepared for the existing GitHub Pages deployment.

## Visual review

Inspected desktop and mobile layouts in both light and dark themes. Checked full-page rhythm, typography, hero composition, all product-tour states, actual app screenshots, and the check-in section. Corrected a 320px phone-frame overflow, increased mobile body/control text, and shortened the progress heading to prevent awkward wrapping.

- [Desktop preview](preview-desktop.webp)
- [Mobile full-page preview](preview-mobile.webp)

App screens use the current source's mock adapter, not real account data. Both themes are authentic renders. The visible demo-data captions and screenshot provenance describe this accurately.

## Browser checks

All 10 viewport/theme combinations pass: 320, 390, 768, 1024, and 1440 pixels, each in light and dark.

- No horizontal document overflow.
- All four tour panels render with one active tab and panel.
- Arrow keys, Home, and End move tab selection and focus.
- FAQ disclosures open and close.
- Local anchors resolve; referenced image assets load.
- Theme selection updates the page/screenshots and persists after reload.
- No page JavaScript errors or failing HTTP responses.
- With JavaScript disabled, all tour content and the email CTA remain accessible.
- Reduced-motion mode is static; normal-motion sections reveal when entering view.

`node --check` passes for the site script and all three helper scripts. HTML parsing confirms unique IDs and existing local assets. `git diff --check` passes.

The browser suite can be repeated with `scripts/verify.cjs`; see README for optional developer dependencies.

## Accessibility and performance

Axe checks passed with **zero violations** across 24 combinations: three viewport widths, two themes, and four selected tour panels. Tags: WCAG 2 A/AA, WCAG 2.1 AA, and best practices. A minor disallowed ARIA role on an `article` was resolved by using neutral tab-panel containers.

| Local Lighthouse check   | Mobile | Desktop |
| ------------------------ | -----: | ------: |
| Performance              |     99 |     100 |
| Accessibility            |    100 |     100 |
| Best practices           |    100 |     100 |
| SEO                      |    100 |     100 |
| Largest contentful paint |  2.1 s |   0.6 s |
| Total blocking time      |   0 ms |    0 ms |
| Cumulative layout shift  |      0 |   0.001 |

Mobile was remeasured after responsive WebP delivery was added. These are local lab results, not field metrics or real-device/Safari validation. Cache headers and compression depend on the production host. Automated accessibility testing supplements the keyboard and visual review; it is not a complete assistive-technology audit.

Machine-readable summaries: [browser checks](verification/browser-checks.json), [audit scores](verification/audit-summary.json).

## Remaining launch gaps

- **No configured hosted signup endpoint.** The old Formspree URL was a placeholder. The new CTA explicitly opens an email request to the existing `hi@slowly.app` address; inbox deliverability was not tested, and no message was sent.
- **Production domain resolved.** GitHub Pages settings confirm `https://slowly.health/`; canonical, OG, and social-image URLs now match.
- **Beta availability only.** No verified public store URLs or pricing were available. Watch/running remains outside the marketing claims because its readiness checks are incomplete.

## Publication preparation

The waitlist remains explicitly paused. Its draft was preserved locally and removed from the active page; the prior email contact remains available. Internal product-audit notes and raw screenshot provenance are kept out of the public Git repository. GitHub Pages excludes docs and development scripts from the deployed files.
