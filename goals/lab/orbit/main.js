// Orbit: a purple sun (overall progress), five planets (areas) on one ring, goals as moons.
// Moon distance = time to due date, size = weight, phase = progress. Still layout is deterministic.
import { loadModel, decimalYear, fmtDate, hash, reduced, TIERS } from "../lib/model.js";
import { h, s, frame, scrubber, chips, detailSheet, textList, domainKey, legendRow, announce } from "../lib/ui.js";

const model = await loadModel();
const root = document.getElementById("root");
const { stage, controls, legend, fallback } = frame(root, { title: "Orbit", kicker: "A small solar system of my life.", model });
stage.classList.add("orbit-stage");

const C = 400, RING = 215, MOON_OUT = 118, HORIZON = 25, FULL_VB = "70 70 660 660";
const MOON_R = [12, 9, 7];
const GOLD = "#B88700", DARK = "#3a3d5c";
let idx = model.days.length - 1, focus = null, hold = reduced(), tNow = model.todayT;
const sheet = detailSheet(model, { getGoals: () => model.goalsAt(idx) });
const paused = new Set();

// Phase of a moon: a lit shape (right side lit) inside a dark disc. i is 0..1.
function litPath(r, i) {
  if (i <= 0.004) return "";
  if (i >= 0.996) return `M0 ${-r} A${r} ${r} 0 1 1 0 ${r} A${r} ${r} 0 1 1 0 ${-r}Z`;
  const rx = (r * Math.abs(1 - 2 * i)).toFixed(2);
  return `M0 ${-r} A${r} ${r} 0 0 1 0 ${r} A${rx} ${r} 0 0 ${i < 0.5 ? 0 : 1} 0 ${-r}Z`;
}

// Scene
const svg = s("svg", { viewBox: FULL_VB, role: "group", "aria-label": "Orbit picture: planets are areas, moons are goals", class: "orbit" });
const gHalo = s("g", { "aria-hidden": "true" }), gOrbits = s("g", { "aria-hidden": "true" }), gTethers = s("g", { "aria-hidden": "true" });
const gPlanets = s("g"), gMoons = s("g"), gLabels = s("g", { "aria-hidden": "true" });
svg.append(gHalo, gOrbits, gTethers, gPlanets, gMoons, gLabels);
stage.append(svg);
const tip = h("div", { class: "orbit-tip", hidden: true, "aria-hidden": "true" });
stage.append(tip);

// Sun
gHalo.append(
  s("circle", { cx: C, cy: C, r: RING, fill: "none", stroke: "#cfc8da", "stroke-width": 1.5, "stroke-dasharray": "2 7", "stroke-linecap": "round" }),
  s("circle", { cx: C, cy: C, r: 100, fill: "#8E4EC6", "fill-opacity": 0.07, class: "glow" }),
  s("circle", { cx: C, cy: C, r: 84, fill: "#8E4EC6", "fill-opacity": 0.1, class: "glow g2" }));
const R_RING = 74, CIRC = 2 * Math.PI * R_RING;
const sun = s("g", { role: "img", "aria-label": "Overall progress" });
const arc = s("circle", { cx: C, cy: C, r: R_RING, fill: "none", stroke: "#6B34A0", "stroke-width": 6, "stroke-linecap": "round", transform: `rotate(-90 ${C} ${C})` });
const track = s("circle", { cx: C, cy: C, r: R_RING, fill: "none", stroke: "#e6e1d8", "stroke-width": 6 });
const body = s("circle", { cx: C, cy: C, r: 62, fill: "#8E4EC6" });
const t1 = s("text", { x: C, y: C - 16, "text-anchor": "middle", class: "sun-name" }, model.name);
const t2 = s("text", { x: C, y: C + 14, "text-anchor": "middle", class: "sun-pct" });
const t3 = s("text", { x: C, y: C + 31, "text-anchor": "middle", class: "sun-sub" }, "OVERALL");
sun.append(track, arc, body, t1, t2, t3);
gPlanets.append(sun);

// Planets
const planets = model.domains.map((d, i) => {
  const a = (-90 + 72 * i) * Math.PI / 180, x = C + RING * Math.cos(a), y = C + RING * Math.sin(a);
  const g = s("g", { class: "planet", tabindex: 0, role: "button", "aria-label": "" });
  const disc = s("circle", { cx: x, cy: y, r: 30, fill: d.fill, stroke: d.dark, "stroke-width": 2 });
  const glyph = s("text", { x, y: y + 8, "text-anchor": "middle", class: "p-glyph", fill: d.id === "connection" ? "#fff" : "#1d1f3a" }, d.glyph);
  const ring = s("circle", { cx: x, cy: y, r: 36, fill: "none", stroke: "none", class: "ring-focus" });
  const hit = s("circle", { cx: x, cy: y, r: 44, fill: "#000", "fill-opacity": 0 });
  g.append(ring, disc, glyph, hit);
  const label = s("text", { x, y, "text-anchor": "middle", class: "p-label", fill: d.dark });
  const l1 = s("tspan", { x }, d.label), l2 = s("tspan", { x, dy: 16 });
  label.append(l1, l2);
  gPlanets.append(g); gLabels.append(label);
  const go = () => root.querySelector(`.chip[data-domain="${d.id}"]`).click();
  g.addEventListener("click", go);
  g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
  const grp = { d, i, a, x, y, g, disc, glyph, ring, label, l1, l2, pr: 30, moons: [] };
  return grp;
});
const pById = Object.fromEntries(planets.map((p) => [p.d.id, p]));

// Moons: one persistent element per goal, shown or hidden by the time scrub.
const moons = [];
for (const p of planets) {
  const list = model.goals.filter((g) => g.domain === p.d.id).sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1));
  list.forEach((g, k) => {
    const base0 = ((hash(g.id) % 628) / 100);
    const m = { g, p, k, base: base0 + k * 2.399, off: 0, orbitR: 60, r: MOON_R[g.tier] ?? 6 };
    m.other = g.bridge ? pById[g.bridge] : null;
    const lab = Math.sin(p.a) > 0.2 ? Math.PI / 2 : -Math.PI / 2;
    const dd = Math.atan2(Math.sin(m.base - lab), Math.cos(m.base - lab));
    if (Math.abs(dd) < 0.55) m.base += dd >= 0 ? 0.7 : -0.7;
    if (m.other) m.base = Math.atan2(m.other.y - p.y, m.other.x - p.x);
    m.el = s("g", { class: "mark moon", tabindex: 0, role: "button", "data-id": g.id });
    m.ringFocus = s("circle", { r: m.r + 6, fill: "none", stroke: "none", class: "ring-focus" });
    m.flagRing = s("circle", { r: m.r + 4, fill: "none", stroke: "#1d1f3a", "stroke-width": 1.6, "stroke-dasharray": "1.2 3", "stroke-linecap": "round" });
    m.dark = s("circle", { r: m.r, fill: DARK });
    m.tint = m.other ? s("circle", { r: m.r, fill: m.other.d.fill, "fill-opacity": 0.4 }) : null;
    m.lit = s("path", { fill: p.d.fill });
    m.edge = s("circle", { r: m.r, fill: "none", stroke: m.other ? m.other.d.fill : p.d.dark, "stroke-width": m.other ? 2 : 1.2 });
    m.outline = s("circle", { r: m.r, fill: "#fbf8f3", "fill-opacity": 0.6, stroke: "#1d1f3a", "stroke-opacity": 0.4, "stroke-width": 1.2, "stroke-dasharray": "3 2" });
    m.gold = s("circle", { r: m.r + 3.4, fill: "none", stroke: GOLD, "stroke-width": 2 });
    m.check = s("g", {}, s("circle", { cx: m.r * 0.85, cy: -m.r * 0.85, r: 5, fill: "#F5C518", stroke: "#1d1f3a", "stroke-width": 0.8 }),
      s("path", { d: `M${m.r * 0.85 - 2.4} ${-m.r * 0.85} l1.6 1.8 l3.2 -3.6`, fill: "none", stroke: "#1d1f3a", "stroke-width": 1.4, "stroke-linecap": "round", "stroke-linejoin": "round" }));
    m.hit = s("circle", { r: Math.max(m.r + 7, 16), fill: "#000", "fill-opacity": 0 });
    m.el.append(m.ringFocus, m.flagRing, m.dark, ...(m.tint ? [m.tint] : []), m.lit, m.edge, m.outline, m.gold, m.check, m.hit);
    m.orbit = s("circle", { cx: p.x, cy: p.y, r: 60, fill: "none", stroke: p.d.fill, "stroke-opacity": 0.28, "stroke-width": 1 });
    m.tether = m.other ? s("line", { stroke: m.other.d.fill, "stroke-width": 1.1, "stroke-opacity": 0.5, "stroke-dasharray": "4 4", "stroke-linecap": "round" }) : null;
    gOrbits.append(m.orbit); if (m.tether) gTethers.append(m.tether);
    gMoons.append(m.el);
    const show = () => { paused.add(g.id); showTip(m); };
    const hide = () => { paused.delete(g.id); tip.hidden = true; };
    m.el.addEventListener("pointerenter", show); m.el.addEventListener("pointerleave", hide);
    m.el.addEventListener("focus", show); m.el.addEventListener("blur", hide);
    m.el.addEventListener("click", () => sheet.open(g.id, m.el));
    m.el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); sheet.open(g.id, m.el); } });
    m.on = false;
    moons.push(m); p.moons.push(m);
  });
}

function showTip(m) {
  const g = m.cur || m.g;
  tip.replaceChildren(h("strong", {}, g.name), h("span", {}, g.status === "done" ? "Done" : g.status === "parked" ? "Parked" : `${Math.round(g.progress)} percent`), h("span", {}, `Due ${fmtDate(g.due)}`));
  tip.hidden = false;
  const a = m.el.getBoundingClientRect(), b = stage.getBoundingClientRect();
  tip.style.left = `${Math.max(8, Math.min(b.width - 8, a.left + a.width / 2 - b.left))}px`;
  const above = a.top - b.top > 90;
  tip.classList.toggle("below", !above);
  tip.style.top = `${above ? a.top - b.top - 6 : a.bottom - b.top + 6}px`;
}

function place(m) {
  const ang = m.other ? m.base + Math.sin(m.off) * 0.38 : m.base + m.off;
  const x = m.p.x + m.orbitR * Math.cos(ang), y = m.p.y + m.orbitR * Math.sin(ang);
  m.el.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
  if (m.tether) { m.tether.setAttribute("x1", x.toFixed(1)); m.tether.setAttribute("y1", y.toFixed(1)); m.tether.setAttribute("x2", m.other.x); m.tether.setAttribute("y2", m.other.y); }
}

function draw() {
  const goals = model.goalsAt(idx), byId = Object.fromEntries(goals.map((g) => [g.id, g]));
  tNow = idx === model.days.length - 1 ? model.todayT : decimalYear(model.days[idx]);
  const ov = Math.round(model.overall(goals));
  arc.setAttribute("stroke-dasharray", `${(CIRC * ov / 100).toFixed(1)} ${CIRC.toFixed(1)}`);
  t2.textContent = `${ov}%`;
  sun.setAttribute("aria-label", `${model.name}, overall progress ${ov} percent`);
  for (const p of planets) {
    const avg = model.domainAvg(goals, p.d.id), n = goals.filter((g) => g.domain === p.d.id).length;
    p.avg = Math.round(avg); p.pr = 26 + 20 * avg / 100;
    p.disc.setAttribute("r", p.pr.toFixed(1)); p.ring.setAttribute("r", (p.pr + 6).toFixed(1));
    p.glyph.setAttribute("y", (p.y + p.pr * 0.27).toFixed(1)); p.glyph.setAttribute("font-size", (p.pr * 0.95).toFixed(0));
    const below = Math.sin(p.a) > 0.2, ly = below ? p.y + p.pr + 20 : p.y - p.pr - 30;
    p.l1.setAttribute("y", ly.toFixed(0)); p.l2.setAttribute("y", (ly + 16).toFixed(0)); p.l2.textContent = `${p.avg}%`;
    p.g.setAttribute("aria-label", `${p.d.label}, average ${p.avg} percent, ${n} goals. Zoom in on this area`);
  }
  for (const m of moons) {
    const g = byId[m.g.id];
    m.on = !!g; m.cur = g;
    for (const el of [m.el, m.orbit, m.tether]) if (el) el.setAttribute("display", g ? "inline" : "none");
    if (!g) { paused.delete(m.g.id); continue; }
    const p = m.p, rin = p.pr + 20, frac = Math.log(1 + Math.max(0, g.t - tNow)) / Math.log(1 + HORIZON);
    m.orbitR = rin + (MOON_OUT - rin) * Math.min(1, frac);
    m.orbit.setAttribute("r", m.orbitR.toFixed(1));
    m.omega = 3.2 / m.orbitR;
    const done = g.status === "done", park = g.status === "parked", i = done ? 1 : Math.max(0, Math.min(1, g.progress / 100));
    m.lit.setAttribute("d", litPath(m.r, i));
    m.lit.setAttribute("display", park ? "none" : "inline");
    m.dark.setAttribute("display", park ? "none" : "inline");
    if (m.tint) m.tint.setAttribute("display", park ? "none" : "inline");
    m.edge.setAttribute("display", park ? "none" : "inline");
    m.outline.setAttribute("display", park ? "inline" : "none");
    m.gold.setAttribute("display", done ? "inline" : "none"); m.check.setAttribute("display", done ? "inline" : "none");
    m.flagRing.setAttribute("display", g.flag && !done && !park ? "inline" : "none");
    m.el.setAttribute("aria-label", `${g.name}, ${g.dom.label}${g.bridgeDom ? ` and ${g.bridgeDom.label}` : ""}, due ${fmtDate(g.due)}, ${done ? "done" : park ? "parked" : Math.round(g.progress) + " percent"}${g.flag ? ", marked for review" : ""}`);
    place(m);
  }
  fallback.replaceChildren(textList(model, goals, (id, el) => sheet.open(id, el)));
  if (!tip.hidden) { const m = moons.find((x) => paused.has(x.g.id)); if (m && m.on) showTip(m); else tip.hidden = true; }
}

// Motion
let last = 0;
function frameLoop(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (!hold && !document.hidden) {
    for (const m of moons) {
      if (!m.on || paused.has(m.g.id)) continue;
      m.off += (m.other ? m.omega * 2 : m.omega) * dt; place(m);
    }
  }
  requestAnimationFrame(frameLoop);
}
const holdBtn = h("button", { type: "button", class: "btn small", "aria-pressed": String(hold), onclick: () => setHold(!hold) }, "Hold still");
function setHold(v) {
  hold = v; holdBtn.setAttribute("aria-pressed", String(v)); svg.classList.toggle("moving", !v);
  announce(v ? "Moons are holding still" : "Moons are drifting");
}
if (reduced()) { holdBtn.disabled = true; holdBtn.title = "Motion is turned off in your device settings"; }
svg.classList.toggle("moving", !hold);

// Focus and zoom
function applyView() {
  const sm = innerWidth <= 700;
  planets.forEach((p) => p.g.classList.toggle("dim-p", false));
  const p = focus && pById[focus];
  svg.setAttribute("viewBox", p && sm ? `${(p.x - 165).toFixed(0)} ${(p.y - 165).toFixed(0)} 330 330` : FULL_VB);
  svg.classList.toggle("zoomed", !!(p && sm));
  for (const q of planets) {
    const dim = !!focus && q.d.id !== focus;
    for (const el of [q.g, q.label, ...q.moons.map((m) => m.el), ...q.moons.map((m) => m.orbit), ...q.moons.map((m) => m.tether)]) if (el) el.classList.toggle("dim", dim);
  }
  tip.hidden = true;
}
addEventListener("resize", applyView);

const sc = scrubber(model, { onChange: (i, user) => { idx = i; draw(); if (user) announce(`Overall ${Math.round(model.overall(model.goalsAt(i)))} percent`); } });
controls.append(sc.el, holdBtn, chips(model, (id) => { focus = id; applyView(); }));

// Legend, with a phase strip drawn by the same function the moons use.
function phaseStrip() {
  const w = s("svg", { viewBox: "0 0 190 30", width: 190, height: 30, role: "img", "aria-label": "Moon phases: new moon is 0 percent, half moon 50, full moon 100" });
  [0, 0.25, 0.5, 0.75, 1].forEach((v, k) => {
    const g = s("g", { transform: `translate(${18 + k * 38} 15)` });
    g.append(s("circle", { r: 11, fill: DARK }), s("path", { d: litPath(11, v), fill: "#6B34A0" }), s("circle", { r: 11, fill: "none", stroke: "#6B34A0", "stroke-width": 1 }));
    w.append(g);
  });
  return h("span", { class: "phase-strip" }, w, h("span", {}, "new to full: 0 to 100 percent"));
}
legend.append(domainKey(model), legendRow([
  "Planet size: how far along that area is on average. The number is exact.",
  "Moon distance from its planet: time to the due date. Close is soon.",
  "Moon size: weight (core is biggest). Dotted ring: marked for review. Gold ring and check: done. Faint dashed outline: parked.",
  "Two-tone moon with a thin line: a goal that links two areas.",
  "Purple sun: overall progress. Moons drift slowly; hover or focus one and it stops.",
]), h("div", { class: "phase-row" }, phaseStrip()));
setHold(hold); draw(); requestAnimationFrame((t) => { last = t; frameLoop(t); });
