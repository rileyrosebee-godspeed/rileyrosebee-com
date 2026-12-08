// The Line page: the last seven exchanges, and for the demo a phone-shaped sample that plays.
// Read only. Nothing here can send a text.
import { h, reducedMotion } from "./util.js?v=2";

const bubble = (m) => h("p", { class: "lb " + (m.from === "you" ? "lb-you" : "lb-line") }, m.text);

export function buildLine(ctx) {
  const root = h("div", { class: "linepage" });
  let timer = 0;
  const stop = () => { clearTimeout(timer); timer = 0; };

  function sampleView(s) {
    const phone = h("div", { class: "phone", role: "group", "aria-label": "Sample texts" });
    const screen = h("div", { class: "pscreen", "aria-live": "polite" });
    const play = h("button", { type: "button", class: "lplay" }, "Play the week");
    phone.append(h("div", { class: "pnotch" }, "Line"), screen);
    const showAll = () => { screen.replaceChildren(...s.thread.map(bubble)); screen.scrollTop = screen.scrollHeight; };
    const start = () => {
      stop(); screen.replaceChildren(); play.disabled = true; let i = 0;
      const step = () => {
        if (i >= s.thread.length) { play.disabled = false; play.textContent = "Play again"; return; }
        screen.append(bubble(s.thread[i++])); screen.scrollTop = screen.scrollHeight;
        timer = setTimeout(step, reducedMotion() ? 0 : 650);
      };
      step();
    };
    play.addEventListener("click", start);
    showAll();
    return [
      h("p", { class: "lnote" }, "Sample. Invented person, invented goals. One text a day, and you can text back any time."),
      phone, play,
    ];
  }

  function ownerView(s) {
    const list = h("div", { class: "lthread" });
    if (!s.exchanges.length) list.append(h("p", { class: "lempty" }, "No texts yet."));
    for (const g of s.exchanges) list.append(h("div", { class: "lx" }, ...g.map(bubble)));
    const stat = { on: "On. One text a day at 11:11 Mountain Time, and you can text back any time.", paused: "Paused. No texts until you resume.", stopped: "Stopped. Text START to begin again.", "not started": "Not started yet. It texts only your own number, and only after you confirm." }[s.status || "not started"];
    const card = h("div", { class: "lcard" }, h("span", {}, "The Line sends one short text a day and lets you text back any time."), h("b", {}, stat));
    return [card, h("p", { class: "lcap" }, "The last seven exchanges"), list];
  }

  async function refresh() {
    stop();
    let s; try { s = await ctx.line(); } catch { root.replaceChildren(h("p", { class: "lempty" }, "The Line is not available right now.")); return; }
    root.replaceChildren(...(s.sample ? sampleView(s) : ownerView(s)));
  }
  return { el: root, refresh, stop, glowDomain: async () => { try { return (await ctx.line()).glow || null; } catch { return null; } } };
}
