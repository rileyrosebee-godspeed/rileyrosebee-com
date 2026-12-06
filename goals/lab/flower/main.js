// Evolved Flower: the current flower with a hub that means something, time scrub, domain numbers,
// a starved-area cue, tap to detail, and a legend. Uses the real flower module unchanged.
import { createFlower, CX, CY, svg } from "../../flower.js?v=3";
import { loadModel } from "../lib/model.js";
import { makePoster, download } from "./poster.js";
import { h, frame, scrubber, chips, detailSheet, textList, domainKey, legendRow, announce } from "../lib/ui.js";

const model = await loadModel();
const root = document.getElementById("root");
const { stage, controls, legend, fallback } = frame(root, { title: "Evolved Flower", kicker: "Where I am headed, with a heart.", model });
let focus = null, idx = model.days.length - 1;
const sheet = detailSheet(model, { getGoals: () => model.goalsAt(idx) });
const flower = createFlower(stage, { prefix: "lf-", domains: model.domains, interactive: true, onOpen: (id) => sheet.open(id), labelText: "Goal flower" });
const sv = flower.root;

// Hub: overall progress ring plus number. The name stays, small, above.
const hub = svg("g", { class: "hub" });
const R = 52, C = 2 * Math.PI * R;
const track = svg("circle", { cx: CX, cy: CY, r: R, fill: "none", stroke: "#e6e1d8", "stroke-width": 6 });
const arc = svg("circle", { cx: CX, cy: CY, r: R, fill: "none", stroke: "#8E4EC6", "stroke-width": 6, "stroke-linecap": "round", transform: `rotate(-90 ${CX} ${CY})` });
const pct = svg("text", { x: CX, y: CY + 22, "text-anchor": "middle", class: "hub-pct" });
const sub = svg("text", { x: CX, y: CY + 34, "text-anchor": "middle", class: "hub-sub" }); sub.textContent = "OVERALL";
hub.append(track, arc, pct, sub);
sv.append(hub);
const nameEl = sv.querySelector(".center-label"); if (nameEl) { nameEl.textContent = model.name.split(" ")[0]; nameEl.setAttribute("y", CY - 2); }
// Today marker: a quiet pulse at the innermost ring (nearest due date).
const today = svg("circle", { cx: CX, cy: CY, r: 66, class: "today-ring pulse", "aria-hidden": "true" });
sv.insertBefore(today, sv.querySelector(".hub"));

// Per-domain numbers sit under each label; a dashed marker flags the area with the weakest recent rhythm.
const nums = svg("g"); sv.append(nums);
function domainNumbers(goals) {
  nums.replaceChildren();
  const rh = model.domains.map((d) => ({ d, r: model.rhythm(d.id, model.days[idx], 14) }));
  const have = rh.filter((x) => x.r !== null);
  const weakest = have.length ? have.reduce((a, b) => (b.r < a.r ? b : a)) : null;
  sv.querySelectorAll(".petal-label").forEach((t) => {
    const d = model.dById[t.dataset.domain]; if (!d) return;
    const x = Number(t.getAttribute("x")), y = Number(t.dataset.ly) + (t.querySelector("tspan") ? 34 : 24);
    const n = svg("text", { x, y, "text-anchor": t.getAttribute("text-anchor"), class: "dom-pct", fill: d.dark });
    const a = Math.round(model.domainAvg(goals, d.id));
    n.textContent = `${a}%${weakest && weakest.d.id === d.id ? "  needs water" : ""}`;
    nums.append(n);
  });
}
function draw(first) {
  const goals = model.goalsAt(idx);
  const ov = Math.round(model.overall(goals));
  arc.setAttribute("stroke-dasharray", `${(C * ov / 100).toFixed(1)} ${C.toFixed(1)}`);
  pct.textContent = `${ov}%`;
  if (first) flower.setInstant(true);
  flower.update(goals, { yearLimit: 2050, focusDomain: focus, todayIso: model.today });
  domainNumbers(goals);
  if (first) requestAnimationFrame(() => flower.setInstant(false));
  fallbackSet(goals);
}
let fb;
function fallbackSet(goals) { const n = textList(model, goals, (id, el) => sheet.open(id, el)); fallback.replaceChildren(n); }
const sc = scrubber(model, { onChange: (i, user) => { idx = i; draw(false); if (user) announce(`Overall ${Math.round(model.overall(model.goalsAt(i)))} percent`); } });
// On phones the whole flower is small, so focusing an area also crops the view to that petal.
const FULL = "0 0 680 640";
function crop(id) {
  if (!id || innerWidth > 700) return sv.setAttribute("viewBox", FULL);
  const i = model.domains.findIndex((d) => d.id === id), a = (-90 + 72 * i) * Math.PI / 180;
  const cx = CX + 170 * Math.cos(a), cy = CY + 170 * Math.sin(a);
  sv.setAttribute("viewBox", `${(cx - 200).toFixed(0)} ${(cy - 190).toFixed(0)} 400 380`);
}
controls.append(sc.el, chips(model, (id) => { focus = id; flower.setView({ focusDomain: id }); crop(id); }));
legend.append(domainKey(model), legendRow([
  "Distance from the center is time: nearer is sooner.",
  "Ring around a dot: progress. Check: done. Dotted ring: marked for review.",
  "Purple ring in the heart: overall progress.",
  "Color inside a petal: that area's average. The number is exact.",
]), h("p", { class: "lab-note" }, "\"Needs water\" marks the area with the lowest practice rhythm over the last two weeks. It is a nudge, not a grade."));
const posterBtn = h("button", { type: "button", class: "btn small" }, "Save year in bloom poster");
posterBtn.addEventListener("click", async () => { posterBtn.disabled = true; try { download(await makePoster(model, model.goalsAt(idx)), "year-in-bloom.png"); } finally { posterBtn.disabled = false; } });
controls.append(posterBtn);
draw(true);
