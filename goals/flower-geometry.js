// Flower of Life geometry. Pure functions, no DOM. All rendering reads from here.
// Angles are in degrees: 0 points right, 90 points down, so -90 points up. Clockwise on screen is increasing angle.
const rad = (d) => (d * Math.PI) / 180;
const pol = (a, r) => [r * Math.cos(rad(a)), r * Math.sin(rad(a))];
export const SQ3 = Math.sqrt(3);
// Time to radius, in units of R. Monotone, piecewise linear. This mapping is this tool's own design.
export const TIME_STOPS = [[2026.9, 0.35], [2028, 1.1], [2029, 1.6], [2030, 2.0], [2033, 2.4], [2040, 2.75], [2050, 3.0]];
// Bands: Act is the center and near field, Align is ring 1 out to about 2029, Envision is ring 2 from 2030 to 2050.
export const BANDS = [["Act", 0, 0.9], ["Align", 0.9, 1.7], ["Envision", 1.7, 3.0]];

export function decimalYear(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return y + (Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / (Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1));
}
export function timeRadius(year) {
  const s = TIME_STOPS;
  if (year <= s[0][0]) return s[0][1];
  for (let i = 1; i < s.length; i++) if (year <= s[i][0]) { const [t0, r0] = s[i - 1], [t1, r1] = s[i]; return r0 + ((year - t0) / (t1 - t0)) * (r1 - r0); }
  return s[s.length - 1][1];
}

export function flowerGeometry(R = 100, { a0 = -90, margin = 0.06 } = {}) {
  const circles = [{ id: "c", ring: "center", index: 0, x: 0, y: 0, r: R, angle: 0, dist: 0 }];
  for (let k = 0; k < 6; k++) { const a = a0 + 60 * k, [x, y] = pol(a, R); circles.push({ id: `r1-${k}`, ring: "r1", index: k, x, y, r: R, angle: a, dist: R }); }
  for (let k = 0; k < 6; k++) { const a = a0 + 60 * k, [x, y] = pol(a, 2 * R); circles.push({ id: `r2a-${k}`, ring: "r2a", index: k, x, y, r: R, angle: a, dist: 2 * R }); }
  for (let k = 0; k < 6; k++) { const a = a0 + 30 + 60 * k, [x, y] = pol(a, SQ3 * R); circles.push({ id: `r2d-${k}`, ring: "r2d", index: k, x, y, r: R, angle: a, dist: SQ3 * R }); }
  const ring1 = circles.filter((c) => c.ring === "r1");
  // Vesica piscis between each pair of adjacent ring-1 circles, from the exact circle-circle intersection.
  const lenses = ring1.map((c, k) => {
    const n = ring1[(k + 1) % 6], dx = n.x - c.x, dy = n.y - c.y, d = Math.hypot(dx, dy);
    const mx = (c.x + n.x) / 2, my = (c.y + n.y) / 2, h = Math.sqrt(R * R - (d / 2) * (d / 2));
    const ux = -dy / d, uy = dx / d;
    const p1 = [mx + ux * h, my + uy * h], p2 = [mx - ux * h, my - uy * h];
    const cx = (p1[0] + p2[0]) / 2, cy = (p1[1] + p2[1]) / 2;
    return { k, between: [k, (k + 1) % 6], angle: a0 + 30 + 60 * k, cx, cy, p1, p2, longAxis: Math.hypot(p1[0] - p2[0], p1[1] - p2[1]), shortAxis: 2 * R - d, mid: [mx, my] };
  });
  const fruit = [circles[0], ...ring1, ...circles.filter((c) => c.ring === "r2a")];
  const metatron = [];
  for (let i = 0; i < fruit.length; i++) for (let j = i + 1; j < fruit.length; j++) metatron.push({ a: fruit[i].id, b: fruit[j].id, x1: fruit[i].x, y1: fruit[i].y, x2: fruit[j].x, y2: fruit[j].y });
  return { R, a0, circles, ring1, lenses, fruit, metatron, bounding: { r: 3 * R + margin * R, inner: 3 * R }, outer: { r: 3 * R + 2 * margin * R + 0.1 * R } };
}

export function lensPath(l, R) {
  const f = (n) => n.toFixed(2);
  return `M${f(l.p1[0])} ${f(l.p1[1])} A${f(R)} ${f(R)} 0 0 1 ${f(l.p2[0])} ${f(l.p2[1])} A${f(R)} ${f(R)} 0 0 1 ${f(l.p1[0])} ${f(l.p1[1])}Z`;
}

// Pick the circular order of domains that puts the most bridge goals next to each other. Reflection counts as the same order.
// pairs: [[idA, idB], ...] one entry per bridge goal. ids: domain ids in rainbow (default) order. Ties go to the earliest in rainbow order, then the first id at the top.
export function bestDomainOrder(ids, pairs, top = null) {
  const first = top && ids.includes(top) ? top : ids[0];
  const rest = ids.filter((x) => x !== first);
  let best = null;
  const perms = (arr) => (arr.length <= 1 ? [arr] : arr.flatMap((x, i) => perms([...arr.slice(0, i), ...arr.slice(i + 1)]).map((p) => [x, ...p])));
  for (const p of perms(rest)) {
    if (p[0] > p[p.length - 1] && p.length > 1) { /* reflection of an order already seen, kept deterministic below */ }
    const order = [first, ...p], n = order.length;
    const score = pairs.filter(([a, b]) => { const i = order.indexOf(a), j = order.indexOf(b); const d = Math.abs(i - j); return d === 1 || d === n - 1; }).length;
    const rank = order.map((x) => ids.indexOf(x)).join(",");
    if (!best || score > best.score || (score === best.score && rank < best.rank)) best = { order, score, rank };
  }
  return { order: best.order, adjacent: best.score, chords: pairs.length - best.score };
}

// Place goals. Returns { points: {id: {x, y, bridge, chord, links}}, ...}. Units are the same as the geometry (pass R).
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const monthYear = (iso) => { const [y, m] = iso.split("-").map(Number); return `${MONTHS[m - 1]} ${y}`; };
export const fullDate = (iso) => { const [y, m, d] = iso.split("-").map(Number); return `${MONTHS[m - 1]} ${d}, ${y}`; };
// Plain words for how far out a radius is. Built from the same time map the layout uses, so it can never disagree with it.
export function ringPhrase(rho) {
  if (rho < BANDS[0][2]) return "so it sits near the center";
  if (rho < BANDS[1][2]) return "so one ring out";
  if (rho < 2.75) return "so two rings out";
  return "so near the outer edge";
}
// One line that explains where a goal sits: area, due date, ring, bridge. Direction is the area, distance is how soon.
export function whyHere(g, labelOf, order, todayIso) {
  const area = `${labelOf(g.domain)} area.`;
  const when = todayIso && g.due < todayIso ? `Past due ${monthYear(g.due)}, so it sits at the center.` : `Due ${monthYear(g.due)}, ${ringPhrase(timeRadius(decimalYear(g.due)))}.`;
  let b = "";
  if (g.bridge && g.bridge !== g.domain) {
    const i = order.indexOf(g.domain), j = order.indexOf(g.bridge), d = i < 0 || j < 0 ? 0 : (((j - i) % order.length) + order.length) % order.length;
    b = d === 1 || d === order.length - 1 ? ` Bridges ${labelOf(g.bridge)}.` : ` Bridges ${labelOf(g.bridge)}, which is not next door, so a dotted line reaches it.`;
  }
  return `${area} ${when}${b}`;
}
// The rings of the time map, for the layout sheet: radius in units of R and the year it stands for.
export const RING_YEARS = TIME_STOPS.map(([y, r]) => ({ year: Math.round(y), r }));

// pxPerUnit converts the minimum spacing in CSS pixels to geometry units. Deterministic for the same input.
export function layoutGoals(goals, geo, domainOrder, { pxPerUnit = 1, minPx = 22, todayYear = null } = {}) {
  const R = geo.R, minD = minPx / pxPerUnit;
  const idx = Object.fromEntries(domainOrder.map((id, i) => [id, i]));
  const spoke = (i) => geo.a0 + 60 * i;
  const pts = {}, list = [];
  const sorted = goals.slice().sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.id < b.id ? -1 : 1));
  const seen = {};
  for (const g of sorted) {
    if (!(g.domain in idx)) continue;
    const rho = timeRadius(decimalYear(g.due)) * R;
    const i = idx[g.domain];
    let a, x, y, chord = false, links = null, bridge = false;
    if (g.bridge && g.bridge in idx) {
      bridge = true;
      const j = idx[g.bridge], diff = (((j - i) % 6) + 6) % 6;
      if (diff === 1 || diff === 5) {
        const lo = diff === 1 ? i : j; a = geo.a0 + 30 + 60 * lo;
        [x, y] = pol(a, rho);
      } else {
        // Not neighbors: the mark lives in its own area and a dotted line reaches the other area's spoke.
        const [x2, y2] = pol(spoke(j), rho);
        a = spoke(i); [x, y] = pol(a, rho); chord = true; links = [[x2, y2]];
      }
    } else { a = spoke(i); [x, y] = pol(a, rho); }
    // deterministic perpendicular offset: 0, +, -, ++, -- ...
    const key = bridge ? `b${Math.min(i, idx[g.bridge])}-${Math.max(i, idx[g.bridge])}` : `d${i}`;
    const n = (seen[key] = (seen[key] || 0) + 1) - 1;
    const step = Math.ceil(n / 2) * (n % 2 ? 1 : -1) * minD * 0.7;
    if (a !== undefined) { const [px, py] = pol(a + 90, step); x += px; y += py; } else { x += step; }
    const p = { id: g.id, x, y, bridge, chord, links, domainIdx: i, bridgeIdx: bridge ? idx[g.bridge] : null, rho };
    pts[g.id] = p; list.push(p);
  }
  const col = (p) => {
    // circles a non-bridge goal may sit in: center, its ring-1 circle, its axial ring-2 circle
    const cs = [geo.circles[0], geo.circles[1 + p.domainIdx], geo.circles[7 + p.domainIdx]];
    return cs;
  };
  const inside = (p, cs, k = 0.97) => cs.some((c) => Math.hypot(p.x - c.x, p.y - c.y) <= c.r * k);
  const project = (p) => {
    const m0 = Math.hypot(p.x, p.y);   // keep clear of the hub
    if (m0 < 0.76 * R) { if (m0 < 1e-6) p.x = 0.76 * R; else { p.x *= (0.76 * R) / m0; p.y *= (0.76 * R) / m0; } }
    if (p.bridge) {
      const m = Math.hypot(p.x, p.y), lim = 3 * R * 0.97;
      if (m > lim) { p.x *= lim / m; p.y *= lim / m; }
      return;
    }
    const cs = col(p);
    if (inside(p, cs)) return;
    let bestC = null, bd = Infinity;
    for (const c of cs) { const d = Math.hypot(p.x - c.x, p.y - c.y); if (d - c.r < bd) { bd = d - c.r; bestC = c; } }
    const d = Math.hypot(p.x - bestC.x, p.y - bestC.y) || 1;
    p.x = bestC.x + ((p.x - bestC.x) / d) * bestC.r * 0.96; p.y = bestC.y + ((p.y - bestC.y) / d) * bestC.r * 0.96;
  };
  list.forEach(project);
  for (let it = 0; it < 120; it++) {
    let moved = false;
    for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
      const p = list[a], q = list[b]; let dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
      if (d >= minD) continue;
      if (d < 1e-6) { dx = 1; dy = 0; d = 1e-6; }
      const push = (minD - d) / 2 + 1e-3; dx /= d; dy /= d;
      p.x -= dx * push; p.y -= dy * push; q.x += dx * push; q.y += dy * push; moved = true;
    }
    list.forEach(project);
    if (!moved) break;
  }
  return pts;
}
