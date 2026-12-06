// Constellation: goals are stars, areas are clusters on a pentagon. Pan and zoom by changing the SVG viewBox.
import { loadModel, reduced, fmtDate, hash, rng } from "../lib/model.js";
import { s, h, frame, scrubber, chips, detailSheet, textList, domainKey, legendRow, announce } from "../lib/ui.js";
import { place, WORLD, CENTERS, OUT } from "./layout.js";

const model = await loadModel();
const root = document.getElementById("root");
const { stage, controls, legend, fallback } = frame(root, { title: "Constellation", kicker: "Every goal is a star. Near is soon.", model });
let idx = model.days.length - 1, focusDom = null;
const sheet = detailSheet(model, { getGoals: () => model.goalsAt(idx) });
const pos = place(model);            // stable positions for every goal, computed once
const T_END = 2050;

const sky = h("div", { class: "sky" });
const svg = s("svg", { role: "group", "aria-label": "Goal constellation. Drag to move, scroll or pinch to zoom." });
const bg = s("g", { "aria-hidden": "true" }), world = s("g");
svg.append(bg, world); sky.append(svg);
const hint = h("p", { class: "hint" }, "Drag to move. Pinch or scroll to zoom. Double tap an area name to fly there.");
const zoomer = h("div", { class: "zoomer" },
  h("button", { type: "button", "aria-label": "Zoom in", onclick: () => zoomBy(1.6) }, "+"),
  h("button", { type: "button", "aria-label": "Zoom out", onclick: () => zoomBy(1 / 1.6) }, "−"),
  h("button", { type: "button", class: "wide", "aria-label": "Show everything", onclick: () => flyTo(null) }, "All"));
sky.append(hint, zoomer); stage.append(sky);

// Faint background star field, deterministic.
{ const r = rng(7); for (let i = 0; i < 170; i++) bg.append(s("circle", { cx: (r() * 2000 - 450).toFixed(0), cy: (r() * 1700 - 400).toFixed(0), r: (0.5 + r() * 1.1).toFixed(2), fill: "#f3efe6", opacity: (0.12 + r() * 0.2).toFixed(2) })); }

// ---- view (viewBox) ----
let ratio = 0.7, view = { cx: WORLD.w / 2, cy: WORLD.h / 2, w: WORLD.w }, anim = null;
const fitW = () => Math.max(ratio > 1 ? 1280 : 1000, WORLD.h / ratio);
const scale = () => sky.clientWidth / view.w;                 // screen px per world unit
function clampView() {
  view.w = Math.min(fitW(), Math.max(fitW() / 7, view.w));
  const hw = view.w / 2, hh = view.w * ratio / 2;
  view.cx = Math.min(WORLD.w + 120 - Math.min(hw, 100), Math.max(-120 + Math.min(hw, 100), view.cx));
  view.cy = Math.min(WORLD.h + 120 - Math.min(hh, 100), Math.max(-120 + Math.min(hh, 100), view.cy));
}
function applyView() {
  clampView();
  svg.setAttribute("viewBox", `${(view.cx - view.w / 2).toFixed(1)} ${(view.cy - view.w * ratio / 2).toFixed(1)} ${view.w.toFixed(1)} ${(view.w * ratio).toFixed(1)}`);
  applyScreenSizes();
}
// Things that should stay readable and tappable at any zoom are sized in screen pixels.
function applyScreenSizes() {
  const sc = scale(), k = view.w ? fitW() / view.w : 1;
  const star = Math.min(2.4, Math.max(0.85, Math.pow(0.8 / sc, 0.75)));
  world.querySelectorAll(".sz").forEach((el) => el.setAttribute("transform", `scale(${star.toFixed(2)})`));
  world.querySelectorAll(".hit").forEach((el) => el.setAttribute("r", (24 / sc).toFixed(1)));
  world.querySelectorAll(".cname text.cn").forEach((el) => { el.style.fontSize = (17 / sc).toFixed(1) + "px"; });
  world.querySelectorAll(".cname text.csub").forEach((el) => { el.style.fontSize = (13 / sc).toFixed(1) + "px"; });
  world.querySelectorAll(".gname").forEach((el) => {
    el.style.fontSize = (12.5 / sc).toFixed(1) + "px";
    const core = el.dataset.tier === "0";
    el.setAttribute("display", k >= (core ? 1.8 : 2.4) ? "inline" : "none");
  });
  world.querySelectorAll(".cname").forEach((g) => { const e = g.querySelector(".csub"); if (e) e.setAttribute("display", k < 1.5 ? "inline" : "none"); });
}
function setView(v, instant) {
  if (anim) cancelAnimationFrame(anim);
  if (instant || reduced()) { Object.assign(view, v); applyView(); return; }
  const a = { ...view }, t0 = performance.now(), D = 520;
  const step = (t) => { const p = Math.min(1, (t - t0) / D), e = p * p * (3 - 2 * p);
    view.cx = a.cx + (v.cx - a.cx) * e; view.cy = a.cy + (v.cy - a.cy) * e; view.w = a.w + (v.w - a.w) * e; applyView();
    if (p < 1) anim = requestAnimationFrame(step); };
  anim = requestAnimationFrame(step);
}
function zoomAt(f, px, py, instant) {   // px, py in world units stay fixed
  const w = Math.min(fitW(), Math.max(fitW() / 7, view.w / f)), r = w / view.w;
  setView({ cx: px - (px - view.cx) * r, cy: py - (py - view.cy) * r, w }, instant);
}
const zoomBy = (f) => zoomAt(f, view.cx, view.cy);
function flyTo(domId) {
  if (!domId) return setView({ cx: WORLD.w / 2, cy: WORLD.h / 2, w: fitW() });
  const c = CENTERS[domId];
  setView({ cx: c.x, cy: c.y, w: Math.max(fitW() / 7, Math.min(fitW(), 420)) });
}
const toWorld = (ev) => { const r = svg.getBoundingClientRect(); return { x: view.cx - view.w / 2 + (ev.clientX - r.left) / r.width * view.w, y: view.cy - view.w * ratio / 2 + (ev.clientY - r.top) / r.height * view.w * ratio }; };

// ---- gestures: drag to pan, wheel and pinch to zoom, double tap on an area name ----
const ptrs = new Map(); let moved = false, pinch0 = null, lastTap = { id: null, t: 0 };
sky.addEventListener("pointerdown", (e) => { if (e.target.closest(".zoomer")) return; ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY }); moved = false; pinch0 = null; });
sky.addEventListener("pointermove", (e) => {
  const p = ptrs.get(e.pointerId); if (!p) return;
  if (anim) { cancelAnimationFrame(anim); anim = null; }
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  if (ptrs.size === 1) {
    if (!moved && Math.hypot(e.clientX - p.sx, e.clientY - p.sy) < 6) return;
    if (!moved) { moved = true; sky.classList.add("grabbing"); try { sky.setPointerCapture(e.pointerId); } catch {} }
    const sc = scale(); view.cx -= dx / sc; view.cy -= dy / sc; applyView();
  } else if (ptrs.size === 2) {
    moved = true;
    const [a, b] = [...ptrs.values()]; p.x = e.clientX; p.y = e.clientY;
    const d = Math.hypot(a.x - b.x, a.y - b.y), mid = { clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 };
    if (pinch0) { const f = d / pinch0.d; const m = toWorld(mid); zoomAt(f, m.x, m.y, true); view.cx -= (mid.clientX - pinch0.mx) / scale(); view.cy -= (mid.clientY - pinch0.my) / scale(); applyView(); }
    pinch0 = { d, mx: mid.clientX, my: mid.clientY };
  }
  p.x = e.clientX; p.y = e.clientY;
});
const endPtr = (e) => { ptrs.delete(e.pointerId); pinch0 = null; if (!ptrs.size) sky.classList.remove("grabbing"); };
sky.addEventListener("pointerup", (e) => {
  const wasTap = !moved; endPtr(e);
  const cn = e.target.closest && e.target.closest(".cname");
  if (wasTap && cn) { const now = performance.now(); if (lastTap.id === cn.dataset.domain && now - lastTap.t < 420) { zoomToDomain(cn.dataset.domain); lastTap = { id: null, t: 0 }; } else lastTap = { id: cn.dataset.domain, t: now }; }
});
sky.addEventListener("pointercancel", endPtr);
sky.addEventListener("wheel", (e) => { e.preventDefault(); const m = toWorld(e); zoomAt(Math.exp(-e.deltaY * 0.0016), m.x, m.y, true); }, { passive: false });
sky.addEventListener("keydown", (e) => {
  if (e.target !== sky) return;
  const st = view.w * 0.12, map = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] };
  if (map[e.key]) { e.preventDefault(); view.cx += map[e.key][0]; view.cy += map[e.key][1]; applyView(); }
  else if (e.key === "+" || e.key === "=") zoomBy(1.4); else if (e.key === "-") zoomBy(1 / 1.4);
});
sky.setAttribute("tabindex", "0"); sky.setAttribute("aria-label", "Sky. Arrow keys move, plus and minus zoom. Tab goes to the stars.");
const ro = new ResizeObserver(() => { ratio = sky.clientHeight / sky.clientWidth; if (!ro.first) { ro.first = 1; view.w = fitW(); } applyView(); });
ro.observe(sky);

function zoomToDomain(id) { focusDom = id; syncFocus(); flyTo(id); announce(`Zoomed to ${model.dById[id].label}`); }
function syncFocus() { world.querySelectorAll("[data-domain]").forEach((el) => el.classList.toggle("dim", !!focusDom && el.dataset.domain !== focusDom && el.dataset.bridge !== focusDom)); document.querySelectorAll(".chip").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.domain === focusDom))); }

// ---- drawing ----
const gl = (id) => { const g = s("g"); g.id = id; return g; };
const starShape = (g, r, dom, done, parked) => {
  const fill = parked ? "none" : done ? "#fff3c4" : dom.fill, stroke = parked ? dom.fill : done ? "#ffffff" : "#ffffff";
  const common = { fill, stroke, "stroke-width": parked ? 1.6 : 0.8, "stroke-opacity": parked ? 0.8 : 0.55 };
  if (g.tier === 0) { // large, with rays
    const p = [], n = 8; for (let i = 0; i < n * 2; i++) { const a = Math.PI * i / n - Math.PI / 2, rr = i % 2 ? r * 0.42 : r * 1.0; p.push(`${(rr * Math.cos(a)).toFixed(1)},${(rr * Math.sin(a)).toFixed(1)}`); }
    return [s("polygon", { points: p.join(" "), ...common }), s("circle", { r: r * 0.36, fill: parked ? "none" : "#fff", opacity: parked ? 0 : 0.85 })];
  }
  if (g.tier === 1) { const q = r * 0.95, w = r * 0.34; return [s("polygon", { points: `0,${-q} ${w},${-w} ${q},0 ${w},${w} 0,${q} ${-w},${w} ${-q},0 ${-w},${-w}`, ...common })]; }
  return [s("circle", { r: r * 0.5, ...common })];
};
function draw() {
  const goals = model.goalsAt(idx);
  const links = gl("l-links"), outl = gl("l-out"), trails = gl("l-trails"), cores = gl("l-cores"), stars = gl("l-stars"), names = gl("l-names");
  const defs = s("defs");
  // Cluster cores and names
  for (const d of model.domains) {
    const c = CENTERS[d.id], o = OUT[d.id], a = Math.round(model.domainAvg(goals, d.id));
    cores.append(s("g", { "data-domain": d.id, transform: `translate(${c.x} ${c.y})`, "aria-hidden": "true" },
      s("circle", { r: 40, fill: d.fill, opacity: 0.08 }), s("circle", { r: 14, fill: d.fill, opacity: 0.2 }), s("circle", { r: 4.5, fill: "#fff3c4", opacity: 0.9 })));
    const nm = s("g", { class: "cname", "data-domain": d.id, transform: `translate(${o.x} ${o.y})`, role: "button", tabindex: 0, "aria-label": `${d.label}, average ${a} percent. Press Enter to zoom to this area.` },
      s("text", { class: "cn", "text-anchor": "middle", y: 0 }, s("tspan", { fill: d.fill }, d.glyph), ` ${d.label}`),
      s("text", { class: "csub cn", "text-anchor": "middle", y: 0, "font-size": 13 }, ""));
    nm.querySelector(".csub").setAttribute("class", "csub");
    nm.querySelector(".csub").textContent = `${a}% lit`;
    nm.querySelector(".csub").setAttribute("dy", "1.5em");
    nm.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); zoomToDomain(d.id); } });
    names.append(nm);
    // Faint constellation outline: line through the cluster's stars in due order.
    const mine = goals.filter((g) => g.domain === d.id).sort((x, y) => x.t - y.t).map((g) => pos[g.id]);
    if (mine.length > 1) outl.append(s("path", { "data-domain": d.id, d: mine.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" "), fill: "none", stroke: d.fill, "stroke-opacity": 0.28, "stroke-width": 1, "stroke-dasharray": "1 5", "stroke-linecap": "round" }));
  }
  for (const g of goals) {
    const p = pos[g.id], c = CENTERS[g.domain], d = g.dom, done = g.status === "done", parked = g.status === "parked";
    const f = Math.min(1, Math.max(0, (g.t - model.todayT) / (T_END - model.todayT)));
    const bright = done ? 1 : parked ? 0.5 : 0.62 + 0.38 * (1 - Math.sqrt(f));
    const prog = done ? 100 : g.progress;
    // trail from core to star: faint full length, lit part = progress
    const L = Math.hypot(p.x - c.x, p.y - c.y);
    trails.append(s("g", { "data-domain": g.domain, "data-bridge": g.bridge || null },
      s("line", { x1: c.x, y1: c.y, x2: p.x, y2: p.y, stroke: "#d9d6f0", "stroke-opacity": 0.13, "stroke-width": 1.2 }),
      parked ? null : s("line", { x1: c.x, y1: c.y, x2: p.x, y2: p.y, stroke: done ? "#fff3c4" : d.fill, "stroke-width": 2.6, "stroke-linecap": "round", "stroke-dasharray": `${(L * prog / 100).toFixed(1)} ${L.toFixed(1)}`, opacity: 0.95 })));
    // bridge: curved link to the other cluster's core
    if (g.bridge && CENTERS[g.bridge]) {
      const o = CENTERS[g.bridge], mx = (p.x + o.x) / 2, my = (p.y + o.y) / 2, nx = WORLD.w / 2 - mx, ny = WORLD.h / 2 - my, nl = Math.hypot(nx, ny) || 1;
      const qx = mx + nx / nl * 70, qy = my + ny / nl * 70, gid = `bg-${g.id}`;
      const grad = s("linearGradient", { id: gid, gradientUnits: "userSpaceOnUse", x1: p.x, y1: p.y, x2: o.x, y2: o.y }, s("stop", { offset: 0, "stop-color": d.fill }), s("stop", { offset: 1, "stop-color": g.bridgeDom.fill }));
      defs.append(grad);
      links.append(s("path", { "data-domain": g.domain, "data-bridge": g.bridge, d: `M${p.x.toFixed(1)} ${p.y.toFixed(1)} Q${qx.toFixed(1)} ${qy.toFixed(1)} ${o.x} ${o.y}`, fill: "none", stroke: `url(#${gid})`, "stroke-width": 2, "stroke-opacity": parked ? 0.25 : 0.7, "stroke-linecap": "round" }));
    }
    // the star
    const R = g.tier === 0 ? 15 : g.tier === 1 ? 10 : 7;
    const status = done ? "done" : parked ? "parked" : `${g.progress} percent`;
    const mk = s("g", { class: "mark", "data-domain": g.domain, "data-bridge": g.bridge || null, transform: `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`, role: "button", tabindex: 0,
      "aria-label": `${g.name}, ${d.label}${g.bridgeDom ? ` and ${g.bridgeDom.label}` : ""}, due ${fmtDate(g.due)}, ${status}${g.flag ? ", marked for review" : ""}` });
    const tw = s("g", { class: reduced() ? "" : "tw" });
    tw.style.animationDelay = `${-(hash(g.id) % 70) / 10}s`; tw.style.animationDuration = `${6 + (hash(g.id) % 50) / 10}s`;
    const sz = s("g", { class: "sz" }, s("circle", { class: "glow", r: R * 1.9, fill: done ? "#fff3c4" : d.fill, opacity: parked ? 0 : 0.2 * bright }), ...starShape(g, R, d, done, parked));
    sz.setAttribute("opacity", bright.toFixed(2));
    if (g.flag) sz.append(s("circle", { r: R * 1.35 + 4, fill: "none", stroke: "#f3efe6", "stroke-width": 1.8, "stroke-dasharray": "1.5 4", "stroke-linecap": "round" }));
    sz.append(s("circle", { class: "focus-ring", r: R * 1.5 + 8, fill: "none", stroke: "none", "stroke-opacity": 0 }));
    if (done) sz.append(s("path", { d: `M${R * 0.5} ${-R * 0.95} l${R * 0.28} ${R * 0.3} l${R * 0.55} ${-R * 0.62}`, fill: "none", stroke: "#fff3c4", "stroke-width": 2.2, "stroke-linecap": "round", "stroke-linejoin": "round", transform: `translate(${R * 0.5} ${-R * 0.4})` }));
    tw.append(sz);
    const hit = s("circle", { class: "hit", r: 24, fill: "#000", "fill-opacity": 0 });
    const lab = s("text", { class: "gname", x: R + 6, y: 4, "data-tier": g.tier, display: "none" }, g.name);
    mk.append(tw, hit, lab);
    mk.addEventListener("click", (e) => { if (moved) return; sheet.open(g.id, mk); });
    mk.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); sheet.open(g.id, mk); } });
    mk.addEventListener("focus", () => { const r = svg.getBoundingClientRect(), sc = scale(), sx = (p.x - (view.cx - view.w / 2)) * sc, sy = (p.y - (view.cy - view.w * ratio / 2)) * sc; if (sx < 20 || sy < 20 || sx > r.width - 20 || sy > r.height - 20) { view.cx = p.x; view.cy = p.y; applyView(); } });
    stars.append(mk);
  }
  world.replaceChildren(defs, outl, links, trails, cores, stars, names);
  applyScreenSizes(); syncFocus();
  fallback.replaceChildren(textList(model, goals, (id, el) => sheet.open(id, el)));
}

const sc = scrubber(model, { onChange: (i, user) => { idx = i; draw(); if (user) announce(`Overall ${Math.round(model.overall(model.goalsAt(i)))} percent`); } });
controls.append(sc.el, chips(model, (id) => { focusDom = id; syncFocus(); flyTo(id); }));
legend.append(domainKey(model), legendRow([
  "Each area is a cluster. Name and symbol tell it apart, color helps.",
  "Distance from the bright core is time: closer is sooner. Brighter is sooner too.",
  "The lit trail from the core is progress: the lit part of the line, out of the whole.",
  "Big star with rays: core now. Four points: supporting. Small dot: standalone.",
  "Golden-white with a check: done. Hollow and faint: parked. Dotted halo: marked for review.",
  "A curved ribbon between two clusters: a goal that serves both areas.",
  "Stars twinkle slowly unless you ask your device for less motion.",
]));
draw();
