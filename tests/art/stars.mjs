// Star count equals non-parked goals, every star is keyboard reachable with a name, reduced motion stops the twinkle, no principle ring on the landing.
// Usage: GOALS_PASSWORD=... node tests/art/stars.mjs <base> [owner|demo]
import { createRequire } from "node:module";
const require = createRequire("/Users/rileyrosebee/rileyrosebee.com/private/gate/");
const { chromium } = require("playwright");
const [base, role = "owner"] = process.argv.slice(2); let bad = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) bad++; };
const b = await chromium.launch({ executablePath: process.env.HOME + "/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell" });
for (const reduce of [false, true]) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: reduce ? "reduce" : "no-preference" }); const p = await ctx.newPage();
  await p.addInitScript(() => { try { sessionStorage.setItem("welcome_seen", "1"); } catch {} });
  await p.goto(base + "/goals/"); await p.fill("#pw", role === "demo" ? process.env.DEMO_PASSWORD : process.env.GOALS_PASSWORD); await p.click("button[type=submit]"); await p.waitForSelector(".dash"); await p.waitForTimeout(3600);
  const r = await p.evaluate(async () => {
    const g = await (await fetch("/api/state", { credentials: "same-origin" })).json(); const goals = Array.isArray(g) ? g : g.goals || [];
    const stars = [...document.querySelectorAll(".flower .star")];
    const anim = stars[0] ? getComputedStyle(stars[0].querySelector(".twinkle")).animationName : "";
    return { goals: goals.filter((x) => x.status !== "parked").length, stars: stars.length, focusable: stars.filter((s) => s.getAttribute("tabindex") === "0").length, named: stars.filter((s) => (s.getAttribute("aria-label") || "").length > 5).length, anim, ring: document.querySelectorAll(".flower .ring, .flower .orb, .flower .gRing circle").length };
  });
  if (!reduce) { ok(r.goals === r.stars, `${role}: star count ${r.stars} equals non-parked goals ${r.goals}`); ok(r.focusable === r.stars && r.named === r.stars, `every star keyboard reachable (${r.focusable}) with an accessible name (${r.named})`); ok(r.ring === 0, "no principle ring on the landing"); }
  else ok(r.anim === "none", `reduced motion: twinkle animation is ${r.anim}`);
  await ctx.close();
}
await b.close(); process.exit(bad ? 1 : 0);
