// Clarity pass checks, on a preview. Usage: GOALS_PASSWORD=.. node tests/flower/clarity.test.mjs <preview base> [outdir]
// 1 ring pixels  2 headshot pixels  3 overlap and clipping 320..1920  4 no scroll  5 banned words in the rendered owner view
import { createRequire } from "node:module";
import { chromium, EXE, need, openOwner } from "./_open.mjs";
const rq = createRequire(process.env.PW_DIR || "/private/tmp/claude-501/s/287664215265/scratchpad/pw/"); const { PNG } = rq("pngjs");
const [base, out = "private/art/flower/clarity/test"] = process.argv.slice(2); need(base);
import fs from "node:fs"; fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: EXE });
let bad = 0, nOk = 0; const ok = (c, m) => { if (c) nOk++; else bad++; console.log((c ? "PASS " : "FAIL ") + m); };
const lum = (d, i) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
const decode = (buf) => PNG.sync.read(buf);
const settle = async (p) => { await p.waitForTimeout(1500); await p.addStyleTag({ content: "*{animation:none!important;transition:none!important}" }); await p.mouse.move(3, 3); await p.waitForTimeout(200); };

/* ---- 1 and 2: ring and headshot, Dawn and Twilight, desktop and phone ---- */
for (const theme of ["light", "dark"]) for (const [w, h] of [[1440, 900], [1288, 900], [390, 844], [360, 740]]) {
  const T = `${theme === "light" ? "dawn" : "twilight"}-${w}x${h}`;
  const { ctx, p } = await openOwner(b, base, w, h, theme); await settle(p);
  const g = await p.evaluate(() => { const r = document.querySelector(".bloom"), hub = r.querySelector(".b-hubdisc").getBoundingClientRect(), lines = r.querySelector(".b-outer, .b-ring circle") || r.querySelector(".b-lines circle"); const ob = (r.querySelector(".b-ring circle") || lines).getBoundingClientRect();
    return { cx: hub.x + hub.width / 2, cy: hub.y + hub.height / 2, hr: hub.width / 2, R: ob.width / 2 / 3, seeds: [...r.querySelectorAll(".b-g")].map((e) => { const q = e.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; }) }; });
  const full = decode(await p.screenshot());
  // glow layer only: hairlines, seeds, names and the hub are hidden, so what is left is every tint, halo, bloom and light the flower adds to the sky
  await p.evaluate(() => { document.querySelectorAll(".bloom .b-lines, .bloom .b-arcs, .bloom .b-trace, .bloom .b-g, .bloom .b-goals, .bloom .b-labels, .bloom .b-hub, .bloom .b-trail").forEach((e) => { e.style.visibility = "hidden"; }); });
  const glow = decode(await p.screenshot());
  await p.evaluate(() => { document.querySelector(".bloom").style.visibility = "hidden"; }); const sky = decode(await p.screenshot());
  const S = 2, at = (img, x, y) => ((Math.round(y * S) * img.width + Math.round(x * S)) << 2);
  // 1a: samples on circles of 0.30R, 0.40R, 0.50R must not be brighter than the sky behind them by more than 18 percent of the range (a hairline crossing is thin, so take the median of a short arc)
  let worst = 0;
  for (const f of [0.3, 0.4, 0.5]) for (let a = 0; a < 360; a += 5) {
    const ds = []; for (let k = -2; k <= 2; k++) { const an = ((a + k) * Math.PI) / 180, x = g.cx + Math.cos(an) * f * g.R * 3, y = g.cy + Math.sin(an) * f * g.R * 3; const i = at(glow, x, y); ds.push((lum(glow.data, i) - lum(sky.data, at(sky, x, y))) / 255); }
    ds.sort((u, v) => u - v); worst = Math.max(worst, ds[2]);   // median of five
  }
  ok(worst <= 0.18, `ring ${T}: brightest glow on the arc is ${(worst * 100).toFixed(1)} percent above the sky (limit 18)`);
  // 1b: central region (0.3 of the flower radius), no added pixel above 92 percent white outside the headshot and the seed cores
  let hot = 0; const rad = 0.3 * g.R * 3;
  for (let y = Math.floor(g.cy - rad); y <= g.cy + rad; y++) for (let x = Math.floor(g.cx - rad); x <= g.cx + rad; x++) {
    const dd = Math.hypot(x - g.cx, y - g.cy); if (dd > rad || dd <= g.hr + 2) continue; if (g.seeds.some(([sx, sy]) => Math.hypot(x - sx, y - sy) < 16)) continue;
    const i = at(full, x, y), L = lum(full.data, i), Ls = lum(sky.data, at(sky, x, y)); if (L > 0.92 * 255 && L - Ls > 8) hot++;
  }
  ok(hot === 0, `center ${T}: ${hot} added near-white pixels in the central 30 percent`);
  // 2: the headshot's average colour matches the photo (with the page's own tone-down filter), so nothing can hide it
  await p.evaluate(() => { document.querySelectorAll(".bloom, .bloom *").forEach((e) => { if (e.style && e.style.visibility === "hidden") e.style.visibility = ""; }); });
  const want = await p.evaluate(async () => { const f = getComputedStyle(document.querySelector(".b-photo")).filter; const img = new Image(); img.src = "/api/headshot?v=2"; await img.decode(); const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"); x.filter = f; const s = Math.min(img.width, img.height); x.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 64, 64); const d = x.getImageData(16, 16, 32, 32).data; let r = 0, g2 = 0, bl = 0, n = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; g2 += d[i + 1]; bl += d[i + 2]; n++; } return [r / n, g2 / n, bl / n]; });
  const full2 = decode(await p.screenshot()); let r = 0, g2 = 0, bl = 0, n = 0; const q = g.hr * 0.5;
  for (let y = Math.floor(g.cy - q); y <= g.cy + q; y++) for (let x = Math.floor(g.cx - q); x <= g.cx + q; x++) { if (Math.hypot(x - g.cx, y - g.cy) > q) continue; const i = at(full2, x, y); r += full2.data[i]; g2 += full2.data[i + 1]; bl += full2.data[i + 2]; n++; }
  const got = [r / n, g2 / n, bl / n], dmax = Math.max(...got.map((v, i) => Math.abs(v - want[i])));
  ok(dmax <= 22, `headshot ${T}: centre colour within ${dmax.toFixed(1)} of the photo (limit 22), hub ${(g.hr * 2).toFixed(0)} px`);
  ok(Math.abs(g.hr * 2 - (w < 1100 ? 60 : 72)) <= 1, `headshot ${T}: diameter ${(g.hr * 2).toFixed(1)} px`);
  fs.writeFileSync(`${out}/center-${T}.png`, await p.screenshot({ clip: { x: Math.max(0, g.cx - 100), y: Math.max(0, g.cy - 100), width: 200, height: 200 } }));
  await ctx.close();
}

/* ---- 3: overlap and clipping, widths 320 to 1920 ---- */
const WIDTHS = [320, 360, 375, 390, 414, 600, 768, 879, 880, 1024, 1099, 1100, 1280, 1440, 1600, 1920];
let overlapBad = 0;
for (const w of WIDTHS) {
  const h = w < 700 ? 740 : w < 1100 ? 800 : 900;
  const { ctx, p } = await openOwner(b, base, w, h, "light", { dpr: 1 }); await settle(p);
  const r = await p.evaluate(() => {
    const vw = innerWidth, vh = innerHeight, rect = (e) => { const q = e.getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height, r: q.right, b: q.bottom }; };
    const items = [...document.querySelectorAll(".b-lab .b-name, .b-lab .b-iam, .iamstack li, .dbrand, .dmenu")].filter((e) => { const cs = getComputedStyle(e); return cs.display !== "none" && cs.visibility !== "hidden" && e.getBoundingClientRect().width > 0; }).map((e) => ({ t: (e.textContent || "").trim().slice(0, 24), ...rect(e), name: e.classList.contains("b-name") }));
    const svg = document.querySelector(".bloom").getBoundingClientRect(), ring = document.querySelector(".b-ring circle, .b-outer"); const rb = ring ? ring.getBoundingClientRect() : null;
    return { vw, vh, items, ring: rb && { cx: rb.x + rb.width / 2, cy: rb.y + rb.height / 2, R: rb.width / 2 }, scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight] };
  });
  const probs = [];
  for (const it of r.items) { if (it.x < -0.5 || it.r > r.vw + 0.5 || it.y < -0.5 || it.b > r.vh + 0.5) probs.push(`clipped: ${it.t}`); }
  for (let i = 0; i < r.items.length; i++) for (let j = i + 1; j < r.items.length; j++) { const a = r.items[i], c = r.items[j]; if (a.x < c.r - 0.5 && c.x < a.r - 0.5 && a.y < c.b - 0.5 && c.y < a.b - 0.5) probs.push(`overlap: ${a.t} / ${c.t}`); }
  if (r.vw >= 1100 && r.ring) for (const it of r.items.filter((x) => !/^(Riley|MENU)$/i.test(x.t))) { const nx = Math.max(it.x, Math.min(r.ring.cx, it.r)), ny = Math.max(it.y, Math.min(r.ring.cy, it.b)); if (Math.hypot(nx - r.ring.cx, ny - r.ring.cy) < r.ring.R - 1) probs.push(`on the flower: ${it.t}`); }
  if (r.scroll[0] > r.vw + 1) probs.push("horizontal scroll");
  if (r.vw < 1100 && r.scroll[1] > r.vh + 1) probs.push(`landing scrolls (${r.scroll[1]} > ${r.vh})`);
  ok(!probs.length, `layout ${w}x${h}: ${probs.length ? probs.slice(0, 4).join("; ") : "no overlap, no clipping, no scroll"}`); overlapBad += probs.length;
  await ctx.close();
}

/* ---- 4: scroll rules, and 5: banned words, in the rendered owner view ---- */
const BAN = /check[\s-]?in|next up|next step|\bnext:|\bsample\b|\btodo\b|\bundefined\b|\bnan\b|\bnull\b|coming soon|\bbeta\b|\bdraft\b|\b0 ?percent\b|\d ?%/i;
for (const [w, h] of [[1280, 720], [1440, 900], [390, 844], [360, 740]]) for (const theme of ["light", "dark"]) {
  const { ctx, p } = await openOwner(b, base, w, h, theme); await settle(p);
  const land = await p.evaluate(() => ({ s: document.documentElement.scrollHeight <= innerHeight, t: document.body.innerText + " " + [...document.querySelectorAll("[aria-label],[title],[placeholder],[alt]")].map((e) => [e.getAttribute("aria-label"), e.getAttribute("title"), e.getAttribute("placeholder"), e.getAttribute("alt")].join(" ")).join(" ") + " " + [...document.querySelectorAll(".sr")].map((e) => e.textContent).join(" ") }));
  ok(land.s, `landing ${w}x${h} ${theme}: page does not scroll`); const m1 = BAN.exec(land.t); ok(!m1, `landing ${w}x${h} ${theme}: no banned words${m1 ? " (" + m1[0] + ")" : ""}`);
  await p.click(".dmenu"); await p.waitForTimeout(900);
  const menu = await p.evaluate(() => { const m = document.querySelector(".mdash"); const g = [...m.querySelectorAll(".mgh")]; return { fit: m.scrollHeight <= m.clientHeight + 1, sh: m.scrollHeight, ch: m.clientHeight, t: m.innerText + " " + [...m.querySelectorAll("[aria-label],[title],[placeholder]")].map((e) => [e.getAttribute("aria-label"), e.getAttribute("title"), e.getAttribute("placeholder")].join(" ")).join(" "), order: [...m.querySelectorAll(".mcard .mk")].map((e) => e.textContent), groups: g.length }; });
  if (w >= 1280) ok(menu.fit, `menu ${w}x${h} ${theme}: no scroll (${menu.sh} <= ${menu.ch})`);
  ok(JSON.stringify(menu.order) === JSON.stringify(["The Line", "My I ams", "Goals", "Guide", "Settings"]) || JSON.stringify(menu.order) === JSON.stringify(["The Line", "My I ams", "Goals", "Guide", "Settings"]), `menu ${w}x${h} ${theme}: sections ${menu.order.join(" | ")}`);
  const m2 = BAN.exec(menu.t); ok(!m2, `menu ${w}x${h} ${theme}: no banned words${m2 ? " (" + m2[0] + ")" : ""}`);
  if (w < 880) { const first = await p.evaluate(() => { const q = (t) => { const c = [...document.querySelectorAll(".mcard")].find((x) => x.querySelector(".mk")?.textContent === t); return c ? c.getBoundingClientRect().bottom : 1e9; }; return [q("The Line"), q("My I ams"), innerHeight]; }); ok(first[1] <= first[2], `menu ${w}x${h} ${theme}: The Line and My I ams on the first screen (bottom ${Math.round(first[1])} <= ${first[2]})`); }
  await ctx.close();
}
await b.close(); console.log(`${nOk} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
