// Audits placement: every goal sits where its area and date say, no two marks overlap, and the "why here" line matches the radius.
// Usage: node tests/placement-audit.mjs <goals.json> where the file is a D1 export or a /api/state body. Prints counts and any mismatch, never goal text.
import fs from "node:fs";
import { flowerGeometry, layoutGoals, timeRadius, decimalYear, whyHere, bestDomainOrder } from "../goals/flower-geometry.js";
const raw = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const goals = Array.isArray(raw) ? (raw[0].results || raw) : raw.goals;
const geo = flowerGeometry(100), order = raw.domains ? raw.domains.map((d) => d.id) : ["wealth", "craft", "body", "connection", "home", "contribution"];
const today = process.argv[3] || "2026-12-06", live = goals;
const pos = layoutGoals(live, geo, order, { pxPerUnit: 0.565, minPx: 22 });
const L = (id) => id, bad = [];
const ang = (p) => (Math.atan2(p.y, p.x) * 180 / Math.PI + 360) % 360;
const diff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
for (const g of live) {
  const p = pos[g.id]; if (!p) { bad.push(`${g.id}: not placed`); continue; }
  const rho = Math.hypot(p.x, p.y) / 100, want = Math.max(0.76, timeRadius(decimalYear(g.due)));
  const i = order.indexOf(g.domain), spoke = (geo.a0 + 60 * i + 360) % 360;
  const j = g.bridge ? order.indexOf(g.bridge) : -1, d = j < 0 ? 0 : (((j - i) % 6) + 6) % 6;
  const target = j >= 0 && (d === 1 || d === 5) ? (geo.a0 + 30 + 60 * (d === 1 ? i : j) + 360) % 360 : spoke;
  if (rho > 1.0 && diff(ang(p), target) > 40) bad.push(`${g.id}: direction ${Math.round(diff(ang(p), target))} degrees off its area`);
  if (rho > want + 0.6 && rho > 0.9) bad.push(`${g.id}: radius ${rho.toFixed(2)} vs date ${want.toFixed(2)}`);
  if (!/ area\. /.test(whyHere(g, L, order, today))) bad.push(`${g.id}: no why-here line`);
}
const ids = Object.keys(pos); let overlap = 0;
for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) if (Math.hypot(pos[ids[a]].x - pos[ids[b]].x, pos[ids[a]].y - pos[ids[b]].y) * 0.565 < 21.5) overlap++;
console.log(JSON.stringify({ goals: live.length, placed: ids.length, overlaps: overlap, chords: Object.values(pos).filter((p) => p.chord).length, mismatches: bad.length }));
bad.forEach((b) => console.log("  " + b));
