// Contribution blank state, with a synthetic owner state (an empty Contribution I AM). Usage: GOALS_PASSWORD=.. node tests/flower/blank.test.mjs <preview base>
import { chromium, EXE, need } from "./_open.mjs";
const base = process.argv[2]; need(base);
const b = await chromium.launch({ executablePath: EXE }); let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? "PASS " : "FAIL ") + m); };
for (const [w, h] of [[1280, 720], [1440, 900], [1920, 1080], [1100, 700], [1024, 768], [390, 844], [360, 740]]) for (const th of ["light", "dark"]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, bypassCSP: true }), p = await ctx.newPage();
  await p.addInitScript((t) => { localStorage.setItem("goals_theme", t); sessionStorage.setItem("welcome_seen", "1"); sessionStorage.setItem("goals_intro", "1"); }, th);
  await p.route("**/api/state*", async (r) => { const res = await r.fetch(), j = await res.json(); (j.domains || []).forEach((d) => { if (d.id === "contribution") d.declaration = ""; }); r.fulfill({ response: res, json: j }); });
  await p.goto(base + "/goals/"); await p.fill("#pw", process.env.GOALS_PASSWORD); await p.click("button[type=submit]"); await p.waitForSelector(".bloom"); await p.waitForTimeout(1500);
  const r = await p.evaluate(() => {
    const vis = [...document.querySelectorAll(".b-lab, .iamstack li")].filter((e) => getComputedStyle(e).display !== "none" && e.getBoundingClientRect().width > 0);
    const clipped = vis.filter((e) => { const q = e.getBoundingClientRect(); return q.left < -0.5 || q.top < -0.5 || q.right > innerWidth + 0.5 || q.bottom > innerHeight + 0.5; }).map((e) => e.textContent.trim().slice(0, 20));
    const empty = [...document.querySelectorAll(".b-iam.empty, .iamstack li.empty")].map((e) => e.textContent.trim());
    return { clipped, empty, scroll: document.documentElement.scrollHeight - innerHeight };
  });
  ok(r.clipped.length === 0 && r.empty.some((t) => /I am \.\.\./.test(t)) && r.scroll <= 1, `blank ${w}x${h} ${th}: clipped ${JSON.stringify(r.clipped)}, empty line ${JSON.stringify(r.empty)}, scroll ${r.scroll}`);
  await ctx.close();
}
await b.close(); process.exit(bad ? 1 : 0);
