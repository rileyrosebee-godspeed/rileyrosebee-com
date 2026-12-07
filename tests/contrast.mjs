// Samples the real pixels behind every text element (text hidden, element boxes read back) and reports the worst contrast per theme.
// Demo role only. Usage: DEMO_PASSWORD=... node tests/contrast.mjs <base> [outJson]
import { createRequire } from "node:module";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
const require = createRequire(process.env.GATE_NM || "/Users/rileyrosebee/rileyrosebee.com/private/gate/");
const { chromium } = require("playwright");
const [base, outJson] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.HOME + "/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell" });
const results = [];
for (const theme of ["light", "dark"]) for (const [w, h] of [[1440, 900], [390, 844]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage();
  await p.addInitScript((t) => { localStorage.setItem("goals_theme", t); localStorage.setItem("goals_legend_seen", "1"); sessionStorage.setItem("welcome_seen", "1"); }, theme);
  await p.goto(base + "/goals/"); await p.fill("#pw", process.env.DEMO_PASSWORD); await p.click("button[type=submit]"); await p.waitForSelector(".dash"); await p.mouse.move(2, 2); await p.waitForTimeout(3600);
  for (const state of ["dash", "menu", "checkin", "progress", "programs"]) {
    if (state === "menu") { await p.click(".dmenu"); await p.waitForTimeout(300); }
    if (state === "checkin") { await p.keyboard.press("Escape"); await p.click(".dmenu"); await p.click("#today-open"); await p.waitForTimeout(500); }
    if (state === "progress") { await p.click("#today-close"); await p.click(".dmenu"); await p.click("#more-open"); await p.click("#open-progress"); await p.waitForTimeout(600); }
    if (state === "programs") { await p.click("#ov-close"); await p.click(".dmenu"); await p.click("#more-open"); await p.click("#programs-open"); await p.waitForSelector(".prog:not([hidden]) .orb"); await p.click('.orb[data-n="2"]'); await p.waitForTimeout(400); }
    for (const wait of [0, 4000]) {   // two animation states
      if (wait) await p.waitForTimeout(wait);
      const items = await p.evaluate((state) => {
        const out = [];
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        const seen = new Set();
        while (walker.nextNode()) {
          const n = walker.currentNode; if (!n.textContent.trim()) continue; const e = n.parentElement; if (!e || seen.has(e)) continue; seen.add(e);
          if (e.closest("[hidden], .sr, script, style")) continue;
          if (state === "programs" && !e.closest(".prog")) continue;
          if (state === "programs") { const pb = document.querySelector(".prog-body").getBoundingClientRect(); const q = e.getBoundingClientRect(); if (e.closest(".prog-body") && (q.top < pb.top || q.bottom > pb.bottom)) continue; }
          const cs = getComputedStyle(e); if (cs.visibility === "hidden" || cs.display === "none") continue;
          let op = 1; for (let x = e; x; x = x.parentElement) op *= Number(getComputedStyle(x).opacity);
          if (op < 0.5) continue;   // dimmed or fading marks are decorative states
          const rg = document.createRange(); rg.selectNodeContents(n); const r = rg.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
          const isSvg = e instanceof SVGElement; const col = isSvg ? cs.fill : cs.color;
          if (e instanceof SVGElement) { const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); const sv = e.ownerSVGElement; if (top && sv && !sv.contains(top)) continue; }
          if (!(e instanceof SVGElement)) { const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (top && !e.contains(top) && !top.contains(e)) continue; }
          out.push({ t: n.textContent.trim().slice(0, 28), cls: e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className, x: r.left, y: r.top, w: r.width, h: r.height, col, fs: parseFloat(cs.fontSize), fw: Number(cs.fontWeight) });
        }
        return out;
      }, state);
      await p.evaluate(() => { window.__hid = []; document.querySelectorAll("body *").forEach((e) => { const k = e instanceof SVGElement ? "fill" : "color"; if (e instanceof SVGElement && !/^(text|tspan)$/i.test(e.tagName)) return; window.__hid.push([e, k, e.style.getPropertyValue(k)]); e.style.setProperty("text-decoration-color", "transparent", "important"); e.style.setProperty(k, "transparent", "important"); if (e.placeholder) { e.dataset.ph = e.placeholder; e.placeholder = ""; } }); });
      fs.writeFileSync("/tmp/contrast_shot.png", await p.screenshot()); fs.writeFileSync("/tmp/contrast_items.json", JSON.stringify(items));
      const worst = JSON.parse(execFileSync("python3", [new URL("./contrast_sample.py", import.meta.url).pathname, "/tmp/contrast_shot.png", "/tmp/contrast_items.json"], { maxBuffer: 1e8 }));
      await p.evaluate(() => { for (const [e, k, v] of window.__hid) { if (v) e.style.setProperty(k, v); else e.style.removeProperty(k); if (e.dataset && e.dataset.ph) e.placeholder = e.dataset.ph; } });
      for (const r of worst) results.push({ theme, size: `${w}x${h}`, state, wait, ...r });
    }
    if (state === "programs") { await p.keyboard.press("Escape"); await p.waitForTimeout(300); }
  }
  await ctx.close();
}
await b.close();
for (const theme of ["light", "dark"]) {
  const rs = results.filter((r) => r.theme === theme); const fails = rs.filter((r) => r.ratio < r.need);
  const min = rs.reduce((a, r) => (r.ratio < a.ratio ? r : a), rs[0]);
  console.log(`${theme}: ${rs.length} text samples, worst ${min.ratio}:1 ("${min.t}" ${min.size} ${min.state}), below AA: ${fails.length}`);
  for (const f of fails.slice(0, 12)) console.log("   FAIL", f.cls, f.x, f.y, f.ratio, "need", f.need, JSON.stringify(f.t), f.size, f.state, f.fs + "px");
}
if (outJson) fs.writeFileSync(outJson, JSON.stringify(results));
