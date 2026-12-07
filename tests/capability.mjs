// Proves every pre-existing capability is still reachable from the new landing. Demo role. Usage: DEMO_PASSWORD=... node tests/capability.mjs <base>
import { createRequire } from "node:module";
const require = createRequire("/Users/rileyrosebee/rileyrosebee.com/private/gate/");
const { chromium } = require("playwright");
const base = process.argv[2]; let bad = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) bad++; };
const b = await chromium.launch({ executablePath: process.env.HOME + "/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell" });
for (const [w, h] of [[1440, 900], [390, 844]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage(); const t = `${w}`;
  await p.addInitScript(() => { try { sessionStorage.setItem("welcome_seen", "1"); } catch {} });
  await p.goto(base + "/goals/"); await p.fill("#pw", process.env.DEMO_PASSWORD); await p.click("button[type=submit]"); await p.waitForSelector(".dash");
  const MORE = ["open-history", "open-progress", "open-review", "open-growth", "programs-open", "open-layout", "opts-open", "theme-toggle"];
  const menu = async (id) => { await p.click(".dmenu"); if (MORE.includes(id)) await p.click("#more-open"); await p.click("#" + id); await p.waitForTimeout(500); };
  let taps = 0;
  await menu("today-open"); ok(await p.locator(".tdrawer .ptog").count() > 3 && await p.locator("#step-1 .fchip").count() > 0, `${t}: Today's plan with practices and focus`); await p.click("#today-close");
  await menu("open-goals"); ok(await p.locator("#add-goal").isVisible(), `${t}: Goals list and Add goal`); await p.click("#ov-close");
  await menu("open-progress"); ok(await p.locator(".mgrid").isVisible() && await p.locator(".qgrid").count() === 1, `${t}: Progress with four numbers and the 13 week grid`); await p.click("#ov-close");
  await menu("open-review"); await p.waitForTimeout(500); ok(await p.locator("#align").isVisible(), `${t}: Review`); await p.click("#ov-close");
  await menu("open-history"); ok(await p.locator("#act input[type=text]").count() > 4, `${t}: History (journal lines)`); await p.click("#ov-close");
  await menu("open-growth"); ok(await p.locator("#growth svg.chart path").count() >= 1, `${t}: Growth`); await p.click("#ov-close");
  await menu("guide-open"); ok(await p.locator(".g-disc").count() === 1, `${t}: Guide`); await p.keyboard.press("Escape"); await p.waitForTimeout(300);
  await menu("programs-open"); await p.waitForSelector('.orb[data-n="2"]'); await p.click('.orb[data-n="2"]'); const use = p.locator("text=Use today").first(); ok(await use.count() > 0, `${t}: Programs with orbs and Use today`);
  await use.click(); await p.waitForTimeout(600); ok(await p.locator(".tprompt").count() > 0 && await p.locator(".tdrawer").isVisible(), `${t}: Use today fills today's Focus prompt`); await p.click("#today-close");
  const th = await p.evaluate(() => document.documentElement.dataset.theme); await menu("theme-toggle"); ok((await p.evaluate(() => document.documentElement.dataset.theme)) !== th, `${t}: theme switch`);
  await p.click(".dmenu"); await p.click("#more-open"); await p.click("#opts-open"); await p.click("#show-all"); ok(await p.locator("#rail").isVisible() && await p.locator("#struct-btn").isVisible(), `${t}: Flower options (show all, structure, year)`);
  await p.click(".plabel >> nth=0", { force: true }); await p.waitForTimeout(600); ok(await p.locator(".apanel:not([hidden]) .iam-head").count() === 1 && await p.locator(".apanel .alist-row").count() > 0, `${t}: area panel with I am headline and dated goals`); await p.keyboard.press("Escape"); await p.waitForTimeout(300); ok(await p.locator(".dfilter").isVisible(), `${t}: area zoom with a visible back control`); await p.click(".dfilter"); await p.waitForTimeout(400);
  await p.locator(".flower .dot").first().click({ force: true }); await p.waitForTimeout(600); ok(await p.locator(".drawer:not([hidden])").count() > 0, `${t}: goal detail opens in 1 tap on a mark`);
  await ctx.close();
}
await b.close(); process.exit(bad ? 1 : 0);
