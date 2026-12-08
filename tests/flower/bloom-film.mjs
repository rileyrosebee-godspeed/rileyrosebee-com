// Filmstrip of the opening: eight evenly spaced frames across the 4.2 s sequence, by seeking the paused animations exactly (no timing luck).
// Usage: PW_DIR=... node tests/flower/bloom-film.mjs <outdir> [theme]    Runs on scratch databases, no server.
import { openLocal } from "./_local.mjs"; import fs from "node:fs";
const out = process.argv[2], theme = process.argv[3] || "light"; fs.mkdirSync(out, { recursive: true });
const T = [0.2, 0.75, 1.3, 1.85, 2.4, 2.95, 3.5, 4.1];
for (const [w, h, tag] of [[390, 844, "390"], [1440, 900, "1440"]]) {
  const { b, p, errs } = await openLocal(w, h, { hold: true, theme, mobile: w < 600, dpr: 1 });
  await p.waitForFunction(() => window.__held > 0, null, { timeout: 20000 }); await p.waitForTimeout(300);
  for (let i = 0; i < T.length; i++) {
    await p.evaluate((t) => { for (const a of document.getAnimations()) { try { a.pause(); a.currentTime = t * 1000; } catch {} } }, T[i]); await p.waitForTimeout(120);
    const f = `${out}/bloom-${theme}-${tag}-${i + 1}-${String(T[i]).replace(".", "p")}s.png`; await p.screenshot({ path: f }); console.log(f);
  }
  console.log(tag, "errors:", errs.filter((e) => !/404/.test(e)).join(" | ") || "none"); await b.close();
}
