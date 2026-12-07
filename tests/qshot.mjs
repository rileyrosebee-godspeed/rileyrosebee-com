import { createRequire } from "node:module";
const require = createRequire("/Users/rileyrosebee/rileyrosebee.com/private/gate/");
const { chromium } = require("playwright");
const [base, out] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.HOME + "/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell" });
for (const [w, h] of [[1440, 900], [390, 844]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage();
  await p.addInitScript(() => { try { sessionStorage.setItem("welcome_seen", "1"); localStorage.setItem("goals_caption_seen", "1"); } catch {} });
  await p.goto(base + "/goals/"); await p.fill("#pw", process.env.DEMO_PASSWORD); await p.click("button[type=submit]"); await p.waitForSelector(".dash");
  await p.request.post(base + "/api/demo/reset", { headers: { Origin: base, "Content-Type": "application/json" }, data: {} }).catch(() => {});
  await p.reload(); await p.waitForSelector(".dash"); await p.mouse.move(2, 2); await p.waitForTimeout(3300);
  await p.click("#checkin-btn"); await p.waitForSelector(".qtext"); await p.waitForTimeout(500); await p.screenshot({ path: `${out}/${w}-question.png` });
  await p.click("#today-close"); await p.locator(".pring .pnode").nth(8).click(); await p.waitForTimeout(500); await p.screenshot({ path: `${out}/${w}-ring.png` });
  await p.keyboard.press("Escape"); await p.locator(".flower .dot").first().click({ force: true }); await p.waitForTimeout(600); await p.screenshot({ path: `${out}/${w}-detail.png` });
  await ctx.close();
}
await b.close();
