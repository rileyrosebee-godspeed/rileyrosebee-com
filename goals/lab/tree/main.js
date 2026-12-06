// Growing Tree: five branches (one per area), goals as buds, blooms, fruit and withered leaves,
// growth rings at the base for weekly practice rhythm. Scrubbing time grows the tree. Seeded shapes only.
import { loadModel, rng, hash, reduced, fmtDate, addDays, daysBetween, clamp } from "../lib/model.js";
import { h, s, frame, scrubber, chips, detailSheet, textList, domainKey, legendRow, announce } from "../lib/ui.js";

const model = await loadModel();
const root = document.getElementById("root");
const { stage, controls, legend, fallback } = frame(root, { title: "Growing Tree", kicker: "Each goal grows where its time is.", model });
let focus = null, idx = model.days.length - 1;
const sheet = detailSheet(model, { getGoals: () => model.goalsAt(idx) });

const BARK = "#7a5a40", LEAF = "#5c7a4a";
const lerp = (a, b, t) => a + (b - a) * t;
const mixHex = (a, b, t) => { const p = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)); const A = p(a), B = p(b); return "#" + A.map((v, i) => Math.round(lerp(v, B[i], t)).toString(16).padStart(2, "0")).join(""); };
const SPAN = Math.max(0.5, Math.min(2050, Math.max(...model.goals.map((g) => g.t))) - model.todayT);
const sqrtScale = (t) => Math.sqrt(clamp((t - model.todayT) / SPAN, 0, 1));

// Layouts: desktop is wide, phone is tall so marks stay big enough to tap.
const LAYOUTS = {
  wide: { W: 1000, H: 800, cx: 500, top: 570, ground: 650, ringY: 722, ringR: 88, angles: [-66, -33, 0, 33, 66], reach: 1, k: 1, small: false },
  tall: { W: 600, H: 820, cx: 300, top: 580, ground: 650, ringY: 730, ringR: 78, angles: [-54, -28, 0, 28, 54], reach: 0.95, k: 1.3, small: true },
};

let L, svgEl, branches, goalsM, ringEls, weekN, tip, raf = null;
const tipTargets = [];

function build() {
  L = innerWidth <= 700 ? LAYOUTS.tall : LAYOUTS.wide;
  stage.replaceChildren();
  svgEl = s("svg", { viewBox: `0 0 ${L.W} ${L.H}`, class: "tree-svg" + (L.small ? " small" : ""), role: "group", "aria-label": "Growing tree of goals. Goals are listed below the picture." });
  const defs = s("defs");
  defs.append(
    s("linearGradient", { id: "sky", x1: 0, y1: 0, x2: 0, y2: 1 }, s("stop", { offset: 0, "stop-color": "#fdf6e6" }), s("stop", { offset: 0.7, "stop-color": "#fbe9d0" }), s("stop", { offset: 1, "stop-color": "#f7dcc0" })),
    s("radialGradient", { id: "wood" }, s("stop", { offset: 0, "stop-color": "#f1dfb9" }), s("stop", { offset: 1, "stop-color": "#e0c492" })));
  svgEl.append(defs);
  svgEl.append(s("rect", { x: 0, y: 0, width: L.W, height: L.H, fill: "url(#sky)", rx: 18 }));

  // Sun and bird: quiet, ambient.
  const sx = L.small ? 90 : 120, sy = L.small ? 90 : 105;
  svgEl.append(s("circle", { class: "sun-halo", cx: sx, cy: sy, r: 62, fill: "#f9d98f", opacity: 0.6 }), s("circle", { cx: sx, cy: sy, r: 36, fill: "#f6c75a" }));
  const bx = L.small ? 470 : 820, by = L.small ? 120 : 130;
  svgEl.append(s("g", { "aria-hidden": "true", transform: `translate(${bx} ${by})` }, s("g", { class: "bird" },
    s("g", { class: "wing" }, s("path", { d: "M-18 4 Q-9 -8 0 2 Q9 -8 18 4 Q9 -2 0 6 Q-9 -2 -18 4 Z", fill: "#4a4a63" })))));
  // Ground
  svgEl.append(s("path", { d: `M0 ${L.ground - 14} Q${L.W * 0.25} ${L.ground - 34} ${L.W * 0.5} ${L.ground - 16} T${L.W} ${L.ground - 20} V${L.H} H0 Z`, fill: "#e6dcbc" }),
    s("path", { d: `M0 ${L.ground + 6} Q${L.W * 0.3} ${L.ground - 6} ${L.W * 0.55} ${L.ground + 8} T${L.W} ${L.ground + 2} V${L.H} H0 Z`, fill: "#d9cca4" }));

  buildRings();
  // Trunk
  const tr = rng(hash("trunk")), tw = 34 * L.k * 0.9;
  const tp = [];
  for (let j = 0; j <= 10; j++) { const y = L.ground + 4 - (L.ground + 4 - (L.top - 4)) * (j / 10), w = lerp(tw * 1.25, tw * 0.62, j / 10) + (tr() - 0.5) * 3; tp.push([w, y]); }
  const left = tp.map(([w, y]) => `${(L.cx - w / 2).toFixed(1)} ${y.toFixed(1)}`), right = tp.slice().reverse().map(([w, y]) => `${(L.cx + w / 2).toFixed(1)} ${y.toFixed(1)}`);
  svgEl.append(s("path", { d: `M${left.join(" L")} L${right.join(" L")} Z`, fill: BARK, stroke: "#5b4230", "stroke-width": 1.5, "stroke-linejoin": "round" }));

  // Branches
  branches = model.domains.map((d, i) => makeBranch(d, i));
  goalsM = [];
  for (const b of branches) svgEl.append(b.g);
  for (const g of model.goals) goalsM.push(makeGoal(g));
  for (const b of branches) {
    b.label = s("text", { class: "dom-label", "text-anchor": "middle", fill: b.d.dark, "aria-hidden": "true" });
    svgEl.append(b.label);
  }
  // Overall, quiet, top right.
  const ox = L.small ? 520 : 905, oy = L.small ? 56 : 62;
  svgEl.append(s("text", { class: "overall", x: ox, y: oy, "text-anchor": "middle", id: "ov" }), s("text", { class: "overall-sub", x: ox, y: oy + (L.small ? 18 : 14), "text-anchor": "middle" }, "OVERALL"));
  tip = s("g", { class: "tip", hidden: true });
  svgEl.append(tip);
  stage.append(svgEl);
  prime();
}

function bez(P, t) { const u = 1 - t; return [u * u * u * P[0][0] + 3 * u * u * t * P[1][0] + 3 * u * t * t * P[2][0] + t * t * t * P[3][0], u * u * u * P[0][1] + 3 * u * u * t * P[1][1] + 3 * u * t * t * P[2][1] + t * t * t * P[3][1]]; }

function makeBranch(d, i) {
  const r = rng(hash("branch-" + d.id));
  const gs = model.goals.filter((g) => g.domain === d.id);
  const dgOf = (g) => 95 * L.reach + sqrtScale(g.t) * 400 * L.reach;
  const dgMax = gs.length ? Math.max(...gs.map(dgOf)) : 90;
  const chord = (dgMax + 50) / 1.05;
  const a = L.angles[i] * Math.PI / 180, dir = (an) => [Math.sin(an), -Math.cos(an)];
  const p0 = [L.cx + (i - 2) * 8 * L.k, L.top + 6];
  const add = (p, v, m) => [p[0] + v[0] * m, p[1] + v[1] * m];
  const perp = (v) => [-v[1], v[0]];
  const p3 = add(p0, dir(a * 0.78), chord);
  let p1 = add(p0, dir(a), chord * 0.4), p2 = add(p3, dir(a * 0.45), -chord * 0.3);
  p1 = add(p1, perp(dir(a)), (r() - 0.5) * chord * 0.1); p2 = add(p2, perp(dir(a)), (r() - 0.5) * chord * 0.1);
  const P = [p0, p1, p2, p3];
  const tab = []; let acc = 0, prev = p0;
  for (let j = 0; j <= 100; j++) { const q = bez(P, j / 100); acc += Math.hypot(q[0] - prev[0], q[1] - prev[1]); tab.push({ q, d: acc }); prev = q; }
  const wob = Array.from({ length: 49 }, () => (r() - 0.5) * 1.6);
  const gradId = "bg-" + d.id;
  const grad = s("linearGradient", { id: gradId, gradientUnits: "userSpaceOnUse" }, s("stop", { offset: 0, "stop-color": BARK }), s("stop", { offset: 0.3, "stop-color": mixHex(BARK, d.dark, 0.7) }), s("stop", { offset: 1, "stop-color": d.fill }));
  svgEl.querySelector("defs").append(grad);
  const ribbon = s("path", { fill: `url(#${gradId})`, stroke: "#4a3626", "stroke-opacity": 0.35, "stroke-width": 1, "stroke-linejoin": "round" });
  const g = s("g", { class: "dom", "data-domain": d.id });
  g.append(ribbon);
  return { d, i, g, ribbon, grad, tab, total: acc, p0, wB: 8 * L.k + chord * 0.016, wob, dgOf, cur: 0.65, tgt: 0.65, twigs: s("g"), stalks: s("g"), marks: s("g") };
}

function at(b, dist) { // point and tangent at arc distance
  const t = b.tab; dist = clamp(dist, 0, b.total);
  let lo = 0, hi = t.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (t[m].d < dist) lo = m; else hi = m; }
  const A = t[lo], B = t[hi], u = B.d === A.d ? 0 : (dist - A.d) / (B.d - A.d);
  const dx = B.q[0] - A.q[0], dy = B.q[1] - A.q[1], len = Math.hypot(dx, dy) || 1;
  return { x: lerp(A.q[0], B.q[0], u), y: lerp(A.q[1], B.q[1], u), tx: dx / len, ty: dy / len };
}

function drawBranch(b) {
  const Lv = b.total * clamp(b.cur, 0.2, 1), M = 48, lp = [], rp = [];
  for (let j = 0; j <= M; j++) {
    const p = at(b, Lv * j / M), u = j / M, w = (b.wB * Math.pow(1 - u, 0.6) + 2.4 + b.wob[j] * (1 - u)) / 2;
    lp.push(`${(p.x + p.ty * w).toFixed(1)} ${(p.y - p.tx * w).toFixed(1)}`); rp.push(`${(p.x - p.ty * w).toFixed(1)} ${(p.y + p.tx * w).toFixed(1)}`);
  }
  b.ribbon.setAttribute("d", `M${lp.join(" L")} L${rp.reverse().join(" L")} Z`);
  const tipP = at(b, Lv);
  b.grad.setAttribute("x1", b.p0[0]); b.grad.setAttribute("y1", b.p0[1]); b.grad.setAttribute("x2", tipP.x.toFixed(1)); b.grad.setAttribute("y2", tipP.y.toFixed(1));
  const lab = at(b, Lv + 6);
  const lx = clamp(lab.x + lab.tx * 26, L.small ? 95 : 70, L.W - (L.small ? 95 : 70)), ly = lab.y + lab.ty * 24 + (L.small ? 6 : 4);
  b.label.setAttribute("x", lx.toFixed(1)); b.label.setAttribute("y", ly.toFixed(1));
  b.label.textContent = `${b.d.glyph} ${b.d.label}`;
}

// Goal marks
const TIER_R = [22, 17, 13];
function makeGoal(g) {
  const b = branches[g.dom.idx], r = rng(hash("goal-" + g.id));
  const k = L.k, rr = TIER_R[g.tier] * k;
  const el = s("g", { class: "mark", role: "button", tabindex: 0, "data-id": g.id });
  const ringFocus = s("circle", { class: "ring-focus", r: rr + 12 });
  const hit = s("circle", { r: Math.max(rr + 8, L.small ? 24 : 18), fill: "#fff", "fill-opacity": 0 });
  const art = s("g", { class: "art" });
  el.append(hit, ringFocus, art);
  const stalk = s("path", { fill: "none", stroke: g.dom.dark, "stroke-width": 1.8, "stroke-linecap": "round" });
  const side = r() < 0.5 ? -1 : 1;
  const m = { g, b, el, art, stalk, hit, rr, side, jit: r(), rot: r() * Math.PI * 2, cur: { p: 0, a: 0 }, tgt: { p: 0, a: 0 }, status: "live", twig: null, kind: "", pc: -1, sig: "" };
  b.stalks.append(stalk); b.marks.append(el);
  if (g.bridge) {
    const ob = branches[model.dById[g.bridge].idx];
    m.ob = ob; m.twig = s("g", { "data-bridge": g.id });
    m.twigPath = s("path", { fill: "none", stroke: ob.d.dark, "stroke-width": 2.6 * Math.min(k, 1.15), "stroke-linecap": "round" });
    m.graft = s("g"); m.graft.append(s("circle", { r: 5, fill: ob.d.fill, stroke: ob.d.dark, "stroke-width": 1.5 }), s("circle", { r: 5, fill: g.dom.fill, stroke: g.dom.dark, "stroke-width": 1.5, "stroke-dasharray": "0 0", opacity: 0 }));
    m.twig.append(m.twigPath, m.graft); b.twigs.append(m.twig);
  }
  const act = () => sheet.open(g.id, el);
  el.addEventListener("click", act);
  el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); act(); } });
  el.addEventListener("pointerenter", (e) => { if (e.pointerType !== "touch") showTip(m); });
  el.addEventListener("pointerleave", hideTip);
  el.addEventListener("focus", () => showTip(m));
  el.addEventListener("blur", hideTip);
  return m;
}

function assemble() { for (const b of branches) b.g.append(b.twigs, b.stalks, b.marks); }

function showTip(m) {
  const cur = model.goalsAt(idx).find((x) => x.id === m.g.id); if (!cur) return;
  const txt = `${m.g.name}: ${cur.status === "done" ? "done" : cur.status === "parked" ? "parked" : Math.round(cur.progress) + "%"}`;
  const fs = L.small ? 18 : 13, w = txt.length * fs * 0.56 + 16, hgt = fs + 14;
  const x = clamp(m.x - w / 2, 6, L.W - w - 6), y = m.y - m.rr - hgt - 10 < 6 ? m.y + m.rr + 12 : m.y - m.rr - hgt - 10;
  tip.replaceChildren(s("rect", { x, y, width: w, height: hgt, rx: 7 }), s("text", { x: x + 8, y: y + hgt - 8 }, txt));
  tip.removeAttribute("hidden");
}
function hideTip() { tip.setAttribute("hidden", ""); }

// Shapes. All centred on 0,0; art is rebuilt when state or rounded progress changes.
function artFor(m, p, status) {
  const { g, rr } = m, d = g.dom, out = [];
  const stroke = { stroke: d.dark, "stroke-width": 1.4, "stroke-linejoin": "round" };
  if (status === "parked") {
    const w = rr * 1.5;
    out.push(s("path", { d: `M0 -${rr * 0.4} C${w * 0.8} 0 ${w * 0.7} ${w * 1.1} ${w * 0.15} ${w * 1.6} C${-w * 0.2} ${w * 1.0} ${-w * 0.5} ${w * 0.2} 0 -${rr * 0.4} Z`, fill: "#bdb8ad", stroke: "#8a857a", "stroke-width": 1.4 }),
      s("path", { d: `M0 -${rr * 0.4} Q${w * 0.2} ${w * 0.5} ${w * 0.15} ${w * 1.5}`, fill: "none", stroke: "#8a857a", "stroke-width": 1 }));
    return out;
  }
  if (status === "done") {
    out.push(s("path", { d: `M0 ${-rr * 0.9} Q${rr * 0.3} ${-rr * 1.4} ${rr * 0.7} ${-rr * 1.3} Q${rr * 0.5} ${-rr * 0.85} 0 ${-rr * 0.9}`, fill: LEAF, stroke: "#46603a", "stroke-width": 1 }),
      s("circle", { r: rr, cy: 0, fill: d.fill, ...stroke }),
      s("path", { d: `M${-rr * 0.42} ${rr * 0.02} L${-rr * 0.1} ${rr * 0.34} L${rr * 0.46} ${-rr * 0.3}`, fill: "none", stroke: "#fff", "stroke-width": Math.max(2, rr * 0.2), "stroke-linecap": "round", "stroke-linejoin": "round" }),
      s("path", { d: `M${-rr * 0.42} ${rr * 0.02} L${-rr * 0.1} ${rr * 0.34} L${rr * 0.46} ${-rr * 0.3}`, fill: "none", stroke: d.dark, "stroke-width": Math.max(0.8, rr * 0.07), "stroke-linecap": "round", opacity: 0.0 }));
    return out;
  }
  if (p < 34) {
    const sc = 0.72 + 0.28 * (p / 34), r = rr * sc;
    out.push(s("path", { d: `M0 ${-r * 1.45} C${r * 1.0} ${-r * 0.3} ${r * 0.85} ${r * 0.95} 0 ${r} C${-r * 0.85} ${r * 0.95} ${-r * 1.0} ${-r * 0.3} 0 ${-r * 1.45} Z`, fill: d.fill, ...stroke }),
      s("path", { d: `M${-r * 0.55} ${r * 0.55} Q0 ${r * 0.1} ${r * 0.55} ${r * 0.55}`, fill: "none", stroke: LEAF, "stroke-width": 2.4, "stroke-linecap": "round" }),
      s("path", { d: `M0 ${-r * 1.0} L0 ${r * 0.3}`, fill: "none", stroke: d.dark, "stroke-opacity": 0.45, "stroke-width": 1.2 }));
    return out;
  }
  const q = (p - 34) / 66, n = 4 + Math.floor(q * 4.99), sz = rr * (0.85 + 0.55 * q);
  for (let i = 0; i < n; i++) {
    const ang = m.rot + (i * 2 * Math.PI) / n;
    out.push(s("ellipse", { cx: 0, cy: -sz * 0.52, rx: sz * 0.36 * (n > 6 ? 0.85 : 1), ry: sz * 0.58, fill: d.fill, ...stroke, transform: `rotate(${(ang * 180 / Math.PI).toFixed(1)})` }));
  }
  out.push(s("circle", { r: sz * 0.34, fill: "#fff3d6", stroke: d.dark, "stroke-width": 1.4 }),
    s("text", { "text-anchor": "middle", y: sz * 0.14, "font-size": Math.max(8, sz * 0.4), fill: d.dark, "aria-hidden": "true" }, d.glyph));
  return out;
}

// Place marks on their branch. Marks sit on short stalks, alternating sides, never jumping.
function place(b) {
  const Lv = b.total * clamp(b.cur, 0.2, 1);
  const own = goalsM.filter((m) => m.b === b).sort((a, c) => a.g.t - c.g.t);
  own.forEach((m, n) => {
    const dist = clamp(b.dgOf(m.g) * clamp(b.cur, 0.2, 1) * (L.small ? 1 : 1) / 1, 40, Lv - 6);
    const p = at(b, dist);
    let side = n % 2 ? 1 : -1;
    if (m.ob) side = (p.ty * (m.ob.i - b.i) > 0 ? 1 : -1);
    const off = (20 + m.jit * 12 + m.rr * 0.5) * L.k * (m.g.tier === 0 ? 1.1 : 1);
    const nx = p.ty * side, ny = -p.tx * side; // perpendicular
    // lean the stalk upward a little so it reads as growing
    const ox = nx * off, oy = ny * off * 0.8 - off * 0.35;
    m.x = p.x + ox; m.y = p.y + oy; m.bx = p.x; m.by = p.y;
    m.stalk.setAttribute("d", `M${p.x.toFixed(1)} ${p.y.toFixed(1)} Q${(p.x + ox * 0.2).toFixed(1)} ${(p.y + oy * 0.9).toFixed(1)} ${m.x.toFixed(1)} ${m.y.toFixed(1)}`);
    if (m.twig) {
      const ob = m.ob, lim = ob.total * clamp(ob.cur, 0.2, 1);
      let best = null, bd = 1e9;
      for (const s2 of ob.tab) { if (s2.d > lim - 4 || s2.d < 30) continue; const dd = Math.hypot(s2.q[0] - m.x, s2.q[1] - m.y); if (dd < bd) { bd = dd; best = s2; } }
      const op = best ? { x: best.q[0], y: best.q[1] } : at(ob, 40);
      const mx = (m.x + op.x) / 2, my = (m.y + op.y) / 2 - 12 * L.k;
      m.twigPath.setAttribute("d", `M${m.x.toFixed(1)} ${m.y.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${op.x.toFixed(1)} ${op.y.toFixed(1)}`);
      m.graft.setAttribute("transform", `translate(${op.x.toFixed(1)} ${op.y.toFixed(1)})`);
    }
  });
}

function drawMark(m) {
  const a = clamp(m.cur.a, 0, 1);
  m.el.setAttribute("transform", `translate(${m.x.toFixed(1)} ${m.y.toFixed(1)}) scale(${(a || 0.001).toFixed(3)})`);
  m.el.style.display = a < 0.01 ? "none" : "";
  m.stalk.style.opacity = a < 0.01 ? 0 : a;
  if (m.twig) m.twig.style.display = a < 0.01 ? "none" : "";
  const p = Math.round(m.cur.p), sig = m.status + "|" + (m.status === "live" ? (p < 34 ? "b" + Math.round(p / 4) : "f" + p) : "") + "|" + (m.g.flag ? 1 : 0);
  if (sig !== m.sig) {
    m.sig = sig;
    const kids = artFor(m, p, m.status);
    if (m.g.flag && m.status !== "parked") kids.push(s("circle", { r: m.rr * 1.5 + 4, fill: "none", stroke: m.g.dom.dark, "stroke-width": 1.6, "stroke-dasharray": "2 4", "stroke-linecap": "round" }));
    m.art.replaceChildren(...kids);
  }
}

// State -> targets, then ease toward them.
function prime() {
  setTargets(true);
  assemble();
  step(true);
}
function setTargets(snap) {
  const goals = model.goalsAt(idx), by = Object.fromEntries(goals.map((g) => [g.id, g]));
  for (const b of branches) {
    const live = goals.filter((g) => g.domain === b.d.id && g.status !== "parked");
    b.tgt = 0.65 + 0.35 * (live.length ? model.domainAvg(goals, b.d.id) / 100 : 0);
  }
  for (const m of goalsM) {
    const g = by[m.g.id];
    m.tgt.a = g ? 1 : 0;
    if (g) { m.status = g.status; m.tgt.p = g.status === "done" ? 100 : g.progress; m.live = g; m.label = `${m.g.name}, due ${fmtDate(m.g.due)}, ${g.status === "done" ? "done" : g.status === "parked" ? "parked" : Math.round(g.progress) + " percent"}`; m.el.setAttribute("aria-label", m.label); }
    else m.el.setAttribute("aria-label", `${m.g.name}, not planted yet`);
    m.el.setAttribute("tabindex", g ? 0 : -1);
  }
  weekTargets();
  if (snap) { for (const b of branches) b.cur = b.tgt; for (const m of goalsM) { m.cur.a = m.tgt.a; m.cur.p = m.tgt.p; } for (const r of ringEls) r.cur = r.tgt; }
  applyFocus();
  const ov = document.getElementById("ov"); if (ov) ov.textContent = `${Math.round(model.overall(goals))}%`;
}
function step(force) {
  let moving = false;
  const ease = (o, k) => { const d = o.tgt - o.cur; if (Math.abs(d) < 0.002) { o.cur = o.tgt; return false; } o.cur += d * k; return true; };
  for (const b of branches) { if (ease(b, 0.14)) moving = true; }
  for (const m of goalsM) {
    const c = { cur: m.cur.a, tgt: m.tgt.a }, pp = { cur: m.cur.p, tgt: m.tgt.p };
    if (ease(c, 0.16)) moving = true; if (ease(pp, 0.12)) moving = true;
    m.cur.a = c.cur; m.cur.p = pp.cur;
  }
  for (const r of ringEls) if (ease(r, 0.15)) moving = true;
  for (const b of branches) drawBranch(b);
  for (const b of branches) place(b);
  for (const m of goalsM) drawMark(m);
  drawRings();
  if (moving && !reduced()) raf = requestAnimationFrame(() => step());
  else raf = null;
}
function go() { setTargets(reduced()); if (reduced()) step(); else if (!raf) raf = requestAnimationFrame(() => step()); }

function applyFocus() {
  for (const b of branches) { const dim = focus && focus !== b.d.id; b.g.classList.toggle("dim", !!dim); b.label.classList.toggle("dim", !!dim); }
  for (const m of goalsM) if (m.twig) { const dim = focus && focus !== m.g.domain && focus !== m.g.bridge; m.twig.style.opacity = dim ? 0.16 : ""; if (!dim && focus === m.g.bridge && focus !== m.g.domain) m.twig.style.opacity = 1; }
}

// Growth rings: a cut log in the foreground. One ring per week; width and darkness = practice rhythm.
function buildRings() {
  const start = model.days[0];
  weekN = Math.max(1, Math.ceil((daysBetween(start, model.today) + 1) / 7));
  const R = L.ringR, cx = L.cx, cy = L.ringY, sq = 0.5;
  const g = s("g", { role: "img", "aria-label": "Growth rings at the base of the trunk, one ring per week of history. Thicker, darker rings mean a steadier practice week." });
  g.append(s("ellipse", { cx, cy: cy + 6, rx: R + 10, ry: (R + 10) * sq, fill: "#000", opacity: 0.08 }),
    s("ellipse", { cx, cy, rx: R + 6, ry: (R + 6) * sq, fill: "#6b4a35" }),
    s("ellipse", { cx, cy, rx: R, ry: R * sq, fill: "url(#wood)" }));
  ringEls = [];
  for (let w = 0; w < weekN; w++) {
    const band = R / weekN, rad = band * (w + 0.5);
    const e = s("ellipse", { cx, cy, rx: rad, ry: rad * sq, fill: "none", "stroke-linecap": "round" });
    g.append(e); ringEls.push({ e, w, rad, band, cur: 0, tgt: 0, rv: 0.35 });
  }
  g.append(s("circle", { cx, cy, r: 2.5, fill: "#6b4426" }));
  g.append(s("text", { class: "rings-note", x: cx, y: cy + R * sq + 24, "text-anchor": "middle" }, "Growth rings: one per week"));
  svgEl.append(g);
}
function weekTargets() {
  const start = model.days[0], cur = model.days[idx];
  for (const r of ringEls) {
    const ws = addDays(start, 7 * r.w), we = addDays(start, 7 * r.w + 6);
    r.tgt = cur >= ws ? 1 : 0;
    const day = cur < we ? cur : we;
    const vals = model.domains.map((d) => model.rhythm(d.id, day, 7)).filter((v) => v !== null);
    r.rv = vals.length ? vals.reduce((a, c) => a + c, 0) / vals.length : 0.3;
  }
}
function drawRings() {
  for (const r of ringEls) {
    const a = clamp(r.cur, 0, 1);
    r.e.setAttribute("stroke", mixHex("#d9bc8a", "#5d3a1e", clamp(r.rv * 1.1, 0, 1)));
    r.e.setAttribute("stroke-width", (r.band * (0.25 + 0.75 * r.rv) * a).toFixed(2));
    r.e.setAttribute("stroke-opacity", a.toFixed(2));
    r.e.setAttribute("rx", (r.rad * (0.85 + 0.15 * a)).toFixed(1)); r.e.setAttribute("ry", (r.rad * (0.85 + 0.15 * a) * 0.5).toFixed(1));
  }
}

// Wiring
const sc = scrubber(model, { onChange: (i, user) => { idx = i; go(); fallback.replaceChildren(textList(model, model.goalsAt(idx), (id, el) => sheet.open(id, el))); if (user) announce(`Overall ${Math.round(model.overall(model.goalsAt(i)))} percent`); } });
controls.append(sc.el, chips(model, (id) => { focus = id; applyFocus(); }));
legend.append(domainKey(model), legendRow([
  "Position: along a branch is time. Nearer the trunk is sooner, the tips are years away.",
  "Shape is state: closed bud under 34 percent, bloom as it opens (more petals, bigger), round fruit with a check when done, gray drooping leaf when parked.",
  "Size is weight: larger marks are core goals. Color and symbol are the area. Dotted ring: marked for review.",
  "A small twig joins a goal to a second area's branch. Branches lengthen as that area grows.",
  "Rings at the base: one per week. Thicker, darker rings were steadier practice weeks.",
]), h("p", { class: "lab-note" }, "Drag the time slider to watch the tree grow and the buds open."));
let wide = innerWidth <= 700;
addEventListener("resize", () => { const t = innerWidth <= 700; if (t !== wide) { wide = t; build(); go(); } });
build();
fallback.replaceChildren(textList(model, model.goalsAt(idx), (id, el) => sheet.open(id, el)));
