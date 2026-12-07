// Daily question, ring, layout sheet, Ask and goal-detail lines, end to end on the demo. Usage: DEMO_PASSWORD=... node tests/meaning.mjs <base>
import { createRequire } from "node:module";
const require = createRequire("/Users/rileyrosebee/rileyrosebee.com/private/gate/");
const { chromium } = require("playwright");
const base = process.argv[2]; let bad = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) bad++; };
const b = await chromium.launch({ executablePath: process.env.HOME + "/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell" });
for (const [w, h] of [[1440, 900], [390, 844]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage(); const t = String(w);
  await p.addInitScript(() => { try { sessionStorage.setItem("welcome_seen", "1"); localStorage.setItem("goals_caption_seen", "1"); } catch {} });
  await p.goto(base + "/goals/"); await p.fill("#pw", process.env.DEMO_PASSWORD); await p.click("button[type=submit]"); await p.waitForSelector(".dash");
  await p.request.post(base + "/api/demo/reset", { headers: { Origin: base, "Content-Type": "application/json" }, data: {} }).catch(() => {});
  await p.reload(); await p.waitForSelector(".dash"); await p.waitForTimeout(1200);
  const v = (await p.locator(".dverdict").textContent()).trim();
  ok(/^(Next up: .+, due [A-Z][a-z]{2} \d+, \d{4}\.|.+ was due [A-Z][a-z]{2} \d+, \d{4}\. Move it or finish it\.)$/.test(v) && !/getting started|fresh start/i.test(v), `${t}: verdict is one factual sentence: ${v.slice(0, 60)}`);
  ok(await p.locator(".lmove").isHidden() || !/fresh start/i.test(await p.locator(".lmove").textContent()), `${t}: no fresh-start line`);
  ok(await p.locator(".pring .pnode").count() === 9, `${t}: principle ring has nine nodes`);
  const t0 = Date.now(); await p.click("#checkin-btn"); await p.waitForSelector(".qtext");
  const q = (await p.locator(".qtext").textContent()).trim(); ok(q.length > 15 && await p.locator(".qbtn").count() === 3 && await p.locator(".tdrawer .today").isHidden(), `${t}: one question, three answers, plan hidden: ${q.slice(0, 50)}`);
  await p.locator(".qbtn[data-a=some]").click(); await p.waitForSelector(".qdone"); const ms = Date.now() - t0;
  ok(ms < 15000, `${t}: answered in ${(ms / 1000).toFixed(1)} s scripted`);
  await p.waitForTimeout(1500); ok(await p.locator(".tdrawer").isHidden(), `${t}: sheet closes after the answer`);
  const st = await p.evaluate(async () => (await (await fetch("/api/state")).json()).answers.filter((a) => !a.sample));
  ok(st.length === 1 && st[0].principle >= 1 && st[0].answer === "some", `${t}: answer stored with its principle (${st[0]?.principle})`);
  ok(/in a row/.test(await p.locator(".lmove").textContent()) && await p.locator("#log-it").count() === 1, `${t}: day count updates and landing offers the next step`);
  // next day rule: same principle not offered after being used (server-side) is covered by the API test
  await p.locator(".pring .pnode").nth(8).click(); await p.waitForSelector(".rcard:not([hidden])"); ok((await p.locator(".rcard h3").textContent()).length > 3 && await p.locator("#ring-use").count() === 1, `${t}: ring node card with Use it today`);
  await p.click("#ring-use"); await p.waitForSelector(".qtext"); ok(true, `${t}: Use it today opens the question`); await p.click("#today-close");
  await p.click(".dmenu"); await p.click("#more-open"); await p.click("#open-layout"); await p.waitForTimeout(400); ok(await p.locator(".lay-lines li").count() === 4 && await p.locator(".lay-years li").count() >= 6, `${t}: How this is laid out, four lines and the rings`); await p.click("#ov-close");
  await p.click(".dmenu"); await p.click("#more-open"); await p.click("#programs-open"); await p.waitForSelector(".usage h4"); ok(await p.locator(".ubars li").count() === 9 && await p.locator(".usample").count() === 0, `${t}: Programs chart with nine bars (answers now real)`); await p.click("#prog-close"); await p.waitForTimeout(400);
  await p.locator(".flower .dot").first().click({ force: true }); await p.waitForSelector(".dr-why"); ok(/area\. (Due|Past due)/.test(await p.locator(".dr-why").textContent()), `${t}: goal detail says why here: ${(await p.locator(".dr-why").textContent()).slice(0, 70)}`);
  ok(await p.locator("#dr-ask, #dr-quiet").count() === 1, `${t}: Ask on goal detail`);
  await ctx.close();
}
await b.close(); process.exit(bad ? 1 : 0);
