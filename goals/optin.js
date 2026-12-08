// The Line card in the Menu (owner only): the daily question, the phone form, the person's own words, and what the Line knows about them.
// The history is words, newest first. Nothing here shows a score, a dot, a streak or a percentage.
import { api } from "./api.js";
import { h } from "./util.js?v=2";

export function buildOptin() {
  const root = h("div", { class: "mopt" });
  const tz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Denver"; } catch { return "America/Denver"; } })();
  const zoneName = (z) => { try { const p = new Intl.DateTimeFormat("en-US", { timeZone: z, timeZoneName: "long" }).formatToParts(new Date()).find((x) => x.type === "timeZoneName"); return (p ? p.value : z).replace(/ (Standard|Daylight) /, " "); } catch { return z.replace(/_/g, " "); } };
  let s = null, hist = null, msg = "", dev = "", portrait = null, confirming = false;
  // on a phone the history and the Portrait stay folded until asked for, so the first screen holds the Line and the I ams
  let tab = matchMedia("(min-width: 880px)").matches ? "words" : null;
  const say = (t) => h("p", { class: "mopt-msg", role: "status" }, t);
  const keep = { "data-keep": "1", type: "button" };

  /* ---- your words, newest first ---- */
  function wordsView() {
    const ex = ((hist && hist.exchanges) || []).flat().slice().reverse().slice(0, 8);
    if (!ex.length) return h("p", { class: "msmall" }, "Your words will appear here, newest first.");
    return h("div", { class: "mhist" }, ...ex.map((m) => h("div", { class: "mhist-row " + m.from }, h("span", {}, m.text))));
  }

  /* ---- what the Line knows about you ---- */
  async function loadPortrait() { try { portrait = await api("GET", "line/portrait"); } catch { portrait = { items: [], order: [] }; } }
  function knowsView() {
    const box = h("div", { class: "mknows" });
    if (!portrait) { box.append(h("p", { class: "msmall" }, "One moment.")); return box; }
    if (!portrait.items.length) box.append(h("p", { class: "msmall" }, "Nothing yet. The Line learns only what you tell it, in your own words."));
    const by = new Map(); for (const i of portrait.items) { if (!by.has(i.facet)) by.set(i.facet, []); by.get(i.facet).push(i); }
    for (const f of portrait.order) {
      const list = by.get(f.id); if (!list) continue;
      box.append(h("h3", { class: "mkf" }, f.label), ...list.map((it) => {
        const row = h("div", { class: "mkrow" }), show = () => {
          const ed = h("button", { ...keep, class: "mopt-link" }, "Edit"), rm = h("button", { ...keep, class: "mopt-link" }, "Remove");
          ed.addEventListener("click", () => {
            const inp = h("input", { type: "text", class: "mopt-in mkin", maxlength: 240, value: it.text, "aria-label": f.label }), ok = h("button", { ...keep, class: "mopt-link" }, "Save"), no = h("button", { ...keep, class: "mopt-link" }, "Cancel");
            ok.addEventListener("click", async () => { try { await api("PATCH", `line/portrait/${it.id}`, { text: inp.value }); it.text = inp.value.trim(); show(); } catch (e) { inp.setAttribute("aria-invalid", "true"); inp.title = e.message; } });
            no.addEventListener("click", show); inp.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") ok.click(); if (e.key === "Escape") show(); });
            row.replaceChildren(inp, ok, no); inp.focus();
          });
          rm.addEventListener("click", async () => { try { await api("DELETE", `line/portrait/${it.id}`); portrait.items = portrait.items.filter((x) => x.id !== it.id); view(); } catch { /* stays */ } });
          row.replaceChildren(h("span", { class: "mkt" }, it.text), h("span", { class: "mka" }, ed, rm));
        };
        show(); return row;
      }));
    }
    if (portrait.items.length) {
      if (!confirming) { const f = h("button", { ...keep, class: "mopt-link mforget" }, "Forget everything"); f.addEventListener("click", () => { confirming = true; view(); }); box.append(f); }
      else {
        const yes = h("button", { ...keep, class: "mopt-link" }, "Yes, forget everything"), no = h("button", { ...keep, class: "mopt-link" }, "Cancel");
        yes.addEventListener("click", async () => { try { await api("POST", "line/portrait/forget", { confirm: true }); portrait = { ...portrait, items: [] }; } catch { /* stays */ } confirming = false; view(); });
        no.addEventListener("click", () => { confirming = false; view(); });
        box.append(h("p", { class: "msmall" }, "This erases everything the Line has learned about you. It cannot be undone."), h("span", { class: "mka" }, yes, no));
      }
    }
    return box;
  }

  function tabs() {
    const t = (id, label) => { const b = h("button", { ...keep, class: "mtab", "aria-pressed": String(tab === id) }, label); b.addEventListener("click", async () => { tab = tab === id && !matchMedia("(min-width: 880px)").matches ? null : id; confirming = false; if (id === "knows" && !portrait) { view(); await loadPortrait(); } view(); }); return b; };
    return h("div", { class: "mtabs", role: "group", "aria-label": "The Line" }, t("words", "Your words"), t("knows", "What the Line knows about you"));
  }

  function form() {
    const kids = [];
    if (s.state === "on") {
      kids.push(h("p", { class: "msmall" }, `Daily at ${s.time} ${zoneName(s.tz || tz).replace(/ Time$/, "")} time.`));
      const rm = h("button", { ...keep, class: "mopt-link" }, "Remove my number");
      rm.addEventListener("click", async () => { try { s = { ...(await api("DELETE", "line/optin")), time: s.time, consent: s.consent, configured: s.configured, number: s.number }; msg = ""; dev = ""; } catch (e) { msg = e.message; } view(); });
      kids.push(rm);
    } else if (s.state === "pending") {
      const code = h("input", { type: "text", inputmode: "numeric", autocomplete: "one-time-code", maxlength: 6, class: "mopt-in", "aria-label": "Six digit code", placeholder: "Six digit code" });
      const go = h("button", { ...keep, class: "mact" }, "Confirm"), back = h("button", { ...keep, class: "mopt-link" }, "Use a different number");
      go.addEventListener("click", async () => { try { s = { ...(await api("POST", "line/optin/verify", { code: code.value })), number: s.number }; msg = ""; dev = ""; await loadHist(); } catch (e) { msg = e.message; } view(); });
      back.addEventListener("click", () => { s = { ...s, state: "none" }; msg = ""; dev = ""; view(); });
      kids.push(h("p", { class: "msmall" }, "Enter the code we texted you."), h("div", { class: "mopt-row" }, code, go), back);
      if (dev) kids.push(h("p", { class: "msmall mopt-dev" }, `Your code is ${dev}.`));
    } else {
      const num = h("input", { type: "tel", inputmode: "tel", autocomplete: "tel", class: "mopt-in", "aria-label": "Mobile number", placeholder: "Mobile number" });
      const go = h("button", { ...keep, class: "mact" }, "Send code");
      go.addEventListener("click", async () => {
        if (s && s.configured === false) { msg = "Phone storage is not set up on this site yet."; view(); return; }
        try { const r = await api("POST", "line/optin", { phone: num.value, tz }); dev = r.devCode || ""; s = { ...s, state: "pending" }; msg = ""; } catch (e) { msg = e.message; } view();
      });
      kids.push(h("p", { class: "msmall mopt-zone" }, `${zoneName(tz)}. Daily at ${s.time}.`), h("div", { class: "mopt-row" }, num, go), h("p", { class: "msmall mopt-consent" }, s.consent));
    }
    if (msg) kids.push(say(msg));
    return kids;
  }

  function view() {
    if (!s) { root.replaceChildren(); return; }
    root.replaceChildren(
      h("p", { class: "mq" }, "How aligned do you feel with your future self today?"),
      h("p", { class: "msmall mqs" }, "One text a day. Reply with anything, any time."),
      ...form(), tabs(), ...(tab ? [h("div", { class: "mscroll mbody" }, tab === "words" ? wordsView() : knowsView())] : []));
  }
  async function loadHist() { try { hist = await api("GET", "line"); } catch { hist = null; } }
  async function load() { try { s = await api("GET", "line/optin"); } catch { s = null; } await loadHist(); view(); }
  return { el: root, load };
}
