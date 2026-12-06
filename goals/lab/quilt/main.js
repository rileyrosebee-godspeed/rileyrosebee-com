// Quarter Quilt: one row per year, four tiles per row. Threads are domains, beads are goals.
import { loadModel, fmtDate, TIERS, reduced } from "../lib/model.js";
import { h, s, frame, scrubber, chips, detailSheet, textList, domainKey, legendRow, announce } from "../lib/ui.js";

const model = await loadModel();
const root = document.getElementById("root");
const { stage, controls, legend, fallback } = frame(root, { title: "Quarter Quilt", kicker: "A life calendar, woven one quarter at a time.", model });
stage.classList.add("quilt");
const Y0 = 2026, Y1 = 2050, ROWS = Y1 - Y0 + 1;
const WEIGHT = [3, 2, 1];
let idx = model.days.length - 1, focus = null, zoomYear = null;
const sheet = detailSheet(model, { getGoals: () => model.goalsAt(idx) });
const T = model.today.split("-").map(Number);
const todayMs = Date.UTC(T[0], T[1] - 1, T[2]);
const qStart = (y, q) => Date.UTC(y, q * 3, 1), qEnd = (y, q) => Date.UTC(y, q * 3 + 3, 1);
const nowQ = Math.floor((T[1] - 1) / 3);
const stateOf = (y, q) => (qEnd(y, q) <= todayMs ? "past" : qStart(y, q) > todayMs ? "future" : "now");
const fracNow = (todayMs - qStart(T[0], nowQ)) / (qEnd(T[0], nowQ) - qStart(T[0], nowQ));
const weight = (g) => (g.status === "parked" ? 0 : WEIGHT[g.tier] ?? 1);

// Where a goal lives: year row, quarter column, position inside the quarter.
function place(g) {
  const [y, m, d] = g.due.split("-").map(Number);
  let yr = y, q = Math.floor((m - 1) / 3);
  if (yr < Y0) { yr = Y0; q = 0; } if (yr > Y1) { yr = Y1; q = 3; }
  const ms = Date.UTC(y, m - 1, d);
  const f = Math.min(1, Math.max(0, (ms - qStart(y, q)) / (qEnd(y, q) - qStart(y, q))));
  return { yr, q, f: y < Y0 || y > Y1 ? 0.5 : f };
}
const sizes = () => {
  const W = Math.max(340, Math.min(900, Math.floor(stage.clientWidth || 360)));
  const wide = W >= 640;
  return wide ? { W, wide, L: 56, R: 70, pitch: 28, th: 25, top: 24, maxT: 3.6, bead: 3.2 }
    : { W, wide, L: 40, R: 42, pitch: 38, th: 34, top: 22, maxT: 4.8, bead: 3.8 };
};

// One thread drawn in the domain's stitch (solid, dashed, dotted, double, cross) from x1 to x2.
function thread(d, x1, x2, y, t, op) {
  const g = s("g", { opacity: op });
  const col = d.fill, k = d.idx % 5;
  if (x2 - x1 < 0.5) return g;
  if (k === 0) g.append(s("line", { x1, x2, y1: y, y2: y, stroke: col, "stroke-width": t }));
  if (k === 1) g.append(s("line", { x1, x2, y1: y, y2: y, stroke: col, "stroke-width": t, "stroke-dasharray": "6 3" }));
  if (k === 2) g.append(s("line", { x1, x2, y1: y, y2: y, stroke: col, "stroke-width": t, "stroke-dasharray": "0.1 3.6", "stroke-linecap": "round" }));
  if (k === 3) for (const o of [-t * 0.42, t * 0.42]) g.append(s("line", { x1, x2, y1: y + o, y2: y + o, stroke: col, "stroke-width": Math.max(0.8, t * 0.38) }));
  if (k === 4) {
    let p = ""; const a = Math.max(1.2, t * 0.6);
    for (let x = x1 + a + 1; x < x2 - a; x += 2 * a + 2.2) p += `M${x - a} ${y - a}L${x + a} ${y + a}M${x - a} ${y + a}L${x + a} ${y - a}`;
    g.append(s("path", { d: p, stroke: col, "stroke-width": 1.1, fill: "none" }));
  }
  return g;
}

function beadEl(g, x, y, r, P, crowded, tile) {
  const d = g.dom, done = g.status === "done", parked = g.status === "parked";
  const lab = `${g.name}, ${d.label}, due ${fmtDate(g.due)}, ${done ? "done" : parked ? "parked" : g.progress + " percent"}`;
  const el = s("g", { class: "bead mark", tabindex: 0, role: "button", "aria-label": lab, "data-domain": g.domain, "data-id": g.id, transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})` });
  el.append(s("circle", { class: "ring-focus", r: r + 2.4, fill: "none", stroke: "none" }));
  el.append(s("circle", { r: r + 1.2, fill: "#fbf8f3" }));
  el.append(s("circle", { r, fill: "#fff", stroke: d.dark, "stroke-width": 1, "stroke-dasharray": parked ? "1.6 1.2" : null }));
  if (done) {
    el.append(s("circle", { r, fill: d.fill, stroke: "#1d1f3a", "stroke-width": 1.4 }));
    const c = r / 4;
    el.append(s("path", { d: `M${-2.2 * c} ${0.1 * c}L${-0.6 * c} ${1.8 * c}L${2.3 * c} ${-1.8 * c}`, fill: "none", stroke: "#1d1f3a", "stroke-width": 1.5, "stroke-linecap": "round", "stroke-linejoin": "round" }));
  } else if (!parked && g.progress > 0) {
    const a = Math.min(g.progress, 99.9) / 100 * 2 * Math.PI, ex = r * Math.sin(a), ey = -r * Math.cos(a);
    el.append(s("path", { d: `M0 0L0 ${-r}A${r} ${r} 0 ${a > Math.PI ? 1 : 0} 1 ${ex.toFixed(2)} ${ey.toFixed(2)}Z`, fill: d.fill }));
  }
  el.append(s("circle", { r: Math.max(r + 4, 7.5), fill: "#000", "fill-opacity": 0 }));
  const act = (e) => { if (crowded && e.detail !== 0) openPop(tile); else sheet.open(g.id, el); };
  el.addEventListener("click", (e) => { e.stopPropagation(); act(e); });
  el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); sheet.open(g.id, el); } });
  return el;
}

// ---- popover list for crowded tiles ----
let pop = null;
function closePop() { if (pop) { pop.remove(); pop = null; } }
function openPop(tile) {
  closePop();
  const { gs, x, y, label } = tile;
  pop = h("div", { class: "quilt-pop", role: "dialog", "aria-label": `Goals due ${label}` },
    h("button", { type: "button", class: "btn small pop-x", onclick: closePop }, "Close"),
    h("h3", {}, `Due ${label}`),
    h("ul", {}, gs.map((g) => h("li", {}, h("button", { type: "button", class: "btn pop-item", onclick: (e) => { const b = e.currentTarget; closePop(); sheet.open(g.id, b); } },
      h("span", { "aria-hidden": "true", class: "key-glyph" }, g.dom.glyph), g.name)))));
  stage.append(pop);
  pop.style.left = Math.max(0, Math.min(x, stage.clientWidth - 232)) + "px";
  pop.style.top = (y + 4) + "px";
  pop.querySelector("button.pop-item")?.focus();
}
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && pop) closePop(); });
document.addEventListener("click", (e) => { if (pop && !pop.contains(e.target)) closePop(); });

function applyFocus() {
  stage.querySelectorAll("[data-domain]").forEach((n) => n.classList.toggle("dim", !!focus && n.dataset.domain !== focus));
}

// ---- main grid ----
function drawGrid(goals) {
  const P = sizes(), { W, L, R, pitch, th, top } = P;
  const tw = (W - L - R) / 4 - 3, slot = (th - 6) / 5;
  const byCell = new Map();
  for (const g of goals) { const p = place(g); const k = `${p.yr}-${p.q}`; (byCell.get(k) || byCell.set(k, []).get(k)).push({ g, p }); }
  const perYear = Array.from({ length: ROWS }, (_, i) => goals.filter((g) => place(g).yr === Y0 + i).length);
  const maxN = Math.max(1, ...perYear);
  const H = top + ROWS * pitch + 4;
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: "group", "aria-label": "Quarter Quilt, one row per year from 2026 to 2050" });
  const x0 = (q) => L + q * (tw + 3);
  ["Q1", "Q2", "Q3", "Q4"].forEach((t, q) => svg.append(s("text", { class: "qh", x: x0(q) + tw / 2, y: 14 }, P.wide ? `${t} ${["Jan to Mar", "Apr to Jun", "Jul to Sep", "Oct to Dec"][q]}` : t)));
  svg.append(s("text", { class: "qh", x: W - R + 4, y: 14, style: null, "text-anchor": "start" }, "goals"));
  for (let i = 0; i < ROWS; i++) {
    const yr = Y0 + i, y0 = top + i * pitch, isNow = yr === T[0];
    const n = perYear[i];
    const lab = s("g", { class: `yr${isNow ? " now" : ""}`, tabindex: 0, role: "button", "aria-label": `${yr}, ${n} goals. Zoom into this year`, "data-year": yr },
      s("rect", { class: "hit", x: 0, y: y0 - 1, width: L - 2, height: th + 2, rx: 6, fill: "transparent", stroke: "none" }),
      s("text", { x: 4, y: y0 + th / 2 + 4.5 }, String(yr)));
    lab.addEventListener("click", () => zoomTo(yr));
    lab.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); zoomTo(yr); } });
    svg.append(lab);
    for (let q = 0; q < 4; q++) {
      const st = stateOf(yr, q), x = x0(q), cell = byCell.get(`${yr}-${q}`) || [];
      const tile = { gs: cell.map((c) => c.g), x, y: y0 + th, label: `${["Jan to Mar", "Apr to Jun", "Jul to Sep", "Oct to Dec"][q]} ${yr}` };
      const gTile = s("g", { class: "tile", "data-state": st });
      gTile.append(s("rect", { x, y: y0, width: tw, height: th, rx: 4, fill: st === "past" ? "#f1ebdf" : "#fffdf9", stroke: st === "now" ? "#8E4EC6" : "#1d1f3a", "stroke-opacity": st === "future" ? 0.35 : st === "now" ? 1 : 0.25, "stroke-width": st === "now" ? 1.6 : 1, "stroke-dasharray": st === "future" ? "3 2.5" : null }));
      // weight per domain
      const wsum = {}; for (const c of cell) wsum[c.g.domain] = (wsum[c.g.domain] || 0) + weight(c.g);
      const had = {}; for (const c of cell) had[c.g.domain] = true;
      model.domains.forEach((d, k) => {
        const y = y0 + 3 + slot * (k + 0.5), wv = wsum[d.id] || 0;
        const tk = had[d.id] ? Math.min(P.maxT, 1.2 + wv * 0.7) : 0.7;
        const g = s("g", { "data-domain": d.id });
        const empty = !had[d.id];
        const full = st === "past" ? 1 : st === "now" ? fracNow : 0;
        const xa = x + 3, xb = x + tw - 3;
        const op = empty ? 0.3 : 1;
        if (full < 1) g.append(thread(d, xa, xb, y, tk, empty ? 0.14 : 0.45));
        if (full > 0) g.append(thread(d, xa, xa + (xb - xa) * full, y, tk, op));
        gTile.append(g);
      });
      if (st === "now") {
        gTile.append(s("rect", { class: "q-pulse", x: x - 2, y: y0 - 2, width: tw + 4, height: th + 4, rx: 6, "aria-hidden": "true" }));
      }
      if (cell.length) {
        const hit = s("rect", { class: "cell-hit", x, y: y0, width: tw, height: th, "aria-hidden": "true" });
        hit.addEventListener("click", (e) => (e.stopPropagation(), cell.length === 1 ? sheet.open(cell[0].g.id, hit) : openPop(tile)));
        gTile.append(hit);
        // beads: on their domain thread, nudged so same-thread beads do not overlap
        const crowded = cell.length >= 3, lastX = {};
        for (const c of cell.slice().sort((a, b) => a.p.f - b.p.f)) {
          const k = c.g.dom.idx, y = y0 + 3 + slot * (k + 0.5);
          let bx = x + 6 + c.p.f * (tw - 12);
          if (lastX[k] !== undefined && bx < lastX[k] + 2 * P.bead + 1.5) bx = lastX[k] + 2 * P.bead + 1.5;
          bx = Math.min(bx, x + tw - 5); lastX[k] = bx;
          gTile.append(beadEl(c.g, bx, y, P.bead, P, crowded, tile));
        }
      }
      svg.append(gTile);
    }
    // right rail
    const bw = (R - 26) * (n / maxN);
    svg.append(s("rect", { x: W - R + 4, y: y0 + th / 2 - 3, width: Math.max(n ? 2 : 0, bw), height: 6, rx: 3, fill: "#8E4EC6", opacity: isNow ? 1 : 0.6 }),
      s("text", { class: "rail-n", x: W - R + 8 + Math.max(n ? 2 : 0, bw), y: y0 + th / 2 + 4 }, String(n)));
  }
  return svg;
}

// ---- This year zoom ----
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function drawYear(goals, yr) {
  const P = sizes(), W = P.W, L = P.wide ? 90 : 34, R = 10, top = 34, rowH = P.wide ? 58 : 62;
  const x0 = L, w = W - L - R, H = top + rowH * 5 + 8;
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: "group", "aria-label": `${yr} by month` });
  const mx = (m) => x0 + (w * m) / 12;
  MONTHS.forEach((m, i) => svg.append(
    s("text", { class: "mlabel", x: mx(i) + w / 24, y: 14 }, m),
    s("line", { x1: mx(i), x2: mx(i), y1: 22, y2: H - 6, stroke: "#1d1f3a", "stroke-opacity": i % 3 === 0 ? 0.3 : 0.1, "stroke-dasharray": i % 3 === 0 ? null : "2 3" })));
  const yearGoals = goals.filter((g) => place(g).yr === yr);
  const dayF = (g) => { const [y, m, d] = g.due.split("-").map(Number); return (y !== yr ? (y < yr ? 0 : 11.99) : m - 1 + (d - 1) / 31); };
  model.domains.forEach((d, k) => {
    const y = top + rowH * k + rowH / 2, mine = yearGoals.filter((g) => g.domain === d.id).sort((a, b) => dayF(a) - dayF(b));
    const grp = s("g", { "data-domain": d.id });
    const lab = s("text", { class: "dlabel", x: 4, y: y + 4, fill: d.dark }, P.wide ? `${d.glyph} ${d.label}` : d.glyph);
    const wv = mine.reduce((a, g) => a + weight(g), 0);
    const tk = Math.min(8, 2 + wv * 0.9);
    // woven part up to today, loose after
    let split = yr < T[0] ? 12 : yr > T[0] ? 0 : (T[1] - 1) + (T[2] - 1) / 31;
    if (split > 0) grp.append(thread(d, x0, mx(0) + w * split / 12, y, tk, 1));
    if (split < 12) grp.append(thread(d, mx(0) + w * split / 12, x0 + w, y, tk, 0.42));
    grp.append(lab);
    const lanes = [-99, -99, -99], off = [0, -16, 16];
    for (const g of mine) {
      const r = 7 + (g.tier === 0 ? 2 : 0), bx = mx(0) + w * dayF(g) / 12;
      let ln = lanes.findIndex((lx) => bx - lx >= 2 * r + 3); if (ln < 0) ln = 0;
      lanes[ln] = bx;
      grp.append(beadEl(g, bx, y + off[ln], r, P, false, null));
    }
    svg.append(grp);
  });
  if (yr === T[0]) {
    const tx = mx(0) + w * ((T[1] - 1) + (T[2] - 1) / 31) / 12;
    svg.append(s("line", { x1: tx, x2: tx, y1: 20, y2: H - 6, stroke: "#8E4EC6", "stroke-width": 2, "stroke-dasharray": "4 3" }), s("text", { x: tx, y: H + 1, "text-anchor": "middle", "font-size": 11, "font-weight": 700, fill: "#6B34A0" }, "today"));
  }
  return { svg, list: yearGoals.sort((a, b) => (a.due < b.due ? -1 : 1)) };
}

function render() {
  closePop();
  const goals = model.goalsAt(idx);
  stage.replaceChildren();
  if (zoomYear === null) {
    stage.append(drawGrid(goals));
  } else {
    const { svg, list } = drawYear(goals, zoomYear);
    stage.append(h("div", { class: "quilt-year-bar" },
      h("button", { type: "button", class: "btn small solid", id: "quilt-back", onclick: () => zoomTo(null) }, "← All years"),
      h("h2", {}, String(zoomYear)),
      h("span", { class: "muted" }, `${list.length} goal${list.length === 1 ? "" : "s"} due`)), svg,
      h("ul", { class: "quilt-yearlist" }, list.map((g) => h("li", {}, h("button", { type: "button", class: "linklike", onclick: (e) => sheet.open(g.id, e.currentTarget) }, g.name), ` due ${fmtDate(g.due)}, ${TIERS[g.tier].toLowerCase()}`))));
  }
  applyFocus();
  fallback.replaceChildren(textList(model, goals, (id, el) => sheet.open(id, el)));
}
function zoomTo(yr) {
  zoomYear = yr; render();
  if (yr === null) { stage.querySelector(`.yr[data-year="${T[0]}"]`)?.focus({ preventScroll: true }); }
  else { stage.querySelector("#quilt-back")?.focus({ preventScroll: true }); }
  announce(yr ? `Showing ${yr} by month` : "Showing all years");
}

const sc = scrubber(model, { onChange: (i, user) => { idx = i; render(); if (user) announce(`Overall ${Math.round(model.overall(model.goalsAt(i)))} percent`); } });
controls.append(sc.el, chips(model, (id) => { focus = id; applyFocus(); }));
legend.append(domainKey(model), legendRow([
  "Each row is a year, each tile a quarter. Rows further down are further away.",
  "Thread thickness: how much is due that quarter (core thickest, parked a hairline). Stitch: solid, dashed, dotted, double, cross, one per area.",
  "Solid tile: already woven. Half tile with a purple pulse: this quarter so far. Loose, dashed tile: still ahead.",
  "Bead: a goal on its due date. Fill: progress. Check: done. Dashed ring: parked. Right bars: goals per year.",
]), h("p", { class: "lab-note" }, "Tap a year to zoom in by month. Tap a busy tile to see its goals."));
render();
let rt; let lastW = stage.clientWidth;
new ResizeObserver(() => { if (stage.clientWidth === lastW) return; lastW = stage.clientWidth; clearTimeout(rt); rt = setTimeout(render, 120); }).observe(stage);
