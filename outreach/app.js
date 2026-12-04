// Outreach field tool. All data comes from /outreach/api after sign-in.
// A copy is kept on this phone (localStorage) so cards open with no signal;
// changes wait in an outbox and sync when signal returns.
"use strict";
(() => {
  const API = "/outreach/api/";
  const $ = (s, r = document) => r.querySelector(s);
  const OUTBOX = "outreach.outbox.v1";
  const DRAFT = "outreach.draft.";
  const CHECKS = "outreach.checks.v1";
  const CACHE = "outreach.cache.v2";
  const POS = "outreach.pos.v2";
  const MODE = "outreach.mode.v2";
  const NEAR = "outreach.near.v2";
  const TZ = "America/Denver";
  let data = { businesses: [], statuses: [], outcomes: [], fieldcard: null, queue: null };
  let tab = "queue";
  let mode = localStorage.getItem(MODE) === "list" ? "list" : "cards";
  let near = localStorage.getItem(NEAR) === "1";
  let here = null; // current location: memory only, never stored or sent
  let deckIds = [];
  let cur = 0;
  const openIds = new Set();
  let sheetFor = null;
  let sheetFromDeck = false;
  let offlineMode = false; // true while showing the copy saved on this phone

  // ---------- helpers ----------
  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === "class") n.className = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false && k !== "") n.append(k.nodeType ? k : String(k));
    return n;
  };
  const chipClass = (s) => "chip s-" + String(s).toLowerCase().replace(/[^a-z]+/g, "-");
  const chip = (s) => el("span", { class: chipClass(s) }, s);
  const parts = (d, opt) => Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: TZ, ...opt }).formatToParts(d).map((x) => [x.type, x.value]));
  const dayKey = (d = new Date()) => { const p = parts(new Date(d), { year: "numeric", month: "2-digit", day: "2-digit" }); return `${p.year}-${p.month}-${p.day}`; };
  const today = () => dayKey();
  const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return dayKey(d); };
  const niceDate = (iso) => { if (!iso) return ""; const d = new Date(iso.length === 10 ? iso + "T12:00:00" : iso); return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }); };
  const niceTime = (iso) => new Date(iso).toLocaleString(undefined, { timeZone: TZ, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const clock = (iso) => new Date(iso).toLocaleTimeString(undefined, { timeZone: TZ, hour: "numeric", minute: "2-digit" });
  const load = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full */ } };
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
  const typing = () => { const a = document.activeElement; return !!a && (a.tagName === "TEXTAREA" || a.tagName === "SELECT" || (a.tagName === "INPUT" && !["checkbox", "radio", "button"].includes(a.type))); };
  const dialogOpen = () => !!document.querySelector("dialog[open]");
  const ext = { target: "_blank", rel: "noopener noreferrer" };

  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.classList.add("on");
    clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("on"), 2200);
  }
  function banner(msg) { const b = $("#banner"); b.textContent = msg || ""; b.hidden = !msg; }

  class Offline extends Error {}
  async function api(path, body) {
    const opt = body === undefined ? { credentials: "same-origin" }
      : { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
    let r;
    try { r = await fetch(API + path, opt); } catch { throw new Offline("No signal."); }
    if (r.status === 401 && path !== "login") { signedOut(); throw new Error("signed out"); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error || "Something went wrong."); e.status = r.status; throw e; }
    return j;
  }

  // ---------- login ----------
  function showLogin(msg) { $("#app").hidden = true; $("#login").hidden = false; document.body.classList.remove("deck-mode"); $("#login-msg").textContent = msg || ""; $("#pw").focus(); }
  // The outbox is kept on purpose: unsynced notes send after the next sign-in.
  function signedOut() { localStorage.removeItem(CACHE); clearPdfCache(); showLogin(); }
  $("#login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const msg = $("#login-msg"); msg.textContent = "";
    const btn = e.target.querySelector("button"); btn.disabled = true;
    try {
      await api("login", { password: $("#pw").value });
      $("#pw").value = "";
      await start();
    } catch (err) { msg.textContent = err instanceof Offline ? "No signal. Try again when you are back online." : err.message; }
    btn.disabled = false;
  });

  // ---------- data ----------
  const byId = (id) => data.businesses.find((b) => b.id === id);
  const live = () => data.businesses.filter((b) => !b.hold);
  const isActive = (b) => !b.hold && b.state.status === "To visit";

  // Priority order: Riley's saved order, then anything new in seed rank order.
  function orderIds() {
    const known = new Set(data.businesses.map((b) => b.id));
    const base = (data.queue || []).filter((id) => known.has(id));
    const seen = new Set(base);
    const rest = data.businesses.filter((b) => !seen.has(b.id)).sort((a, c) => (a.rank ?? 999) - (c.rank ?? 999)).map((b) => b.id);
    return [...base, ...rest];
  }
  const activeOrder = () => orderIds().map(byId).filter((b) => b && isActive(b));
  const priorityOf = (id) => activeOrder().findIndex((b) => b.id === id) + 1;

  function miles(b) {
    if (!here || typeof b.lat !== "number" || typeof b.lng !== "number") return null;
    const R = 3958.8, rad = Math.PI / 180;
    const dLat = (b.lat - here.lat) * rad, dLng = (b.lng - here.lng) * rad;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(here.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }
  const milesLabel = (m) => (m < 10 ? Math.max(m, 0.1).toFixed(1) : String(Math.round(m))) + " mi";
  function deckOrder() {
    const list = activeOrder();
    if (!near || !here) return list;
    const withD = list.filter((b) => miles(b) !== null).sort((a, c) => miles(a) - miles(c));
    return [...withD, ...list.filter((b) => miles(b) === null)];
  }

  function persist() { save(CACHE, { at: Date.now(), data }); }
  async function refresh() {
    data = await api("data");
    if (offlineMode) { offlineMode = false; banner(""); }
    applyOutbox(); persist(); render();
  }
  async function reconnect() { if (offlineMode) { try { await refresh(); } catch { /* still no signal */ } } }
  async function start(offlineData) {
    $("#login").hidden = true; $("#app").hidden = false;
    if (offlineData) { data = offlineData; offlineMode = true; applyOutbox(); render(); banner("No signal. Showing the copy saved on this phone."); }
    else await refresh();
    const fs = $("#fstatus");
    if (fs.options.length === 1) for (const s of data.statuses) fs.append(el("option", { value: s }, s));
    if (near) locate(false);
    flushOutbox();
  }

  // ---------- outbox: optimistic saves that retry quietly ----------
  function queue(item) {
    let q = load(OUTBOX, []);
    if (item.kind === "order") q = q.filter((x) => x.kind !== "order"); // only the latest order matters
    q.push({ ...item, qid: uuid() }); save(OUTBOX, q); syncPill();
  }
  const dropItem = (qid) => save(OUTBOX, load(OUTBOX, []).filter((x) => x.qid !== qid));
  function applyOutbox() {
    for (const it of load(OUTBOX, [])) {
      if (it.kind === "order") { data.queue = it.ids; continue; }
      const b = byId(it.id); if (!b) continue;
      if (it.kind === "visit" && !b.state.visits.some((v) => v.id === it.visit.id)) localVisit(b, it.visit);
      if (it.kind === "status") b.state.status = it.status;
      if (it.kind === "followup" && b.state.followUp) b.state.followUp.done = true;
    }
  }
  function syncPill(offline) {
    const n = load(OUTBOX, []).length;
    const p = $("#sync");
    if (n) { p.hidden = false; p.className = "sync"; p.textContent = `${n} waiting to sync`; }
    else if (offline || offlineMode || !navigator.onLine) { p.hidden = false; p.className = "sync off"; p.textContent = "No signal"; }
    else p.hidden = true;
  }
  let flushing = null;
  function flushOutbox() { if (!flushing) flushing = doFlush().finally(() => { flushing = null; }); return flushing; }
  async function doFlush() {
    let changed = false;
    for (;;) {
      const it = load(OUTBOX, [])[0];
      if (!it) break;
      try {
        const map = { visit: ["visit", { id: it.id, visit: it.visit }], status: ["status", { id: it.id, status: it.status }],
          followup: ["followup", { id: it.id, done: true }], order: ["order", { ids: it.ids }] };
        const [path, body] = map[it.kind];
        const r = await api(path, body);
        dropItem(it.qid); changed = true;
        if (it.kind === "order") { if (!load(OUTBOX, []).some((x) => x.kind === "order")) data.queue = r.queue; }
        else { const b = byId(it.id); if (b && r.state) b.state = r.state; }
      } catch (err) {
        if (err.status && err.status < 500 && err.status !== 429) { // will never succeed: drop it, but say so
          dropItem(it.qid);
          banner("One change could not be saved: " + err.message);
          continue;
        }
        syncPill(err instanceof Offline);
        clearTimeout(doFlush.t); doFlush.t = setTimeout(flushOutbox, 15000);
        return false;
      }
    }
    if (changed) { applyOutbox(); persist(); render(); }
    if (changed) reconnect();
    syncPill(); return true;
  }
  window.addEventListener("online", () => { syncPill(); flushOutbox().then(reconnect); });
  window.addEventListener("offline", () => syncPill(true));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || $("#app").hidden) return;
    flushOutbox().then(reconnect); if (near) locate(false); updateOpenLabels();
  });

  function localVisit(b, v) {
    b.state.visits = [v, ...(b.state.visits || [])].sort((x, y) => (x.at < y.at ? 1 : -1));
    if (b.state.visits[0].id !== v.id) return;
    if (v.outcome === "Not interested") b.state.status = "Not a fit";
    else if (v.interest === "Hot") b.state.status = "Interested";
    else if (v.followUp || v.outcome === "No walk-in, will email") b.state.status = "Follow up";
    else if (v.outcome !== "Closed, try again") b.state.status = "Visited";
    b.state.followUp = v.followUp ? { date: v.followUp, action: v.next, done: false } : null;
  }

  // ---------- open now ----------
  function openLabel(b) {
    const spec = b.hoursSpec;
    if (!spec) return null;
    const p = parts(new Date(), { weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false });
    const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday);
    const min = (p.hour === "24" ? 0 : Number(p.hour)) * 60 + Number(p.minute);
    for (const [o, c] of spec[String(wd)] || []) {
      if (min >= o && min < c) {
        if (o === 0 && c >= 1440) return ["Open now", "open"];
        return c - min <= 60 ? ["Closes soon", "soon"] : ["Open now", "open"];
      }
    }
    return ["Closed", "closed"];
  }
  function hoursText(b) {
    const h = b.hours || "";
    if (!b.hoursSpec && !/confirm by phone/i.test(h)) return (h ? h.replace(/\.?\s*$/, ". ") : "") + "Confirm by phone.";
    return h || "Confirm by phone.";
  }
  function hoursBlock(b) {
    const l = openLabel(b);
    return el("div", { class: "hours-line" }, el("span", {}, hoursText(b)),
      l ? el("span", { class: "ol " + l[1], "data-ol": b.id }, l[0]) : "");
  }
  function updateOpenLabels() {
    document.querySelectorAll("[data-ol]").forEach((n) => {
      const b = byId(n.dataset.ol); const l = b && openLabel(b);
      if (l) { n.textContent = l[0]; n.className = "ol " + l[1]; }
    });
  }
  setInterval(updateOpenLabels, 60000);
  setInterval(() => { if (offlineMode) reconnect(); }, 30000);

  // ---------- shared card pieces ----------
  function sec(label, ...content) { return el("div", { class: "sec" }, label ? el("span", { class: "k" }, label) : "", ...content); }

  function actions(b) {
    const items = [];
    const sites = b.sites || [];
    if (sites.length === 1) items.push(el("a", { class: "act primary", href: sites[0].url, ...ext }, "Website", el("small", {}, sites[0].label)));
    else if (sites.length > 1) sites.forEach((s) => items.push(el("a", { class: "act primary wide", href: s.url, ...ext }, s.label)));
    else items.push(el("span", { class: "act none" }, "No website found"),
      el("a", { class: "act", href: b.listingUrl || b.mapsUrl || "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(b.name + " " + (b.town || "")), ...ext }, "Google listing"));
    items.push(b.directionsUrl ? el("a", { class: "act", href: b.directionsUrl, ...ext }, "Directions")
      : el("span", { class: "act none" }, "No address. Confirm by phone."));
    const tel = (b.phone || "").replace(/[^0-9+]/g, "");
    items.push(tel.length >= 10 ? el("a", { class: "act", href: "tel:" + tel }, "Call", el("small", {}, b.phone)) : el("span", { class: "act none" }, "No phone listed"));
    items.push(b.hasPdf ? el("a", { class: "act", href: API + "pdf/" + encodeURIComponent(b.id), ...ext, onclick: (e) => openPdf(e, b) }, "Audit PDF")
      : el("span", { class: "act none" }, "No audit"));
    const box = el("div", { class: "acts" + (sites.length === 1 ? " four" : "") }, ...items);
    return el("div", {}, box, b.siteNote ? el("p", { class: "note" }, b.siteNote) : "");
  }

  function checklist(b) {
    const c = load(CHECKS, {})[b.id] || {};
    const setCheck = (k) => (e) => { const all = load(CHECKS, {}); all[b.id] = { ...(all[b.id] || {}), [k]: e.target.checked }; save(CHECKS, all); };
    return sec("Before you go",
      el("label", { class: "check" }, el("input", { type: "checkbox", checked: !!c.printed, onchange: setCheck("printed") }), "Audit printed"),
      el("label", { class: "check" }, el("input", { type: "checkbox", checked: !!c.card, onchange: setCheck("card") }), "Card included"));
  }

  function history(b) {
    const hist = b.state.visits || [];
    return hist.length ? sec("Visit history", el("ul", { class: "history" }, ...hist.map((v) => el("li", {},
      el("div", { class: "when" }, niceTime(v.at)),
      el("div", {}, el("strong", {}, v.outcome), v.interest ? `. ${v.interest}` : ""),
      v.who ? el("div", {}, "Spoke with: ", v.who) : "",
      v.notes ? el("div", {}, v.notes) : "",
      v.contact ? el("div", {}, "Contact: ", v.contact) : "",
      v.followUp ? el("div", {}, "Follow up ", niceDate(v.followUp), v.next ? `: ${v.next}` : "") : (v.next ? el("div", {}, "Next: ", v.next) : ""))))) : "";
  }

  function statusSelect(b) {
    return sec("Status", el("select", { "aria-label": "Status for " + b.name, onchange: (e) => setStatus(b, e.target.value) },
      ...data.statuses.map((s) => el("option", { value: s, selected: s === b.state.status }, s))));
  }

  function addressBlock(b) {
    const m = miles(b);
    return sec("Address",
      b.mapsUrl ? el("a", { class: "addr", href: b.mapsUrl, ...ext }, b.address) : el("span", {}, b.address || "Confirm by phone"),
      near && m !== null ? el("p", { class: "note" }, el("span", { class: "dist" }, milesLabel(m)), " away, straight line") : "",
      b.addressNote ? el("p", { class: "note" }, b.addressNote) : "",
      !b.walkIn ? el("p", { class: "note" }, el("strong", {}, "No public walk-in. Email or mail instead. "), b.contact || "") : "");
  }

  // ---------- swipe deck ----------
  function slide(b, n, total) {
    const m = miles(b);
    return el("article", { class: "slide", "data-id": b.id, "aria-label": `${b.name}, ${n} of ${total}` },
      el("div", { class: "s-head" }, el("div", {}, el("h2", { class: "s-name" }, b.name), el("p", { class: "s-town" }, b.town || ""))),
      el("div", { class: "s-meta" }, chip(b.state.status), near && here ? el("span", { class: "prio" }, `Priority ${priorityOf(b.id)}`) : "",
        near && m !== null ? el("span", { class: "dist" }, milesLabel(m)) : ""),
      addressBlock(b),
      el("div", { class: "ask" }, el("span", { class: "k" }, "Who to ask for"), el("p", {}, b.ask || "Ask for the owner or manager.")),
      sec("Hours", hoursBlock(b)),
      actions(b),
      b.opener ? sec("Say this", el("p", { class: "say" }, b.opener)) : "",
      b.finding ? sec("Best thing to mention", el("p", { class: "say" }, b.finding)) : "",
      checklist(b),
      sec("Order",
        el("div", { class: "reorder" },
          el("button", { type: "button", class: "btn primary wide", onclick: () => doNext(b) }, "Do this one next"),
          el("button", { type: "button", class: "btn", onclick: () => moveTo(b, "top") }, "Move to top"),
          el("button", { type: "button", class: "btn", onclick: () => moveTo(b, "bottom") }, "Move to bottom"))),
      statusSelect(b),
      history(b));
  }

  const deck = $("#deck");
  function renderDeck() {
    const list = deckOrder();
    deckIds = list.map((b) => b.id);
    deck.replaceChildren();
    if (!list.length) {
      deck.append(el("div", { class: "deck-empty" }, el("p", { class: "say" }, "Everyone in the queue is done. Nice work."),
        el("p", { class: "note" }, "Find past stops in List view under Done.")));
      cur = 0; posText(); return;
    }
    list.forEach((b, i) => deck.append(slide(b, i + 1, list.length)));
    const p = load(POS, {});
    let i = deckIds.indexOf(p.id);
    if (i < 0) i = Math.min(Math.max(p.idx || 0, 0), list.length - 1);
    goTo(i, false);
  }
  function posText() {
    const total = deckIds.length;
    $("#pos").textContent = total ? `${near && here ? "Nearest" : "Priority"} ${cur + 1} of ${total}` : "Queue is empty";
    $("#pos-fill").style.width = total ? `${((cur + 1) / total) * 100}%` : "0";
    $("#f-back").disabled = cur <= 0;
    $("#f-next").disabled = cur >= total - 1;
    $("#f-log").disabled = $("#f-skip").disabled = !total;
  }
  function goTo(i, smooth = true) {
    if (!deckIds.length) return;
    cur = Math.min(Math.max(i, 0), deckIds.length - 1);
    save(POS, { id: deckIds[cur], idx: cur });
    posText();
    const w = deck.clientWidth;
    if (w) deck.scrollTo({ left: cur * w, behavior: smooth ? "smooth" : "instant" });
  }
  let scrollT;
  deck.addEventListener("scroll", () => {
    clearTimeout(scrollT);
    scrollT = setTimeout(() => {
      const w = deck.clientWidth; if (!w || !deckIds.length) return;
      const i = Math.round(deck.scrollLeft / w);
      if (i !== cur) { cur = Math.min(Math.max(i, 0), deckIds.length - 1); save(POS, { id: deckIds[cur], idx: cur }); posText(); }
    }, 90);
  }, { passive: true });
  window.addEventListener("resize", () => { if (mode === "cards" && tab === "queue") goTo(cur, false); });
  // No accidental swipes while typing or picking a date.
  deck.addEventListener("focusin", () => { if (typing()) deck.classList.add("locked"); });
  deck.addEventListener("focusout", () => setTimeout(() => { if (!typing()) deck.classList.remove("locked"); }, 0));
  document.addEventListener("keydown", (e) => {
    if (tab !== "queue" || mode !== "cards" || dialogOpen() || typing() || $("#app").hidden) return;
    if (e.key === "ArrowRight") { e.preventDefault(); goTo(cur + 1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); goTo(cur - 1); }
  });
  $("#f-next").addEventListener("click", () => goTo(cur + 1));
  $("#f-back").addEventListener("click", () => goTo(cur - 1));
  $("#f-log").addEventListener("click", () => { const b = byId(deckIds[cur]); if (b) openSheet(b, true); });
  $("#f-skip").addEventListener("click", () => {
    const b = byId(deckIds[cur]); if (!b) return;
    const nextId = deckIds[cur + 1];
    moveTo(b, "bottom", true);
    save(POS, { id: nextId || deckIds[0], idx: cur });
    render(); toast("Skipped for now. Moved to the bottom.");
  });

  // ---------- reorder ----------
  function setOrder(ids) { data.queue = ids; queue({ kind: "order", ids }); persist(); flushOutbox(); }
  function moveTo(b, where, quiet) {
    const ids = orderIds().filter((x) => x !== b.id);
    if (where === "top") ids.unshift(b.id); else ids.push(b.id);
    setOrder(ids);
    if (!quiet) {
      if (tab === "queue" && mode === "cards") save(POS, { id: deckIds[cur + 1] || deckIds[cur - 1] || "", idx: cur });
      render(); toast(where === "top" ? "Moved to the top" : "Moved to the bottom");
    }
  }
  function doNext(b) {
    moveTo(b, "top", true);
    if (near) { near = false; here = null; localStorage.setItem(NEAR, "0"); }
    save(POS, { id: b.id, idx: 0 });
    render(); toast("This one is next");
  }
  function moveActive(id, delta) {
    // Swap with the neighboring active stop, keeping done stops where they are.
    const ids = orderIds(); const act = activeOrder().map((b) => b.id);
    const i = act.indexOf(id), j = i + delta;
    if (i < 0 || j < 0 || j >= act.length) return;
    const a = ids.indexOf(act[i]), c = ids.indexOf(act[j]);
    [ids[a], ids[c]] = [ids[c], ids[a]];
    setOrder(ids); render();
    const btn = document.querySelector(`.qrow[data-id="${CSS.escape(id)}"] .updown[data-d="${delta}"]`);
    if (btn && !btn.disabled) btn.focus();
  }
  function orderFromList() {
    const act = [...$("#qlist").children].map((li) => li.dataset.id).filter(Boolean);
    const actSet = new Set(act);
    const rest = orderIds().filter((id) => !actSet.has(id));
    setOrder([...act, ...rest]); render(); toast("Order saved");
  }

  // Touch drag on the handle, using pointer events (no library). Listeners sit on
  // the window, because moving the row in the list would drop pointer capture.
  function startDrag(e, li) {
    if (near) return;
    e.preventDefault();
    const pid = e.pointerId;
    li.classList.add("dragging");
    const list = $("#qlist");
    const startOrder = [...list.children].map((x) => x.dataset.id).join();
    const move = (ev) => {
      if (ev.pointerId !== pid) return;
      ev.preventDefault();
      const y = ev.clientY;
      const sibs = [...list.children].filter((x) => x !== li);
      let before = null;
      for (const s of sibs) { const r = s.getBoundingClientRect(); if (y < r.top + r.height / 2) { before = s; break; } }
      if (before !== li.nextSibling) list.insertBefore(li, before);
      if (y < 80) window.scrollBy(0, -12); else if (y > innerHeight - 80) window.scrollBy(0, 12);
    };
    const end = (ev) => {
      if (ev.pointerId !== pid) return;
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", end); window.removeEventListener("pointercancel", end);
      li.classList.remove("dragging");
      if ([...list.children].map((x) => x.dataset.id).join() !== startOrder) orderFromList();
    };
    window.addEventListener("pointermove", move, { passive: false }); window.addEventListener("pointerup", end); window.addEventListener("pointercancel", end);
  }

  // ---------- list view ----------
  function renderList() {
    const list = deckOrder();
    $("#list-hint").textContent = near ? "Sorted by distance. Turn off Near me to drag or move stops." : "Drag the Move handle, or use Up and Down. Tap a name to open its card.";
    const ol = $("#qlist"); ol.replaceChildren();
    list.forEach((b, i) => {
      const m = miles(b);
      const li = el("li", { class: "qrow", "data-id": b.id });
      li.append(
        el("button", { type: "button", class: "handle", "aria-label": "Drag to reorder " + b.name, disabled: near, onpointerdown: (e) => startDrag(e, li) }, "Move"),
        el("button", { type: "button", class: "qopen", onclick: () => openInDeck(b.id) },
          el("span", { class: "name" }, `${i + 1}. ${b.name}`),
          el("span", { class: "sub" }, [b.town, near && m !== null ? milesLabel(m) : "", openLabel(b)?.[0] || ""].filter(Boolean).join(", "))),
        el("button", { type: "button", class: "updown", "data-d": "-1", "aria-label": "Move " + b.name + " up", disabled: near || i === 0, onclick: () => moveActive(b.id, -1) }, "Up"),
        el("button", { type: "button", class: "updown", "data-d": "1", "aria-label": "Move " + b.name + " down", disabled: near || i === list.length - 1, onclick: () => moveActive(b.id, 1) }, "Down"));
      ol.append(li);
    });
    if (!list.length) ol.append(el("li", { class: "empty" }, "Everyone in the queue is done."));
    const done = orderIds().map(byId).filter((b) => b && !b.hold && !isActive(b));
    const dl = $("#done-list"); dl.replaceChildren();
    done.forEach((b) => dl.append(card(b, "done-")));
    if (!done.length) dl.append(el("p", { class: "empty" }, "Nothing done yet."));
    renderToday();
  }
  function openInDeck(id) { save(POS, { id, idx: 0 }); setMode("cards"); }

  function renderToday() {
    const t = today();
    const visits = data.businesses.flatMap((b) => (b.state.visits || []).map((v) => ({ ...v, biz: b.name })))
      .filter((v) => dayKey(v.at) === t).sort((a, c) => (a.at < c.at ? -1 : 1));
    const box = $("#today"); box.replaceChildren();
    if (!visits.length) { box.append(el("p", { class: "empty" }, "No visits logged today yet.")); return; }
    const first = visits[0], last = visits[visits.length - 1];
    const span = (new Date(last.at) - new Date(first.at)) / 60000;
    const avg = visits.length > 1 ? Math.round(span / (visits.length - 1)) : null;
    const outcomes = {};
    visits.forEach((v) => (outcomes[v.outcome] = (outcomes[v.outcome] || 0) + 1));
    box.append(
      el("p", {}, el("strong", {}, `${visits.length} visit${visits.length === 1 ? "" : "s"}`)),
      el("p", {}, `First at ${clock(first.at)}, last at ${clock(last.at)}`),
      el("p", {}, avg === null ? "Average time per stop: shows after your second visit" : `Average time per stop: ${avg} min`),
      el("p", {}, "Outcomes: " + Object.entries(outcomes).map(([k, n]) => `${k} ${n}`).join(", ")));
  }

  // Details card used for Done and All.
  function card(b, prefix = "") {
    const d = el("details", { class: "card", id: prefix + "card-" + b.id, "data-id": b.id });
    const key = prefix + b.id;
    if (openIds.has(key)) d.open = true;
    d.addEventListener("toggle", () => { d.open ? openIds.add(key) : openIds.delete(key); if (d.open && !d.querySelector(".body")) d.append(cardBody(b)); });
    const pr = isActive(b) ? priorityOf(b.id) : 0;
    d.append(el("summary", {},
      el("span", { class: "name" }, b.name),
      chip(b.state.status),
      el("span", { class: "sub" }, [b.town, pr ? `Priority ${pr}` : ""].filter(Boolean).join(", "))));
    if (d.open) d.append(cardBody(b));
    return d;
  }
  function cardBody(b) {
    return el("div", { class: "body" },
      addressBlock(b),
      el("div", { class: "ask" }, el("span", { class: "k" }, "Who to ask for"), el("p", {}, b.ask || "Ask for the owner or manager.")),
      sec("Hours", hoursBlock(b)),
      actions(b),
      b.opener ? sec("Say this", el("p", { class: "say" }, b.opener)) : "",
      b.finding ? sec("Best thing to mention", b.finding) : "",
      statusSelect(b),
      el("div", { class: "sec" }, el("button", { type: "button", class: "btn primary big", onclick: () => openSheet(b, false) }, "Log a visit")),
      history(b),
      b.added ? el("div", { class: "sec" }, el("button", { type: "button", class: "btn ghost", onclick: () => removeAdded(b) }, "Remove this business")) : "");
  }

  // ---------- rendering ----------
  function render() {
    const act = activeOrder();
    const done = live().length - act.length;
    const nu = $("#next-up"); nu.replaceChildren();
    if (act.length) nu.append("Next up: ", el("strong", {}, act[0].name)); else nu.append(el("strong", {}, "All done"));
    $("#progress-text").textContent = `${done} done, ${act.length} to go`;
    $("#bar-fill").style.width = live().length ? `${(done / live().length) * 100}%` : "0";
    $("#near").setAttribute("aria-pressed", String(near));
    $("#near").textContent = near ? "Near me: On" : "Near me: Off";
    renderDeck(); renderList(); renderFollow(); renderAll(); syncPill();
  }

  function renderFollow() {
    const v = $("#view-follow"); v.replaceChildren();
    const t = today();
    const items = live().filter((b) => b.state.followUp && !b.state.followUp.done)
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
    const list = live().filter((b) => (!fs || b.state.status === fs) &&
      (!q || `${b.name} ${b.town} ${b.address}`.toLowerCase().includes(q)))
      .sort((a, c) => a.name.localeCompare(c.name));
    list.forEach((b) => host.append(card(b, "all-")));
    if (!list.length) host.append(el("p", { class: "empty" }, "No matches."));
    const hold = data.businesses.filter((b) => b.hold);
    const hl = $("#hold-list"); hl.replaceChildren();
    if (!hold.length) hl.append(el("p", { class: "empty" }, "Nothing on hold."));
    hold.forEach((b) => hl.append(el("div", { class: "sec" }, el("strong", {}, b.name), el("div", {}, b.holdReason || ""))));
  }
  $("#q").addEventListener("input", renderAll);
  $("#fstatus").addEventListener("change", renderAll);

  function jumpTo(id) {
    const b = byId(id); if (!b) return;
    setTab("queue");
    if (isActive(b)) { openInDeck(id); return; }
    setMode("list"); openIds.add("done-" + id); renderList();
    const c = document.getElementById("done-card-" + id); if (c) { c.open = true; c.scrollIntoView({ behavior: "smooth", block: "start" }); }
  }

  // ---------- actions ----------
  function setStatus(b, s) {
    b.state.status = s; queue({ kind: "status", id: b.id, status: s }); persist(); render(); toast("Status saved"); flushOutbox();
  }
  function markDone(b) {
    if (b.state.followUp) b.state.followUp.done = true;
    queue({ kind: "followup", id: b.id }); persist(); render(); toast("Marked done"); flushOutbox();
  }
  async function removeAdded(b) {
    try { await api("remove-added", { id: b.id }); toast("Removed"); await refresh(); } catch (e) { banner(e.message); }
  }

  // ---------- near me ----------
  function locate(fromToggle) {
    if (!navigator.geolocation) { near = false; localStorage.setItem(NEAR, "0"); render(); banner("This browser cannot share location. Using your priority order."); return; }
    navigator.geolocation.getCurrentPosition((p) => {
      if (!near) return;
      here = { lat: p.coords.latitude, lng: p.coords.longitude };
      if (fromToggle) save(POS, { id: "", idx: 0 });
      render();
    }, () => {
      if (fromToggle || !here) { near = false; here = null; localStorage.setItem(NEAR, "0"); render(); banner("Location is off, so Near me is off. Using your priority order."); }
    }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 120000 });
  }
  $("#near").addEventListener("click", () => {
    near = !near; localStorage.setItem(NEAR, near ? "1" : "0");
    if (near) { banner(""); locate(true); } else { here = null; save(POS, { id: "", idx: 0 }); }
    render(); toast(near ? "Near me on" : "Near me off. Using your order.");
  });

  // ---------- modes and tabs ----------
  function setMode(m) {
    mode = m; localStorage.setItem(MODE, m);
    $("#mode-cards").setAttribute("aria-pressed", String(m === "cards"));
    $("#mode-list").setAttribute("aria-pressed", String(m === "list"));
    $("#deck-wrap").hidden = m !== "cards";
    $("#list-wrap").hidden = m !== "list";
    document.body.classList.toggle("deck-mode", tab === "queue" && m === "cards");
    if (m === "cards") renderDeck(); else { renderList(); window.scrollTo({ top: 0 }); }
  }
  $("#mode-cards").addEventListener("click", () => setMode("cards"));
  $("#mode-list").addEventListener("click", () => setMode("list"));
  function setTab(t) {
    tab = t;
    document.querySelectorAll(".tabs button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === t)));
    for (const n of ["queue", "follow", "all"]) $("#view-" + n).hidden = n !== t;
    document.body.classList.toggle("deck-mode", t === "queue" && mode === "cards");
    window.scrollTo({ top: 0 });
    if (t === "queue" && mode === "cards") goTo(cur, false);
  }
  document.querySelectorAll(".tabs button").forEach((b) => b.addEventListener("click", () => setTab(b.dataset.tab)));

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
  function openSheet(b, fromDeck) {
    buildChoices(); sheetFor = b; sheetFromDeck = !!fromDeck;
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

  function gapSincePrevious(nowIso) {
    const t = dayKey(nowIso);
    let prev = null;
    for (const b of data.businesses) for (const v of b.state.visits || []) if (dayKey(v.at) === t && v.at < nowIso && (!prev || v.at > prev)) prev = v.at;
    return prev ? Math.round((new Date(nowIso) - new Date(prev)) / 60000) : null;
  }
  $("#log-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!pick.outcome) { $("#log-msg").textContent = "Pick an outcome first."; return; }
    const b = sheetFor;
    const at = new Date().toISOString();
    const visit = { id: uuid(), at, outcome: pick.outcome, interest: pick.interest,
      who: $("#l-who").value.trim(), notes: $("#l-notes").value.trim(), contact: $("#l-contact").value.trim(),
      followUp: $("#l-follow").value, next: $("#l-next").value.trim(), gapMin: gapSincePrevious(at) };
    // After saving from the deck, slide on to the next stop.
    let target = null;
    if (sheetFromDeck) { const i = deckIds.indexOf(b.id); target = deckIds[i + 1] || null; save(POS, { id: target || "", idx: i }); }
    localVisit(b, visit);
    queue({ kind: "visit", id: b.id, visit });
    localStorage.removeItem(DRAFT + b.id);
    persist();
    sheet.close();
    if (sheetFromDeck && isActive(b)) { // still in the queue (closed, try again): animate the slide
      const i = deckIds.indexOf(b.id); render(); goTo(i, false); requestAnimationFrame(() => goTo(i + 1));
    } else render();
    const ok = await Promise.race([flushOutbox(), new Promise((r) => setTimeout(() => r(false), 3000))]);
    toast(ok ? "Saved" : "Saved on this phone, will sync");
  });

  // ---------- audit PDF ----------
  // In the iPhone home screen app a new tab would not share the sign-in, so show it in place.
  function openPdf(e, b) {
    if (!navigator.standalone) return;
    e.preventDefault();
    $("#pdf-title").textContent = b.name;
    $("#pdf-frame").src = API + "pdf/" + encodeURIComponent(b.id);
    $("#pdf-dialog").showModal();
  }
  $("#pdf-close").addEventListener("click", () => { $("#pdf-dialog").close(); $("#pdf-frame").src = "about:blank"; });
  function clearPdfCache() { if (window.caches) caches.delete("outreach-pdf").catch(() => {}); }

  // ---------- menu, field card ----------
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
    if (load(OUTBOX, []).length) await flushOutbox();
    if (load(OUTBOX, []).length) { banner("Some changes have not synced yet. Log out again once you have signal, so nothing is lost."); return; }
    try { await api("logout", {}); } catch { /* still sign out locally */ }
    data = { businesses: [], statuses: [], outcomes: [], fieldcard: null, queue: null };
    localStorage.removeItem(CACHE); clearPdfCache();
    deck.replaceChildren(); showLogin();
  });
  $("#add-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = $("#a-name").value.trim();
    if (!name) { $("#a-name").focus(); return; }
    try {
      await api("add", { name, town: $("#a-town").value, address: $("#a-address").value, phone: $("#a-phone").value, notes: $("#a-notes").value });
      e.target.reset(); toast("Added"); await refresh();
    } catch (err) { banner(err instanceof Offline ? "No signal. Add the business again when you are back online." : err.message); }
  });

  // ---------- boot ----------
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("/outreach/sw.js", { scope: "/outreach/" }).catch(() => {});
  setMode(mode); setTab("queue");
  api("me").then(() => start()).catch((err) => {
    const cached = load(CACHE, null);
    if (err instanceof Offline && cached && cached.data) start(cached.data);
    else if (err instanceof Offline) showLogin("No signal. Sign in when you are back online.");
    else if (err.message !== "signed out") showLogin();
  });
})();
