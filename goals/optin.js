// The Line card in the Menu: the daily question, a way into the thread, and the phone form (owner only).
// Nothing here shows a score, a dot, a streak or a percentage.
import { api } from "./api.js";
import { h } from "./util.js?v=2";

export function buildOptin({ demo = false, open } = {}) {
  const root = h("div", { class: "mopt" });
  const tz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Denver"; } catch { return "America/Denver"; } })();
  const zoneName = (z) => { try { const p = new Intl.DateTimeFormat("en-US", { timeZone: z, timeZoneName: "long" }).formatToParts(new Date()).find((x) => x.type === "timeZoneName"); return (p ? p.value : z).replace(/ (Standard|Daylight) /, " "); } catch { return z.replace(/_/g, " "); } };
  let s = null, msg = "", dev = "";
  const say = (t) => h("p", { class: "mopt-msg", role: "status" }, t);
  const keep = { "data-keep": "1", type: "button" };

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
      go.addEventListener("click", async () => { try { s = { ...(await api("POST", "line/optin/verify", { code: code.value })), number: s.number }; msg = ""; dev = ""; } catch (e) { msg = e.message; } view(); });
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
      kids.push(h("p", { class: "msmall mopt-zone" }, `${zoneName(tz)}. Daily at ${s.time}.`), h("div", { class: "mopt-row" }, num, go), h("p", { class: "msmall mopt-consent" }, s.consent), h("p", { class: "msmall mopt-consent" }, h("a", { href: "/terms/", target: "_blank", rel: "noopener" }, "Terms"), " \u00B7 ", h("a", { href: "/privacy/", target: "_blank", rel: "noopener" }, "Privacy Policy")));
    }
    if (msg) kids.push(say(msg));
    return kids;
  }

  function opener() {
    const b = h("button", { ...keep, class: "mact mopen", id: "line-open" }, demo ? "See a sample conversation" : "Talk to the Line");
    b.addEventListener("click", () => open && open(b)); return b;
  }
  function view() {
    if (demo) { root.replaceChildren(h("p", { class: "mq" }, "How aligned do you feel with your future self today?"), h("p", { class: "msmall mqs" }, "A short conversation, to see how it feels."), opener()); return; }
    if (!s) { root.replaceChildren(); return; }
    root.replaceChildren(
      h("p", { class: "mq" }, "How aligned do you feel with your future self today?"),
      h("p", { class: "msmall mqs" }, "One text a day. Reply with anything, any time."),
      opener(), ...form());
  }
  async function load() { if (demo) { view(); return; } try { s = await api("GET", "line/optin"); } catch { s = null; } view(); }
  return { el: root, load };
}
