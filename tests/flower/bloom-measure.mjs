// Measures the bloom the way the compositor sees it: presented frames, dropped frames and frame intervals per ring window, running animation count,
// and where the time goes (Chrome trace: paint, layout, style, raster, draw, script). Each configuration plays the Replay from the Menu under a trace.
// Usage: PW_DIR=... node tests/flower/bloom-measure.mjs <out.txt> [--rings "name:from:to,..."] [--quick]   (seconds on the bloom clock)
// Headless Chromium has no GPU, so absolute numbers are software-rendered; compare before with after, and read the dropped-frame counts.
import fs from "node:fs";
import { openLocal } from "./_local.mjs";
const out = process.argv[2] || "private/bloom-measure.txt", quick = process.argv.includes("--quick");
const ri = process.argv.indexOf("--rings");
export const RINGS = ri > 0 ? process.argv[ri + 1].split(",").map((s) => { const [n, a, b] = s.split(":"); return [n, +a, +b]; })
  : [["point", 0, 0.4], ["centre circle", 0.4, 1.2], ["ring 1 (6 circles)", 1.2, 2.2], ["ring 2 inner (6)", 2.2, 2.9], ["ring 2 outer (6)", 2.55, 3.3], ["outer ring", 2.9, 3.9], ["words and seeds", 3.4, 4.2]];
const TRACE = ["devtools.timeline", "disabled-by-default-devtools.timeline", "disabled-by-default-devtools.timeline.frame", "benchmark", "viz", "cc", "blink.user_timing"];
const KIND = { Paint: "paint", PrePaint: "pre-paint", Layout: "layout", UpdateLayoutTree: "style recalc", RasterTask: "raster", "SoftwareRenderer::DoDrawQuad": "draw", FunctionCall: "script", EvaluateScript: "script", "ProxyMain::BeginMainFrame": "main frame" };
const f1 = (x) => (x === undefined || x === null || Number.isNaN(x) ? "-" : (+x).toFixed(1));
const lines = [`# Bloom measurement. ${new Date().toISOString()}.`, "# Frames are compositor presentation reports from a Chrome trace (PipelineReporter), not rAF. Headless Chromium has no GPU: read dropped frames and the before/after change.", ""];
const summary = [];
for (const [w, h, tag] of [[1440, 900, "1440 laptop"], [390, 844, "390 phone"]].filter(([, , t]) => !process.env.ONLY || t.includes(process.env.ONLY))) for (const rate of process.env.RATE ? [+process.env.RATE] : quick ? [4] : [1, 4]) {
  const { b, p, ctx, errs } = await openLocal(w, h, { mobile: w < 600, dpr: 2 });
  const cdp = await ctx.newCDPSession(p); await cdp.send("Emulation.setCPUThrottlingRate", { rate });
  if (!process.env.NOPROBE) await p.addInitScript(() => { window.__run = []; setInterval(() => { const B = window.__bloom; if (B && B.start && !B.done) window.__run.push([performance.now() - B.start, document.getAnimations().filter((a) => a.playState === "running").length]); }, 100); });
  await p.waitForFunction(() => window.__bloom && window.__bloom.done, null, { timeout: 90000 }); await p.waitForTimeout(500);
  for (const mode of process.env.MODE ? [process.env.MODE] : ["first load", "replay"]) {
  if (mode === "replay") { await p.click("text=Menu"); await p.waitForTimeout(700); }
  await p.evaluate(() => { window.__run = []; });
  await b.startTracing(p, { categories: TRACE });
  if (mode === "first load") { await p.evaluate(() => sessionStorage.removeItem("goals_intro")); await p.reload(); await p.waitForFunction(() => window.__bloom && window.__bloom.start, null, { timeout: 60000 }); }
  await p.evaluate(() => performance.mark("sync-clock")); const sync = await p.evaluate(() => performance.getEntriesByName("sync-clock").at(-1).startTime);
  if (mode === "replay") { await p.click("#bloom-replay"); await p.waitForSelector(".bloom.opening", { timeout: 15000 }); }
  await p.waitForFunction(() => window.__bloom && window.__bloom.done && !document.querySelector(".bloom.opening"), null, { timeout: 60000 });
  const B = await p.evaluate(() => ({ s: window.__bloom.start, d: window.__bloom.done, run: window.__run || [] })); const ev = JSON.parse((await b.stopTracing()).toString()).traceEvents;
  const mk = ev.filter((e) => e.name === "sync-clock").at(-1); const off = mk.ts - sync * 1000;   // trace microseconds = performance.now() ms * 1000 + off
  const t0 = (B.s) * 1000 + off, t1 = (B.d) * 1000 + off, rel = (ts) => (ts - t0) / 1000;   // ms on the bloom clock
  // presented frames: pair b/e of PipelineReporter
  const open = new Map(), frames = [];
  for (const e of ev) if (e.name === "PipelineReporter") { if (e.ph === "b") open.set(e.id2?.local ?? e.id, e); else if (e.ph === "e") { const s = open.get(e.id2?.local ?? e.id); if (s) { frames.push({ at: rel(e.ts), state: s.args?.frame_reporter?.state || "?" }); open.delete(e.id2?.local ?? e.id); } } }
  const inWin = frames.filter((f) => f.at >= -120 && f.at <= (B.d - B.s)).sort((x, y) => x.at - y.at);
  const shown = inWin.filter((f) => /PRESENTED/.test(f.state)), dropped = inWin.filter((f) => /DROPPED/.test(f.state));
  // the first gap only spans the idle wait before the animation starts (nothing was due), so it is not counted
  const gaps = []; for (let i = 1; i < shown.length; i++) if (shown[i - 1].at >= 0) gaps.push([shown[i].at, shown[i].at - shown[i - 1].at]);
  const stat = (g) => { const d = g.map((x) => x[1]).sort((a, c) => a - c), n = d.length; return n ? { n, med: d[n >> 1], p95: d[Math.floor(n * 0.95)], worst: d[n - 1], o20: d.filter((x) => x > 20).length, o33: d.filter((x) => x > 33.4).length } : { n: 0 }; };
  let run2 = 0, cur = 0; for (const [, d] of gaps) { if (d > 25) { cur++; run2 = Math.max(run2, cur); } else cur = 0; }
  const all = stat(gaps), worstGap = gaps.reduce((m, g) => (g[1] > m[1] ? g : m), [0, 0]);
  lines.push(`## ${tag}, CPU ${rate}x, ${mode}: bloom ${Math.round(B.d - B.s)} ms, ${shown.length} frames presented, ${dropped.length} dropped, peak running animations ${Math.max(0, ...B.run.map((r) => r[1]))}`);
  lines.push(`   frame interval: median ${f1(all.med)} ms, p95 ${f1(all.p95)}, worst ${f1(all.worst)} (at ${(worstGap[0] / 1000).toFixed(2)} s), over 20 ms: ${all.o20}, over 33 ms: ${all.o33}, longest run of consecutive frames over 25 ms: ${run2}`);
  // cost by kind per ring window (durations of complete events, ms)
  const X = ev.filter((e) => e.ph === "X" && e.dur && KIND[e.name]);
  for (const [n, a, c] of RINGS) {
    const g = stat(gaps.filter(([t]) => t >= a * 1000 && t < c * 1000)), dr = dropped.filter((f) => f.at >= a * 1000 && f.at < c * 1000).length, anims = Math.max(0, ...B.run.filter(([t]) => t >= a * 1000 && t < c * 1000).map((r) => r[1]));
    const cost = {}; for (const e of X) { const t = rel(e.ts); if (t >= a * 1000 && t < c * 1000) cost[KIND[e.name]] = (cost[KIND[e.name]] || 0) + e.dur / 1000; }
    lines.push(`   ${n.padEnd(20)} ${String(a).padStart(4)}-${String(c).padEnd(4)} s  frames ${String(g.n + 1).padStart(3)}  median ${f1(g.med).padStart(5)}  p95 ${f1(g.p95).padStart(5)}  worst ${f1(g.worst).padStart(5)}  >20ms ${g.o20 ?? 0}  >33ms ${g.o33 ?? 0}  dropped ${dr}  anims ${anims}  cost ms: ${Object.entries(cost).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(", ") || "-"}`);
    summary.push({ tag, rate, mode, n, ...g, dr });
  }
  summary.push({ tag, rate, mode, n: "whole", ...all, run2, dropped: dropped.length, worstAt: worstGap[0] });
  lines.push("");
  }
  const bad = errs.filter((e) => !/404/.test(e)); lines.push(bad.length ? "   console errors: " + bad.join("|") : "   console errors: none", ""); await b.close();
}
fs.writeFileSync(out, lines.join("\n") + "\n"); fs.writeFileSync(out.replace(/\.txt$/, ".json"), JSON.stringify(summary)); console.log(lines.join("\n"));
