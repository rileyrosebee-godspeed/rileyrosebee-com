// Phone opt-in, shown in the Menu "The Line" card only, and only to the owner. Number, time zone, 11:11, consent, code.
import { api } from "./api.js";
import { h } from "./util.js?v=2";

export function buildOptin() {
  const root = h("div", { class: "mopt" });
  const tz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Denver"; } catch { return "America/Denver"; } })();
  const zoneName = (z) => { try { const p = new Intl.DateTimeFormat("en-US", { timeZone: z, timeZoneName: "long" }).formatToParts(new Date()).find((x) => x.type === "timeZoneName"); return (p ? p.value : z).replace(/ (Standard|Daylight) /, " "); } catch { return z.replace(/_/g, " "); } };
  const short = (z) => zoneName(z).replace(/ Time$/, "");
  let s = null, hist = null, msg = "", dev = "";
  const say = (t) => h("p", { class: "mopt-msg", role: "status" }, t);
  const dots = (n, dom) => { const d = h("span", { class: "mdots", role: "img", "aria-label": `${n} of 3` }, ...[1, 2, 3].map((i) => h("i", { class: i <= n ? "on" : "" }))); d.style.setProperty("--ac", `var(--a-${dom || "wealth"}, var(--gold))`); return d; };
  function history() {
    const ex = ((hist && hist.exchanges) || []).flat().slice().reverse().slice(0, 8); if (!ex.length) return h("p", { class: "msmall" }, "Your texts will appear here, newest first.");
    return h("div", { class: "mhist" }, ...ex.map((m) => { const mt = m.from === "you" ? /^([123])\b\s*(.*)$/.exec(m.text) : null; return h("div", { class: "mhist-row " + m.from }, h("span", {}, mt ? (mt[2] || "Answered") : m.text), ...(mt ? [dots(+mt[1], hist.glow)] : [])); }));
  }
  function view() {
    if (!s) { root.replaceChildren(); return; }
    const kids = [];
    if (s.state === "on") {
      kids.push(h("p", { class: "msmall" }, `Your Line is on. Daily at ${s.time} ${short(s.tz || tz)}.`));
      const rm = h("button", { type: "button", class: "mopt-link", "data-keep": "1" }, "Remove my number");
      rm.addEventListener("click", async () => { try { s = { ...(await api("DELETE", "line/optin")), time: s.time, consent: s.consent, configured: true, number: s.number }; msg = ""; dev = ""; } catch (e) { msg = e.message; } view(); });
      kids.push(history(), rm);
    } else if (s.state === "pending") {
      const code = h("input", { type: "text", inputmode: "numeric", autocomplete: "one-time-code", maxlength: 6, class: "mopt-in", "aria-label": "Six digit code", placeholder: "Six digit code" });
      const go = h("button", { type: "button", class: "mact", "data-keep": "1" }, "Confirm");
      const back = h("button", { type: "button", class: "mopt-link", "data-keep": "1" }, "Use a different number");
      go.addEventListener("click", async () => { try { s = { ...(await api("POST", "line/optin/verify", { code: code.value })), number: s.number }; msg = ""; dev = ""; await loadHist(); } catch (e) { msg = e.message; } view(); });
      back.addEventListener("click", () => { s = { ...s, state: "none" }; msg = ""; dev = ""; view(); });
      kids.push(h("p", { class: "msmall" }, "Enter the code we texted you."), code, go, back);
      if (dev) kids.push(h("p", { class: "msmall mopt-dev" }, `Your code is ${dev}.`));
    } else {
      const num = h("input", { type: "tel", inputmode: "tel", autocomplete: "tel", class: "mopt-in", "aria-label": "Mobile number", placeholder: "Mobile number" });
      const go = h("button", { type: "button", class: "mact", "data-keep": "1" }, "Send code");
      go.addEventListener("click", async () => { try { const r = await api("POST", "line/optin", { phone: num.value, tz }); dev = r.devCode || ""; s = { ...s, state: "pending" }; msg = ""; } catch (e) { msg = e.message; } view(); });
      kids.push(h("p", { class: "msmall" }, `${zoneName(tz)}. Daily at ${s.time}.`), num, h("p", { class: "msmall mopt-consent" }, s.consent), go);
    }
    if (msg) kids.push(say(msg));
    root.replaceChildren(...kids);
  }
  async function loadHist() { try { hist = await api("GET", "line"); } catch { hist = null; } }
  async function load() { try { s = await api("GET", "line/optin"); } catch { s = null; } await loadHist(); view(); }
  return { el: root, load };
}
