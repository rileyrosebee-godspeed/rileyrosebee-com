// Five seeded states for the verdict sentence, plus the "why here" line against the geometry. Run: node tests/verdict.test.mjs
import assert from "node:assert/strict";
import { verdictFor } from "../goals/verdict.js";
import { whyHere, timeRadius, decimalYear } from "../goals/flower-geometry.js";
const T = "2026-12-06", g = (id, name, due, o = {}) => ({ id, name, due, status: "live", progress: 10, tier: 0, domain: "craft", bridge: null, ...o });
const BAN = /getting started|fresh start|journey|welcome back|keep it up|great|awesome|congrat|!/i;
const cases = {
  none: [], dueSoon: [g("a", "Finish the draft", "2027-01-15"), g("b", "Far goal", "2030-01-01")],
  overdue: [g("a", "Late one", "2026-11-20"), g("b", "Later one", "2027-02-01")],
  allOnTrack: [g("a", "Far one", "2028-06-30"), g("b", "Farther", "2031-06-30", { tier: 1 })],
  allParked: [g("a", "Parked", "2027-01-15", { status: "parked" }), g("b", "Parked too", "2026-11-01", { status: "parked" })],
};
const out = Object.fromEntries(Object.entries(cases).map(([k, v]) => [k, verdictFor(v, T)]));
assert.equal(out.none, ""); assert.equal(out.allParked, "");
assert.equal(out.dueSoon, "Next up: Finish the draft, due Jan 15, 2027.");
assert.equal(out.overdue, "Late one was due Nov 20, 2026. Move it or finish it.");
assert.equal(out.allOnTrack, "Next up: Far one, due Jun 30, 2028.");
for (const v of Object.values(out)) { assert.ok(!BAN.test(v), v); assert.ok(!v.includes(String.fromCharCode(8212))); }
// why-here: every line must agree with the radius the layout uses
const labels = { wealth: "Wealth", craft: "Craft", body: "Vitality", connection: "Connection", home: "Home", contribution: "Contribution" };
const order = ["wealth", "craft", "body", "connection", "home", "contribution"], L = (id) => labels[id];
assert.equal(whyHere(g("x", "x", "2030-12-20", { bridge: "wealth" }), L, order, T), "Craft area. Due Dec 2030, so two rings out. Bridges Wealth.");
assert.equal(whyHere(g("x", "x", "2027-10-01", { domain: "contribution", bridge: "craft" }), L, order, T), "Contribution area. Due Oct 2027, so one ring out. Bridges Craft, which is not next door, so a dotted line reaches it.");
assert.match(whyHere(g("x", "x", "2026-11-01"), L, order, T), /Past due Nov 2026, so it sits at the center\./);
assert.match(whyHere(g("x", "x", "2049-01-01"), L, order, T), /near the outer edge/);
console.log("verdict and why-here tests passed", out);
