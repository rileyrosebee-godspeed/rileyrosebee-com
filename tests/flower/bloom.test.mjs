// The opening, in a real browser on scratch data: plays once per session, ?nobloom=1 skips it, reduced motion shows one 400 ms fade, no console errors, replay only from the Menu.
import { openLocal } from "./_local.mjs";
let bad = 0; const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) bad++; };
const real = (e) => e.filter((x) => !/404/.test(x));
{ const { b, p, errs } = await openLocal(1440, 900);
  await p.waitForFunction(() => window.__bloom && window.__bloom.done, null, { timeout: 30000 });
  const B = await p.evaluate(() => window.__bloom); ok(B.done - B.start > 5800 && B.done - B.start < 6500, `plays about 6 s, never over 6.5 s (${Math.round(B.done - B.start)} ms)`);
  ok(Object.keys(B.marks).length === 5, "marks for all five beats");
  ok(await p.evaluate(() => !document.querySelector(".b-gold, .b-flare") && document.querySelectorAll(".bloom [style*=will-change]").length === 0 && document.querySelector(".bloom.ready")), "finished clean: no leftover layers or hints");
  await p.click("text=Menu"); await p.waitForTimeout(800); await p.click("#menu-close"); await p.waitForTimeout(800);
  ok(await p.evaluate(() => !document.querySelector(".b-flare")), "closing the Menu does not replay it");
  await p.click("text=Menu"); await p.waitForTimeout(700); await p.click("#bloom-replay"); await p.waitForTimeout(1500);
  ok(await p.evaluate(() => !!document.querySelector(".bloom.opening")), "Replay in the Menu settings plays it again");
  await p.waitForFunction(() => !document.querySelector(".bloom.opening"), null, { timeout: 12000 }); ok(real(errs).length === 0, "no console errors through play, Menu and replay " + real(errs).join("|")); await b.close(); }
{ const { b, p } = await openLocal(1440, 900); await p.waitForFunction(() => window.__bloom && window.__bloom.start, null, { timeout: 30000 }); await p.waitForTimeout(1500);
  const R = await p.evaluate(() => ({ rings: [...document.querySelectorAll(".b-rg")].map((g) => g.dataset.ring), gold: document.querySelectorAll(".b-gr").length, anims: document.getAnimations().filter((a) => a.playState === "running").length,
    onlyCheap: document.getAnimations().every((a) => { try { return a.effect.getKeyframes().every((k) => Object.keys(k).every((p) => ["offset", "easing", "composite", "computedOffset", "transform", "opacity"].includes(p))); } catch { return true; } }) }));
  ok(JSON.stringify(R.rings) === JSON.stringify(["r2d", "r2a", "outer"]) && R.gold === 3, `the outer rings move as three layers, inner to outer (${R.rings.join(", ")})`);
  ok(R.anims <= 75, `no more than 75 animations running at once (${R.anims}), was about 100`);
  ok(R.onlyCheap, "only transform and opacity are animated");
  await p.waitForFunction(() => window.__bloom.done, null, { timeout: 30000 }); ok(await p.evaluate(() => document.querySelectorAll(".b-rg, .b-gr").length === 0), "the ring layers are taken apart when the bloom ends"); await b.close(); }
{ const { b, p } = await openLocal(1440, 900, { query: "nobloom=1" }); await p.waitForSelector(".bloom.ready", { timeout: 15000 });
  ok(await p.evaluate(() => window.__bloom.skipped === true && !document.querySelector(".b-flare")), "?nobloom=1 skips straight to the finished flower"); await b.close(); }
{ const { b, p } = await openLocal(1440, 900, { intro: false }); await p.waitForSelector(".bloom.ready", { timeout: 15000 }); await p.waitForTimeout(300);
  ok(await p.evaluate(() => !window.__bloom || window.__bloom.start === null), "a returning visit in the same session does not replay"); await b.close(); }
{ const { b, p, errs } = await openLocal(1440, 900, { reduced: true }); await p.waitForSelector(".bloom.ready", { timeout: 15000 });
  ok(await p.evaluate(() => !document.querySelector(".b-flare, .b-gold")), "reduced motion: the finished flower, no travelling circles");
  await p.waitForTimeout(600); ok(await p.evaluate(() => document.getAnimations().filter((a) => !(a instanceof CSSAnimation) && a.playState === "running" && a.effect.getComputedTiming().duration > 450).length === 0), "reduced motion: no scripted animation is still running after the 400 ms fade"); ok(real(errs).length === 0, "reduced motion: no console errors"); await b.close(); }
{ const { b, p, errs } = await openLocal(1440, 900, { theme: "dark" }); await p.waitForFunction(() => window.__bloom && window.__bloom.done, null, { timeout: 30000 }); ok(real(errs).length === 0, "Twilight plays the same bloom with no errors"); await b.close(); }
console.log(bad ? `bloom: ${bad} FAILED` : "bloom: all passed"); process.exit(bad ? 1 : 0);
