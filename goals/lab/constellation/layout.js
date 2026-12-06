// Tiny deterministic placement. Clusters sit on a pentagon. Inside a cluster, stars go on a golden-angle
// spiral in due-date order (distance from the core grows with time to due date), then get nudged apart.
export const WORLD = { w: 1100, h: 890 };
const PENT = 290, CX = WORLD.w / 2, CY = 470;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
export const CENTERS = {}, OUT = {};
const ORDER = ["home", "body", "wealth", "craft", "connection"];
ORDER.forEach((id, i) => {
  const a = (-90 + 72 * i) * Math.PI / 180;
  CENTERS[id] = { x: CX + PENT * Math.cos(a), y: CY + PENT * Math.sin(a) };
  const off = Math.sin(a) > 0.5 ? 172 : 150;
  OUT[id] = { x: CX + (PENT + off) * Math.cos(a), y: CY + (PENT + off) * Math.sin(a) + (Math.sin(a) < -0.5 ? 0 : 6) };
});
const R0 = 44, R1 = 145, T_END = 2050;
export function place(model) {
  const pos = {};
  const byDom = {};
  for (const g of model.goals) (byDom[g.domain] ||= []).push(g);
  for (const [id, list] of Object.entries(byDom)) {
    const c = CENTERS[id] || { x: CX, y: CY };
    const out = Math.atan2(c.y - CY, c.x - CX);              // spread the fan toward the outside of the pentagon first
    list.sort((a, b) => a.t - b.t);
    const pts = list.map((g, i) => {
      const f = Math.min(1, Math.max(0, (g.t - model.todayT) / (T_END - model.todayT)));
      const r = R0 + (R1 - R0) * Math.pow(f, 0.55);
      const a = out + (i * GOLDEN) % (2 * Math.PI);
      return { g, r, a, x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) };
    });
    // push overlapping stars apart, keeping each near its radius from the core
    for (let it = 0; it < 90; it++) {
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
        const A = pts[i], B = pts[j], dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy) || 0.01, min = 34;
        if (d < min) { const k = (min - d) / 2 / d; A.x -= dx * k; A.y -= dy * k; B.x += dx * k; B.y += dy * k; }
      }
      for (const P of pts) { const dx = P.x - c.x, dy = P.y - c.y, d = Math.hypot(dx, dy) || 0.01, t = Math.min(R1 + 10, Math.max(R0 - 8, d)); P.x = c.x + dx / d * (d + (t - d) * 0.3); P.y = c.y + dy / d * (d + (t - d) * 0.3); }
    }
    for (const P of pts) pos[P.g.id] = { x: P.x, y: P.y };
  }
  return pos;
}
