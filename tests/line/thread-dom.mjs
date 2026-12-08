// Loads goals/thread.js in a real browser and fails on ANY console error or page error while opening the thread, sending a message and receiving a reply.
// The API is a stub here (no passwords, no model, no network): the page is served from a fake origin, or from a Pages preview origin when BASE is given.
// Usage: PW_DIR=.../pw/ node tests/line/thread-dom.mjs [BASE]   (BASE must be a pages.dev preview; it is only used as the page origin, the API is still stubbed)
import fs from "node:fs"; import path from "node:path";
import { chromium, EXE } from "../flower/_open.mjs";
const root = new URL("../../goals/", import.meta.url).pathname;
const base = process.argv[2] || "https://thread.test";
if (process.argv[2] && !/^https:\/\/[a-z0-9-]+\.rileyrosebee-com\.pages\.dev$/.test(base)) { console.error("Refusing: a preview base only."); process.exit(2); }
const types = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html" };
let fails = 0; const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };

async function session(viewport, { mobile = false, failFirstSend = false, demo = false, available = true } = {}) {
  const b = await chromium.launch({ executablePath: EXE }); const ctx = await b.newContext({ viewport, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 2 }); const p = await ctx.newPage();
  const errs = []; p.on("console", (m) => { if (["error", "warning"].includes(m.type())) errs.push(m.type() + ": " + m.text()); }); p.on("pageerror", (e) => errs.push("pageerror: " + e.message));
  const st = { id: 0, msgs: [{ id: 1, from: "line", kind: "daily_web", text: "How aligned do you feel with your future self today?", day: "2026-12-09" }], pending: false, sent: [], fail: failFirstSend };
  st.id = 1;
  await p.route(base + "/**", async (r) => {
    const u = new URL(r.request().url());
    if (u.pathname.startsWith("/api/")) {
      const m = r.request().method(), j = (o, s = 200) => r.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(o) });
      if (u.pathname === "/api/line/thread" && m === "GET") { const since = +u.searchParams.get("since") || 0; return j({ messages: st.msgs.filter((x) => x.id > since), pending: st.pending, available, today: "2026-12-09", ...(demo ? { sample: true } : {}) }); }
      if (u.pathname === "/api/line/thread" && m === "POST") {
        if (st.fail) { st.fail = false; return j({ error: "no" }, 500); }
        const t = JSON.parse(r.request().postData()).text; st.sent.push(t); st.msgs.push({ id: ++st.id, from: "me", kind: "guide", text: t, day: "2026-12-09" }); st.pending = true;
        setTimeout(() => { st.msgs.push({ id: ++st.id, from: "line", kind: "reply", text: "Scattered is information, not a verdict. What would make today feel like yours?", day: "2026-12-09" }); st.pending = false; }, 600);
        return j({ ok: true });
      }
      if (u.pathname === "/api/line/thread/usage") return j({ line: "This month: $0.12 of $5.00. 41 messages. 93% of the prompt read from cache." });
      if (u.pathname === "/api/line/portrait") return j({ items: [{ id: "a", facet: "fills", text: "time outside" }], order: [{ id: "fills", label: "What fills you" }] });
      return j({ error: "Not found." }, 404);
    }
    const f = path.join(root, u.pathname.replace(/^\/goals\//, "").replace(/^\//, ""));
    if (u.pathname === "/") return r.fulfill({ status: 200, contentType: "text/html", body: '<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><link rel=stylesheet href="/goals/tokens.css"><link rel=stylesheet href="/goals/glass.css"><link rel=stylesheet href="/goals/flower.css"><link rel=stylesheet href="/goals/thread.css"><body><button id=o>open</button>' });
    if (u.pathname.startsWith("/goals/") && fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({ status: 200, contentType: types[path.extname(f)] || "text/plain", body: fs.readFileSync(f) });
    return r.fulfill({ status: 404, body: "" });
  });
  await p.goto(base + "/"); await p.evaluate(async (demoFlag) => { const m = await import("/goals/thread.js?v=1"); window.__t = m.openThread({ demo: demoFlag }); }, demo);
  return { b, p, errs, st };
}

for (const [name, vp, mobile] of [["desktop 1440", { width: 1440, height: 900 }, false], ["phone 390", { width: 390, height: 844 }, true]]) {
  const { b, p, errs, st } = await session(vp, { mobile });
  await p.waitForSelector(".lt-b.line"); ok(!errs.length, `${name}: opening the thread logs nothing (${errs.join(" | ")})`);
  ok((await p.textContent(".lt-quiet")) === "No texts are sent here.", `${name}: the one quiet line`);
  await p.fill(".lt-in", "Feeling scattered today."); await p.click(".lt-send");
  await p.waitForSelector(".lt-dots", { timeout: 3000 }); ok(true, `${name}: the dots show after sending`);
  await p.waitForFunction(() => document.querySelectorAll(".lt-b.line").length >= 2 && !document.querySelector(".lt-dots"), null, { timeout: 8000 });
  ok(st.sent.length === 1 && (await p.$$(".lt-b.me")).length === 1, `${name}: sent once, my bubble shown once`);
  ok(!errs.length, `${name}: sending and receiving a reply log nothing (${errs.join(" | ")})`);
  // Enter: sends on a desktop, a new line on a phone. Shift+Enter is a new line on both.
  await p.fill(".lt-in", "one"); await p.press(".lt-in", "Shift+Enter"); await p.keyboard.type("two");
  ok((await p.inputValue(".lt-in")) === "one\ntwo", `${name}: Shift+Enter makes a new line`);
  await p.fill(".lt-in", "enter test"); await p.press(".lt-in", "Enter"); await p.waitForTimeout(400);
  if (!mobile) ok(st.sent.includes("enter test"), `${name}: Enter sends on a desktop`); else ok(!st.sent.includes("enter test"), `${name}: Enter does not send on a phone`);
  ok(!errs.length, `${name}: still nothing logged (${errs.join(" | ")})`);
  await b.close();
}
{ // a failed send keeps the words and says one calm thing
  const { b, p, errs, st } = await session({ width: 1440, height: 900 }, { failFirstSend: true });
  await p.waitForSelector(".lt-b.line"); await p.fill(".lt-in", "this must not be lost"); await p.click(".lt-send"); await p.waitForTimeout(500);
  ok((await p.inputValue(".lt-in")) === "this must not be lost", "a failed send keeps the text in the box");
  ok(/didn't go through/.test(await p.textContent(".lt-note")) && (await p.$$(".lt-b.me")).length === 0, "one calm line, no stray bubble");
  await p.click(".lt-send"); await p.waitForFunction(() => document.querySelectorAll(".lt-b.line").length >= 2, null, { timeout: 8000 });
  ok(st.sent.length === 1 && (await p.inputValue(".lt-in")) === "", "the retry goes through and clears the box");
  ok(errs.every((e) => /Failed to load resource/.test(e)), `no script errors on a failed send (${errs.join(" | ")})`); await b.close();
}
{ // the thread menu, the memory panel, the demo and the missing key
  const { b, p, errs } = await session({ width: 390, height: 844 }, { mobile: true }); await p.waitForSelector(".lt-b.line");
  await p.click(".lt-menu[aria-label]"); await p.waitForSelector("text=This month: $0.12 of $5.00"); await p.click("text=What the Line knows"); await p.waitForSelector("text=time outside"); await p.click("text=Forget everything"); ok(!!(await p.$("text=Yes, forget everything")), "two-step forget");
  ok(!errs.length, `menu and memory panel log nothing (${errs.join(" | ")})`); await b.close();
  const d = await session({ width: 390, height: 844 }, { mobile: true, demo: true }); await d.p.waitForSelector(".lt-b.line"); ok(!(await d.p.$(".lt-in")) && !d.errs.length, `demo: no composer, nothing logged (${d.errs.join(" | ")})`); await d.b.close();
  const k = await session({ width: 390, height: 844 }, { mobile: true, available: false }); await k.p.waitForSelector(".lt-b.line"); ok(/can't answer/.test(await k.p.textContent(".lt-note")) && (await k.p.$eval(".lt-in", (x) => x.disabled)) && !k.errs.length, "missing key: one calm line, composer off, nothing logged"); await k.b.close();
}
console.log(fails ? `thread-dom: ${fails} FAILED` : "thread-dom: all passed"); process.exit(fails ? 1 : 0);
