// The AI guide panel. Streams replies from /api/coach. Nothing here holds a key or any method text.
import { api, ApiError } from "./api.js";
import { h, saved, reducedMotion } from "./util.js?v=2";

const OFFLINE = "The guide needs its key before it can talk.";
const DOWN = "The guide is unavailable right now. Try again.";
const OPENERS = {
  morning: "Look at today with me. Help me pick my one money move and my one craft move.",
  review: "Walk me through my weekly review, one question at a time.",
  offtrack: "I'm off course. Help me recover the thread without pushing harder.",
  choice: "I'm reacting to something. Help me find the choice.",
};
const MODE_LABEL = { morning: "Morning", review: "Sunday review", choice: "Choice point", offtrack: "Off course", talk: "Talk" };

// Pull the two screen conventions out of a reply. While streaming, hide a half-written tag.
export function parseReply(raw, streaming = false) {
  const lines = raw.split("\n");
  let quick = [], use = null;
  const keep = [];
  for (const line of lines) {
    const t = line.trim();
    let m;
    if ((m = t.match(/^\[quick:\s*(.+)\]$/i))) { quick = m[1].split("|").map((x) => x.trim()).filter(Boolean).slice(0, 3); continue; }
    if ((m = t.match(/^\[use:\s*([^|\]]+)\|\s*(.+)\]$/i))) { use = { target: m[1].trim(), text: m[2].trim() }; continue; }
    keep.push(line);
  }
  if (streaming && keep.length && /^\s*\[[^\]]*$/.test(keep[keep.length - 1])) keep.pop();
  return { text: keep.join("\n").trim(), quick, use };
}

export function createGuide({ useThis }) {
  const backdrop = h("div", { class: "backdrop guide-backdrop", hidden: true });
  const el = h("div", { class: "guide", role: "dialog", "aria-modal": "true", "aria-labelledby": "g-title", hidden: true, tabindex: "-1" });
  let info = null, threadId = null, mode = "talk", msgs = [], controller = null, streaming = false, lastFocus = null, view = "chat";
  let journal = false;
  try { journal = localStorage.getItem("guide_journal") === "1"; } catch { /* private browsing */ }

  const log = h("div", { class: "g-log", role: "log", "aria-live": "polite", "aria-label": "Conversation" });
  const status = h("p", { class: "g-status", role: "status" });
  const input = h("textarea", { id: "g-input", rows: 2, maxlength: 4000, placeholder: "Say what's on your mind.", enterkeyhint: "send", autocomplete: "off", "aria-label": "Message to the guide" });
  const sendBtn = h("button", { type: "button", class: "btn solid", id: "g-send" }, "Send");
  const stopBtn = h("button", { type: "button", class: "btn", id: "g-stop", hidden: true }, "Stop");
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const mic = SR ? h("button", { type: "button", class: "btn", id: "g-mic", "aria-pressed": "false", "aria-label": "Speak" }, "Mic") : null;
  const composer = h("div", { class: "g-composer" }, input, h("div", { class: "g-btns" }, mic, stopBtn, sendBtn));
  const chipsBox = h("div", { class: "g-modes chiprow", role: "group", "aria-label": "Start with" });
  const histBox = h("div", { class: "g-history", hidden: true });
  const jt = h("input", { type: "checkbox", id: "g-journal", checked: journal });
  const sees = h("p", { class: "muted g-sees", id: "g-sees" });
  const newBtn = h("button", { type: "button", class: "btn small", id: "g-new" }, "New thread");
  const histBtn = h("button", { type: "button", class: "btn small", id: "g-hist", "aria-expanded": "false" }, "History");
  const closeBtn = h("button", { type: "button", class: "btn small", id: "g-close" }, "Close");
  const nameEl = h("h2", { id: "g-title" }, "Guide");
  const discEl = h("p", { class: "g-disc" }, "AI guide.");
  const tagEl = h("p", { class: "muted g-tag" });
  const head = h("div", { class: "g-head" },
    h("div", { class: "g-top" }, h("div", {}, nameEl, tagEl), closeBtn),
    discEl,
    h("div", { class: "g-bar" }, newBtn, histBtn),
    h("div", { class: "field check g-share" }, jt, h("label", { for: "g-journal" }, "Share my journal with the guide")), sees);
  const offline = h("p", { class: "g-offline", hidden: true }, OFFLINE);
  el.append(head, h("div", { class: "g-body" }, offline, chipsBox, log, histBox, status), composer);

  const sayWhat = () => { sees.textContent = journal ? "The guide can see: goals, progress, practices, gratitudes, wouldn't it be great, wins." : "The guide can see: goals, progress, practices."; };
  sayWhat();
  jt.addEventListener("change", () => { journal = jt.checked; try { localStorage.setItem("guide_journal", journal ? "1" : "0"); } catch { /* ignore */ } sayWhat(); });

  /* ---- rendering ---- */
  function renderMsgs() {
    log.replaceChildren();
    msgs.forEach((m, i) => {
      if (m.role === "user") { log.append(h("div", { class: "g-msg me" }, h("p", {}, m.content))); return; }
      const p = parseReply(m.content, streaming && i === msgs.length - 1);
      const box = h("div", { class: "g-msg guide-msg" }, h("p", {}, p.text || (streaming && i === msgs.length - 1 ? "..." : "")));
      if (i === msgs.length - 1 && !streaming) {
        if (p.use) {
          const btn = h("button", { type: "button", class: "btn small solid g-use" }, "Use this");
          btn.addEventListener("click", async () => {
            btn.disabled = true;
            const r = await useThis(p.use.target, p.use.text);
            if (r.ok) { btn.textContent = "Saved"; } else { btn.disabled = false; saved(btn, r.message || "Couldn't save. Try again.", true); }
          });
          box.append(h("div", { class: "g-useRow" }, h("span", { class: "g-useText" }, p.use.text), btn));
        }
        if (p.quick.length) box.append(h("div", { class: "chiprow g-quick" }, p.quick.map((q) => h("button", { type: "button", class: "chip", onclick: () => send(q) }, q))));
      }
      if (!(streaming && i === msgs.length - 1) && m.content) box.append(metaRow(m, i));
      log.append(box);
    });
    log.scrollTop = log.scrollHeight;
    chipsBox.hidden = msgs.length > 0 || view !== "chat" || !info?.online;
  }

  /* ---- sources toggle and founder feedback ---- */
  function metaRow(m, i) {
    const row = h("div", { class: "g-meta" });
    if (m.sources && m.sources.length) {
      const list = h("ul", { class: "g-sources", hidden: !m.showSources }, m.sources.map((s) => h("li", {}, `${s.title}, ${s.label}`)));
      const t = h("button", { type: "button", class: "linklike g-src-toggle", "aria-expanded": String(!!m.showSources) }, "Sources");
      t.addEventListener("click", () => { m.showSources = !m.showSources; list.hidden = !m.showSources; t.setAttribute("aria-expanded", String(!!m.showSources)); });
      row.append(t, list);
    }
    if (info?.role === "demo" && threadId) row.append(feedbackRow(m));
    return row;
  }
  function feedbackRow(m) {
    const box = h("div", { class: "g-fb" });
    const say = h("span", { class: "g-fbsaved", role: "status" });
    const post = async (rating, note) => {
      try {
        await api("POST", "feedback", { threadId, rating, note: note || "", reply: m.content.trim() });
        m.fb = "saved"; box.replaceChildren(h("span", { class: "g-fbsaved", role: "status" }, "Thank you. Saved."));
      } catch { say.textContent = "Couldn't save. Try again."; }
    };
    if (m.fb === "saved") { box.append(h("span", { class: "g-fbsaved", role: "status" }, "Thank you. Saved.")); return box; }
    const right = h("button", { type: "button", class: "linklike g-fbbtn" }, "Sounds right");
    const nq = h("button", { type: "button", class: "linklike g-fbbtn" }, "Not quite");
    right.addEventListener("click", () => post("right"));
    const form = h("div", { class: "g-fbform", hidden: !m.fbOpen });
    const note = h("input", { type: "text", maxlength: 1000, placeholder: "What would you say instead?", "aria-label": "What would you say instead?", value: m.fbNote || "", autocomplete: "off" });
    const go = h("button", { type: "button", class: "btn small" }, "Send");
    note.addEventListener("input", () => { m.fbNote = note.value; });
    note.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); post("not_quite", note.value); } });
    go.addEventListener("click", () => post("not_quite", note.value));
    form.append(note, go);
    nq.setAttribute("aria-expanded", String(!!m.fbOpen));
    nq.addEventListener("click", () => { m.fbOpen = !m.fbOpen; form.hidden = !m.fbOpen; nq.setAttribute("aria-expanded", String(!!m.fbOpen)); if (m.fbOpen) note.focus(); });
    box.append(right, nq, say, form);
    return box;
  }

  function setOnline(on) {
    offline.hidden = on;
    composer.hidden = !on || view !== "chat";
    chipsBox.hidden = !on || msgs.length > 0 || view !== "chat";
    head.querySelector(".g-share").hidden = !on; sees.hidden = !on;
  }

  async function loadInfo() {
    try { info = await api("GET", "coach/info"); } catch { info = { name: "Guide", tagline: "An AI leadership guide.", online: false }; }
    nameEl.textContent = info.name; tagEl.textContent = info.tagline;
    if (info.ui && info.ui.disclosure) discEl.textContent = info.ui.disclosure;
    const cp = chipsBox.querySelector('[data-mode="choice"]'); if (cp) cp.hidden = !info.choicePoint;
    document.title = document.title; // title is unchanged on purpose
    setOnline(info.online);
  }

  /* ---- sending and streaming ---- */
  async function send(text, asMode) {
    text = (text ?? input.value).trim();
    if (!text || streaming || !info?.online) return;
    if (asMode && msgs.length === 0) mode = asMode;
    status.textContent = "";
    const keep = input.value;
    msgs.push({ role: "user", content: text }, { role: "assistant", content: "" });
    input.value = "";
    streaming = true; sendBtn.hidden = true; stopBtn.hidden = false; renderMsgs();
    controller = new AbortController();
    const fail = (msg) => { msgs.splice(-2, 2); streaming = false; sendBtn.hidden = false; stopBtn.hidden = true; input.value = keep || text; renderMsgs(); status.textContent = msg; };
    let res;
    try {
      res = await fetch("/api/coach", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, signal: controller.signal,
        body: JSON.stringify({ threadId, mode, message: text, share: { journal } }) });
    } catch (e) { if (e.name === "AbortError") { fail(""); return; } fail(DOWN); return; }
    if (res.status === 503) { fail(""); info.online = false; setOnline(false); return; }
    if (res.status === 401) { window.dispatchEvent(new Event("goals:locked")); return; }
    if (!res.ok) { let e = DOWN; try { const j = await res.json(); if (res.status === 429 && j.error) e = j.error; } catch { /* keep default */ } fail(e); return; }
    threadId = res.headers.get("X-Thread-Id") || threadId;
    try { msgs[msgs.length - 1].sources = JSON.parse(res.headers.get("X-Sources") || "[]"); } catch { /* none */ }
    const reader = res.body.getReader(), dec = new TextDecoder();
    let buf = "";
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
          if (!line.startsWith("data:")) continue;
          try { const ev = JSON.parse(line.slice(5)); if (ev.type === "content_block_delta" && ev.delta?.text) { msgs[msgs.length - 1].content += ev.delta.text; renderMsgs(); } } catch { /* ignore */ }
        }
      }
    } catch (e) { if (e.name !== "AbortError") status.textContent = DOWN; }
    streaming = false; sendBtn.hidden = false; stopBtn.hidden = true; controller = null;
    if (!msgs[msgs.length - 1].content) { msgs.pop(); if (!status.textContent) status.textContent = DOWN; }
    renderMsgs();
    input.focus();
  }

  stopBtn.addEventListener("click", () => controller?.abort());
  sendBtn.addEventListener("click", () => send());
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } });

  Object.entries(MODE_LABEL).forEach(([k, label]) => chipsBox.append(h("button", { type: "button", class: "chip", "data-mode": k, onclick: () => { if (k === "talk") { mode = "talk"; input.focus(); } else send(OPENERS[k], k); } }, label)));

  /* ---- mic ---- */
  if (mic) {
    let rec = null;
    mic.addEventListener("click", () => {
      if (rec) { rec.stop(); return; }
      rec = new SR(); rec.interimResults = true; rec.lang = "en-US";
      const base = input.value ? input.value + " " : "";
      rec.onresult = (ev) => { input.value = base + [...ev.results].map((r) => r[0].transcript).join(" "); };
      rec.onend = () => { rec = null; mic.setAttribute("aria-pressed", "false"); mic.classList.remove("on"); };
      rec.onerror = () => { status.textContent = "The mic didn't catch that."; };
      mic.setAttribute("aria-pressed", "true"); mic.classList.add("on"); rec.start();
    });
  }

  /* ---- threads ---- */
  function newThread() { controller?.abort(); threadId = null; msgs = []; mode = "talk"; view = "chat"; histBox.hidden = true; log.hidden = false; histBtn.setAttribute("aria-expanded", "false"); status.textContent = ""; setOnline(info?.online); renderMsgs(); }
  newBtn.addEventListener("click", () => { newThread(); input.focus(); });
  histBtn.addEventListener("click", async () => {
    if (view === "history") { view = "chat"; histBox.hidden = true; log.hidden = false; histBtn.setAttribute("aria-expanded", "false"); setOnline(info?.online); renderMsgs(); return; }
    view = "history"; log.hidden = true; histBox.hidden = false; histBtn.setAttribute("aria-expanded", "true"); chipsBox.hidden = true; composer.hidden = true;
    await drawHistory();
  });
  let fbOnly = false;
  async function drawFeedback() {
    if (info?.role !== "owner") return null;
    const wrap = h("section", { class: "g-fblist", "aria-label": "Founder feedback" }, h("h3", {}, "Founder feedback"));
    const only = h("button", { type: "button", class: "btn small", "aria-pressed": String(fbOnly) }, "Not quite only");
    only.addEventListener("click", async () => { fbOnly = !fbOnly; await drawHistory(); });
    wrap.append(only);
    let list = [];
    try { list = (await api("GET", "feedback" + (fbOnly ? "?filter=not_quite" : ""))).feedback; } catch { wrap.append(h("p", {}, DOWN)); return wrap; }
    if (!list.length) { wrap.append(h("p", { class: "muted" }, "Nothing yet.")); return wrap; }
    const cut = (t, n) => (t.length > n ? t.slice(0, n) + "..." : t);
    wrap.append(h("ul", { class: "g-fbitems" }, list.map((f) => {
      const pro = h("button", { type: "button", class: "btn small", disabled: !!f.promoted }, f.promoted ? "Promoted" : "Promote to style example");
      pro.addEventListener("click", async () => { try { await api("POST", `feedback/${f.id}/promote`, {}); pro.textContent = "Promoted"; pro.disabled = true; } catch { /* keep */ } });
      return h("li", {}, h("strong", {}, f.rating === "right" ? "Sounds right" : "Not quite"), "  ", h("span", { class: "muted" }, f.created_at.slice(0, 10)),
        f.note ? h("p", {}, "Instead: ", f.note) : null, f.user_message ? h("p", { class: "muted" }, "Asked: ", cut(f.user_message, 140)) : null,
        h("p", { class: "muted" }, "Guide said: ", cut(f.reply, 220)), f.rating === "not_quite" ? pro : null);
    })));
    return wrap;
  }
  async function drawHistory(confirmAll = false) {
    let list = [];
    try { list = (await api("GET", "coach/threads")).threads; } catch { histBox.replaceChildren(h("p", {}, DOWN)); return; }
    histBox.replaceChildren(
      list.length ? h("ul", { class: "g-hlist" }, list.map((t) => h("li", {},
        h("button", { type: "button", class: "gname", onclick: () => openThread(t.id) }, t.title || "Untitled", h("span", { class: "muted" }, `  ${MODE_LABEL[t.mode] || ""}`)),
        h("button", { type: "button", class: "btn small", "aria-label": `Delete thread: ${t.title}`, onclick: async () => { try { await api("DELETE", `coach/threads/${t.id}`); if (t.id === threadId) newThread(); } catch { /* keep */ } view = "history"; drawHistory(); } }, "Delete"))))
        : h("p", { class: "muted" }, "No threads yet."),
      list.length ? (confirmAll
        ? h("p", { class: "confirm" }, "Forget everything the guide has said? ",
          h("button", { type: "button", class: "btn small danger", id: "g-forget-yes", onclick: async () => { try { await api("DELETE", "coach/threads"); } catch { /* keep */ } newThread(); view = "history"; histBox.hidden = false; log.hidden = true; composer.hidden = true; chipsBox.hidden = true; drawHistory(); } }, "Yes, forget"),
          h("button", { type: "button", class: "btn small", onclick: () => drawHistory() }, "Keep"))
        : h("button", { type: "button", class: "btn small danger", id: "g-forget", onclick: () => drawHistory(true) }, "Forget everything")) : null,
      await drawFeedback());
  }
  async function openThread(id) {
    try { const r = await api("GET", `coach/threads/${id}`); threadId = id; mode = r.thread.mode; msgs = r.messages; } catch { return; }
    view = "chat"; histBox.hidden = true; log.hidden = false; histBtn.setAttribute("aria-expanded", "false"); setOnline(info?.online); renderMsgs();
  }

  /* ---- open, close, focus trap ---- */
  async function open(startMode) {
    lastFocus = document.activeElement;
    el.hidden = false; backdrop.hidden = false; document.body.classList.add("drawer-open");
    await loadInfo();
    if (!info.online) { closeBtn.focus(); return; }
    if (startMode && OPENERS[startMode] && msgs.length === 0 && !streaming) { send(OPENERS[startMode], startMode); return; }
    (msgs.length ? input : chipsBox.querySelector("button") || input).focus();
  }
  function close() { controller?.abort(); el.hidden = true; backdrop.hidden = true; document.body.classList.remove("drawer-open"); lastFocus?.focus?.({ preventScroll: true }); }
  closeBtn.addEventListener("click", close);
  backdrop.addEventListener("click", close);
  el.addEventListener("keydown", (e) => {
    if (e.key !== "Tab") return;
    const f = [...el.querySelectorAll("button, input, textarea, [href]")].filter((x) => !x.disabled && !x.closest("[hidden]") && x.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  // The Ask button: opens the guide and sends one plain question. Only runs when the person taps Ask.
  async function ask(text) { await open(); if (info && info.online && !streaming) send(text, "talk"); }
  return { el, backdrop, open, close, ask, isOpen: () => !el.hidden };
}
