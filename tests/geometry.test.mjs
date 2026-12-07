import assert from "node:assert/strict";
import { flowerGeometry, layoutGoals, timeRadius, decimalYear, bestDomainOrder, TIME_STOPS } from "../goals/flower-geometry.js";
const R = 100, g = flowerGeometry(R), near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);
// 19 circles, all radius R
assert.equal(g.circles.length, 19);
g.circles.forEach((c) => near(c.r, R));
// ring distances and angles
const r1 = g.circles.filter((c) => c.ring === "r1"), r2a = g.circles.filter((c) => c.ring === "r2a"), r2d = g.circles.filter((c) => c.ring === "r2d");
r1.forEach((c, k) => { near(Math.hypot(c.x, c.y), R); near(((Math.atan2(c.y, c.x) * 180) / Math.PI - (g.a0 + 60 * k) + 540) % 360, 180, 1e-7); });
r2a.forEach((c) => near(Math.hypot(c.x, c.y), 2 * R));
r2d.forEach((c) => near(Math.hypot(c.x, c.y), Math.sqrt(3) * R));
// adjacent ring 1 centers are R apart
for (let k = 0; k < 6; k++) near(Math.hypot(r1[k].x - r1[(k + 1) % 6].x, r1[k].y - r1[(k + 1) % 6].y), R);
// every circle center lies on the circumference of at least one neighbor, and the nearest neighbor sits at exactly R
for (const c of g.circles) {
  const ds = g.circles.filter((o) => o !== c).map((o) => Math.hypot(o.x - c.x, o.y - c.y));
  assert.ok(ds.some((d) => Math.abs(d - R) < 1e-9), c.id);
  assert.ok(Math.min(...ds) > R - 1e-9, "nothing closer than R: " + c.id);
}
// Fruit of Life and Metatron
assert.equal(g.fruit.length, 13);
assert.equal(g.metatron.length, 13 * 12 / 2);
const ids = new Set(g.fruit.map((c) => c.id)); g.metatron.forEach((l) => assert.ok(ids.has(l.a) && ids.has(l.b)));
// lenses: center is the midpoint of the intersection points, at R cos 30 from the hub
assert.equal(g.lenses.length, 6);
g.lenses.forEach((l, k) => {
  near(Math.hypot(l.cx, l.cy), R * Math.cos(Math.PI / 6));
  for (const p of [l.p1, l.p2]) for (const c of [r1[l.between[0]], r1[l.between[1]]]) near(Math.hypot(p[0] - c.x, p[1] - c.y), R);
  near((l.p1[0] + l.p2[0]) / 2, l.cx); near((l.p1[1] + l.p2[1]) / 2, l.cy);
  near(l.longAxis, Math.sqrt(3) * R); near(l.shortAxis, R);
  near(((Math.atan2(l.cy, l.cx) * 180) / Math.PI - (g.a0 + 30 + 60 * k) + 540) % 360, 180, 1e-7);
});
// time scale: monotone, anchored
let prev = -1; for (let y = 2026; y <= 2051; y += 0.05) { const r = timeRadius(y); assert.ok(r >= prev - 1e-12); prev = r; }
for (const [y, r] of TIME_STOPS) near(timeRadius(y), r);
near(timeRadius(2060), 3.0); near(timeRadius(2000), 0.35);
// layout on a realistic set
const order = ["wealth", "craft", "connection", "home", "body", "contribution"];
const goals = [];
let n = 0;
for (const d of order) for (let k = 0; k < 7; k++) goals.push({ id: `g${n++}`, domain: d, bridge: null, due: `${2027 + (k * 3) % 24}-0${1 + (k % 9)}-15` });
goals.push({ id: "b1", domain: "craft", bridge: "wealth", due: "2028-06-01" }, { id: "b2", domain: "home", bridge: "connection", due: "2031-01-01" }, { id: "b3", domain: "wealth", bridge: "home", due: "2029-05-01" }, { id: "b4", domain: "body", bridge: "wealth", due: "2027-05-01" });
// same-date cluster
for (let k = 0; k < 4; k++) goals.push({ id: `c${k}`, domain: "craft", bridge: null, due: "2028-12-31" });
const pxPerUnit = 1.1;
const lay = layoutGoals(goals, g, order, { pxPerUnit });
const again = layoutGoals(goals, g, order, { pxPerUnit });
assert.deepEqual(lay, again);
const P = Object.values(lay);
for (const p of P) assert.ok(Math.hypot(p.x, p.y) <= g.bounding.r, "inside bounding " + p.id);
for (const p of P) if (!p.bridge) {
  const cs = [g.circles[0], g.circles[1 + p.domainIdx], g.circles[7 + p.domainIdx]];
  assert.ok(cs.some((c) => Math.hypot(p.x - c.x, p.y - c.y) <= c.r), "inside column " + p.id);
}
let minSeen = Infinity;
for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) minSeen = Math.min(minSeen, Math.hypot(P[i].x - P[j].x, P[i].y - P[j].y) * pxPerUnit);
assert.ok(minSeen >= 22 - 0.5, `min spacing ${minSeen}`);
assert.ok(lay.b3.chord && lay.b3.links.length === 1, "non-adjacent bridge keeps its mark in its own area and draws a chord to the other");
assert.ok(!lay.b1.chord, "adjacent bridge sits in the lens");
// best order: the owner's bridge tallies end up fully adjacent
const pairs = [["connection","craft"],["connection","craft"],["connection","craft"],["connection","home"],["connection","home"],["connection","home"],["connection","home"],["connection","home"],["craft","wealth"],["craft","wealth"],["craft","wealth"],["craft","wealth"],["home","body"]];
const bo = bestDomainOrder(["home", "body", "wealth", "craft", "connection", "contribution"], pairs, "wealth");
assert.equal(bo.adjacent, 13); assert.equal(bo.chords, 0); assert.equal(bo.order[0], "wealth");
console.log("geometry tests passed", { minSpacingPx: minSeen.toFixed(1), order: bo.order.join(",") });
