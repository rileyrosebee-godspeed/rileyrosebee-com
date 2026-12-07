// Snapping rules: nothing closer than a minimum, everything inside the outer ring, sectors respected, due radius monotonic within an area.
import { flowerGeometry } from "../../goals/flower-geometry.js";
import { placeGoals, latticeNodes } from "../../goals/lattice.js";
let bad = 0; const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) bad++; };
const geo = flowerGeometry(100), order = ["wealth", "craft", "body", "connection", "home", "contribution"];
const nodes = latticeNodes(geo); ok(nodes.length >= 30, `lattice has ${nodes.length} nodes`);
// a dense, adversarial set: 12 goals in one area, 5 in another, some bridges
const goals = [];
const dues = ["2026-12-31", "2027-01-01", "2027-03-31", "2027-06-01", "2027-12-20", "2028-01-01", "2028-06-01", "2029-01-01", "2030-01-01", "2033-09-03", "2040-01-01", "2050-01-01"];
dues.forEach((d, i) => goals.push({ id: "c" + i, name: "x", domain: "craft", due: d, tier: i % 3, status: "live" }));
dues.slice(0, 7).forEach((d, i) => goals.push({ id: "w" + i, name: "x", domain: "wealth", due: d, tier: 1, status: "live" }));
dues.slice(0, 5).forEach((d, i) => goals.push({ id: "b" + i, name: "x", domain: "body", due: d, tier: 1, status: "live", bridge: i % 2 ? "connection" : "craft" }));
dues.slice(0, 4).forEach((d, i) => goals.push({ id: "h" + i, name: "x", domain: "home", due: d, tier: 2, status: "live" }));
const pts = placeGoals(goals, geo, order), ids = Object.keys(pts);
ok(ids.length === goals.length, "every goal is placed");
let minD = Infinity; for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) minD = Math.min(minD, Math.hypot(pts[ids[i]].x - pts[ids[j]].x, pts[ids[i]].y - pts[ids[j]].y));
ok(minD >= 18, `closest pair is ${minD.toFixed(1)} units apart (need 18 at R=100)`);
ok(ids.every((id) => Math.hypot(pts[id].x, pts[id].y) <= 300), "every goal is inside the outer ring");
ok(ids.every((id) => Math.hypot(pts[id].x, pts[id].y) >= 55), "every goal clears the hub");
const ang = (p) => (Math.atan2(p.y, p.x) * 180) / Math.PI, dd = (a, b) => Math.abs((((a - b) % 360) + 540) % 360 - 180);
const inSector = goals.filter((g) => !g.bridge).every((g) => dd(ang(pts[g.id]), -90 + 60 * order.indexOf(g.domain)) <= 42);
ok(inSector, "plain goals stay in their area's sector");
// monotonic: later due never sits nearer the centre by more than one lattice step (0.5R) than an earlier goal in the same area
let mono = true; for (const dom of ["craft", "wealth"]) { const l = goals.filter((g) => g.domain === dom).sort((a, b) => (a.due < b.due ? -1 : 1)); for (let i = 1; i < l.length; i++) if (Math.hypot(pts[l[i].id].x, pts[l[i].id].y) + 50 < Math.hypot(pts[l[i - 1].id].x, pts[l[i - 1].id].y)) mono = false; }
ok(mono, "due date radius is monotonic within an area (within one lattice step)");
process.exit(bad ? 1 : 0);
