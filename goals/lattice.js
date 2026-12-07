// Snaps goals to the lattice of the Flower of Life. Pure functions, no DOM.
// A goal belongs to a node (a circle centre or a point where two circles meet) in its area's sector.
// Distance from the centre still follows the due date. Two goals never share a spot: the later one slides along the circle.
import { decimalYear, timeRadius } from "./flower-geometry.js?v=2";

const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
const angDiff = (a, b) => Math.abs((((a - b) % 360) + 540) % 360 - 180);

// Every circle centre and every circle intersection, de-duplicated. Units follow geo.R.
export function latticeNodes(geo) {
  const R = geo.R, pts = [];
  for (const c of geo.circles) pts.push({ x: c.x, y: c.y, kind: "centre" });
  const cs = geo.circles;
  for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
    const a = cs[i], b = cs[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d < 1e-6 || d > 2 * R - 1e-6) continue;
    const h = Math.sqrt(Math.max(0, R * R - (d / 2) ** 2)), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, ux = -dy / d, uy = dx / d;
    pts.push({ x: mx + ux * h, y: my + uy * h, kind: "meet" }, { x: mx - ux * h, y: my - uy * h, kind: "meet" });
  }
  const out = [], tol = 0.04 * R, lim = 3 * R * 0.985;
  for (const p of pts) {
    if (Math.hypot(p.x, p.y) > lim) continue;
    if (out.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < tol)) continue;
    out.push({ ...p, r: Math.hypot(p.x, p.y), a: deg(Math.atan2(p.y, p.x)) });
  }
  return out;
}

// order: domain ids clockwise from the top. Returns { id: { x, y, rho, node, bridge, a } } in geo units.
export function placeGoals(goals, geo, order, { minHub = 0.62 } = {}) {
  const R = geo.R, nodes = latticeNodes(geo).filter((n) => n.r >= minHub * R);
  const idx = Object.fromEntries(order.map((id, i) => [id, i]));
  const axis = (i) => geo.a0 + 60 * i;
  const used = new Map(), out = {};
  const sorted = goals.filter((g) => g.status !== "parked" && g.domain in idx).slice().sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.id < b.id ? -1 : 1));
  for (const g of sorted) {
    const i = idx[g.domain], rho = timeRadius(decimalYear(g.due)) * R;
    let a0 = axis(i), half = 30, bridge = false;
    if (g.bridge && g.bridge in idx) {
      const j = idx[g.bridge], diff = (((j - i) % 6) + 6) % 6;
      if (diff === 1 || diff === 5) { a0 = geo.a0 + 30 + 60 * (diff === 1 ? i : j); half = 14; bridge = true; }
    }
    const cands = nodes.filter((n) => angDiff(n.a, a0) <= half + 1e-6);
    const score = (n) => Math.abs(n.r - rho) / R + 0.12 * angDiff(n.a, a0) / half + (used.has(n) ? 0.35 * used.get(n) : 0);
    let best = null, bs = Infinity;
    for (const n of cands) { const s = score(n); if (s < bs) { bs = s; best = n; } }
    if (!best) { const [x, y] = [Math.cos(rad(a0)) * rho, Math.sin(rad(a0)) * rho]; best = { x, y, r: rho, a: a0 }; }
    const k = used.get(best) || 0; used.set(best, k + 1);
    // later arrivals at the same node slide along the circle through it (perpendicular to the radius)
    let x = best.x, y = best.y;
    if (k) { const step = Math.ceil(k / 2) * (k % 2 ? 1 : -1) * 0.2 * R, t = rad(best.a + 90); x += Math.cos(t) * step; y += Math.sin(t) * step; }
    const m = Math.hypot(x, y), lim = 3 * R * 0.97; if (m > lim) { x *= lim / m; y *= lim / m; }
    out[g.id] = { x, y, rho, bridge, a: best.a, node: best, domainIdx: i };
  }
  return out;
}

// The circle (of the 19) a point sits on most closely. Used to light the circle through a goal.
export function nearestCircle(geo, x, y) {
  let best = null, bd = Infinity;
  for (const c of geo.circles) { const d = Math.abs(Math.hypot(x - c.x, y - c.y) - geo.R); if (d < bd) { bd = d; best = c; } }
  return best;
}

// Visual separation. Seeds that share or neighbour a node are fanned apart so no two ever overlap.
// pos: { id: {x,y,...} } (geo units). Moves points in place, keeps them near home and inside the ring.
// Returns { id: nearest-neighbour distance } so the renderer can shrink halos by local density.
export function separate(pos, R, { sep = 0.27, minHub = 0.55, iters = 120 } = {}) {
  const ids = Object.keys(pos), S = sep * R, lim = 3 * R * 0.965, lo = minHub * R;
  const home = Object.fromEntries(ids.map((id) => [id, [pos[id].x, pos[id].y]]));
  for (let it = 0; it < iters; it++) {
    let moved = false;
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const a = pos[ids[i]], b = pos[ids[j]]; let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d >= S) continue;
      if (d < 1e-6) { const t = (i * 2.399963) % 6.2832; dx = Math.cos(t); dy = Math.sin(t); d = 1; }
      const push = (S - d) / 2 + 0.01 * R, ux = dx / d, uy = dy / d;
      a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push; moved = true;
    }
    for (const id of ids) {
      const p = pos[id], h = home[id]; p.x += (h[0] - p.x) * 0.02; p.y += (h[1] - p.y) * 0.02;
      const m = Math.hypot(p.x, p.y) || 1, c = Math.min(lim, Math.max(lo, m)); if (c !== m) { p.x *= c / m; p.y *= c / m; }
    }
    if (!moved && it > 8) break;
  }
  const near = {};
  for (const id of ids) { let m = Infinity; for (const o of ids) if (o !== id) m = Math.min(m, Math.hypot(pos[id].x - pos[o].x, pos[id].y - pos[o].y)); near[id] = m; }
  return near;
}
