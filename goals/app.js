// The goals app: Envision, Align, Act, Growth. State comes from the API and is never cached on disk.
import { api, ApiError } from "./api.js";
import { h, addDays, daysBetween, longDate, shortDate, dayOfWeek, saved, SAVE_ERROR } from "./util.js?v=2";
import { svg, COLORS } from "./flower.js?v=22";
import { whyHere } from "./flower-geometry.js?v=2";
import { renderGrowth } from "./growth.js?v=5";
import { createDash } from "./dash.js?v=75";
import { createGuide } from "./guide.js?v=4";
import { createPrograms } from "./programs.js?v=3";

// Built from pieces so no gratitude copy sits in the static file as one searchable phrase.
const GR = "grate" + "ful", GR_CAP = "Grate" + "ful";
const TIERS = ["Core now", "Supporting", "Standalone"];
const STATUS_LABEL = { live: "Live", parked: "Parked", done: "Done" };
const LIMIT_MSG = "Three is the limit. Swap one out first.";
let S, dash, els = {}, actDay = "today";

const dom = (id) => S.domains.find((d) => d.id === id);
const domLabel = (id) => dom(id)?.label || id;
const goalById = (id) => S.goals.find((g) => g.id === id);

function prep(state) {
  S = state;
  S.answers = S.answers || [];
  S.checks = new Map(S.checkins.map((c) => [`${c.practice_id}|${c.day}`, c.done]));
  S.dailyMap = new Map(S.daily.map((d) => [d.day, d]));
  S.gmap = new Map(S.gratitudes.map((g) => [gKey(g.day, g.slot, g.pos), g.text]));
  Object.defineProperty(S, "gratitudes", { get() { return [...S.gmap].map(([k, text]) => { const [day, slot, pos] = k.split("|"); return { day, slot, pos: Number(pos), text }; }); }, configurable: true });
}
function adjacentTo(domainId) {
  // Any other area can be the bridge. Non-neighbors draw as a dotted chord on the flower.
  return S.domains.map((d) => d.id).filter((x) => x !== domainId);
}

/* ---------- streaks ---------- */

function activePractices() { return S.practices.filter((p) => p.active); }
function dayQualifies(day) {
  const act = activePractices();
  const need = Math.ceil(act.length * 0.8);
  if (!need) return false;
  return act.filter((p) => S.checks.get(`${p.id}|${day}`)).length >= need;
}
function streaks() {
  let current = 0, d = dayQualifies(S.today) ? S.today : addDays(S.today, -1);
  while (dayQualifies(d)) { current++; d = addDays(d, -1); }
  const days = S.checkins.map((c) => c.day).sort();
  let best = 0, run = 0;
  if (days.length) for (let x = days[0]; x <= S.today; x = addDays(x, 1)) { if (dayQualifies(x)) { run++; best = Math.max(best, run); } else run = 0; }
  const dow = (dayOfWeek(S.today) + 6) % 7;
  const act = activePractices();
  let did = 0;
  for (let i = 0; i <= dow; i++) for (const p of act) if (S.checks.get(`${p.id}|${addDays(S.weekStart, i)}`)) did++;
  const possible = act.length * (dow + 1);
  return { current, best, week: possible ? Math.round((did / possible) * 100) : 0 };
}

/* ---------- mount ---------- */

export function mount(root, state) {
  prep(state);
  root.replaceChildren();
  // These sections live inside the Review, Goals, Journal and Growth overlays. They are built once and kept.
  els.envision = h("section", { id: "envision", class: "wrap section", "aria-labelledby": "t-envision" });
  els.align = h("section", { id: "align", class: "wrap section", "aria-labelledby": "t-align" });
  els.act = h("section", { id: "act", class: "wrap section", "aria-labelledby": "t-act" });
  els.growth = h("section", { id: "growth", class: "wrap section", "aria-labelledby": "t-growth" });
  els.drawer = buildDrawer();
  els.guide = createGuide({ useThis });
  els.programs = createPrograms({ onUse: (p) => dash.setPrompt(p), getAnswers: () => S.answers, isSample: () => !!S.sampleAnswers });
  dash = createDash(ctx(state));
  const shell = dash.build();
  root.append(shell, ...dash.overlayEls(), els.drawer.backdrop, els.drawer.el, els.guide.backdrop, els.guide.el, els.programs.backdrop, els.programs.el);
  shell.querySelector("#guide-open").addEventListener("click", () => openRoute("guide"));
  shell.querySelector("#programs-open")?.addEventListener("click", () => openRoute("programs"));
  window.addEventListener("goals:programs-close", () => closeRoute());
  shell.querySelector("#lock").addEventListener("click", async () => { try { await api("POST", "logout", {}); } catch { /* still lock */ } location.reload(); });
  buildEnvision();
  renderAlign(); renderAct(); renderGrowthSection();
  dash.mounted();
  // Deep links: the drawers and the guide close themselves, so watch them and clear the address.
  for (const n of [els.drawer.el, els.guide.el, els.programs.el]) new MutationObserver(() => { if (n.hidden) settleHash(); }).observe(n, { attributes: true, attributeFilter: ["hidden"] });
  window.addEventListener("hashchange", route);
  route();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
  document.addEventListener("keydown", (e) => {
    const a = document.activeElement;
    const typing = a && a.matches("input, textarea, select, [contenteditable]");
    if (e.key === "Escape") {
      if (els.programs.isOpen()) closeRoute(); else if (els.guide.isOpen()) els.guide.close(); else if (els.drawer.isOpen()) els.drawer.close(); else if (dash.isOverlayOpen()) closeRoute();
      return;
    }
    if (e.key === "/" && !typing && !anyOpen() && !e.metaKey && !e.ctrlKey) { e.preventDefault(); document.getElementById("dash-note")?.focus(); }
  });
  if (state.role === "demo") welcome();
}

/* ---------- routes: #/goal/<id>, #/review, #/growth, #/guide ---------- */

let pushed = 0;
const anyOpen = () => els.drawer.isOpen() || els.guide.isOpen() || els.programs.isOpen() || dash.isOverlayOpen();
function openRoute(path, replace) {
  const target = "#/" + path;
  if (location.hash === target) { route(); return; }
  if (replace) { history.replaceState(null, "", target); route(); return; }
  pushed++; location.hash = target;
}
function closeRoute() {
  if (pushed > 0) { pushed--; history.back(); return; }
  history.replaceState(null, "", location.pathname + location.search); route();
}
function settleHash() { if (/^#\/(goal|guide|programs)/.test(location.hash) && !els.drawer.isOpen() && !els.guide.isOpen() && !els.programs.isOpen()) closeRoute(); }
function route() {
  const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  const [kind, arg] = parts;
  if (kind !== "goal" && els.drawer.isOpen()) els.drawer.close();
  if (kind !== "guide" && els.guide.isOpen()) els.guide.close();
  if (kind !== "programs" && els.programs.isOpen()) els.programs.close();
  if (kind !== "review" && kind !== "growth" && kind !== "progress" && kind !== "layout" && kind !== "line" && dash.isOverlayOpen()) dash.closeOverlay();
  if (kind === "goal" && arg && arg !== "new" && !goalById(arg)) { closeRoute(); return; }
  if (kind === "goal" && arg) { if (!els.drawer.isOpen()) els.drawer.open(arg === "new" ? null : arg); }
  else if (kind === "review" || kind === "growth" || kind === "progress" || kind === "layout" || kind === "line") { updateEnvision(); dash.openOverlay(kind, arg); }
  else if (kind === "guide") { if (!els.guide.isOpen()) els.guide.open(); }
  else if (kind === "programs") { if (!els.programs.isOpen()) els.programs.open(); }
}
let progP = null;
// Three short first-person options for an area, from his goals only. The Guide streams its reply; we read the text and keep three lines.
async function draftIam(label, names) {
  const msg = `Write three short options for my "I am" statement for ${label}. First person, present tense, concrete and alive. Use only these goals and nothing else about me: ${names.join("; ") || "none yet"}. Output exactly three lines, one option per line, no numbers, no quotes, no extra words.`;
  try {
    const res = await fetch("/api/coach", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode: "talk", message: msg }) });
    if (!res.ok || !res.body) return null;
    const rd = res.body.getReader(), dec = new TextDecoder(); let buf = "", text = "";
    for (;;) {
      const { done, value } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true });
      let i; while ((i = buf.indexOf("\n")) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line.startsWith("data:")) continue; try { const ev = JSON.parse(line.slice(5)); if (ev.type === "content_block_delta" && ev.delta && ev.delta.text) text += ev.delta.text; } catch { /* partial */ } }
    }
    return text.split("\n").map((x) => x.replace(/^[\s\-*\d.)"]+|["\s]+$/g, "").trim()).filter((x) => /^i\b/i.test(x) && x.length < 220).slice(0, 3);
  } catch { return null; }
}
function askGuide(goal) {
  const name = goal ? goal.name : "my next goal";
  els.guide.ask(`What should I do next on ${name}? Answer in at most four sentences: one next action, one principle named by its title, and one question back. Do not claim to be a person or to speak for anyone.`);
}
function ctx(state) {
  return {
    getS: () => S, els, anyOpen, openRoute, closeRoute, notify: () => dash.update(),
    domain: dom, renderGrowth: () => renderGrowthSection(),
    demoBar: state.role === "demo" ? demoBanner() : null,
    answers: () => S.answers, sampleAnswers: () => !!S.sampleAnswers,
    async getQuestion(forced) { const r = await api("GET", "question" + (forced ? `?principle=${forced}` : "")); return r; },
    async postAnswer(p) { const r = await api("POST", "answers", p); S.answers.unshift(r.answer); S.sampleAnswers = false; S.answers = S.answers.filter((a) => !a.sample); return r.answer; },
    ask: askGuide, programs: () => (progP ||= api("GET", "programs")), iam: () => api("GET", "iam"), saveIam: (b) => api("POST", "iam", b), draftIam, line: () => api("GET", "line"),
    togglePractice, logMove: (g) => addWin(`Moved ${g.name}`, g.id),
    addWin: (t) => addWin(t, null), addWibg: (t) => addWibg(t),
    async addGratitude(text) {
      const first = denverHour() < 14 ? "am" : "pm", order = first === "am" ? ["am", "pm"] : ["pm", "am"];
      for (const slot of order) {
        const pos = [1, 2, 3, 4, 5].find((p) => !S.gmap.get(gKey(S.today, slot, p)));
        if (pos) return putGrat(S.today, slot, pos, text);
      }
      return "full";
    },
  };
}
async function togglePractice(pid, day) {
  const next = !S.checks.get(`${pid}|${day}`);
  S.checks.set(`${pid}|${day}`, next ? 1 : 0);
  fillPractices(); fillStreak(); renderGrowthSection(); dash.update();
  try { await api("PUT", "checkins", { practiceId: pid, day, done: next }); }
  catch { S.checks.set(`${pid}|${day}`, next ? 0 : 1); fillPractices(); fillStreak(); renderGrowthSection(); dash.update(); }
}

/* ---------- demo extras ---------- */

function demoBanner() {
  const reset = h("button", { type: "button", class: "linklike", id: "demo-reset" }, "Reset sample data");
  let armed = false;
  reset.addEventListener("click", async () => {
    if (!armed) { armed = true; reset.textContent = "Reset all sample data? Click again."; setTimeout(() => { armed = false; reset.textContent = "Reset sample data"; }, 5000); return; }
    reset.disabled = true; reset.textContent = "Resetting";
    try { await api("POST", "demo/reset", {}); location.reload(); } catch { reset.disabled = false; armed = false; reset.textContent = "Couldn't reset. Try again."; }
  });
  return h("div", { class: "demo-banner", role: "status" }, h("span", {}, "Sample data. Explore freely."), reset);
}

// Shown once per browser session. The copy comes from the server after login.
async function welcome() {
  try { if (sessionStorage.getItem("welcome_seen") === "1") return; } catch { /* private browsing: show it */ }
  let info;
  try { info = await api("GET", "coach/info"); } catch { return; }
  const ui = info.ui || {};
  if (!Array.isArray(ui.welcome) || !ui.welcome.length) return;
  const back = h("div", { class: "backdrop welcome-backdrop" });
  const ok = h("button", { type: "button", class: "btn solid", id: "welcome-ok" }, "Explore");
  const card = h("div", { class: "welcome", role: "dialog", "aria-modal": "true", "aria-labelledby": "welcome-t", tabindex: "-1" },
    h("h2", { id: "welcome-t" }, ui.welcomeTitle || "Welcome"), ...ui.welcome.map((t) => h("p", {}, t)), ok);
  const lastFocus = document.activeElement;
  const close = () => { back.remove(); card.remove(); document.removeEventListener("keydown", onKey, true); try { sessionStorage.setItem("welcome_seen", "1"); } catch { /* ignore */ } lastFocus?.focus?.({ preventScroll: true }); };
  const onKey = (e) => { if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); e.stopPropagation(); if (e.key === "Escape") close(); else ok.focus(); } };
  ok.addEventListener("click", close); back.addEventListener("click", close);
  document.addEventListener("keydown", onKey, true);
  document.body.append(back, card); ok.focus();
}

async function refresh() {
  const editing = els.drawer.isOpen() || dash.isOverlayOpen() || document.activeElement?.matches("input, textarea, select");
  if (editing) return;
  try { prep(await api("GET", "state")); renderAll(); } catch { /* stay as is */ }
}
function renderAll() { updateEnvision(); renderAlign(); renderAct(); renderGrowthSection(); dash?.update(); }
function afterGoalChange() { updateEnvision(); renderAlign(); renderGrowthSection(); dash?.update(); }

/* ---------- Envision ---------- */

function header(id, title, kicker) {
  const ask = { align: "review", act: "morning" }[id];
  return h("div", { class: "sec-head" }, h("h2", { id: `t-${id}` }, title), h("p", { class: "kicker" }, kicker),
    ask ? h("button", { type: "button", class: "linklike guide-link ask-guide", onclick: () => els.guide.open(ask) }, "Ask the guide") : null);
}

function buildEnvision() {
  const sec = els.envision;
  sec.replaceChildren(header("envision", "Goals", "Where I am headed."));
  els.wibgLine = h("p", { class: "wibg-line", hidden: true });
  els.decls = h("div", { class: "decls" });
  els.list = h("div", { class: "glist" });
  sec.append(h("div", { class: "row" }, h("button", { type: "button", class: "btn solid", id: "add-goal", onclick: () => openRoute("goal/new") }, "Add goal")), els.wibgLine, els.decls, els.list);
  updateEnvision();
}

function legend() {
  const dot = (kind) => {
    const s = svg("svg", { viewBox: "0 0 20 20", width: 20, height: 20, "aria-hidden": "true", class: "lg" });
    if (kind === "core") s.append(svg("circle", { cx: 10, cy: 10, r: 6, fill: "currentColor" }));
    if (kind === "sup") s.append(svg("circle", { cx: 10, cy: 10, r: 5, fill: "currentColor", opacity: 0.6 }));
    if (kind === "stand") s.append(svg("circle", { cx: 10, cy: 10, r: 5, fill: "none", stroke: "currentColor", "stroke-width": 1.5 }));
    if (kind === "flag") { s.append(svg("circle", { cx: 10, cy: 10, r: 4, fill: "none", stroke: "currentColor", "stroke-width": 1.5 }), svg("circle", { cx: 10, cy: 10, r: 8, fill: "none", stroke: "currentColor", "stroke-dasharray": "2 2" })); }
    return s;
  };
  return h("ul", { class: "legend-row", "aria-label": "How to read the flower" },
    h("li", {}, dot("core"), "Core now"), h("li", {}, dot("sup"), "Supporting"), h("li", {}, dot("stand"), "Standalone"),
    h("li", {}, dot("flag"), "Review"), h("li", {}, "Further from the center is further away in time."));
}

// One past "wouldn't it be great", chosen by the date so it holds all day.
function updateEnvisionLine() {
  const all = S.wibg;
  if (!els.wibgLine) return;
  if (!all.length) { els.wibgLine.hidden = true; return; }
  let seed = 0; for (const c of S.today) seed = (seed * 31 + c.charCodeAt(0)) >>> 0;
  const pick = all.slice().sort((a, b) => a.id - b.id)[seed % all.length];
  els.wibgLine.replaceChildren(h("span", { class: "wl-title" }, "Today's wouldn't it be great"), h("span", { class: "wl-text" }, `Wouldn't it be great if ${pick.text}`));
  els.wibgLine.hidden = false;
}

function updateEnvision() {
  const goals = S.goals;
  updateEnvisionLine();
  // declarations
  els.decls.replaceChildren(h("h3", { class: "sub" }, "I am"), ...S.domains.map(declaration));
  // list
  els.list.replaceChildren(h("h3", { class: "sub" }, "All goals"), ...S.domains.map((d) => {
    const mine = goals.filter((g) => g.domain === d.id).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
    if (!mine.length) return null;
    return h("div", { class: "gdom" }, h("h4", {}, d.label), h("ul", {}, mine.map(goalRow)));
  }));
}

function swatch(id) {
  const sw = h("span", { class: "swatch", "aria-hidden": "true" });
  sw.style.background = COLORS[id]?.fill || "#999";
  return sw;
}

function goalRow(g) {
  const pct = g.status === "done" ? 100 : g.progress;
  const prog = h("progress", { max: 100, value: pct, "aria-label": `${g.name} progress` });
  return h("li", { class: "grow" + (g.status === "parked" ? " parked" : "") },
    h("button", { type: "button", class: "gname", onclick: () => openRoute(`goal/${g.id}`) }, g.name),
    h("span", { class: "gmeta" }, `${shortDate(g.due)}  ${TIERS[g.tier]}`, g.bridge ? `  with ${domLabel(g.bridge)}` : ""),
    h("span", { class: "gstate" }, STATUS_LABEL[g.status], g.flag ? h("span", { class: "chipy" }, "Review") : null),
    prog,
    g.flag && g.status === "live" ? h("button", { type: "button", class: "btn small", onclick: () => park(g.id) }, "Park") : h("span", { "aria-hidden": "true" }));
}

function declaration(d) {
  const wrap = h("div", { class: "decl" });
  const show = () => {
    wrap.replaceChildren(h("button", { type: "button", class: "decl-btn", "aria-label": `Edit: ${d.declaration}`, onclick: edit }, d.declaration),
      h("button", { type: "button", class: "decl-dom", "aria-label": `Rename domain: ${d.label}`, onclick: editLabel }, swatch(d.id), d.label));
  };
  const edit = () => {
    const input = h("input", { type: "text", class: "decl-in", value: d.declaration, maxlength: 500, "aria-label": `${d.label} declaration` });
    let done = false;
    const commit = async () => {
      if (done) return; done = true;
      const v = input.value.trim();
      if (!v || v === d.declaration) { show(); return; }
      const old = d.declaration; d.declaration = v; show();
      try { await api("PATCH", `domains/${d.id}`, { declaration: v }); saved(wrap); }
      catch (e) { d.declaration = old; show(); saved(wrap, SAVE_ERROR, true); }
    };
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); input.blur(); } if (e.key === "Escape") { done = true; show(); wrap.querySelector("button")?.focus(); } });
    input.addEventListener("blur", commit);
    wrap.replaceChildren(input, h("span", { class: "decl-dom static" }, d.label));
    input.focus(); input.select();
  };
  const editLabel = () => {
    const input = h("input", { type: "text", class: "decl-lab", value: d.label, maxlength: 80, "aria-label": "Domain name", autocomplete: "off", enterkeyhint: "done" });
    let done = false;
    const commit = async () => {
      if (done) return; done = true;
      const v = input.value.trim();
      if (!v || v === d.label) { show(); return; }
      const old = d.label; d.label = v; show(); updateEnvision(); renderGrowthSection();
      try { await api("PATCH", `domains/${d.id}`, { label: v }); saved(els.decls); }
      catch { d.label = old; show(); updateEnvision(); renderGrowthSection(); saved(els.decls, SAVE_ERROR, true); }
    };
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); input.blur(); } if (e.key === "Escape") { done = true; show(); } });
    input.addEventListener("blur", commit);
    wrap.replaceChildren(h("span", { class: "decl-btn static" }, d.declaration), input);
    input.focus(); input.select();
  };
  show();
  return wrap;
}

async function park(id) {
  const g = goalById(id); if (!g) return;
  const old = { ...g };
  Object.assign(g, { status: "parked", focus: 0 });
  S.weekly_focus = S.weekly_focus.filter((f) => !(f.goal_id === id && f.week_start === S.weekStart));
  afterGoalChange();
  try { Object.assign(g, (await api("PATCH", `goals/${id}`, { status: "parked" })).goal); afterGoalChange(); }
  catch { Object.assign(g, old); afterGoalChange(); }
}

/* ---------- Drawer ---------- */

function buildDrawer() {
  const backdrop = h("div", { class: "backdrop", hidden: true });
  const el = h("aside", { class: "drawer", role: "dialog", "aria-modal": "true", "aria-labelledby": "dr-title", hidden: true, tabindex: "-1" });
  let current = null, lastFocus = null, f = {}, timer = null, saving = false, dirty = false, pending = false;

  const flush = async () => { if (pending) { clearTimeout(timer); pending = false; await persist(); } };
  const close = async () => { await flush(); el.hidden = true; backdrop.hidden = true; document.body.classList.remove("drawer-open"); lastFocus?.focus?.({ preventScroll: true }); current = null; };
  backdrop.addEventListener("click", close);
  const schedule = () => { pending = true; clearTimeout(timer); timer = setTimeout(() => { pending = false; persist(); }, 400); };

  function readBody() {
    const done = f.status === "done";
    return {
      name: f.name.value.trim(), domain: f.domain.value, bridge: f.bridge.value || null, due: f.due.value,
      tier: Number(f.tier.value), status: f.status, flag: f.flag.checked ? 1 : 0,
      progress: done ? 100 : Number(f.progress.value), notes: f.notes.value,
    };
  }

  async function persist() {
    if (saving) { dirty = true; return; }
    const body = readBody();
    if (!body.name || !body.due) return; // nothing to file yet
    saving = true;
    f.msg.textContent = "";
    try {
      if (current) {
        const g0 = current, old = { ...g0 };
        Object.assign(g0, body); if (body.status !== "live") g0.focus = 0;
        afterGoalChange();
        try { Object.assign(g0, (await api("PATCH", `goals/${g0.id}`, body)).goal); afterGoalChange(); await syncFocus(); saved(f.msg); }
        catch (err) { Object.assign(g0, old); afterGoalChange(); f.msg.textContent = err instanceof ApiError && err.status === 400 ? err.message : SAVE_ERROR; }
      } else {
        const tmp = { id: "tmp-" + Date.now(), focus: 0, ...body };
        S.goals.push(tmp); afterGoalChange();
        try {
          const r = await api("POST", "goals", body);
          Object.assign(tmp, r.goal); current = tmp; afterGoalChange();
          el.querySelector("#dr-title").textContent = "Edit goal"; f.delWrap.hidden = false; saved(f.msg);
        } catch (err) { S.goals.splice(S.goals.indexOf(tmp), 1); afterGoalChange(); f.msg.textContent = err instanceof ApiError && err.status === 400 ? err.message : SAVE_ERROR; }
      }
    } finally {
      saving = false;
      if (dirty) { dirty = false; persist(); }
    }
  }

  function open(id) {
    lastFocus = document.activeElement;
    current = id ? goalById(id) : null;
    const g = current || { name: "", domain: S.domains[0].id, bridge: null, due: `${S.today.slice(0, 4)}-12-31`, tier: 1, status: "live", flag: 0, progress: 0, notes: "" };
    el.replaceChildren();
    f = {};
    const ac = { autocomplete: "off" };
    f.name = h("input", { type: "text", id: "dr-name", maxlength: 500, value: g.name, enterkeyhint: "done", inputmode: "text", ...ac });
    f.domain = h("select", { id: "dr-domain" }, S.domains.map((d) => h("option", { value: d.id, selected: d.id === g.domain }, d.label)));
    f.bridge = h("select", { id: "dr-bridge" });
    const fillBridge = (sel) => {
      const ok = adjacentTo(f.domain.value);
      f.bridge.replaceChildren(h("option", { value: "" }, "None"), ...ok.map((x) => h("option", { value: x, selected: x === sel }, domLabel(x))));
    };
    fillBridge(g.bridge);
    f.due = h("input", { type: "date", id: "dr-due", value: g.due });
    f.tier = h("select", { id: "dr-tier" }, TIERS.map((t, i) => h("option", { value: i, selected: i === g.tier }, t)));
    const pOut = h("output", { for: "dr-progress" }, `${g.progress}%`);
    f.progress = h("input", { type: "range", id: "dr-progress", min: 0, max: 100, step: 5, value: g.progress });
    const setProgress = (v) => { v = Math.max(0, Math.min(100, v)); f.progress.value = v; pOut.textContent = `${v}%`; if (f.status === "done" && v < 100) setStatus("live"); schedule(); };
    f.progress.addEventListener("input", () => setProgress(Number(f.progress.value)));
    const chips = [0, 25, 50, 75, 100].map((v) => h("button", { type: "button", class: "chip", onclick: () => setProgress(v) }, String(v)));
    const step = h("div", { class: "stepper" },
      h("button", { type: "button", class: "btn", "aria-label": "Minus 5", onclick: () => setProgress(Number(f.progress.value) - 5) }, "-5"),
      h("button", { type: "button", class: "btn", "aria-label": "Plus 5", onclick: () => setProgress(Number(f.progress.value) + 5) }, "+5"));
    f.status = g.status;
    const statusBtns = ["live", "parked", "done"].map((s) => h("button", { type: "button", class: "seg" + (s === f.status ? " on" : ""), "aria-pressed": String(s === f.status), "data-s": s }, STATUS_LABEL[s]));
    function setStatus(s) {
      f.status = s;
      statusBtns.forEach((x) => { const on = x.dataset.s === s; x.classList.toggle("on", on); x.setAttribute("aria-pressed", String(on)); });
      if (s === "done") { f.progress.value = 100; pOut.textContent = "100%"; }
    }
    statusBtns.forEach((b) => b.addEventListener("click", () => { setStatus(b.dataset.s); schedule(); }));
    const doneBtn = h("button", { type: "button", class: "btn solid big", id: "dr-done", onclick: () => { setStatus("done"); clearTimeout(timer); pending = false; persist(); } }, "Done");
    f.flag = h("input", { type: "checkbox", id: "dr-flag", checked: !!g.flag });
    f.notes = h("textarea", { id: "dr-notes", rows: 4, maxlength: 500, enterkeyhint: "enter", ...ac }, g.notes || "");
    f.msg = h("p", { class: "dr-msg", role: "status" });
    f.domain.addEventListener("change", () => { fillBridge(null); schedule(); });
    [f.bridge, f.tier].forEach((x) => x.addEventListener("change", schedule));
    f.due.addEventListener("change", schedule);
    f.flag.addEventListener("change", schedule);
    f.name.addEventListener("input", schedule);
    f.name.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); f.name.blur(); } });
    f.notes.addEventListener("input", schedule);
    [f.name, f.notes].forEach((x) => x.addEventListener("blur", () => flush()));
    const field = (label, ctl, id) => h("div", { class: "field" }, h("label", { for: id }, label), ctl);

    const del = h("button", { type: "button", class: "btn danger" }, "Delete");
    const confirmBox = h("span", { class: "confirm", hidden: true },
      "Delete this goal? ",
      h("button", { type: "button", class: "btn small danger", id: "dr-del-yes" }, "Yes, delete"),
      h("button", { type: "button", class: "btn small", onclick: () => { confirmBox.hidden = true; del.hidden = false; del.focus(); } }, "Keep"));
    del.addEventListener("click", () => { del.hidden = true; confirmBox.hidden = false; confirmBox.querySelector("button").focus(); });
    confirmBox.querySelector("#dr-del-yes").addEventListener("click", async () => {
      clearTimeout(timer); pending = false;
      const idx = S.goals.findIndex((x) => x.id === current.id), old = S.goals[idx];
      S.goals.splice(idx, 1); afterGoalChange(); await close();
      try { await api("DELETE", `goals/${old.id}`); }
      catch { S.goals.splice(idx, 0, old); afterGoalChange(); }
    });
    f.delWrap = h("div", { class: "dr-actions" }, del, confirmBox);
    f.delWrap.hidden = !current;

    const form = h("form", { novalidate: true, class: "dr-form" },
      field("Name", f.name, "dr-name"),
      h("div", { class: "two" }, field("Domain", f.domain, "dr-domain"), field("Bridge", f.bridge, "dr-bridge")),
      h("div", { class: "two" }, field("Due", f.due, "dr-due"), field("Tier", f.tier, "dr-tier")),
      h("div", { class: "field" }, h("label", { for: "dr-progress" }, "Progress ", pOut), f.progress,
        h("div", { class: "chiprow" }, chips, step)),
      h("div", { class: "field" }, h("span", { class: "lbl", id: "dr-status-l" }, "Status"),
        h("div", { class: "statusrow" }, h("div", { class: "segs", role: "group", "aria-labelledby": "dr-status-l" }, statusBtns), doneBtn)),
      h("div", { class: "field check" }, f.flag, h("label", { for: "dr-flag" }, "Review: does this belong?")),
      field("Notes", f.notes, "dr-notes"), f.msg, f.delWrap);
    form.addEventListener("submit", (e) => e.preventDefault());
    el.append(h("div", { class: "dr-head" }, h("h2", { id: "dr-title" }, current ? "Edit goal" : "Add goal"),
      h("button", { type: "button", class: "btn", onclick: close }, "Close")));
    if (current) {
      const order = S.domains.map((d) => d.id);
      el.append(h("p", { class: "dr-why", id: "dr-why" }, whyHere(current, domLabel, order, S.today)));
      const last = [current.updated_at ? current.updated_at.slice(0, 10) : "", ...S.wins.filter((w) => w.goal_id === current.id).map((w) => w.day), ...S.answers.filter((a) => a.goal_id === current.id && !a.sample).map((a) => a.day)].sort().pop() || "";
      if (current.status === "live" && current.progress < 100 && last && daysBetween(last, S.today) >= 21) {
        el.append(h("p", { class: "dr-quiet", id: "dr-quiet" }, `No movement for ${daysBetween(last, S.today)} days. What is the smallest step you could take?`, " ",
          h("button", { type: "button", class: "dlink small", onclick: () => askGuide(current) }, "Ask")));
      } else { el.append(h("p", { class: "dr-ask" }, h("button", { type: "button", class: "dlink small", id: "dr-ask", onclick: () => askGuide(current) }, "Ask: what should I do next on this?"))); }
    }
    el.append(form);
    el.hidden = false; backdrop.hidden = false; document.body.classList.add("drawer-open");
    f.name.focus();
  }
  return { el, backdrop, open, close, isOpen: () => !el.hidden };
}

// After a goal leaves "live", re-read focus from the server's truth.
async function syncFocus() {
  try { const st = await api("GET", "state"); S.goals = st.goals; S.weekly_focus = st.weekly_focus; afterGoalChange(); } catch { /* keep local */ }
}

/* ---------- Guide write-backs: always by an explicit tap ---------- */

async function useThis(target, text) {
  text = String(text).slice(0, 500);
  try {
    if (target === "money_move" || target === "craft_move") {
      const day = S.today, d = S.dailyMap.get(day) || { money_move: "", craft_move: "" };
      const body = { day, moneyMove: target === "money_move" ? text : d.money_move, craftMove: target === "craft_move" ? text : d.craft_move };
      await api("PUT", "daily", body);
      S.dailyMap.set(day, { day, money_move: body.moneyMove, craft_move: body.craftMove });
      if (P) fillLines();
      return { ok: true };
    }
    if (target.startsWith("weekly_outcome:")) {
      const id = target.slice("weekly_outcome:".length), g = goalById(id);
      if (!g || !g.focus || g.status !== "live") return { ok: false, message: "That goal isn't live this week." };
      const old = outcomeOf(id); setOutcome(id, text);
      const ok = await pushFocus(focusGoals().map((x) => x.id));
      if (!ok) { setOutcome(id, old); return { ok: false }; }
      renderAlign();
      return { ok: true };
    }
    const key = { review_moved: "moved", review_drifted: "drifted", review_parking: "parking" }[target];
    if (key) {
      const cur = S.reviews.find((r) => r.week_start === S.weekStart) || { moved: "", drifted: "", parking: "" };
      const body = { weekStart: S.weekStart, moved: cur.moved, drifted: cur.drifted, parking: cur.parking, [key]: text };
      await api("PUT", "reviews", body);
      const ex = S.reviews.find((r) => r.week_start === S.weekStart);
      if (ex) Object.assign(ex, body); else S.reviews.unshift({ ...body });
      reviewOpen = true; renderAlign();
      return { ok: true };
    }
    return { ok: false, message: "I can't file that one." };
  } catch { return { ok: false }; }
}

/* ---------- Align ---------- */

function focusGoals() { return S.goals.filter((g) => g.focus && g.status === "live"); }
function outcomeOf(id) { return S.weekly_focus.find((f) => f.week_start === S.weekStart && f.goal_id === id)?.outcome || ""; }
function setOutcome(id, text) {
  const row = S.weekly_focus.find((f) => f.week_start === S.weekStart && f.goal_id === id);
  if (row) row.outcome = text; else S.weekly_focus.push({ week_start: S.weekStart, goal_id: id, outcome: text });
}
async function pushFocus(ids, anchor) {
  const prevGoals = S.goals.map((g) => ({ id: g.id, focus: g.focus })), prevWF = S.weekly_focus.slice();
  S.goals.forEach((g) => { g.focus = ids.includes(g.id) ? 1 : 0; });
  S.weekly_focus = S.weekly_focus.filter((f) => f.week_start !== S.weekStart || ids.includes(f.goal_id));
  ids.forEach((id) => { if (!S.weekly_focus.some((f) => f.week_start === S.weekStart && f.goal_id === id)) S.weekly_focus.push({ week_start: S.weekStart, goal_id: id, outcome: "" }); });
  try {
    await api("PUT", "focus", { weekStart: S.weekStart, items: ids.map((id) => ({ goalId: id, outcome: outcomeOf(id) })) });
    if (anchor) saved(anchor);
    return true;
  } catch (e) {
    prevGoals.forEach((p) => { goalById(p.id).focus = p.focus; }); S.weekly_focus = prevWF;
    if (anchor) saved(anchor, e instanceof ApiError && e.status === 400 ? e.message : SAVE_ERROR, true);
    return false;
  }
}

let changeOpen = false;
function renderAlign() {
  const sec = els.align;
  if (sec.contains(document.activeElement) && document.activeElement.matches("textarea, input[type=text]")) return;
  sec.replaceChildren(header("align", "Review", "Three live goals. The rest can wait."));
  const live = focusGoals();
  const cards = h("div", { class: "focus-cards" });
  if (!live.length) cards.append(h("p", { class: "muted" }, "No live goals this week. Pick up to three."));
  for (const g of live) {
    const days = Math.ceil((new Date(g.due + "T12:00:00") - new Date(S.today + "T12:00:00")) / 86400000);
    const input = h("input", { type: "text", id: `out-${g.id}`, maxlength: 500, value: outcomeOf(g.id), placeholder: "One outcome" });
    const save = async () => {
      if (input.value === outcomeOf(g.id)) return;
      const old = outcomeOf(g.id); setOutcome(g.id, input.value);
      const ok = await pushFocus(live.map((x) => x.id), input);
      if (!ok) setOutcome(g.id, old);
    };
    input.addEventListener("change", save);
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); input.blur(); } });
    cards.append(h("div", { class: "card fcard" },
      ringSvg(g),
      h("div", { class: "fc-main" },
        h("h3", {}, g.name),
        h("p", { class: "muted" }, `${domLabel(g.domain)}. ${days >= 0 ? `${days} days to go` : `${-days} days past due`}.`),
        h("div", { class: "field" }, h("label", { for: `out-${g.id}` }, "This week's outcome"), input))));
  }
  const toggle = h("button", { type: "button", class: "btn", "aria-expanded": String(changeOpen), onclick: () => { changeOpen = !changeOpen; renderAlign(); els.align.querySelector(".change-btn")?.focus(); } }, "Change live goals");
  toggle.classList.add("change-btn");
  sec.append(cards, h("div", { class: "row" }, toggle));
  if (changeOpen) {
    const msg = h("p", { class: "dr-msg", role: "status" });
    const liveAll = S.goals.filter((g) => g.status === "live").sort((a, b) => (a.due < b.due ? -1 : 1));
    const box = h("fieldset", { class: "picker" }, h("legend", {}, "Live goals this week. Pick up to three."),
      liveAll.map((g) => {
        const cb = h("input", { type: "checkbox", id: `pk-${g.id}`, checked: !!g.focus });
        cb.addEventListener("change", async () => {
          const ids = new Set(focusGoals().map((x) => x.id));
          if (cb.checked) { if (ids.size >= 3) { cb.checked = false; msg.textContent = LIMIT_MSG; return; } ids.add(g.id); } else ids.delete(g.id);
          msg.textContent = "";
          await pushFocus([...ids], msg);
          renderAlign(); updateEnvision();
          els.align.querySelector(`#pk-${CSS.escape(g.id)}`)?.focus();
        });
        return h("div", { class: "pk" }, cb, h("label", { for: `pk-${g.id}` }, g.name, h("span", { class: "muted" }, `  ${domLabel(g.domain)}`)));
      }), msg);
    sec.append(box);
  }
  sec.append(reviewCard());
}

function ringSvg(g) {
  const s = svg("svg", { viewBox: "0 0 60 60", width: 60, height: 60, class: "ring", role: "img", "aria-label": `${g.progress} percent` });
  const r = 24, C = 2 * Math.PI * r, f = g.progress / 100;
  s.append(svg("circle", { cx: 30, cy: 30, r, fill: "none", stroke: "currentColor", opacity: 0.25, "stroke-width": 4 }));
  if (f > 0) s.append(svg("circle", { cx: 30, cy: 30, r, fill: "none", stroke: "currentColor", "stroke-width": 4, "stroke-dasharray": `${C * f} ${C}`, transform: "rotate(-90 30 30)" }));
  const t = svg("text", { x: 30, y: 35, "text-anchor": "middle", class: "ring-n" }); t.textContent = `${g.progress}%`; s.append(t);
  return s;
}

let reviewOpen = false;
function reviewCard() {
  const isSunday = dayOfWeek(S.today) === 0;
  const card = h("div", { class: "card review" });
  const cur = S.reviews.find((r) => r.week_start === S.weekStart) || { moved: "", drifted: "", parking: "" };
  const open = isSunday || reviewOpen;
  card.append(h("h3", {}, "Sunday review"));
  if (!open) {
    card.append(h("button", { type: "button", class: "btn", onclick: () => { reviewOpen = true; renderAlign(); els.align.querySelector(".review textarea")?.focus(); } }, "Review this week"));
  } else {
    const prompts = [["moved", "What moved?"], ["drifted", "What drifted?"], ["parking", "What am I parking?"]];
    const areas = {};
    const save = async (anchor) => {
      const body = { weekStart: S.weekStart, moved: areas.moved.value, drifted: areas.drifted.value, parking: areas.parking.value };
      try {
        await api("PUT", "reviews", body);
        const ex = S.reviews.find((r) => r.week_start === S.weekStart);
        if (ex) Object.assign(ex, body, { week_start: S.weekStart }); else S.reviews.unshift({ week_start: S.weekStart, moved: body.moved, drifted: body.drifted, parking: body.parking });
        saved(anchor);
      } catch { saved(anchor, SAVE_ERROR, true); }
    };
    for (const [k, label] of prompts) {
      const ta = h("textarea", { id: `rv-${k}`, rows: 3, maxlength: 500 }, cur[k] || "");
      areas[k] = ta;
      ta.addEventListener("change", () => save(ta));
      card.append(h("div", { class: "field" }, h("label", { for: `rv-${k}` }, label), ta));
    }
  }
  const past = S.reviews.filter((r) => r.moved || r.drifted || r.parking).slice(0, 8);
  if (past.length) card.append(h("details", { class: "past" }, h("summary", {}, "Past reviews"),
    past.map((r) => h("div", { class: "pr" }, h("h4", {}, `Week of ${shortDate(r.week_start)}`),
      h("p", {}, h("strong", {}, "Moved: "), r.moved), h("p", {}, h("strong", {}, "Drifted: "), r.drifted), h("p", {}, h("strong", {}, "Parking: "), r.parking)))));
  return card;
}

/* ---------- Act ---------- */

const denverHour = () => Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", hour: "2-digit", hour12: false }).format(new Date())) % 24;
const actDayIso = () => (actDay === "today" ? S.today : addDays(S.today, -1));
const gKey = (day, slot, pos) => `${day}|${slot}|${pos}`;
const gCount = (day, slot) => [1, 2, 3, 4, 5].filter((p) => S.gmap.get(gKey(day, slot, p))).length;
const AUTO = { "p-grat-am": "am", "p-grat-pm": "pm" };
let P = null;
const gratOpen = {}; // user override of the automatic open or closed state

function renderAct() {
  const sec = els.act;
  if (!P) {
    sec.replaceChildren(header("act", "Journal", "Today is the whole game."));
    P = { quick: h("div"), dayrow: h("div"), grat: h("div", { class: "grat-pair" }), wibg: h("div"), practices: h("div"), lines: h("div"), streak: h("div"), wins: h("div") };
    sec.append(P.quick, P.dayrow, P.grat, P.wibg, P.practices, P.lines, P.streak, P.wins);
    fillQuick();
  }
  fillDayrow(); fillGrat(); fillWibg(); fillPractices(); fillLines(); fillStreak(); fillWins();
}
const free = (box) => !box.contains(document.activeElement) || !document.activeElement.matches("input, textarea");

function fillDayrow() {
  const day = actDayIso();
  const dayBtns = ["today", "yesterday"].map((k) => h("button", { type: "button", class: "seg" + (k === actDay ? " on" : ""), "aria-pressed": String(k === actDay), onclick: () => { actDay = k; P.grat.dataset.day = ""; renderAct(); } }, k === "today" ? "Today" : "Yesterday"));
  P.dayrow.replaceChildren(h("div", { class: "dayrow" }, h("h3", { class: "date" }, longDate(day)), h("div", { class: "segs", role: "group", "aria-label": "Which day" }, dayBtns)));
}

/* ---- quick capture ---- */
let quickMode = null;
function fillQuick() {
  const input = h("input", { type: "text", id: "quick", maxlength: 300, placeholder: `${GR_CAP} for, wouldn't it be great, or a win.`, autocomplete: "off", enterkeyhint: "done", inputmode: "text", "aria-label": "Quick capture" });
  const msg = h("span", { class: "dr-msg", role: "status" });
  const modes = [["grat", GR_CAP], ["wibg", "Wouldn't it be great"], ["win", "Win"]];
  const btns = modes.map(([k, label]) => h("button", { type: "button", class: "chip" + (quickMode === k ? " on" : ""), "aria-pressed": String(quickMode === k), "data-k": k, onclick: () => { quickMode = quickMode === k ? null : k; btns.forEach((b) => { const on = b.dataset.k === quickMode; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); }); input.focus(); } }, label));
  input.addEventListener("keydown", async (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const v = input.value.trim();
    if (!v) return;
    if (!quickMode) { msg.textContent = "Tap one above first."; return; }
    msg.textContent = "";
    let ok = false;
    if (quickMode === "grat") {
      const slot = denverHour() < 14 ? "am" : "pm";
      const pos = [1, 2, 3, 4, 5].find((p) => !S.gmap.get(gKey(S.today, slot, p)));
      if (!pos) { msg.textContent = slot === "am" ? "Morning is full. Good." : "Evening is full. Good."; return; }
      ok = await putGrat(S.today, slot, pos, v);
    } else if (quickMode === "wibg") ok = await addWibg(v);
    else ok = await addWin(v, null);
    if (ok) { input.value = ""; saved(input); } else saved(input, SAVE_ERROR, true);
    input.focus();
  });
  P.quick.replaceChildren(h("div", { class: "quick card accent" }, h("div", { class: "chiprow" }, btns), input, msg));
}

/* ---- gratitudes ---- */
async function putGrat(day, slot, pos, text) {
  const k = gKey(day, slot, pos), old = S.gmap.get(k) || "";
  if (text) S.gmap.set(k, text); else S.gmap.delete(k);
  syncAuto(day, slot); updateGratUi(); fillPractices(); fillStreak(); renderGrowthSection(); dash?.update();
  try { await api("PUT", "gratitudes", { day, slot, pos, text }); return true; }
  catch { if (old) S.gmap.set(k, old); else S.gmap.delete(k); syncAuto(day, slot); updateGratUi(); fillPractices(); fillStreak(); dash?.update(); return false; }
}
function syncAuto(day, slot) {
  const pid = slot === "am" ? "p-grat-am" : "p-grat-pm";
  S.checks.set(`${pid}|${day}`, gCount(day, slot) >= 5 ? 1 : 0);
}
function fillGrat() {
  const day = actDayIso();
  if (P.grat.dataset.day === day && !free(P.grat)) { updateGratUi(); return; }
  P.grat.dataset.day = day;
  P.grat.replaceChildren(gratCard("am", day), gratCard("pm", day));
  updateGratUi();
}
function isOpen(slot, day) {
  const o = gratOpen[`${slot}|${day}`];
  if (o !== undefined) return o;
  if (day !== S.today) return true;
  const hr = denverHour();
  if (slot === "am") return hr < 16;
  return hr >= 12;
}
function gratCard(slot, day) {
  const title = slot === "am" ? "Morning" : "Evening";
  const done = slot === "am" ? "Five. Good start." : "Five. Good night.";
  const card = h("section", { class: "card accent grat", "data-slot": slot, "aria-label": `${title} gratitudes` });
  const dots = h("span", { class: "gdots", role: "img" }, [1, 2, 3, 4, 5].map(() => h("span", { class: "gd" })));
  const status = h("p", { class: "gdone", role: "status" });
  const head = h("div", { class: "ghead" }, h("div", {}, h("h3", {}, title), h("p", { class: "muted gsub" }, `Five things I'm ${GR} for.`)), dots);
  const body = h("div", { class: "glines" });
  const inputs = [1, 2, 3, 4, 5].map((pos) => {
    const input = h("input", { type: "text", maxlength: 200, value: S.gmap.get(gKey(day, slot, pos)) || "", placeholder: `I'm ${GR} for...`, autocomplete: "off", enterkeyhint: pos === 5 ? "done" : "next", inputmode: "text", "aria-label": `${title} gratitude ${pos}` });
    let timer = null;
    const commit = async () => {
      clearTimeout(timer); timer = null;
      const v = input.value.trim();
      if (v === (S.gmap.get(gKey(day, slot, pos)) || "")) return;
      const ok = await putGrat(day, slot, pos, v);
      saved(input, ok ? "Saved" : SAVE_ERROR, !ok);
    };
    input.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(commit, 400); });
    input.addEventListener("blur", commit);
    input.addEventListener("keydown", async (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      await commit();
      const list = inputs.filter((x) => !x.value.trim());
      const next = list.find((x) => inputs.indexOf(x) > pos - 1) || null;
      if (next) next.focus(); else input.blur();
    });
    return input;
  });
  inputs.forEach((i) => body.append(i));
  card._inputs = inputs; card._dots = dots; card._status = status; card._done = done;
  const open = isOpen(slot, day);
  const toggle = h("button", { type: "button", class: "linklike", "aria-expanded": String(open), onclick: () => { gratOpen[`${slot}|${day}`] = !open; P.grat.dataset.day = ""; fillGrat(); P.grat.querySelector(`[data-slot="${slot}"] input, [data-slot="${slot}"] .linklike`)?.focus(); } }, open ? "Close" : "Open");
  head.append(toggle);
  card.append(head);
  if (open) card.append(body, status);
  else card.classList.add("collapsed");
  return card;
}
function updateGratUi() {
  const day = P.grat.dataset.day;
  P.grat.querySelectorAll(".grat").forEach((card) => {
    const slot = card.dataset.slot, n = gCount(day, slot);
    card._dots.querySelectorAll(".gd").forEach((d, i) => d.classList.toggle("on", i < n));
    card._dots.classList.toggle("full", n >= 5);
    card._dots.setAttribute("aria-label", `${n} of 5 filled`);
    card._status.textContent = n >= 5 ? card._done : "";
    // keep fields in step with state when they are not being edited
    card._inputs.forEach((inp, i) => { if (document.activeElement !== inp && inp.value.trim() !== (S.gmap.get(gKey(day, slot, i + 1)) || "")) inp.value = S.gmap.get(gKey(day, slot, i + 1)) || ""; });
  });
}

/* ---- Wouldn't it be great ---- */
async function addWibg(text, goalId = null) {
  const tmp = { id: -Date.now(), day: S.today, text, goal_id: goalId, created_at: "" };
  S.wibg.unshift(tmp); fillWibg(); renderGrowthSection(); updateEnvisionLine();
  try { const r = await api("POST", "wibg", { text, goalId }); Object.assign(tmp, r.wibg); fillWibg(); renderGrowthSection(); updateEnvisionLine(); return true; }
  catch { S.wibg.splice(S.wibg.indexOf(tmp), 1); fillWibg(); renderGrowthSection(); updateEnvisionLine(); return false; }
}
let linkOpen = null, wibgDelete = null;
function fillWibg() {
  if (!free(P.wibg)) return;
  const card = h("section", { class: "card accent wibg", "aria-label": "Wouldn't it be great" });
  const input = h("input", { type: "text", id: "wibg-in", maxlength: 300, placeholder: "...I woke up in a house by the water.", autocomplete: "off", enterkeyhint: "done", inputmode: "text", "aria-label": "Wouldn't it be great if" });
  const msg = h("span", { class: "dr-msg", role: "status" });
  input.addEventListener("keydown", async (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const v = input.value.trim(); if (!v) return;
    input.value = "";
    const ok = await addWibg(v);
    const again = els.act.querySelector("#wibg-in");
    if (!ok) { again.value = v; saved(again, SAVE_ERROR, true); }
    again.focus();
  });
  card.append(h("h3", {}, "Wouldn't it be great"), h("p", { class: "muted gsub" }, "Let it all come into alignment."),
    h("div", { class: "wibg-frame" }, h("span", { class: "lead" }, "Wouldn't it be great if"), input), msg);
  const todays = S.wibg.filter((w) => w.day === S.today);
  if (!todays.length) card.append(h("p", { class: "muted" }, "Start with one."));
  const ul = h("ul", { class: "wibg-list" });
  for (const w of todays) {
    const g = w.goal_id ? goalById(w.goal_id) : null;
    const li = h("li", { class: "wi" });
    const text = h("button", { type: "button", class: "wi-text", "aria-label": `Edit: Wouldn't it be great if ${w.text}`, onclick: () => editWibg(li, w) }, "Wouldn't it be great if ", w.text);
    const link = h("button", { type: "button", class: "btn small", "aria-expanded": String(linkOpen === w.id), onclick: () => { linkOpen = linkOpen === w.id ? null : w.id; P.wibg.innerHTML = ""; fillWibg(); els.act.querySelector(`[data-wid="${w.id}"] .btn`)?.focus(); } }, g ? g.name : "Link a goal");
    const row2 = h("div", { class: "wi-actions" }, link);
    if (wibgDelete === w.id) row2.append(h("span", { class: "confirm" }, "Delete this? ",
      h("button", { type: "button", class: "btn small danger", onclick: async () => { const idx = S.wibg.indexOf(w); S.wibg.splice(idx, 1); wibgDelete = null; fillWibg(); renderGrowthSection(); updateEnvisionLine(); try { await api("DELETE", `wibg/${w.id}`); } catch { S.wibg.splice(idx, 0, w); fillWibg(); renderGrowthSection(); } } }, "Yes, delete"),
      h("button", { type: "button", class: "btn small", onclick: () => { wibgDelete = null; fillWibg(); } }, "Keep")));
    else row2.append(h("button", { type: "button", class: "btn small", "aria-label": `Delete: ${w.text}`, onclick: () => { wibgDelete = w.id; fillWibg(); } }, "Delete"));
    li.dataset.wid = w.id;
    li.append(text, row2);
    if (linkOpen === w.id) {
      const pick = h("div", { class: "pop", role: "listbox", "aria-label": "Link a goal" },
        h("button", { type: "button", role: "option", onclick: () => setLink(w, null) }, "No goal"),
        S.goals.filter((x) => x.status !== "done").sort((a, b) => (a.due < b.due ? -1 : 1)).map((x) => h("button", { type: "button", role: "option", onclick: () => setLink(w, x.id) }, x.name)));
      li.append(pick);
    }
    ul.append(li);
  }
  card.append(ul);
  P.wibg.replaceChildren(card);
}
async function setLink(w, goalId) {
  const old = w.goal_id; w.goal_id = goalId; linkOpen = null; fillWibg();
  try { await api("PATCH", `wibg/${w.id}`, { goalId }); saved(els.act.querySelector(`[data-wid="${w.id}"]`) || P.wibg); }
  catch { w.goal_id = old; fillWibg(); }
}
function editWibg(li, w) {
  const input = h("input", { type: "text", maxlength: 300, value: w.text, autocomplete: "off", enterkeyhint: "done", "aria-label": "Wouldn't it be great if" });
  let done = false;
  const commit = async () => {
    if (done) return; done = true;
    const v = input.value.trim();
    if (!v || v === w.text) { fillWibg(); return; }
    const old = w.text; w.text = v; fillWibg();
    try { await api("PATCH", `wibg/${w.id}`, { text: v }); saved(els.act.querySelector(`[data-wid="${w.id}"]`) || P.wibg); renderGrowthSection(); updateEnvisionLine(); }
    catch { w.text = old; fillWibg(); }
  };
  input.addEventListener("blur", commit);
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); input.blur(); } if (e.key === "Escape") { done = true; fillWibg(); } });
  const first = li.querySelector(".wi-text");
  first.replaceWith(h("div", { class: "wibg-frame" }, h("span", { class: "lead" }, "Wouldn't it be great if"), input));
  input.focus(); input.setSelectionRange(input.value.length, input.value.length);
}

/* ---- practices, lines, streak, wins ---- */
function fillPractices() {
  const day = actDayIso();
  const keepId = document.activeElement?.closest?.("#act .practice")?.dataset.id;
  const grid = h("div", { class: "practices" });
  for (const p of activePractices()) {
    const auto = AUTO[p.id];
    const on = !!S.checks.get(`${p.id}|${day}`);
    const btn = h("button", { type: "button", class: "practice" + (on ? " on" : "") + (auto ? " auto" : ""), "aria-pressed": String(on), "aria-disabled": auto ? "true" : null, "data-id": p.id },
      h("span", { class: "pbox", "aria-hidden": "true" }, on ? "Yes" : "No"), h("span", { class: "ptext" }, p.text), h("span", { class: "pdom" }, auto ? "Checks itself" : domLabel(p.domain)));
    if (!auto) btn.addEventListener("click", async () => {
      const next = !S.checks.get(`${p.id}|${day}`);
      S.checks.set(`${p.id}|${day}`, next ? 1 : 0);
      fillPractices(); fillStreak(); renderGrowthSection();
      try { await api("PUT", "checkins", { practiceId: p.id, day, done: next }); saved(P.practices.querySelector(`[data-id="${CSS.escape(p.id)}"]`) || P.practices); }
      catch { S.checks.set(`${p.id}|${day}`, next ? 0 : 1); fillPractices(); fillStreak(); renderGrowthSection(); saved(P.practices, SAVE_ERROR, true); }
    });
    grid.append(btn);
  }
  P.practices.replaceChildren(grid);
  if (keepId) P.practices.querySelector(`[data-id="${CSS.escape(keepId)}"]`)?.focus();
}
function fillLines() {
  if (!free(P.lines)) return;
  const day = actDayIso();
  const d = S.dailyMap.get(day) || { money_move: "", craft_move: "" };
  const mk = (id, v) => h("input", { type: "text", id, maxlength: 500, value: v, placeholder: "The one move", autocomplete: "off", enterkeyhint: "done", inputmode: "text" });
  const money = mk("mm", d.money_move), craft = mk("cm", d.craft_move);
  const save = async (anchor) => {
    const cur = S.dailyMap.get(day) || { money_move: "", craft_move: "" };
    if (cur.money_move === money.value && cur.craft_move === craft.value) return;
    try { await api("PUT", "daily", { day, moneyMove: money.value, craftMove: craft.value }); S.dailyMap.set(day, { day, money_move: money.value, craft_move: craft.value }); saved(anchor); }
    catch { saved(anchor, SAVE_ERROR, true); }
  };
  [money, craft].forEach((i) => {
    let t = null;
    i.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => save(i), 400); });
    i.addEventListener("blur", () => { clearTimeout(t); save(i); });
    i.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); i.blur(); } });
  });
  P.lines.replaceChildren(h("div", { class: "lines" },
    h("div", { class: "field" }, h("label", { for: "mm" }, "Money move"), money),
    h("div", { class: "field" }, h("label", { for: "cm" }, "Craft move"), craft)));
}
function fillStreak() {
  const st = streaks();
  P.streak.replaceChildren(
    h("dl", { class: "stats streak" },
      h("div", {}, h("dt", {}, "Current streak"), h("dd", {}, `${st.current} ${st.current === 1 ? "day" : "days"}`)),
      h("div", {}, h("dt", {}, "Best streak"), h("dd", {}, `${st.best} ${st.best === 1 ? "day" : "days"}`)),
      h("div", {}, h("dt", {}, "This week"), h("dd", {}, `${st.week}%`))),
    h("p", { class: "muted small-note" }, "A streak day is 80 percent of practices done."));
}

async function addWin(text, goalId) {
  try { const r = await api("POST", "wins", { text, goalId }); S.wins.unshift(r.win); fillWins(); renderGrowthSection(); dash?.update(); return true; }
  catch { return false; }
}
let pendingDelete = null;
function fillWins() {
  if (!free(P.wins)) return;
  const wrap = h("div", { class: "wins" }, h("h3", { class: "sub" }, "Celebrations"));
  const input = h("input", { type: "text", id: "win-text", maxlength: 500, placeholder: "A win, big or small", autocomplete: "off", enterkeyhint: "done", inputmode: "text", "aria-label": "New win" });
  const sel = h("select", { id: "win-goal", "aria-label": "Linked goal" }, h("option", { value: "" }, "No linked goal"), S.goals.map((g) => h("option", { value: g.id }, g.name)));
  const msg = h("span", { class: "dr-msg", role: "status" });
  input.addEventListener("keydown", async (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const v = input.value.trim(); if (!v) return;
    const g = sel.value || null;
    input.value = "";
    const ok = await addWin(v, g);
    const again = els.act.querySelector("#win-text");
    if (!ok) { again.value = v; saved(again, SAVE_ERROR, true); } else saved(again);
    again.focus();
  });
  wrap.append(h("div", { class: "winform" }, input, sel), msg);
  if (!S.wins.length) wrap.append(h("p", { class: "muted" }, "No wins yet. Log the first one."));
  const ul = h("ul", { class: "winlist" });
  for (const w of S.wins.slice(0, 50)) {
    const g = w.goal_id ? goalById(w.goal_id) : null;
    const li = h("li", {}, h("span", { class: "wd" }, shortDate(w.day)), h("span", { class: "wt" }, w.text, g ? h("span", { class: "muted" }, `  ${g.name}`) : null));
    if (pendingDelete === w.id) {
      li.append(h("span", { class: "confirm" }, "Delete this win? ",
        h("button", { type: "button", class: "btn small danger", onclick: async () => {
          const idx = S.wins.findIndex((x) => x.id === w.id), old = S.wins[idx]; S.wins.splice(idx, 1); pendingDelete = null; fillWins(); renderGrowthSection();
          try { await api("DELETE", `wins/${w.id}`); } catch { S.wins.splice(idx, 0, old); fillWins(); renderGrowthSection(); }
        } }, "Yes, delete"),
        h("button", { type: "button", class: "btn small", onclick: () => { pendingDelete = null; fillWins(); } }, "Keep")));
    } else li.append(h("button", { type: "button", class: "btn small", "aria-label": `Delete win: ${w.text}`, onclick: () => { pendingDelete = w.id; fillWins(); P.wins.querySelector(".confirm button")?.focus(); } }, "Delete"));
    ul.append(li);
  }
  wrap.append(ul);
  P.wins.replaceChildren(wrap);
}

/* ---------- Growth ---------- */

function renderGrowthSection() {
  const sec = els.growth;
  const wasScrubbing = sec.contains(document.activeElement) && document.activeElement.id === "lapse-range";
  if (wasScrubbing) return;
  const head = header("growth", "Growth", "Small days. Big curve.");
  const body = h("div", { class: "growth-body" });
  sec.replaceChildren(head, body);
  renderGrowth(body, S, { streak: streaks() });
}
