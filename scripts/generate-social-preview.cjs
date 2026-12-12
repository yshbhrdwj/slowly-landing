// Optional developer tool: npm install --no-save --package-lock=false playwright
// Run against the local static preview: node scripts/generate-social-preview.cjs
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const path = require("node:path");
(async () => {
  const base = process.env.PREVIEW_URL || "http://127.0.0.1:4173";
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 1200, height: 630 },
      deviceScaleFactor: 1,
    });
    await page.setContent(
      `<!doctype html><html lang="en"><head><base href="${base}/"><style>
      @font-face{font-family:Space;src:url(assets/fonts/SpaceGrotesk-Variable.woff2)}
      @font-face{font-family:Manrope;src:url(assets/fonts/Manrope-Variable.woff2)}
      *{box-sizing:border-box}body{margin:0;width:1200px;height:630px;overflow:hidden;background:#0a0b0d;color:#f5f6f8;font-family:Space,sans-serif}
      main{padding:65px 75px}.brand{display:flex;align-items:center;gap:12px;font-size:35px;font-weight:600;letter-spacing:-1.5px}.brand img{width:48px}.brand-health{color:#a2a6b0;font-weight:500}
      h1{font-size:81px;font-weight:500;line-height:1.06;letter-spacing:-4px;margin:59px 0 25px}h1 span{color:#c8f751}p{font-family:Manrope,sans-serif;font-size:19px;color:#a2a6b0;line-height:1.7;max-width:490px}
      .phone{position:absolute;right:108px;top:37px;width:276px;padding:7px;border-radius:37px;background:#202329;border:1px solid #494e56;transform:rotate(6deg)}.phone img{display:block;width:100%;border-radius:29px}
      .orbit{position:absolute;right:30px;top:86px;width:442px;height:442px;border-radius:50%;border:1px solid #272b31}
      .orbit:after{content:'';position:absolute;inset:30px;border-radius:50%;border:1px solid #272b31}
    </style></head><body><main><div class="brand"><img src="assets/slowly-mark.svg" alt=""><span>slowly<span class="brand-health"> health</span></span></div><h1>Healthy days.<br><span>At your pace.</span></h1><p>Stride, Savour, Sip and Settle.<br>A family health app for India.</p></main><div class="orbit"></div><div class="phone"><img src="assets/screens/today-dark.webp" alt="Slowly Today screen"></div></body></html>`,
      { waitUntil: "networkidle" }
    );
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: path.resolve(__dirname, "../assets/social-preview.png"),
    });
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
