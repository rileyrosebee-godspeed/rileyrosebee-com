// Cross-browser smoke: Chromium, Firefox, WebKit at desktop size, plus the iPhone 14 (WebKit) and Pixel 7 (Chromium) device profiles.
// WebKit screenshots inject a stylesheet that the page CSP refuses; that message is a harness artifact and is ignored.
// Usage: node tests/flower/browsers.mjs <base> <outdir>
import { createRequire } from "node:module"; import fs from "node:fs";
const pw = createRequire("/Users/rileyrosebee/rileyrosebee.com/private/gate/")("playwright"); const { chromium, firefox, webkit, devices } = pw;
const [base, out] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const cached = process.env.HOME + "/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell";
const runs = [
  ["chromium-desktop", () => chromium.launch({ executablePath: cached }), { viewport: { width: 1440, height: 900 } }],
  ["firefox-desktop", () => firefox.launch(), { viewport: { width: 1440, height: 900 } }],
  ["webkit-desktop", () => webkit.launch(), { viewport: { width: 1440, height: 900 } }],
  ["iphone14-webkit", () => webkit.launch(), devices["iPhone 14"]],
  ["pixel7-chromium", () => chromium.launch({ executablePath: cached }), devices["Pixel 7"]],
];
let fail = 0;
for (const [name, launch, opt] of runs) {
  let b; try { b = await launch(); } catch (e) { console.log("SKIP", name, String(e).slice(0, 90)); continue; }
  const ctx = await b.newContext(opt), p = await ctx.newPage(), errs = [];
  await p.addInitScript(() => { localStorage.setItem("goals_theme", "light"); sessionStorage.setItem("welcome_seen", "1"); sessionStorage.setItem("goals_intro", "1"); });
  p.on("console", (m) => { if (m.type() === "error" && !/Refused to apply a stylesheet/.test(m.text())) errs.push(m.text().slice(0, 60) + " @" + (m.location().url || "").split("/").pop() + ":" + m.location().lineNumber); }); p.on("pageerror", (e) => errs.push("pageerror " + e.message.slice(0, 120)));
  const res = {};
  try {
    await p.goto(base + "/goals/"); await p.fill("#pw", process.env.GOALS_PASSWORD); await p.click("button[type=submit]"); await p.waitForSelector(".bloom", { timeout: 15000 }); await p.waitForTimeout(1500);
    res.circles = await p.locator(".b-c").count(); res.seeds = await p.locator(".b-g").count(); res.names = await p.locator(".b-name").count();
    res.scroll = await p.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth + 1);
    await p.screenshot({ path: `${out}/${name}-landing.png` });
    await p.locator(".b-g").nth(3).click({ force: true }); await p.waitForTimeout(700); res.card = await p.locator(".bcard:not([hidden])").count(); await p.screenshot({ path: `${out}/${name}-tap.png` }); await p.keyboard.press("Escape");
    await p.locator(".b-lab").nth(1).click({ force: true }); await p.waitForTimeout(1400); res.panel = await p.locator(".apanel").count() > 0; await p.keyboard.press("Escape"); await p.waitForTimeout(800);
    await p.click(".dmenu"); await p.waitForTimeout(700); res.menuCards = await p.locator(".mcard").count(); res.optin = await p.locator(".mopt-in, .mopt").count() > 0; await p.screenshot({ path: `${out}/${name}-menu.png` });
  } catch (e) { res.error = String(e).slice(0, 140); }
  const ok = !res.error && res.circles >= 20 && res.seeds >= 30 && res.names === 6 && res.card === 1 && res.menuCards >= 6 && errs.length === 0;
  console.log(ok ? "PASS" : "FAIL", name, JSON.stringify(res), errs.length ? "errors: " + errs.join(" | ") : ""); if (!ok) fail++;
  await b.close();
}
process.exit(fail ? 1 : 0);
