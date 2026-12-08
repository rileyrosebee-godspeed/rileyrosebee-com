// Records the first load of the owner view and measures motion. Used by the motion tests and by the diagnosis.
// record(browserType, base, { w, h, dpr, throttle, delay: {data, fonts, photo}, jumps, video, theme, ms })
import { createRequire } from "node:module";
import fs from "node:fs";
const rq = createRequire(process.env.PW_DIR || "/private/tmp/claude-501/s/287664215265/scratchpad/pw/");
export const pw = rq("playwright");
export const EXES = { chromium: process.env.HOME + "/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell" };

const PROBE = (jumps) => `(() => {
  const T = { frames: [], long: [], shifts: [], marks: {}, jumps: [], count: { bloom: 0, draw: 0, seeds: 0 } };
  window.__T = T; const t0 = performance.now();
  try { new PerformanceObserver((l) => l.getEntries().forEach((e) => T.long.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ type: "longtask", buffered: true }); } catch {}
  try { new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput) T.shifts.push({ t: Math.round(e.startTime), v: +e.value.toFixed(4), n: (e.sources || []).map((s) => (s.node && (s.node.className && s.node.className.baseVal !== undefined ? s.node.className.baseVal : s.node.className || s.node.nodeName)) + "").slice(0, 3) }); })).observe({ type: "layout-shift", buffered: true }); } catch {}
  const mark = (k) => { if (!(k in T.marks)) T.marks[k] = Math.round(performance.now()); };
  const seen = new WeakSet(), cnt = (e, k) => { if (!seen.has(e)) { seen.add(e); T.count[k]++; } };
  new MutationObserver((ms) => { ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType !== 1) return; const all = [n, ...(n.querySelectorAll ? n.querySelectorAll(".bloom, .b-draw, .b-g") : [])]; all.forEach((e) => { const c = e.classList; if (!c) return; if (c.contains("bloom")) cnt(e, "bloom"); if (c.contains("b-draw")) cnt(e, "draw"); if (c.contains("b-g")) cnt(e, "seeds"); }); })); if (document.querySelector(".bloom")) mark("bloom"); if (document.querySelector(".b-seed .b-c")) mark("lattice"); if (document.querySelector(".b-g")) mark("seeds"); if (document.querySelector(".dash:not(.holding)")) mark("chromeIn"); if (document.querySelector(".bloom.ready")) mark("ready"); }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  document.fonts && document.fonts.ready.then(() => mark("fonts"));
  let last = performance.now(); const prev = new Map();
  const sel = ${JSON.stringify(jumps ? [".b-g", ".b-lab", ".b-hubdisc", ".b-sunbloom", ".sun", ".dtop", ".iamstack li", ".b-petals", ".b-hub"] : [])};
  const num = (s) => parseFloat(s) || 0;
  let lastNow = 0;
  const tick = (now) => {
    const dt = now - lastNow; lastNow = now; T.frames.push(+now.toFixed(1));
    if (sel.length && T.marks.bloom) { sel.forEach((q) => document.querySelectorAll(q).forEach((e, i) => {
      const cs = getComputedStyle(e), op = num(cs.opacity); let tx = 0, ty = 0, sc = 1; const m = cs.transform && cs.transform !== "none" ? new DOMMatrixReadOnly(cs.transform) : null; if (m) { tx = m.e; ty = m.f; sc = Math.hypot(m.a, m.b); }
      const key = q + i, p = prev.get(key); prev.set(key, [op, tx, ty, sc]);
      if (p) { const d = [Math.abs(op - p[0]), Math.hypot(tx - p[1], ty - p[2]), Math.abs(sc - p[3])]; if (d[0] > 0.2 || d[1] > 8 || d[2] > 0.2) T.jumps.push({ t: Math.round(now), dt: Math.round(dt), q, i, dOp: +d[0].toFixed(2), dPx: +d[1].toFixed(1), dSc: +d[2].toFixed(2) }); }
    })); }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})();`;

export async function record(browserType, base, o = {}) {
  const { w = 1440, h = 900, dpr = 2, throttle = true, delay = {}, jumps = false, css = "", video = null, theme = "light", ms = 8000, pw: pass = process.env.GOALS_PASSWORD } = o;
  const b = await pw[browserType].launch(EXES[browserType] ? { executablePath: EXES[browserType] } : {});
  const dir = video ? video : null; if (dir) fs.mkdirSync(dir, { recursive: true });
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, bypassCSP: true, ...(dir ? { recordVideo: { dir, size: { width: Math.min(w, 1280), height: Math.round(h * Math.min(w, 1280) / w) } } } : {}) });
  const p = await ctx.newPage();
  await p.addInitScript((t) => { try { localStorage.setItem("goals_theme", t); sessionStorage.setItem("welcome_seen", "1"); } catch {} }, theme);
  // sign in once, unthrottled, then load the owner view cold with a fresh session so the opening plays
  await p.goto(base + "/goals/"); await p.fill("#pw", pass); await p.click("button[type=submit]"); await p.waitForSelector(".bloom", { timeout: 20000 });
  await p.evaluate(() => { sessionStorage.removeItem("goals_intro"); });
  if (delay.data) await p.route("**/api/state*", async (r) => { await new Promise((s) => setTimeout(s, delay.data)); r.continue(); });
  if (delay.photo) await p.route("**/api/headshot*", async (r) => { await new Promise((s) => setTimeout(s, delay.photo)); r.continue(); });
  if (delay.fonts) await p.route("**/fonts/**", async (r) => { await new Promise((s) => setTimeout(s, delay.fonts)); r.continue(); });
  await p.addInitScript(PROBE(jumps));
  if (css) await p.addInitScript((c) => { document.addEventListener("DOMContentLoaded", () => { const st = document.createElement("style"); st.textContent = c; document.head.append(st); }); }, css);
  let cdp = null, m0 = null;
  if (browserType === "chromium") {
    cdp = await ctx.newCDPSession(p); await cdp.send("Performance.enable");
    if (throttle) { await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 }); await cdp.send("Network.enable"); await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 562, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 }); await cdp.send("Network.setCacheDisabled", { cacheDisabled: false }); }
  }
  const tNav = Date.now(); await p.reload({ waitUntil: "commit" });
  await p.waitForTimeout(ms);
  const T = await p.evaluate(() => window.__T);
  let perf = null; if (cdp) { const mt = await cdp.send("Performance.getMetrics"); perf = Object.fromEntries(mt.metrics.map((x) => [x.name, x.value])); }
  await p.screenshot({ path: (dir || "/private/tmp") + "/last-" + browserType + "-" + w + ".png" }).catch(() => {});
  let vpath = null; if (dir) { await ctx.close(); vpath = await p.video().path(); } else await ctx.close();
  await b.close();
  return { T, perf, video: vpath };
}

// frame statistics over a window [from, to] ms on the page clock
export function stats(T, from, to) {
  const f = T.frames.filter((t) => t >= from && t <= to), d = []; for (let i = 1; i < f.length; i++) d.push(f[i] - f[i - 1]);
  const s = [...d].sort((a, b) => a - b), q = (p) => s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0;
  return { n: d.length, p50: +q(0.5).toFixed(1), p95: +q(0.95).toFixed(1), max: +(s[s.length - 1] || 0).toFixed(1), over24: d.filter((x) => x > 24).length, over34: d.filter((x) => x > 34).length };
}
