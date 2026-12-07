// Records the opening, a tap ripple, a petal zoom and the breathing cycle in headless Chromium using CDP screencast,
// keeps the real frame timestamps, then resamples to one frame every 250 ms and writes a video plus a contact sheet.
// Usage: node tests/flower/motion.mjs <base> <outdir>   (needs ffmpeg and Pillow)
import { createRequire } from "node:module"; import fs from "node:fs"; import { execFileSync } from "node:child_process";
const { chromium } = createRequire("/Users/rileyrosebee/rileyrosebee.com/private/gate/")("playwright");
const [base, out] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.HOME + "/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell" });
const W = 390, H = 844;
async function clip(name, run, opts = {}) {
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 }), p = await ctx.newPage();
  await p.addInitScript(([i]) => { localStorage.setItem("goals_theme", "light"); sessionStorage.setItem("welcome_seen", "1"); if (i) sessionStorage.setItem("goals_intro", "1"); }, [!opts.intro]);
  await p.goto(base + "/goals/"); await p.fill("#pw", process.env.GOALS_PASSWORD);
  const cdp = await ctx.newCDPSession(p), frames = []; cdp.on("Page.screencastFrame", (f) => { frames.push({ t: f.metadata.timestamp, d: f.data }); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {}); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 80, everyNthFrame: 1 });
  await p.click("button[type=submit]"); await p.waitForSelector(".bloom"); const t0 = Date.now(); await p.mouse.move(3, 3); await run(p); await cdp.send("Page.stopScreencast"); await ctx.close();
  const dir = `${out}/${name}`; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const start = frames[0].t, last = frames.at(-1).t; let k = 0, n = 0;
  for (let t = 0; t <= last - start; t += 0.25) { while (k + 1 < frames.length && frames[k + 1].t - start <= t) k++; fs.writeFileSync(`${dir}/f${String(n++).padStart(3, "0")}.jpg`, Buffer.from(frames[k].d, "base64")); }
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", "4", "-i", `${dir}/f%03d.jpg`, "-c:v", "libvpx-vp9", "-pix_fmt", "yuv420p", `${out}/${name}.webm`]);
  console.log(name, frames.length, "raw frames,", n, "samples at 250 ms");
}
await clip("opening", async (p) => { await p.waitForTimeout(7000); }, { intro: true });
await clip("tap", async (p) => { await p.waitForTimeout(1200); await p.locator(".b-g").nth(3).click({ force: true }); await p.waitForTimeout(2600); });
await clip("petal", async (p) => { await p.waitForTimeout(1200); await p.locator(".b-lab").nth(1).click({ force: true }); await p.waitForTimeout(3200); });
await clip("breathing", async (p) => { await p.waitForTimeout(11000); });
await b.close();
