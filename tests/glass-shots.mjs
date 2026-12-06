// Demo-only glass screenshots: the Programs drawer, a principle opened, the focus zoom, the mobile sheet. Usage: DEMO_PASSWORD=... node tests/glass-shots.mjs <base> <outDir>
import { createRequire } from "node:module";
const require = createRequire(process.env.GATE_NM || "/Users/rileyrosebee/rileyrosebee.com/private/gate/");
const { chromium } = require("playwright");
const [base, out] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.HOME + "/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell" });
async function open(w, h, theme) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage(); const errs = [];
  p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); }); p.on("pageerror", (e) => errs.push(String(e)));
  await p.addInitScript((t) => { localStorage.setItem("goals_theme", t); localStorage.setItem("goals_legend_seen", "1"); sessionStorage.setItem("welcome_seen", "1"); }, theme);
  await p.goto(base + "/goals/"); await p.fill("#pw", process.env.DEMO_PASSWORD); await p.click("button[type=submit]"); await p.waitForSelector(".dash"); await p.waitForTimeout(3600);
  return { ctx, p, errs };
}
for (const [w, h, theme] of [[1440, 900, "light"], [1440, 900, "dark"], [390, 844, "light"]]) {
  const { ctx, p, errs } = await open(w, h, theme);
  if (w > 800) await p.click("#programs-open"); else { await p.click(".dmenu"); await p.click("#programs-open"); }
  await p.waitForSelector(".prog:not([hidden]) .orb"); await p.waitForTimeout(500);
  await p.screenshot({ path: `${out}/programs-${w}x${h}-${theme}.png` });
  await p.click('.orb[data-n="3"]'); await p.waitForTimeout(300);
  await p.screenshot({ path: `${out}/principle-${w}x${h}-${theme}.png` });
  await p.click("#use-today"); await p.waitForTimeout(500);
  const pr = await p.evaluate(() => document.querySelector(".tprompt") && !document.querySelector(".tprompt").hidden);
  await p.screenshot({ path: `${out}/after-use-${w}x${h}-${theme}.png` });
  console.log(w, h, theme, "prompt shown:", pr, errs.slice(0, 3));
  await ctx.close();
}
for (const [w, h, theme] of [[1440, 900, "light"], [390, 844, "light"]]) {
  const { ctx, p, errs } = await open(w, h, theme);
  await p.click('.plabel[data-slot="1"]'); await p.waitForTimeout(900);
  await p.screenshot({ path: `${out}/focus-${w}x${h}-${theme}.png` });
  // every mark must sit inside the visible frame
  const bad = await p.evaluate(() => { const f = document.querySelector(".fig").getBoundingClientRect(); return [...document.querySelectorAll(".flower .dot:not(.late)")].filter((d) => { const r = d.querySelector(".dbody circle, circle.dbody").getBoundingClientRect(); return r.left < f.left || r.right > f.right || r.top < f.top || r.bottom > f.bottom; }).length; });
  console.log("focus", w, h, "marks outside frame:", bad, errs.slice(0, 3));
  await ctx.close();
}
await b.close();
