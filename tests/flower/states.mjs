// Every screen and state a finished product needs, shot in both themes. Usage: node tests/flower/states.mjs <base> <outdir>
import { createRequire } from "node:module"; import fs from "node:fs";
const { chromium } = createRequire("/Users/rileyrosebee/rileyrosebee.com/private/gate/")("playwright");
const [base, out] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.HOME + "/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell" });
async function session(w, h, theme, reduced = false) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, reducedMotion: reduced ? "reduce" : "no-preference" }), p = await ctx.newPage();
  await p.addInitScript(([t]) => { localStorage.setItem("goals_theme", t); sessionStorage.setItem("welcome_seen", "1"); sessionStorage.setItem("goals_intro", "1"); localStorage.setItem("goals_legend_seen", "1"); }, [theme]);
  await p.goto(base + "/goals/"); await p.fill("#pw", process.env.GOALS_PASSWORD); await p.click("button[type=submit]"); await p.waitForSelector(".bloom"); await p.mouse.move(3, 3); await p.waitForTimeout(1100); return { ctx, p };
}
const shot = async (p, name) => { await p.waitForTimeout(700); await p.screenshot({ path: `${out}/${name}.png` }); };
const menu = async (p) => { if (!(await p.locator("#dnav:not([hidden])").count())) { await p.click(".dmenu"); await p.waitForTimeout(600); } };
const back = async (p) => { await p.keyboard.press("Escape"); await p.waitForTimeout(500); if (await p.locator("#dnav:not([hidden])").count()) { await p.keyboard.press("Escape"); await p.waitForTimeout(400); } };
for (const [theme, tag] of [["light", "dawn"], ["dark", "twilight"]]) for (const [w, h] of [[1440, 900], [390, 844]]) {
  const { ctx, p } = await session(w, h, theme), t = `${tag}-${w}`;
  const run = async (name, fn) => { try { await fn(); await shot(p, `${name}-${t}`); } catch (e) { console.log("skip", name, t, String(e).slice(0, 70)); } };
  await run("s1-checkin", async () => { await p.click(".lcta .dprimary, .lbtn"); });
  await back(p);
  await run("s2-goal-open", async () => { await p.locator(".b-g").nth(3).click({ force: true }); await p.waitForTimeout(500); await p.click(".bc-open"); });
  await back(p); await p.keyboard.press("Escape");
  await run("s3-area-edit", async () => { await p.locator(".b-lab").nth(1).click({ force: true }); await p.waitForTimeout(1300); await p.click(".apanel .iam-edit, .apanel button:has-text('Edit')"); });
  await back(p);
  await run("s4-menu-full", async () => { await menu(p); await p.evaluate(() => { const m = document.querySelector("#dnav"); m.scrollTop = m.scrollHeight; }); });
  await run("s5-guide", async () => { await menu(p); await p.click("#guide-open"); });
  await back(p);
  await run("s6-line", async () => { await menu(p); await p.click("#open-line"); });
  await back(p);
  await run("s7-review", async () => { await menu(p); await p.click("#open-review"); });
  await back(p);
  await run("s8-progress", async () => { await menu(p); await p.click("#open-progress"); });
  await back(p);
  await run("s9-focus-ring", async () => { await p.keyboard.press("Tab"); await p.keyboard.press("Tab"); await p.keyboard.press("Tab"); });
  await ctx.close();
}
{ const { ctx, p } = await session(1440, 900, "light", true); await shot(p, "s10-reduced-motion-dawn-1440"); await p.locator(".b-g").nth(3).hover({ force: true }); await shot(p, "s11-hover-card-dawn-1440"); await ctx.close(); }
await b.close();
