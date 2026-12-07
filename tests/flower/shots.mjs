// Real screenshots. Usage: node tests/flower/shots.mjs <base> <outdir> [owner|demo] [frames]
// GOALS_PASSWORD / DEMO_PASSWORD from the environment. Sizes x themes, plus the opening frames at a phone size.
import { createRequire } from "node:module";
import fs from "node:fs";
const require = createRequire("/Users/rileyrosebee/rileyrosebee.com/private/gate/");
const { chromium } = require("playwright");
const [base, out, role = "owner", frames = ""] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.HOME + "/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell" });
const SIZES = [[1440, 900], [1920, 1080], [1024, 768], [390, 844], [360, 740]];
const pw = role === "demo" ? process.env.DEMO_PASSWORD : process.env.GOALS_PASSWORD;
async function open(w, h, theme, skipIntro = true) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 }); const p = await ctx.newPage();
  await p.addInitScript(([t, s]) => { try { localStorage.setItem("goals_theme", t); sessionStorage.setItem("welcome_seen", "1"); if (s) sessionStorage.setItem("goals_intro", "1"); } catch {} }, [theme, skipIntro]);
  const errs = []; p.on("console", (m) => { if (["error", "warning"].includes(m.type())) errs.push(m.text().slice(0, 140)); }); p.on("pageerror", (e) => errs.push("pageerror " + e.message.slice(0, 140)));
  await p.goto(base + "/goals/"); await p.fill("#pw", pw); await p.click("button[type=submit]"); await p.waitForSelector(".bloom"); await p.mouse.move(3, 3);
  return { ctx, p, errs };
}
if (frames) {
  const { ctx, p } = await open(390, 844, "light", false); const t0 = Date.now();
  for (const t of [0, 0.5, 1.5, 3, 5, 7]) { const wait = t * 1000 - (Date.now() - t0); if (wait > 0) await p.waitForTimeout(wait); await p.screenshot({ path: `${out}/opening-${String(t).replace(".", "_")}s.png` }); }
  await ctx.close();
} else for (const theme of ["light", "dark"]) for (const [w, h] of SIZES) {
  const { ctx, p, errs } = await open(w, h, theme); await p.waitForTimeout(900); const t = `${theme === "light" ? "dawn" : "twilight"}-${w}x${h}`;
  await p.screenshot({ path: `${out}/landing-${t}.png` });
  if (theme === "light" || w === 390) {
    const seed = p.locator(".b-g").nth(3); await seed.click({ force: true }).catch(() => {}); await p.waitForTimeout(700); await p.screenshot({ path: `${out}/tap-${t}.png` }); await p.keyboard.press("Escape");
    await p.locator(".b-lab").nth(1).click({ force: true }).catch(() => {}); await p.waitForTimeout(1300); await p.screenshot({ path: `${out}/area-${t}.png` }); await p.keyboard.press("Escape"); await p.waitForTimeout(900);
    await p.locator(".b-hubbtn").click({ force: true }).catch(() => {}); await p.waitForTimeout(1200); await p.screenshot({ path: `${out}/iam-${t}.png` }); await p.keyboard.press("Escape"); await p.waitForTimeout(500);
    await p.click(".dmenu"); await p.waitForTimeout(700); await p.screenshot({ path: `${out}/menu-${t}.png` });
  }
  console.log(t, "console problems:", errs.length, errs.slice(0, 2).join(" | "));
  await ctx.close();
}
await b.close();
