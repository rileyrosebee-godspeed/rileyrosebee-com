// Demo-only screenshots. Usage: DEMO_PASSWORD=... node tests/shot.mjs <baseUrl> <outDir> [w,h,theme ...]
import { createRequire } from "node:module";
const require = createRequire(process.env.GATE_NM || "/Users/rileyrosebee/rileyrosebee.com/private/gate/");
const { chromium } = require("playwright");
const [base, out, ...specs] = process.argv.slice(2);
const list = (specs.length ? specs : ["1440,900,dark"]).map((s) => s.split(","));
const b = await chromium.launch({ executablePath: process.env.HOME + "/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell" });
for (const [w, h, theme] of list) {
  const ctx = await b.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
  const p = await ctx.newPage(); const errs = [];
  p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); }); p.on("pageerror", (e) => errs.push(String(e)));
  await p.addInitScript((t) => { try { localStorage.setItem("goals_theme", t); localStorage.setItem("goals_legend_seen", "1"); sessionStorage.setItem("welcome_seen", "1"); } catch {} }, theme);
  await p.goto(base + "/goals/"); await p.fill("#pw", process.env.DEMO_PASSWORD); await p.click("button[type=submit]");
  await p.waitForSelector(".dash", { timeout: 8000 }); await p.mouse.move(2, 2); await p.waitForTimeout(3600);
  const dims = await p.evaluate(() => ({ sh: document.documentElement.scrollHeight, ih: innerHeight, sw: document.documentElement.scrollWidth, iw: innerWidth }));
  await p.screenshot({ path: `${out}/dash-${w}x${h}-${theme}.png` });
  const ov = await p.evaluate(() => [...document.querySelectorAll('.dleft,.dright,.sbody')].filter((e) => e.offsetParent).map((e) => [e.className, e.scrollHeight, e.clientHeight]));
  console.log(w, h, theme, JSON.stringify(dims), JSON.stringify(ov), errs.slice(0, 4));
  await ctx.close();
}
await b.close();
