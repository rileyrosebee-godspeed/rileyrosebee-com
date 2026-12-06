// Lenses: one dataset, one persistent mark per goal. A lens only changes where the marks sit.
import { layout, CX, CY, radiusFor, axisAngle, RING_YEARS } from "../../flower.js?v=3";
import { loadModel, decimalYear, fmtDate, reduced } from "../lib/model.js";
import { h, s, frame, scrubber, chips, detailSheet, textList, domainKey, legendRow, announce } from "../lib/ui.js";

const model = await loadModel();
const root = document.getElementById("root");
const { stage, controls, legend, fallback } = frame(root, { title: "Lenses", kicker: "Same goals, four ways to look.", model });
const LENSES = [
  { id: "flower", name: "Flower", cap: "Distance from the center is time. Sooner is closer.",
    legend: ["Each area is a petal. Distance from the center is time: nearer is sooner, farther is later.", "Dots between two petals belong to both areas."] },
  { id: "orbit", name: "Orbit", cap: "Each area is a planet. Goals circle it.",
    legend: ["Each area is a planet. Its goals are moons.", "A moon on a tight orbit is due soon. A wide orbit is due later."] },
  { id: "timeline", name: "Timeline", cap: "One lane per area. Left to right is time.",
    legend: ["Each area has its own lane. Left to right is time, 2026 to 2050.", "The near years get more room, because they matter most right now."] },
  { id: "clusters", name: "Clusters", cap: "Goals gathered by area. Furthest along sit in the middle.",
    legend: ["Each area is a cluster of goals. Position inside it does not mean time.", "The goals furthest along sit near the middle. The newest starts sit at the edge."] },
];
const SHARED = ["Size: bigger is core now, middle is supporting, smaller and hollow is standalone.", "Ring around a dot: how far along. Check: done. Dashed and faded: parked.", "The shape inside a core dot names its area."];
const TIER_R = [9, 6.5, 5.5];
const MOBILE = innerWidth < 700;
const KS = MOBILE ? { flower: 1.35, orbit: 1.5, timeline: 1.35, clusters: 1.75 } : { flower: 1, orbit: 1, timeline: 1, clusters: 1.3 };

let idx = model.days.length - 1, focus = null, lens = "flower";
const sheet = detailSheet(model, { getGoals: () => model.goalsAt(idx) });
const order = model.goals.slice().sort((a, b) => (model.dById[a.domain].idx - model.dById[b.domain].idx) || (a.due < b.due ? -1 : 1));

// Stage
const svg = s("svg", { viewBox: "0 0 680 640", class: "lens-svg", role: "group", "aria-label": "Goals, shown through a lens" });
const decos = {};
for (const l of LENSES) { decos[l.id] = s("g", { class: "deco", "data-lens": l.id, "aria-hidden": "true" }); svg.append(decos[l.id]); }
const marksLayer = s("g", { class: "marks" });
svg.append(marksLayer);
stage.append(svg);

// Backdrops
const ink = "#1d1f3a";
function labelAt(g, x, y, d, text, cls = "lbl", anchor = "middle") { const t = s("text", { x, y, "text-anchor": anchor, class: cls, fill: d.dark }); t.textContent = text; g.append(t); return t; }
(function flowerDeco() {
  const g = decos.flower;
  model.domains.forEach((d, i) => {
    const A = axisAngle(i), a = (A * Math.PI) / 180;
    g.append(s("ellipse", { rx: 135, ry: 122, transform: `translate(${CX} ${CY}) rotate(${A}) translate(150 0)`, fill: d.fill, "fill-opacity": 0.2, stroke: d.dark, "stroke-width": 1.25 }));
    const cos = Math.cos(a);
    labelAt(g, CX + 303 * cos, CY + 303 * Math.sin(a) + 5, d, d.label, "lbl", cos > 0.3 ? "start" : cos < -0.3 ? "end" : "middle");
  });
  for (const y of RING_YEARS) {
    const r = radiusFor(`${y}-01-01`);
    g.append(s("circle", { cx: CX, cy: CY, r, class: "yr-line" }));
    const t = s("text", { x: CX + 4, y: CY + r - 3, class: "yr", "paint-order": "stroke", stroke: "#fbf8f3", "stroke-width": 3 }); t.textContent = String(y); g.append(t);
  }
  g.append(s("circle", { cx: CX, cy: CY, r: 44, fill: "#fff", stroke: "#8E4EC6", "stroke-width": 2 }));
  const t = s("text", { x: CX, y: CY + 6, "text-anchor": "middle", class: "lbl", fill: ink }); t.textContent = model.name.split(" ")[0]; g.append(t);
})();

const PENT = 205, PLANET = 36;
const vertex = (i) => { const a = (axisAngle(i) * Math.PI) / 180; return [CX + PENT * Math.cos(a), CY + PENT * Math.sin(a)]; };
const orbitR = (iso) => 48 + 52 * Math.sqrt(Math.max(0, Math.min(1, (decimalYear(iso) - 2026.9) / (2050 - 2026.9))));
(function orbitDeco() {
  const g = decos.orbit;
  model.domains.forEach((d, i) => {
    const [x, y] = vertex(i);
    [2028, 2035, 2050].forEach((yr, k) => {
      const r = orbitR(`${yr}-01-01`);
      g.append(s("circle", { cx: x, cy: y, r, class: "yr-line" }));
      if (i === 0) { const a = ((-20 + k * 22) * Math.PI) / 180, t = s("text", { x: x + r * Math.cos(a), y: y + r * Math.sin(a) + 4, "text-anchor": "middle", class: "yr", "paint-order": "stroke", stroke: "#fbf8f3", "stroke-width": 3 }); t.textContent = String(yr); g.append(t); }
    });
    g.append(s("circle", { cx: x, cy: y, r: PLANET, fill: d.fill, "fill-opacity": 0.28, stroke: d.dark, "stroke-width": 1.5 }));
    labelAt(g, x, y - 4, d, d.glyph, "lbl");
    labelAt(g, x, y + 13, d, d.label, "lbl-sm");
  });
})();

const LANE = { x0: 112, x1: 652, top: 58, h: 108 };
const tx = (iso) => LANE.x0 + (LANE.x1 - LANE.x0) * Math.sqrt(Math.max(0, Math.min(1, (decimalYear(iso) - 2026.5) / 24)));
const laneY = (i) => LANE.top + LANE.h * i + LANE.h / 2;
(function timelineDeco() {
  const g = decos.timeline;
  model.domains.forEach((d, i) => {
    g.append(s("rect", { x: 4, y: LANE.top + LANE.h * i + 2, width: 672, height: LANE.h - 4, rx: 12, fill: d.fill, "fill-opacity": i % 2 ? 0.13 : 0.2 }));
    labelAt(g, 14, laneY(i) - 4, d, d.glyph, "lbl", "start");
    labelAt(g, 14, laneY(i) + 14, d, d.label, "lbl-sm", "start");
  });
  for (const y of [2027, 2028, 2030, 2035, 2040, 2050]) {
    const x = tx(`${y}-01-01`);
    g.append(s("path", { d: `M${x} ${LANE.top - 6} V${LANE.top + LANE.h * 5}`, class: "yr-line" }));
    const t = s("text", { x, y: LANE.top - 12, "text-anchor": "middle", class: "yr" }); t.textContent = String(y); g.append(t);
  }
})();

const CL = 205;
let clusterR = 80;
const clusterBase = (n) => 24 * Math.sqrt(n) + 18;
(function clusterDeco() {
  const g = decos.clusters;
  const counts = model.domains.map((d) => model.goals.filter((x) => x.domain === d.id).length);
  clusterR = Math.min(112, Math.max(...counts.map(clusterBase)) + 8);
  model.domains.forEach((d, i) => {
    const [x, y] = vertex(i);
    g.append(s("circle", { cx: x, cy: y, r: clusterR, fill: d.fill, "fill-opacity": 0.2, stroke: d.dark, "stroke-width": 1.5 }));
    labelAt(g, x, y - clusterR - 8, d, `${d.glyph} ${d.label}`, "lbl");
  });
})();

// Targets per lens, keyed by goal id. progress comes from the scrubbed day.
function targets(id, cur) {
  const k = KS[id], out = {};
  const put = (g, x, y) => { out[g.id] = { x, y, r: TIER_R[g.tier] * k }; };
  if (id === "flower") {
    const pos = layout(model.goals, model.domains);
    for (const g of model.goals) put(g, pos[g.id].x, pos[g.id].y);
  } else if (id === "orbit") {
    for (const d of model.domains) {
      const [px, py] = vertex(d.idx), list = model.goals.filter((g) => g.domain === d.id).sort((a, b) => (a.due < b.due ? -1 : 1));
      const start = axisAngle(d.idx) + 180 / list.length;
      list.forEach((g, n) => { const a = ((start + (360 / list.length) * n) * Math.PI) / 180, r = orbitR(g.due); put(g, px + r * Math.cos(a), py + r * Math.sin(a)); });
    }
  } else if (id === "timeline") {
    for (const d of model.domains) {
      const placed = [], cy = laneY(d.idx), list = model.goals.filter((g) => g.domain === d.id).sort((a, b) => (tx(a.due) - tx(b.due)) || (a.tier - b.tier));
      for (const g of list) {
        const x = tx(g.due), r = TIER_R[g.tier] * KS.timeline + 4.5;
        let best = null, bestScore = 1e9;
        for (let n = 0; n <= 8; n++) for (const sg of n ? [1, -1] : [1]) {
          const y = cy + sg * n * 11.5;
          if (Math.abs(y - cy) > LANE.h / 2 - r - 1) continue;
          const score = placed.reduce((m, p) => Math.max(m, r + p.r + 2 - Math.hypot(p.x - x, p.y - y)), -99);
          if (score < bestScore) { bestScore = score; best = y; if (score <= 0) { n = 99; break; } }
        }
        best ??= cy;
        placed.push({ x, y: best, r }); put(g, x, best);
      }
    }
  } else {
    for (const d of model.domains) {
      const [px, py] = vertex(d.idx), list = model.goals.filter((g) => g.domain === d.id).sort((a, b) => (cur[b.id].progress - cur[a.id].progress) || (a.due < b.due ? -1 : 1));
      const c = Math.min(24, (clusterR - 24) / Math.sqrt(Math.max(list.length, 1)));
      list.forEach((g, n) => { const r = c * Math.sqrt(n + 0.5), a = n * 2.39996; put(g, px + r * Math.cos(a), py + r * Math.sin(a)); });
    }
  }
  return out;
}

// Marks: built once, never replaced.
const marks = {};
const aria = (g, st) => `${g.name}. ${g.dom.label}. Due ${fmtDate(g.due)}. ${st.status === "done" ? "Done" : st.status === "parked" ? "Parked" : st.progress + " percent"}.`;
for (const g of order) {
  const el = s("g", { class: "mark", tabindex: 0, role: "button", "data-id": g.id });
  const m = {
    el, g,
    hit: s("circle", { class: "hit" }), focus: s("circle", { class: "ring-focus" }),
    track: s("circle", { class: "track", "stroke-width": 2 }),
    arc: s("circle", { class: "arc", "stroke-width": 2, pathLength: 100 }),
    body: s("circle", {}), glyph: s("text", { class: "glyph", "text-anchor": "middle" }), check: s("path", { class: "check" }),
  };
  m.glyph.textContent = g.dom.glyph;
  m.title = s("title", {});
  el.append(m.title, m.hit, m.focus, m.track, m.arc, m.body, m.glyph, m.check);
  el.addEventListener("click", () => sheet.open(g.id, el));
  el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); sheet.open(g.id, el); } });
  marks[g.id] = m; marksLayer.append(el);
}
function geom(m, p) {
  const r = p.r, d = m.g.dom;
  m.el.setAttribute("transform", `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)})`);
  m.hit.setAttribute("r", Math.max(r + 6, MOBILE ? 20 : 13)); m.focus.setAttribute("r", r + 8);
  m.track.setAttribute("r", r + 3.5); m.arc.setAttribute("r", r + 3.5); m.arc.setAttribute("transform", "rotate(-90)");
  m.body.setAttribute("r", r);
  m.glyph.setAttribute("font-size", (r * 1.15).toFixed(1)); m.glyph.setAttribute("y", (r * 0.4).toFixed(1));
  const q = r * 0.5;
  m.check.setAttribute("d", `M${-q * 0.9} 0 L${-q * 0.2} ${q * 0.7} L${q} ${-q * 0.7}`); m.check.setAttribute("stroke-width", Math.max(1.6, r * 0.22).toFixed(2));
}
let state = model.at(idx);
function style(m) {
  const g = m.g, d = g.dom, st = state[g.id], done = st.status === "done", parked = st.status === "parked";
  const hollow = g.tier === 2 && !done && !parked;
  m.el.toggleAttribute("display", false);
  m.el.setAttribute("display", st.exists ? "inline" : "none");
  m.body.setAttribute("fill", hollow ? "#fbf8f3" : d.fill);
  m.body.setAttribute("fill-opacity", parked ? 0.3 : 1);
  m.body.setAttribute("stroke", parked || hollow || g.tier === 0 ? d.dark : "none");
  m.body.setAttribute("stroke-width", g.tier === 0 && !parked ? 1.5 : 2);
  m.body.setAttribute("stroke-dasharray", parked ? "3 2.5" : "none");
  const frac = done ? 100 : Math.max(0, Math.min(100, st.progress));
  m.arc.setAttribute("stroke-dasharray", `${frac} 100`); m.arc.setAttribute("display", frac > 0 && !parked ? "inline" : "none");
  m.track.setAttribute("display", parked ? "none" : "inline");
  m.glyph.setAttribute("display", g.tier === 0 && !done ? "inline" : "none");
  m.check.setAttribute("display", done ? "inline" : "none");
  const dim = focus && focus !== g.domain && focus !== g.bridge;
  m.el.classList.toggle("dim", !!dim);
  const label = aria(g, st); m.el.setAttribute("aria-label", label); m.title.textContent = label;
}

// Tween
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
let shown = {}, raf = 0;
function applyAll(p) { for (const id in marks) geom(marks[id], p[id]); shown = p; }
function go(to, dur) {
  cancelAnimationFrame(raf);
  if (reduced() || !dur) {
    applyAll(to);
    if (dur !== 0 && reduced()) marksLayer.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 150 });
    return;
  }
  const from = shown, t0 = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - t0) / dur), e = ease(t), p = {};
    for (const id in to) { const a = from[id], b = to[id]; p[id] = { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, r: a.r + (b.r - a.r) * e }; }
    applyAll(p);
    if (t < 1) raf = requestAnimationFrame(step); else shown = to;
  };
  raf = requestAnimationFrame(step);
}
function curProgress() { const o = {}; for (const g of model.goals) o[g.id] = state[g.id]; return o; }

// Lens control: a radiogroup with roving tabindex and arrow keys.
const radios = LENSES.map((l) => h("button", { type: "button", role: "radio", "aria-checked": "false", tabindex: -1, "data-lens": l.id }, l.name));
const cap = h("p", { class: "lens-cap", id: "lens-cap" });
const group = h("div", { class: "lens-control", role: "radiogroup", "aria-label": "Lens", "aria-describedby": "lens-cap" }, radios);
radios.forEach((b, i) => {
  b.addEventListener("click", () => setLens(b.dataset.lens, true));
  b.addEventListener("keydown", (e) => {
    const move = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (e.key === "Home" || e.key === "End") { e.preventDefault(); const t = radios[e.key === "Home" ? 0 : radios.length - 1]; t.focus(); t.click(); return; }
    if (!move) return;
    e.preventDefault();
    const t = radios[(i + move + radios.length) % radios.length]; t.focus(); t.click();
  });
});
const legendBox = h("div", { class: "lens-legend" });
function setLens(id, user) {
  if (!LENSES.some((l) => l.id === id)) id = "flower";
  const first = !shown || !Object.keys(shown).length;
  lens = id;
  const l = LENSES.find((x) => x.id === id);
  radios.forEach((b) => { const on = b.dataset.lens === id; b.setAttribute("aria-checked", String(on)); b.tabIndex = on ? 0 : -1; });
  for (const k in decos) decos[k].classList.toggle("on", k === id);
  cap.textContent = l.cap;
  legendBox.replaceChildren(legendRow([...l.legend, ...SHARED]));
  if (user && location.hash !== "#" + id) history.replaceState(null, "", "#" + id);
  go(targets(id, curProgress()), first ? 0 : 700);
  if (user) announce(`${l.name} lens. ${l.cap}`);
}
addEventListener("hashchange", () => { const id = location.hash.slice(1); if (LENSES.some((l) => l.id === id) && id !== lens) setLens(id, false); });

const sc = scrubber(model, { onChange: (i) => {
  idx = i; state = model.at(i);
  for (const id in marks) style(marks[id]);
  if (lens === "clusters") go(targets("clusters", curProgress()), 350);
  rebuildList();
} });
function rebuildList() { fallback.replaceChildren(textList(model, model.goalsAt(idx), (id, el) => sheet.open(id, el))); }
controls.append(h("div", { class: "lens-wrap" }, group, cap), sc.el, chips(model, (id) => { focus = id; for (const k in marks) style(marks[k]); }));
legend.append(domainKey(model), legendBox);
for (const id in marks) style(marks[id]);
rebuildList();
setLens(location.hash.slice(1) || "flower", false);
// Keep long end-anchored petal labels inside the canvas.
decos.flower.querySelectorAll('text[text-anchor="end"]').forEach((t) => { try { const w = t.getBBox().width, x = Number(t.getAttribute("x")); if (x - w < 6) t.setAttribute("x", 6 + w); } catch { /* not measurable */ } });
