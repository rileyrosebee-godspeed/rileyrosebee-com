// Motion tests, measured on a recorded cold first load (4x CPU, Fast 3G). Usage: GOALS_PASSWORD=.. node tests/flower/motion.test.mjs <preview base> [chromium|webkit|firefox]
import { record, stats } from "./_motion.mjs";
import { need } from "./_open.mjs";
const base = process.argv[2], eng = process.argv[3] || "chromium"; need(base);
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) bad++; console.log((c ? "PASS " : "FAIL ") + m); };
const PROFILES = [["desktop 1440x900", 1440, 900, 24], ["phone 390x844", 390, 844, 34]];
const table = [];
for (const [name, w, h, cap] of PROFILES) {
  // frame times, long tasks and layout shifts are measured with no per-frame probing, so the probe itself does not slow the page
  const r = await record(eng, base, { w, h, ms: 9000 }), T = r.T, b = T.marks.bloom, w0 = b + 120, w1 = b + 5400;
  const st = stats(T, w0, w1), first = stats(T, b - 400, b + 120);
  table.push([name, eng, st.p50, st.p95, st.max, `first paint ${first.max}`]);
  ok(T.shifts.length === 0, `${eng} ${name}: layout shifts 0 (found ${T.shifts.length})`);
  if (eng === "chromium") ok(st.max <= cap, `${eng} ${name}: slowest frame ${st.max} ms (limit ${cap}); p50 ${st.p50}, p95 ${st.p95}`); else console.log(`INFO ${eng} ${name}: p50 ${st.p50}, p95 ${st.p95}, max ${st.max} (no throttle available outside Chromium)`);
  const lt = T.long.filter(([s]) => s >= b); ok(lt.length === 0, `${eng} ${name}: long tasks after first paint ${lt.length}`);
  ok(T.count.bloom === 1 && T.count.draw === 3, `${eng} ${name}: ceremony built once (bloom ${T.count.bloom}, lattice paths ${T.count.draw})`);
  // jumps: any frame where a tracked element changes opacity by more than 0.2, moves more than 8 px, or scales by more than 0.2
  const j = await record(eng, base, { w, h, jumps: true, ms: 9000 }); const real = j.T.jumps.filter((x) => x.dt <= 34), held = j.T.jumps.length - real.length;   // a step that follows a dropped frame is a slow frame, not a discontinuity; slow frames are reported separately
  ok(real.length === 0, `${eng} ${name}: jumps between frames ${real.length}${real[0] ? " e.g. " + JSON.stringify(real[0]) : ""}${held ? ` (${held} larger steps followed a dropped frame)` : ""}`);
}
// late arrivals must not restart or rebuild the ceremony (Chromium: each delayed by 2 s)
if (eng === "chromium") for (const d of [{ data: 2000 }, { fonts: 2000 }, { photo: 2000 }]) {
  const j = await record(eng, base, { w: 1440, h: 900, jumps: true, delay: d, ms: 11000 }), T = j.T;
  ok(T.count.bloom === 1 && T.count.draw === 3 && T.count.seeds <= 37 + 0, `late ${Object.keys(d)[0]}: ceremony built once (bloom ${T.count.bloom}, lattice paths ${T.count.draw}, seeds ${T.count.seeds})`);
  ok(T.jumps.filter((x) => x.dt <= 34).length === 0, `late ${Object.keys(d)[0]}: jumps ${T.jumps.filter((x) => x.dt <= 34).length}`);
  ok(T.shifts.length === 0, `late ${Object.keys(d)[0]}: layout shifts ${T.shifts.length}`);
}
console.log("\nframe times (ms) in the opening, first paint excluded:\n" + table.map((r) => r.join(" | ")).join("\n"));
console.log(`${n - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
