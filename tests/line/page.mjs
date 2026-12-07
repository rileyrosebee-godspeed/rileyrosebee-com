// The Line page, demo and owner, at phone and desktop sizes. Usage: node tests/line/page.mjs <base> <outdir>   (env DEMO_PASSWORD, GOALS_PASSWORD)
import { createRequire } from "node:module";
const require = createRequire("/Users/rileyrosebee/rileyrosebee.com/private/gate/");
const { chromium } = require("playwright");
const [base, out] = process.argv.slice(2); let bad = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) bad++; };
const b = await chromium.launch({ executablePath: process.env.HOME + "/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell" });
for (const role of ["demo", "owner"]) for (const [w, h] of [[1440, 900], [390, 844]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage(); const t = `${role} ${w}`;
  await p.addInitScript(() => { try { sessionStorage.setItem("welcome_seen", "1"); localStorage.setItem("goals_caption_seen", "1"); } catch {} });
  await p.goto(base + "/goals/"); await p.fill("#pw", role === "demo" ? process.env.DEMO_PASSWORD : process.env.GOALS_PASSWORD); await p.click("button[type=submit]"); await p.waitForSelector(".dash");
  await p.waitForTimeout(800);
  await p.click(".dmenu"); await p.click("#open-line"); await p.waitForTimeout(500);
  ok(await p.locator(".ld").count() === 31, `${t}: 31 day dot grid`);
  if (role === "demo") {
    ok(await p.locator(".phone .lb").count() >= 10 && /Sample/.test(await p.locator(".lnote").textContent()), `${t}: phone frame labelled Sample with texts`);
    await p.click(".lplay"); await p.waitForTimeout(300); const early = await p.locator(".phone .lb").count();
    await p.waitForTimeout(11000); ok(early <= 3 && await p.locator(".phone .lb").count() >= 12, `${t}: play reveals them one by one (${early} then all)`);
    const txt = await p.locator(".linepage").textContent(); ok(!/lightyear|susanne|brett/i.test(txt), `${t}: no founder or Lightyear naming`);
  } else ok(await p.locator(".lthread").count() === 1, `${t}: last exchanges panel`);
  const sc = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight); ok(sc <= 1, `${t}: no document scroll (${sc})`);
  await p.screenshot({ path: `${out}/${role}-${w}.png` }); await ctx.close();
}
await b.close(); process.exit(bad ? 1 : 0);
