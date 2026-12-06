// Shared UI for lab prototypes: header, time scrubber, domain chips, detail sheet, text fallback list, legend.
import { fmtDate, TIERS, reduced } from "./model.js";

export const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) el.append(k.nodeType ? k : document.createTextNode(k));
  return el;
};
const NS = "http://www.w3.org/2000/svg";
export const s = (tag, attrs = {}, ...kids) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined && v !== false) el.setAttribute(k, v);
  for (const k of kids.flat()) if (k) el.append(k.nodeType ? k : document.createTextNode(k));
  return el;
};

// Page frame. Returns the regions a prototype fills.
export function frame(root, { title, kicker, model, backTo = "/goals/lab/" }) {
  document.title = `${title} | Goals lab`;
  const stage = h("div", { class: "lab-stage" });
  const controls = h("div", { class: "lab-controls" });
  const legend = h("div", { class: "lab-legend" });
  const fallback = h("div", { class: "lab-fallback" });
  root.append(
    h("a", { class: "skip", href: "#stage" }, "Skip to the picture"),
    h("header", { class: "lab-head" }, h("a", { class: "lab-back", href: backTo }, "← Lab"),
      h("div", {}, h("h1", {}, title), h("p", { class: "kicker" }, kicker)),
      model.role === "demo" ? h("span", { class: "lab-badge" }, "Sample data") : null),
    h("main", { id: "stage", class: "lab-main", tabindex: "-1" }, controls, stage, legend, fallback));
  return { stage, controls, legend, fallback };
}

// Scrubber over model.days. onChange(index, isUser). Play steps through history; honors reduced motion by not offering autoplay.
export function scrubber(model, { onChange, start }) {
  const last = model.days.length - 1;
  let i = start ?? last, timer = null;
  const range = h("input", { type: "range", min: 0, max: last, step: 1, value: i, id: "scrub", "aria-describedby": "scrub-out" });
  const out = h("output", { id: "scrub-out", for: "scrub", "aria-live": "polite" });
  const play = h("button", { type: "button", class: "btn small", "aria-pressed": "false" }, "Play");
  const label = () => { out.textContent = i === last ? "Today" : fmtDate(model.days[i]); };
  const set = (n, user = true) => { i = n; range.value = n; label(); onChange(i, user); };
  range.addEventListener("input", () => { stop(); set(Number(range.value)); });
  function stop() { clearInterval(timer); timer = null; play.textContent = "Play"; play.setAttribute("aria-pressed", "false"); }
  play.addEventListener("click", () => {
    if (timer) return stop();
    if (i >= last) set(0, false);
    play.textContent = "Pause"; play.setAttribute("aria-pressed", "true");
    timer = setInterval(() => { if (i >= last) return stop(); set(i + 1, false); }, 260);
  });
  label();
  const wrap = h("div", { class: "lab-scrub" }, h("label", { for: "scrub" }, "Time"), range, out, last > 0 ? play : null);
  if (last < 1) range.disabled = true;
  return { el: wrap, get index() { return i; }, set };
}

export function chips(model, onFocus) {
  let cur = null;
  const wrap = h("div", { class: "chips", role: "group", "aria-label": "Focus an area" });
  const btns = model.domains.map((d) => {
    const b = h("button", { type: "button", class: "chip", "aria-pressed": "false", "data-domain": d.id }, `${d.glyph} ${d.label}`);
    b.addEventListener("click", () => { cur = cur === d.id ? null : d.id; btns.forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.domain === cur))); onFocus(cur); });
    return b;
  });
  wrap.append(...btns);
  return wrap;
}

// Bottom sheet on phones, side card on wide screens. One instance per page.
export function detailSheet(model, { getGoals }) {
  const body = h("div", { class: "sheet-body" });
  const close = h("button", { type: "button", class: "btn small", "aria-label": "Close details" }, "Close");
  const el = h("aside", { class: "lab-sheet", hidden: true, role: "dialog", "aria-label": "Goal details" }, close, body);
  document.body.append(el);
  let opener = null;
  function spark(g) {
    const pts = model.days.map((_, k) => model.at(k)[g.id]);
    const w = 220, hgt = 40, n = pts.length;
    const svg = s("svg", { viewBox: `0 0 ${w} ${hgt}`, width: w, height: hgt, role: "img", "aria-label": `Progress over ${n} readings, now ${g.progress} percent` });
    if (n > 1) svg.append(s("path", { d: pts.map((p, k) => `${k ? "L" : "M"}${(k / (n - 1)) * w} ${hgt - 3 - (p.progress / 100) * (hgt - 6)}`).join(" "), fill: "none", stroke: g.dom.dark, "stroke-width": 2 }));
    return svg;
  }
  function open(id, from) {
    const g = getGoals().find((x) => x.id === id) || model.gById[id]; if (!g) return;
    opener = from || document.activeElement;
    const rel = model.wins.filter((w) => w.goal_id === g.id).slice(0, 2);
    body.replaceChildren(
      h("h2", {}, g.name),
      h("p", { class: "sheet-dom" }, `${g.dom.glyph} ${g.dom.label}${g.bridgeDom ? ` and ${g.bridgeDom.label}` : ""}`),
      h("dl", {},
        h("dt", {}, "Due"), h("dd", {}, fmtDate(g.due)),
        h("dt", {}, "Weight"), h("dd", {}, TIERS[g.tier]),
        h("dt", {}, "Status"), h("dd", {}, g.status === "done" ? "Done" : g.status === "parked" ? "Parked" : `${g.progress} percent${g.flag ? ", marked for review" : ""}`)),
      spark(g), ...rel.map((w) => h("p", { class: "muted" }, `Win: ${w.text}`)),
      h("p", {}, h("a", { href: "/goals/#envision" }, "Open in Goals")));
    el.hidden = false; close.focus();
  }
  const hide = () => { el.hidden = true; if (opener && opener.focus) opener.focus({ preventScroll: true }); };
  close.addEventListener("click", hide);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !el.hidden) hide(); });
  return { open, close: hide };
}

// Text equivalent of any picture: a list a screen reader can walk, grouped by area.
export function textList(model, goals, onOpen) {
  const det = h("details", { class: "lab-list" }, h("summary", {}, "See as a list"));
  for (const d of model.domains) {
    const gs = goals.filter((g) => g.domain === d.id);
    if (!gs.length) continue;
    det.append(h("h3", {}, `${d.glyph} ${d.label}`), h("ul", {}, gs.map((g) => h("li", {},
      h("button", { type: "button", class: "linklike", onclick: (e) => onOpen(g.id, e.currentTarget) }, g.name),
      ` due ${fmtDate(g.due)}, ${g.status === "done" ? "done" : g.status === "parked" ? "parked" : g.progress + " percent"}`))));
  }
  return det;
}

export function legendRow(items) {
  return h("ul", { class: "legend-row", "aria-label": "How to read this" }, items.map((t) => h("li", {}, t)));
}
export const domainKey = (model) => h("div", { class: "lab-key", role: "list", "aria-label": "Areas" }, model.domains.map((d) => { const g = h("span", { class: "key-glyph", "aria-hidden": "true" }, d.glyph); g.style.color = d.fill; return h("span", { class: "lk", role: "listitem" }, g, d.label); }));

export function announce(text) { let r = document.getElementById("lab-live"); if (!r) { r = h("div", { id: "lab-live", class: "sr", "aria-live": "polite" }); document.body.append(r); } r.textContent = text; }
export { reduced };
