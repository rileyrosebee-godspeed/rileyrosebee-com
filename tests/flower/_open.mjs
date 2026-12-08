// Shared helper for flower tests. Base URL must be passed explicitly. Passwords come from env.
import { createRequire } from "node:module";
const require = createRequire(process.env.PW_DIR || "/private/tmp/claude-501/s/287664215265/scratchpad/pw/");
export const { chromium } = require("playwright");
export const EXE = process.env.HOME + "/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell";
export function need(base) { if (!base || !/^https:\/\/[a-z0-9-]+\.rileyrosebee-com\.pages\.dev/.test(base)) { console.error("Refusing: pass a Pages preview base URL explicitly (not production)."); process.exit(2); } }
export async function openOwner(b, base, w, h, theme = "light", { intro = false, role = "owner", dpr = 2 } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, bypassCSP: true }); const p = await ctx.newPage();
  await p.addInitScript(([t, s]) => { try { localStorage.setItem("goals_theme", t); sessionStorage.setItem("welcome_seen", "1"); if (s) sessionStorage.setItem("goals_intro", "1"); } catch {} }, [theme, !intro]);
  const errs = []; p.on("console", (m) => { if (["error", "warning"].includes(m.type())) errs.push(m.text().slice(0, 160)); }); p.on("pageerror", (e) => errs.push("pageerror " + e.message.slice(0, 160)));
  await p.goto(base + "/goals/"); await p.fill("#pw", role === "demo" ? process.env.DEMO_PASSWORD : process.env.GOALS_PASSWORD); await p.click("button[type=submit]");
  await p.waitForSelector(".bloom", { timeout: 15000 }); await p.mouse.move(3, 3);
  return { ctx, p, errs };
}
