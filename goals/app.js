// The goals app: Envision, Align, Act, Growth. State comes from the API and is never cached on disk.
import { api, ApiError } from "./api.js";
import { h, addDays, longDate, shortDate, dayOfWeek, saved, SAVE_ERROR } from "./util.js";
import { createFlower, svg } from "./flower.js";
import { renderGrowth } from "./growth.js";

const TIERS = ["Core now", "Supporting", "Standalone"];
const STATUS_LABEL = { live: "Live", parked: "Parked", done: "Done" };
const LIMIT_MSG = "Three is the limit. Swap one out first.";
let S, flower, els = {}, view = { yearLimit: 2050, focusDomain: null }, actDay = "today";

const dom = (id) => S.domains.find((d) => d.id === id);
const domLabel = (id) => dom(id)?.label || id;
const goalById = (id) => S.goals.find((g) => g.id === id);

function prep(state) {
  S = state;
  S.checks = new Map(S.checkins.map((c) => [`${c.practice_id}|${c.day}`, c.done]));
  S.dailyMap = new Map(S.daily.map((d) => [d.day, d]));
}
function adjacentTo(domainId) {
  const ids = S.domains.map((d) => d.id), i = ids.indexOf(domainId);
  return [ids[(i + 1) % ids.length], ids[(i + ids.length - 1) % ids.length]];
}

/* ---------- streaks ---------- */

function activePractices() { return S.practices.filter((p) => p.active); }
function dayQualifies(day) {
  const act = activePractices();
  const need = Math.min(4, act.length);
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
  const nav = h("nav", { class: "nav", "aria-label": "Sections" },
    h("div", { class: "nav-in" },
      h("span", { class: "brand" }, "Goals"),
      h("div", { class: "nav-links" },
        ...["Envision", "Align", "Act", "Growth"].map((n) => h("a", { href: `#${n.toLowerCase()}` }, n)),
        h("button", { type: "button", class: "linklike", id: "lock" }, "Lock"))));
  const hero = h("header", { class: "hero wrap" }, h("h1", {}, "Write the future. Then live it."));
  els.envision = h("section", { id: "envision", class: "wrap section", "aria-labelledby": "t-envision" });
  els.align = h("section", { id: "align", class: "wrap section", "aria-labelledby": "t-align" });
  els.act = h("section", { id: "act", class: "wrap section", "aria-labelledby": "t-act" });
  els.growth = h("section", { id: "growth", class: "wrap section", "aria-labelledby": "t-growth" });
  els.drawer = buildDrawer();
  root.append(nav, hero, h("main", { id: "main" }, els.envision, els.align, els.act, els.growth), els.drawer.backdrop, els.drawer.el);
  nav.querySelector("#lock").addEventListener("click", async () => { try { await api("POST", "logout", {}); } catch { /* still lock */ } location.reload(); });
  buildEnvision();
  renderAlign(); renderAct(); renderGrowthSection();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && els.drawer.isOpen()) els.drawer.close(); });
}

async function refresh() {
  const editing = els.drawer.isOpen() || document.activeElement?.matches("input, textarea, select");
  if (editing) return;
  try { prep(await api("GET", "state")); renderAll(); } catch { /* stay as is */ }
}
function renderAll() { updateEnvision(); renderAlign(); renderAct(); renderGrowthSection(); }
function afterGoalChange() { updateEnvision(); renderAlign(); renderGrowthSection(); }

/* ---------- Envision ---------- */

function header(id, title, kicker) {
  return h("div", { class: "sec-head" }, h("h2", { id: `t-${id}` }, title), h("p", { class: "kicker" }, kicker));
}

function buildEnvision() {
  const sec = els.envision;
  sec.replaceChildren(header("envision", "Envision", "Where I am headed."));
  const figure = h("div", { class: "flower-wrap" });
  flower = createFlower(figure, { prefix: "f-", domains: S.domains, interactive: true, onOpen: (id) => els.drawer.open(id) });
  const slider = h("input", { type: "range", min: 2026, max: 2050, step: 1, value: view.yearLimit, id: "year-limit" });
  const yearOut = h("output", { for: "year-limit", id: "year-out" }, String(view.yearLimit));
  slider.addEventListener("input", () => { view.yearLimit = Number(slider.value); yearOut.textContent = slider.value; flower.setView({ yearLimit: view.yearLimit }); });
  els.chips = h("div", { class: "chips", role: "group", "aria-label": "Focus a domain" });
  const controls = h("div", { class: "controls" },
    h("label", { for: "year-limit", class: "slider-label" }, "Show goals through ", yearOut), slider, els.chips,
    h("button", { type: "button", class: "btn solid", id: "add-goal", onclick: () => els.drawer.open(null) }, "Add goal"));
  els.decls = h("div", { class: "decls" });
  els.list = h("div", { class: "glist" });
  sec.append(controls, figure, legend(), els.decls, els.list);
  updateEnvision();
}

function legend() {
  const dot = (kind) => {
    const s = svg("svg", { viewBox: "0 0 20 20", width: 20, height: 20, "aria-hidden": "true", class: "lg" });
    if (kind === "core") s.append(svg("circle", { cx: 10, cy: 10, r: 6, fill: "#000" }));
    if (kind === "sup") s.append(svg("circle", { cx: 10, cy: 10, r: 5, fill: "#555" }));
    if (kind === "stand") s.append(svg("circle", { cx: 10, cy: 10, r: 5, fill: "#fff", stroke: "#000", "stroke-width": 1.5 }));
    if (kind === "flag") { s.append(svg("circle", { cx: 10, cy: 10, r: 4, fill: "#fff", stroke: "#000", "stroke-width": 1.5 }), svg("circle", { cx: 10, cy: 10, r: 8, fill: "none", stroke: "#000", "stroke-dasharray": "2 2" })); }
    return s;
  };
  return h("ul", { class: "legend-row", "aria-label": "How to read the flower" },
    h("li", {}, dot("core"), "Core now"), h("li", {}, dot("sup"), "Supporting"), h("li", {}, dot("stand"), "Standalone"),
    h("li", {}, dot("flag"), "Review"), h("li", {}, "Further from the center is further away in time."));
}

function updateEnvision() {
  const goals = S.goals;
  flower.update(goals, { ...view, todayIso: S.today });
  // chips
  els.chips.replaceChildren(...S.domains.map((d) => {
    const on = view.focusDomain === d.id;
    return h("button", { type: "button", class: "chip" + (on ? " on" : ""), "aria-pressed": String(on), onclick: () => { view.focusDomain = on ? null : d.id; updateEnvision(); } }, d.label);
  }));
  // declarations
  els.decls.replaceChildren(h("h3", { class: "sub" }, "I am"), ...S.domains.map(declaration));
  // list
  els.list.replaceChildren(h("h3", { class: "sub" }, "All goals"), ...S.domains.map((d) => {
    const mine = goals.filter((g) => g.domain === d.id).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
    if (!mine.length) return null;
    return h("div", { class: "gdom" }, h("h4", {}, d.label), h("ul", {}, mine.map(goalRow)));
  }));
}

function goalRow(g) {
  const pct = g.status === "done" ? 100 : g.progress;
  const prog = h("progress", { max: 100, value: pct, "aria-label": `${g.name} progress` });
  return h("li", { class: "grow" + (g.status === "parked" ? " parked" : "") },
    h("button", { type: "button", class: "gname", onclick: () => els.drawer.open(g.id) }, g.name),
    h("span", { class: "gmeta" }, `${shortDate(g.due)}  ${TIERS[g.tier]}`, g.bridge ? `  with ${domLabel(g.bridge)}` : ""),
    h("span", { class: "gstate" }, STATUS_LABEL[g.status], g.flag ? h("span", { class: "chipy" }, "Review") : null),
    prog,
    g.flag && g.status === "live" ? h("button", { type: "button", class: "btn small", onclick: () => park(g.id) }, "Park") : h("span", { "aria-hidden": "true" }));
}

function declaration(d) {
  const wrap = h("div", { class: "decl" });
  const show = () => {
    wrap.replaceChildren(h("button", { type: "button", class: "decl-btn", "aria-label": `Edit: ${d.declaration}`, onclick: edit }, d.declaration), h("span", { class: "decl-dom" }, d.label));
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
    wrap.replaceChildren(input, h("span", { class: "decl-dom" }, d.label));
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
  let current = null, lastFocus = null, form = {};

  const close = () => { el.hidden = true; backdrop.hidden = true; document.body.classList.remove("drawer-open"); lastFocus?.focus?.({ preventScroll: true }); current = null; };
  backdrop.addEventListener("click", close);

  function open(id) {
    lastFocus = document.activeElement;
    current = id ? goalById(id) : null;
    const g = current || { name: "", domain: S.domains[0].id, bridge: null, due: `${S.today.slice(0, 4)}-12-31`, tier: 1, status: "live", flag: 0, progress: 0, notes: "" };
    el.replaceChildren();
    const f = (form = {});
    f.name = h("input", { type: "text", id: "dr-name", maxlength: 500, value: g.name, required: true });
    f.domain = h("select", { id: "dr-domain" }, S.domains.map((d) => h("option", { value: d.id, selected: d.id === g.domain }, d.label)));
    f.bridge = h("select", { id: "dr-bridge" });
    const fillBridge = (sel) => {
      const ok = adjacentTo(f.domain.value);
      f.bridge.replaceChildren(h("option", { value: "" }, "None"), ...ok.map((id) => h("option", { value: id, selected: id === sel }, domLabel(id))));
    };
    fillBridge(g.bridge);
    f.domain.addEventListener("change", () => fillBridge(null));
    f.due = h("input", { type: "date", id: "dr-due", value: g.due, required: true });
    f.tier = h("select", { id: "dr-tier" }, TIERS.map((t, i) => h("option", { value: i, selected: i === g.tier }, t)));
    const pOut = h("output", { for: "dr-progress" }, `${g.progress}%`);
    f.progress = h("input", { type: "range", id: "dr-progress", min: 0, max: 100, step: 5, value: g.progress });
    f.progress.addEventListener("input", () => { pOut.textContent = `${f.progress.value}%`; });
    f.status = g.status;
    const statusBtns = ["live", "parked", "done"].map((s) => h("button", { type: "button", class: "seg" + (s === f.status ? " on" : ""), "aria-pressed": String(s === f.status), "data-s": s }, STATUS_LABEL[s]));
    statusBtns.forEach((b) => b.addEventListener("click", () => {
      f.status = b.dataset.s;
      statusBtns.forEach((x) => { const on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-pressed", String(on)); });
      if (f.status === "done") { f.progress.value = 100; pOut.textContent = "100%"; }
    }));
    f.flag = h("input", { type: "checkbox", id: "dr-flag", checked: !!g.flag });
    f.notes = h("textarea", { id: "dr-notes", rows: 4, maxlength: 500 }, g.notes || "");
    const msg = h("p", { class: "dr-msg", role: "status" });
    const field = (label, ctl, id) => h("div", { class: "field" }, h("label", { for: id }, label), ctl);

    const saveBtn = h("button", { type: "submit", class: "btn solid" }, current ? "Save" : "Add goal");
    const closeBtn = h("button", { type: "button", class: "btn", onclick: close }, "Close");
    const actions = h("div", { class: "dr-actions" }, saveBtn, closeBtn);
    if (current) {
      const del = h("button", { type: "button", class: "btn danger" }, "Delete");
      const confirmBox = h("span", { class: "confirm", hidden: true },
        "Delete this goal? ",
        h("button", { type: "button", class: "btn small danger", id: "dr-del-yes" }, "Yes, delete"),
        h("button", { type: "button", class: "btn small", onclick: () => { confirmBox.hidden = true; del.hidden = false; del.focus(); } }, "Keep"));
      del.addEventListener("click", () => { del.hidden = true; confirmBox.hidden = false; confirmBox.querySelector("button").focus(); });
      confirmBox.querySelector("#dr-del-yes").addEventListener("click", async () => {
        const idx = S.goals.findIndex((x) => x.id === current.id), old = S.goals[idx];
        S.goals.splice(idx, 1); afterGoalChange(); close();
        try { await api("DELETE", `goals/${old.id}`); }
        catch { S.goals.splice(idx, 0, old); afterGoalChange(); }
      });
      actions.append(del, confirmBox);
    }
    const formEl = h("form", { novalidate: true, class: "dr-form" },
      field("Name", f.name, "dr-name"),
      h("div", { class: "two" }, field("Domain", f.domain, "dr-domain"), field("Bridge", f.bridge, "dr-bridge")),
      h("div", { class: "two" }, field("Due", f.due, "dr-due"), field("Tier", f.tier, "dr-tier")),
      h("div", { class: "field" }, h("label", { for: "dr-progress" }, "Progress ", pOut), f.progress),
      h("div", { class: "field" }, h("span", { class: "lbl", id: "dr-status-l" }, "Status"), h("div", { class: "segs", role: "group", "aria-labelledby": "dr-status-l" }, statusBtns)),
      h("div", { class: "field check" }, f.flag, h("label", { for: "dr-flag" }, "Review: does this belong?")),
      field("Notes", f.notes, "dr-notes"), msg, actions);
    formEl.addEventListener("submit", async (e) => {
      e.preventDefault();
      msg.textContent = "";
      if (!f.name.value.trim()) { msg.textContent = "Give the goal a name."; f.name.focus(); return; }
      if (!f.due.value) { msg.textContent = "Pick a due date."; f.due.focus(); return; }
      const body = {
        name: f.name.value.trim(), domain: f.domain.value, bridge: f.bridge.value || null, due: f.due.value,
        tier: Number(f.tier.value), status: f.status, flag: f.flag.checked ? 1 : 0,
        progress: f.status === "done" ? 100 : Number(f.progress.value), notes: f.notes.value,
      };
      saveBtn.disabled = true;
      if (current) {
        const g0 = current, old = { ...g0 };
        Object.assign(g0, body); if (body.status !== "live") g0.focus = 0;
        afterGoalChange();
        try { Object.assign(g0, (await api("PATCH", `goals/${g0.id}`, body)).goal); afterGoalChange(); await syncFocus(); saved(saveBtn); }
        catch (err) { Object.assign(g0, old); afterGoalChange(); msg.textContent = err instanceof ApiError && err.status === 400 ? err.message : SAVE_ERROR; }
      } else {
        const tmp = { id: "tmp-" + Date.now(), focus: 0, ...body };
        S.goals.push(tmp); afterGoalChange();
        try {
          const r = await api("POST", "goals", body);
          Object.assign(tmp, r.goal); afterGoalChange(); open(tmp.id);
        } catch (err) { S.goals.splice(S.goals.indexOf(tmp), 1); afterGoalChange(); msg.textContent = err instanceof ApiError && err.status === 400 ? err.message : SAVE_ERROR; }
      }
      saveBtn.disabled = false;
    });
    el.append(h("div", { class: "dr-head" }, h("h2", { id: "dr-title" }, current ? "Edit goal" : "Add goal")), formEl);
    el.hidden = false; backdrop.hidden = false; document.body.classList.add("drawer-open");
    f.name.focus();
  }
  return { el, backdrop, open, close, isOpen: () => !el.hidden };
}

// After a goal leaves "live", re-read focus from the server's truth.
async function syncFocus() {
  try { const st = await api("GET", "state"); S.goals = st.goals; S.weekly_focus = st.weekly_focus; afterGoalChange(); } catch { /* keep local */ }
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
  sec.replaceChildren(header("align", "Align", "Busy is not aligned. Pick three."));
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
  s.append(svg("circle", { cx: 30, cy: 30, r, fill: "none", stroke: "#d4d4d4", "stroke-width": 4 }));
  if (f > 0) s.append(svg("circle", { cx: 30, cy: 30, r, fill: "none", stroke: "#000", "stroke-width": 4, "stroke-dasharray": `${C * f} ${C}`, transform: "rotate(-90 30 30)" }));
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

function renderAct() {
  const sec = els.act;
  if (sec.contains(document.activeElement) && document.activeElement.matches("input[type=text]")) return;
  const day = actDay === "today" ? S.today : addDays(S.today, -1);
  sec.replaceChildren(header("act", "Act", "Today is the whole game."));
  const dayBtns = ["today", "yesterday"].map((k) => h("button", { type: "button", class: "seg" + (k === actDay ? " on" : ""), "aria-pressed": String(k === actDay), onclick: () => { actDay = k; renderAct(); } }, k === "today" ? "Today" : "Yesterday"));
  sec.append(h("div", { class: "dayrow" }, h("h3", { class: "date" }, longDate(day)), h("div", { class: "segs", role: "group", "aria-label": "Which day" }, dayBtns)));
  const grid = h("div", { class: "practices" });
  for (const p of activePractices()) {
    const on = !!S.checks.get(`${p.id}|${day}`);
    const btn = h("button", { type: "button", class: "practice" + (on ? " on" : ""), "aria-pressed": String(on), "data-id": p.id },
      h("span", { class: "pbox", "aria-hidden": "true" }, on ? "Yes" : "No"), h("span", { class: "ptext" }, p.text), h("span", { class: "pdom" }, domLabel(p.domain)));
    btn.addEventListener("click", async () => {
      const next = !S.checks.get(`${p.id}|${day}`);
      S.checks.set(`${p.id}|${day}`, next ? 1 : 0);
      renderAct(); renderGrowthSection();
      sec.querySelector(`[data-id="${CSS.escape(p.id)}"]`)?.focus();
      try { await api("PUT", "checkins", { practiceId: p.id, day, done: next }); saved(sec.querySelector(`[data-id="${CSS.escape(p.id)}"]`)); }
      catch { S.checks.set(`${p.id}|${day}`, next ? 0 : 1); renderAct(); renderGrowthSection(); saved(sec.querySelector(`[data-id="${CSS.escape(p.id)}"]`) || sec, SAVE_ERROR, true); }
    });
    grid.append(btn);
  }
  sec.append(grid);
  // two lines
  const d = S.dailyMap.get(day) || { money_move: "", craft_move: "" };
  const money = h("input", { type: "text", id: "mm", maxlength: 500, value: d.money_move, placeholder: "The one move" });
  const craft = h("input", { type: "text", id: "cm", maxlength: 500, value: d.craft_move, placeholder: "The one move" });
  const saveDaily = async (anchor) => {
    try {
      await api("PUT", "daily", { day, moneyMove: money.value, craftMove: craft.value });
      S.dailyMap.set(day, { day, money_move: money.value, craft_move: craft.value }); saved(anchor);
    } catch { saved(anchor, SAVE_ERROR, true); }
  };
  [money, craft].forEach((i) => { i.addEventListener("change", () => saveDaily(i)); i.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); i.blur(); } }); });
  sec.append(h("div", { class: "lines" },
    h("div", { class: "field" }, h("label", { for: "mm" }, "Money move"), money),
    h("div", { class: "field" }, h("label", { for: "cm" }, "Craft move"), craft)));
  // streaks
  const st = streaks();
  sec.append(h("dl", { class: "stats streak" },
    h("div", {}, h("dt", {}, "Current streak"), h("dd", {}, `${st.current} ${st.current === 1 ? "day" : "days"}`)),
    h("div", {}, h("dt", {}, "Best streak"), h("dd", {}, `${st.best} ${st.best === 1 ? "day" : "days"}`)),
    h("div", {}, h("dt", {}, "This week"), h("dd", {}, `${st.week}%`))));
  sec.append(h("p", { class: "muted small-note" }, "A streak day is four of five practices done."));
  sec.append(winsBlock());
}

let pendingDelete = null;
function winsBlock() {
  const wrap = h("div", { class: "wins" }, h("h3", { class: "sub" }, "Celebrations"));
  const input = h("input", { type: "text", id: "win-text", maxlength: 500, placeholder: "A win, big or small" });
  const sel = h("select", { id: "win-goal", "aria-label": "Linked goal" }, h("option", { value: "" }, "No linked goal"), S.goals.map((g) => h("option", { value: g.id }, g.name)));
  const msg = h("span", { class: "dr-msg", role: "status" });
  const form = h("form", { class: "winform", novalidate: true }, h("label", { for: "win-text", class: "sr" }, "New win"), input, sel, h("button", { type: "submit", class: "btn solid" }, "Log win"), msg);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!input.value.trim()) { msg.textContent = "Write the win first."; input.focus(); return; }
    msg.textContent = "";
    try {
      const r = await api("POST", "wins", { text: input.value.trim(), goalId: sel.value || null });
      S.wins.unshift(r.win); renderAct(); renderGrowthSection(); saved(els.act.querySelector("#win-text"));
      els.act.querySelector("#win-text")?.focus();
    } catch { msg.textContent = SAVE_ERROR; }
  });
  wrap.append(form);
  if (!S.wins.length) wrap.append(h("p", { class: "muted" }, "No wins yet. Log the first one."));
  const ul = h("ul", { class: "winlist" });
  for (const w of S.wins.slice(0, 50)) {
    const g = w.goal_id ? goalById(w.goal_id) : null;
    const li = h("li", {}, h("span", { class: "wd" }, shortDate(w.day)), h("span", { class: "wt" }, w.text, g ? h("span", { class: "muted" }, `  ${g.name}`) : null));
    if (pendingDelete === w.id) {
      li.append(h("span", { class: "confirm" }, "Delete this win? ",
        h("button", { type: "button", class: "btn small danger", onclick: async () => {
          const idx = S.wins.findIndex((x) => x.id === w.id), old = S.wins[idx]; S.wins.splice(idx, 1); pendingDelete = null; renderAct(); renderGrowthSection();
          try { await api("DELETE", `wins/${w.id}`); } catch { S.wins.splice(idx, 0, old); renderAct(); renderGrowthSection(); }
        } }, "Yes, delete"),
        h("button", { type: "button", class: "btn small", onclick: () => { pendingDelete = null; renderAct(); } }, "Keep")));
    } else li.append(h("button", { type: "button", class: "btn small", "aria-label": `Delete win: ${w.text}`, onclick: () => { pendingDelete = w.id; renderAct(); els.act.querySelector(".confirm button")?.focus(); } }, "Delete"));
    ul.append(li);
  }
  wrap.append(ul);
  return wrap;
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
