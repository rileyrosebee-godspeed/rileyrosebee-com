// Screenshots for the clarity pass. Usage: GOALS_PASSWORD=.. node tests/flower/clarity-shots.mjs <preview base> <outdir> [sizes like 1440x900,390x844] [themes light,dark]
import { chromium, EXE, need, openOwner } from "./_open.mjs";
import fs from "node:fs";
const [base, out, sz = "1440x900,1288x900,1024x768,390x844,360x740", th = "light,dark"] = process.argv.slice(2); need(base); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: EXE });
for (const theme of th.split(",")) for (const s of sz.split(",")) {
  const [w, h] = s.split("x").map(Number); const { ctx, p, errs } = await openOwner(b, base, w, h, theme); await p.waitForTimeout(1200);
  const t = `${theme === "light" ? "dawn" : "twilight"}-${s}`;
  await p.screenshot({ path: `${out}/landing-${t}.png` });
  await p.click(".dmenu"); await p.waitForTimeout(900); await p.screenshot({ path: `${out}/menu-${t}.png` });
  console.log(t, "errors:", errs.length, errs.slice(0, 2).join(" | "));
  await ctx.close();
}
await b.close();
