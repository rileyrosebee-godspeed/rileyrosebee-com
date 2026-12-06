// The goal flower. Pure SVG, black and white. No goal data lives in this file.
const NS = "http://www.w3.org/2000/svg";
export const CX = 340, CY = 345;
const ANCHORS = [[2026.9, 66], [2028, 135], [2029, 168], [2030, 196], [2033, 232], [2040, 254], [2050, 274]];
export const RING_YEARS = [2027, 2028, 2029, 2030, 2033, 2040, 2050];
const PETAL = { rx: 135, ry: 122, shift: 150, labelR: 303 };
const GRAY = "#c4c4c4";
// Rainbow around the flower, clockwise from Home: red, orange, yellow, green, blue. Purple is the accent.
export const COLORS = {
  home: { fill: "#E5484D", dark: "#C2272D" },
  body: { fill: "#F76B15", dark: "#C2410C" },
  wealth: { fill: "#F5C518", dark: "#A16207" },
  craft: { fill: "#30A46C", dark: "#1B7F4F" },
  connection: { fill: "#3E63DD", dark: "#2F4CB3" },
};
export const ACCENT = { fill: "#8E4EC6", dark: "#6B34A0" };
const colorOf = (id) => COLORS[id] || { fill: "#999999", dark: "#555555" };

export function svg(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined && v !== false) el.setAttribute(k, v);
  for (const k of kids) if (k) el.append(k);
  return el;
}

export function decimalYear(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const start = Date.UTC(y, 0, 1), end = Date.UTC(y + 1, 0, 1);
  return y + (Date.UTC(y, m - 1, d) - start) / (end - start);
}
export function radiusFor(iso) {
  const t = decimalYear(iso);
  if (t <= ANCHORS[0][0]) return ANCHORS[0][1];
  for (let i = 1; i < ANCHORS.length; i++) {
    const [t1, r1] = ANCHORS[i];
    if (t <= t1) { const [t0, r0] = ANCHORS[i - 1]; return r0 + ((t - t0) / (t1 - t0)) * (r1 - r0); }
  }
  return ANCHORS[ANCHORS.length - 1][1];
}
const radiusForYear = (y) => radiusFor(`${y}-01-01`);

const rad = (deg) => (deg * Math.PI) / 180;
export const axisAngle = (i) => -90 + 72 * i;
function signedDelta(from, to) { return ((((to - from) % 360) + 540) % 360) - 180; }

const dotR = (tier) => (tier === 0 ? 8 : 5.5);

function labelBoxes() {
  // Year labels sit straight below the center. Dots stay out of them.
  return RING_YEARS.map((y) => { const r = radiusForYear(y); return { x0: CX + 2, x1: CX + 40, y0: CY + r - 14, y1: CY + r + 3 }; });
}

// Place every goal. The base angle comes from the domain and due date. A greedy pass then
// nudges a dot sideways along its ring until it clears its neighbours, the year labels and the center.
export function layout(goals, domains) {
  const idx = Object.fromEntries(domains.map((d, i) => [d.id, i]));
  const groups = {};
  for (const g of goals) (groups[g.domain] ||= []).push(g);
  const base = {};
  for (const list of Object.values(groups)) {
    list.slice().sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : goals.indexOf(a) - goals.indexOf(b)))
      .forEach((g, k) => {
        const A = axisAngle(idx[g.domain] ?? 0);
        let ang;
        if (g.bridge && g.bridge in idx) ang = A + signedDelta(A, axisAngle(idx[g.bridge])) / 2 + ((k % 3) - 1) * 5;
        else ang = A + ((k % 5) - 2) * 10;
        base[g.id] = ang;
      });
  }
  const boxes = labelBoxes();
  const placed = [];
  const out = {};
  const order = goals.slice().sort((a, b) => a.tier - b.tier);
  const clear = (x, y, r) => {
    if (Math.hypot(x - CX, y - CY) < 44 + r + 3) return false;
    for (const b of boxes) {
      const nx = Math.max(b.x0, Math.min(x, b.x1)), ny = Math.max(b.y0, Math.min(y, b.y1));
      if (Math.hypot(x - nx, y - ny) < r + 4) return false;
    }
    for (const p of placed) if (Math.hypot(x - p.x, y - p.y) < r + p.r + 6) return false;
    return true;
  };
  for (const g of order) {
    const r = dotR(g.tier), radius = radiusFor(g.due);
    let best = null;
    for (let step = 0; step <= 40 && !best; step++) {
      for (const sign of step === 0 ? [1] : [1, -1]) {
        const ang = base[g.id] + sign * step * 1.5;
        const x = CX + radius * Math.cos(rad(ang)), y = CY + radius * Math.sin(rad(ang));
        if (clear(x, y, r)) { best = { x, y, ang }; break; }
      }
    }
    if (!best) { const ang = base[g.id]; best = { x: CX + radius * Math.cos(rad(ang)), y: CY + radius * Math.sin(rad(ang)), ang }; }
    placed.push({ x: best.x, y: best.y, r });
    out[g.id] = { ...best, radius, r };
  }
  return out;
}

function patternDefs(prefix) {
  const defs = svg("defs");
  const make = (id, size, stroke, w, draw) => {
    const p = svg("pattern", { id: `${prefix}${id}`, width: size, height: size, patternUnits: "userSpaceOnUse" });
    draw(p, stroke, w);
    return p;
  };
  const kinds = {
    wealth: (p, s, w) => p.append(svg("path", { d: "M-2 10 L10 -2 M-2 2 L2 -2 M6 10 L10 6", stroke: s, "stroke-width": w, fill: "none" })),
    craft: (p, s) => p.append(svg("circle", { cx: 4, cy: 4, r: 1.3, fill: s })),
    connection: (p, s, w) => p.append(svg("path", { d: "M0 3 H6", stroke: s, "stroke-width": w, fill: "none" })),
    home: (p, s, w) => p.append(svg("path", { d: "M-2 10 L10 -2 M-2 -2 L10 10", stroke: s, "stroke-width": w, fill: "none" })),
    body: (p, s, w) => p.append(svg("path", { d: "M3 0 V8", stroke: s, "stroke-width": w, fill: "none" })),
  };
  const sizes = { wealth: 8, craft: 8, connection: 6, home: 9, body: 6 };
  for (const [k, draw] of Object.entries(kinds)) {
    defs.append(make(`h-${k}`, sizes[k], GRAY, 1, draw));
    defs.append(make(`b-${k}`, sizes[k], "#000", 1, draw));
  }
  return defs;
}
const KNOWN = ["wealth", "craft", "connection", "home", "body"];

function polar(a, r) { return [CX + r * Math.cos(rad(a)), CY + r * Math.sin(rad(a))]; }

export function createFlower(container, { prefix = "f-", domains: domainsIn, interactive = true, onOpen = () => {}, labelText = "Goal flower", centerLabel = "" }) {
  let domains = domainsIn;
  const root = svg("svg", { viewBox: "0 0 680 640", role: "group", "aria-label": labelText, class: "flower" });
  root.append(patternDefs(prefix));
  const petals = svg("g"), blooms = svg("g"), rings = svg("g"), center = svg("g"), dots = svg("g"), labels = svg("g");
  root.append(petals, rings, blooms, center, labels, dots);
  container.append(root);
  const card = document.createElement("div");
  card.className = "dotcard"; card.hidden = true; card.setAttribute("aria-hidden", "true");
  container.append(card);

  const petalEls = [], bloomEls = [];
  domains.forEach((d, i) => {
    const A = axisAngle(i);
    const t = `translate(${CX} ${CY}) rotate(${A}) translate(${PETAL.shift} 0)`;
    const pat = KNOWN[i] || KNOWN[0];
    const pe = svg("g", { class: "petal", "data-domain": d.id });
    const col = colorOf(d.id);
    pe.append(svg("ellipse", { class: "petal-color", rx: PETAL.rx, ry: PETAL.ry, transform: t, fill: col.fill, "fill-opacity": 0.2, stroke: col.dark, "stroke-width": 1.25 }));
    pe.append(svg("ellipse", { rx: PETAL.rx, ry: PETAL.ry, transform: t, fill: `url(#${prefix}h-${pat})`, "fill-opacity": 0.55 }));
    petals.append(pe); petalEls.push(pe);
    const bg = svg("g", { class: "bloom", "data-domain": d.id });
    const bt = t; // same placement as the petal, so the bloom grows from the hub inside its own petal
    bg.append(svg("ellipse", { class: "bloom-color", rx: PETAL.rx, ry: PETAL.ry, transform: bt, fill: col.fill, "fill-opacity": 0.55 }));
    bg.append(svg("ellipse", { rx: PETAL.rx, ry: PETAL.ry, transform: bt, fill: `url(#${prefix}b-${pat})`, "fill-opacity": 0.16 }));
    bg.style.transform = "scale(0.25)";
    blooms.append(bg); bloomEls.push(bg);
    const [lx, ly] = polar(A, PETAL.labelR);
    const cos = Math.cos(rad(A));
    const anchor = cos > 0.3 ? "start" : cos < -0.3 ? "end" : "middle";
    const text = svg("text", { x: lx, y: ly + 5, "text-anchor": anchor, class: "petal-label", fill: col.dark });
    text.dataset.domain = d.id; text.dataset.lx = lx; text.dataset.ly = ly;
    labels.append(text);
  });

  for (const y of RING_YEARS) {
    const r = radiusForYear(y);
    rings.append(svg("circle", { cx: CX, cy: CY, r, fill: "none", stroke: "#8a8a8a", "stroke-width": 0.8, "stroke-dasharray": "3 4" }));
    const t = svg("text", { x: CX + 4, y: CY + r - 3, class: "year-label", "paint-order": "stroke", stroke: "#fff", "stroke-width": 3 });
    t.textContent = String(y);
    rings.append(t);
  }
  center.append(svg("circle", { cx: CX, cy: CY, r: 44, fill: "#fff", stroke: ACCENT.fill, "stroke-width": 2 }));
  const hello = svg("text", { x: CX, y: CY + 8, "text-anchor": "middle", class: "center-label" });
  hello.textContent = centerLabel;
  center.append(hello);

  // Labels come from the database. Long ones wrap to two lines.
  function setLabels() {
    labels.querySelectorAll("text").forEach((text) => {
      const d = domains.find((x) => x.id === text.dataset.domain); if (!d) return;
      const lx = text.dataset.lx;
      text.replaceChildren();
      if (d.label.length > 12 && d.label.includes(" ")) {
        const words = d.label.split(" ");
        const t1 = svg("tspan", { x: lx, dy: -8 }); t1.textContent = words[0];
        const t2 = svg("tspan", { x: lx, dy: 18 }); t2.textContent = words.slice(1).join(" ");
        text.append(t1, t2);
      } else text.textContent = d.label;
    });
  }
  // Keep every label inside the canvas: a label that would run off the left edge sits flush to it instead.
  function fitLabels() {
    labels.querySelectorAll("text").forEach((text) => {
      if (text.getAttribute("text-anchor") !== "end") return;
      try {
        const lx = Number(text.dataset.lx), w = text.getBBox().width;
        if (!w) return;
        const x = lx - w < 6 ? 6 + w : lx;
        text.setAttribute("x", x);
        text.querySelectorAll("tspan").forEach((t) => t.setAttribute("x", x));
      } catch { /* not rendered yet */ }
    });
  }
  setLabels();

  let model = { goals: [], pos: {}, yearLimit: 2050, focusDomain: null };

  function setBlooms(goals) {
    domains.forEach((d, i) => {
      const live = goals.filter((g) => g.domain === d.id && g.status !== "parked" && g.visible !== false);
      const avg = live.length ? live.reduce((s, g) => s + g.progress, 0) / live.length : 0;
      bloomEls[i].style.transform = `scale(${(0.25 + 0.75 * (avg / 100)).toFixed(4)})`;
    });
  }
  function applyFocus() {
    domains.forEach((d, i) => {
      const dim = model.focusDomain && model.focusDomain !== d.id;
      petalEls[i].classList.toggle("dim", !!dim);
      bloomEls[i].classList.toggle("dim", !!dim);
    });
    labels.querySelectorAll("text").forEach((t) => t.classList.toggle("dim", !!model.focusDomain && model.focusDomain !== t.dataset.domain));
  }

  const domainLabel = (id) => domains.find((d) => d.id === id)?.label || id;
  const fmt = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const dotLabel = (g) => `${g.name}. Due ${fmt(g.due)}. ${g.status === "done" ? "Done" : g.status === "parked" ? "Parked" : g.progress + " percent"}.${g.flag ? " Marked for review." : ""}`;

  function showCard(g, p) {
    card.replaceChildren();
    const h = document.createElement("strong"); h.textContent = g.name;
    const l1 = document.createElement("span"); l1.textContent = `Due ${fmt(g.due)}`;
    const l2 = document.createElement("span"); l2.textContent = `${domainLabel(g.domain)}${g.bridge ? " and " + domainLabel(g.bridge) : ""}`;
    const l3 = document.createElement("span"); l3.textContent = `${["Core now", "Supporting", "Standalone"][g.tier]}. ${g.status === "live" ? g.progress + "%" : g.status === "done" ? "Done" : "Parked"}`;
    card.append(h, l1, l2, l3);
    card.hidden = false;
    const w = container.clientWidth, scale = w / 680;
    const px = p.x * scale, py = p.y * scale;
    const cw = card.offsetWidth, ch = card.offsetHeight;
    let left = px + 14, top = py - ch - 10;
    if (left + cw > w - 4) left = px - cw - 14;
    if (left < 4) left = Math.max(4, Math.min(px - cw / 2, w - cw - 4));
    if (top < 4) top = py + 16;
    card.style.left = `${left}px`; card.style.top = `${top}px`;
  }
  const hideCard = () => { card.hidden = true; };

  function drawDots() {
    const prevFocus = document.activeElement && root.contains(document.activeElement) ? document.activeElement.dataset.id : null;
    dots.replaceChildren();
    const limit = model.yearLimit;
    for (const g of model.goals) {
      if (g.visible === false) continue;
      const p = model.pos[g.id]; if (!p) continue;
      const r = p.r;
      const late = Number(g.due.slice(0, 4)) > limit;
      const dim = model.focusDomain && model.focusDomain !== g.domain && model.focusDomain !== g.bridge;
      const grp = svg("g", { class: "dot" + (late ? " late" : "") + (dim ? " dim" : "") + (g.status === "parked" ? " parked" : ""), "data-id": g.id });
      if (interactive) { grp.setAttribute("tabindex", "0"); grp.setAttribute("role", "button"); }
      else grp.setAttribute("role", "img");
      grp.setAttribute("aria-label", dotLabel(g));
      grp.append(svg("circle", { cx: p.x, cy: p.y, r: 12, fill: "transparent", class: "hit" }));
      grp.append(svg("circle", { cx: p.x, cy: p.y, r: r + 9, fill: "none", class: "fring" }));
      // progress track and arc
      const ar = r + 3, C = 2 * Math.PI * ar;
      grp.append(svg("circle", { cx: p.x, cy: p.y, r: ar, fill: "none", stroke: "#d4d4d4", "stroke-width": 2 }));
      const frac = g.status === "done" ? 1 : Math.max(0, Math.min(1, g.progress / 100));
      if (frac > 0) grp.append(svg("circle", {
        cx: p.x, cy: p.y, r: ar, fill: "none", stroke: "#000", "stroke-width": 2,
        "stroke-dasharray": `${(C * frac).toFixed(2)} ${C.toFixed(2)}`, transform: `rotate(-90 ${p.x} ${p.y})`,
      }));
      const done = g.status === "done";
      const fill = done || g.tier === 0 ? "#000" : g.tier === 1 ? "#555" : "#fff";
      const body = svg("g", { class: "dotbody" });
      body.append(svg("circle", { cx: p.x, cy: p.y, r, fill, stroke: g.tier === 1 && !done ? "#fff" : "#000", "stroke-width": g.tier === 1 && !done ? 1.5 : g.tier === 2 && !done ? 1.5 : 0 }));
      if (done) body.append(svg("path", { d: `M${p.x - r * 0.45} ${p.y} L${p.x - r * 0.1} ${p.y + r * 0.38} L${p.x + r * 0.5} ${p.y - r * 0.38}`, fill: "none", stroke: "#fff", "stroke-width": 1.6, "stroke-linecap": "round", "stroke-linejoin": "round" }));
      if (g.status === "parked") body.append(svg("path", { d: `M${p.x - r - 3} ${p.y + r + 3} L${p.x + r + 3} ${p.y - r - 3}`, stroke: "#000", "stroke-width": 1.5 }));
      grp.append(body);
      if (g.flag) grp.append(svg("circle", { cx: p.x, cy: p.y, r: r + 6, fill: "none", stroke: "#000", "stroke-width": 1.2, "stroke-dasharray": "2.5 2.5" }));
      if (!done && g.due < (model.todayIso || "9999") ) {
        const ang = -45, [x1, y1] = [p.x + (ar + 1) * Math.cos(rad(ang)), p.y + (ar + 1) * Math.sin(rad(ang))];
        const [x2, y2] = [p.x + (ar + 6) * Math.cos(rad(ang)), p.y + (ar + 6) * Math.sin(rad(ang))];
        grp.append(svg("path", { d: `M${x1} ${y1} L${x2} ${y2}`, stroke: "#000", "stroke-width": 1.4, fill: "none" }));
      }
      if (interactive) {
        grp.addEventListener("pointerenter", () => showCard(g, p));
        grp.addEventListener("pointerleave", hideCard);
        grp.addEventListener("focus", () => showCard(g, p));
        grp.addEventListener("blur", hideCard);
        grp.addEventListener("click", () => { hideCard(); onOpen(g.id); });
        grp.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); hideCard(); onOpen(g.id); } });
      }
      dots.append(grp);
    }
    if (prevFocus) dots.querySelector(`[data-id="${CSS.escape(prevFocus)}"]`)?.focus({ preventScroll: true });
  }

  return {
    root,
    update(goals, view = {}) {
      model = { ...model, ...view, goals };
      model.pos = layout(goals, domains);
      setLabels(); fitLabels();
      setBlooms(goals);
      applyFocus();
      drawDots();
    },
    setDomains(d) { domains = d; },
    setView(view) { model = { ...model, ...view }; applyFocus(); drawDots(); },
    setInstant(on) { root.classList.toggle("instant", on); },
    positions: () => model.pos,
  };
}
