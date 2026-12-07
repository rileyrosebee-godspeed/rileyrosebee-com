// Screens for review: landing, menu, check-in, progress, focus, in both themes. Usage: DEMO_PASSWORD=... node tests/simple-shots.mjs <base> <outdir> [sizes like 1440x900,390x844] [dark]
import { createRequire } from "node:module";
const require = createRequire("/Users/rileyrosebee/rileyrosebee.com/private/gate/");
const { chromium } = require("playwright");
const [base, out, sizes = "1440x900,390x844"] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.HOME + "/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell" });
for (const sz of sizes.split(",")) for (const theme of ["light", "dark"]) {
  const [w, h] = sz.split("x").map(Number);
  const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage();
  await p.addInitScript((t) => { try { sessionStorage.setItem("welcome_seen", "1"); localStorage.setItem("goals_theme", t); } catch {} }, theme);
  await p.goto(base + "/goals/"); await p.fill("#pw", process.env.DEMO_PASSWORD); await p.click("button[type=submit]"); await p.waitForSelector(".dash"); await p.request.post(base + "/api/demo/reset", { headers: { Origin: base, "Content-Type": "application/json" }, data: {} }).catch(() => {}); await p.reload(); await p.waitForSelector(".dash"); await p.mouse.move(2, 2); await p.waitForTimeout(3500);
  const shot = (n) => p.screenshot({ path: `${out}/${sz}-${theme}-${n}.png` });
  await shot("landing");
  await p.click(".dmenu"); await p.waitForTimeout(300); await shot("menu"); await p.keyboard.press("Escape");
  await p.click(".dmenu"); await p.click("#today-open"); await p.waitForTimeout(500); await shot("checkin"); await p.click("#today-close");
  await p.click(".dmenu"); await p.click("#more-open"); await p.click("#open-progress"); await p.waitForTimeout(500); await shot("progress"); await p.click("#ov-close");
  await p.click(".plabel >> nth=1", { force: true }); await p.waitForTimeout(900); await shot("focus");
  await ctx.close();
}
await b.close();
