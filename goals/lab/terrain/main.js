// Terrain: a mountain panorama. You stand at today in the foreground; the horizon is 2050.
// Distance is time to the due date on a compressive scale. Each goal is a peak in its area's lane.
import { loadModel, fmtDate, hash, rng, clamp, reduced, TIERS } from "../lib/model.js";
import { h, s, frame, scrubber, chips, detailSheet, textList, domainKey, legendRow, announce } from "../lib/ui.js";

const model = await loadModel();
const root = document.getElementById("root");
const { stage, controls, legend, fallback } = frame(root, { title: "Terrain", kicker: "A ridge-top view of where the trails lead.", model });
stage.classList.add("terrain");
let focus = null, idx = model.days.length - 1;
const sheet = detailSheet(model, { getGoals: () => model.goalsAt(idx) });

// ---- projection -------------------------------------------------------------------------------
const lerp = (a, b, t) => a + (b - a) * t;
const END = 2050, K = 0.7;
const depthOfYear = (yr) => clamp(Math.log1p(Math.max(0, yr - model.todayT) / K) / Math.log1p((END - model.todayT) / K), 0, 1);
const YEARS = [2027, 2028, 2030, 2033, 2040, 2050].filter((y) => y > model.todayT);

const layouts = {
  wide: { W: 1000, H: 600, pad: 70, padR: 64, heightK: 1.3, zoom: 1.75 },
  narrow: { W: 440, H: 600, pad: 22, padR: 40, heightK: 1.45, zoom: 2.3 },
};
let L = layouts.wide, VB = [0, 0, L.W, L.H];
const proj = (d) => ({ y: lerp(L.H - 70, L.H * 0.34, d), k: lerp(1, 0.22, d) });
const laneX = (i, d) => { const c = L.pad + (L.W - L.pad - L.padR) * (i + 0.5) / 5; return L.W / 2 + (c - L.W / 2) * lerp(1, 0.62, d); };

// ---- color helpers ----------------------------------------------------------------------------
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return "#" + A.map((v, i) => Math.round(lerp(v, B[i], t)).toString(16).padStart(2, "0")).join(""); };
const HAZE = "#c6d4e6";
const groundAt = (d) => mix(mix("#9db58a", "#c9c2a0", 0.25), HAZE, clamp(0.12 + d * 0.85, 0, 0.95));
const peakAt = (fill, d, shade) => mix(mix(fill, "#8c8f9c", 0.35 + shade * 0.18), HAZE, clamp(0.08 + d * 0.8, 0, 0.9));

// ---- svg skeleton -----------------------------------------------------------------------------
const svg = s("svg", { role: "group", "aria-label": "Terrain of goals: nearer peaks are due sooner" });
const defs = s("defs", {},
  s("linearGradient", { id: "tsky", x1: 0, y1: 0, x2: 0, y2: 1 },
    s("stop", { offset: 0, "stop-color": "#dfe7f3" }), s("stop", { offset: 0.7, "stop-color": "#f1ece4" }), s("stop", { offset: 1, "stop-color": "#fbf8f3" })));
const gSky = s("g", { "aria-hidden": "true" }), gWorld = s("g", { "aria-hidden": "true" }), gBridges = s("g", { "aria-hidden": "true" });
const gOver = s("g", { "aria-hidden": "true" }), gLabels = s("g", { "aria-hidden": "true" }), gRuler = s("g", { class: "ruler", "aria-hidden": "true" });
const gGlider = s("g", { class: "glider", "aria-hidden": "true" }), gHits = s("g");
svg.append(defs, gSky, gWorld, gBridges, gOver, gRuler, gLabels, gGlider, gHits);
stage.append(svg);

function setVB(v) { VB = v; svg.setAttribute("viewBox", v.map((n) => n.toFixed(1)).join(" ")); }
const ppu = () => (stage.clientWidth || 390) / VB[2];

// ---- ridgelines -------------------------------------------------------------------------------
const RIDGES = [0.97, 0.88, 0.78, 0.68, 0.58, 0.48, 0.39, 0.31, 0.24, 0.17, 0.11, 0.06, 0.02, -0.05];
function ridgePath(d, seed) {
  const { y, k } = proj(d), r = rng(seed), ph = [r() * 6, r() * 6, r() * 6];
  const amp = 46 * k + 8, step = 12;
  let p = `M ${-10} ${L.H + 10} `;
  for (let x = -10; x <= L.W + 10; x += step) {
    const n = 0.5 + 0.25 * Math.sin(x / 57 + ph[0]) + 0.17 * Math.sin(x / 23 + ph[1]) + 0.08 * Math.sin(x / 9 + ph[2]);
    p += `L ${x} ${(y - amp * (0.3 + 0.7 * n) + 10 * k).toFixed(1)} `;
  }
  return p + `L ${L.W + 10} ${L.H + 10} Z`;
}

// ---- peaks ------------------------------------------------------------------------------------
function placePeak(g, domIdx, bridgeIdx) {
  const d = depthOfYear(g.t), { y, k } = proj(d), r = rng(hash(g.id));
  const laneSp = (L.W - L.pad - L.padR) / 5 * lerp(1, 0.62, d);
  let x = laneX(domIdx, d) + (r() - 0.5) * laneSp * 0.55;
  if (bridgeIdx !== null) x = lerp(x, laneX(bridgeIdx, d), 0.3);
  const hgt = [118, 82, 56][g.tier] * (0.9 + r() * 0.2) * L.heightK * k * 1.45;
  const hw = hgt * (0.62 + r() * 0.12);
  return { g, d, x, y, k, hgt, hw, r };
}
const edge = (p, side, f, jit) => {
  const sx = p.x + p.skew;
  const bx = p.x + side * p.hw, by = p.y + 20 * p.k;
  const ex = lerp(bx, sx, f), ey = lerp(by, p.y - p.hgt, f);
  return [ex + (jit ? (p.r() - 0.5) * p.hw * 0.14 * (f < 1 ? 1 : 0) : 0), ey];
};
const pt = (a) => `${a[0].toFixed(1)} ${a[1].toFixed(1)}`;

function drawPeak(p) {
  const { g, d, x, y, k, hgt, hw } = p;
  p.skew = (p.r() - 0.5) * hw * 0.3;
  const dom = g.dom, fade = g.status === "parked" ? 0.45 : 1;
  const grp = s("g", { class: "peak", "data-domain": g.domain + (g.bridge ? " " + g.bridge : ""), opacity: fade });
  const FS = [0, 0.38, 0.7, 1];
  const el = FS.map((f) => edge(p, -1, f, true)), er = FS.map((f) => edge(p, 1, f, true));
  const S = [x + p.skew, y - hgt], M = [x + hw * 0.12, y + 20 * k];
  const baseFill = dom.fill;
  grp.append(
    s("polygon", { points: [S, ...el.slice(0, 3).reverse(), [x - hw, y + 20 * k], M].map(pt).join(","), fill: peakAt(baseFill, d, 0) }),
    s("polygon", { points: [S, M, [x + hw, y + 20 * k], ...er.slice(0, 3)].map(pt).join(","), fill: peakAt(baseFill, d, 1) }));
  // snow cap
  const snow = g.status === "done" ? 0.55 : 0.78, sl = (side) => edge(p, side, snow, false), r2 = p.r;
  const zz = [sl(-1), [x + p.skew - hw * 0.18, lerp(sl(-1)[1], S[1], 0.22 + r2() * 0.08) + hgt * 0.06], [x + p.skew + hw * 0.02, sl(1)[1] + hgt * 0.07], [x + p.skew + hw * 0.2, lerp(sl(1)[1], S[1], 0.25) + hgt * 0.02], sl(1)];
  grp.append(s("polygon", { points: [S, ...zz].map(pt).join(","), fill: mix("#ffffff", HAZE, clamp(d * 0.6, 0, 0.6)), opacity: 0.92 }));
  // trail: dashed to the summit, solid to the progress point
  const n = 6, tp = [];
  for (let i = 0; i <= n; i++) { const f = i / n; tp.push([lerp(x + hw * 0.1, S[0], f) + (i % 2 ? 1 : -1) * hw * 0.16 * (1 - f) * (i === 0 ? 0 : 1), lerp(y + 14 * k, S[1] + 2 * k, f)]); }
  let dd = `M ${pt(tp[0])}`;
  for (let i = 1; i < n; i++) { const m = [(tp[i][0] + tp[i + 1][0]) / 2, (tp[i][1] + tp[i + 1][1]) / 2]; dd += ` Q ${pt(tp[i])} ${pt(m)}`; }
  dd += ` L ${pt(tp[n])}`;
  const tw = Math.max(1.4, 2.6 * k);
  const dash = s("path", { d: dd, fill: "none", stroke: "#1d1f3a", "stroke-opacity": 0.55, "stroke-width": tw * 0.8, "stroke-dasharray": `${(3 * k + 1.5).toFixed(1)} ${(4 * k + 2).toFixed(1)}`, "stroke-linecap": "round" });
  const prog = g.status === "done" ? 100 : g.progress;
  const solid = s("path", { d: dd, fill: "none", stroke: "#fffdf8", "stroke-width": tw * 1.5, "stroke-linecap": "round", pathLength: 100, "stroke-dasharray": `${prog} 101` });
  const solid2 = s("path", { d: dd, fill: "none", stroke: dom.dark, "stroke-width": tw, "stroke-linecap": "round", pathLength: 100, "stroke-dasharray": `${prog} 101` });
  grp.append(dash, solid, solid2);
  gWorld.append(grp);
  // progress marker or summit flag (after attach so length can be measured)
  const total = dash.getTotalLength(), at = dash.getPointAtLength(total * prog / 100);
  const fs = Math.max(0.55, k);
  if (g.status === "done") {
    const px = S[0], py = S[1];
    grp.append(s("path", { d: `M ${px} ${py} v ${-26 * fs}`, stroke: "#1d1f3a", "stroke-width": 1.8 * fs, fill: "none", "stroke-linecap": "round" }),
      s("path", { d: `M ${px} ${py - 26 * fs} l ${15 * fs} ${5 * fs} l ${-15 * fs} ${5 * fs} z`, fill: dom.fill, stroke: "#1d1f3a", "stroke-width": 1 * fs }));
    p.top = S[1] - 28 * fs;
  } else {
    const mk = s("g", {});
    const r0 = Math.max(3.2, 6 * k);
    if (g.flag) mk.append(s("circle", { cx: at.x, cy: at.y, r: r0 + 4, fill: "none", stroke: "#1d1f3a", "stroke-width": 1.4, "stroke-dasharray": "2 3" }));
    mk.append(s("path", { d: `M ${at.x} ${at.y} v ${-13 * fs}`, stroke: "#1d1f3a", "stroke-width": 1.4 * fs, fill: "none" }),
      s("path", { d: `M ${at.x} ${at.y - 13 * fs} l ${8 * fs} ${2.6 * fs} l ${-8 * fs} ${2.6 * fs} z`, fill: dom.dark }),
      s("circle", { cx: at.x, cy: at.y, r: r0 * 0.7, fill: dom.dark, stroke: "#fffdf8", "stroke-width": 1.4 }));
    grp.append(mk);
    p.top = S[1] - 4;
  }
  if (g.status === "parked") {
    const cy = y - hgt * 0.62, cw = hw * 0.9;
    grp.append(s("g", { fill: "#ffffff", opacity: 0.9 }, s("ellipse", { cx: x - cw * 0.35, cy: cy + 4 * k, rx: cw * 0.7, ry: 11 * k + 3 }), s("ellipse", { cx: x + cw * 0.3, cy: cy, rx: cw * 0.8, ry: 13 * k + 3 }), s("ellipse", { cx: x, cy: cy - 6 * k, rx: cw * 0.6, ry: 10 * k + 3 })));
  }
  return p;
}

// ---- main draw --------------------------------------------------------------------------------
function draw() {
  L = innerWidth > 700 ? layouts.wide : layouts.narrow;
  const goals = model.goalsAt(idx);
  const domIdx = (id) => model.dById[id].idx;
  const peaks = goals.map((g) => placePeak(g, domIdx(g.domain), g.bridge ? domIdx(g.bridge) : null));
  if (!tween) { const v = viewFor(focus, peaks); setVB(v); }
  svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
  for (const gg of [gSky, gWorld, gBridges, gOver, gRuler, gLabels, gHits]) gg.replaceChildren();
  gSky.append(s("rect", { x: -20, y: -20, width: L.W + 40, height: L.H + 40, fill: "url(#tsky)" }),
    s("ellipse", { cx: L.W * 0.78, cy: L.H * 0.14, rx: 38, ry: 38, fill: "#fff7e2", opacity: 0.8 }));
  // far-to-near painting order: ridges and peaks together
  const items = RIDGES.map((d, i) => ({ d, ridge: true, i })).concat(peaks.map((p) => ({ d: p.d, p })));
  items.sort((a, b) => b.d - a.d || (a.ridge ? -1 : 1));
  const drawn = [];
  for (const it of items) {
    if (it.ridge) gWorld.append(s("path", { d: ridgePath(it.d, 900 + it.i), fill: groundAt(it.d) }));
    else drawn.push(drawPeak(it.p));
  }
  // bridges: a saddle line between a bridge goal and the nearest peak of the other area
  for (const p of drawn) {
    if (!p.g.bridge) continue;
    const mates = drawn.filter((q) => q.g.domain === p.g.bridge && q !== p).sort((a, b) => Math.abs(a.d - p.d) - Math.abs(b.d - p.d));
    const q = mates[0]; if (!q) continue;
    const a = [p.x, p.y - p.hgt * 0.28], b = [q.x, q.y - q.hgt * 0.28];
    const mid = [(a[0] + b[0]) / 2, Math.max(a[1], b[1]) + 14 * Math.min(p.k, q.k) + 6];
    gBridges.append(s("path", { d: `M ${pt(a)} Q ${pt(mid)} ${pt(b)}`, fill: "none", stroke: "#1d1f3a", "stroke-opacity": 0.42, "stroke-width": 1.6, "stroke-dasharray": "1 5", "stroke-linecap": "round", class: "bridge", "data-domain": p.g.domain + " " + p.g.bridge }));
  }
  drawRuler(); drawLabels(drawn); drawHits(drawn); drawTrailhead(); applyFocus();
  fallback.replaceChildren(textList(model, goals, (id, el) => sheet.open(id, el)));
}

function drawRuler() {
  const rx = VB[0] + VB[2] - 8, top = VB[1];
  const f = 1 / ppu();
  const fy = [];
  YEARS.forEach((yr, i) => {
    const d = depthOfYear(yr), { y } = proj(d); fy.push(y);
    gRuler.append(s("line", { class: "rule", x1: 0, x2: L.W, y1: y, y2: y }));
    const t = s("text", { x: rx, y: y - 3, "text-anchor": "end", "font-size": (12 * f).toFixed(1) }, String(yr));
    gRuler.append(t);
    const prev = i ? fy[i - 1] : proj(0).y;
    gOver.append(s("rect", { x: 0, y, width: L.W, height: prev - y, fill: "#1d1f3a", opacity: i % 2 ? 0.045 : 0, "pointer-events": "none" }));
  });
  if (YEARS.length === 0) return;
  const t = s("text", { x: rx, y: proj(0).y + 14 * f, "text-anchor": "end", "font-size": (12 * f).toFixed(1) }, "today");
  gRuler.append(t);
  gRuler.append(s("text", { x: rx, y: VB[1] + 14 * f + 2, "text-anchor": "end", "font-size": (11 * f).toFixed(1), "font-style": "italic" }, "Farther is later"));
}

function drawLabels(drawn) {
  const f = 1 / ppu(), fs = 12.5 * f, boxes = [];
  const order = drawn.slice().sort((a, b) => a.g.tier - b.g.tier || a.d - b.d);
  for (const p of order) {
    const on = !focus || p.g.domain === focus || p.g.bridge === focus;
    if (!on || (!focus && p.d > 0.72)) continue;
    let txt = `${p.g.dom.glyph} ${p.g.name}`; if (txt.length > 24) txt = txt.slice(0, 23) + "…";
    const w = txt.length * fs * 0.56, hgt = fs * 1.3;
    const cx = clamp(p.x + p.skew, VB[0] + w / 2 + 4 * f, VB[0] + VB[2] - w / 2 - 4 * f), ty = p.top - (p.g.status === "done" ? 4 : 18 * Math.max(0.55, p.k) + 2) * (p.g.status === "done" ? 0 : 0);
    const by = (p.g.status === "done" ? p.top - 3 * f : p.top - 15 * Math.max(0.55, p.k) - 3 * f);
    const box = [cx - w / 2, by - hgt, cx + w / 2, by];
    if (box[1] < VB[1] + 2) continue;
    if (boxes.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
    boxes.push(box);
    gLabels.append(s("text", { class: "plabel", x: cx, y: by - 2 * f, "text-anchor": "middle", "font-size": fs.toFixed(1), fill: p.g.dom.dark, "data-domain": p.g.domain + (p.g.bridge ? " " + p.g.bridge : "") }, txt));
  }
}

function drawHits(drawn) {
  const R = Math.max(22 / ppu(), 12);
  const ord = drawn.slice().sort((a, b) => model.dById[a.g.domain].idx - model.dById[b.g.domain].idx || a.g.t - b.g.t);
  // far peaks first so near peaks win overlaps
  const dom = new Map(ord.map((p, i) => [p, i]));
  const paint = ord.slice().sort((a, b) => b.d - a.d);
  const els = new Map();
  for (const p of paint) {
    const g = p.g, st = g.status === "done" ? "done" : g.status === "parked" ? "parked" : `${g.progress} percent`;
    const cx = p.x + p.skew * 0.5, cy = p.y - p.hgt * 0.5;
    const m = s("g", { class: "mark", role: "button", tabindex: 0, "data-id": g.id, "data-domain": g.domain + (g.bridge ? " " + g.bridge : ""), "aria-label": `${g.name}, ${g.dom.label}, due ${fmtDate(g.due)}, ${st}` },
      s("circle", { class: "hit", cx, cy, r: R, fill: "transparent" }), s("circle", { class: "ring-focus", cx, cy, r: R }));
    const open = () => sheet.open(g.id, m);
    m.addEventListener("click", open);
    m.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
    els.set(p, m);
  }
  ord.forEach((p) => gHits.append(els.get(p)));
  // keep paint order (far first) but tab order by area: move far-first via DOM then tabindex ordering uses DOM order, so re-append near-last
  paint.forEach((p) => gHits.append(els.get(p)));
  paint.forEach((p, i) => els.get(p).setAttribute("tabindex", 0));
}

function drawTrailhead() {
  const { y } = proj(0), cx = L.W / 2, f = 1 / ppu();
  gOver.append(s("circle", { class: "head-ring", cx, cy: y + 24, r: 15, fill: "none", stroke: "#8E4EC6", "stroke-width": 2 }),
    s("circle", { cx, cy: y + 24, r: 6.5, fill: "#8E4EC6", stroke: "#fffdf8", "stroke-width": 2 }),
    s("text", { class: "head-label", x: cx + 24, y: y + 29, "font-size": (13 * f).toFixed(1) }, "Trailhead: today"));
}

function applyFocus() {
  const all = svg.querySelectorAll("[data-domain]");
  all.forEach((el) => {
    const doms = el.getAttribute("data-domain").split(" ");
    const dim = focus && !doms.includes(focus);
    el.classList.toggle("dim", !!dim);
    if (el.classList.contains("mark")) el.setAttribute("tabindex", dim ? -1 : 0);
  });
}

// ---- zoom -------------------------------------------------------------------------------------
let tween = 0;
function viewFor(f, peaks) {
  if (!f) return [0, 0, L.W, L.H];
  const w = L.W / L.zoom, hh = L.H / L.zoom, i = model.dById[f].idx;
  const mine = peaks.filter((p) => p.g.domain === f || p.g.bridge === f);
  const cx = mine.length ? mine.reduce((a, p) => a + p.x, 0) / mine.length : laneX(i, 0.3);
  const top = mine.length ? Math.min(...mine.map((p) => p.y - p.hgt)) : L.H * 0.3;
  return [clamp(cx - w / 2, 0, L.W - w), clamp(top - 24, 0, L.H - hh), w, hh];
}
function goView(target) {
  const from = VB.slice();
  if (reduced()) { setVB(target); draw(); return; }
  const t0 = performance.now(); cancelAnimationFrame(tween);
  const step = (t) => {
    const u = clamp((t - t0) / 420, 0, 1), e = u * u * (3 - 2 * u);
    setVB(from.map((v, i) => lerp(v, target[i], e)));
    if (u < 1) tween = requestAnimationFrame(step); else { tween = 0; draw(); }
  };
  tween = requestAnimationFrame(step);
}
function setFocus(id) {
  focus = id;
  const goals = model.goalsAt(idx);
  const peaks = goals.map((g) => placePeak(g, model.dById[g.domain].idx, g.bridge ? model.dById[g.bridge].idx : null));
  L = innerWidth > 700 ? layouts.wide : layouts.narrow;
  const v = viewFor(id, peaks.map((p) => ({ ...p, y: p.y, hgt: p.hgt })));
  goView(v);
}

// ---- paraglider (motion only) -----------------------------------------------------------------
function glider() {
  gGlider.replaceChildren();
  const gx = L.W * 0.3, gy = L.H * 0.17, f = L.W > 600 ? 1 : 0.8;
  const body = s("g", { transform: `translate(${gx} ${gy}) scale(${f})` },
    s("path", { d: "M -12 0 Q 0 -9 12 0 Q 0 -4 -12 0 Z", fill: "#8E4EC6", stroke: "#1d1f3a", "stroke-width": 0.8 }),
    s("path", { d: "M -10 0 L 0 9 M 10 0 L 0 9", stroke: "#1d1f3a", "stroke-width": 0.7, fill: "none" }),
    s("circle", { cx: 0, cy: 10.5, r: 1.8, fill: "#1d1f3a" }));
  gGlider.append(body);
  if (reduced() || !body.animate) return;
  const R = L.W * 0.1;
  const kf = [];
  for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI * 2; kf.push({ transform: `translate(${(gx + R * Math.sin(a) * 1.4).toFixed(1)}px, ${(gy + R * 0.22 * Math.cos(a) - R * 0.18 * Math.sin(a * 2)).toFixed(1)}px) rotate(${(Math.cos(a) * 7).toFixed(1)}deg) scale(${f})` }); }
  body.removeAttribute("transform");
  body.animate(kf, { duration: 60000, iterations: Infinity, easing: "linear" });
}

// ---- wire up ----------------------------------------------------------------------------------
const sc = scrubber(model, { onChange: (i, user) => { idx = i; draw(); if (user) announce(`Overall ${Math.round(model.overall(model.goalsAt(i)))} percent`); } });
controls.append(sc.el, chips(model, (id) => setFocus(id)));
legend.append(domainKey(model), legendRow([
  "Left to right: area. Near to far: time until the due date (farther is later, and the scale squeezes the far years).",
  "Taller peak: core now. Smaller: supporting or standalone. A cloud over a peak: parked.",
  "Solid trail with a flag: progress so far. Dashed trail: the climb left. A flag on the summit: done.",
  "A dotted line between two peaks: a goal that bridges two areas. Dotted ring on a flag: marked for review.",
]), h("p", { class: "lab-note" }, "Far peaks overlap, so pick an area above to zoom into it. Drag the time slider to watch the trail flags climb."));
draw(); glider();
let lastW = innerWidth;
addEventListener("resize", () => { if (Math.abs(innerWidth - lastW) < 2 && !focus) return; lastW = innerWidth; if (!tween) { if (focus) setFocus(focus); else draw(); } glider(); });
