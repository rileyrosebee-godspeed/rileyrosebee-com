// Lists and counts what is visible on the demo landing at first load. Usage: DEMO_PASSWORD=... node tests/landing-count.mjs <base> [json]
import { createRequire } from "node:module";
import fs from "node:fs";
const require = createRequire(process.env.GATE_NM || "/Users/rileyrosebee/rileyrosebee.com/private/gate/");
const { chromium } = require("playwright");
const [base, out] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.HOME + "/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell" });
const res = {};
for (const [w, h] of [[1440, 900], [390, 844]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage();
  await p.addInitScript(() => { try { sessionStorage.setItem("welcome_seen", "1"); } catch {} });
  if (process.env.CAPTION_SEEN) await p.addInitScript(() => { try { localStorage.setItem("goals_caption_seen", "1"); } catch {} });
  await p.goto(base + "/goals/"); await p.fill("#pw", process.env.DEMO_PASSWORD); await p.click("button[type=submit]"); await p.waitForSelector(".dash"); await p.mouse.move(2, 2); await p.waitForTimeout(3600);
  res[`${w}x${h}`] = await p.evaluate(() => {
    const vis = (e) => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 1 && r.height > 1 && cs.visibility !== "hidden" && cs.display !== "none" && !e.closest("[hidden], .sr") && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth && Number(cs.opacity) > 0.05; };
    const label = (e) => (e.getAttribute("aria-label") || e.textContent || "").trim().replace(/\s+/g, " ").slice(0, 46);
    // interactive: buttons, links, inputs, sliders, flower labels, hub. Goal marks counted together as one thing.
    const inter = [...document.querySelectorAll("button, a[href], input, select, textarea, [role=button]")].filter((e) => vis(e) && !e.closest(".dot"));
    const marks = [...document.querySelectorAll(".flower .dot")].filter(vis).length;
    const info = [...document.querySelectorAll(".dverdict, .dchip, .tsub, .tt, .mcell, .dbars li, .qgrid, .demptynote, .nmeta, .nwhy, .tprompt, .dlegend, .dabout, .ct, .vh, .vn, .dbrand, .demo-banner, .nstrip")].filter(vis);
    const regions = [".dtop", ".dverdict", ".figwrap", ".lact"].filter((q) => { const e = document.querySelector(q); return e && vis(e); });
    return { regions, interactive: inter.map((e) => `${e.tagName.toLowerCase()}:${label(e)}`), marks, info: info.map((e) => `${e.className.toString().split(" ")[0]}:${label(e)}`) };
  });
  await p.screenshot({ path: `${process.env.SHOT_DIR || "/tmp"}/landing-${w}x${h}.png` });
  await ctx.close();
}
await b.close();
for (const [k, v] of Object.entries(res)) console.log(k, "regions", v.regions.length, v.regions.join(" "), "| interactive", v.interactive.length, "info blocks", v.info.length, "marks", v.marks);
if (out) fs.writeFileSync(out, JSON.stringify(res, null, 1));
