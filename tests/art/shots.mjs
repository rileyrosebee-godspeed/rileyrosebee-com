// Screens at five sizes plus a short wide window. Usage: node tests/art/shots.mjs <base> <outdir> [role]   (env GOALS_PASSWORD / DEMO_PASSWORD)
import { createRequire } from "node:module";
const require = createRequire("/Users/rileyrosebee/rileyrosebee.com/private/gate/");
const { chromium } = require("playwright");
const [base, out, role = "owner"] = process.argv.slice(2);
const SIZES = [[1440, 900], [1280, 720], [1024, 768], [390, 844], [360, 740], [1568, 587]];
const b = await chromium.launch({ executablePath: process.env.HOME + "/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell" });
const tryDo = async (f) => { try { await f(); return true; } catch { return false; } };
for (const [w, h] of SIZES) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage(); const t = `${w}x${h}`;
  await p.addInitScript(() => { try { sessionStorage.setItem("welcome_seen", "1"); localStorage.setItem("goals_caption_seen", "1"); } catch {} });
  await p.goto(base + "/goals/"); await p.fill("#pw", role === "demo" ? process.env.DEMO_PASSWORD : process.env.GOALS_PASSWORD); await p.click("button[type=submit]"); await p.waitForSelector(".dash"); await p.mouse.move(2, 2); await p.waitForTimeout(3600);
  await p.screenshot({ path: `${out}/${t}-landing.png` });
  const sc = await p.evaluate(() => ({ doc: document.documentElement.scrollHeight - innerHeight, dock: (() => { const e = document.querySelector("#checkin-btn"); if (!e) return null; const r = e.getBoundingClientRect(); return Math.round(r.bottom) <= innerHeight; })() }));
  console.log(t, "doc scroll", sc.doc, "check-in visible", sc.dock);
  if (await tryDo(() => p.click(".dmenu"))) { await p.waitForTimeout(400); await p.screenshot({ path: `${out}/${t}-menu.png` }); }
  if (await tryDo(() => p.click("#open-line"))) { await p.waitForTimeout(700); await p.screenshot({ path: `${out}/${t}-line.png` }); await tryDo(() => p.click("#ov-close")); }
  await tryDo(() => p.keyboard.press("Escape"));
  if (await tryDo(() => p.locator(".hub, .hubbtn, .hub-name").first().click({ force: true, timeout: 2000 }))) { await p.waitForTimeout(600); await p.screenshot({ path: `${out}/${t}-hub.png` }); await tryDo(() => p.keyboard.press("Escape")); }
  if (await tryDo(() => p.locator(".plabel").nth(1).click({ force: true, timeout: 2000 }))) { await p.waitForTimeout(800); await p.screenshot({ path: `${out}/${t}-area.png` }); }
  await ctx.close();
}
await b.close();
