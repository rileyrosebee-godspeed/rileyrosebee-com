// Phone opt-in, shown in the Menu "The Line" card only, and only to the owner. Number, time zone, 11:11, consent, code.
import { api } from "./api.js";
import { h } from "./util.js?v=2";

export function buildOptin() {
  const root = h("div", { class: "mopt" });
  const tz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Denver"; } catch { return "America/Denver"; } })();
  let s = null, msg = "", dev = "";
  const say = (t) => h("p", { class: "mopt-msg", role: "status" }, t);
  const flat = (t) => t.replace(/_/g, " ");
  function view() {
    if (!s || s.configured === false) { root.replaceChildren(); return; }
    const kids = [];
    if (s.state === "on") {
      kids.push(h("p", { class: "msmall" }, `Texts go to a number ending ${s.last4 || "----"}, at ${s.time} ${flat(s.tz || tz)} time.`));
      const rm = h("button", { type: "button", class: "mopt-link", "data-keep": "1" }, "Remove my number");
      rm.addEventListener("click", async () => { try { s = { ...(await api("DELETE", "line/optin")), time: s.time, consent: s.consent, configured: true }; msg = ""; dev = ""; } catch (e) { msg = e.message; } view(); });
      kids.push(rm);
    } else if (s.state === "pending") {
      const code = h("input", { type: "text", inputmode: "numeric", autocomplete: "one-time-code", maxlength: 6, class: "mopt-in", "aria-label": "Six digit code", placeholder: "Six digit code" });
      const go = h("button", { type: "button", class: "mact", "data-keep": "1" }, "Confirm");
      const back = h("button", { type: "button", class: "mopt-link", "data-keep": "1" }, "Use a different number");
      go.addEventListener("click", async () => { try { s = await api("POST", "line/optin/verify", { code: code.value }); msg = ""; dev = ""; } catch (e) { msg = e.message; } view(); });
      back.addEventListener("click", () => { s = { ...s, state: "none" }; msg = ""; dev = ""; view(); });
      kids.push(h("p", { class: "msmall" }, "Enter the code we texted you."), code, go, back);
      if (dev) kids.push(h("p", { class: "msmall mopt-dev" }, `Dry run: no text was sent. Your code is ${dev}.`));
    } else {
      const num = h("input", { type: "tel", inputmode: "tel", autocomplete: "tel", class: "mopt-in", "aria-label": "Mobile number", placeholder: "Mobile number" });
      const go = h("button", { type: "button", class: "mact", "data-keep": "1" }, "Send code");
      go.addEventListener("click", async () => { try { const r = await api("POST", "line/optin", { phone: num.value, tz }); dev = r.devCode || ""; s = { ...s, state: "pending" }; msg = ""; } catch (e) { msg = e.message; } view(); });
      kids.push(h("p", { class: "msmall" }, `One text a day at ${s.time}, ${flat(tz)} time.`), num, h("p", { class: "msmall mopt-consent" }, s.consent), go);
    }
    if (msg) kids.push(say(msg));
    root.replaceChildren(...kids);
  }
  async function load() { try { s = await api("GET", "line/optin"); } catch { s = null; } view(); }
  return { el: root, load };
}
