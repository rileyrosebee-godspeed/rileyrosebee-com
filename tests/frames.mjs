// Construction animation frames and focus mode, demo only. Usage: DEMO_PASSWORD=... node tests/frames.mjs <base> <outDir>
import { createRequire } from "node:module";
const require = createRequire(process.env.GATE_NM || "/Users/rileyrosebee/rileyrosebee.com/private/gate/");
const { chromium } = require("playwright");
const exe = process.env.HOME + "/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell";
const [base, out] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: exe });
for (const [w, h] of [[1440, 900], [390, 844]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage();
  await p.addInitScript(() => { try { sessionStorage.setItem("welcome_seen", "1"); localStorage.setItem("goals_legend_seen", "1"); localStorage.setItem("goals_theme", "dark"); } catch {} });
  await p.goto(base + "/goals/"); await p.fill("#pw", process.env.DEMO_PASSWORD); await p.click("button[type=submit]");
  await p.waitForSelector(".dash"); const t0 = Date.now();
  for (const [pct, ms] of [[20, 650], [40, 1300], [70, 2300], [100, 3400]]) { await p.waitForTimeout(Math.max(0, ms - (Date.now() - t0))); await p.screenshot({ path: `${out}/intro-${w}-${pct}.png` }); }
  await p.click(".plabel >> nth=2"); await p.waitForTimeout(900); await p.screenshot({ path: `${out}/focus-${w}.png` });
  await p.keyboard.press("Escape"); await p.waitForTimeout(500);
  await p.click("#struct-btn"); await p.waitForTimeout(300); await p.screenshot({ path: `${out}/struct-${w}.png` });
  await ctx.close();
}
await b.close();
