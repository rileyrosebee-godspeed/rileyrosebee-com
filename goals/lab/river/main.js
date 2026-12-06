// Time River: five domains as braided streams. Left of the NOW cursor is the record (practice rhythm),
// right of it is the plan (weight of goals coming due). Different encodings, said plainly in the legend.
import { loadModel, addDays, daysBetween, fmtDate, clamp } from "../lib/model.js";
import { h, s, frame, scrubber, chips, detailSheet, textList, domainKey, legendRow, announce } from "../lib/ui.js";
import { slopes, ribbon, wiggle, interp } from "./flow.js";

const model = await loadModel();
const root = document.getElementById("root");
const { stage, controls, legend, fallback } = frame(root, { title: "Time River", kicker: "Five streams, where the past ran and where the plan flows.", model });

// Geometry in viewBox units.
const W = 1200, H = 540, PAST0 = 124, TODAYX = 400, FUT_END = 1000, SHORE0 = 1022, AXIS_Y = 490, PAST_DAYS = 90, FUT_DAYS = 730;
const pxPast = (TODAYX - PAST0) / PAST_DAYS, pxFut = (FUT_END - TODAYX) / FUT_DAYS;
const today = model.today, windowEnd = addDays(today, FUT_DAYS);
const xOf = (off) => (off <= 0 ? TODAYX + Math.max(off, -PAST_DAYS) * pxPast : TODAYX + Math.min(off, FUT_DAYS) * pxFut);
const xOfDate = (iso) => xOf(daysBetween(today, iso));
const WEIGHT = [3, 2, 1], RAD = [14, 10.5, 8];
const doms = model.domains;
const PAPER = "#fbf8f3", INK = "#1d1f3a";

// Sample columns: every 2 days of history, then monthly into the future. Day 0 is shared.
const offs = []; for (let o = -PAST_DAYS; o <= 0; o += 2) offs.push(o); for (let o = 30; o <= FUT_DAYS - 10; o += 30) offs.push(o);
const xs = offs.map(xOf), NP = offs.findIndex((o) => o === 0);

// History: share of practices done in the trailing 7 days plus a small lift from recent progress gains.
const idxOnDay = (iso) => { let k = 0; model.days.forEach((d, i) => { if (d <= iso) k = i; }); return k; };
const domProg = (iso, id) => { const st = model.at(idxOnDay(iso)); return model.goals.filter((g) => g.domain === id && g.status !== "parked").reduce((a, g) => a + (st[g.id] ? st[g.id].progress : 0), 0) / 100; };
const past = doms.map((d) => offs.slice(0, NP + 1).map((o) => {
  const day = addDays(today, o), r = model.rhythm(d.id, day, 7) ?? 0;
  const gain = clamp(domProg(day, d.id) - domProg(addDays(day, -7), d.id), 0, 0.5);
  return 8 + r * 58 + gain * 30;
}));
// Plan: weight of goals due near each future column (a soft tent, 60 days either side).
function planThickness(goals) {
  const live = goals.filter((g) => g.status === "live");
  return doms.map((d) => offs.slice(NP + 1).map((o) => {
    const day = addDays(today, o); let wsum = 0;
    for (const g of live) {
      const w = g.domain === d.id ? WEIGHT[g.tier] : g.bridge === d.id ? WEIGHT[g.tier] / 2 : 0;
      if (w) wsum += w * Math.max(0, 1 - Math.abs(daysBetween(day, g.due)) / 60);
    }
    return 8 + Math.min(wsum, 5) * 20;
  }));
}
let fix = null; // vertical scale and centering, fixed from the first layout so scrubbing does not jump
function layout(goals) {
  const fut = planThickness(goals);
  const F = doms.map((_, i) => past[i].concat(fut[i]));
  const base = wiggle(F), n = xs.length;
  const topRaw = [], botRaw = [];
  for (let i = 0; i < doms.length; i++) { topRaw.push(new Array(n)); botRaw.push(new Array(n)); }
  for (let j = 0; j < n; j++) { let y = base[j]; for (let i = 0; i < doms.length; i++) { topRaw[i][j] = y; y += F[i][j]; botRaw[i][j] = y; } }
  if (!fix) {
    let lo = Infinity, hi = -Infinity;
    for (let j = 0; j < n; j++) { lo = Math.min(lo, topRaw[0][j]); hi = Math.max(hi, botRaw[doms.length - 1][j]); }
    const k = Math.min(2, 360 / (hi - lo));
    fix = { k, off: 268 - ((lo + hi) / 2) * k };
  }
  const top = topRaw.map((r) => r.map((v) => v * fix.k + fix.off)), bot = botRaw.map((r) => r.map((v) => v * fix.k + fix.off));
  return { top, bot, mt: top.map((r) => slopes(xs, r)), mb: bot.map((r) => slopes(xs, r)), center: top.map((r, i) => r.map((v, j) => (v + bot[i][j]) / 2)), thick: top.map((r, i) => r.map((v, j) => bot[i][j] - v)) };
}
const centerAt = (L, i, x) => interp(xs, L.center[i], x);

// Completion day for done goals, from snapshots (else today).
const doneDay = {};
for (const g of model.goals) { let c = model.days.length - 1; for (let i = 0; i < model.days.length; i++) if (model.at(i)[g.id].status === "done") { c = i; break; } doneDay[g.id] = model.days[c]; }

// SVG shell.
const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, class: "river", role: "group", "aria-label": "Time River. Streams for five areas of life. Left of the NOW line is the past, right is the plan." });
const defs = s("defs");
const pat = { home: s("circle", { cx: 4, cy: 4, r: 1.3 }), body: s("path", { d: "M-1 9L9-1M-1 1L1-1M7 9L9 7", fill: "none", "stroke-width": 1.4 }), wealth: s("path", { d: "M0 4H8M4 0V8", fill: "none", "stroke-width": 1.2 }), craft: s("path", { d: "M4 0V8", fill: "none", "stroke-width": 1.6 }), connection: s("path", { d: "M0 4Q2 1 4 4T8 4", fill: "none", "stroke-width": 1.3 }) };
for (const d of doms) { const el = pat[d.id] || pat.home; el.setAttribute(el.tagName === "circle" ? "fill" : "stroke", d.dark); el.setAttribute("opacity", ".5"); defs.append(s("pattern", { id: `rp-${d.id}`, width: 8, height: 8, patternUnits: "userSpaceOnUse" }, el)); }
svg.append(defs);
const gAxis = s("g", { "aria-hidden": "true" }), gStreams = s("g"), gVeil = s("g", { "aria-hidden": "true" }), gMarks = s("g"), gCursor = s("g", { "aria-hidden": "true" });
svg.append(gAxis, gStreams, gVeil, gMarks, gCursor);
stage.classList.add("river-stage");
const labels = h("div", { class: "river-labels", "aria-hidden": "true" }, doms.map((d) => { const e = h("span", { class: "river-label", "data-domain": d.id }, `${d.glyph} ${d.label}`); e.style.color = d.dark; return e; }));
const scroller = h("div", { class: "river-scroll", tabindex: "-1" }, svg);
stage.append(scroller, labels);

const sheet = detailSheet(model, { getGoals: () => model.goalsAt(idx) });
let idx = model.days.length - 1, focus = null, L = null, shoreGoals = [];
const T = (x, y, txt, cls, anchor) => { const e = s("text", { x, y, class: cls, "text-anchor": anchor || "start" }, txt); return e; };

function drawAxis() {
  gAxis.replaceChildren();
  gAxis.append(s("rect", { x: TODAYX, y: 34, width: FUT_END - TODAYX, height: AXIS_Y - 34, class: "plan-wash" }));
  gAxis.append(T(PAST0, 28, "The record: practice rhythm", "cap"), T(TODAYX + 10, 28, "The plan: goals coming due", "cap"));
  gAxis.append(s("line", { x1: PAST0, x2: FUT_END, y1: AXIS_Y, y2: AXIS_Y, class: "axis" }));
  const tick = (off, txt) => { const x = xOf(off); gAxis.append(s("line", { x1: x, x2: x, y1: AXIS_Y, y2: AXIS_Y + 6, class: "axis" }), T(x, AXIS_Y + 22, txt, "tick", "middle")); };
  const mon = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("en-US", { month: "short" });
  for (const o of [-90, -60, -30]) tick(o, mon(addDays(today, o)));
  for (let m = 3; m <= 24; m += 3) { const iso = addDays(today, m * 30); const dt = new Date(iso + "T12:00:00"); tick(m * 30, m % 12 === 0 || m === 3 ? `${mon(iso)} '${String(dt.getFullYear()).slice(2)}` : mon(iso)); }
}

function drawStreams() {
  gStreams.replaceChildren();
  const n = xs.length;
  doms.forEach((d, i) => {
    const g = s("g", { class: "stream", "data-domain": d.id });
    const rib = (a, b, plan) => {
      const p = ribbon(xs, L.top[i], L.bot[i], L.mt[i], L.mb[i], a, b);
      if (plan) g.append(s("path", { d: p, fill: d.fill, "fill-opacity": ".3", stroke: d.dark, "stroke-width": 1.4, "stroke-dasharray": "6 5", class: "plan" }), s("path", { d: p, fill: `url(#rp-${d.id})`, opacity: ".45" }));
      else g.append(s("path", { d: p, fill: d.fill, "fill-opacity": ".88", stroke: PAPER, "stroke-width": 1.5 }), s("path", { d: p, fill: `url(#rp-${d.id})` }));
    };
    rib(0, NP, false); rib(NP, n - 1, true);
    gStreams.append(g);
  });
}

function placeMarks(goals) {
  gMarks.replaceChildren(); shoreGoals = []; placeMarks.nb = [];
  const cursorDay = model.days[idx], cx = xOfDate(cursorDay), taken = [];
  const free = (x, y, r) => taken.every((t) => Math.hypot(t.x - x, t.y - y) > t.r + r + 2);
  const order = goals.slice().sort((a, b) => a.tier - b.tier || a.t - b.t);
  const dIdx = (id) => model.dById[id].idx;
  for (const g of order) {
    const done = g.status === "done", parked = g.status === "parked";
    const day = done ? doneDay[g.id] : g.due;
    if (!done && g.due > windowEnd) { if (!parked) shoreGoals.push(g); continue; }
    const i = dIdx(g.domain), x = xOfDate(day < addDays(today, -PAST_DAYS) ? addDays(today, -PAST_DAYS) : day);
    const r = done || parked ? 7.5 : RAD[g.tier];
    let y = centerAt(L, i, x), mid = null;
    if (g.bridge && !done) { const j = dIdx(g.bridge); mid = (y + centerAt(L, j, x)) / 2; y = mid; }
    let yy = y; for (const o of [0, 15, -15, 30, -30, 45, -45]) { if (free(x, y + o, r)) { yy = y + o; break; } }
    taken.push({ x, y: yy, r });
    const state = done ? "done" : parked ? "parked" : `${g.progress} percent`;
    const m = s("g", { class: "mark buoy", tabindex: 0, role: "button", "data-domain": g.domain, "aria-label": `${g.name}. ${g.dom.label}${g.bridgeDom ? ` and ${g.bridgeDom.label}` : ""}. Due ${fmtDate(g.due)}. ${state}.` });
    if (g.bridge && !done) { // braid crossing: two strands meet at a half and half pebble
      const j = dIdx(g.bridge), a = centerAt(L, i, x), b = centerAt(L, j, x);
      m.append(s("path", { d: `M${x - 26} ${a}C${x - 8} ${a} ${x - 8} ${yy} ${x} ${yy}`, fill: "none", stroke: g.dom.dark, "stroke-width": 2.2 }), s("path", { d: `M${x - 26} ${b}C${x - 8} ${b} ${x - 8} ${yy} ${x} ${yy}`, fill: "none", stroke: g.bridgeDom.dark, "stroke-width": 2.2 }));
    }
    m.append(s("circle", { cx: x, cy: yy, r: Math.max(r + 8, 17), fill: "transparent" }));
    if (done) {
      m.append(s("circle", { cx: x, cy: yy, r, fill: g.dom.fill, stroke: INK, "stroke-width": 1.5, class: "ring-focus" }), s("path", { d: `M${x - 3} ${yy}l2.2 2.4l4-4.6`, fill: "none", stroke: INK, "stroke-width": 1.8, "stroke-linecap": "round" }));
    } else if (parked) {
      m.append(s("circle", { cx: x, cy: yy, r, fill: PAPER, stroke: "#8a8578", "stroke-width": 1.6, "stroke-dasharray": "2 3", class: "ring-focus" }));
    } else {
      const C = 2 * Math.PI * (r - 1.5);
      m.append(s("circle", { cx: x, cy: yy, r, fill: PAPER, stroke: "#d9d2c6", "stroke-width": 3, class: "ring-focus" }),
        s("circle", { cx: x, cy: yy, r: r - 1.5, fill: "none", stroke: g.dom.dark, "stroke-width": 3, "stroke-linecap": "round", "stroke-dasharray": `${(C * g.progress / 100).toFixed(1)} ${C.toFixed(1)}`, transform: `rotate(-90 ${x} ${yy})` }));
      if (g.bridge) { const rr = r - 5; m.append(s("path", { d: `M${x} ${yy - rr}A${rr} ${rr} 0 0 0 ${x} ${yy + rr}Z`, fill: g.dom.fill }), s("path", { d: `M${x} ${yy - rr}A${rr} ${rr} 0 0 1 ${x} ${yy + rr}Z`, fill: g.bridgeDom.fill })); }
      else m.append(s("circle", { cx: x, cy: yy, r: Math.max(2, r - 5), fill: g.dom.fill }));
      const nameBoxes = placeMarks.nb;
      if (g.tier === 0) { const lbl = g.name.length > 22 ? g.name.slice(0, 21) + "…" : g.name; const bw = lbl.length * 6.2, bx = x - bw / 2, by = yy - r - 18; if (nameBoxes.every((b) => bx > b.x + b.w + 4 || bx + bw < b.x - 4 || Math.abs(by - b.y) > 14)) { nameBoxes.push({ x: bx, w: bw, y: by }); m.append(s("text", { x, y: yy - r - 6, class: "buoy-name", "text-anchor": "middle" }, lbl)); } }
    }
    if (idx < model.days.length - 1 && day > cursorDay) m.classList.add("notyet");
    m.addEventListener("click", () => sheet.open(g.id, m));
    m.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); sheet.open(g.id, m); } });
    gMarks.append(m);
  }
  // Wins as tiny lanterns sitting on top of their stream.
  for (const w of model.wins) {
    const g = model.gById[w.goal_id]; if (!g || w.day > cursorDay || daysBetween(today, w.day) < -PAST_DAYS) continue;
    const i = g.dom.idx, x = xOfDate(w.day), j = interp(xs, L.thick[i], x), y = centerAt(L, i, x) - j / 2 - 8;
    const lan = s("g", { class: "mark lantern", tabindex: 0, role: "button", "data-domain": g.domain, "aria-label": `Win: ${w.text}. ${fmtDate(w.day)}.` });
    lan.append(s("circle", { cx: x, cy: y, r: 14, fill: "transparent" }), s("path", { d: `M${x - 3} ${y - 3}h6v7a3 3 0 0 1 -3 3a3 3 0 0 1 -3 -3zM${x - 1.5} ${y - 3}v-2.5h3v2.5`, fill: "#FFD66B", stroke: INK, "stroke-width": 1.2, class: "ring-focus" }));
    lan.addEventListener("click", () => sheet.open(g.id, lan));
    lan.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); sheet.open(g.id, lan); } });
    gMarks.append(lan);
  }
  // Far shore strip.
  drawShore();
}
function drawShore() {
  const yrs = shoreGoals.map((g) => g.due.slice(0, 4)).sort(), span = yrs.length ? `${yrs[0]} to ${yrs[yrs.length - 1]}` : "";
  const sh = s("g", { class: "mark shore", tabindex: 0, role: "button", "aria-label": `Far shore, ${shoreGoals.length} goals due ${span}. Open the list.` });
  sh.append(s("rect", { x: SHORE0, y: 60, width: W - SHORE0 - 6, height: 400, rx: 18, class: "shore-box ring-focus" }));
  sh.append(T(SHORE0 + 78, 92, "Far shore", "shore-title", "middle"), T(SHORE0 + 78, 111, span || "nothing yet", "tick", "middle"));
  doms.forEach((d, i) => {
    const n = shoreGoals.filter((g) => g.domain === d.id).length, y = 160 + i * 56;
    sh.append(s("circle", { cx: SHORE0 + 36, cy: y, r: 6 + Math.min(n, 5) * 2.4, fill: d.fill, "fill-opacity": n ? ".85" : ".2", stroke: d.dark, "stroke-width": 1.4 }),
      T(SHORE0 + 36, y + 5, String(n), "shore-n", "middle"), T(SHORE0 + 66, y + 5, `${d.glyph} ${d.label}`, "shore-dom"));
  });
  sh.append(T(SHORE0 + 78, 446, "Tap for the list", "tick", "middle"));
  sh.addEventListener("click", () => openShore(sh));
  sh.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openShore(sh); } });
  gMarks.append(sh);
}
const shorePanel = h("aside", { class: "river-shore", hidden: true, role: "dialog", "aria-label": "Goals on the far shore" });
document.body.append(shorePanel);
function openShore(opener) {
  const close = h("button", { type: "button", class: "btn small" }, "Close");
  const hide = () => { shorePanel.hidden = true; opener.focus({ preventScroll: true }); };
  close.addEventListener("click", hide);
  shorePanel.replaceChildren(close, h("h2", {}, "The far shore"), h("p", { class: "muted" }, `Goals due beyond ${fmtDate(windowEnd)}, the edge of the river.`),
    ...doms.map((d) => { const gs = shoreGoals.filter((g) => g.domain === d.id); return gs.length ? h("div", {}, h("h3", {}, `${d.glyph} ${d.label}`), h("ul", {}, gs.map((g) => h("li", {}, h("button", { type: "button", class: "linklike", onclick: (e) => { hide(); sheet.open(g.id, e.currentTarget); } }, g.name), ` due ${fmtDate(g.due)}`)))) : null; }));
  shorePanel.hidden = false; close.focus();
  shorePanel.onkeydown = (e) => { if (e.key === "Escape") hide(); };
}

function drawCursor() {
  gVeil.replaceChildren(); gCursor.replaceChildren();
  const day = model.days[idx], x = xOfDate(day), isNow = idx === model.days.length - 1;
  if (!isNow) {
    gVeil.append(s("rect", { x, y: 34, width: SHORE0 - x - 4, height: AXIS_Y - 34, fill: PAPER, "fill-opacity": ".66" }), T(x + 30, 52, "not yet", "notyet-cap"));
  }
  gCursor.append(s("line", { x1: TODAYX, x2: TODAYX, y1: 34, y2: AXIS_Y, class: "today-line" }));
  if (!isNow) gCursor.append(T(TODAYX + 4, AXIS_Y - 6, "today", "tick"));
  gCursor.append(s("line", { x1: x, x2: x, y1: 34, y2: AXIS_Y, class: "now-line" }), s("rect", { x: x - 24, y: 36, width: 48, height: 22, rx: 11, class: "now-chip" }), T(x, 51, "NOW", "now-text", "middle"));
  if (!isNow) gCursor.lastChild.previousSibling; // keep order simple
  gCursor.append(T(x, AXIS_Y + 40, isNow ? "Today" : fmtDate(day), "tick now-date", "middle"));
}

function placeLabels() {
  const sc = svg.clientWidth / W, xv = Math.max(scroller.scrollLeft / sc, 0);
  const ys = doms.map((d, i) => centerAt(L, i, Math.max(xv + 60, PAST0 + 4)) * sc), gap = 29;
  for (let i = 1; i < ys.length; i++) if (ys[i] < ys[i - 1] + gap) ys[i] = ys[i - 1] + gap;
  const shift = (ys[0] + ys[ys.length - 1]) / 2 - (doms.reduce((a, d, i) => a + centerAt(L, i, Math.max(xv + 60, PAST0 + 4)) * sc, 0) / doms.length);
  doms.forEach((d, i) => { labels.children[i].style.top = `${ys[i] - shift - 13}px`; });
}
function draw() {
  const goals = model.goalsAt(idx);
  L = layout(goals);
  drawAxis(); drawStreams(); placeMarks(goals); drawCursor(); applyFocus(); placeLabels();
  fallback.replaceChildren(textList(model, goals, (id, el) => sheet.open(id, el)));
}
function applyFocus() {
  svg.querySelectorAll("[data-domain]").forEach((e) => e.classList.toggle("dim", !!focus && e.dataset.domain !== focus));
  labels.querySelectorAll(".river-label").forEach((e) => e.classList.toggle("dim", !!focus && e.dataset.domain !== focus));
}
const sc = scrubber(model, { onChange: (i, user) => { idx = i; draw(); if (user) announce(i === model.days.length - 1 ? "Today" : `Looking back to ${fmtDate(model.days[i])}`); } });
controls.append(sc.el, chips(model, (id) => { focus = id; applyFocus(); }));
legend.append(domainKey(model), legendRow([
  "Left of NOW is the record: a stream is wider when that area's practices were done more in the week before.",
  "Right of NOW is the plan, pale and dashed: a stream is wider where more weight of goals comes due (core counts 3, supporting 2, standalone 1). The two sides do not measure the same thing.",
  "Rings on the water are goals at their due date: bigger is more important, the ring fills with progress. A check is done, shown where it finished. A half and half pebble joins two areas.",
  "Little lanterns are wins. Slide Time back and everything right of the cursor turns to \"not yet\".",
]), h("p", { class: "lab-note" }, "On a phone, slide the river sideways. The area names stay at the left edge."));
draw();
scroller.addEventListener("scroll", () => requestAnimationFrame(placeLabels), { passive: true });
addEventListener("resize", placeLabels);
// Open at today: put NOW a little left of centre when the stage scrolls.
requestAnimationFrame(() => { const sc2 = svg.clientWidth / W; if (scroller.scrollWidth > scroller.clientWidth + 4) scroller.scrollLeft = Math.max(0, TODAYX * sc2 - scroller.clientWidth * 0.4); placeLabels(); });
