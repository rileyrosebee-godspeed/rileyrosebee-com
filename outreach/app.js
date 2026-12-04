// Outreach field tool. All data comes from /outreach/api after sign-in.
"use strict";
(() => {
  const API = "/outreach/api/";
  const $ = (s, r = document) => r.querySelector(s);
  const OUTBOX = "outreach.outbox.v1";
  const DRAFT = "outreach.draft.";
  const CHECKS = "outreach.checks.v1";
  let data = { businesses: [], statuses: [], outcomes: [], fieldcard: null };
  let tab = "route";
  const openIds = new Set();
  let sheetFor = null;

  // ---------- helpers ----------
  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === "class") n.className = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) n.append(k.nodeType ? k : String(k));
    return n;
  };
  const chipClass = (s) => "chip s-" + String(s).toLowerCase().replace(/[^a-z]+/g, "-");
  const chip = (s) => el("span", { class: chipClass(s) }, s);
  const today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  const niceDate = (iso) => { if (!iso) return ""; const d = new Date(iso.length === 10 ? iso + "T12:00:00" : iso); return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }); };
  const niceTime = (iso) => new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const load = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full */ } };
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));

  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.classList.add("on");
    clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("on"), 1800);
  }
  function banner(msg) { const b = $("#banner"); b.textContent = msg || ""; b.hidden = !msg; }

  async function api(path, body) {
    const opt = body === undefined ? { credentials: "same-origin" }
      : { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
    const r = await fetch(API + path, opt);
    if (r.status === 401 && path !== "login") { showLogin(); throw new Error("signed out"); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error || "Something went wrong."); e.status = r.status; throw e; }
    return j;
  }

  // ---------- login ----------
  function showLogin() { $("#app").hidden = true; $("#login").hidden = false; $("#pw").focus(); }
  $("#login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const msg = $("#login-msg"); msg.textContent = "";
    const btn = e.target.querySelector("button"); btn.disabled = true;
    try {
      await api("login", { password: $("#pw").value });
      $("#pw").value = "";
      await start();
    } catch (err) { msg.textContent = err.message; }
    btn.disabled = false;
  });

  // ---------- data ----------
  const byId = (id) => data.businesses.find((b) => b.id === id);
  const active = () => data.businesses.filter((b) => !b.hold);

  async function refresh() {
    data = await api("data");
    applyOutbox();
    render();
  }
  async function start() {
    $("#login").hidden = true; $("#app").hidden = false;
    const fs = $("#fstatus");
    await refresh();
    if (fs.options.length === 1) for (const s of data.statuses) fs.append(el("option", { value: s }, s));
    flushOutbox();
  }

  // ---------- outbox: optimistic saves that retry quietly ----------
  function queue(item) { const q = load(OUTBOX, []); q.push(item); save(OUTBOX, q); }
  function applyOutbox() {
    for (const it of load(OUTBOX, [])) {
      const b = byId(it.id); if (!b) continue;
      if (it.kind === "visit" && !b.state.visits.some((v) => v.id === it.visit.id)) localVisit(b, it.visit);
      if (it.kind === "status") b.state.status = it.status;
      if (it.kind === "followup" && b.state.followUp) b.state.followUp.done = true;
    }
  }
  let flushing = false;
  async function flushOutbox() {
    if (flushing) return; flushing = true;
    let q = load(OUTBOX, []);
    while (q.length) {
      const it = q[0];
      try {
        const path = it.kind === "visit" ? "visit" : it.kind === "status" ? "status" : "followup";
        const body = it.kind === "visit" ? { id: it.id, visit: it.visit } : it.kind === "status" ? { id: it.id, status: it.status } : { id: it.id, done: true };
        const r = await api(path, body);
        const b = byId(it.id); if (b && r.state) b.state = r.state;
        q = load(OUTBOX, []); q.shift(); save(OUTBOX, q);
      } catch (err) {
        if (err.status && err.status < 500 && err.status !== 429) { // will never succeed: drop it, but say so
          q = load(OUTBOX, []); q.shift(); save(OUTBOX, q);
          banner("One change could not be saved: " + err.message);
          continue;
        }
        if (err.message !== "signed out") banner("Not saved yet. Your notes are kept on this phone and will save when you are back online.");
        flushing = false; setTimeout(flushOutbox, 15000); return;
      }
    }
    banner(""); flushing = false; render();
  }
  window.addEventListener("online", flushOutbox);

  function localVisit(b, v) {
    b.state.visits = [v, ...(b.state.visits || [])].sort((x, y) => (x.at < y.at ? 1 : -1));
    if (b.state.visits[0].id !== v.id) return;
    if (v.outcome === "Not interested") b.state.status = "Not a fit";
    else if (v.interest === "Hot") b.state.status = "Interested";
    else if (v.followUp || v.outcome === "No walk-in, will email") b.state.status = "Follow up";
    else if (v.outcome !== "Closed, try again") b.state.status = "Visited";
    b.state.followUp = v.followUp ? { date: v.followUp, action: v.next, done: false } : null;
  }

  // ---------- rendering ----------
  function render() {
    const list = active();
    const visited = list.filter((b) => (b.state.visits || []).length).length;
    $("#progress-text").textContent = `${visited} of ${list.length} visited`;
    $("#bar-fill").style.width = list.length ? `${(visited / list.length) * 100}%` : "0";
    renderRoute(); renderFollow(); renderAll();
  }

  function groupKey(b) { return b.added ? 99 : b.day; }
  function renderRoute() {
    const v = $("#view-route"); v.replaceChildren();
    const groups = new Map();
    for (const b of active()) { const k = groupKey(b); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(b); }
    for (const k of [...groups.keys()].sort((a, c) => a - c)) {
      const items = groups.get(k).sort((a, c) => a.order - c.order);
      const first = items[0];
      v.append(el("h2", { class: "day-head" }, first.added ? "Added later" : first.dayTitle));
      if (first.dayNote && !first.added) v.append(el("p", { class: "day-note" }, first.dayNote));
      items.forEach((b, i) => v.append(card(b, i + 1)));
    }
    if (!groups.size) v.append(el("p", { class: "empty" }, "No stops loaded yet."));
  }

  function card(b, n) {
    const d = el("details", { class: "card", id: typeof n === "number" ? "card-" + b.id : null, "data-id": b.id });
    if (openIds.has(b.id)) d.open = true;
    d.addEventListener("toggle", () => { d.open ? openIds.add(b.id) : openIds.delete(b.id); if (d.open && !d.querySelector(".body")) d.append(cardBody(b)); });
    d.append(el("summary", {},
      el("span", { class: "num" }, n ?? ""),
      el("span", { class: "name" }, b.name, b.priority ? el("span", { class: "flag" }, "  Priority") : ""),
      chip(b.state.status),
      el("span", { class: "sub" }, el("span", {}, b.town || ""), b.arrive ? el("span", {}, b.arrive) : "")));
    if (d.open) d.append(cardBody(b));
    return d;
  }

  function row(label, ...content) { return el("div", { class: "row" }, el("span", { class: "k" }, label), ...content); }

  function cardBody(b) {
    const checks = load(CHECKS, {});
    const c = checks[b.id] || {};
    const setCheck = (k) => (e) => { const all = load(CHECKS, {}); all[b.id] = { ...(all[b.id] || {}), [k]: e.target.checked }; save(CHECKS, all); };
    const telHref = (b.phone || "").replace(/[^0-9+]/g, "");
    const statusSel = el("select", { "aria-label": "Status for " + b.name, onchange: (e) => setStatus(b, e.target.value) },
      ...data.statuses.map((s) => el("option", { value: s, selected: s === b.state.status }, s)));
    const hist = (b.state.visits || []);
    return el("div", { class: "body" },
      row("Address", b.mapsUrl ? el("a", { class: "addr", href: b.mapsUrl, target: "_blank", rel: "noopener" }, b.address) : el("span", {}, b.address || "Confirm by phone"),
        b.addressNote ? el("p", { class: "day-note" }, b.addressNote) : ""),
      row("Phone", telHref.length >= 10 ? el("a", { class: "tel", href: "tel:" + telHref }, b.phone) : el("span", {}, b.phone || "Confirm by phone")),
      row("Ask for", b.ask || "Ask for the owner or manager."),
      row("Hours", b.hours || "Confirm by phone"),
      b.arrive ? row("Best time to stop by", b.arrive) : "",
      row("Walk-in?", b.walkIn ? "Yes" : el("span", {}, "No public location, email or mail instead. ", b.contact || "")),
      b.opener ? row("Say this (20 seconds)", el("p", { class: "say" }, b.opener)) : "",
      b.finding ? row("Best thing to mention", b.finding) : "",
      row("Status", statusSel),
      b.hasPdf ? el("div", { class: "actions" }, el("a", { class: "btn", href: API + "pdf/" + encodeURIComponent(b.id), target: "_blank", rel: "noopener" }, "Open the audit")) : "",
      row("Before you go",
        el("label", { class: "check" }, el("input", { type: "checkbox", checked: !!c.printed, onchange: setCheck("printed") }), "Audit printed"),
        el("label", { class: "check" }, el("input", { type: "checkbox", checked: !!c.card, onchange: setCheck("card") }), "Card included")),
      el("div", { class: "actions" }, el("button", { type: "button", class: "btn primary big", onclick: () => openSheet(b) }, "Log this visit")),
      hist.length ? row("Visit history", el("ul", { class: "history" }, ...hist.map((v) => el("li", {},
        el("div", { class: "when" }, niceTime(v.at)),
        el("div", {}, el("strong", {}, v.outcome), v.interest ? `. ${v.interest}` : ""),
        v.who ? el("div", {}, "Spoke with: ", v.who) : "",
        v.notes ? el("div", {}, v.notes) : "",
        v.contact ? el("div", {}, "Contact: ", v.contact) : "",
        v.followUp ? el("div", {}, "Follow up ", niceDate(v.followUp), v.next ? `: ${v.next}` : "") : (v.next ? el("div", {}, "Next: ", v.next) : ""))))) : "",
      b.added ? el("div", { class: "actions" }, el("button", { type: "button", class: "btn ghost", onclick: () => removeAdded(b) }, "Remove this business")) : "");
  }

  function renderFollow() {
    const v = $("#view-follow"); v.replaceChildren();
    const t = today();
    const items = active().filter((b) => b.state.followUp && !b.state.followUp.done)
      .sort((a, c) => (a.state.followUp.date < c.state.followUp.date ? -1 : 1));
    const groups = [["Overdue", items.filter((b) => b.state.followUp.date < t)],
      ["Today", items.filter((b) => b.state.followUp.date === t)],
      ["Upcoming", items.filter((b) => b.state.followUp.date > t)]];
    for (const [title, list] of groups) {
      if (!list.length) continue;
      v.append(el("h2", { class: "group-h" }, title));
      for (const b of list) {
        const f = b.state.followUp;
        v.append(el("div", { class: "fu" },
          el("button", { type: "button", class: "open", onclick: () => jumpTo(b.id) },
            el("div", { class: "name" }, b.name),
            el("div", {}, f.action || "Follow up"),
            el("div", { class: "when" + (title === "Overdue" ? " overdue" : "") }, niceDate(f.date))),
          el("button", { type: "button", class: "btn ghost", onclick: () => markDone(b) }, "Done")));
      }
    }
    if (!items.length) v.append(el("p", { class: "empty" }, "Nothing to follow up yet."));
  }

  function renderAll() {
    const q = $("#q").value.trim().toLowerCase();
    const fs = $("#fstatus").value;
    const host = $("#all-list"); host.replaceChildren();
    const list = active().filter((b) => (!fs || b.state.status === fs) &&
      (!q || `${b.name} ${b.town} ${b.address}`.toLowerCase().includes(q)))
      .sort((a, c) => a.name.localeCompare(c.name));
    list.forEach((b) => host.append(card(b, "")));
    if (!list.length) host.append(el("p", { class: "empty" }, "No matches."));
    const hold = data.businesses.filter((b) => b.hold);
    const hl = $("#hold-list"); hl.replaceChildren();
    if (!hold.length) hl.append(el("p", { class: "empty" }, "Nothing on hold."));
    hold.forEach((b) => hl.append(el("div", { class: "row" }, el("strong", {}, b.name), el("div", {}, b.holdReason || ""))));
  }
  $("#q").addEventListener("input", renderAll);
  $("#fstatus").addEventListener("change", renderAll);

  function jumpTo(id) {
    setTab("route"); openIds.add(id); renderRoute();
    const c = $("#card-" + CSS.escape(id)); if (c) { c.open = true; c.scrollIntoView({ behavior: "smooth", block: "start" }); }
  }

  // ---------- actions ----------
  function setStatus(b, s) {
    b.state.status = s; queue({ kind: "status", id: b.id, status: s }); render(); toast("Status saved"); flushOutbox();
  }
  function markDone(b) {
    if (b.state.followUp) b.state.followUp.done = true;
    queue({ kind: "followup", id: b.id }); render(); toast("Marked done"); flushOutbox();
  }
  async function removeAdded(b) {
    try { await api("remove-added", { id: b.id }); toast("Removed"); await refresh(); } catch (e) { banner(e.message); }
  }

  // ---------- log sheet ----------
  const sheet = $("#sheet");
  let pick = { outcome: "", interest: "" };
  function buildChoices() {
    const o = $("#outcomes"), i = $("#interest");
    if (o.querySelector(".choice")) return;
    for (const s of data.outcomes) o.append(el("button", { type: "button", class: "choice", "aria-pressed": "false", "data-v": s, onclick: () => choose("outcome", s) }, s));
    for (const s of ["Cold", "Warm", "Hot"]) i.append(el("button", { type: "button", class: "choice", "aria-pressed": "false", "data-v": s, onclick: () => choose("interest", s) }, s));
  }
  function choose(kind, v) {
    pick[kind] = pick[kind] === v ? "" : v;
    const box = kind === "outcome" ? $("#outcomes") : $("#interest");
    box.querySelectorAll(".choice").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.v === pick[kind])));
    keepDraft();
  }
  const fields = ["l-who", "l-notes", "l-contact", "l-follow", "l-next"];
  function keepDraft() {
    if (!sheetFor) return;
    const d = { ...pick }; fields.forEach((f) => (d[f] = $("#" + f).value));
    save(DRAFT + sheetFor.id, d);
  }
  function openSheet(b) {
    buildChoices(); sheetFor = b;
    $("#sheet-biz").textContent = b.name;
    const d = load(DRAFT + b.id, {});
    pick = { outcome: d.outcome || "", interest: d.interest || "" };
    fields.forEach((f) => ($("#" + f).value = d[f] || ""));
    $("#outcomes").querySelectorAll(".choice").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.v === pick.outcome)));
    $("#interest").querySelectorAll(".choice").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.v === pick.interest)));
    $("#log-msg").textContent = "";
    sheet.showModal();
  }
  fields.forEach((f) => $("#" + f).addEventListener("input", keepDraft));
  $("#quick").addEventListener("click", (e) => {
    const n = e.target.dataset.days; if (n === undefined) return;
    $("#l-follow").value = n === "0" ? "" : addDays(Number(n)); keepDraft();
  });
  $("#sheet-close").addEventListener("click", () => sheet.close());
  $("#log-form").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!pick.outcome) { $("#log-msg").textContent = "Pick an outcome first."; return; }
    const b = sheetFor;
    const visit = { id: uuid(), at: new Date().toISOString(), outcome: pick.outcome, interest: pick.interest,
      who: $("#l-who").value.trim(), notes: $("#l-notes").value.trim(), contact: $("#l-contact").value.trim(),
      followUp: $("#l-follow").value, next: $("#l-next").value.trim() };
    localVisit(b, visit);
    queue({ kind: "visit", id: b.id, visit });
    localStorage.removeItem(DRAFT + b.id);
    sheet.close(); openIds.add(b.id); render(); toast("Saved");
    flushOutbox();
  });

  // ---------- menu, tabs, field card ----------
  function setTab(t) {
    tab = t;
    document.querySelectorAll(".tabs button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === t)));
    for (const n of ["route", "follow", "all"]) $("#view-" + n).hidden = n !== t;
    window.scrollTo({ top: 0 });
  }
  document.querySelectorAll(".tabs button").forEach((b) => b.addEventListener("click", () => setTab(b.dataset.tab)));
  const menu = $("#menu");
  const closeMenu = () => (menu.open = false);
  document.addEventListener("click", (e) => { if (!menu.contains(e.target)) closeMenu(); });
  $("#m-export").addEventListener("click", closeMenu);
  $("#m-add").addEventListener("click", () => { closeMenu(); setTab("all"); $("#a-name").focus(); $("#add-form").scrollIntoView({ block: "start" }); });
  $("#m-card").addEventListener("click", () => {
    closeMenu();
    const fc = data.fieldcard || {}; const body = $("#fc-body"); body.replaceChildren();
    body.append(el("h3", {}, "Say this"), el("p", { class: "open-line" }, fc.opener || ""),
      el("h3", {}, "If they say"),
      ...(fc.answers || []).map(([q, a]) => el("p", {}, el("strong", {}, q), el("br"), a)),
      el("h3", {}, "The rule"), el("p", { class: "rule" }, fc.rule || "Leave the audit. Say thank you. Go. Never push."),
      el("h3", {}, "Before you leave"), el("p", {}, fc.ask || "Ask for the owner's name and the best way to follow up."));
    $("#card-dialog").showModal();
  });
  $("#fc-close").addEventListener("click", () => $("#card-dialog").close());
  $("#m-logout").addEventListener("click", async () => {
    closeMenu();
    try { await api("logout", {}); } catch { /* still sign out locally */ }
    data = { businesses: [], statuses: [], outcomes: [], fieldcard: null };
    $("#view-route").replaceChildren(); showLogin();
  });
  $("#add-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = $("#a-name").value.trim();
    if (!name) { $("#a-name").focus(); return; }
    try {
      await api("add", { name, town: $("#a-town").value, address: $("#a-address").value, phone: $("#a-phone").value, notes: $("#a-notes").value });
      e.target.reset(); toast("Added"); await refresh();
    } catch (err) { banner(err.message); }
  });

  // ---------- boot ----------
  api("me").then(start).catch(() => showLogin());
})();
