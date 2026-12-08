// Frame times for the whole opening, real playback, rAF probe. Usage: PW_DIR=... node tests/flower/bloom-frames.mjs
import { openLocal } from "./_local.mjs";
for (const [w, h, tag, rate] of [[390, 844, "390 phone", 1], [390, 844, "390 phone, CPU 4x slower", 4], [1440, 900, "1440", 1], [1440, 900, "1440, CPU 4x slower", 4]]) {
  const { b, p, ctx, errs } = await openLocal(w, h, { mobile: w < 600, dpr: 2 });
  const cdp = await ctx.newCDPSession(p); await cdp.send("Emulation.setCPUThrottlingRate", { rate });
  await p.evaluate(() => { window.__ft = []; let last = 0; const f = (t) => { if (last) window.__ft.push([t, t - last]); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f); new PerformanceObserver((l) => { (window.__lt = window.__lt || []).push(...l.getEntries().map((e) => e.duration)); }).observe({ type: "longtask", buffered: true }); });
  await p.waitForFunction(() => window.__bloom && window.__bloom.start, null, { timeout: 30000 }); await p.waitForFunction(() => window.__bloom.done, null, { timeout: 30000 });
  const r = await p.evaluate(() => { const B = window.__bloom, d = window.__ft.filter(([t]) => t >= B.start && t <= B.done).map((x) => x[1]).sort((a, b) => a - b), n = d.length; const sum = d.reduce((a, b) => a + b, 0);
    return { ms: Math.round(B.done - B.start), frames: n, median: d[n >> 1].toFixed(1), p95: d[Math.floor(n * 0.95)].toFixed(1), worst: d[n - 1].toFixed(1), over20: d.filter((x) => x > 20).length, over33: d.filter((x) => x > 33.4).length, longtasks: (window.__lt || []).length, marks: Object.fromEntries(Object.entries(B.marks).map(([k, v]) => [k, Math.round(v - B.start)])) }; });
  console.log(tag, JSON.stringify(r), "errors:", errs.filter((e) => !/404/.test(e)).join("|") || "none"); await b.close();
}
