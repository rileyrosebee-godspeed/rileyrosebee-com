// axe A/AA on the demo dashboard, both themes, 390 and 1440. Usage: DEMO_PASSWORD=... node tests/axe.mjs <base>
import { createRequire } from "node:module";
import fs from "node:fs";
const gate = process.env.GATE_NM || "/Users/rileyrosebee/rileyrosebee.com/private/gate/";
const require = createRequire(gate); const { chromium } = require("playwright");
const axeSrc = fs.readFileSync(gate + "node_modules/axe-core/axe.min.js", "utf8");
const exe = process.env.HOME + "/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell";
const base = process.argv[2]; let bad = 0;
const b = await chromium.launch({ executablePath: exe });
for (const [w, h] of [[390, 844], [1440, 900]]) for (const theme of ["dark", "light"]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, bypassCSP: true }); const p = await ctx.newPage();
  await p.addInitScript((t) => { try { localStorage.setItem("goals_theme", t); sessionStorage.setItem("welcome_seen", "1"); sessionStorage.setItem("goals_intro", "1"); localStorage.setItem("goals_legend_seen", "1"); } catch {} }, theme);
  await p.goto(base + "/goals/"); await p.fill("#pw", process.env.DEMO_PASSWORD); await p.click("button[type=submit]"); await p.waitForSelector(".dash"); await p.waitForTimeout(600);
  await p.addScriptTag({ content: axeSrc });
  const v = await p.evaluate(async () => (await axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((x) => ({ id: x.id, n: x.nodes.length, t: x.nodes.slice(0, 2).map((n) => n.target.join(" ") + " :: " + (n.any[0]?.message || "").slice(0, 90)) })));
  if (v.length) bad++; console.log(v.length ? "FAIL" : "PASS", `${w} ${theme}`, JSON.stringify(v)); await ctx.close();
}
await b.close(); process.exit(bad ? 1 : 0);
