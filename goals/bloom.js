// The Flower of Life as the whole experience. SVG, vanilla. Goals are small lights that grow out of the lattice.
// API matches what dash.js needs: setDomains, update, setCenter, setHub, intro, bloom, pulseHub, domainProgress, overall, setFocus, gather, ungather.
import { flowerGeometry, whyHere, fullDate } from "./flower-geometry.js?v=2";
import { placeGoals, nearestCircle, separate, latticeNodes } from "./lattice.js?v=3";

const NS = "http://www.w3.org/2000/svg";
const f2 = (n) => Math.round(n * 100) / 100;
export function svg(tag, attrs = {}, ...kids) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined && v !== false) e.setAttribute(k, v === true ? "" : v);
  for (const c of kids) if (c) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
}
const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => { const A = hex(a), B = hex(b); return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join(""); };
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), gam = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
const toLch = (h) => { const [r, g, b] = hex(h).map((x) => lin(x / 255)); const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), sc = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b); const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * sc, a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * sc, bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * sc; return [L, Math.hypot(a, bb), (Math.atan2(bb, a) * 180) / Math.PI]; };
const fromLch = ([L, C, H]) => { const a = C * Math.cos((H * Math.PI) / 180), b = C * Math.sin((H * Math.PI) / 180), l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, sc = (L - 0.0894841775 * a - 1.291485548 * b) ** 3; const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * sc, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * sc, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * sc]; return "#" + rgb.map((x) => Math.round(Math.max(0, Math.min(1, gam(Math.max(0, x)))) * 255).toString(16).padStart(2, "0")).join(""); };
const lchMix = (a, b, t) => { const A = toLch(a), B = toLch(b); let dh = B[2] - A[2]; if (dh > 180) dh -= 360; if (dh < -180) dh += 360; return fromLch([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + dh * t]); };
const AREA_FALLBACK = { wealth: "#C99A1E", craft: "#1F9E78", connection: "#2E86D1", home: "#D8508A", body: "#EB7424", contribution: "#7B5CC8" };
const STACK_W = 1100, IAM_FS = 18, IAM_LH = 22;
export const AREA_ANGLE = (i) => -90 + 60 * i;

export function createBloom(container, opts = {}) {
  const { prefix = "b-", interactive = true, hubImage = null, monogram = "", onOpen = () => {}, onPetal = () => {}, onHub = () => {}, playIntro = false, centerName = "" } = opts;
  let domains = opts.domains || [], goals = [], view = { focusDomain: null, todayIso: "", inset: { r: 0, b: 0 } };
  let wedges = [], labelMask = null, W = 0, H = 0, R = 60, cx = 0, cy = 0, geo = flowerGeometry(60), pos = {}, prog = {}, overallV = null, centerLevel = 0, gathered = false;
  const timers = new Set(), anims = new Set();
  let cardGoal = null;

  const root = svg("svg", { class: "bloom", role: "group", "aria-label": "Flower of Life with your goals", focusable: "false" });
  const defs = svg("defs");
  const sun = svg("g", { class: "b-sun", "aria-hidden": "true" });
  const world = svg("g", { class: "b-world" });
  const atmos = svg("g", { class: "b-atmos", "aria-hidden": "true" });
  const gLines = svg("g", { class: "b-lines", "aria-hidden": "true" });
  const gPetal = svg("g", { class: "b-petals" });
  const gTravel = svg("g", { class: "b-travel", "aria-hidden": "true" });
  const gArcs = svg("g", { class: "b-arcs", "aria-hidden": "true" });
  const gGoals = svg("g", { class: "b-goals" });
  const gFx = svg("g", { class: "b-fx", "aria-hidden": "true" });
  const gLab = svg("g", { class: "b-labels" });
  const gHub = svg("g", { class: "b-hub" });
  const gTrail = svg("g", { class: "b-trail", "aria-hidden": "true" });
  world.append(atmos, gPetal, gLines, gTravel, gArcs, gGoals, gFx, gLab, gHub);
  root.append(defs, sun, world, gTrail);
  container.append(root);
  const card = document.createElement("div"); card.className = "bcard"; card.hidden = true; card.setAttribute("role", "dialog"); card.setAttribute("aria-label", "Goal");
  const iamLayer = document.createElement("div"); iamLayer.className = "biam"; iamLayer.hidden = true;
  container.append(card, iamLayer);

  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const colors = () => ({ warm: css("--seed-warm") || "#E8B54A", cool: css("--seed-cool") || "#B9CCE8", core: css("--seed-core") || "#FFFFFF" });
  const colorOf = (d) => (d && d.color) || { wealth: "#C9A24A", craft: "#6FAE92", body: "#D9915E", connection: "#7F93CC", home: "#D08AA0", contribution: "#A58BC9" }[d && d.id] || "#9AA";
  const areaColor = (id) => css(`--a-${id}`) || AREA_FALLBACK[id] || "#C99A1E";
  const slots = () => { const n = domains.length ? domains : []; const out = n.slice(0, 6); while (out.length < 6) out.push(null); return out; };
  const order = () => slots().map((d, i) => (d ? d.id : `__e${i}`));
  const label = (id) => (domains.find((d) => d.id === id) || {}).label || id;
  const avg = (l) => l.reduce((s, g) => s + (g.progress || 0), 0) / l.length;

  /* ---------- sizing ---------- */
  let iamLines = [], labLines = 1, labH = 56;
  const iamText = (d) => ((d && d.declaration) || "").trim() || "I am ...";
  // at most two lines of about 28 characters, so a long statement never runs off the page
  function wrapIam(t) { if (t.length <= 32) return [t]; const w = t.split(" "); let a = ""; while (w.length && (a + " " + w[0]).trim().length <= 32) a = (a + " " + w.shift()).trim(); let b = w.join(" "); if (b.length > 34) b = b.slice(0, 33).trimEnd() + "\u2026"; return b ? [a, b] : [a]; }
  function measure() {
    W = container.clientWidth; H = container.clientHeight;
    if (!W || !H) return false;
    // the outer ring (3R) with a small margin is the largest thing that fits; area names sit on the ring itself
    const compact = W < STACK_W; root.classList.toggle("compact", compact);
    const fs0 = compact ? 12.5 : 14;
    const longest = Math.max(8, ...slots().map((d) => (d ? d.label.length : 0)));
    iamLines = slots().map((d) => (d ? wrapIam(iamText(d)) : [])); labLines = Math.max(1, ...iamLines.map((l) => l.length));
    if (compact) R = Math.min(Math.min(W, H) / 2 / 3.1, (W / 2 - 4) / 3);
    else {
      // the I am statements sit just outside the ring, so the flower leaves room for them on the sides, above and below
      const stW = Math.max(longest * fs0 * 1.1, ...iamLines.flat().map((t) => t.length * IAM_FS * 0.5));
      labH = 68 + (labLines - 1) * IAM_LH;   // name, then the statement, with air below the last line
      R = Math.max(30, Math.min(H / 2 / 3.14, (W / 2 - stW - 34) / 2.6, (H - 2 * labH) / 6));
    }
    cx = W / 2; cy = H / 2;
    geo = flowerGeometry(R);
    root.setAttribute("viewBox", `0 0 ${W} ${H}`);
    return true;
  }

  /* ---------- static drawing ---------- */
  function drawStatic() {
    defs.replaceChildren(); atmos.replaceChildren(); gLines.replaceChildren(); gPetal.replaceChildren(); gLab.replaceChildren(); gHub.replaceChildren(); sun.replaceChildren();
    // gradient strokes: champagne at the top, deeper gold below
    const lg = svg("linearGradient", { id: `${prefix}lg`, gradientUnits: "userSpaceOnUse", x1: 0, y1: f2(-3 * R), x2: 0, y2: f2(3 * R) });
    lg.append(svg("stop", { offset: "0", class: "b-ln1" }), svg("stop", { offset: "1", class: "b-ln2" }));
    const sg = svg("radialGradient", { id: `${prefix}sun` }); sg.append(svg("stop", { offset: "0", class: "b-sun1" }), svg("stop", { offset: ".5", class: "b-sun2", "stop-opacity": ".55" }), svg("stop", { offset: "1", class: "b-sun3", "stop-opacity": "0" }));
    const cg = svg("radialGradient", { id: `${prefix}seedg` }); cg.append(svg("stop", { offset: "0", "stop-color": "#FFFFFF" }), svg("stop", { offset: ".55", class: "b-cg1" }), svg("stop", { offset: "1", class: "b-cg2" }));
    defs.append(lg, sg, cg);
    { const T = 4.2 * R, pat = svg("pattern", { id: `${prefix}rb`, patternUnits: "userSpaceOnUse", patternContentUnits: "userSpaceOnUse", x: f2(-T), y: f2(-T), width: f2(2 * T), height: f2(2 * T) }); wedges = []; const wg = svg("g", { transform: `translate(${f2(T)} ${f2(T)})` }); pat.append(wg);
      const N = 96, rr = T * 1.5; for (let i = 0; i < N; i++) { const a0 = ((i - 0.6) / N) * 2 * Math.PI, a1 = ((i + 1.6) / N) * 2 * Math.PI, w = svg("path", { d: `M0 0L${f2(Math.cos(a0) * rr)} ${f2(Math.sin(a0) * rr)}L${f2(Math.cos(a1) * rr)} ${f2(Math.sin(a1) * rr)}Z` }); w.dataset.deg = String(((i + 0.5) / N) * 360); wedges.push(w); wg.append(w); } defs.append(pat); }
    sun.append(svg("ellipse", { class: "b-sunbloom", cx: f2(cx), cy: f2(H + R * 0.6), rx: f2(Math.max(W * 0.7, R * 6)), ry: f2(R * 5.2), fill: `url(#${prefix}sun)` }));
    // atmosphere: a larger, blurred second copy of the geometry
    // echoes: the ring keeps radiating into the sky, slowly, so the space around the flower is lit rather than empty
    [3.5, 4.3, 5.3].forEach((m, i) => { const e = svg("circle", { r: f2(R * m), class: "b-echo" }); e.style.setProperty("--i", i); atmos.append(e); });
    // the lattice. Seed circles (centre and the six around it) and the outer ring are a little stronger
    const ring = svg("g", { class: "b-ring" }), seed = svg("g", { class: "b-seed" }), rest = svg("g", { class: "b-rest" });
    geo.circles.forEach((c) => {
      const el = svg("circle", { cx: f2(c.x), cy: f2(c.y), r: f2(R), "data-c": c.id, pathLength: 1, class: "b-c" });
      (c.ring === "center" || c.ring === "r1" ? seed : rest).append(el);
    });
    // the outer ring breaks around each area name, like an instrument dial
    const mid = `${prefix}ringmask`, mask = svg("mask", { id: mid, maskUnits: "userSpaceOnUse", x: f2(-3.4 * R), y: f2(-3.4 * R), width: f2(6.8 * R), height: f2(6.8 * R) });
    mask.append(svg("rect", { x: f2(-3.4 * R), y: f2(-3.4 * R), width: f2(6.8 * R), height: f2(6.8 * R), fill: "#fff" }));
    const ringEl = svg("circle", { r: f2(3 * R), pathLength: 1, class: "b-c b-outer", mask: `url(#${mid})` });
    // a second mask clears the lattice, and the sky echoes, behind every area name: type on clean sky, no halo
    const lmid = `${prefix}lblmask`, lm = svg("mask", { id: lmid, maskUnits: "userSpaceOnUse", x: f2(-W), y: f2(-H), width: f2(2 * W), height: f2(2 * H) });
    lm.append(svg("rect", { x: f2(-W), y: f2(-H), width: f2(2 * W), height: f2(2 * H), fill: "#fff" })); defs.append(lm); labelMask = lm;
    // (no dock any more: the old blurred clearing rect is gone, so the mask holds no filter and costs almost nothing to repaint)
    if (root.classList.contains("compact")) { gLines.setAttribute("mask", `url(#${lmid})`); gPetal.setAttribute("mask", `url(#${lmid})`); atmos.setAttribute("mask", `url(#${lmid})`); } else { gLines.removeAttribute("mask"); gPetal.removeAttribute("mask"); atmos.removeAttribute("mask"); }
        defs.append(mask); ring.append(ringEl);
    gLines.append(rest, seed, ring);
    // petal light: a faint radial light in each area's petal that rises as steps accumulate
    slots().forEach((d, i) => {
      if (!d) return; const c = geo.circles[1 + i];
      const gid = `${prefix}pl${i}`, rg = svg("radialGradient", { id: gid }); rg.append(svg("stop", { offset: "0", class: "b-pl1" }), svg("stop", { offset: "1", class: "b-pl2" }));
      defs.append(rg);
      const lit = svg("circle", { cx: f2(c.x), cy: f2(c.y), r: f2(R * 0.98), fill: `url(#${gid})`, class: "b-pl", "data-d": d.id });
      const hit = svg("circle", { cx: f2(c.x), cy: f2(c.y), r: f2(R * 0.98), class: "b-phit", "data-d": d.id, fill: "transparent" });
      if (interactive) hit.addEventListener("click", () => { if (gathered) return; hideCard(); onPetal(d.id); });
      gPetal.append(lit, hit);
    });
    // area names and their I am statements sit just outside the ring: name in small spaced caps, the statement in serif beneath it
    const comp = W < STACK_W, fs = comp ? 12.5 : 14;
    gLab.style.setProperty("--lab", `${fs}px`);
    slots().forEach((d, i) => {
      if (!d) return; const a = AREA_ANGLE(i), c = Math.cos((a * Math.PI) / 180), sn = Math.sin((a * Math.PI) / 180), x = c * 3 * R, y = sn * 3 * R, side = Math.abs(c) > 0.5;
      const g = svg("g", { class: "b-lab" + (side ? " side" : ""), "data-d": d.id, role: "button", tabindex: interactive ? 0 : -1, "aria-label": `${d.label}. ${(d.declaration || "").trim() || "Write your I am."} Open this area.` });
      let gx, ny, anchor, lines = iamLines[i] || [];
      if (comp) { anchor = !side ? "middle" : c < 0 ? "start" : "end"; gx = !side ? x : x + (c < 0 ? 12 : -12); ny = y + fs * 0.36; }
      else if (side) { anchor = c < 0 ? "end" : "start"; gx = x + (c < 0 ? -36 : 36); ny = y - (lines.length * IAM_LH) / 2 + 2; }
      else { anchor = "middle"; gx = x; ny = sn < 0 ? y - 14 - lines.length * IAM_LH - 8 : y + 28; }
      const t = svg("text", { x: f2(gx), y: f2(ny), "text-anchor": anchor, class: "b-name" }); t.textContent = d.label;
      g.append(t);
      if (!comp) {
        const m = svg("text", { x: f2(gx), "text-anchor": anchor, class: "b-iam" + ((d.declaration || "").trim() ? "" : " empty") });
        lines.forEach((ln, k) => { const ts = svg("tspan", { x: f2(gx), y: f2(ny + 24 + k * IAM_LH) }); ts.textContent = ln; m.append(ts); });
        g.append(m);
      }
      gLab.append(g);
      g.__t = t; g.__x = gx; g.__y = y; g.__d = d; g.__side = side;
    });
    const nodePts = latticeNodes(geo).map((n) => [n.x, n.y, 0]);
    requestAnimationFrame(() => {
      for (const g of gLab.children) {
        const t = g.__t; if (!t || !t.getBBox) continue; let bb = t.getBBox(); const padY = 8;
        if (g.__side && W < STACK_W) { // phone: slide the name along the ring until no seed or lattice crossing sits under it or its dot
          const pts = nodePts.concat(Object.values(pos || {}).map((q) => [q.x, q.y, 1])), hit = (dy) => pts.reduce((n, q) => n + (q[0] > bb.x - 16 - (q[2] ? 16 : 0) && q[0] < bb.x + bb.width + 6 + (q[2] ? 16 : 0) && q[1] > bb.y + dy - 4 - (q[2] ? 14 : 0) && q[1] < bb.y + dy + bb.height + 4 + (q[2] ? 14 : 0) ? (q[2] ? 2 : 1) : 0), 0);
          let best = 0, bs = hit(0); for (let k = 1; k <= 14; k++) for (const dy of [4 * k, -4 * k]) { const sc = hit(dy) + Math.abs(dy) / 30; if (sc < bs) { bs = sc; best = dy; } }
          if (best) { t.setAttribute("y", f2(+t.getAttribute("y") + best)); g.__y += best; bb = t.getBBox(); }
        }
        const py = Math.max(padY, (44 - bb.height) / 2), hit = svg("rect", { x: f2(bb.x - 21), y: f2(bb.y - py), width: f2(Math.max(bb.width + 30, 44)), height: f2(bb.height + 2 * py), class: "b-lhit", fill: "transparent" });
        g.prepend(hit);
        { const dot = svg("circle", { cx: f2(bb.x - 12), cy: f2(bb.y + bb.height / 2 - 0.5), r: 4, class: "b-ldot" }); dot.style.fill = areaColor(g.__d.id); g.append(dot); }
        if (labelMask && root.classList.contains("compact")) {   // a soft edge without a filter: a wide faint rect under a tight solid one
          labelMask.append(svg("rect", { x: f2(bb.x - 26), y: f2(bb.y - 12), width: f2(bb.width + 52), height: f2(bb.height + 24), rx: 10, fill: "#000", "fill-opacity": "0.45" }), svg("rect", { x: f2(bb.x - 20), y: f2(bb.y - 7), width: f2(bb.width + 40), height: f2(bb.height + 14), rx: 7, fill: "#000" }));
        }
      }
    });
    if (interactive) for (const g of gLab.children) { const go = () => { hideCard(); onPetal(g.__d.id); }; g.addEventListener("click", go); g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } }); }
    drawHub();
    applyTheme();
  }
  // the prism: hue flows continuously around the hub by angle, in OKLCH, through the six area colours
  function hueAt(deg) {
    const sl = slots().map((d, i) => d && { a: ((AREA_ANGLE(i) % 360) + 360) % 360, c: areaColor(d.id) }).filter(Boolean).sort((x, y) => x.a - y.a); if (!sl.length) return "#C99A1E";
    const a = ((deg % 360) + 360) % 360; let lo = sl[sl.length - 1], hi = sl[0];
    for (let i = 0; i < sl.length; i++) if (sl[i].a <= a) { lo = sl[i]; hi = sl[(i + 1) % sl.length]; }
    let span = hi.a - lo.a; if (span <= 0) span += 360; let t = (a - lo.a + 360) % 360 / span; t = t * t * (3 - 2 * t); return lchMix(lo.c, hi.c, Math.min(1, t));
  }
  function applyTheme() {
    const v = (n, d) => css(n) || d;
    const set = (sel, prop, val) => root.querySelectorAll(sel).forEach((e) => e.style.setProperty(prop, val));
    set(".b-cg1", "stop-color", v("--seed-warm", "#E2A62E")); set(".b-cg2", "stop-color", v("--seed-edge", "#B07A1C")); set(".b-ln1", "stop-color", v("--line-1", "#C9AE6B")); set(".b-ln2", "stop-color", v("--line-2", "#8A6A28"));
    set(".b-sun1", "stop-color", v("--sun-1", "#FFF6DC")); set(".b-sun2", "stop-color", v("--sun-2", "#F0DDAA")); set(".b-sun3", "stop-color", v("--sun-3", "#FFF"));
    wedges.forEach((w) => w.setAttribute("fill", hueAt(+w.dataset.deg)));
    slots().forEach((d, i) => { if (!d) return; const c = areaColor(d.id); root.querySelectorAll(`#${prefix}pl${i} stop`).forEach((e, k) => { e.style.setProperty("stop-color", c); e.style.setProperty("stop-opacity", k ? "0.18" : "0.95"); }); });
  }
  let lastTheme = document.documentElement.dataset.theme;
  new MutationObserver(() => { const t = document.documentElement.dataset.theme; if (t === lastTheme) return; lastTheme = t; applyTheme(); drawGoals(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  /* ---------- the signet ---------- */
  function drawHub() {
    gHub.replaceChildren();
    const r = W < STACK_W ? 30 : 36;   // 60 px on a phone, 72 px on a desktop
    const cp = svg("clipPath", { id: `${prefix}hc` }); cp.append(svg("circle", { r: f2(r) })); defs.append(cp);
    const mono = svg("text", { x: 0, y: f2(r * 0.34), "text-anchor": "middle", class: "b-mono", "font-size": f2(r * 1.05) }); mono.textContent = (monogram || centerName || "R").slice(0, 1).toUpperCase();
    const ringC = svg("circle", { r: f2(r), class: "b-hubring" });
    const btn = svg("g", { class: "b-hubbtn", role: "button", tabindex: 0, "aria-label": hubLabel });
    const hit = svg("circle", { r: f2(Math.max(r, 22)), fill: "transparent" });
    btn.append(hit, svg("circle", { r: f2(r), class: "b-hubdisc" }), mono);
    if (hubImage) {
      const im = svg("image", { href: hubImage, x: f2(-r), y: f2(-r), width: f2(2 * r), height: f2(2 * r), "clip-path": `url(#${prefix}hc)`, preserveAspectRatio: "xMidYMid slice", class: "b-photo" });
      im.addEventListener("load", () => mono.setAttribute("hidden", "")); im.addEventListener("error", () => { im.remove(); mono.removeAttribute("hidden"); });
      btn.append(im);
    }
    btn.append(ringC); gHub.append(btn);
    if (interactive) { btn.addEventListener("click", () => onHub()); btn.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onHub(); } }); }
  }
  let hubLabel = "Open my I am";

  /* ---------- goals ---------- */
  const dotLabel = (g) => `${g.name}, ${label(g.domain)}, due ${fullDate(g.due)}, ${g.status === "done" ? "done" : "open"}`;
  function warmth(g) { const p = pos[g.id]; if (!p) return 0; return Math.max(0, Math.min(1, 1 - Math.hypot(p.x, p.y) / (3 * R))); }
  function drawGoals() {
    if (introActive) { needDraw = true; return; }
    gGoals.replaceChildren(); gArcs.replaceChildren(); defs.querySelectorAll(".b-sgd").forEach((e) => e.remove());
    const live = goals.filter((g) => g.status !== "parked");
    pos = placeGoals(live, geo, order()); const near = separate(pos, R);
    const C = colors();
    const sorted = live.filter((g) => pos[g.id]).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.id < b.id ? -1 : 1));
    sorted.forEach((g, k) => {
      const p = pos[g.id], w = warmth(g), done = g.status === "done", late = !done && g.due < (view.todayIso || "0");
      const tier = g.tier === 0 ? 1 : g.tier === 1 ? 0.78 : 0.6, core = R * 0.07 * tier, nd = near[g.id] ?? 9 * R, halo = Math.max(core * 2.2, Math.min(core * 4.6, nd * 0.5)), dens = Math.min(1, halo / (core * 4.6));
      const grp = svg("g", { class: "b-g" + (done ? " done" : "") + (late ? " late" : "") + (g.bridge && p.bridge ? " lens" : ""), "data-id": g.id, "data-d": g.domain, tabindex: interactive ? 0 : -1, role: "button", "aria-label": dotLabel(g) });
      grp.dataset.t = `translate(${f2(p.x)}px, ${f2(p.y)}px)`; grp.style.transform = grp.dataset.t;
      grp.style.setProperty("--k", k); grp.style.setProperty("--ph", `${(k * 1.7) % 9}s`);
      const days = (Date.parse(g.due) - Date.parse(view.todayIso || new Date().toISOString().slice(0, 10))) / 864e5, urg = Number.isFinite(days) ? Math.max(0, Math.min(1, 1 - days / 200)) : 0, base = areaColor(g.domain), scol = mix(base, "#FFE7AE", 0.34 * urg), gid = `${prefix}sg${k}`;
      { const rg = svg("radialGradient", { id: gid, class: "b-sgd" }); [["0", "#FFFFFF"], [".5", mix(scol, "#FFFFFF", 0.22)], ["1", mix(scol, "#000000", 0.2)]].forEach(([o, c]) => { const st = svg("stop", { offset: o }); st.style.setProperty("stop-color", c); rg.append(st); }); defs.append(rg); }
      const hg = svg("g", { class: "b-halo" }), ho = svg("circle", { r: f2(halo) }), hi = svg("circle", { r: f2(halo * 0.5) }); const hcol = scol; ho.style.fill = hcol; hi.style.fill = hcol; ho.style.opacity = f2((0.14 + 0.2 * urg + (done ? 0.1 : 0)) * (0.5 + 0.5 * dens)); hi.style.opacity = f2((0.26 + 0.3 * urg + (done ? 0.18 : 0)) * (0.65 + 0.35 * dens)); hg.append(ho, hi);
      const hit = svg("circle", { r: f2(Math.max(14, halo * 0.9)), fill: "transparent", class: "b-hit" });
      grp.append(hit, hg);
      const pct = Math.max(0, Math.min(100, done ? 100 : g.progress || 0));
      if (pct > 0 && !done) { const ring = svg("circle", { r: f2(core * 2.3), class: "b-prog", pathLength: 100, "stroke-dasharray": `${pct} ${100 - pct}`, transform: "rotate(-90)" }); grp.append(svg("circle", { r: f2(core * 2.3), class: "b-track" }), ring); }
      if (done) { // the reward: a tiny seven-circle flower opens around a brightened core
        const rr = core * 1.75, ros = svg("g", { class: "b-rosette" });
        ros.append(svg("circle", { r: f2(rr) }));
        for (let i = 0; i < 6; i++) ros.append(svg("circle", { cx: f2(Math.cos((i * Math.PI) / 3) * rr), cy: f2(Math.sin((i * Math.PI) / 3) * rr), r: f2(rr) }));
        grp.append(ros);
      }
      grp.append(svg("circle", { r: f2(core * (done ? 1.35 : 1) * 1.32), class: "b-corering" }), (() => { const c = svg("circle", { r: f2(core * (done ? 1.35 : 1)), class: "b-core" }); c.style.fill = `url(#${gid})`; return c; })(), svg("circle", { r: f2(core * 2.6), class: "b-focus" }));
      if (interactive) {
        grp.addEventListener("pointerenter", (e) => { if (e.pointerType === "touch" || gathered) return; lightCircle(p); showCard(g, false); });
        grp.addEventListener("pointerleave", (e) => { if (e.pointerType === "touch") return; if (!cardPinned) hideCard(); });
        grp.addEventListener("click", (e) => { e.stopPropagation(); if (gathered) return; ripple(p); pin(g); });
        grp.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ripple(p); pin(g, true); } if (e.key === "Escape") hideCard(); });
        grp.addEventListener("focus", () => lightCircle(p));
      }
      gGoals.append(grp);
    });
    // faint arcs only inside a focused area, between goals that are lattice neighbours, in due order
    if (view.focusDomain) {
      const mine = sorted.filter((g) => g.domain === view.focusDomain);
      for (let i = 1; i < mine.length; i++) { const a = pos[mine[i - 1].id], b = pos[mine[i].id]; if (Math.hypot(a.x - b.x, a.y - b.y) <= 1.15 * R) { const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, dx = b.x - a.x, dy = b.y - a.y; gArcs.append(svg("path", { d: `M${f2(a.x)} ${f2(a.y)} Q${f2(mx - dy * 0.28)} ${f2(my + dx * 0.28)} ${f2(b.x)} ${f2(b.y)}`, class: "b-arc" })); }; }
    }
    luminosity();
  }
  function luminosity() {
    // petal light follows honest progress: no logged steps keeps a calm baseline
    const sl = slots();
    sl.forEach((d) => {
      if (!d) return; const p = prog[d.id]; const el = gPetal.querySelector(`.b-pl[data-d="${d.id}"]`); if (el) el.style.opacity = f2((document.documentElement.dataset.theme === "dark" ? 0.05 : 0.08) + 0.26 * ((p || 0) / 100));
    });
  }

  /* ---------- the card (a serif note beside the seed; a sheet on a phone) ---------- */
  let cardPinned = false;
  const mk = (t, c, tag = "span") => { const e = document.createElement(tag); if (c) e.className = c; e.textContent = t; return e; };
  function showCard(g, pinned) {
    cardGoal = g; const p = pos[g.id]; if (!p) return;
    const dm = domains.find((d) => d.id === g.domain);
    const why = whyHere(g, label, order(), view.todayIso || "");
    card.replaceChildren(mk(label(g.domain) + (g.bridge ? ` and ${label(g.bridge)}` : ""), "bc-k"), mk(g.name, "bc-t", "strong"), mk(`Due ${fullDate(g.due)}. ${why.replace(/^[^.]*\barea\.\s*/i, "").replace(/^due [^,]+, so /i, "").replace(/^due [^,]+, /i, "").replace(/\.+$/, "").replace(/^./, (c) => c.toUpperCase())}.`, "bc-w"));
    if (pinned) { const x = mk("Close", "bc-x", "button"); x.type = "button"; x.setAttribute("aria-label", "Close"); x.addEventListener("click", (e) => { e.stopPropagation(); hideCard(); }); card.append(x); }
    if (pinned) { const b = mk("Open", "bc-open", "button"); b.type = "button"; b.addEventListener("click", () => { hideCard(); onOpen(g.id); }); card.append(b); }
    card.hidden = false; card.classList.toggle("pinned", !!pinned);
    place(p);
  }
  function place(p) {
    const m = world.getScreenCTM(), cr = container.getBoundingClientRect(); if (!m) return;
    const px = m.a * p.x + m.c * p.y + m.e - cr.left, py = m.b * p.x + m.d * p.y + m.f - cr.top;
    // beside the flower, outside the ring and its names, never over the lattice. If there is no room, a bottom sheet.
    const cw = card.offsetWidth, ch = card.offsetHeight, ringHalf = m.a * 3 * R, out = px >= cx ? 1 : -1;
    const room = (out > 0 ? W - cx : cx) - ringHalf - 14;
    if (W < 640 || room < cw + 8) { card.style.left = ""; card.style.top = ""; card.classList.add("bsheet"); liftFor(); return; }
    lower();
    card.classList.remove("bsheet");
    // beside the ring on the seed's side; slide up or down until it clears the area names
    const left = out > 0 ? cx + ringHalf + 14 : cx - ringHalf - 14 - cw, names = [...gLab.children].map((g) => g.getBoundingClientRect()).map((r) => [r.top - cr.top - 6, r.bottom - cr.top + 6, r.left - cr.left, r.right - cr.left]);
    const clear = (t) => names.every(([t0, b0, l0, r0]) => b0 < t || t0 > t + ch || r0 < left || l0 > left + cw);
    let top = Math.max(13, Math.min(H - ch - 13, py - ch / 2)), best = top, bs = Infinity;
    for (let d = 0; d <= H; d += 12) for (const sgn of [1, -1]) { const t = Math.max(13, Math.min(H - ch - 13, py - ch / 2 + sgn * d)); if (clear(t) && d < bs) { bs = d; best = t; } }
    card.style.left = `${f2(left)}px`; card.style.top = `${f2(best)}px`;
  }
  // a sheet at the foot must not sit on the flower: if it would, the flower rises by exactly the overlap
  function liftFor() {
    const cr = container.getBoundingClientRect(), sheetTop = card.getBoundingClientRect().top, flowerBottom = cr.top + cy + 3 * R * (world.getScreenCTM()?.a || 1) + 26, over = flowerBottom - (sheetTop - 8);
    root.style.setProperty("translate", over > 0 ? `0 ${f2(-Math.min(over, Math.max(0, cr.top - 64)))}px` : "0 0");
  }
  const lower = () => root.style.setProperty("translate", "0 0");
  function pin(g, focusOpen) { cardPinned = true; showCard(g, true); if (focusOpen) card.querySelector("button")?.focus(); }
  function hideCard() { cardPinned = false; card.hidden = true; cardGoal = null; lower(); }
  container.addEventListener("click", (e) => { if (cardPinned && !e.target.closest(".bcard,.b-g")) hideCard(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !card.hidden) hideCard(); });

  /* ---------- light: hover, ripple, travelling pulse, trail ---------- */
  let litEl = null, litT = 0;
  function lightCircle(p) {
    if (reduce()) return; const c = nearestCircle(geo, p.x, p.y); if (!c) return;
    const el = gLines.querySelector(`[data-c="${c.id}"]`); if (!el) return;
    if (litEl && litEl !== el) litEl.classList.remove("lit"); litEl = el; el.classList.add("lit"); clearTimeout(litT); litT = setTimeout(() => el.classList.remove("lit"), 1100);
  }
  function ripple(p) {
    haptic(); if (reduce()) return;
    const r = svg("circle", { cx: f2(p.x), cy: f2(p.y), r: f2(R * 0.5), class: "b-ripple" }); r.style.transformBox = "fill-box"; r.style.transformOrigin = "center"; gFx.append(r);
    const a = r.animate([{ transform: "scale(.4)", opacity: 0.6 }, { transform: "scale(2.2)", opacity: 0 }], { duration: 1600, easing: ARRIVE, fill: "forwards" });
    a.onfinish = () => r.remove(); anims.add(a);
  }
  const haptic = () => { try { if (navigator.vibrate) navigator.vibrate(8); } catch { /* none */ } };
  function travelOnce() {
    if (reduce() || document.hidden || gathered) return;
    const pick = Math.random() < 0.35 ? "ring" : "circle";
    const list = pick === "ring" ? geo.circles.filter((c) => c.ring === "r1") : [geo.circles[Math.floor(Math.random() * geo.circles.length)]];
    list.forEach((c, i) => {
      const e = svg("circle", { cx: f2(c.x), cy: f2(c.y), r: f2(R), pathLength: 100, class: "b-pulse", "stroke-dasharray": "16 84" }); gTravel.append(e);
      const a = e.animate([{ strokeDashoffset: 0, opacity: 0 }, { opacity: 0.95, offset: 0.2 }, { opacity: 0.95, offset: 0.7 }, { strokeDashoffset: -100, opacity: 0 }], { duration: 3600, delay: i * 240, easing: "cubic-bezier(.45,0,.2,1)", fill: "forwards" });
      a.onfinish = () => e.remove(); anims.add(a);
    });
  }
  function scheduleTravel() { return; /* the traveling light is gone: no pulse of any kind crosses the flower */ if (reduce()) return; const t = setTimeout(() => { timers.delete(t); travelOnce(); scheduleTravel(); }, 12000 + Math.random() * 8000); timers.add(t); }
  // parallax and trail share one frame loop, only while something is moving
  let px = 0, py = 0, tx = 0, ty = 0, raf = 0; const trail = [];
  function frame(t) {
    raf = 0; px += (tx - px) * 0.08; py += (ty - py) * 0.08;
    atmos.style.transform = `translate(${f2(px * 6)}px, ${f2(py * 6)}px)`; sun.style.transform = `translate(${f2(px * -9)}px, ${f2(py * -4)}px)`;
    for (let i = trail.length - 1; i >= 0; i--) { const d = trail[i], age = (t - d.t) / 1000; if (age >= 1) { d.e.remove(); trail.splice(i, 1); } else { d.e.style.opacity = f2(0.5 * (1 - age)); } }
    if (Math.abs(tx - px) > 0.002 || Math.abs(ty - py) > 0.002 || trail.length) raf = requestAnimationFrame(frame);
  }
  const kick = () => { if (!raf && !document.hidden) raf = requestAnimationFrame(frame); };
  container.addEventListener("pointermove", (e) => {
    if (reduce() || e.pointerType === "touch") return; const r = container.getBoundingClientRect();
    tx = (e.clientX - r.left) / r.width - 0.5; ty = (e.clientY - r.top) / r.height - 0.5;
    if (!gathered && trail.length < 14) { const c = svg("circle", { cx: f2(e.clientX - r.left), cy: f2(e.clientY - r.top), r: 3, class: "b-trailpt" }); gTrail.append(c); trail.push({ e: c, t: performance.now() }); }
    kick();
  });
  document.addEventListener("visibilitychange", () => { root.classList.toggle("paused", document.hidden); if (!document.hidden) kick(); });

  /* ---------- camera: ease into a petal ---------- */
  function cameraFor(id) {
    const home = { s: 1, x: cx, y: cy };
    if (!id) return home;
    const i = slots().findIndex((d) => d && d.id === id); if (i < 0) return home;
    const c1 = geo.circles[1 + i], c2 = geo.circles[7 + i], mx = (c1.x + c2.x) / 2, my = (c1.y + c2.y) / 2;
    const aw = Math.max(120, W - (view.inset.r || 0)), ah = Math.max(120, H - (view.inset.b || 0));
    const s = Math.max(1.2, Math.min(1.9, Math.min(aw, ah) / (3.4 * R)));
    return { s, x: aw / 2 - mx * s, y: ah / 2 - my * s };
  }
  function applyCamera() {
    const c = cameraFor(view.focusDomain);
    world.style.transform = `translate(${f2(c.x)}px, ${f2(c.y)}px) scale(${f2(c.s)})`; world.style.setProperty("--sw", f2(1 / c.s));
    root.classList.toggle("focused", !!view.focusDomain); root.dataset.focus = view.focusDomain || "";
  }

  /* ---------- the I am circle: the flower gathers inward and six statements take their petals ---------- */
  function gather(items, { onPick = () => {}, onClose = () => {} } = {}) {
    gathered = true; hideCard(); root.classList.add("gathered"); container.classList.add("is-gathered"); world.style.transform = `translate(${f2(cx)}px, ${f2(cy)}px) scale(0.62)`; world.style.setProperty("--sw", "1.6");
    iamLayer.replaceChildren(); iamLayer.hidden = false;
    const comp = W < 640, g = 1.86 * R, sl = slots();
    if (comp) { // phone: the gathered flower rises, the six statements stack beneath it
      const s = 0.5, ty = Math.max(g * s + 70, H * 0.26); world.style.transform = `translate(${f2(cx)}px, ${f2(ty)}px) scale(${s})`; world.style.setProperty("--sw", "2");
      iamLayer.classList.add("stack"); iamLayer.style.setProperty("--top", `${f2(ty + 3 * R * s + 21)}px`);
      sl.forEach((d, i) => { if (!d) return; const it = items.find((x) => x.id === d.id) || {}; const b = document.createElement("button"); b.type = "button"; b.className = "biam-s" + (it.text ? "" : " empty"); b.style.setProperty("--i", i); b.append(mk(d.label, "biam-k"), mk(it.text || "I am", "biam-t"), ...(it.text ? [] : [mk("Tap to write yours.", "biam-q")])); b.setAttribute("aria-label", `${d.label}. ${it.text || "Write your I am."}`); b.addEventListener("click", (e) => { e.stopPropagation(); onPick(d.id); }); iamLayer.append(b); });
    } else {
      iamLayer.classList.remove("stack"); const fs = Math.min(26, Math.max(18, W * 0.016));
      sl.forEach((d, i) => {
        if (!d) return; const it = items.find((x) => x.id === d.id) || {}; const a = (AREA_ANGLE(i) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), side = Math.abs(c) > 0.5;
        const b = document.createElement("button"); b.type = "button"; b.className = "biam-s" + (it.text ? "" : " empty") + (side ? (c < 0 ? " l" : " r") : "");
        const gap = 34;
        b.style.left = `${f2(cx + (side ? c * g + (c < 0 ? -gap : gap) : 0))}px`; b.style.top = `${f2(cy + (side ? s * g : s * g + (s < 0 ? -gap : gap)))}px`; b.style.fontSize = `${fs}px`; b.style.setProperty("--i", i);
        if (side) b.style.maxWidth = `${f2(Math.max(120, W / 2 - Math.abs(c) * g - gap - 12))}px`;
        b.append(mk(d.label, "biam-k"), mk(it.text || "I am", "biam-t"), ...(it.text ? [] : [mk("Tap to write yours.", "biam-q")])); b.setAttribute("aria-label", `${d.label}. ${it.text || "Write your I am."}`);
        b.addEventListener("click", (e) => { e.stopPropagation(); onPick(d.id); });
        iamLayer.append(b);
      });
    }
    const nm = mk(centerName, "biam-name"); nm.style.left = `${f2(cx)}px`; nm.style.top = `${f2(cy + R * 0.3 + 21)}px`; if (centerName && !comp) iamLayer.append(nm);
    const close = () => { ungather(); onClose(); };
    iamLayer.onclick = close; gather.close = close;
    iamLayer.querySelector("button")?.focus({ preventScroll: true });
  }
  function ungather() { gathered = false; applyCamera(); root.classList.remove("gathered"); container.classList.remove("is-gathered"); iamLayer.hidden = true; iamLayer.replaceChildren(); }

  /* ---------- the opening ----------
     One conductor. Every animation below is created paused, in the same task that builds the flower, so nothing paints before the
     ceremony and nothing is rebuilt during it. When fonts and the headshot are ready, all of them are started together by giving
     them one start time. Two easing curves, one duration scale (0.6, 1.0, 1.6, 2.6, 4.2 s). Opacity and transform only, except the
     three merged lattice paths, which draw with stroke-dashoffset. See private/art/flower/clarity/OPENING-SCORE.md. */
  const ARRIVE = "cubic-bezier(0.22, 1, 0.36, 1)", SOFT = "cubic-bezier(0.45, 0, 0.55, 1)";
  // Ring growth: one soft start, one long tail. The next ring starts when the last is about 60% grown, which this curve reaches at 28% of its duration.
  const GROW = "cubic-bezier(0.35, 0.6, 0.25, 1)", GROW_T60 = 0.28;
  let introRun = null, introActive = false, needBuild = false, needDraw = false, lastSig = "";
  const hubPre = hubImage ? new Promise((res) => { try { const im = new Image(); im.src = hubImage; (im.decode ? im.decode() : Promise.resolve()).then(res, res); } catch { res(); } }) : Promise.resolve();
  let lastChrome = [], goldG = null;
  function intro(o = {}) {
    if (introRun) return introRun;
    lastChrome = o.chrome || lastChrome;
    const BL = (window.__bloom = { start: null, done: null, marks: {} });
    if (/[?&]nobloom=1/.test(location.search)) { finishIntro(); BL.done = performance.now(); BL.skipped = true; introRun = Promise.resolve(); return introRun; }
    const chrome = (o.chrome || []).filter(Boolean);
    if (container.clientWidth !== W || container.clientHeight !== H) { hideCard(); build(); }
    if (!W) { finishIntro(); return Promise.resolve(); }
    if (reduce()) {   // the finished state, shown with one 400 ms fade
      document.documentElement.classList.remove("opening-pending");
      root.classList.remove("opening"); root.classList.add("ready");
      const fs = [root, ...chrome].map((e) => e.animate([{ opacity: 0 }], { duration: 400, easing: SOFT, fill: "both" }));
      introRun = Promise.all(fs.map((a) => a.finished)).then(() => { fs.forEach((a) => { try { a.cancel(); } catch { /* ok */ } }); scheduleTravel(); }); return introRun;
    }
    introActive = true; root.classList.add("opening");
    const all = [], will = [container]; container.style.willChange = "transform, opacity";   // one layer hint, on the container only; released when the opening ends
    const at = (el, from, t, dur, ease = ARRIVE, extra = {}) => {
      if (!el) return null;
      const kf = (Array.isArray(from) ? from : [from]).map((k, i, arr) => (arr.length === 1 ? { ...k, offset: 0 } : k)), a = el.animate(kf, { duration: dur * 1000, delay: t * 1000, easing: ease, fill: "both", ...extra });
      a.pause(); a.currentTime = 0; all.push(a); anims.add(a); if (el instanceof HTMLElement) { el.style.willChange = "opacity, transform"; will.push(el); }   // layer hints only for real boxes; SVG children gain nothing from them return a;
    };
    const dark = document.documentElement.dataset.theme === "dark";
    const TOTAL = 6.0;   // the rings need longer to grow smoothly than to snap: slower and smooth beats fast and choppy
    // One conductor, about 6 s, transform and opacity only. Beats: 0.0 a point of light, 0.4 the first circle, 1.2 six circles drift out from the centre,
    // 2.2 the rest of the lattice unfolds ring by ring while colour washes outward, 3.4 the outer ring closes, the words rise, the person arrives at the point.
    at(document.body, [{ opacity: dark ? 0.26 : 0.32 }, { opacity: 0 }], 0, TOTAL, SOFT, { pseudoElement: "::before" });   // the dusk veil lifts over the whole ceremony
    document.documentElement.classList.remove("opening-pending");   // the paused veil animation takes over in the same task, so the sky does not change
    // 1. stillness, then a pinprick of warm light at the exact centre that breathes once
    const gF = svg("g", { class: "b-flare", "aria-hidden": "true" }); world.append(gF); flareG = gF;
    const core = svg("circle", { r: 2.6, class: "b-ptc" }); gF.append(core);
    at(core, [{ opacity: 0, transform: "scale(.3)", offset: 0 }, { opacity: 1, transform: "scale(1)", offset: 0.03 }, { opacity: 1, transform: "scale(1.6)", offset: 0.08 }, { opacity: 1, transform: "scale(1)", offset: 0.16 }, { opacity: 0.9, transform: "scale(1)", offset: 0.8 }, { opacity: 0, transform: "scale(1)", offset: 0.95 }, { opacity: 0, transform: "scale(1)", offset: 1 }], 0, 4.0, SOFT);
    // the lattice: every circle travels from the centre (scale from zero about its own centre, plus the matching shift) in gold-white; its prism colour washes in by distance
    const gold = svg("g", { class: "b-gold", "aria-hidden": "true" }); gLines.append(gold); goldG = gold;
    // A transform animation that waits out a delay has no compositor layer until it starts, and the layer is then painted in the very frame it appears.
    // So every transform animation here runs from the first frame and simply holds its first pose until its turn: the layers all exist before they are needed.
    const hold = (el, a, b, t, dur, ease) => at(el, [{ transform: a, offset: 0 }, { transform: a, offset: t / TOTAL, easing: ease }, { transform: b, offset: (t + dur) / TOTAL }, { transform: b, offset: 1 }], 0, TOTAL, "linear");
    const holdOp = (el, a, b, t, dur, ease) => at(el, [{ opacity: a, offset: 0 }, { opacity: a, offset: t / TOTAL, easing: ease }, { opacity: b, offset: (t + dur) / TOTAL }, { opacity: b, offset: 1 }], 0, TOTAL, "linear");   // same, for the ring fades
    const place2 = (el, c, t, dur, ease = ARRIVE) => hold(el, `translate(${f2(-c.x)}px, ${f2(-c.y)}px) scale(0)`, "translate(0px, 0px) scale(1)", t, dur, ease);
    const circ = (c, id, real, t, dur, ease = ARRIVE) => {   // one circle, used for the first two beats only (seven circles)
      if (!real) return;
      const gc = svg("circle", { cx: f2(c.x), cy: f2(c.y), r: f2(R), class: "b-gc", ...(real.getAttribute("mask") ? { mask: real.getAttribute("mask") } : {}) }); gold.append(gc);
      place2(gc, c, t, dur, ease); place2(real, c, t, dur, ease);
      const w = t + dur * 0.6, op = parseFloat(getComputedStyle(real).opacity) || 1;   // the colour arrives; both fades run from the first frame, like the transforms
      holdOp(real, 0, op, w, 0.9, SOFT); holdOp(gc, 0.85, 0, w, 0.9, SOFT);
    };
    const by = (id) => gLines.querySelector(`[data-c="${id}"]`), ang = (c) => (((c.angle - geo.a0) % 360) + 360) % 360;
    const cs = geo.circles;
    // 2. the first circle grows from zero (0.4 to 1.2)
    circ(cs[0], "c", by("c"), 0.4, 0.8, SOFT);   // an even, unhurried opening so the growth from the point can be seen
    // 3. six circles drift to their places, staggered clockwise from the top (1.2 to 2.2)
    cs.filter((c) => c.ring === "r1").sort((x, y) => ang(x) - ang(y)).forEach((c, i) => circ(c, c.id, by(c.id), 1.2 + i * 0.07, 0.65));
    // 4. the outer rings grow as ONE layer each (a gold copy and the coloured lattice), not circle by circle: about ten layers move in all, instead of a hundred.
    //    Each ring starts when the one inside it is about 60% grown, and each takes longer than the last (1.7, 2.2, 2.9 s). Growth is scale about the centre plus opacity, nothing else.
    const FAINT = 0.002;   // far below one step of 8 bit colour: invisible, but it keeps a ring's layer alive and rasterized before it is needed
    const grown = [];   // wrappers to take apart when the opening ends
    const ringLayer = (name, list, t, dur) => {
      const real = list.map((c) => c.__el || by(c.id)).filter(Boolean); if (!real.length) return;
      const g = svg("g", { class: "b-rg", "data-ring": name }), gg = svg("g", { class: "b-gr", "data-ring": name });
      const first = real[0], home = first.parentNode; home.append(g); real.forEach((e) => g.append(e)); grown.push(g);
      list.forEach((c) => { const e = c.__el || by(c.id); gg.append(svg("circle", { cx: f2(c.x), cy: f2(c.y), r: f2(c.r || R), class: "b-gc", ...(e.getAttribute("mask") ? { mask: e.getAttribute("mask") } : {}) })); });
      gold.append(gg);
      hold(g, "scale(0.02)", "scale(1)", t, dur, GROW); hold(gg, "scale(0.02)", "scale(1)", t, dur, GROW);   // one smooth curve, nothing piecewise: no kink in speed anywhere
   // the gold copy fades in as it grows, so no ring ever starts abruptly. FAINT, not zero: the layer is painted during the quiet first beats, not in the frame it appears
      const w = t + dur * 0.5;   // the colour washes in while the ring is still settling
      holdOp(g, FAINT, 1, w, 1.1, SOFT);   // the lattice's own opacity is 1 here; each circle keeps its own (seed stronger than the rest)
      at(gg, [{ opacity: FAINT, offset: 0 }, { opacity: FAINT, offset: t / TOTAL, easing: SOFT }, { opacity: 0.85, offset: (t + 0.8) / TOTAL }, { opacity: 0.85, offset: w / TOTAL, easing: SOFT }, { opacity: 0, offset: (w + 1.1) / TOTAL }, { opacity: 0, offset: 1 }], 0, TOTAL, "linear");   // the gold copy: fades in as it grows, holds, then gives way to the colour. One animation, running from the start
      return t + dur * GROW_T60;
    };
    const ringOf = (r) => cs.filter((c) => c.ring === r);
    let tNext = 1.75;   // about when the six circles are 60% in
    tNext = ringLayer("r2d", ringOf("r2d"), tNext, 1.7);
    tNext = ringLayer("r2a", ringOf("r2a"), tNext, 2.2);
    // 5. the outer ring is the last and the slowest (it keeps its break around the area names)
    { const o = gLines.querySelector(".b-outer"); if (o) ringLayer("outer", [{ id: "ring", x: 0, y: 0, r: 3 * R, __el: o }], tNext, 2.9); }
    // the sun rises, the petals warm (2.6 to 4.0)
    at(sun, [{ opacity: 0, transform: `translateY(${f2(R * 3)}px)` }], 1.0, 3.6, ARRIVE);
    at(gPetal, [{ opacity: 0 }], 3.0, 2.2, ARRIVE);
    // 3.4 the area words and I AM lines rise one by one in a slow clockwise sweep
    [...gLab.children].forEach((g, i) => at(g, { opacity: 0, transform: "translateY(6px)" }, 4.5 + i * 0.05, 0.6, ARRIVE));
    // 3.7 the goal seeds appear last, the softest touch
    const gs = [...gGoals.children].sort((x, y) => Number(x.style.getPropertyValue("--k")) - Number(y.style.getPropertyValue("--k")));
    gs.forEach((el, i) => at(el, { opacity: 0, transform: (el.dataset.t || "translate(0px, 0px)") + " scale(.94)" }, 4.8 + (gs.length > 1 ? i / (gs.length - 1) : 0) * 0.15, 0.4, ARRIVE));
    // 3.4 the point becomes the person: the headshot resolves at the centre where the light began
    at(gHub, [{ opacity: 0, transform: "scale(.3)" }], 4.4, 0.9, ARRIVE);
    chrome.forEach((e) => at(e, { opacity: 0, transform: "translateY(6px)" }, 4.7, 0.7, ARRIVE));
    let T0 = null, skipped = false;
    const startAll = (t) => { T0 = t; all.forEach((a) => { try { a.startTime = t; } catch { /* ok */ } }); BL.start = performance.now(); [["point", 0], ["circle", 0.4], ["seed", 1.2], ["bloom", 1.75], ["arrival", 4.4]].forEach(([k, sec]) => setTimeout(() => { BL.marks[k] = performance.now(); }, sec * 1000)); };
    introRun = new Promise((res) => {
      const done = () => { BL.done = performance.now(); container.removeEventListener("pointerdown", skip); introActive = false; finishIntro(will, all); if (needBuild) { needBuild = false; needDraw = false; build(); } else if (needDraw) { needDraw = false; drawGoals(); } res(); };
      const skip = () => {   // fade to the finished state in 350 ms: every animation is sped up so it ends then, nothing snaps
        if (skipped) return; skipped = true;
        if (T0 === null) startAll(document.timeline.currentTime);
        all.forEach((a) => { try { const e = a.effect.getComputedTiming(), left = Math.max(1, e.endTime - (a.currentTime || 0)); a.updatePlaybackRate(Math.max(1, left / 350)); } catch { /* ok */ } });
        Promise.all(all.map((a) => a.finished.catch(() => 0))).then(done);
      };
      container.addEventListener("pointerdown", skip, { once: true });
      // start only when ready: fonts, the headshot decoded, the final layout painted once while invisible
      void root.getBBox?.(); const cap = new Promise((r) => setTimeout(r, 3500));
      Promise.race([Promise.all([document.fonts ? document.fonts.ready : 0, hubPre]), cap]).then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))).then(() => {
        if (skipped) return; startAll(document.timeline.currentTime + 32);
        Promise.all(all.map((a) => a.finished)).then(() => { if (!skipped) done(); }, () => { /* cancelled */ });
      });
    });
    return introRun;
  }
  let traceG = null, flareG = null;
  function finishIntro(will = [], all = []) {
    document.documentElement.classList.remove("opening-pending");
    root.classList.remove("opening"); root.classList.add("ready");
    gLines.querySelectorAll(".b-draw").forEach((e) => e.remove());
    all.forEach((a) => { try { a.cancel(); } catch { /* ok */ } anims.delete(a); }); will.forEach((e) => { e.style.willChange = ""; });
    if (flareG) { flareG.remove(); flareG = null; }
    if (goldG) { goldG.remove(); goldG = null; }
    gLines.querySelectorAll(".b-rg").forEach((g) => { while (g.firstChild) g.parentNode.insertBefore(g.firstChild, g); g.remove(); });   // the ring layers were for the opening only
    scheduleTravel();
  }

  /* ---------- API ---------- */
  // A fresh build places the world at once; the glide is only for zooms and gathers that follow. No slide-in from a corner on load.
  function build() {
    if (introActive) { needBuild = true; return; }
    if (!measure()) return; world.style.setProperty("transition", "none"); root.style.setProperty("transition", "none");
    drawStatic(); drawGoals(); applyCamera(); void world.getBoundingClientRect();
    requestAnimationFrame(() => requestAnimationFrame(() => { world.style.removeProperty("transition"); root.style.removeProperty("transition"); }));
  }
  const ro = new ResizeObserver(() => { const w = container.clientWidth, h = container.clientHeight; if (w === W && h === H) return; hideCard(); build(); });
  ro.observe(container);
  let started = false;
  const api = {
    root, el: root,
    setDomains(d) { domains = d; },
    refreshLabels() { hideCard(); build(); },
    update(g, v = {}) {
      goals = g; const prevFocus = view.focusDomain; view = { ...view, ...v, inset: v.inset || view.inset };
      if (!W && !measure()) return;
      const sl = slots(), live = goals.filter((x) => x.status !== "parked");
      prog = {}; sl.forEach((d) => { if (!d) return; const m = live.filter((x) => x.domain === d.id); prog[d.id] = m.length ? Math.round(avg(m)) : null; });
      const vals = Object.values(prog).filter((x) => x != null); overallV = vals.length ? vals.reduce((s, x) => s + x, 0) / vals.length : null;
      if (!started) { started = true; build(); lastSig = JSON.stringify([goals, domains.map((d) => d && [d.id, d.label, d.declaration])]); if (playIntro) { root.classList.add("opening"); } else root.classList.add("ready"); if (!playIntro) scheduleTravel(); } else { const sig = JSON.stringify([goals, domains.map((d) => d && [d.id, d.label, d.declaration])]); if (sig !== lastSig) { lastSig = sig; drawGoals(); } if (prevFocus !== view.focusDomain || v.inset) applyCamera(); }
    },
    setCenter(l) { centerLevel = l; },
    setHub(o) { hubLabel = o.label || hubLabel; gHub.querySelector(".b-hubbtn")?.setAttribute("aria-label", hubLabel); },
    setRing() {}, setStructure() {}, setView() {},
    intro, gather, ungather,
    replay() { if (introActive) return Promise.resolve(); introRun = null; return intro({ chrome: lastChrome }); },
    isGathered: () => gathered,
    bloom(id) {
      haptic(); if (reduce()) { luminosity(); return; }
      const i = slots().findIndex((d) => d && d.id === id); if (i < 0) return; const c = geo.circles[1 + i];
      const e = svg("circle", { cx: f2(c.x), cy: f2(c.y), r: f2(R * 0.2), class: "b-bloom" }); gFx.append(e);
      e.style.transformBox = "fill-box"; e.style.transformOrigin = "center"; const a = e.animate([{ opacity: 0.6, transform: "scale(1)" }, { opacity: 0, transform: "scale(4.5)" }], { duration: 1600, easing: ARRIVE, fill: "forwards" }); a.onfinish = () => e.remove();
    },
    pulseHub() { if (reduce()) return; const e = svg("circle", { r: f2(R * 0.3), class: "b-ripple" }); gHub.append(e); e.style.transformBox = "fill-box"; e.style.transformOrigin = "center"; const a = e.animate([{ opacity: 0.6, transform: "scale(1)" }, { opacity: 0, transform: "scale(3)" }], { duration: 1600, easing: ARRIVE, fill: "forwards" }); a.onfinish = () => e.remove(); },
    domainProgress: () => prog, overall: () => overallV,
    positions: () => pos, geometry: () => geo, size: () => ({ W, H, R, cx, cy }),
    destroy() { ro.disconnect(); timers.forEach(clearTimeout); anims.forEach((a) => { try { a.cancel(); } catch { /* ok */ } }); root.remove(); card.remove(); iamLayer.remove(); },
  };
  return api;
}
