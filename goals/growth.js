// Growth: time-lapse flower driven by snapshots, and the compounding curve. Hand-written SVG.
import { h, addDays, daysBetween, shortDate, reducedMotion } from "./util.js";
import { createFlower, svg } from "./flower.js";

export function renderGrowth(host, S, ctx) {
  host.replaceChildren();
  const stopTimers = [];
  host._cleanup?.();
  host._cleanup = () => stopTimers.forEach((f) => f());
  host.append(timelapse(S, ctx, stopTimers), curve(S, ctx));
}

function stateAt(snaps, day) {
  let cur = null;
  for (const s of snaps) { if (s.day <= day) cur = s; else break; }
  return cur;
}

function timelapse(S, ctx, stopTimers) {
  const wrap = h("div", { class: "lapse" });
  const snaps = S.snapshots.slice().sort((a, b) => (a.day < b.day ? -1 : 1));
  const first = snaps.length ? snaps[0].day : S.today;
  const total = Math.max(0, daysBetween(first, S.today));
  const figure = h("div", { class: "flower-wrap lapse-flower" });
  const flower = createFlower(figure, { prefix: "g-", domains: S.domains, interactive: false, labelText: "Goal flower over time" });
  const dateOut = h("output", { class: "lapse-date", "aria-live": "off" });
  const range = h("input", { type: "range", min: 0, max: total, step: 1, value: total, "aria-label": "Date", id: "lapse-range" });
  const play = h("button", { type: "button", class: "btn", "aria-pressed": "false" }, "Play");
  const speedBtns = [1, 2, 4].map((s) => h("button", { type: "button", class: "btn small" + (s === 1 ? " on" : ""), "aria-pressed": s === 1 ? "true" : "false", "data-speed": s }, `${s}x`));
  let speed = 1, timer = null;

  function draw(i) {
    const day = addDays(first, i);
    const snap = stateAt(snaps, day);
    const goals = S.goals.map((g) => {
      const e = snap && snap.data[g.id];
      return e ? { ...g, progress: e.progress, status: e.status, visible: true } : { ...g, progress: 0, status: "live", visible: false };
    });
    flower.update(goals, { yearLimit: 2050, todayIso: day });
    dateOut.textContent = shortDate(day);
    range.setAttribute("aria-valuetext", shortDate(day));
    range.value = i;
  }
  function stop() { if (timer) clearInterval(timer); timer = null; play.textContent = "Play"; play.setAttribute("aria-pressed", "false"); flower.setInstant(false); }
  stopTimers.push(stop);
  function start() {
    if (Number(range.value) >= total) draw(0);
    flower.setInstant(true);
    play.textContent = "Pause"; play.setAttribute("aria-pressed", "true");
    timer = setInterval(() => {
      const next = Number(range.value) + 1;
      if (next > total) { stop(); return; }
      draw(next);
    }, 80 / speed);
  }
  const restart = () => { if (timer) { clearInterval(timer); timer = null; start(); } };
  play.addEventListener("click", () => (timer ? stop() : start()));
  range.addEventListener("input", () => { if (timer) stop(); draw(Number(range.value)); });
  speedBtns.forEach((b) => b.addEventListener("click", () => {
    speed = Number(b.dataset.speed);
    speedBtns.forEach((x) => { const on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-pressed", String(on)); });
    restart();
  }));

  const controls = h("div", { class: "lapse-controls" });
  const rm = reducedMotion();
  if (total > 0) controls.append(...(rm ? [] : [play, h("span", { class: "speeds", role: "group", "aria-label": "Speed" }, speedBtns)]), range, dateOut);
  else controls.append(dateOut);
  wrap.append(h("h3", { class: "sub" }, "The flower over time"), figure, controls);
  if (total === 0) wrap.append(h("p", { class: "muted" }, "History starts today. Come back and press play."));
  else if (rm) wrap.append(h("p", { class: "muted" }, "Motion is off. Drag the slider to move through time."));
  draw(total);
  return wrap;
}

function niceMax(v) {
  if (v <= 4) return 4;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

function curve(S, ctx) {
  const wrap = h("div", { class: "curve" });
  wrap.append(h("h3", { class: "sub" }, "The compounding curve"));
  const done = S.checkins.filter((c) => c.done);
  const firstDay = done.length ? done.map((c) => c.day).sort()[0] : (S.checkins.length ? S.checkins.map((c) => c.day).sort()[0] : S.today);
  const N = Math.max(0, daysBetween(firstDay, S.today));
  const perDay = new Array(N + 1).fill(0), winDay = new Array(N + 1).fill(0);
  for (const c of done) { const i = daysBetween(firstDay, c.day); if (i >= 0 && i <= N) perDay[i]++; }
  for (const w of S.wins) { const i = daysBetween(firstDay, w.day); if (i >= 0 && i <= N) winDay[i]++; }
  const cumP = [], cumW = [];
  perDay.reduce((a, v, i) => (cumP[i] = a + v), 0);
  winDay.reduce((a, v, i) => (cumW[i] = a + v), 0);
  const early = perDay.slice(0, 14).reduce((a, b) => a + b, 0) / 14;

  // goal done ticks: first snapshot day each goal is done
  const ticks = [];
  const snaps = S.snapshots.slice().sort((a, b) => (a.day < b.day ? -1 : 1));
  const seen = new Set();
  for (const s of snaps) for (const [id, e] of Object.entries(s.data)) {
    if (e.status === "done" && !seen.has(id)) { seen.add(id); const g = S.goals.find((x) => x.id === id); if (g && s.day >= firstDay) ticks.push({ day: s.day, name: g.name }); }
  }

  const W = 760, H = 330, L = 44, R = 16, T = 18, B = 40;
  const pw = W - L - R, ph = H - T - B;
  const yMax = niceMax(Math.max(cumP[N] || 0, cumW[N] || 0, early * N, 1));
  const xs = (i) => L + (N === 0 ? 0 : (i / N) * pw);
  const ys = (v) => T + ph - (v / yMax) * ph;
  const root = svg("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart", role: "img", "aria-label": "Cumulative practices and wins over time" });
  for (let k = 0; k <= 4; k++) {
    const v = (yMax / 4) * k, y = ys(v);
    root.append(svg("line", { x1: L, x2: W - R, y1: y, y2: y, stroke: "#e3e3e3", "stroke-width": 1 }));
    const t = svg("text", { x: L - 8, y: y + 4, "text-anchor": "end", class: "axis" }); t.textContent = Number.isInteger(v) ? v : v.toFixed(1); root.append(t);
  }
  const weeks = Math.floor(N / 7);
  const stepW = weeks <= 8 ? 1 : weeks <= 20 ? 2 : weeks <= 40 ? 4 : 8;
  for (let w = 0; w <= weeks; w += stepW) {
    const x = xs(w * 7);
    const t = svg("text", { x, y: H - 18, "text-anchor": "middle", class: "axis" }); t.textContent = `${w}`; root.append(t);
    root.append(svg("line", { x1: x, x2: x, y1: T + ph, y2: T + ph + 4, stroke: "#000", "stroke-width": 1 }));
  }
  const xl = svg("text", { x: L + pw / 2, y: H - 2, "text-anchor": "middle", class: "axis" }); xl.textContent = "Weeks"; root.append(xl);
  root.append(svg("line", { x1: L, x2: W - R, y1: T + ph, y2: T + ph, stroke: "#000", "stroke-width": 1 }));
  root.append(svg("line", { x1: L, x2: L, y1: T, y2: T + ph, stroke: "#000", "stroke-width": 1 }));

  if (N > 0) {
    root.append(svg("line", { x1: xs(0), y1: ys(0), x2: xs(N), y2: ys(early * N), stroke: "#9a9a9a", "stroke-width": 1, class: "ref" }));
    const path = (arr) => arr.map((v, i) => `${i ? "L" : "M"}${xs(i).toFixed(1)} ${ys(v).toFixed(1)}`).join(" ");
    root.append(svg("path", { d: path(cumW), fill: "none", stroke: "#000", "stroke-width": 1.5, "stroke-dasharray": "5 4" }));
    root.append(svg("path", { d: path(cumP), fill: "none", stroke: "#000", "stroke-width": 2.5, "stroke-linejoin": "round" }));
  }
  // first-day marker
  root.append(svg("circle", { cx: xs(0), cy: ys(0), r: 4, fill: "#fff", stroke: "#000", "stroke-width": 2 }));
  const tip = svg("text", { x: L + 8, y: T + 12, class: "tip" });
  root.append(tip);
  for (const t of ticks) {
    const i = Math.min(N, Math.max(0, daysBetween(firstDay, t.day)));
    const x = xs(i);
    const g = svg("g", { class: "tick", tabindex: 0, role: "img", "aria-label": `${t.name}, done ${shortDate(t.day)}` });
    g.append(svg("rect", { x: x - 6, y: T, width: 12, height: ph, fill: "transparent" }));
    g.append(svg("line", { x1: x, x2: x, y1: T, y2: T + ph, stroke: "#000", "stroke-width": 1, "stroke-dasharray": "1 3" }));
    const show = () => { tip.textContent = `Done: ${t.name}`; };
    g.addEventListener("pointerenter", show); g.addEventListener("focus", show);
    g.addEventListener("pointerleave", () => { tip.textContent = ""; }); g.addEventListener("blur", () => { tip.textContent = ""; });
    root.append(g);
  }
  const frame = h("div", { class: "chart-frame" }, root);
  wrap.append(frame);
  if (N === 0) wrap.append(h("p", { class: "muted center" }, "Small days. Big curve. The first day is today."));
  wrap.append(h("p", { class: "legend" },
    h("span", { class: "key solid" }), " Practices done  ",
    h("span", { class: "key dashed" }), " Wins  ",
    h("span", { class: "key gray" }), " Steady pace from the first 14 days  ",
    h("span", { class: "key dots" }), " Goal done"));
  const stats = [
    ["Practices done", done.length], ["Wins", S.wins.length],
    ["Current streak", `${ctx.streak.current} ${ctx.streak.current === 1 ? "day" : "days"}`],
    ["Goals done", S.goals.filter((g) => g.status === "done").length],
  ];
  wrap.append(h("dl", { class: "stats" }, stats.map(([k, v]) => h("div", {}, h("dt", {}, k), h("dd", {}, String(v))))));
  return wrap;
}
