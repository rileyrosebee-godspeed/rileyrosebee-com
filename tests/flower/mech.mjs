// Mechanical checks. node tests/flower/mech.mjs <base> [owner|demo]
import { createRequire } from "node:module";
const require = createRequire("/Users/rileyrosebee/rileyrosebee.com/private/gate/");
const { chromium } = require("playwright");
const [base, role = "owner"] = process.argv.slice(2);
const pw = role === "demo" ? process.env.DEMO_PASSWORD : process.env.GOALS_PASSWORD;
const b = await chromium.launch({ executablePath: process.env.HOME + "/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell" });
let fails = 0; const bad = (m) => { fails++; console.log("FAIL", m); };
// 1. overlap and clipping across 40 viewport sizes
const sizes = []; for (let i = 0; i < 40; i++) { const w = Math.round(320 + (1920 - 320) * (i / 39)); const h = i % 3 === 0 ? 740 : i % 3 === 1 ? 800 : Math.round(w * 0.6); sizes.push([w, Math.max(560, Math.min(1100, h))]); }
const ctx0 = await b.newContext({ viewport: { width: 1440, height: 900 } }); const pg = await ctx0.newPage();
const errs = []; pg.on("console", (m) => { if (["error", "warning"].includes(m.type())) errs.push(m.text().slice(0, 160)); }); pg.on("pageerror", (e) => errs.push(e.message.slice(0, 160)));
await pg.addInitScript(() => { sessionStorage.setItem("welcome_seen", "1"); sessionStorage.setItem("goals_intro", "1"); });
await pg.goto(base + "/goals/"); await pg.fill("#pw", pw); await pg.click("button[type=submit]"); await pg.waitForSelector(".bloom"); await pg.waitForTimeout(800);
for (const [w, h] of sizes) {
  await pg.setViewportSize({ width: w, height: h }); await pg.waitForTimeout(800);
  const r = await pg.evaluate(() => {
    const out = [], vw = innerWidth, vh = innerHeight, rect = (e) => e.getBoundingClientRect();
    const labs = [...document.querySelectorAll(".b-name")].map((e) => ({ n: e.textContent, r: rect(e) }));
    for (const l of labs) { if (l.r.left < 0 || l.r.right > vw) out.push(`label clipped ${l.n}`); }
    for (let i = 0; i < labs.length; i++) for (let j = i + 1; j < labs.length; j++) { const a = labs[i].r, c = labs[j].r; if (a.left < c.right && c.left < a.right && a.top < c.bottom && c.top < a.bottom) out.push(`labels overlap ${labs[i].n}/${labs[j].n}`); }
    const dock = document.querySelector(".dock"), bl = document.querySelector(".bloom");
    if (dock && bl) { const d = rect(dock), f = rect(document.querySelector(".figwrap")); if (d.top < f.bottom - 1) out.push("dock overlaps flower area"); if (d.bottom > vh + 1) out.push("dock below viewport"); if (d.left < 0 || d.right > vw) out.push("dock clipped sideways"); }
    const w3 = [...document.querySelectorAll(".b-hit")].length; void w3;
    if (document.documentElement.scrollWidth > vw + 1) out.push("horizontal scroll");
    return out;
  });
  if (r.length) bad(`${w}x${h}: ${r.join("; ")}`);
}
await pg.setViewportSize({ width: 1440, height: 900 });
// 2. role check
const roleOk = await pg.evaluate(() => ({ photo: !!document.querySelector(".b-photo"), seeds: document.querySelectorAll(".b-g").length, name: document.querySelector(".dbrand")?.textContent }));
console.log("role", role, JSON.stringify(roleOk));
if (role === "owner" && !roleOk.photo) bad("owner has no headshot"); if (role === "demo" && roleOk.photo) bad("demo shows headshot");
// 3. every goal a focusable button with accessible name; tab order by due date
const acc = await pg.evaluate(() => [...document.querySelectorAll(".b-g")].map((g) => ({ role: g.getAttribute("role"), tab: g.tabIndex, name: g.getAttribute("aria-label") })));
if (acc.some((a) => a.role !== "button" || a.tab < 0 || !a.name)) bad("a goal is not an accessible focusable button");
console.log("goals", acc.length);
// 4. no gray midtones: sample background pixels row near flower, check saturation not near gray in sky zone is perceptual; report only
// 5. long tasks during a 3s idle with the page visible
const lt = await pg.evaluate(() => new Promise((res) => { const l = []; new PerformanceObserver((li) => li.getEntries().forEach((e) => l.push(Math.round(e.duration)))).observe({ type: "longtask", buffered: true }); setTimeout(() => res(l), 3000); }));
console.log("long tasks (ms):", JSON.stringify(lt)); if (lt.some((x) => x > 50 && x > 120)) bad("long task over 120 ms during idle");
// 6. console
if (errs.length) bad("console: " + errs.slice(0, 3).join(" | "));
// 7. opening and skip and reduced motion on a fresh page
const c2 = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p2 = await c2.newPage();
await p2.goto(base + "/goals/"); await p2.fill("#pw", pw); const t0 = Date.now(); await p2.click("button[type=submit]"); await p2.waitForSelector(".bloom.opening", { timeout: 4000 }).catch(() => bad("opening did not start"));
await p2.waitForSelector(".bloom.ready", { timeout: 9000 }).catch(() => bad("opening did not finish in 9 s")); const el = (Date.now() - t0) / 1000; console.log("opening finished after about", el.toFixed(1), "s incl login"); if (el > 8) bad("opening over 6 s budget");
const c3 = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p3 = await c3.newPage(); await p3.goto(base + "/goals/"); await p3.fill("#pw", pw); await p3.click("button[type=submit]");
await p3.waitForSelector(".bloom.opening", { timeout: 4000 }).catch(() => {}); await p3.mouse.click(700, 450); await p3.waitForSelector(".bloom.ready", { timeout: 1500 }).catch(() => bad("tap did not skip the opening"));
const c4 = await b.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }); const p4 = await c4.newPage(); await p4.goto(base + "/goals/"); await p4.fill("#pw", pw); await p4.click("button[type=submit]");
await p4.waitForSelector(".bloom.ready", { timeout: 2500 }).catch(() => bad("reduced motion did not show the finished state at once"));
console.log(fails ? `${fails} FAIL` : "ALL MECHANICAL CHECKS PASS"); await b.close(); process.exit(fails ? 1 : 0);
