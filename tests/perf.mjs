// Throttled first paint, layout shift, and frame rate while the abundance motion runs. Demo role. Usage: DEMO_PASSWORD=... node tests/perf.mjs <base>
import { createRequire } from "node:module";
const require = createRequire(process.env.GATE_NM || "/Users/rileyrosebee/rileyrosebee.com/private/gate/");
const { chromium } = require("playwright");
const [base] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.HOME + "/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell" });
for (const [name, w, h, cpu, down, lat] of [["mobile throttled (4x CPU, 1.6 Mbps)", 390, 844, 4, 200000, 150], ["desktop", 1440, 900, 1, 0, 0]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 500, hasTouch: w < 500 }); const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  await p.addInitScript(() => { localStorage.setItem("goals_theme", "light"); localStorage.setItem("goals_legend_seen", "1"); sessionStorage.setItem("welcome_seen", "1"); window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: "layout-shift", buffered: true }); });
  // log in unthrottled, then reload throttled with the session cookie
  await p.goto(base + "/goals/"); await p.fill("#pw", process.env.DEMO_PASSWORD); await p.click("button[type=submit]"); await p.waitForSelector(".dash");
  if (cpu > 1) { await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu }); await cdp.send("Network.enable"); await cdp.send("Network.emulateNetworkConditions", { offline: false, downloadThroughput: down, uploadThroughput: down / 2, latency: lat }); }
  const t0 = Date.now(); await p.goto(base + "/goals/", { waitUntil: "commit" }); await p.waitForSelector(".dash .flower .dot", { timeout: 60000 });
  await p.waitForTimeout(400); const fp = await p.evaluate(() => { const e = performance.getEntriesByType("paint"); return Object.fromEntries(e.map((x) => [x.name, Math.round(x.startTime)])); });
  const shown = Date.now() - t0;
  await p.waitForTimeout(1500);
  const fps = await p.evaluate(() => new Promise((res) => { let n = 0, worst = 0, last = performance.now(); const t0 = last; const f = (t) => { n++; worst = Math.max(worst, t - last); last = t; if (t - t0 < 4000) requestAnimationFrame(f); else res({ fps: Math.round(n / ((t - t0) / 1000)), worstFrameMs: Math.round(worst) }); }; requestAnimationFrame(f); }));
  const cls = await p.evaluate(() => Math.round(window.__cls * 1000) / 1000);
  console.log(name, "| first paint", fp["first-paint"], "ms, first contentful paint", fp["first-contentful-paint"], "ms, flower with marks visible", shown, "ms | layout shift", cls, "| animation", JSON.stringify(fps));
  await ctx.close();
}
await b.close();
