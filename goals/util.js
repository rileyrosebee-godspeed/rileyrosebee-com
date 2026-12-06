export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (k === "text") el.textContent = v;
    else if (v === true) el.setAttribute(k, "");
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}
export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function addDays(iso, n) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
export function daysBetween(a, b) {
  const p = (s) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((p(b) - p(a)) / 86400000);
}
export function longDate(iso) {
  return new Date(iso + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
}
export function shortDate(iso) {
  return new Date(iso + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
export function dayOfWeek(iso) { const [y, m, d] = iso.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); }

// Brief inline "Saved" beside a control. Fades after 1.5 seconds.
export function saved(anchor, text = "Saved", error = false) {
  const host = anchor.closest(".field, .row, .card, form, section") || anchor.parentElement;
  if (!host) return;
  host.querySelectorAll(":scope > .saved").forEach((n) => n.remove());
  const s = h("span", { class: "saved" + (error ? " err" : ""), role: "status" }, text);
  host.append(s);
  setTimeout(() => s.classList.add("gone"), error ? 3500 : 1500);
  setTimeout(() => s.remove(), error ? 4000 : 2000);
}
export const SAVE_ERROR = "Couldn't save. Try again.";
