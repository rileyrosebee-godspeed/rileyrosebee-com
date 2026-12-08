// The dashboard shell: top bar, Today panel, the flower, Next Move, Scoreboard, the 13 week quilt, overlays and the mobile sheet.
// It reads state through ctx.getS() and writes only through the ctx functions, so every save goes down the same paths as before.
import { h, addDays, daysBetween, shortDate, longDate, dayOfWeek, reducedMotion } from "./util.js?v=2";
import { createBloom, svg } from "./bloom.js?v=62";
const colorOf = (d) => (d && d.color) || "#C9A24A";
import { paceStat } from "./growth.js?v=5";
import { whyHere, fullDate, RING_YEARS } from "./flower-geometry.js?v=2";
import { verdictFor } from "./verdict.js?v=1";
import { buildLine } from "./line.js?v=5";
import { buildOptin } from "./optin.js?v=7";
import { openThread } from "./thread.js?v=1";
import { api } from "./api.js";

const dcolor = (S, id) => colorOf(S.domains.find((d) => d.id === id));
const GR = "grate" + "ful", GR_CAP = "Grate" + "ful";
const AUTO = { "p-grat-am": "am", "p-grat-pm": "pm" };
const denverHour = () => Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", hour: "2-digit", hour12: false }).format(new Date())) % 24;
const NS_ARROW = { up: "▲", down: "▼", flat: "▶" };

export function createDash(ctx) {
  const S = () => ctx.getS();
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private browsing */ } };
  const view = { focusDomain: null, showAll: true, yearLimit: 2050 };
  let playIntro = false, flower = null, tab = "today", sheetFull = false, pushed = 0, noteMode = null;
  const el = {};

  /* ================= metrics (all computed from real rows) ================= */

  const active = () => S().practices.filter((p) => p.active);
  const inView = (p) => !view.focusDomain || p.domain === view.focusDomain || !!AUTO[p.id] && false;
  const practiceList = () => active().filter(inView);
  const checked = (pid, day) => !!S().checks.get(`${pid}|${day}`);
  // A day qualifies when 80 percent of the active practices are done. Same rule as the Act streak.
  const answeredOn = (day) => (S().answers || []).some((a) => a.day === day && !a.sample);
  function dayQualifies(day) {
    if (answeredOn(day)) return true;   // answering the daily question completes the day
    const act = active(), need = Math.ceil(act.length * 0.8);
    return need > 0 && act.filter((p) => checked(p.id, day)).length >= need;
  }
  const hasNote = (day) => { const s = S(); return s.wins.some((w) => w.day === day) || s.wibg.some((w) => w.day === day) || [1, 2, 3, 4, 5].some((n) => s.gmap.get(`${day}|am|${n}`) || s.gmap.get(`${day}|pm|${n}`)); };
  const noteCount = (day) => { const s = S(); let n = s.wins.filter((w) => w.day === day).length; for (const slot of ["am", "pm"]) for (let p = 1; p <= 5; p++) if (s.gmap.get(`${day}|${slot}|${p}`)) n++; return n; };
  // Completeness of a day, 0 to 1: 70 percent practices done, 30 percent for logging a gratitude, win or wouldn't it be great.
  function completeness(day) {
    const act = practiceList(); if (!act.length) return 0;
    const frac = act.filter((p) => checked(p.id, day)).length / act.length;
    return Math.min(1, Math.max(answeredOn(day) ? 0.7 : 0, 0.7 * frac) + (hasNote(day) ? 0.3 : 0));
  }
  // Momentum: practice completions plus days with a note in the last 7 days, against the 7 days before. Signed percent.
  function momentum() {
    const s = S(), t = s.today;
    const score = (from, to) => { let n = 0; for (let d = from; d <= to; d = addDays(d, 1)) { n += active().filter((p) => checked(p.id, d)).length; if (hasNote(d)) n++; } return n; };
    const cur = score(addDays(t, -6), t), prev = score(addDays(t, -13), addDays(t, -7));
    if (prev === 0) return { kind: cur > 0 ? "new" : "none", pct: 0, cur, prev };
    const pct = Math.round(((cur - prev) / prev) * 100);
    return { kind: pct > 0 ? "up" : pct < 0 ? "down" : "flat", pct, cur, prev };
  }
  // Streak with the "never miss twice" rule (this tool's own practice): one missed day does not end it, two in a row do.
  function streak() {
    const s = S(); let n = 0, misses = 0, d = s.today;
    const first = s.checkins.length ? s.checkins.map((c) => c.day).sort()[0] : s.today;
    if (!dayQualifies(d)) d = addDays(d, -1);   // today is not over yet
    while (d >= first) {
      if (dayQualifies(d)) { n++; misses = 0; } else { misses++; if (misses >= 2) break; }
      d = addDays(d, -1);
    }
    return n;
  }
  const repsThisWeek = () => { const s = S(); const ps = new Set(practiceList().map((p) => p.id)); return s.checkins.filter((c) => c.done && c.day >= s.weekStart && ps.has(c.practice_id)).length; };
  const daysThisWeek = () => { const s = S(); let n = 0; for (let d = s.weekStart; d <= s.today; d = addDays(d, 1)) if (dayQualifies(d)) n++; return n; };
  const isoWeek = (iso) => { const [y, m, d] = iso.split("-").map(Number); const t = new Date(Date.UTC(y, m - 1, d)); const dn = (t.getUTCDay() + 6) % 7; t.setUTCDate(t.getUTCDate() - dn + 3); const f = new Date(Date.UTC(t.getUTCFullYear(), 0, 4)); return 1 + Math.round(((t - f) / 86400000 - 3 + ((f.getUTCDay() + 6) % 7)) / 7); };
  const focusGoalId = () => lsGet(`goals_focus_${S().today}`);
  // Steps for today: 1 focus picked (this device), 2 practices at the 80 percent line, 3 a gratitude or win logged.
  // The practice step counts as done at three practices (or all of them if there are fewer). That is a full day. The streak uses the stricter 80 percent rule.
  const CHECKIN_MIN = 3;
  function steps() {
    const list = practiceList().filter((p) => !AUTO[p.id]), n = list.filter((p) => checked(p.id, S().today)).length;
    return [!!(focusGoalId() || nextMove()), list.length > 0 && n >= Math.min(CHECKIN_MIN, list.length), noteCount(S().today) > 0];
  }
  const goalsInView = () => S().goals.filter((g) => !view.focusDomain || g.domain === view.focusDomain || g.bridge === view.focusDomain);

  // The one goal to move next: this week's live focus goals first, else the nearest core goal. Skips done and parked.
  function nextMove() {
    const pool = goalsInView().filter((g) => g.status === "live" && g.progress < 100);
    const weekly = pool.filter((g) => g.focus);
    const chosen = focusGoalId() && pool.find((g) => g.id === focusGoalId());
    const rank = (a, b) => (a.tier - b.tier) || (a.due < b.due ? -1 : a.due > b.due ? 1 : 0) || (a.progress - b.progress);
    return chosen || (weekly.slice().sort(rank)[0]) || pool.slice().sort(rank)[0] || null;
  }

  /* ================= build ================= */

  function buildShell() {
    const top = h("header", { class: "dtop" },
      h("span", { class: "dbrand" }, ctx.demoBar ? "Goals" : (S().name || "Goals")),
      el.chip = h("span", { class: "dchip sr", role: "status" }),
      el.menuBtn = h("button", { type: "button", class: "dlink dmenu", "aria-expanded": "false", "aria-controls": "dnav" }, "Menu"));
    // The Menu is a full-screen glass room over a blurred flower. Static skeleton here, live content in fillMenu().
    const card = (id, title, ...kids) => h("section", { class: "mcard" + (id === "line" || id === "goals" ? " grow" : ""), "aria-labelledby": `mc-${id}` }, h("h2", { class: "mk", id: `mc-${id}` }, title), ...kids);
    const act = (id, label) => h("button", { type: "button", class: "mact", id }, label);
    el.mClose = h("button", { type: "button", class: "dlink dmenuc", id: "menu-close" }, "Close");
    el.mWho = h("p", { class: "mwho" });
    el.nav = h("div", { class: "mdash", id: "dnav", role: "dialog", "aria-modal": "true", "aria-label": "Menu", hidden: true },
      h("div", { class: "mtop" }, h("span", { class: "dbrand" }, "Menu"), el.mClose),
      h("div", { class: "mgrid2" },
        h("div", { class: "mcol" },
          card("line", "The Line", (el.optin = buildOptin({ demo: !!ctx.demoBar, open: (from) => openThread({ demo: !!ctx.demoBar, from }) })).el),
          card("iam", "My I ams", el.mIams = h("div", { class: "miams" }))),
        h("div", { class: "mcol" },
          card("goals", "Goals", el.mGoals = h("div", { class: "mgoals" })),
          card("guide", "Guide", h("div", { class: "mrowg" }, h("p", { class: "mline" }, "Ask anything. It answers plainly."), act("guide-open", "Ask the Guide"))),
          card("set", "Settings", h("div", { class: "mrow" },
            el.themeBtn = h("button", { type: "button", class: "mact", id: "theme-toggle", "aria-label": "Switch theme" }, "Twilight"),
            act("bloom-replay", "Replay the bloom"), ctx.demoBar || null, act("lock", "Lock"))))));
    el.top = top;
    let menuFade = null;
    const setMenu = (o) => {
      el.menuBtn.setAttribute("aria-expanded", String(o)); document.body.classList.toggle("menu-open", o);
      menuFade?.cancel(); menuFade = null;
      if (o) { el.nav.hidden = false; }
      else if (!el.nav.hidden && !matchMedia("(prefers-reduced-motion: reduce)").matches) {   // closes with the same 0.6 s fade it opened with
        menuFade = el.nav.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600, easing: "cubic-bezier(0.45, 0, 0.55, 1)", fill: "forwards" });
        const mf = menuFade; mf.onfinish = () => { if (menuFade === mf) { el.nav.hidden = true; mf.cancel(); menuFade = null; } };
      } else el.nav.hidden = true;
      if (o) { fillMenu(); (el.nav.querySelector("button") || el.mClose).focus({ preventScroll: true }); } else if (menuReturn) { menuReturn.focus?.({ preventScroll: true }); }
    };
    let menuReturn = null;
    el.setMenu = setMenu;
    el.menuBtn.addEventListener("click", () => { menuReturn = el.menuBtn; setMenu(el.nav.hidden); });
    el.mClose.addEventListener("click", () => setMenu(false));
    el.nav.addEventListener("keydown", (e) => {
      if (e.key !== "Tab") return;
      const f = [...el.nav.querySelectorAll("button")].filter((n) => !n.disabled && n.offsetParent !== null);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
    el.nav.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b && !["demo-reset", "theme-toggle", "menu-close"].includes(b.id) && !b.dataset.keep) setMenu(false); });
    const nav = (id, fn) => el.nav.querySelector("#" + id)?.addEventListener("click", fn);   // dormant buttons (progress, review, today) are not in the Menu for now
    nav("open-history", () => ctx.openRoute("review/journal"));
    nav("open-growth", () => ctx.openRoute("growth"));
    nav("open-review", () => ctx.openRoute("review"));
    nav("open-progress", () => ctx.openRoute("progress"));
    nav("today-open", () => openToday({ more: true }));
    nav("open-layout", () => ctx.openRoute("layout"));

    el.today = buildToday();
    // Center: the flower, the rail, the controls
    const figure = h("div", { class: "fig" });
    let seenIntro = false; try { seenIntro = sessionStorage.getItem("goals_intro") === "1"; sessionStorage.setItem("goals_intro", "1"); } catch { /* play */ }
    playIntro = !seenIntro;
    flower = createBloom(figure, { prefix: "b-", domains: S().domains, interactive: true, centerName: S().name || "", playIntro,
      hubImage: ctx.demoBar ? null : "/api/headshot?v=2", monogram: S().name || "R",
      onOpen: (id) => ctx.openRoute(`goal/${id}`), onPetal: (id) => { const on = view.focusDomain !== id; setFocus(on ? id : null); if (on) openArea(id); }, onHub: () => (flower.isGathered() ? flower.gather.close() : flower.gather(S().domains.map((x) => ({ id: x.id, text: (x.declaration || "").trim() })), { onPick: (id) => { flower.gather.close(); openArea(id); } })) });
    el.fig = figure;
    el.filterChip = h("button", { type: "button", class: "dfilter", hidden: true, "aria-label": "Back to all areas" });
    el.filterChip.addEventListener("click", () => setFocus(null));
    el.rail = h("input", { type: "range", min: 2026, max: 2050, step: 1, value: view.yearLimit, id: "rail", "aria-label": "Show goals through year" });
    el.railOut = h("output", { for: "rail", class: "railout" }, String(view.yearLimit));
    el.rail.addEventListener("input", () => { view.yearLimit = Number(el.rail.value); el.railOut.textContent = el.rail.value; flower.setView({ yearLimit: view.yearLimit }); });
    el.showAll = h("button", { type: "button", class: "dlink small", "aria-pressed": "false", id: "show-all" }, "Show all");
    el.showAll.addEventListener("click", () => { view.showAll = !view.showAll; el.showAll.setAttribute("aria-pressed", String(view.showAll)); el.showAll.textContent = view.showAll ? "Core only" : "Show all"; draw(); });
    el.structBtn = h("button", { type: "button", class: "dlink small", "aria-pressed": "false", id: "struct-btn" }, "Structure");
    el.structBtn.addEventListener("click", () => { const on = el.structBtn.getAttribute("aria-pressed") !== "true"; el.structBtn.setAttribute("aria-pressed", String(on)); flower.setStructure(on); });
    el.about = h("div", { class: "dlegend dabout", hidden: true, role: "note" },
      h("p", {}, "The flower is drawn from 19 equal circles, each centered on the edge of its neighbors. The center is today. The inner six are life domains. The outer twelve are the long horizon. Time runs outward, from now at the center to 2050 at the edge."),
      h("p", {}, "Finished is the average fill of the circles that have something in them. This layout is this tool's own design."),
      h("button", { type: "button", class: "dlink small", id: "about-ok" }, "Got it"));
    el.about.querySelector("#about-ok").addEventListener("click", () => toggleAbout(false));
    el.emptyNote = h("p", { class: "demptynote", hidden: true, role: "status" });
    el.legendBtn = h("button", { type: "button", class: "dlink small dq", id: "legend-btn", "aria-expanded": "false", "aria-label": "How to read the flower" }, "?");
    el.legend = h("div", { class: "dlegend", hidden: true, role: "note" },
      h("p", {}, "Filled is core. Hollow is standalone. Dotted ring is review. Slash is parked. Check is done."),
      h("button", { type: "button", class: "dlink small", id: "legend-ok" }, "Got it"));
    el.legendBtn.addEventListener("click", () => toggleLegend());
    el.legend.querySelector("#legend-ok").addEventListener("click", () => { toggleLegend(false); lsSet("goals_legend_seen", "1"); });
    el.sr = h("section", { class: "sr", "aria-label": "Goals by area" });
    el.wibgLine = h("p", { class: "dwibg", hidden: true });
    const controls = h("div", { class: "dctl" }, el.showAll, el.structBtn, el.rail, el.railOut, el.legendBtn);
    el.verdict = h("p", { class: "dverdict", role: "status" });
    el.caption = h("p", { class: "dcaption", hidden: true }, h("span", {}, "Direction is the area. Distance from the center is how soon."), h("button", { type: "button", class: "dlink small", id: "caption-ok", "aria-label": "Got it, hide this hint" }, "Got it"));
    el.caption.querySelector("button").addEventListener("click", () => { lsSet("goals_caption_seen", "1"); el.caption.hidden = true; });
    el.cta = h("div", { class: "lcta" });
    el.moving = h("div", { class: "lmove" });
    el.stage = h("section", { class: "stage", "aria-label": "Flower of goals" }, h("div", { class: "figwrap" }, figure), el.filterChip, el.emptyNote, el.iams = h("ul", { class: "iamstack", "aria-label": "I am" }), el.sr);

    // Focus, Progress and the 13 week quilt live in the Progress panel behind Menu.
    el.next = h("section", { class: "card dcard", "aria-labelledby": "nx-t" });
    el.score = h("section", { class: "card dcard", "aria-labelledby": "sc-t" });
    el.quilt = h("section", { class: "card dcard dquilt", "aria-labelledby": "ql-t" });
    el.progWrap = h("div", { class: "progwrap" }, el.next, el.score, el.quilt);
    // Today's plan is a panel that opens from Today, never permanent furniture.
    el.tclose = h("button", { type: "button", class: "btn small", id: "today-close" }, "Close");
    el.tclose.addEventListener("click", () => closeToday());
    el.tback = h("div", { class: "tback", hidden: true }); el.tback.addEventListener("click", () => closeToday());
    el.q = h("div", { class: "qsheet" });
    el.moreBtn = h("button", { type: "button", class: "dlink qmore", id: "q-more", "aria-expanded": "false" }, "Today's plan");
    el.moreBtn.addEventListener("click", () => { el.today.hidden = false; el.moreBtn.hidden = true; el.moreBtn.setAttribute("aria-expanded", "true"); (el.s2.querySelector(".ptog:not(.auto)") || el.today).focus?.({ preventScroll: true }); });
    el.today.hidden = true;
    el.tdrawer = h("aside", { class: "tdrawer", hidden: true, role: "dialog", "aria-label": "Today", tabindex: "-1" }, h("div", { class: "thd" }, h("span", { class: "grabber", "aria-hidden": "true" }), el.tclose), el.q, el.moreBtn, el.today);
    el.rcard = h("div", { class: "rcard", hidden: true, role: "region", "aria-label": "Principle" });
    el.layoutBody = buildLayout();
    el.line = buildLine(ctx); el.lineBody = el.line.el;
    buildPanel();
    el.main = h("div", { class: "dmain" }, el.stage);

    // Overlays
    el.ov = buildOverlay();
    el.aura = h("div", { class: "aura", "aria-hidden": "true" }, ...Array.from({ length: 6 }, () => h("i")));
    el.strip = h("section", { class: "nstrip", "aria-label": "Focus" });
    const root = h("div", { class: "dash" + (playIntro ? " holding" : "") }, el.aura, top, el.main, el.rcard, el.pback, el.apanel, el.nav);
    return root;
  }

  /* ---------- Today panel ---------- */
  function buildToday() {
    const box = h("section", { class: "today", "aria-label": "Today" });
    el.ringWrap = h("div", { class: "tring", role: "img" });
    el.todayHead = h("div", { class: "thead" }, h("div", {}, h("h2", { class: "tt" }, "Today"), h("p", { class: "tsub" })), el.ringWrap);
    el.s1 = h("div", { class: "step", id: "step-1", tabindex: "-1" });
    el.s2 = h("div", { class: "step", id: "step-2", tabindex: "-1" });
    el.s3 = h("div", { class: "step", id: "step-3", tabindex: "-1" });
    el.prompt = h("p", { class: "tprompt", hidden: true });
    box.append(el.todayHead, el.prompt, el.s1, el.s2, el.s3);
    return box;
  }
  function ringSvg(done) {
    const r = 17, C = 2 * Math.PI * r;
    const s = svg("svg", { viewBox: "0 0 44 44", width: 44, height: 44, "aria-hidden": "true" });
    s.append(svg("circle", { cx: 22, cy: 22, r, class: "rtrack", fill: "none", "stroke-width": 4 }));
    s.append(svg("circle", { cx: 22, cy: 22, r, class: "rprog", fill: "none", "stroke-width": 4, "stroke-dasharray": `${(C * done / 3).toFixed(1)} ${C.toFixed(1)}`, transform: "rotate(-90 22 22)", "stroke-linecap": "round" }));
    const t = svg("text", { x: 22, y: 26, "text-anchor": "middle", class: "rnum" }); t.textContent = String(done); s.append(t);
    return s;
  }
  let lastDone = null;
  // A principle chosen in the Programs drawer becomes today's focus prompt. Stored on this device for today only.
  function fillPrompt() {
    let p = null; try { p = JSON.parse(lsGet(`goals_prompt_${S().today}`) || "null"); } catch { p = null; }
    el.prompt.hidden = !p;
    if (!p) { el.prompt.replaceChildren(); return; }
    const x = h("button", { type: "button", class: "dlink small tpx", "aria-label": "Clear the focus prompt" }, "Clear");
    x.addEventListener("click", () => { lsSet(`goals_prompt_${S().today}`, "null"); fillPrompt(); });
    el.prompt.replaceChildren(h("span", { class: "tpk" }, "Focus prompt"), h("span", { class: "tpt" }, p.title + (p.use ? `: ${p.use}` : "")), x);
  }
  function setPrompt(p) {
    lsSet(`goals_prompt_${S().today}`, JSON.stringify({ title: p.title, use: p.use || "" }));
    fillPrompt(); openToday();
  }
  function fillToday() {
    fillPrompt();
    const s = S(), st = steps(), done = st.filter(Boolean).length;
    el.ringWrap.setAttribute("aria-label", `${done} of 3 steps done`);
    el.ringWrap.replaceChildren(ringSvg(done), h("span", { class: "rtext" }, `${done} of 3`));
    el.todayHead.querySelector(".tsub").textContent = longDate(s.today);
    if (lastDone !== null && done === 3 && lastDone < 3) { flower.pulseHub(); }
    lastDone = done;

    // 1 Focus
    const pool = goalsInView().filter((g) => g.status === "live" && g.progress < 100);
    const weekly = pool.filter((g) => g.focus);
    const rest = pool.filter((g) => !g.focus).sort((a, b) => (a.tier - b.tier) || (a.due < b.due ? -1 : 1));
    const nm = nextMove();
    const list = [...new Map([nm, ...weekly, ...rest].filter(Boolean).map((g) => [g.id, g])).values()].slice(0, 3);
    const chosen = focusGoalId() || (nm && nm.id);
    el.s1.replaceChildren(h("h3", { class: "sh" }, h("span", { class: "sn" }, "1"), "Focus", st[0] ? h("span", { class: "sdone" }, "Done") : null),
      list.length ? h("div", { class: "fchips", role: "radiogroup", "aria-label": "Today's one goal" }, list.map((g) => {
        const on = chosen === g.id;
        const b = h("button", { type: "button", class: "fchip" + (on ? " on" : ""), role: "radio", "aria-checked": String(on), "data-id": g.id }, h("i", { class: "sw" }), g.name);
        b.querySelector(".sw").style.background = dcolor(S(), g.domain);
        b.addEventListener("click", () => { lsSet(`goals_focus_${s.today}`, g.id); ctx.notify(); });
        return b;
      })) : h("p", { class: "empty" }, "No live goals yet. Add one under Review, Goals."));

    // 2 Practices
    const keep = document.activeElement?.closest?.("#step-2 .ptog")?.dataset.id;
    const list2 = practiceList().filter((p) => !AUTO[p.id]);   // the two gratitude practices check themselves from step 3
    const done2 = list2.filter((p) => checked(p.id, s.today)).length;
    el.s2.replaceChildren(h("h3", { class: "sh" }, h("span", { class: "sn" }, "2"), "Practices", h("span", { class: "scount" }, `${done2} of ${list2.length}`), st[1] ? h("span", { class: "sdone" }, "Done") : null),
      list2.length ? h("div", { class: "ptogs" }, list2.map((p) => {
        const on = checked(p.id, s.today), auto = AUTO[p.id];
        const b = h("button", { type: "button", class: "ptog" + (on ? " on" : "") + (auto ? " auto" : ""), "aria-pressed": String(on), "aria-disabled": auto ? "true" : null, "data-id": p.id, title: auto ? "Checks itself when five lines are written" : null },
          h("span", { class: "pbox", "aria-hidden": "true" }, on ? "✓" : ""), h("span", { class: "pt" }, p.text));
        if (!auto) b.addEventListener("click", () => ctx.togglePractice(p.id, s.today));
        return b;
      })) : h("p", { class: "empty" }, "No practices in this area."));
    if (keep) el.s2.querySelector(`.ptog[data-id="${CSS.escape(keep)}"]`)?.focus();

    // 3 Win or gratitude (the input is kept across redraws so typing is never lost)
    if (!el.s3.querySelector("input")) buildStep3();
    el.s3.querySelector(".sh").replaceChildren(h("span", { class: "sn" }, "3"), "Win or thanks (optional)", st[2] ? h("span", { class: "sdone" }, `${noteCount(s.today)} today`) : null);
  }
  function buildStep3() {
    if (!noteMode) noteMode = denverHour() < 14 ? "grat" : "win";
    const head = h("h3", { class: "sh" });
    const modes = [["grat", GR_CAP], ["win", "Win"]];
    const input = h("input", { type: "text", id: "dash-note", maxlength: 300, autocomplete: "off", enterkeyhint: "done", "aria-label": "Win or gratitude" });
    const msg = h("span", { class: "dr-msg tmsg", role: "status" });
    const tabs = h("div", { class: "ntabs", role: "group", "aria-label": "Type" }, modes.map(([k, label]) => {
      const b = h("button", { type: "button", class: "ntab" + (noteMode === k ? " on" : ""), "aria-pressed": String(noteMode === k), "data-k": k }, label);
      b.addEventListener("click", () => { noteMode = k; paintMode(); input.focus(); });
      return b;
    }));
    const wi = h("button", { type: "button", class: "ntab plus", "aria-label": "Add a wouldn't it be great", id: "wibg-plus" }, "+");
    const wibgRow = h("div", { class: "wrow", hidden: true }, h("label", { class: "wl", for: "wibg-quick" }, "Wouldn't it be great if"), h("input", { type: "text", id: "wibg-quick", maxlength: 300, autocomplete: "off", enterkeyhint: "done" }));
    const paintMode = () => {
      tabs.querySelectorAll(".ntab[data-k]").forEach((b) => { const on = b.dataset.k === noteMode; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
      input.placeholder = noteMode === "grat" ? `${GR_CAP} for...` : "A win, big or small";
    };
    const save = async () => {
      const v = input.value.trim(); if (!v) return;
      input.value = ""; msg.textContent = "";
      let ok;
      if (noteMode === "grat") ok = await ctx.addGratitude(v); else ok = await ctx.addWin(v);
      msg.textContent = ok === "full" ? "That slot has five. Good." : ok ? "Saved" : "Couldn't save. Try again.";
      if (!ok) input.value = v;
      setTimeout(() => { if (msg.textContent === "Saved") msg.textContent = ""; }, 1500);
      input.focus();
    };
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); save(); } });
    wi.addEventListener("click", () => { wibgRow.hidden = !wibgRow.hidden; if (!wibgRow.hidden) wibgRow.querySelector("input").focus(); });
    wibgRow.querySelector("input").addEventListener("keydown", async (e) => {
      if (e.key !== "Enter") return; e.preventDefault();
      const i = e.target, v = i.value.trim(); if (!v) return; i.value = "";
      msg.textContent = (await ctx.addWibg(v)) ? "Saved" : "Couldn't save. Try again.";
      setTimeout(() => { if (msg.textContent === "Saved") msg.textContent = ""; }, 1500);
    });
    el.s3.replaceChildren(head, h("div", { class: "nrow" }, tabs, wi), input, wibgRow, msg);
    paintMode();
  }

  /* ---------- Right panel ---------- */
  function fillNext() {
    const s = S(), g = nextMove();
    if (!g) { el.next.replaceChildren(h("h3", { class: "ct", id: "nx-t" }, "Focus"), h("p", { class: "empty" }, "No live goals yet. Add one under Review, Goals.")); el.strip.replaceChildren(h("span", { class: "empty" }, "No live goals yet.")); return; }
    const d = ctx.domain(g.domain);
    const why = (g.notes || "").split("\n")[0].trim() || (d ? d.declaration : "");
    const days = daysBetween(s.today, g.due);
    const due = days >= 0 ? `Due ${shortDate(g.due)}, ${days} days` : `${-days} days past due`;
    const log = h("button", { type: "button", class: "btn solid dprimary", id: "log-it" }, "Log it");
    const msg = h("span", { class: "dr-msg", role: "status" });
    log.addEventListener("click", async () => { log.disabled = true; const ok = await ctx.logMove(g); msg.textContent = ok ? "Logged." : "Couldn't save. Try again."; log.disabled = false; });
    el.next.replaceChildren(h("h3", { class: "ct", id: "nx-t" }, "Focus"),
      h("button", { type: "button", class: "nname", onclick: () => ctx.openRoute(`goal/${g.id}`) }, g.name),
      h("p", { class: "nwhy" }, why),
      h("p", { class: "nmeta" }, `${d ? d.label : ""}. ${due}. ${g.progress}% done.`),
      h("div", { class: "nrow2" }, log, msg));
    // The same move as a compact strip for small screens, so it never hides behind a tab.
    const sLog = h("button", { type: "button", class: "dprimary", "aria-label": `Log it, a move on ${g.name}` }, "Log it");
    sLog.addEventListener("click", async () => { sLog.disabled = true; const ok = await ctx.logMove(g); sMsg.textContent = ok ? "Logged." : "Couldn't save."; sLog.disabled = false; setTimeout(() => { if (sMsg.textContent === "Logged.") sMsg.textContent = ""; }, 1800); });
    const sMsg = h("span", { class: "dr-msg sr", role: "status" });
    const sName = h("button", { type: "button", class: "nname sname", onclick: () => ctx.openRoute(`goal/${g.id}`) }, g.name);
    el.strip.replaceChildren(h("div", { class: "snext" }, h("span", { class: "ct" }, "Focus"), sName, h("span", { class: "nmeta" }, `${d ? d.label : ""}. ${due}.`)), sLog, sMsg);
  }
  function fillScore() {
    const m = momentum(), pace = paceStat(S(), view.focusDomain), str = streak(), reps = repsThisWeek();
    const mTxt = m.kind === "new" ? "new" : m.kind === "none" ? "none yet" : `${m.pct > 0 ? "+" : ""}${m.pct}%`;
    const pTxt = pace ? `${pace.pct >= 0 ? "ahead" : "behind"} ${Math.abs(pace.pct)}%` : "not yet";
    const cell = (label, val, sub, cls = "") => h("div", { class: "mcell" + (cls ? " " + cls : "") }, h("dt", {}, label), h("dd", {}, val, sub ? h("span", { class: "msub" }, sub) : null));
    const dp = flower ? flower.domainProgress() : {};
    const bl = flower ? flower.overall() : null;
    el.score.replaceChildren(h("h3", { class: "ct", id: "sc-t" }, "Progress"),
      h("dl", { class: "mgrid" },
        cell("Times done", String(reps), reps ? "practices checked off this week" : "Tap a practice to start."),
        cell("Days in a row", `${str}`, "one missed day is fine, two in a row ends it"),
        cell("On pace", pTxt, pace ? `${pace.actual} done, ${pace.expected} expected so far` : "needs three weeks of days", pace && pace.pct >= 0 ? "ahead" : ""),
        cell("This week", mTxt, m.kind === "none" ? "Start a day to see it." : "the last 7 days against the 7 before")),
      h("ul", { class: "dbars", "aria-label": "Progress by area" }, S().domains.map((d) => {
        const p = dp[d.id], none = p == null || p === undefined, on = !view.focusDomain || view.focusDomain === d.id;
        const li = h("li", { class: on ? "" : "dim" }, h("span", { class: "bl" }, d.label), h("span", { class: "bt", "aria-hidden": "true" }, h("i", { class: "bf" })), h("span", { class: "bn" }, none ? "not started" : `${p}%`));
        li.querySelector(".bf").style.width = `${none ? 0 : p}%`; li.querySelector(".bf").style.background = dcolor(S(), d.id);
        return li;
      })),
      h("p", { class: "bloomline" }, bl == null ? "Finished: not started" : `Finished ${Math.round(bl)}%`, " ", h("button", { type: "button", class: "dlink small dq", id: "about-btn", "aria-expanded": "false", "aria-label": "How the flower works" }, "About")));
    const ab = el.score.querySelector("#about-btn"); if (ab) ab.addEventListener("click", () => toggleAbout());
  }
  let quiltSel = null, quiltOpen = true;
  function fillQuilt() {
    const s = S(), weeks = 13;
    const start = addDays(s.weekStart, -7 * (weeks - 1));
    const cells = [];
    const grid = h("div", { class: "qgrid", role: "group", tabindex: "0", "aria-label": "Last 13 weeks. Use the arrow keys to pick a day." });
    for (let r = 0; r < 7; r++) {
      const row = h("div", { class: "qrow" });
      for (let c = 0; c < weeks; c++) {
        const day = addDays(start, c * 7 + r);
        if (day > s.today) { row.append(h("span", { class: "qc future", "aria-hidden": "true" })); continue; }
        const v = completeness(day), lvl = v === 0 ? 0 : v < 0.34 ? 1 : v < 0.67 ? 2 : v < 0.9 ? 3 : 4;
        const first = s.checkins.length ? s.checkins.map((x) => x.day).sort()[0] : s.today;
        const miss = lvl === 0 && day >= first && day < s.today;
        row.append(h("span", { class: `qc l${lvl}` + (miss ? " miss" : "") + (day === quiltSel ? " sel" : ""), "data-day": day, "aria-hidden": "true" }));
      }
      grid.append(row);
    }
    const sel = quiltSel || s.today;
    grid.addEventListener("click", (e) => { const c = e.target.closest(".qc[data-day]"); if (c) { quiltSel = c.dataset.day; fillQuilt(); } });
    grid.addEventListener("keydown", (e) => {
      const step = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!step) return;
      e.preventDefault(); const next = addDays(quiltSel || s.today, step);
      if (next > s.today || next < start) return;
      quiltSel = next; fillQuilt(); el.quilt.querySelector(".qgrid")?.focus();
    });
    const act = active(), did = act.filter((p) => checked(p.id, sel)).length;
    const detail = h("p", { class: "qdetail", role: "status" }, `${longDate(sel)}: ${did} of ${act.length} practices, ${noteCount(sel)} ${noteCount(sel) === 1 ? "note" : "notes"}.`);
    const hasAny = s.checkins.some((c) => c.done);
    const qt = h("button", { type: "button", class: "dlink small qtoggle", "aria-expanded": String(quiltOpen), "aria-controls": "qbody" }, quiltOpen ? "Hide" : "Show");
    qt.addEventListener("click", () => { quiltOpen = !quiltOpen; el.quilt.classList.toggle("open", quiltOpen); fillQuilt(); if (quiltOpen) el.quilt.querySelector(".qgrid")?.focus(); });
    el.quilt.classList.toggle("open", quiltOpen);
    el.quilt.replaceChildren(h("div", { class: "qhead" }, h("h3", { class: "ct", id: "ql-t" }, "Last 13 weeks"), qt), h("div", { class: "qbody", id: "qbody" }, hasAny ? grid : h("p", { class: "empty" }, "No check-ins yet. Tap the hub to start."), hasAny ? detail : null));
  }

  /* ---------- Overlays ---------- */
  function buildOverlay() {
    const back = h("div", { class: "ovback", hidden: true });
    const box = h("div", { class: "ov", role: "dialog", "aria-modal": "true", "aria-labelledby": "ov-title", hidden: true, tabindex: "-1" });
    const title = h("h2", { id: "ov-title" }, "");
    const close = h("button", { type: "button", class: "btn small", id: "ov-close" }, "Close");
    const tabs = h("div", { class: "ovtabs", role: "tablist" });
    const body = h("div", { class: "ovbody" });
    box.append(h("div", { class: "ovhead" }, title, close), tabs, body);
    back.addEventListener("click", () => ctx.closeRoute());
    close.addEventListener("click", () => ctx.closeRoute());
    box.addEventListener("keydown", (e) => {
      if (e.key !== "Tab") return;
      const f = [...box.querySelectorAll("button, input, textarea, select, a[href], [tabindex='0']")].filter((x) => !x.disabled && x.offsetParent !== null);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
    return { back, box, title, tabs, body, close, last: null };
  }
  function openOverlay(kind, sub) {
    const o = el.ov;
    if (!o.last) o.last = document.activeElement;
    const map = { line: ["Line", { line: ["Line", el.lineBody] }], review: ["Review", { review: ["Review", ctx.els.align], goals: ["Goals", ctx.els.envision], journal: ["Journal", ctx.els.act] }], growth: ["Growth", { growth: ["Growth", ctx.els.growth] }], progress: ["Progress", { progress: ["Progress", el.progWrap] }], layout: ["How this is laid out", { layout: ["How this is laid out", el.layoutBody] }] };
    const [name, panes] = map[kind]; const key = panes[sub] ? sub : Object.keys(panes)[0];
    o.title.textContent = name;
    o.tabs.replaceChildren(...(Object.keys(panes).length > 1 ? Object.entries(panes).map(([k, [l]]) => {
      const b = h("button", { type: "button", class: "ovtab", role: "tab", "aria-selected": String(k === key), "data-k": k }, l);
      b.addEventListener("click", () => ctx.openRoute(`${kind}/${k}`, true));
      return b;
    }) : []));
    o.tabs.hidden = Object.keys(panes).length < 2;
    o.body.replaceChildren(panes[key][1]);
    o.back.hidden = false; o.box.hidden = false; document.body.classList.add("drawer-open");
    if (kind === "growth") ctx.renderGrowth();
    if (kind === "line") el.line.refresh();
    if (kind === "progress") { fillNext(); fillScore(); fillQuilt(); }
    o.box.focus();
  }
  function closeOverlay() {
    const o = el.ov; if (o.box.hidden) return;
    el.line?.stop();
    o.back.hidden = true; o.box.hidden = true; document.body.classList.remove("drawer-open");
    o.last?.focus?.({ preventScroll: true }); o.last = null;
  }

  /* ---------- Focus, tabs, legend, sheet ---------- */
  function setFocus(id) {
    view.focusDomain = id;
    const d = id && S().domains.find((x) => x.id === id);
    el.filterChip.hidden = !d;
    const mine = d ? S().goals.filter((g) => g.domain === d.id).length : 1;
    el.emptyNote.hidden = !(d && !mine);
    if (d && !mine) el.emptyNote.textContent = `${d.label}: Nothing here yet. Add the first goal.`;
    if (d) { const pc = flower.domainProgress()[d.id]; el.filterChip.textContent = `‹ All areas  ·  ${d.label}`; el.filterChip.setAttribute("aria-label", `Back to all areas, now showing ${d.label}`); }
    draw();
  }
  function toggleAbout(on) {
    const open = on === undefined ? el.about.hidden : on;
    el.about.hidden = !open; const b = el.score.querySelector("#about-btn"); if (b) b.setAttribute("aria-expanded", String(open));
  }
  function toggleLegend(on) {
    const open = on === undefined ? el.legend.hidden : on;
    el.legend.hidden = !open; el.legendBtn.setAttribute("aria-expanded", String(open));
  }
  async function openToday(opts = {}) {
    el.setMenu?.(false); hideRing();
    lastFocusToday = document.activeElement;
    el.tdrawer.hidden = false; el.tback.hidden = false; document.body.classList.add("today-open");
    if (opts.more) { el.q.hidden = true; el.today.hidden = false; el.moreBtn.hidden = true; (el.s1.querySelector(".fchip.on") || el.s1.querySelector(".fchip") || el.tdrawer).focus?.({ preventScroll: true }); return; }
    el.q.hidden = false; el.today.hidden = true; el.moreBtn.hidden = false; el.moreBtn.setAttribute("aria-expanded", "false");
    await loadQuestion(opts.principle);
  }
  /* ---------- The daily question ---------- */
  async function loadQuestion(forced) {
    el.q.replaceChildren(h("p", { class: "qwait", role: "status" }, "One moment."));
    let r = null; try { r = await ctx.getQuestion(forced); } catch { r = null; }
    renderQuestion(r);
  }
  function renderQuestion(r) {
    if (!r || (!r.question && !r.done)) { el.q.hidden = true; el.today.hidden = false; el.moreBtn.hidden = true; return; }   // nothing to ask: show the plan
    if (r.done) { el.q.replaceChildren(h("p", { class: "qdone", role: "status" }, "Today is done."), h("p", { class: "qsub" }, "Open More to see today's plan.")); el.q.querySelector(".qdone").tabIndex = -1; el.q.querySelector(".qdone").focus(); return; }
    const q = r.question, tx = h("input", { type: "text", id: "q-text", maxlength: 400, placeholder: "Or write one line", "aria-label": "Answer in one line", enterkeyhint: "send", autocomplete: "off" });
    const go = async (answer, text = "") => {
      el.q.querySelectorAll("button, input").forEach((x) => { x.disabled = true; });
      try {
        await ctx.postAnswer({ goalId: q.goalId, principle: q.principle, answer, text });
        flower.bloom(q.domain); updateAll();
        el.q.replaceChildren(h("p", { class: "qdone", role: "status" }, "Logged.")); setTimeout(closeToday, 1000);
      } catch { el.q.querySelectorAll("button, input").forEach((x) => { x.disabled = false; }); el.q.querySelector(".qerr").textContent = "Couldn't save. Try again."; }
    };
    const btn = (label, key) => { const b = h("button", { type: "button", class: "qbtn", "data-a": key }, label); b.addEventListener("click", () => go(key)); return b; };
    tx.addEventListener("keydown", (e) => { if (e.key === "Enter" && tx.value.trim()) { e.preventDefault(); go("text", tx.value.trim()); } });
    el.q.replaceChildren(
      h("h2", { class: "qtext", id: "q-text-h" }, q.text),
      h("div", { class: "qbtns", role: "group", "aria-labelledby": "q-text-h" }, btn("Yes", "yes"), btn("Some", "some"), btn("Not yet", "not_yet")),
      tx, h("p", { class: "qerr sr", role: "status" }),
      q.principleTitle ? h("p", { class: "qprin" }, q.principleTitle) : null);
    el.q.querySelector(".qbtn").focus({ preventScroll: true });
  }
  let lastFocusToday = null;
  function closeToday() {
    if (el.tdrawer.hidden) return;
    el.tdrawer.hidden = true; el.tback.hidden = true; document.body.classList.remove("today-open");
    lastFocusToday?.focus?.({ preventScroll: true }); lastFocusToday = null;
  }

  /* ---------- How this is laid out ---------- */
  function buildLayout() {
    const W = 96, mk = (kids) => { const sv = svg("svg", { viewBox: "0 0 96 96", width: W, height: W, "aria-hidden": "true", class: "lay-svg" }); sv.append(...kids); return sv; };
    const petal = mk([svg("circle", { cx: 48, cy: 56, r: 30, class: "ld-fill" }), svg("circle", { cx: 48, cy: 56, r: 4, class: "ld-dot" }), svg("path", { d: "M48 56 L48 22", class: "ld-line" })]);
    const ring = mk([svg("circle", { cx: 48, cy: 48, r: 14, class: "ld-ring" }), svg("circle", { cx: 48, cy: 48, r: 28, class: "ld-ring" }), svg("circle", { cx: 48, cy: 48, r: 42, class: "ld-ring" }), svg("circle", { cx: 48, cy: 48, r: 3, class: "ld-dot" }), svg("circle", { cx: 48, cy: 20, r: 4, class: "ld-dot" })]);
    const lens = mk([svg("circle", { cx: 36, cy: 48, r: 26, class: "ld-fill" }), svg("circle", { cx: 60, cy: 48, r: 26, class: "ld-fill b" }), svg("circle", { cx: 48, cy: 48, r: 4, class: "ld-dot" })]);
    const fig = (sv, cap) => h("figure", { class: "lay-fig" }, sv, h("figcaption", {}, cap));
    const years = RING_YEARS.map((r, i) => h("li", {}, h("span", { class: "ly" }, String(r.year)), h("span", {}, i === 0 ? "the center, about now" : i === RING_YEARS.length - 1 ? "the outer edge" : `${Math.round((r.r / 3) * 100)} percent of the way out`)));
    return h("div", { class: "laybody" },
      h("div", { class: "lay-figs" }, fig(petal, "A petal is an area"), fig(ring, "A ring is a date"), fig(lens, "A lens is a bridge")),
      h("ul", { class: "lay-lines" },
        h("li", {}, "Angle is the area. Each petal is one area of your life."),
        h("li", {}, "Distance from the center is the due date. Closer is sooner."),
        h("li", {}, "A bridge goal sits between its two areas. If they are not neighbors, a dotted line reaches the second one."),
        h("li", {}, "The rings are uneven on purpose. The near future gets the most room because it needs the most attention.")),
      h("h3", { class: "lay-h" }, "The rings, by year"),
      h("ol", { class: "lay-years" }, years));
  }



  /* ---------- Menu content ---------- */
  const AREA_DOT = (id) => { const d = h("span", { class: "mdot", "aria-hidden": "true" }); d.style.setProperty("--ac", `var(--a-${id}, var(--gold))`); return d; };
  // The landing's phone stack: a small area dot and the area's I am, read only. Contribution shows a quiet "I am ..." until it is written.
  function fillIamStack() {
    el.iams.replaceChildren(...S().domains.map((d) => { const t = (d.declaration || "").trim(); return h("li", { class: t ? "" : "empty" }, AREA_DOT(d.id), h("span", { class: "it" }, t || "I am ...")); }));
  }
  // The Menu's I ams: one line per area, tap a line to edit it right there.
  function fillIams() {
    el.mIams.replaceChildren(...S().domains.map((d) => {
      const t = (d.declaration || "").trim();
      const row = h("div", { class: "miam" + (t ? "" : " empty") });
      const show = () => {
        const b = h("button", { type: "button", class: "miamb", "data-keep": "1", "aria-label": `${d.label}. ${t || "Write your I am."} Edit.` }, AREA_DOT(d.id), h("span", { class: "mik" }, d.label), h("span", { class: "mit" }, t || "I am ..."));
        b.addEventListener("click", edit); row.replaceChildren(b);
      };
      const edit = () => {
        const inp = h("input", { type: "text", class: "miin", maxlength: 160, value: t, "aria-label": `${d.label}, I am`, placeholder: "I am" }), msg = h("span", { class: "mimsg", role: "status" });
        const ok = h("button", { type: "button", class: "mact small", "data-keep": "1" }, "Save"), no = h("button", { type: "button", class: "dlink small", "data-keep": "1" }, "Cancel");
        const go = async () => { const v = inp.value.trim(); if (!v) { msg.textContent = "Write a line first."; return; } ok.disabled = true; try { await ctx.saveIam({ scope: d.id, text: v }); d.declaration = v; flower.refreshLabels(); fillIamStack(); fillIams(); } catch { msg.textContent = "Could not save."; ok.disabled = false; } };
        ok.addEventListener("click", go); no.addEventListener("click", fillIams); inp.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); if (e.key === "Escape") { e.stopPropagation(); fillIams(); } });
        row.replaceChildren(AREA_DOT(d.id), inp, ok, no, msg); inp.focus();
      };
      show(); return row;
    }));
  }
  const goalsOpen = new Set();
  function fillMenu() {
    const s = S(), live = s.goals.filter((g) => g.status !== "parked");
    if (el.optin) el.optin.load();
    fillIams();
    el.mGoals.replaceChildren(...s.domains.flatMap((d) => {
      const l = live.filter((g) => g.domain === d.id).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0)); if (!l.length) return [];
      const open = goalsOpen.has(d.id);
      const head = h("button", { type: "button", class: "mgh", "aria-expanded": String(open), "data-keep": "1" }, AREA_DOT(d.id), h("span", { class: "mgl" }, d.label), h("span", { class: "mgc" }, String(l.length)));
      const item = (g) => { const b = h("button", { type: "button", class: "mg" }, h("span", { class: "mgn" }, g.name), h("time", { datetime: g.due }, fullDate(g.due))); b.addEventListener("click", () => { setMenuClosed(); ctx.openRoute(`goal/${g.id}`); }); return b; };
      // the next five by due date; the rest sit behind a quiet "All goals" that opens inside the card and scrolls on its own
      const rest = l.slice(5), more = rest.length ? h("div", { class: "mgrest", hidden: true }, ...rest.map(item)) : null;
      const allBtn = more ? h("button", { type: "button", class: "mgall", "aria-expanded": "false", "data-keep": "1" }, `All goals (${l.length})`) : null;
      const list = h("div", { class: "mglist", hidden: !open }, ...l.slice(0, 5).map(item), ...(more ? [more, allBtn] : []));
      if (allBtn) allBtn.addEventListener("click", () => { const o = more.hidden; more.hidden = !o; list.classList.toggle("scrolls", o); allBtn.setAttribute("aria-expanded", String(o)); allBtn.textContent = o ? "Fewer" : `All goals (${l.length})`; });
      head.addEventListener("click", () => { const o = list.hidden; list.hidden = !o; head.setAttribute("aria-expanded", String(o)); o ? goalsOpen.add(d.id) : goalsOpen.delete(d.id); });
      return [h("div", { class: "mgroup" }, head, list)];
    }));
  }
  let lineStatusText = "One short text a day, and you can text back any time.";
  const setMenuClosed = () => el.setMenu(false);

  /* ---------- Center and area panels: the "I am" statements ---------- */
  // Nothing is written for him. Area statements come from what is stored for the area. If there is none, there is an editor.
  // Draft with me asks the Guide for three options from his own goals in that area. Nothing is saved until he presses Save.
  let iam = { master: "", history: [] }, panelOpener = null;
  const nameOf = () => S().name || "";
  async function loadIam() { try { iam = await ctx.iam(); } catch { /* keep what we have */ } return iam; }
  function buildPanel() {
    el.pback = h("div", { class: "pback", hidden: true }); el.pback.addEventListener("click", () => closePanel());
    el.pclose = h("button", { type: "button", class: "dlink pclose", "aria-label": "Close" }, "Close"); el.pclose.addEventListener("click", () => closePanel());
    el.pbody = h("div", { class: "pbody" });
    el.apanel = h("aside", { class: "apanel", hidden: true, role: "dialog", "aria-modal": "true", "aria-label": "I am", tabindex: "-1" }, el.pclose, el.pbody);
    el.apanel.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { e.stopPropagation(); closePanel(); return; }
      if (e.key !== "Tab") return;
      const f = [...el.apanel.querySelectorAll("button, textarea, a[href], [tabindex]:not([tabindex='-1'])")].filter((n) => !n.disabled && n.offsetParent !== null);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
  }
  function showPanel() {
    if (!panelOpener) panelOpener = document.activeElement;
    el.pback.hidden = false; el.apanel.hidden = false; document.body.classList.add("drawer-open");
    (el.apanel.querySelector("textarea") || el.pclose).focus({ preventScroll: true });
  }
  function closePanel() {
    if (el.apanel.hidden) return;
    el.pback.hidden = true; el.apanel.hidden = true; document.body.classList.remove("drawer-open");
    if (view.focusDomain) setFocus(null);
    panelOpener?.focus?.({ preventScroll: true }); panelOpener = null;
  }
  const isPanelOpen = () => !!el.apanel && !el.apanel.hidden;

  // One editor for both: a textarea, Save, Draft with me, and earlier versions.
  function iamEditor(scope, label, goalNames, current, onSaved) {
    const ta = h("textarea", { class: "iam-ta", rows: scope === "master" ? 5 : 3, maxlength: scope === "master" ? 1200 : 500, "aria-label": `I am, ${label}`, placeholder: "I am" }); ta.value = current || "";
    const msg = h("p", { class: "iam-msg", role: "status" });
    const drafts = h("div", { class: "iam-drafts" });
    const save = h("button", { type: "button", class: "dprimary" }, "Save");
    const draft = h("button", { type: "button", class: "dlink" }, "Draft with me");
    const hist = h("details", { class: "iam-hist" }, h("summary", {}, "Earlier versions"));
    const versions = iam.history.filter((r) => r.scope === scope && r.text !== current);
    if (!versions.length) hist.hidden = true;
    for (const r of versions.slice(0, 8)) { const b = h("button", { type: "button", class: "dlink small", "aria-label": "Use this earlier version" }, r.text.slice(0, 90)); b.addEventListener("click", () => { ta.value = r.text; ta.focus(); }); hist.append(b); }
    save.addEventListener("click", async () => {
      const t = ta.value.trim(); if (!t) { msg.textContent = "Write a line first."; return; }
      save.disabled = true;
      try { await ctx.saveIam({ scope, text: t }); await loadIam(); msg.textContent = "Saved."; onSaved(t); } catch { msg.textContent = "Couldn't save. Try again."; }
      save.disabled = false;
    });
    draft.addEventListener("click", async () => {
      draft.disabled = true; msg.textContent = "Drafting from your goals."; drafts.replaceChildren();
      const out = await ctx.draftIam(label, goalNames);
      draft.disabled = false;
      if (!out || !out.length) { msg.textContent = "The Guide is not available right now. Write your own, or try again later."; return; }
      msg.textContent = "Three drafts. Pick one to edit. Nothing is saved until you press Save.";
      for (const t of out) { const b = h("button", { type: "button", class: "iam-draft" }, h("span", { class: "iam-tag" }, "Draft"), t); b.addEventListener("click", () => { ta.value = t; ta.focus(); }); drafts.append(b); }
    });
    return h("div", { class: "iam-edit" }, ta, h("div", { class: "iam-row" }, save, draft), msg, drafts, hist);
  }

  async function openCenter() {
    await loadIam();
    const render = () => {
      const lines = iam.master.split("\n").map((x) => x.trim()).filter(Boolean);
      const ed = iamEditor("master", "my master statements", S().goals.filter((g) => g.status !== "parked").slice(0, 12).map((g) => g.name), iam.master, () => render());
      const edit = h("button", { type: "button", class: "dlink small iam-editbtn" }, lines.length ? "Edit" : "Write it"); 
      ed.hidden = lines.length > 0;
      edit.addEventListener("click", () => { ed.hidden = !ed.hidden; if (!ed.hidden) ed.querySelector("textarea").focus(); });
      el.pbody.replaceChildren(...[h("p", { class: "iam-kicker" }, ctx.demoBar ? "Sample" : "Me"), h("h2", { class: "iam-name" }, nameOf()),
        lines.length ? h("div", { class: "iam-poem" }, ...lines.map((x) => h("p", { class: "iam-line" }, x))) : h("p", { class: "iam-line iam-empty" }, "Write your first I am."),
        lines.length ? edit : null, ed].filter(Boolean));
    };
    render(); el.apanel.setAttribute("aria-label", "My I am"); showPanel();
  }
  async function openArea(id) {
    const d = S().domains.find((x) => x.id === id); if (!d) return;
    await loadIam();
    const render = () => {
      const goals = S().goals.filter((g) => g.domain === id && g.status !== "parked").sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
      const decl = (d.declaration || "").trim();
      const ed = iamEditor(id, d.label, goals.map((g) => g.name), decl, () => render());
      const edit = h("button", { type: "button", class: "dlink small iam-editbtn" }, decl ? "Edit" : `Write your I am for ${d.label}`);
      ed.hidden = !!decl;
      edit.addEventListener("click", () => { ed.hidden = !ed.hidden; if (!ed.hidden) ed.querySelector("textarea").focus(); });
      const list = h("ul", { class: "alist" }, ...goals.map((g) => { const b = h("button", { type: "button", class: "alist-row" }, h("span", { class: "alist-name" }, g.name), h("time", { datetime: g.due }, fullDate(g.due))); b.addEventListener("click", () => { closePanel(); ctx.openRoute(`goal/${g.id}`); }); return h("li", {}, b); }));
      el.pbody.replaceChildren(...[h("p", { class: "iam-kicker" }, d.label),
        decl ? h("h2", { class: "iam-head" }, decl) : h("div", { class: "iam-blank" }, h("h2", { class: "iam-head iam-empty" }, "I am"), h("p", { class: "iam-q" }, `Write your ${d.label} I am.`)),
        decl ? edit : null, ed, goals.length ? list : h("p", { class: "lempty" }, "No goals here yet.")].filter(Boolean));
    };
    render(); el.apanel.setAttribute("aria-label", `${d.label}, I am`); showPanel();
  }

  /* ---------- Principle ring ---------- */
  let progData = null;
  function principleList() {
    const si = progData && (progData.items || []).find((x) => Array.isArray(x.principles) && x.principles.length);
    return si ? si.principles.slice().sort((a, b) => a.n - b.n) : [];
  }
  function ringStats() {
    const cutoff = addDays(S().today, -90), ans = (S().answers || []).filter((a) => a.day >= cutoff);
    return principleList().map((p) => {
      const mine = ans.filter((a) => a.principle === p.n);
      return { n: p.n, title: p.title, note: p.note || "", use: p.use || "", count: mine.length, last: mine.map((a) => a.day).sort().pop() || "", goals: [...new Set(mine.map((a) => a.goal_id).filter(Boolean))] };
    });
  }
  function fillRing() { const list = ringStats(); if (list.length) flower.setRing(list, showPrinciple); }
  async function loadRing() { try { progData = await ctx.programs(); fillRing(); } catch { /* the ring simply stays out */ } }
  function hideRing() { el.rcard.hidden = true; }
  function showPrinciple(it) {
    const names = it.goals.map((id) => S().goals.find((g) => g.id === id)?.name).filter(Boolean);
    const first = (it.note.split(/(?<=[.!?])\s/)[0] || "").slice(0, 160);
    const use = h("button", { type: "button", class: "dprimary", id: "ring-use" }, "Use it today");
    use.addEventListener("click", () => { hideRing(); openToday({ principle: it.n }); });
    const x = h("button", { type: "button", class: "dlink small", "aria-label": "Close" }, "Close"); x.addEventListener("click", hideRing);
    el.rcard.replaceChildren(h("h3", {}, it.title), first ? h("p", {}, first) : null,
      h("p", { class: "rstat" }, it.count ? `Used ${it.count} ${it.count === 1 ? "time" : "times"} in 90 days. Last: ${fullDate(it.last)}.` : "Not used in the last 90 days."),
      names.length ? h("p", { class: "rgoals" }, `Goals: ${names.slice(0, 3).join(", ")}${names.length > 3 ? `, and ${names.length - 3} more` : ""}`) : null,
      S().sampleAnswers ? h("p", { class: "rsample" }, "Demo data") : null, h("div", { class: "rrow" }, use, x));
    el.rcard.hidden = false; use.focus({ preventScroll: true });
  }

  /* ---------- Draw ---------- */
  function fillSr() {
    const s = S(), dp = flower.domainProgress();
    el.sr.replaceChildren(h("h2", {}, "Goals by area"), ...s.domains.map((d) => h("div", {}, h("h3", {}, d.label),
      h("ul", {}, s.goals.filter((g) => g.domain === d.id).map((g) => h("li", {}, `${g.name}, due ${g.due}, ${g.status === "done" ? "done" : g.status === "parked" ? "parked" : "open"}`))))));
  }
  function fillChip() {
    const s = S(), m = momentum(), days = daysThisWeek();
    const word = m.kind === "up" ? "up this week" : m.kind === "down" ? "down this week" : m.kind === "flat" ? "steady this week" : m.kind === "new" ? "new this week" : "nothing yet this week";
    el.chip.textContent = `Week ${isoWeek(s.today)}`; el.chip.setAttribute("aria-label", `Week ${isoWeek(s.today)}: ${days} of 7 days, ${word}`);
  }
  // The landing answers three questions: where am I, what do I do now, am I moving.
  function areasOnTrack() {
    const s = S(); let on = 0, known = 0;
    for (const d of s.domains) { if (!s.goals.some((g) => g.domain === d.id) && !s.practices.some((p) => p.domain === d.id)) continue; const pc = paceStat(s, d.id); if (!pc) continue; known++; if (pc.pct >= 0) on++; }
    return { on, known };
  }
  function weekBars() {
    const s = S(), out = [];
    for (let w = 12; w >= 0; w--) { const start = addDays(s.weekStart, -7 * w); let sum = 0, n = 0; for (let k = 0; k < 7; k++) { const d = addDays(start, k); if (d > s.today) break; sum += completeness(d); n++; } out.push(n ? sum / n : 0); }
    return out;
  }
  let lineNumber;   // undefined until asked, "" when none is configured
  async function openLineLink() {
    const coarse = matchMedia("(pointer: coarse)").matches, openMenu = () => { el.setMenu(true); requestAnimationFrame(() => { el.nav.scrollTop = 0; }); };
    const draw = (num) => {
      const digits = (num || "").replace(/[^\d+]/g, "");
      const link = num && coarse ? h("a", { class: "lline", href: `sms:${digits}` }, "Open the Line") : h("button", { type: "button", class: "lline" }, "Open the Line", ...(num && !coarse ? [h("span", { class: "lnum" }, num)] : []));
      if (!(num && coarse)) link.addEventListener("click", openMenu);
      el.cta.replaceChildren(link);
    };
    draw(lineNumber || "");
    if (lineNumber === undefined && !ctx.demoBar) { try { lineNumber = (await api("GET", "line/optin")).number || ""; } catch { lineNumber = ""; } draw(lineNumber); }
  }
  const verdictText = () => verdictFor(goalsInView(), S().today);
  // The landing carries no verdict, no focus line and no button: the flower and the I ams only.
  function fillHub() {
    const st = steps(), done = st.filter(Boolean).length;
    flower.setCenter(0);
    flower.setHub({ number: "", ring: done / 3, label: "Open my I am" });
  }
  function draw() {
    const s = S();
    flower.setDomains(s.domains);
    const w = innerWidth, panel = !!view.focusDomain;
    flower.update(s.goals, { ...view, todayIso: s.today, inset: panel ? (w >= 900 ? { r: Math.min(610, w), b: 0 } : { r: 0, b: Math.round(innerHeight * 0.4) }) : { r: 0, b: 0 } });
  }
  function updateAll() {
    if (!flower) return;
    el.aura.querySelectorAll("i").forEach((n, i) => n.style.setProperty("--c", S().domains[i] ? dcolor(S(), S().domains[i].id) : "transparent"));
    draw(); fillRing(); fillHub(); fillIamStack(); fillSr();
    const w = S().wibg;
    document.documentElement.dataset.empty = S().checkins.some((c) => c.done) ? "0" : "1";
  }

  /* ---------- Keyboard ---------- */
  function onKey(e) {
    const a = document.activeElement, typing = a && a.matches("input, textarea, select, [contenteditable]");
    if (e.key === "Escape") {
      if (flower && flower.isGathered()) { flower.gather.close(); return; }
      if (isPanelOpen()) { closePanel(); return; }
      if (!el.rcard.hidden) { hideRing(); return; }
      if (!el.nav.hidden) { el.setMenu(false); el.menuBtn.focus(); return; }
      if (!el.tdrawer.hidden && !ctx.anyOpen()) { closeToday(); return; }
      if (!el.legend.hidden) { toggleLegend(false); return; }
      if (view.focusDomain && !ctx.anyOpen()) { setFocus(null); return; }
      if (typing && !ctx.anyOpen()) a.blur();
      return;
    }
    if (typing || e.metaKey || e.ctrlKey || e.altKey || ctx.anyOpen()) return;
  }

  /* ---------- Theme ---------- */
  function applyTheme(t) {
    document.documentElement.dataset.theme = t;
    const meta = document.querySelector('meta[name="color-scheme"]'); if (meta) meta.setAttribute("content", t === "dark" ? "dark" : "light");
    el.themeBtn.textContent = t === "dark" ? "Light" : "Dark";
    el.themeBtn.setAttribute("aria-label", t === "dark" ? "Switch to light theme" : "Switch to dark theme");
    lsSet("goals_theme", t);
  }

  return {
    build() {
      const root = buildShell();
      el.root = root;
      return root;
    },
    mounted() {
      applyTheme(document.documentElement.dataset.theme || "dark");
      el.themeBtn.addEventListener("click", () => applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"));
      document.addEventListener("keydown", onKey);
      updateAll();
      el.nav.querySelector("#bloom-replay")?.addEventListener("click", () => setTimeout(() => flower.replay(), 700));   // the Menu has faded away by then
      if (playIntro) { const fin = () => el.root.classList.remove("holding"); flower.intro({ chrome: [el.top, el.iams] }).then(fin, fin); setTimeout(fin, 12000); }
      el.caption.hidden = !!lsGet("goals_caption_seen");
    },
    update: updateAll,
    get flower() { return flower; },
    overlayEls: () => [el.ov.back, el.ov.box],
    openOverlay, closeOverlay, isOverlayOpen: () => !el.ov.box.hidden,
    setFocus, openToday, setPrompt, openCenter, openArea,
    fillSrOnly: fillSr,
  };
}
