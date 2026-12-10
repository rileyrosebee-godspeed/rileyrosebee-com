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

  let link = "", code = "", poll = 0;
  const stopPoll = () => { if (poll) { clearInterval(poll); poll = 0; } };
  // While a Telegram code is out, look every 4 seconds for the chat to be connected, for at most 10 minutes.
  const startPoll = () => { stopPoll(); const until = Date.now() + 10 * 60000; poll = setInterval(async () => {
    if (!root.isConnected || Date.now() > until) { stopPoll(); return; }
    if (document.hidden) return;
    try { const r = await api("GET", "line/optin"); if (r.state !== "pending") { stopPoll(); s = r; link = ""; code = ""; view(); } } catch {}
  }, 4000); };
  const legal = () => h("p", { class: "msmall mopt-consent" }, h("a", { href: "/terms/", target: "_blank", rel: "noopener" }, "Terms"), " \u00B7 ", h("a", { href: "/privacy/", target: "_blank", rel: "noopener" }, "Privacy Policy"));

  function telegram() {
    const kids = [];
    if (s.state === "on") {
      kids.push(h("p", { class: "msmall" }, `Connected on Telegram. Daily at ${s.time} Mountain time.`));
      const rm = h("button", { ...keep, class: "mopt-link" }, "Disconnect Telegram");
      rm.addEventListener("click", async () => { try { s = await api("DELETE", "line/optin"); msg = ""; } catch (e) { msg = e.message; } view(); });
      kids.push(rm);
    } else if (s.state === "pending" && code) {
      kids.push(h("p", { class: "msmall" }, "Open the Line in Telegram and tap Start. The link works for 10 minutes."));
      if (link) kids.push(h("a", { class: "mact", href: link, target: "_blank", rel: "noopener" }, "Open Telegram"));
      kids.push(h("p", { class: "msmall" }, "Or send the bot this message: ", h("code", {}, `/start ${code}`)));
      const again = h("button", { ...keep, class: "mopt-link" }, "Start over");
      again.addEventListener("click", () => { stopPoll(); s = { ...s, state: "none" }; link = ""; code = ""; msg = ""; view(); });
      kids.push(again);
    } else {
      const go = h("button", { ...keep, class: "mact" }, "Connect Telegram");
      go.addEventListener("click", async () => {
        if (s && s.configured === false) { msg = "Telegram is not set up on this site yet."; view(); return; }
        try { const r = await api("POST", "line/optin", {}); s = r; link = r.link || ""; code = r.code || ""; msg = ""; startPoll(); } catch (e) { msg = e.message; } view();
      });
      kids.push(h("p", { class: "msmall mopt-zone" }, `Mountain Time. Daily at ${s.time}.`), go, h("p", { class: "msmall mopt-consent" }, s.consent), legal());
    }
    if (msg) kids.push(say(msg));
    return kids;
  }

  function form() {
    if (s.channel === "telegram") return telegram();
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
      h("p", { class: "msmall mqs" }, s.channel === "telegram" ? "One message a day. Reply with anything, any time." : "One text a day. Reply with anything, any time."),
      opener(), ...form());
  }
  async function load() { if (demo) { view(); return; } try { s = await api("GET", "line/optin"); } catch { s = null; } view(); }
  return { el: root, load };
}
