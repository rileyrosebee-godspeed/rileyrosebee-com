// The Line card in the Menu, demo and owner, phone and desktop: it shows words, never dots, counts, streaks or scores, and never names the founders or their company.
// Usage: GOALS_PASSWORD=.. DEMO_PASSWORD=.. node tests/line/page.mjs <preview base>
import { createRequire } from "node:module";
const require = createRequire(process.env.PW_DIR || "/private/tmp/claude-501/s/287664215265/scratchpad/pw/");
const { chromium } = require("playwright");
const exe = process.env.HOME + "/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell";
const base = process.argv[2]; let bad = 0;
if (!/pages\.dev/.test(base || "")) { console.log("Give a preview URL."); process.exit(2); }
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) bad++; };
const b = await chromium.launch({ executablePath: exe });
for (const role of ["demo", "owner"]) for (const [w, h] of [[1440, 900], [390, 844]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } }), p = await ctx.newPage(), t = `${role} ${w}`;
  await p.addInitScript(() => { try { sessionStorage.setItem("welcome_seen", "1"); sessionStorage.setItem("goals_intro", "1"); } catch {} });
  await p.goto(base + "/goals/"); await p.fill("#pw", role === "demo" ? process.env.DEMO_PASSWORD : process.env.GOALS_PASSWORD); await p.click("button[type=submit]"); await p.waitForSelector(".dash");
  await p.waitForTimeout(800); await p.click(".dmenu"); await p.waitForTimeout(900);
  const all = await p.locator(".mdash").textContent(), a = all.search(/The Line/i), z = all.search(/My I ams/i), txt = a >= 0 ? all.slice(a, z > a ? z : a + 1500) : "";   // the Line card only; the demo Menu has none
  ok(await p.locator(".ld, .ldots").count() === 0, `${t}: no dot grid`);
  ok(!/days running|streak|31 days|percent|%|score/i.test(txt), `${t}: no counts, streaks or scores in the Line card`);
  ok(!/lightyear|susanne|brett/i.test(txt), `${t}: no founder or Lightyear naming in the Line card`);
  if (role === "owner") ok(/The Line/i.test(txt), `${t}: the Line card is there`);
  await ctx.close();
}
await b.close(); process.exit(bad ? 1 : 0);
