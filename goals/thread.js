// Talk to the Line: a text thread on the goals site. Owner reads and writes it; the demo reads an invented one.
// Motion follows the one conductor: the Web Animations API, the two curves, compositor-only transform and opacity.
import { api } from "./api.js";
import { h } from "./util.js?v=2";

const ARRIVE = "cubic-bezier(0.22, 1, 0.36, 1)", SOFT = "cubic-bezier(0.45, 0, 0.55, 1)";
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const go = (el, frames, ms, ease) => (calm() || !el.animate ? null : el.animate(frames, { duration: ms, easing: ease, fill: "both" }));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// how long the three dots breathe before a reply settles in: 1.2 s to 2 s, longer for a longer reply
export const pauseFor = (text) => Math.round(1200 + Math.min(800, (String(text).length / 320) * 800));

function dayLabel(day, today) {
  if (day === today) return "Today";
  const d = (s) => Date.UTC(...s.split("-").map((x, i) => (i === 1 ? x - 1 : +x)));
  if (d(today) - d(day) === 86400000) return "Yesterday";
  return new Date(day + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
}

export function openThread({ demo = false, from = null } = {}) {
  const prior = document.activeElement;
  let state = { messages: [], pending: false, available: true, today: "" };
  let sending = false, lastId = 0, lastDay = "", closed = false, polling = false, awaiting = null;
  const keep = { type: "button" };

  const list = h("div", { class: "lt-list", role: "log", "aria-live": "polite", "aria-label": "Conversation" });
  const scroller = h("div", { class: "lt-scroll" }, list);
  const note = h("p", { class: "lt-note", role: "status" });
  const input = h("textarea", { class: "lt-in", rows: 1, maxlength: 1000, "aria-label": "Message", placeholder: "Write to the Line", enterkeyhint: "send", autocomplete: "off" });
  const send = h("button", { type: "submit", class: "lt-send", "aria-label": "Send" }, h("span", { "aria-hidden": "true" }, "↑"));
  const bar = h("form", { class: "lt-bar" }, input, send);
  const menuBtn = h("button", { ...keep, class: "lt-menu", "aria-label": "Thread menu", "aria-expanded": "false" }, "…");
  const closeBtn = h("button", { ...keep, class: "lt-close" }, "Close");
  const sheet = h("div", { class: "lt-sheet", hidden: true });
  const head = h("header", { class: "lt-head" }, closeBtn, h("p", { class: "lt-quiet" }, "No texts are sent here."), demo ? h("span", { class: "lt-menu ghost" }) : menuBtn);
  const root = h("div", { class: "lthread", role: "dialog", "aria-modal": "true", "aria-label": "The Line" }, head, h("div", { class: "lt-body" }, scroller, sheet), note, demo ? null : bar);
  document.body.append(root); document.body.classList.add("thread-open");

  const scrollEnd = (now) => { const top = scroller.scrollHeight; if (now || calm()) scroller.scrollTop = top; else scroller.scrollTo({ top, behavior: "smooth" }); };
  const near = () => scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 140;

  // the keyboard never covers the input: the panel is exactly as tall as what is visible
  const vv = window.visualViewport, fit = () => { root.style.setProperty("--vvh", (vv ? vv.height : innerHeight) + "px"); root.style.setProperty("--vvt", (vv ? vv.offsetTop : 0) + "px"); if (vv) scrollEnd(true); };
  vv?.addEventListener("resize", fit); vv?.addEventListener("scroll", fit); fit();
  go(root, [{ opacity: 0, transform: "translateY(18px)", offset: 0 }, { opacity: 1, transform: "translateY(0)", offset: 1 }], 1000, ARRIVE);

  function bubble(m, animate) {
    const out = [];
    if (m.day !== lastDay) { lastDay = m.day; out.push(h("p", { class: "lt-day" }, dayLabel(m.day, state.today))); }
    const b = h("div", { class: "lt-b " + (m.from === "me" ? "me" : "line"), "data-id": m.id }, h("span", {}, m.text));
    out.push(b); list.append(...out);
    if (animate) go(b, [{ opacity: 0, transform: "translateY(10px)", offset: 0 }, { opacity: 1, transform: "translateY(0)", offset: 1 }], 600, ARRIVE);
    if (!m.opt) lastId = Math.max(lastId, m.id || 0); else b.dataset.opt = "1";
    return b;
  }
  let dots = null;
  function showDots() {
    if (dots) return; const d = h("div", { class: "lt-b line lt-dots", "aria-label": "The Line is writing" }, h("i"), h("i"), h("i"));
    dots = d; list.append(d); go(d, [{ opacity: 0, offset: 0 }, { opacity: 1, offset: 1 }], 600, SOFT);
    [...d.children].forEach((c, i) => { if (!calm() && c.animate) c.animate([{ opacity: 0.25, transform: "translateY(0)", offset: 0 }, { opacity: 0.9, transform: "translateY(-2px)", offset: 0.5 }, { opacity: 0.25, transform: "translateY(0)", offset: 1 }], { duration: 1600, delay: i * 220, iterations: Infinity, easing: SOFT }); });
    scrollEnd();
  }
  const hideDots = () => { dots?.remove(); dots = null; };

  function setNote() {
    note.textContent = demo ? "A sample conversation." : !state.available ? "The Line can't answer from here yet." : "";
    input.disabled = send.disabled = !demo && !state.available;
    root.classList.toggle("quiet", !!note.textContent);
  }

  function paint(v, animate) {
    state = { ...state, ...v, messages: v.messages };
    if (v.messages.some((m) => m.from === "me")) list.querySelectorAll("[data-opt]").forEach((x) => x.remove());
    for (const m of v.messages) if (!list.querySelector(`[data-id="${m.id}"]`)) bubble(m, animate);
    if (!state.messages.length && !list.children.length) list.append(h("p", { class: "lt-empty" }, "Nothing yet. Write when you like."));
    else list.querySelector(".lt-empty")?.remove();
    setNote();
  }

  async function load() {
    try { const v = await api("GET", demo ? "line/thread" : `line/thread?since=0`); list.replaceChildren(); lastDay = ""; lastId = 0; paint(v, false); scrollEnd(true); if (v.pending) waitForReply(Date.now() - 1000); }
    catch { note.textContent = "Couldn't load the thread. Try again in a moment."; }
  }

  // After a send, the dots show; the reply arrives with the server, then waits out its short natural pause.
  async function waitForReply(started) {
    if (polling) return; polling = true; showDots();
    try {
      for (let i = 0; i < 80 && !closed; i++) {
        await wait(i === 0 ? 700 : 1400);
        let v; try { v = await api("GET", `line/thread?since=${lastId}`); } catch { continue; }
        const fresh = v.messages.filter((m) => m.from === "line");
        if (fresh.length || !v.pending) {
          const gap = fresh.length ? pauseFor(fresh.map((m) => m.text).join(" ")) - (Date.now() - started) : 0;
          if (gap > 0) await wait(gap);
          if (closed) return;
          const stick = near(); hideDots(); paint(v, true); list.querySelectorAll("[data-opt]").forEach((x) => x.remove()); if (stick) scrollEnd(); return;
        }
      }
      hideDots();
    } finally { polling = false; hideDots(); }
  }

  async function submit(e) {
    e?.preventDefault(); const text = input.value.replace(/\s+/g, " ").trim(); if (!text || demo || send.disabled || sending) return;
    sending = true; const started = Date.now();
    const b = bubble({ id: 0, opt: true, from: "me", text, day: state.today }, true); scrollEnd();
    try { await api("POST", "line/thread", { text }); }
    catch (err) {   // nothing is lost: the bubble goes, the words stay in the box, one calm line says so
      b.remove(); sending = false; if (err.status === 503) { state.available = false; setNote(); } else note.textContent = "That didn't go through. Your words are still here.";
      return;
    }
    input.value = ""; autosize(); note.textContent = ""; sending = false;
    waitForReply(started);
  }
  const autosize = () => { input.style.height = "auto"; input.style.height = Math.min(input.scrollHeight, 132) + "px"; };
  input.addEventListener("input", autosize);
  input.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter" && !e.shiftKey && !e.isComposing && matchMedia("(hover: hover)").matches) submit(e); });
  bar.addEventListener("submit", submit);

  /* ---- the thread's own menu ---- */
  let sheetMode = null;
  const closeSheet = () => { sheetMode = null; menuBtn.setAttribute("aria-expanded", "false"); const done = () => { sheet.hidden = true; sheet.replaceChildren(); }; const a = go(sheet, [{ opacity: 1, offset: 0 }, { opacity: 0, offset: 1 }], 600, SOFT); a ? (a.onfinish = done) : done(); };
  const openSheet = (mode) => { sheetMode = mode; sheet.hidden = false; menuBtn.setAttribute("aria-expanded", "true"); go(sheet, [{ opacity: 0, transform: "translateY(12px)", offset: 0 }, { opacity: 1, transform: "translateY(0)", offset: 1 }], 600, ARRIVE); };
  menuBtn.addEventListener("click", () => {
    if (sheetMode) return closeSheet(); openSheet("menu");
    const todayBtn = h("button", { ...keep, class: "lt-item" }, "Send me today's text"), knows = h("button", { ...keep, class: "lt-item" }, "What the Line knows");
    todayBtn.addEventListener("click", async () => { try { const v = await api("POST", "line/thread/daily", {}); closeSheet(); paint(v, true); scrollEnd(); } catch { note.textContent = "That didn't go through. Try again."; closeSheet(); } });
    knows.addEventListener("click", () => { sheet.replaceChildren(); portraitPanel(); });
    const use = h("p", { class: "lt-small lt-usage", role: "status" }); sheet.replaceChildren(todayBtn, knows, use); todayBtn.focus();
    api("GET", "line/thread/usage").then((u) => { use.textContent = u.line; }).catch(() => {});
  });

  async function portraitPanel() {
    sheetMode = "knows"; const box = h("div", { class: "lt-knows" }); sheet.replaceChildren(h("div", { class: "lt-knows-head" }, h("h2", {}, "What the Line knows"), (() => { const b = h("button", { ...keep, class: "lt-item small" }, "Done"); b.addEventListener("click", closeSheet); return b; })()), box);
    let p; try { p = await api("GET", "line/portrait"); } catch { box.append(h("p", { class: "lt-small" }, "Couldn't load this. Try again in a moment.")); return; }
    let confirming = false;
    const draw = () => {
      box.replaceChildren();
      if (!p.items.length) box.append(h("p", { class: "lt-small" }, "Nothing yet. The Line keeps only what you tell it, in your own words."));
      const by = new Map(); for (const i of p.items) { if (!by.has(i.facet)) by.set(i.facet, []); by.get(i.facet).push(i); }
      for (const f of p.order) {
        const items = by.get(f.id); if (!items) continue;
        box.append(h("h3", { class: "lt-facet" }, f.label), ...items.map((it) => {
          const row = h("div", { class: "lt-fact" }), show = () => {
            const ed = h("button", { ...keep, class: "lt-link" }, "Edit"), rm = h("button", { ...keep, class: "lt-link" }, "Remove");
            ed.addEventListener("click", () => {
              const inp = h("input", { type: "text", class: "lt-fin", maxlength: 240, value: it.text, "aria-label": f.label }), ok = h("button", { ...keep, class: "lt-link" }, "Save"), no = h("button", { ...keep, class: "lt-link" }, "Cancel");
              ok.addEventListener("click", async () => { try { await api("PATCH", `line/portrait/${it.id}`, { text: inp.value }); it.text = inp.value.trim(); show(); } catch { inp.setAttribute("aria-invalid", "true"); } });
              no.addEventListener("click", show); inp.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") ok.click(); if (e.key === "Escape") show(); });
              row.replaceChildren(inp, ok, no); inp.focus();
            });
            rm.addEventListener("click", async () => { try { await api("DELETE", `line/portrait/${it.id}`); p.items = p.items.filter((x) => x.id !== it.id); draw(); } catch { /* stays */ } });
            row.replaceChildren(h("span", { class: "lt-ft" }, it.text), h("span", { class: "lt-fa" }, ed, rm));
          };
          show(); return row;
        }));
      }
      if (p.items.length) {
        if (!confirming) { const f = h("button", { ...keep, class: "lt-link forget" }, "Forget everything"); f.addEventListener("click", () => { confirming = true; draw(); }); box.append(f); }
        else {
          const yes = h("button", { ...keep, class: "lt-link" }, "Yes, forget everything"), no = h("button", { ...keep, class: "lt-link" }, "Cancel");
          yes.addEventListener("click", async () => { try { await api("POST", "line/portrait/forget", { confirm: true }); p = { ...p, items: [] }; } catch { /* stays */ } confirming = false; draw(); });
          no.addEventListener("click", () => { confirming = false; draw(); });
          box.append(h("p", { class: "lt-small" }, "This erases everything the Line has learned about you. It cannot be undone."), h("span", { class: "lt-fa" }, yes, no));
        }
      }
    };
    draw();
  }

  /* ---- close ---- */
  function close() {
    if (closed) return; closed = true; vv?.removeEventListener("resize", fit); vv?.removeEventListener("scroll", fit);
    document.removeEventListener("keydown", onKey, true);
    const done = () => { root.remove(); document.body.classList.remove("thread-open"); (from || prior)?.focus?.({ preventScroll: true }); };
    const a = go(root, [{ opacity: 1, offset: 0 }, { opacity: 0, offset: 1 }], 600, SOFT); a ? (a.onfinish = done) : done();
  }
  const onKey = (e) => {
    if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); if (sheetMode) closeSheet(); else close(); }
    else if (e.key === "Tab") { const f = [...root.querySelectorAll("button, textarea, input")].filter((x) => !x.disabled && x.offsetParent !== null); if (!f.length) return; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
  };
  document.addEventListener("keydown", onKey, true);
  closeBtn.addEventListener("click", close);
  load().then(() => { if (!demo && state.available) input.focus({ preventScroll: true }); else closeBtn.focus({ preventScroll: true }); });
  return { close, root };
}
