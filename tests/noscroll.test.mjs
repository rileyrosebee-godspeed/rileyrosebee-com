// Demo dashboard never scrolls the document. Usage: DEMO_PASSWORD=... node tests/noscroll.test.mjs <baseUrl>
import { createRequire } from "node:module";
const require = createRequire(process.env.PW_DIR || process.env.GATE_NM || "/private/tmp/claude-501/s/287664215265/scratchpad/pw/");
const { chromium } = require("playwright");
const exe = process.env.HOME + "/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell";
const base = process.argv[2]; let bad = 0;
const b = await chromium.launch({ executablePath: exe });
for (const [w, h] of [[1440, 900], [1280, 720], [1024, 768], [390, 844], [360, 740]]) for (const theme of ["dark", "light"]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage();
  await p.addInitScript((t) => { try { localStorage.setItem("goals_theme", t); sessionStorage.setItem("welcome_seen", "1"); sessionStorage.setItem("goals_intro", "1"); } catch {} }, theme);
  await p.goto(base + "/goals/"); await p.fill("#pw", process.env.DEMO_PASSWORD); await p.click("button[type=submit]"); await p.waitForSelector(".dash");
  await p.waitForTimeout(700);
  const r = await p.evaluate(() => ({ h: document.documentElement.scrollHeight <= innerHeight, w: document.documentElement.scrollWidth <= innerWidth, panels: [...document.querySelectorAll(".dleft,.dright")].filter((e) => e.offsetParent).every((e) => e.scrollHeight <= e.clientHeight + 1) }));
  const pass = r.h && r.w && r.panels; if (!pass) bad++;
  console.log(pass ? "PASS" : "FAIL", `${w}x${h} ${theme}`, JSON.stringify(r)); await ctx.close();
}
await b.close(); process.exit(bad ? 1 : 0);
