// The Programs drawer. All names, summaries and notes arrive from /api/programs, so no program, principle or founder text lives in this file.
import { h } from "./util.js?v=2";
import { api } from "./api.js";

export function createPrograms({ onUse, getAnswers, isSample }) {
  const backdrop = h("div", { class: "backdrop prog-backdrop", hidden: true });
  const el = h("aside", { class: "prog", role: "dialog", "aria-modal": "true", "aria-labelledby": "prog-title", hidden: true, tabindex: "-1" });
  const closeBtn = h("button", { type: "button", class: "dlink", id: "prog-close" }, "Close");
  const body = h("div", { class: "prog-body" });
  const foot = h("p", { class: "prog-foot", hidden: true });
  el.append(h("div", { class: "prog-head" }, h("h2", { id: "prog-title" }, "Programs"), closeBtn), body, foot);
  let data = null, lastFocus = null, loading = false;

  function pathOf(item) {
    const ol = h("ol", { class: "ppath", "aria-label": `${item.title}, steps in order` });
    item.components.forEach((c, i) => ol.append(h("li", {}, h("span", { class: "pnode", "aria-hidden": "true" }, String(i + 1)), h("span", { class: "ptext" }, h("strong", {}, c.label), c.text ? h("span", {}, c.text) : null))));
    return ol;
  }
  function card(item) {
    const c = h("article", { class: "pcard" + (item.public === false ? " private" : ""), "aria-label": item.title },
      h("div", { class: "pmeta" }, h("span", { class: "pkind" }, item.kind), item.public === false ? h("span", { class: "pkind own" }, "Owner only") : null),
      h("h3", {}, item.title),
      item.audience ? h("p", { class: "paud" }, item.audience) : null,
      h("p", { class: "psum" }, item.summary || ""));
    if (Array.isArray(item.components) && item.components.length) c.append(pathOf(item));
    if (item.url) c.append(h("a", { class: "plink", href: item.url, target: "_blank", rel: "noopener noreferrer" }, "Public page", h("span", { class: "sr" }, " (opens in a new tab)")));
    return c;
  }
  function feature(item) {
    const list = item.principles || [];
    const note = h("div", { class: "snote", role: "region", "aria-live": "polite", "aria-label": "Selected principle" }, h("p", { class: "muted" }, "Tap a circle to read a principle."));
    const arc = h("div", { class: "sarc", role: "group", "aria-label": `${item.title}, ${list.length} principles` });
    const orbs = list.map((p, i) => {
      const t = list.length > 1 ? i / (list.length - 1) : 0;
      const b = h("button", { type: "button", class: "orb", "aria-pressed": "false", "aria-label": `Principle ${p.n}, ${p.title}`, "data-n": p.n }, h("span", { "aria-hidden": "true" }, String(p.n)));
      const narrow = window.innerWidth < 560;   // nine 44px orbs cannot sit side by side on a phone, so they zigzag along the arc
      b.style.left = `${(5 + t * 90).toFixed(2)}%`;
      b.style.top = narrow ? `${(i % 2 ? 78 : 30) - 14 * Math.sin(Math.PI * t)}%` : `${(62 - 46 * Math.sin(Math.PI * t)).toFixed(2)}%`;
      b.addEventListener("click", () => select(p, b));
      return b;
    });
    arc.append(...orbs);
    function select(p, b) {
      orbs.forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
      const use = h("button", { type: "button", class: "dprimary", id: "use-today" }, "Use today");
      use.addEventListener("click", () => { onUse({ n: p.n, title: p.title, use: p.use || "", note: p.note }); close(); });
      note.replaceChildren(h("h4", {}, `Principle ${p.n}: ${p.title}`), h("p", {}, p.note), p.use ? h("p", { class: "suse" }, h("strong", {}, "Try this: "), p.use) : null, use);
    }
    // Principles by use over the last 90 days, from the owner's own answers. In the demo these are plainly labelled sample.
    function usage() {
      const cut = new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10);
      const rows = (getAnswers ? getAnswers() : []).filter((a) => a.day >= cut);
      const counts = list.map((p) => ({ p, n: rows.filter((a) => a.principle === p.n).length }));
      const max = Math.max(0, ...counts.map((c) => c.n));
      const top = counts.filter((c) => c.n === max && max > 0);
      const head = !max ? "No answers yet. Use a principle in the daily question and it shows here." : top.length === 1 ? `You lean on ${top[0].p.title} most.` : "You are spreading your attention evenly.";
      const bars = h("ol", { class: "ubars", "aria-label": "Principles by use in the last 90 days" }, counts.map((c) => {
        const li = h("li", {}, h("span", { class: "un" }, String(c.p.n)), h("span", { class: "ut", "aria-hidden": "true" }, h("i", { class: "uf" })), h("span", { class: "uc" }, `${c.n}`), h("span", { class: "sr" }, ` ${c.p.title}`));
        li.querySelector(".uf").style.width = max ? `${Math.round((c.n / max) * 100)}%` : "0%";
        return li;
      }));
      return h("div", { class: "usage" }, h("h4", {}, head), bars, isSample && isSample() ? h("p", { class: "usample" }, "Sample data") : null);
    }
    return h("article", { class: "pcard feature", "aria-label": item.title },
      h("div", { class: "pmeta" }, h("span", { class: "pkind" }, item.kind)),
      h("h3", {}, item.title), h("p", { class: "paud" }, item.audience || ""), h("p", { class: "psum" }, item.summary || ""),
      arc, note, usage(),
      item.url ? h("a", { class: "plink", href: item.url, target: "_blank", rel: "noopener noreferrer" }, "Public page", h("span", { class: "sr" }, " (opens in a new tab)")) : null);
  }
  function render() {
    const feat = data.items.find((x) => Array.isArray(x.principles) && x.principles.length);
    const rest = data.items.filter((x) => x !== feat);
    body.replaceChildren(
      data.intro ? h("p", { class: "pintro" }, data.intro) : null,
      feat ? feature(feat) : null,
      h("div", { class: "pgrid" }, rest.map(card)));
    foot.textContent = data.footer || ""; foot.hidden = !data.footer;
  }
  async function open() {
    lastFocus = document.activeElement;
    el.hidden = false; backdrop.hidden = false; document.body.classList.add("drawer-open");
    if (!data && !loading) {
      loading = true; body.replaceChildren(h("p", { class: "muted", role: "status" }, "Loading."));
      try { data = await api("GET", "programs"); render(); }
      catch { body.replaceChildren(h("p", { role: "status" }, "Couldn't load. Try again.")); }
      loading = false;
    }
    (body.querySelector(".orb") || closeBtn).focus({ preventScroll: true });
  }
  function close() { el.hidden = true; backdrop.hidden = true; document.body.classList.remove("drawer-open"); lastFocus?.focus?.({ preventScroll: true }); }
  closeBtn.addEventListener("click", () => window.dispatchEvent(new Event("goals:programs-close")));
  backdrop.addEventListener("click", () => window.dispatchEvent(new Event("goals:programs-close")));
  el.addEventListener("keydown", (e) => {
    if (e.key !== "Tab") return;
    const f = [...el.querySelectorAll("button, a[href]")].filter((x) => !x.disabled && x.offsetParent !== null);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  });
  return { el, backdrop, open, close, isOpen: () => !el.hidden };
}
