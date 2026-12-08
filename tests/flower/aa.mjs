// WCAG AA on real sampled pixels. Hides the text, screenshots, then takes the worst contrast under every text box.
// Usage: node tests/flower/aa.mjs <base>   (needs python3 + Pillow; GOALS_PASSWORD in env)
import { createRequire } from "node:module"; import { execFileSync } from "node:child_process"; import fs from "node:fs";
const { chromium } = createRequire(process.env.PW_DIR || "/private/tmp/claude-501/s/287664215265/scratchpad/pw/")("playwright");
const base = process.argv[2], tmp = fs.mkdtempSync("/private/tmp/claude-501/s/287664215265/scratchpad/aa-");
const b = await chromium.launch({ executablePath: process.env.HOME + "/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell" });
let fail = 0, n = 0;
for (const theme of ["light", "dark"]) for (const [w, h] of [[1440, 900], [390, 844]]) for (const state of ["landing", "menu", "tap"]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, bypassCSP: true }), p = await ctx.newPage();
  await p.addInitScript(([t]) => { localStorage.setItem("goals_theme", t); sessionStorage.setItem("welcome_seen", "1"); sessionStorage.setItem("goals_intro", "1"); }, [theme]);
  await p.goto(base + "/goals/"); await p.fill("#pw", process.env.GOALS_PASSWORD); await p.click("button[type=submit]"); await p.waitForSelector(".bloom"); await p.mouse.move(3, 3); await p.waitForTimeout(1000);
  if (state === "menu") { await p.click(".dmenu"); await p.waitForTimeout(700); } if (state === "tap") { await p.locator(".b-g").nth(3).click({ force: true }); await p.waitForTimeout(700); }
  await p.addStyleTag({ content: "*{animation:none!important;transition:none!important}" });
  const boxes = await p.evaluate(() => {
    const out = [], seen = new Set(), walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const t = walker.currentNode, s = t.textContent.trim(); if (!s) continue; const e = t.parentElement; if (!e || seen.has(e)) continue; seen.add(e);
      const cs = getComputedStyle(e), r = (() => { const rg = document.createRange(); rg.selectNodeContents(t); return rg.getBoundingClientRect(); })();
      if (cs.visibility === "hidden" || cs.display === "none" || r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
      let o = 1, n = e; while (n && n !== document.body) { o *= +getComputedStyle(n).opacity; n = n.parentElement; } if (o < 0.3) continue;
      if (e.closest("[hidden]") || e.closest(".sr, .skip, .boot") || e.getAttribute("aria-hidden") === "true") continue;
      { const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!top || !(top === e || e.contains(top) || top.contains(e))) continue; }
      const isSvg = e instanceof SVGElement, col = isSvg ? cs.fill : cs.color;
      const ink = isSvg ? [r.top + r.height * 0.22, r.height * 0.56] : [r.top, r.height];   // SVG text: the cap-height band, not the whole line box
      out.push({ t: s.slice(0, 30), x: r.left, y: ink[0], w: r.width, h: ink[1], col, fs: parseFloat(cs.fontSize), fw: +cs.fontWeight || 400, cls: e.className?.baseVal ?? e.className });
      e.dataset.aa = "1";
    }
    return out;
  });
  await p.addStyleTag({ content: "[data-aa]{color:transparent!important;fill:transparent!important}" });
  const png = `${tmp}/s.png`, js = `${tmp}/b.json`; await p.screenshot({ path: png }); fs.writeFileSync(js, JSON.stringify(boxes));
  const res = JSON.parse(execFileSync("python3", ["tests/contrast_sample.py", png, js], { maxBuffer: 1e7 }));
  const bad = res.filter((r) => r.ratio < r.need); n += res.length;
  console.log(`${theme} ${w}x${h} ${state}: ${res.length} text boxes, worst ${Math.min(...res.map((r) => r.ratio))}, ${bad.length} below AA`);
  for (const r of bad) { console.log("   LOW", r.ratio, "need", r.need, JSON.stringify(r.t), r.cls); fail++; }
  await ctx.close();
}
await b.close(); console.log(fail ? `${fail} failures of ${n}` : `AA PASS on ${n} text boxes`); process.exit(fail ? 1 : 0);
