// Full daily check-in from a cold load, timed. Demo role. Counts one action per tap, and typing plus Enter as one action.
import { createRequire } from "node:module";
const require = createRequire(process.env.GATE_NM || "/Users/rileyrosebee/rileyrosebee.com/private/gate/");
const { chromium } = require("playwright");
const exe = process.env.HOME + "/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell";
const base = process.argv[2];
const b = await chromium.launch({ executablePath: exe });
for (const [w, h, label] of [[1440, 900, "desktop"], [390, 844, "mobile"]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage();
  await p.addInitScript(() => { try { sessionStorage.setItem("welcome_seen", "1"); sessionStorage.setItem("goals_intro", "1"); localStorage.setItem("goals_legend_seen", "1"); } catch {} });
  await p.goto(base + "/goals/"); await p.fill("#pw", process.env.DEMO_PASSWORD); await p.click("button[type=submit]"); await p.waitForSelector(".dash");
  await p.request.post(base + "/api/demo/reset", { headers: { Origin: base, "Content-Type": "application/json" }, data: {} }).catch(() => {});
  await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("goals_focus_")) localStorage.removeItem(k); });
  await p.reload(); await p.waitForSelector(".dash");   // cold load, logged in
  const t0 = Date.now(); let actions = 0;
  const tap = async (sel) => { await p.locator(sel).first().click(); actions++; };
  const rings = async () => (await p.locator(".rtext").first().textContent()).trim();
  const before = await rings();
  await tap("#checkin-btn");   // the first tap: Check in opens the plan. The focus goal is already the next step.
  const toggles = p.locator(".ptog:not(.on):not(.auto)");
  for (let i = 0; i < 3; i++) { await p.locator(".ptog:not(.on):not(.auto)").first().click(); actions++; }
  console.log(`  ${label}: taps after the first to be checked in: ${actions - 1} (checked in = practices at the line; the win or thanks line below is optional)`);
  await p.fill("#dash-note", "Coffee on the porch"); await p.press("#dash-note", "Enter"); actions++;
  await p.waitForFunction(() => document.querySelector(".rtext")?.textContent.trim() === "3 of 3", null, { timeout: 5000 }).catch(() => {});
  const ms = Date.now() - t0, after = await rings();
  console.log(`${label}: ring ${before} -> ${after}, ${actions} actions, ${(ms / 1000).toFixed(1)} s of scripted time (a person adds reading time; the app adds no waiting)`);
  await ctx.close();
}
await b.close();
