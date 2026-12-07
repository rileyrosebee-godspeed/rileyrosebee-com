// Growth: time-lapse flower driven by snapshots, and the compounding curve. Hand-written SVG.
import { h, addDays, daysBetween, shortDate, reducedMotion } from "./util.js?v=2";
import { createFlower, svg } from "./flower.js?v=17";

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
  const flower = createFlower(figure, { prefix: "g-", domains: S.domains, interactive: false, labelText: "Goal flower over time", centerLabel: S.name ? S.name.split(" ")[0] : "" });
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

const shown = { practices: true, wins: true, grat: false, wibg: false };

function gratitudeStreak(S) {
  const days = new Set(S.gratitudes.map((g) => g.day));
  let d = days.has(S.today) ? S.today : addDays(S.today, -1), n = 0;
  while (days.has(d)) { n++; d = addDays(d, -1); }
  return n;
}

function curve(S, ctx) {
  const wrap = h("div", { class: "curve" });
  draw(wrap, S, ctx);
  return wrap;
}

function draw(wrap, S, ctx) {
  wrap.replaceChildren(h("h3", { class: "sub" }, "The compounding curve"));
  const done = S.checkins.filter((c) => c.done);
  const grat = S.gratitudes;
  const allDays = [...S.checkins.map((c) => c.day), ...grat.map((g) => g.day), ...S.wibg.map((w) => w.day), ...S.wins.map((w) => w.day)].sort();
  const firstDay = allDays.length ? allDays[0] : S.today;
  const N = Math.max(0, daysBetween(firstDay, S.today));
  const bucket = (days) => { const a = new Array(N + 1).fill(0); for (const d of days) { const i = daysBetween(firstDay, d); if (i >= 0 && i <= N) a[i]++; } return a; };
  const cum = (a) => { const out = []; a.reduce((s, v, i) => (out[i] = s + v), 0); return out; };
  const perDay = bucket(done.map((c) => c.day));
  const series = [
    { key: "practices", label: "Practices", dash: null, w: 2.5, cap: "butt", cum: cum(perDay), total: done.length },
    { key: "wins", label: "Wins", dash: "5 4", w: 1.8, cap: "butt", cum: cum(bucket(S.wins.map((w) => w.day))), total: S.wins.length },
    { key: "grat", label: "Gratitude", dash: "0.1 4", w: 2.2, cap: "round", cum: cum(bucket(grat.map((g) => g.day))), total: grat.length },
    { key: "wibg", label: "Wouldn't it be great", dash: "9 3 2 3", w: 1.8, cap: "butt", cum: cum(bucket(S.wibg.map((w) => w.day))), total: S.wibg.length },
  ];
  const early = perDay.slice(0, 14).reduce((a, b) => a + b, 0) / 14;

  const chips = h("div", { class: "chips series", role: "group", "aria-label": "Lines to show" }, series.map((s) => {
    const sw = svg("svg", { viewBox: "0 0 30 10", width: 30, height: 10, "aria-hidden": "true", class: "lg" });
    sw.append(svg("line", { x1: 1, x2: 29, y1: 5, y2: 5, stroke: "currentColor", "stroke-width": s.w, "stroke-dasharray": s.dash, "stroke-linecap": s.cap }));
    const b = h("button", { type: "button", class: "chip" + (shown[s.key] ? " on" : ""), "aria-pressed": String(shown[s.key]) }, sw, `${s.label} `, h("strong", {}, String(s.total)));
    b.addEventListener("click", () => { shown[s.key] = !shown[s.key]; draw(wrap, S, ctx); wrap.querySelector(`[data-k="${s.key}"]`)?.focus(); });
    b.dataset.k = s.key;
    return b;
  }));
  wrap.append(chips);

  // goal done ticks: first snapshot day each goal is done
  const ticks = [];
  const snaps = S.snapshots.slice().sort((a, b) => (a.day < b.day ? -1 : 1));
  const seen = new Set();
  for (const sn of snaps) for (const [id, e] of Object.entries(sn.data)) {
    if (e.status === "done" && !seen.has(id)) { seen.add(id); const g = S.goals.find((x) => x.id === id); if (g && sn.day >= firstDay) ticks.push({ day: sn.day, name: g.name }); }
  }

  const W = 760, H = 330, L = 44, R = 16, T = 18, B = 40;
  const pw = W - L - R, ph = H - T - B;
  const vis = series.filter((s) => shown[s.key]);
  const yMax = niceMax(Math.max(1, ...vis.map((s) => s.cum[N] || 0), shown.practices ? early * N : 0));
  const xs = (i) => L + (N === 0 ? 0 : (i / N) * pw);
  const ys = (v) => T + ph - (v / yMax) * ph;
  const root = svg("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart", role: "img", "aria-label": "Cumulative counts over time" });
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
    root.append(svg("line", { x1: x, x2: x, y1: T + ph, y2: T + ph + 4, stroke: "currentColor", "stroke-width": 1 }));
  }
  const xl = svg("text", { x: L + pw / 2, y: H - 2, "text-anchor": "middle", class: "axis" }); xl.textContent = "Weeks"; root.append(xl);
  root.append(svg("line", { x1: L, x2: W - R, y1: T + ph, y2: T + ph, stroke: "currentColor", "stroke-width": 1 }));
  root.append(svg("line", { x1: L, x2: L, y1: T, y2: T + ph, stroke: "currentColor", "stroke-width": 1 }));
  if (N > 0) {
    if (shown.practices) root.append(svg("line", { x1: xs(0), y1: ys(0), x2: xs(N), y2: ys(early * N), stroke: "#9a9a9a", "stroke-width": 1, class: "ref" }));
    const path = (arr) => arr.map((v, i) => `${i ? "L" : "M"}${xs(i).toFixed(1)} ${ys(v).toFixed(1)}`).join(" ");
    for (const s of vis.slice().reverse()) root.append(svg("path", { d: path(s.cum), fill: "none", stroke: "currentColor", "stroke-width": s.w, "stroke-dasharray": s.dash, "stroke-linecap": s.cap, "stroke-linejoin": "round" }));
  }
  root.append(svg("circle", { cx: xs(0), cy: ys(0), r: 4, fill: "none", stroke: "currentColor", "stroke-width": 2 }));
  const tip = svg("text", { x: L + 8, y: T + 12, class: "tip" });
  root.append(tip);
  for (const t of ticks) {
    const i = Math.min(N, Math.max(0, daysBetween(firstDay, t.day)));
    const x = xs(i);
    const g = svg("g", { class: "tick", tabindex: 0, role: "img", "aria-label": `${t.name}, done ${shortDate(t.day)}` });
    g.append(svg("rect", { x: x - 6, y: T, width: 12, height: ph, fill: "transparent" }));
    g.append(svg("line", { x1: x, x2: x, y1: T, y2: T + ph, stroke: "currentColor", "stroke-width": 1, "stroke-dasharray": "1 3" }));
    const show = () => { tip.textContent = `Done: ${t.name}`; };
    g.addEventListener("pointerenter", show); g.addEventListener("focus", show);
    g.addEventListener("pointerleave", () => { tip.textContent = ""; }); g.addEventListener("blur", () => { tip.textContent = ""; });
    root.append(g);
  }
  wrap.append(h("div", { class: "chart-frame" }, root));
  if (N === 0) wrap.append(h("p", { class: "muted center" }, "Small days. Big curve. The first day is today."));
  wrap.append(h("p", { class: "legend" }, h("span", { class: "key gray" }), " Steady pace from the first 14 days  ", h("span", { class: "key dots" }), " Goal done"));
  const stats = [
    ["Practices done", done.length], ["Wins", S.wins.length],
    ["Current streak", `${ctx.streak.current} ${ctx.streak.current === 1 ? "day" : "days"}`],
    ["Goals done", S.goals.filter((g) => g.status === "done").length],
    ["Gratitude streak", `${gratitudeStreak(S)} ${gratitudeStreak(S) === 1 ? "day" : "days"}`],
    ["Gratitude entries", grat.length],
  ];
  wrap.append(h("dl", { class: "stats" }, stats.map(([k, v]) => h("div", {}, h("dt", {}, k), h("dd", {}, String(v))))));
}

// Pace against the straight line from the first 14 days (the same line the compounding curve draws).
// Returns { pct, actual, expected } where pct is positive when ahead. null when there is not enough history.
export function paceStat(S, domainId = null) {
  const prac = domainId ? new Set(S.practices.filter((p) => p.domain === domainId).map((p) => p.id)) : null;
  const done = S.checkins.filter((c) => c.done && (!prac || prac.has(c.practice_id)));
  if (!done.length) return null;
  const allDays = [...S.checkins.map((c) => c.day), ...S.gratitudes.map((g) => g.day), ...S.wibg.map((w) => w.day), ...S.wins.map((w) => w.day)].sort();
  const firstDay = allDays[0];
  const N = daysBetween(firstDay, S.today);
  if (N < 21) return null;
  const early = done.filter((c) => daysBetween(firstDay, c.day) < 14).length / 14;
  const expected = early * N;
  if (expected <= 0) return null;
  return { pct: Math.round(((done.length - expected) / expected) * 100), actual: done.length, expected: Math.round(expected) };
}
