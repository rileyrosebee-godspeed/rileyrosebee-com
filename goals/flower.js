// The goal flower. Pure SVG. Colors come from CSS variables so dark and light themes both work. No goal data lives in this file.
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
export const HUB_R = 54;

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
    if (Math.hypot(x - CX, y - CY) < HUB_R + r + 6) return false;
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
  const kinds = {
    wealth: (p, w) => p.append(svg("path", { d: "M-2 10 L10 -2 M-2 2 L2 -2 M6 10 L10 6", class: "hp", "stroke-width": w, fill: "none" })),
    craft: (p) => p.append(svg("circle", { cx: 4, cy: 4, r: 1.3, class: "hf" })),
    connection: (p, w) => p.append(svg("path", { d: "M0 3 H6", class: "hp", "stroke-width": w, fill: "none" })),
    home: (p, w) => p.append(svg("path", { d: "M-2 10 L10 -2 M-2 -2 L10 10", class: "hp", "stroke-width": w, fill: "none" })),
    body: (p, w) => p.append(svg("path", { d: "M3 0 V8", class: "hp", "stroke-width": w, fill: "none" })),
  };
  const sizes = { wealth: 8, craft: 8, connection: 6, home: 9, body: 6 };
  for (const [k, draw] of Object.entries(kinds)) {
    const p = svg("pattern", { id: `${prefix}h-${k}`, width: sizes[k], height: sizes[k], patternUnits: "userSpaceOnUse" });
    draw(p, 1); defs.append(p);
  }
  return defs;
}
const KNOWN = ["wealth", "craft", "connection", "home", "body"];
function polar(a, r) { return [CX + r * Math.cos(rad(a)), CY + r * Math.sin(rad(a))]; }

// Flower of Life lattice: overlapping circles on a six-fold grid. Each circle belongs to the domain whose petal sector
// it sits in. As a domain's progress rises, its circles light up from the center outward. The hub circle lights with overall progress.
const LAT_D = 58;
function latticePoints() {
  const pts = [];
  for (let q = -5; q <= 5; q++) for (let r = -5; r <= 5; r++) {
    const x = LAT_D * (q + r / 2), y = LAT_D * (r * Math.sqrt(3) / 2), dist = Math.hypot(x, y);
    if (dist <= LAT_D * 4 + 1) pts.push({ x, y, dist, ang: (Math.atan2(y, x) * 180) / Math.PI });
  }
  return pts;
}

export function createFlower(container, { prefix = "f-", domains: domainsIn, interactive = true, onOpen = () => {}, labelText = "Goal flower", centerLabel = "", dashboard = false, onPetal = () => {}, onHub = () => {} }) {
  let domains = domainsIn;
  const root = svg("svg", { viewBox: "0 0 680 640", role: "group", "aria-label": labelText, class: "flower" + (dashboard ? " dash" : "") });
  root.append(patternDefs(prefix));
  const lattice = svg("g", { class: "lattice", "aria-hidden": "true" });
  const petals = svg("g"), blooms = svg("g"), rings = svg("g"), center = svg("g", { class: "hub" }), dots = svg("g"), labels = svg("g");
  root.append(lattice, petals, rings, blooms, center, labels, dots);
  container.append(root);
  const card = document.createElement("div");
  card.className = "dotcard"; card.hidden = true; card.setAttribute("aria-hidden", "true");
  container.append(card);

  const setColor = (el, id) => { const c = colorOf(id); el.style.setProperty("--c", c.fill); el.style.setProperty("--cd", c.dark); };
  const petalEls = [], bloomEls = [], pctEls = [], labelEls = [];
  domains.forEach((d, i) => {
    const A = axisAngle(i);
    const t = `translate(${CX} ${CY}) rotate(${A}) translate(${PETAL.shift} 0)`;
    const pat = KNOWN[i] || KNOWN[0];
    const pe = svg("g", { class: "petal", "data-domain": d.id }); setColor(pe, d.id);
    pe.append(svg("ellipse", { class: "petal-color", rx: PETAL.rx, ry: PETAL.ry, transform: t }));
    pe.append(svg("ellipse", { class: "petal-hatch", rx: PETAL.rx, ry: PETAL.ry, transform: t, fill: `url(#${prefix}h-${pat})` }));
    if (dashboard) { pe.addEventListener("click", () => onPetal(d.id)); pe.classList.add("tappable"); }
    petals.append(pe); petalEls.push(pe);
    const bg = svg("g", { class: "bloom", "data-domain": d.id }); setColor(bg, d.id);
    const bt = `rotate(${A}) translate(${PETAL.shift} 0)`;
    bg.append(svg("ellipse", { class: "bloom-color", rx: PETAL.rx, ry: PETAL.ry, transform: bt }));
    bg.style.transform = "scale(0.25)";
    blooms.append(bg); bloomEls.push(bg);
    const [lx, ly] = polar(A, PETAL.labelR);
    const cos = Math.cos(rad(A));
    const anchor = cos > 0.3 ? "start" : cos < -0.3 ? "end" : "middle";
    const lg = svg("g", { class: "plabel", "data-domain": d.id });
    setColor(lg, d.id);
    const text = svg("text", { x: lx, y: ly + 5, "text-anchor": anchor, class: "petal-label" });
    text.dataset.domain = d.id; text.dataset.lx = lx; text.dataset.ly = ly;
    lg.append(text);
    if (dashboard) {
      lg.setAttribute("tabindex", "0"); lg.setAttribute("role", "button"); lg.setAttribute("aria-pressed", "false");
      lg.addEventListener("click", () => onPetal(d.id));
      lg.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPetal(d.id); } });
    }
    labels.append(lg); labelEls.push(lg); pctEls.push(null);
  });

  // lattice circles
  const pts = latticePoints();
  const bySector = domains.map(() => []);
  let hubCircle = null;
  for (const p of pts) {
    const c = svg("circle", { cx: CX + p.x, cy: CY + p.y, r: LAT_D, class: "lat" });
    lattice.append(c);
    if (p.dist < 1) { hubCircle = c; continue; }
    const sec = (((Math.round((p.ang + 90) / 72) % 5) + 5) % 5);
    (bySector[sec] ||= []).push({ c, dist: p.dist });
  }
  bySector.forEach((list, i) => { list.sort((a, b) => a.dist - b.dist); list.forEach((x) => { if (domains[i]) setColor(x.c, domains[i].id); }); });
  if (hubCircle) hubCircle.style.setProperty("--c", ACCENT.fill);

  for (const y of RING_YEARS) {
    const r = radiusForYear(y);
    rings.append(svg("circle", { cx: CX, cy: CY, r, class: "yr", fill: "none", "stroke-dasharray": "3 4" }));
    const t = svg("text", { x: CX + 4, y: CY + r - 3, class: "year-label", "paint-order": "stroke" });
    t.textContent = String(y);
    rings.append(t);
  }

  // Hub: momentum number with an arrow, a ring that fills with today's check-in, the name small underneath.
  const hubRingC = 2 * Math.PI * (HUB_R + 5);
  const hubGroup = svg("g", { class: "hubbtn" });
  if (dashboard) { hubGroup.setAttribute("tabindex", "0"); hubGroup.setAttribute("role", "button"); hubGroup.setAttribute("aria-label", "Open today's check-in"); }
  hubGroup.append(svg("circle", { cx: CX, cy: CY, r: HUB_R + 5, class: "hub-track" }));
  const hubProg = svg("circle", { cx: CX, cy: CY, r: HUB_R + 5, class: "hub-prog", "stroke-dasharray": `0 ${hubRingC}`, transform: `rotate(-90 ${CX} ${CY})` });
  hubGroup.append(hubProg, svg("circle", { cx: CX, cy: CY, r: HUB_R, class: "hub-disc" }));
  const hubNum = svg("text", { x: CX, y: CY + 2, "text-anchor": "middle", class: "hub-num" });
  const hubSub = svg("text", { x: CX, y: CY + 18, "text-anchor": "middle", class: "hub-sub" });
  const hubName = svg("text", { x: CX, y: CY + 33, "text-anchor": "middle", class: "center-label" });
  hubName.textContent = centerLabel;
  hubGroup.append(hubNum, hubSub, hubName);
  if (!dashboard) { hubNum.textContent = ""; hubSub.textContent = ""; hubName.setAttribute("y", CY + 8); hubName.classList.add("plain"); }
  center.append(hubGroup);
  if (dashboard) {
    hubGroup.addEventListener("click", () => onHub());
    hubGroup.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onHub(); } });
  }

  function setLabels() {
    labelEls.forEach((lg, i) => {
      const d = domains.find((x) => x.id === lg.dataset.domain); if (!d) return;
      const text = lg.querySelector("text"), lx = text.dataset.lx;
      text.replaceChildren();
      const pct = domainPct[d.id];
      const name = svg("tspan", { x: lx, dy: 0 });
      name.textContent = d.label;
      text.append(name);
      if (dashboard) {
        const p = svg("tspan", { x: lx, dy: 17, class: "pct" }); p.textContent = `${pct == null ? 0 : pct}%`; text.append(p);
        lg.setAttribute("aria-label", `${d.label}, ${pct || 0} percent. Focus this area.`);
      }
    });
  }
  // Keep every label inside the canvas, left and right.
  function fitLabels() {
    labels.querySelectorAll("text").forEach((text) => {
      try {
        const lx = Number(text.dataset.lx), a = text.getAttribute("text-anchor"), w = text.getBBox().width;
        if (!w) return;
        let x = lx;
        if (a === "end" && lx - w < 6) x = 6 + w;
        if (a === "start" && lx + w > 674) x = 674 - w;
        if (a === "middle") x = Math.max(6 + w / 2, Math.min(674 - w / 2, lx));
        text.setAttribute("x", x);
        text.querySelectorAll("tspan").forEach((t) => t.setAttribute("x", x));
      } catch { /* not rendered yet */ }
    });
  }

  let model = { goals: [], pos: {}, yearLimit: 2050, focusDomain: null, showAll: true, todayIso: "" };
  const domainPct = {};
  let prevStatus = {};
  let overall = 0;

  function computeProgress(goals) {
    let sum = 0, n = 0;
    domains.forEach((d, i) => {
      const live = goals.filter((g) => g.domain === d.id && g.status !== "parked" && g.visible !== false);
      const avg = live.length ? live.reduce((s, g) => s + (g.status === "done" ? 100 : g.progress), 0) / live.length : 0;
      domainPct[d.id] = Math.round(avg);
      sum += avg; n++;
      bloomEls[i].style.transform = `scale(${(0.25 + 0.75 * (avg / 100)).toFixed(4)})`;
      const list = bySector[i] || [];
      const lit = Math.round((avg / 100) * list.length);
      list.forEach((x, k) => x.c.classList.toggle("lit", k < lit));
    });
    overall = n ? sum / n : 0;
    if (hubCircle) hubCircle.classList.toggle("lit", overall > 0);
  }
  function applyFocus() {
    domains.forEach((d, i) => {
      const dim = model.focusDomain && model.focusDomain !== d.id;
      petalEls[i].classList.toggle("dim", !!dim);
      bloomEls[i].classList.toggle("dim", !!dim);
      labelEls[i].classList.toggle("dim", !!dim);
      labelEls[i].classList.toggle("on", model.focusDomain === d.id);
      if (dashboard) labelEls[i].setAttribute("aria-pressed", String(model.focusDomain === d.id));
    });
  }

  const domainLabel = (id) => domains.find((d) => d.id === id)?.label || id;
  const fmt = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const dotLabel = (g) => `${g.name}. Due ${fmt(g.due)}. ${g.status === "done" ? "Done" : g.status === "parked" ? "Parked" : g.progress + " percent"}.${g.flag ? " Marked for review." : ""}`;

  function showCard(g, p) {
    card.replaceChildren();
    const hd = document.createElement("strong"); hd.textContent = g.name;
    const l1 = document.createElement("span"); l1.textContent = `Due ${fmt(g.due)}`;
    const l2 = document.createElement("span"); l2.textContent = `${domainLabel(g.domain)}${g.bridge ? " and " + domainLabel(g.bridge) : ""}`;
    const l3 = document.createElement("span"); l3.textContent = `${["Core now", "Supporting", "Standalone"][g.tier]}. ${g.status === "live" ? g.progress + "%" : g.status === "done" ? "Done" : "Parked"}`;
    card.append(hd, l1, l2, l3);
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

  // Which goals are drawn. At rest: core goals and anything due in the next 90 days. Show all, or a focused petal, reveals the rest.
  function isShown(g) {
    if (g.visible === false) return false;
    if (!dashboard || model.showAll) return true;
    if (model.focusDomain && (g.domain === model.focusDomain || g.bridge === model.focusDomain)) return true;
    if (g.tier === 0) return true;
    if (model.todayIso && g.due <= addIso(model.todayIso, 90)) return true;
    return false;
  }
  const addIso = (iso, n) => { const [y, m, d] = iso.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };

  function hitRadius() {
    const w = container.clientWidth || 680, scale = w / 680;
    return Math.max(12, Math.min(44, 22 / Math.max(scale, 0.2)));
  }

  function drawDots() {
    const prevFocus = document.activeElement && root.contains(document.activeElement) ? document.activeElement.dataset.id : null;
    dots.replaceChildren();
    const limit = model.yearLimit, hr = hitRadius();
    for (const g of model.goals) {
      if (!isShown(g)) continue;
      const p = model.pos[g.id]; if (!p) continue;
      const r = p.r;
      const late = Number(g.due.slice(0, 4)) > limit;
      const dim = model.focusDomain && model.focusDomain !== g.domain && model.focusDomain !== g.bridge;
      const done = g.status === "done";
      const grp = svg("g", { class: "dot" + (late ? " late" : "") + (dim ? " dim" : "") + (g.status === "parked" ? " parked" : "") + ` t${g.tier}` + (done ? " done" : ""), "data-id": g.id });
      setColor(grp, g.domain);
      if (interactive) { grp.setAttribute("tabindex", "0"); grp.setAttribute("role", "button"); }
      else grp.setAttribute("role", "img");
      grp.setAttribute("aria-label", dotLabel(g));
      grp.append(svg("circle", { cx: p.x, cy: p.y, r: hr, fill: "transparent", class: "hit" }));
      grp.append(svg("circle", { cx: p.x, cy: p.y, r: r + 9, fill: "none", class: "fring" }));
      const ar = r + 3, C = 2 * Math.PI * ar;
      grp.append(svg("circle", { cx: p.x, cy: p.y, r: ar, fill: "none", class: "track", "stroke-width": 2 }));
      const frac = done ? 1 : Math.max(0, Math.min(1, g.progress / 100));
      if (frac > 0) grp.append(svg("circle", { cx: p.x, cy: p.y, r: ar, fill: "none", class: "arc", "stroke-width": 2, "stroke-dasharray": `${(C * frac).toFixed(2)} ${C.toFixed(2)}`, transform: `rotate(-90 ${p.x} ${p.y})` }));
      const body = svg("g", { class: "dotbody" });
      body.append(svg("circle", { cx: p.x, cy: p.y, r, class: "dbody" }));
      if (done) body.append(svg("path", { d: `M${p.x - r * 0.45} ${p.y} L${p.x - r * 0.1} ${p.y + r * 0.38} L${p.x + r * 0.5} ${p.y - r * 0.38}`, fill: "none", class: "tick", "stroke-width": 1.8, "stroke-linecap": "round", "stroke-linejoin": "round" }));
      if (g.status === "parked") body.append(svg("path", { d: `M${p.x - r - 3} ${p.y + r + 3} L${p.x + r + 3} ${p.y - r - 3}`, class: "slash", "stroke-width": 1.6 }));
      grp.append(body);
      if (g.flag) grp.append(svg("circle", { cx: p.x, cy: p.y, r: r + 6, fill: "none", class: "flagring", "stroke-width": 1.4, "stroke-dasharray": "2.5 2.5" }));
      if (!done && g.due < (model.todayIso || "9999")) {
        const ang = -45, [x1, y1] = [p.x + (ar + 1) * Math.cos(rad(ang)), p.y + (ar + 1) * Math.sin(rad(ang))];
        const [x2, y2] = [p.x + (ar + 6) * Math.cos(rad(ang)), p.y + (ar + 6) * Math.sin(rad(ang))];
        grp.append(svg("path", { d: `M${x1} ${y1} L${x2} ${y2}`, class: "late-mark", "stroke-width": 1.6, fill: "none" }));
      }
      if (interactive) {
        grp.addEventListener("pointerenter", () => showCard(g, p));
        grp.addEventListener("pointerleave", hideCard);
        grp.addEventListener("focus", () => showCard(g, p));
        grp.addEventListener("blur", hideCard);
        grp.addEventListener("click", (e) => { e.stopPropagation(); hideCard(); onOpen(g.id); });
        grp.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); hideCard(); onOpen(g.id); } });
      }
      dots.append(grp);
    }
    if (prevFocus) dots.querySelector(`[data-id="${CSS.escape(prevFocus)}"]`)?.focus({ preventScroll: true });
  }

  if (typeof ResizeObserver !== "undefined" && dashboard) new ResizeObserver(() => { if (model.goals.length) drawDots(); }).observe(container);

  const api = {
    root,
    update(goals, view = {}) {
      model = { ...model, ...view, goals };
      model.pos = layout(goals, domains);
      computeProgress(goals);
      setLabels(); fitLabels();
      applyFocus();
      drawDots();
      // A goal that just became done: bloom its petal.
      for (const g of goals) { if (prevStatus[g.id] && prevStatus[g.id] !== "done" && g.status === "done") api.bloom(g.domain); prevStatus[g.id] = g.status; }
    },
    setDomains(d) { domains = d; },
    setView(view) { model = { ...model, ...view }; applyFocus(); drawDots(); },
    setInstant(on) { root.classList.toggle("instant", on); },
    positions: () => model.pos,
    domainProgress: () => ({ ...domainPct }),
    overall: () => overall,
    setHub({ number = "", sub = "", ring = 0, label = "" } = {}) {
      hubNum.textContent = number; hubSub.textContent = sub;
      hubProg.setAttribute("stroke-dasharray", `${(hubRingC * Math.max(0, Math.min(1, ring))).toFixed(1)} ${hubRingC.toFixed(1)}`);
      if (label) hubGroup.setAttribute("aria-label", label);
    },
    pulseHub() { hubGroup.classList.remove("pulse"); void hubGroup.getBoundingClientRect(); hubGroup.classList.add("pulse"); },
    bloom(domainId) { const i = domains.findIndex((d) => d.id === domainId); if (i < 0) return; petalEls[i].classList.remove("flash"); void petalEls[i].getBoundingClientRect(); petalEls[i].classList.add("flash"); },
    hubEl: hubGroup,
  };
  return api;
}
