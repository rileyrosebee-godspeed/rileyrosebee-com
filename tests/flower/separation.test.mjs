// Seeds never overlap: real-shaped dataset (anonymised copy, path in REAL_SHAPE) and 60 synthetic goals.
import fs from "node:fs";
import { flowerGeometry } from "../../goals/flower-geometry.js";
import { placeGoals, separate } from "../../goals/lattice.js";
const order = ["wealth", "craft", "connection", "home", "body", "contribution"];
let fail = 0; const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fail++; };
function run(name, goals) {
  for (const R of [90, 140, 250]) {
    const geo = flowerGeometry(R); const pos = placeGoals(goals, geo, order); const near = separate(pos, R);
    const m = Math.min(...Object.values(near)), core = R * 0.05;
    ok(m >= R * 0.22, `${name} R=${R}: ${Object.keys(pos).length} seeds, closest ${(m / R).toFixed(2)}R (>= 0.22R)`);
    ok(Object.values(pos).every((p) => Math.hypot(p.x, p.y) <= 3 * R * 0.97 + 1e-6), `${name} R=${R}: all inside the ring`);
  }
}
if (process.env.REAL_SHAPE) run("real", JSON.parse(fs.readFileSync(process.env.REAL_SHAPE, "utf8")));
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const syn = Array.from({ length: 60 }, (_, i) => ({ id: "s" + i, domain: order[Math.floor(rnd() * 6)], bridge: rnd() < 0.2 ? order[Math.floor(rnd() * 6)] : null, due: `${2026 + Math.floor(rnd() * 5)}-0${1 + Math.floor(rnd() * 9)}-15`, tier: Math.floor(rnd() * 3), status: "live" }));
run("synthetic60", syn);
process.exit(fail ? 1 : 0);
