// The goal flower: 19 circles drawn from flower-geometry.js. Colors come from CSS variables so both themes work.
// No goal data lives in this file. All coordinates come from the geometry module.
import { flowerGeometry, layoutGoals, lensPath, timeRadius, decimalYear, BANDS, whyHere } from "./flower-geometry.js?v=2";
const NS = "http://www.w3.org/2000/svg";
export const R = 100;
const VB = { x: -385, y: -356, w: 770, h: 726 };
export const FALLBACK = { wealth: "#F5C518", craft: "#30A46C", connection: "#3E63DD", home: "#E5484D", body: "#F76B15", contribution: "#8E4EC6" };
export const COLORS = new Proxy({}, { get: (_, id) => ({ fill: FALLBACK[id] || "#999999" }) });
const PATTERNS = ["diag", "dots", "dash", "cross", "vert", "ring"];

export function svg(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined && v !== false) el.setAttribute(k, v);
  for (const k of kids) if (k) el.append(k);
  return el;
}
const f2 = (n) => Math.round(n * 100) / 100;
const reduce = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const addIso = (iso, n) => { const [y, m, d] = iso.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
export const colorOf = (d) => (d && d.color) || FALLBACK[d && d.id] || "#999999";

function patternDefs(prefix) {
  const defs = svg("defs");
  const mk = (name, size, draw) => { const p = svg("pattern", { id: `${prefix}h-${name}`, width: size, height: size, patternUnits: "userSpaceOnUse" }); draw(p); defs.append(p); };
  mk("diag", 8, (p) => p.append(svg("path", { d: "M-2 10 L10 -2 M-2 2 L2 -2 M6 10 L10 6", class: "hp" })));
  mk("dots", 8, (p) => p.append(svg("circle", { cx: 4, cy: 4, r: 1.2, class: "hf" })));
  mk("dash", 6, (p) => p.append(svg("path", { d: "M0 3 H6", class: "hp" })));
  mk("cross", 9, (p) => p.append(svg("path", { d: "M-2 10 L10 -2 M-2 -2 L10 10", class: "hp" })));
  mk("vert", 6, (p) => p.append(svg("path", { d: "M3 0 V8", class: "hp" })));
  mk("ring", 10, (p) => p.append(svg("circle", { cx: 5, cy: 5, r: 2.6, class: "hp nofill" })));
  return defs;
}

export function createFlower(container, opts) {
  const { prefix = "f-", interactive = true, dashboard = false, onOpen = () => {}, onPetal = () => {}, onHub = () => {}, labelText = "Goal flower", centerLabel = "", hubImage = null, monogram = "" } = opts;
  let domains = opts.domains || [];
  const geo = flowerGeometry(R);
  const root = svg("svg", { viewBox: `${VB.x} ${VB.y} ${VB.w} ${VB.h}`, role: "group", "aria-label": labelText, class: "flower" + (dashboard ? " dash" : "") });
  const defs = patternDefs(prefix);
  root.append(defs);
  // Glass: each domain circle is a sphere with a brighter rim. The hub is an orb with a soft highlight.
  const glowGrad = [];
  for (let i = 0; i < 6; i++) {
    const g = svg("radialGradient", { id: `${prefix}gl-${i}`, cx: "50%", cy: "50%", r: "50%" });
    const st = [["0%", 0.07], ["70%", 0.15], ["94%", 0.34], ["100%", 0.46]].map(([o, a]) => svg("stop", { offset: o, "stop-opacity": a }));
    g.append(...st); defs.append(g); glowGrad.push(st);
  }
  const orb = svg("radialGradient", { id: `${prefix}orb`, cx: "34%", cy: "26%", r: "85%" });
  orb.append(svg("stop", { offset: "0%", class: "ob0" }), svg("stop", { offset: "55%", class: "ob1" }), svg("stop", { offset: "100%", class: "ob2" }));
  defs.append(orb);
  const world = svg("g", { class: "world" });
  const gLat = svg("g", { class: "lattice", "aria-hidden": "true" });
  const gFill = svg("g", { class: "fills" }), gLens = svg("g", { class: "lenses", "aria-hidden": "true" });
  const gBloom = svg("g", { class: "blooms", "aria-hidden": "true" }), gStruct = svg("g", { class: "struct", "aria-hidden": "true" });
  const gFx = svg("g", { class: "fx", "aria-hidden": "true" }), gRing = svg("g", { class: "pring", role: "group", "aria-label": "Principle ring" });
  const gLink = svg("g", { class: "links", "aria-hidden": "true" }), gDots = svg("g", { class: "dots" }), gLab = svg("g", { class: "labels" }), gHub = svg("g", { class: "hub" });
  world.append(gLat, gFill, gLens, gBloom, gStruct, gFx, gRing, gLink, gLab, gDots, gHub);
  root.append(world);
  container.append(root);
  const card = document.createElement("div");
  card.className = "dotcard"; card.hidden = true; card.setAttribute("aria-hidden", "true");
  container.append(card);

  // ---- static construction ----
  const circ = {};
  const latEls = geo.circles.map((c) => { const e = svg("circle", { cx: f2(c.x), cy: f2(c.y), r: c.r, class: "lat " + c.ring, "vector-effect": "non-scaling-stroke" }); circ[c.id] = e; gLat.append(e); return e; });
  const bound = svg("circle", { cx: 0, cy: 0, r: geo.bounding.r, class: "lat bound", "vector-effect": "non-scaling-stroke" });
  const bound2 = svg("circle", { cx: 0, cy: 0, r: geo.outer.r, class: "lat bound2", "vector-effect": "non-scaling-stroke" });
  gLat.append(bound, bound2);

  // Structure overlay: seed-of-life construction circles and Metatron's Cube.
  for (const l of geo.metatron) gStruct.append(svg("line", { x1: f2(l.x1), y1: f2(l.y1), x2: f2(l.x2), y2: f2(l.y2), class: "mline", "vector-effect": "non-scaling-stroke" }));
  for (const c of geo.fruit) gStruct.append(svg("circle", { cx: f2(c.x), cy: f2(c.y), r: 2.4, class: "mnode" }));
  gStruct.setAttribute("hidden", "");

  const slots = () => Array.from({ length: 6 }, (_, i) => domains[i] || null);
  const fillEls = [], farEls = [], bloomNear = [], bloomFar = [], labEls = [], lensEls = [], lensGrad = [], domRef = [];
  const centerFill = svg("circle", { cx: 0, cy: 0, r: R, class: "cfill" });
  const centerBloom = svg("circle", { cx: 0, cy: 0, r: R * 0.9, class: "cbloom" });
  gFill.append(centerFill);
  for (let i = 0; i < 6; i++) {
    const near = geo.circles[1 + i], far = geo.circles[7 + i];
    const grp = svg("g", { class: "dfill", "data-slot": i });
    const mk = (c, cls) => { const e = svg("circle", { cx: f2(c.x), cy: f2(c.y), r: c.r, class: cls }); return e; };
    const a = mk(near, "dnear"), ap = mk(near, "dpat"), b = mk(far, "dfar"), bp = mk(far, "dpat far");
    grp.append(a, ap, b, bp);
    const click = () => { const d = slots()[i]; if (d && dashboard) onPetal(d.id); };
    if (dashboard) { a.addEventListener("click", click); b.addEventListener("click", click); grp.classList.add("tappable"); }
    gFill.append(grp); fillEls.push({ grp, a, ap, b, bp });
    const bn = svg("circle", { cx: f2(near.x), cy: f2(near.y), r: R * 0.92, class: "bn" }), bf = svg("circle", { cx: f2(far.x), cy: f2(far.y), r: R * 0.92, class: "bf" });
    gBloom.append(bn, bf); bloomNear.push(bn); bloomFar.push(bf);
  }
  gBloom.append(centerBloom);
  // lenses
  geo.lenses.forEach((l, k) => {
    const gr = svg("linearGradient", { id: `${prefix}lg-${k}`, gradientUnits: "userSpaceOnUse", x1: f2(geo.circles[1 + l.between[0]].x), y1: f2(geo.circles[1 + l.between[0]].y), x2: f2(geo.circles[1 + l.between[1]].x), y2: f2(geo.circles[1 + l.between[1]].y) });
    const s0 = svg("stop", { offset: "0%", class: "gs0" }), s1 = svg("stop", { offset: "100%", class: "gs1" });
    gr.append(s0, s1); defs.append(gr); lensGrad.push([s0, s1]);
    const p = svg("path", { d: lensPath(l, R), class: "lens", fill: `url(#${prefix}lg-${k})`, "vector-effect": "non-scaling-stroke" });
    gLens.append(p); lensEls.push(p);
  });
  // domain labels at the far end of each spoke
  for (let i = 0; i < 6; i++) {
    const a = geo.a0 + 60 * i, rr = 3.33 * R, x = Math.cos((a * Math.PI) / 180) * rr, y = Math.sin((a * Math.PI) / 180) * rr;
    const lg = svg("g", { class: "plabel", "data-slot": i });
    const rect = svg("rect", { class: "lhit", x: x - 110, y: y - 28, width: 220, height: 56 });
    const text = svg("text", { x: f2(x), y: f2(y - 3), "text-anchor": "middle", class: "petal-label" });
    lg.append(rect, text);
    const arcR = geo.bounding.r, A0 = a - 13, pt = (deg) => [Math.cos((deg * Math.PI) / 180) * arcR, Math.sin((deg * Math.PI) / 180) * arcR];
    const arcPath = (d0, d1) => { const [x0, y0] = pt(d0), [x1, y1] = pt(d1); return `M${f2(x0)} ${f2(y0)} A${f2(arcR)} ${f2(arcR)} 0 0 1 ${f2(x1)} ${f2(y1)}`; };
    const ldot = svg("circle", { cx: f2(x), cy: f2(y - 24), r: 3.4, class: "ldot", "aria-hidden": "true" });
    const atrack = svg("path", { d: arcPath(A0, A0 + 26), class: "parc-track", "vector-effect": "non-scaling-stroke", "aria-hidden": "true" });
    const afill = svg("path", { d: arcPath(A0, A0 + 0.01), class: "parc-fill", "vector-effect": "non-scaling-stroke", "aria-hidden": "true" });
    if (dashboard) lg.append(ldot, atrack, afill);
    if (dashboard) {
      lg.setAttribute("tabindex", "0"); lg.setAttribute("role", "button"); lg.setAttribute("aria-pressed", "false");
      const go = () => { const d = slots()[i]; if (d) onPetal(d.id); };
      lg.addEventListener("click", go); lg.addEventListener("pointerenter", () => { const d = slots()[i]; if (d) hoverDomain(d.id); }); lg.addEventListener("pointerleave", () => hoverDomain(null));
      lg.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
    }
    gLab.append(lg); labEls.push({ lg, text, x, y, afill, arcPath, A0 });
  }

  // ---- hub: momentum number, check-in ring, name ----
  const HUB = 0.5 * R, RING = HUB + 5, ringC = 2 * Math.PI * RING;
  const hubBtn = svg("g", { class: "hubbtn" });
  if (dashboard) { hubBtn.setAttribute("tabindex", "0"); hubBtn.setAttribute("role", "button"); hubBtn.setAttribute("aria-label", "Open today's check-in"); }
  hubBtn.append(svg("circle", { cx: 0, cy: 0, r: RING + 6, fill: "transparent", class: "hubhit" }));
  hubBtn.append(svg("circle", { cx: 0, cy: 0, r: RING, class: "hub-track" }));
  const hubProg = svg("circle", { cx: 0, cy: 0, r: RING, class: "hub-prog", "stroke-dasharray": `0 ${f2(ringC)}`, transform: "rotate(-90)" });
  hubBtn.append(svg("circle", { cx: 0, cy: 0, r: HUB, class: "hub-disc", fill: `url(#${prefix}orb)` }), svg("ellipse", { cx: -HUB * 0.18, cy: -HUB * 0.52, rx: HUB * 0.52, ry: HUB * 0.26, class: "hub-glare" }), hubProg);
  const hubNum = svg("text", { x: 0, y: 5, "text-anchor": "middle", class: "hub-num" });
  const hubName = svg("text", { x: 0, y: 20, "text-anchor": "middle", class: "hub-name" });
  hubName.textContent = centerLabel; hubName.setAttribute("aria-hidden", "true");
  hubBtn.append(hubNum, hubName);
  const clip = svg("clipPath", { id: `${prefix}hubclip` }); clip.append(svg("circle", { cx: 0, cy: 0, r: HUB - 1.5 })); defs.append(clip);
  const face = svg("g", { class: "hub-face", "aria-hidden": "true" });
  const mono = svg("text", { x: 0, y: 11, "text-anchor": "middle", class: "hub-mono" }); mono.textContent = (monogram || centerLabel || "R").slice(0, 1).toUpperCase();
  face.append(mono);
  if (hubImage) {
    const im = svg("image", { href: hubImage, x: -HUB, y: -HUB, width: 2 * HUB, height: 2 * HUB, "clip-path": `url(#${prefix}hubclip)`, preserveAspectRatio: "xMidYMid slice", class: "hub-photo" });
    mono.setAttribute("hidden", ""); im.addEventListener("load", () => mono.setAttribute("hidden", "")); im.addEventListener("error", () => { im.remove(); mono.removeAttribute("hidden"); });
    face.append(im);
  }
  hubBtn.append(face);
  gHub.append(hubBtn);
  if (dashboard) { hubBtn.addEventListener("click", () => onHub()); hubBtn.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onHub(); } }); }

  // ---- abundance motion: a ring that leaves the hub every 9 seconds and a sparse field of motes drifting outward.
  // Transform and opacity only. Paused when the tab is hidden. Not built at all for reduced motion. ----
  if (!dashboard && !reduce()) {
    const edge = geo.outer.r;
    const halo = svg("circle", { cx: 0, cy: 0, r: HUB + 4, class: "halo", "vector-effect": "non-scaling-stroke" });
    halo.style.setProperty("--grow", String(f2((edge * 0.98) / (HUB + 4))));
    gFx.append(halo);
    const GA = Math.PI * (3 - Math.sqrt(5));
    for (let k = 0; k < 16; k++) {
      const a = k * GA, r0 = R * (0.9 + (k % 5) * 0.22), r1 = edge * (0.92 + (k % 3) * 0.05);
      const m = svg("circle", { cx: f2(Math.cos(a) * r0), cy: f2(Math.sin(a) * r0), r: 0.9 + (k % 3) * 0.5, class: "mote" });
      m.style.setProperty("--dx", `${f2(Math.cos(a) * (r1 - r0))}px`); m.style.setProperty("--dy", `${f2(Math.sin(a) * (r1 - r0))}px`);
      m.style.setProperty("--d", `${26 + (k * 7) % 17}s`); m.style.setProperty("--dl", `${-((k * 11) % 40)}s`);
      gFx.append(m);
    }
    document.addEventListener("visibilitychange", () => root.classList.toggle("fx-paused", document.hidden));
  }

  // ---- state ----
  let model = { goals: [], todayIso: "", focusDomain: null, showAll: true, yearLimit: 2050, checkin: 0 };
  let compact = false, prog = {}, far = {}, lensP = [], overall = null, centerLevel = 0, pos = {}, prevStatus = {}, zoom = 1, shownGoals = [];
  let introAnims = [];

  function scalePx() { const w = container.clientWidth || VB.w, h = container.clientHeight || VB.h; return Math.min(w / VB.w, h / VB.h); }
  const avg = (list) => (list.length ? list.reduce((s, g) => s + (g.status === "done" ? 100 : g.progress), 0) / list.length : null);

  function compute(goals) {
    const sl = slots();
    prog = {}; far = {}; lensP = [];
    const live = goals.filter((g) => g.status !== "parked" && g.visible !== false);
    sl.forEach((d, i) => {
      if (!d) return;
      const mine = live.filter((g) => g.domain === d.id);
      prog[d.id] = mine.length ? Math.round(avg(mine)) : null;
      const fg = mine.filter((g) => g.due >= "2030-01-01");
      far[d.id] = fg.length ? avg(fg) : null;
    });
    geo.lenses.forEach((l) => {
      const a = sl[l.between[0]], b = sl[l.between[1]];
      const list = a && b ? live.filter((g) => g.bridge && ((g.domain === a.id && g.bridge === b.id) || (g.domain === b.id && g.bridge === a.id))) : [];
      lensP.push(list.length ? avg(list) : null);
    });
    const vals = [];
    sl.forEach((d) => { if (d) { if (prog[d.id] != null) vals.push(prog[d.id]); if (far[d.id] != null) vals.push(far[d.id]); } });
    lensP.forEach((v) => { if (v != null) vals.push(v); });
    vals.push(centerLevel * 100);
    overall = vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null;
  }

  function paintStatic() {
    const sl = slots();
    sl.forEach((d, i) => {
      const e = fillEls[i], empty = !d;
      const c = colorOf(d);
      for (const el of [e.grp, bloomNear[i], bloomFar[i]]) el.style.setProperty("--c", c);
      e.grp.style.setProperty("--gl", `url(#${prefix}gl-${i})`);
      glowGrad[i].forEach((st) => st.style.setProperty("stop-color", c));
      e.grp.classList.toggle("empty", empty);
      const pat = d && d.pattern ? d.pattern : PATTERNS[i];
      for (const el of [e.ap, e.bp]) el.setAttribute("fill", `url(#${prefix}h-${PATTERNS.includes(pat) ? pat : PATTERNS[i]})`);
      const lab = labEls[i];
      lab.lg.style.setProperty("--c", c);
      lab.lg.classList.toggle("empty", empty);
    });
    geo.lenses.forEach((l, k) => {
      const a = sl[l.between[0]], b = sl[l.between[1]];
      lensGrad[k][0].style.setProperty("stop-color", colorOf(a)); lensGrad[k][1].style.setProperty("stop-color", colorOf(b));
    });
  }

  function paintLight() {
    const sl = slots(), foc = model.focusDomain;
    sl.forEach((d, i) => {
      const p = d && prog[d.id] != null ? prog[d.id] : null, f = d && far[d.id] != null ? far[d.id] : null;
      bloomNear[i].style.transform = `scale(${p == null ? 0.0001 : (0.14 + 0.86 * (p / 100)).toFixed(4)})`;
      bloomNear[i].style.opacity = p == null ? 0 : 1;
      bloomFar[i].style.transform = `scale(${f == null ? 0.0001 : (0.14 + 0.86 * (f / 100)).toFixed(4)})`;
      bloomFar[i].style.opacity = f == null ? 0 : 1;
      const dim = foc && d && d.id !== foc;
      for (const el of [fillEls[i].grp, bloomNear[i], bloomFar[i], labEls[i].lg]) el.classList.toggle("dim", !!(foc && (!d || d.id !== foc)));
      const lab = labEls[i];
      lab.text.replaceChildren();
      if (d) {
        const n = svg("tspan", { x: f2(lab.x), dy: 0 }); n.textContent = d.label;
        lab.text.append(n);
        lab.afill.setAttribute("d", lab.arcPath(lab.A0, lab.A0 + Math.max(0.01, 26 * ((p || 0) / 100))));
        lab.afill.style.opacity = p ? 1 : 0;
        lab.lg.setAttribute("aria-label", p == null ? `${d.label} not started` : `${d.label} ${p}%`);
        lab.lg.setAttribute("aria-description", "Focus this area");
        lab.lg.setAttribute("aria-pressed", String(foc === d.id));
      } else lab.lg.setAttribute("aria-label", "Empty slot");
      lab.lg.classList.toggle("on", !!d && foc === d.id);
    });
    geo.lenses.forEach((l, k) => {
      const v = lensP[k];
      lensEls[k].style.setProperty("--lit", v == null ? 0 : (0.12 + 0.5 * (v / 100)).toFixed(3));
      const a = sl[l.between[0]], b = sl[l.between[1]];
      const dim = foc && !(a && b && (a.id === foc || b.id === foc));
      lensEls[k].classList.toggle("dim", !!dim);
    });
    const cl = Math.max(0, Math.min(1, centerLevel));
    centerBloom.style.transform = `scale(${(0.15 + 0.85 * cl).toFixed(3)})`;
    centerBloom.style.opacity = cl > 0 ? 1 : 0;
  }

  const fmt = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const dlabel = (id) => domains.find((d) => d.id === id)?.label || id;
  const dotLabel = (g) => `${g.name}. Due ${fmt(g.due)}. ${g.status === "done" ? "Done" : g.status === "parked" ? "Parked" : g.progress + " percent"}.${g.flag ? " Marked for review." : ""}`;

  function showCard(g, p) {
    card.replaceChildren();
    const mk = (t, tag = "span") => { const e = document.createElement(tag); e.textContent = t; return e; };
    card.append(mk(g.name, "strong"), mk(whyHere(g, dlabel, slots().map((d) => (d ? d.id : null)), model.todayIso || ""), "span"), mk(`Due ${fmt(g.due)}`), mk(`${dlabel(g.domain)}${g.bridge ? " and " + dlabel(g.bridge) : ""}`), mk(`${["Core now", "Supporting", "Standalone"][g.tier]}. ${g.status === "live" ? g.progress + "%" : g.status === "done" ? "Done" : "Parked"}`));
    card.hidden = false;
    const cr = container.getBoundingClientRect(), m = root.getScreenCTM();
    if (!m) return;
    const sp = world.getScreenCTM();
    const px = sp.a * p.x + sp.c * p.y + sp.e - cr.left, py = sp.b * p.x + sp.d * p.y + sp.f - cr.top;
    const w = container.clientWidth, cw = card.offsetWidth, ch = card.offsetHeight;
    let left = px + 16, top = py - ch - 12;
    if (left + cw > w - 4) left = px - cw - 16;
    if (left < 4) left = Math.max(4, Math.min(px - cw / 2, w - cw - 4));
    if (top < 4) top = py + 18;
    card.style.left = `${left}px`; card.style.top = `${top}px`;
  }
  const hideCard = () => { card.hidden = true; };

  function isShown(g) {
    if (g.visible === false) return false;
    const foc = model.focusDomain;
    if (foc) return g.domain === foc || g.bridge === foc;
    if (!dashboard || model.showAll) return true;
    if (g.tier === 0) return true;
    return !!model.todayIso && g.due <= addIso(model.todayIso, 90);
  }
  // Fit the focused area, with its goals and padding, inside the visible frame. Marks are never cropped.
  const zoomTarget = (pts = []) => {
    const foc = model.focusDomain; if (!foc) return { z: 1, x: 0, y: 0 };
    const i = slots().findIndex((d) => d && d.id === foc); if (i < 0) return { z: 1, x: 0, y: 0 };
    const w = container.clientWidth || 600, h = container.clientHeight || 600, s0 = scalePx();
    const visW = w / s0, visH = h / s0;
    const cs = [geo.circles[0], geo.circles[1 + i], geo.circles[7 + i]];
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const c of cs) { x0 = Math.min(x0, c.x - c.r); x1 = Math.max(x1, c.x + c.r); y0 = Math.min(y0, c.y - c.r); y1 = Math.max(y1, c.y + c.r); }
    for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    let z = 1.4;
    for (let k = 0; k < 3; k++) { const pad = 34 / (s0 * z); z = Math.max(1, Math.min(2.6, Math.min(visW / (x1 - x0 + 2 * pad), visH / (y1 - y0 + 2 * pad)))); }
    // visible center in world units is (0, 7) because the view box is centered there
    return { z, x: cx - 0 / z, y: cy - 7 / z };
  };

  // A goal as a star: a point of soft light. Size by tier, nearer dates burn brighter, done goals are fully lit with a faint ring,
  // overdue goals dim and gain a soft halo (never red). Tier is also a shape, so color is never the only cue.
  function drawStar(g, p, u, idx) {
    const done = g.status === "done", parked = g.status === "parked", overdue = !done && !parked && g.due < (model.todayIso || "0000");
    const near = Math.max(0, Math.min(1, 1 - Math.hypot(p.x, p.y) / geo.outer.r)), b = done ? 1 : 0.5 + 0.5 * near;
    const rr = u(g.tier === 0 ? 4.6 : g.tier === 1 ? 3.4 : 2.6);
    const dm = domains.find((d) => d.id === g.domain);
    const grp = svg("g", { class: `dot star t${g.tier}` + (done ? " done" : "") + (overdue ? " overdue" : "") + (parked ? " parked" : ""), "data-id": g.id, "data-d": g.domain });
    grp.style.setProperty("--c", colorOf(dm)); grp.style.setProperty("--b", b.toFixed(2)); grp.style.setProperty("--tw", `${((idx * 1.37) % 7).toFixed(2)}s`); grp.style.setProperty("--td", `${(5 + (idx % 5) * 1.1).toFixed(1)}s`);
    if (interactive) { grp.setAttribute("tabindex", "0"); grp.setAttribute("role", "button"); } else grp.setAttribute("role", "img");
    grp.setAttribute("aria-label", dotLabel(g));
    const X = f2(p.x), Y = f2(p.y);
    grp.append(svg("circle", { cx: X, cy: Y, r: f2(u(22)), fill: "transparent", class: "hit" }));
    if (overdue) grp.append(svg("circle", { cx: X, cy: Y, r: f2(rr + u(9)), fill: "none", class: "shalo", "stroke-width": f2(u(1.4)) }));
    const body = svg("g", { class: "twinkle" });
    body.append(svg("circle", { cx: X, cy: Y, r: f2(rr * 4.4), class: "sg1" }), svg("circle", { cx: X, cy: Y, r: f2(rr * 2.4), class: "sg2" }));
    if (g.tier === 0) { const s2 = rr * 2.2, t = rr * 0.6; body.append(svg("path", { d: `M${X} ${f2(p.y - s2)} L${f2(p.x + t)} ${f2(p.y - t)} L${f2(p.x + s2)} ${Y} L${f2(p.x + t)} ${f2(p.y + t)} L${X} ${f2(p.y + s2)} L${f2(p.x - t)} ${f2(p.y + t)} L${f2(p.x - s2)} ${Y} L${f2(p.x - t)} ${f2(p.y - t)} Z`, class: "score" })); }
    else if (g.tier === 1) body.append(svg("circle", { cx: X, cy: Y, r: f2(rr), class: "score" }));
    else body.append(svg("circle", { cx: X, cy: Y, r: f2(rr), class: "score hollow", "stroke-width": f2(u(1.3)) }));
    grp.append(body);
    if (done) grp.append(svg("circle", { cx: X, cy: Y, r: f2(rr + u(6)), fill: "none", class: "sring", "stroke-width": f2(u(1.1)) }));
    if (g.flag) grp.append(svg("circle", { cx: X, cy: Y, r: f2(rr + u(6)), fill: "none", class: "flagring", "stroke-width": f2(u(1)), "stroke-dasharray": `${f2(u(2))} ${f2(u(3))}` }));
    if (interactive) {
      grp.addEventListener("pointerenter", () => { showCard(g, p); hoverDomain(g.domain); }); grp.addEventListener("pointerleave", () => { hideCard(); hoverDomain(null); });
      grp.addEventListener("focus", () => { showCard(g, p); hoverDomain(g.domain); }); grp.addEventListener("blur", () => { hideCard(); hoverDomain(null); });
      grp.addEventListener("click", (e) => { e.stopPropagation(); hideCard(); onOpen(g.id); });
      grp.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); hideCard(); onOpen(g.id); } });
    }
    gDots.append(grp);
  }
  // Constellations: each area's goals joined in due-date order by the faintest line. Fully drawn only on hover or when the area is open.
  const hoverDomain = (id) => { gLink.querySelectorAll(".const").forEach((e) => e.classList.toggle("on", !!id && e.dataset.d === id || (!id && e.dataset.d === model.focusDomain))); };
  function drawConstellations(u) {
    const by = {};
    for (const g of shownGoals) if (pos[g.id] && g.status !== "parked") (by[g.domain] ||= []).push(g);
    for (const [id, list] of Object.entries(by)) {
      if (list.length < 2) continue;
      list.sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.id < b.id ? -1 : 1));
      const dm = domains.find((d) => d.id === id), path = svg("path", { d: list.map((g, k) => `${k ? "L" : "M"}${f2(pos[g.id].x)} ${f2(pos[g.id].y)}`).join(" "), class: "const", "data-d": id, "vector-effect": "non-scaling-stroke", fill: "none" });
      path.style.setProperty("--c", colorOf(dm)); gLink.append(path);
    }
    hoverDomain(null);
  }

  function drawDots() {
    const prevFocus = document.activeElement && root.contains(document.activeElement) ? document.activeElement.dataset.id : null;
    gDots.replaceChildren(); gLink.replaceChildren();
    const order = slots().map((d) => (d ? d.id : null));
    shownGoals = model.goals.filter(isShown);
    const idsInOrder = order.map((x, i) => x || `__empty${i}`);
    let zt = zoomTarget();
    pos = layoutGoals(shownGoals, geo, idsInOrder, { pxPerUnit: scalePx() * zt.z, minPx: 22 });
    if (model.focusDomain) { zt = zoomTarget(Object.values(pos)); pos = layoutGoals(shownGoals, geo, idsInOrder, { pxPerUnit: scalePx() * zt.z, minPx: 22 }); zt = zoomTarget(Object.values(pos)); }
    zoom = zt.z;
    const sc = scalePx() * zoom, u = (px) => px / sc;
    let k = 0;
    for (const g of shownGoals) {
      const p = pos[g.id]; if (!p) continue;
      if (dashboard) { if (g.status !== "parked") drawStar(g, p, u, k++); continue; }
      const late = Number(g.due.slice(0, 4)) > model.yearLimit;
      const done = g.status === "done", parked = g.status === "parked";
      const rr = u(g.tier === 0 ? 7 : 5), hr = u(22);
      const grp = svg("g", { class: `dot t${g.tier}` + (late ? " late" : "") + (parked ? " parked" : "") + (done ? " done" : ""), "data-id": g.id });
      const dm = domains.find((d) => d.id === g.domain);
      grp.style.setProperty("--c", colorOf(dm));
      if (interactive) { grp.setAttribute("tabindex", "0"); grp.setAttribute("role", "button"); } else grp.setAttribute("role", "img");
      grp.setAttribute("aria-label", dotLabel(g));
      grp.append(svg("circle", { cx: f2(p.x), cy: f2(p.y), r: f2(hr), fill: "transparent", class: "hit" }));
      grp.append(svg("circle", { cx: f2(p.x), cy: f2(p.y), r: f2(rr + u(8)), fill: "none", class: "fring", "stroke-width": f2(u(2)) }));
      const ar = rr + u(3.5), C = 2 * Math.PI * ar;
      grp.append(svg("circle", { cx: f2(p.x), cy: f2(p.y), r: f2(ar), fill: "none", class: "track", "stroke-width": f2(u(2)) }));
      const frac = done ? 1 : Math.max(0, Math.min(1, g.progress / 100));
      if (frac > 0) grp.append(svg("circle", { cx: f2(p.x), cy: f2(p.y), r: f2(ar), fill: "none", class: "arc", "stroke-width": f2(u(2)), "stroke-dasharray": `${f2(C * frac)} ${f2(C)}`, transform: `rotate(-90 ${f2(p.x)} ${f2(p.y)})` }));
      const body = svg("g", { class: "dotbody" });
      body.append(svg("circle", { cx: f2(p.x), cy: f2(p.y), r: f2(rr), class: "dbody", "stroke-width": f2(u(g.tier === 2 ? 2 : 1.5)) }));
      if (done) body.append(svg("path", { d: `M${f2(p.x - rr * 0.5)} ${f2(p.y)} L${f2(p.x - rr * 0.1)} ${f2(p.y + rr * 0.4)} L${f2(p.x + rr * 0.55)} ${f2(p.y - rr * 0.4)}`, fill: "none", class: "tick", "stroke-width": f2(u(2)), "stroke-linecap": "round", "stroke-linejoin": "round" }));
      if (parked) body.append(svg("path", { d: `M${f2(p.x - rr - u(3))} ${f2(p.y + rr + u(3))} L${f2(p.x + rr + u(3))} ${f2(p.y - rr - u(3))}`, class: "slash", "stroke-width": f2(u(2)) }));
      grp.append(body);
      if (g.flag) grp.append(svg("circle", { cx: f2(p.x), cy: f2(p.y), r: f2(rr + u(6.5)), fill: "none", class: "flagring", "stroke-width": f2(u(1.6)), "stroke-dasharray": `${f2(u(2.5))} ${f2(u(2.5))}` }));
      if (!done && !parked && g.due < (model.todayIso || "0000")) grp.append(svg("circle", { cx: f2(p.x + (ar + u(3)) * 0.7), cy: f2(p.y - (ar + u(3)) * 0.7), r: f2(u(2.2)), class: "late-mark" }));
      if (p.chord && p.links) for (const [lx, ly] of p.links) gLink.append(svg("line", { x1: f2(p.x), y1: f2(p.y), x2: f2(lx), y2: f2(ly), class: "chord", "vector-effect": "non-scaling-stroke" }));
      if (interactive) {
        grp.addEventListener("pointerenter", () => showCard(g, p)); grp.addEventListener("pointerleave", hideCard);
        grp.addEventListener("focus", () => showCard(g, p)); grp.addEventListener("blur", hideCard);
        grp.addEventListener("click", (e) => { e.stopPropagation(); hideCard(); onOpen(g.id); });
        grp.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); hideCard(); onOpen(g.id); } });
      }
      gDots.append(grp);
    }
    if (dashboard) drawConstellations(u);
    world.style.transform = zt.z === 1 ? "none" : `scale(${zt.z}) translate(${f2(-zt.x)}px, ${f2(-zt.y)}px)`;
    root.classList.toggle("zoomed", zt.z !== 1);
    if (prevFocus) gDots.querySelector(`[data-id="${CSS.escape(prevFocus)}"]`)?.focus({ preventScroll: true });
  }

  if (typeof ResizeObserver !== "undefined" && dashboard) { let t = null; new ResizeObserver(() => { { const c = (container.clientWidth || 999) < 520; if (c !== compact) { compact = c; root.classList.toggle("compact", c); paintLight(); } } clearTimeout(t); t = setTimeout(() => { if (model.goals.length) drawDots(); }, 60); }).observe(container); }

  const api = {
    root, geo,
    update(goals, view = {}) {
      model = { ...model, ...view, goals };
      compute(goals); paintStatic(); paintLight(); drawDots();
      for (const g of goals) { if (prevStatus[g.id] && prevStatus[g.id] !== "done" && g.status === "done") api.bloom(g.domain); prevStatus[g.id] = g.status; }
    },
    setDomains(d) { domains = d; },
    // The principle ring: nine quiet nodes just outside the flower. Each has its own shape, so it reads without color.
    // list = [{ n, title, count, last }]. Brightness is opacity only. Never red, never a deficit.
    setRing(list, onTap) {
      gRing.replaceChildren();
      const rr = 3.1 * R, SIDES = [3, 4, 5, 6, 8, 4, 5, 3, 7], ROT = [-90, -90, -90, -90, -90, -45, 90, 90, -90];
      const max = Math.max(1, ...list.map((x) => x.count));
      list.forEach((it, i) => {
        const a = ((-80 + i * 40) * Math.PI) / 180, cx = Math.cos(a) * rr, cy = Math.sin(a) * rr, k = SIDES[i % 9], r0 = 7.5;
        const pts = Array.from({ length: k }, (_, j) => { const t = ((ROT[i % 9] + (360 / k) * j) * Math.PI) / 180; return `${f2(cx + Math.cos(t) * r0)},${f2(cy + Math.sin(t) * r0)}`; }).join(" ");
        const lvl = it.count ? 0.4 + 0.6 * Math.min(1, it.count / max) : 0;
        const g = svg("g", { class: "pnode" + (it.count ? " on" : ""), role: "button", tabindex: "0", "data-n": it.n, "aria-label": `${it.title}, used ${it.count} ${it.count === 1 ? "time" : "times"} in 90 days` });
        const tt = svg("title"); tt.textContent = it.title; g.append(tt, svg("circle", { cx: f2(cx), cy: f2(cy), r: 30, class: "phit" }), svg("circle", { cx: f2(cx), cy: f2(cy), r: 13, class: "pglow" }), svg("polygon", { points: pts, class: "pshape" }));
        g.style.setProperty("--lv", String(lvl));
        const go = () => onTap(it, g);
        g.addEventListener("click", (e) => { e.stopPropagation(); go(); });
        g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
        gRing.append(g);
      });
    },
    setView(view) { model = { ...model, ...view }; paintLight(); drawDots(); },
    setInstant(on) { root.classList.toggle("instant", on); },
    setStructure(on) { if (on) gStruct.removeAttribute("hidden"); else gStruct.setAttribute("hidden", ""); root.classList.toggle("show-struct", on); },
    positions: () => pos,
    domainProgress: () => ({ ...prog }),
    farProgress: () => ({ ...far }),
    overall: () => overall,
    // today's check-in completion, 0 to 1. Lights the center circle.
    setCenter(level) { centerLevel = level; compute(model.goals); paintLight(); },
    setHub({ number = "", ring = 0, label = "" } = {}) {
      hubNum.textContent = number;
      hubProg.setAttribute("stroke-dasharray", `${f2(ringC * Math.max(0, Math.min(1, ring)))} ${f2(ringC)}`);
      if (label) hubBtn.setAttribute("aria-label", label);
    },
    pulseHub() { hubBtn.classList.remove("pulse"); void hubBtn.getBoundingClientRect(); hubBtn.classList.add("pulse"); },
    bloom(domainId) { const i = slots().findIndex((d) => d && d.id === domainId); if (i < 0) return; const e = bloomNear[i]; e.classList.remove("flash"); void e.getBoundingClientRect(); e.classList.add("flash"); },
    hubEl: hubBtn,
    // The construction: center, the six of the Seed of Life, the twelve beyond, the bounding circle, the fills, then goals one by one.
    // Opacity and transform only. Any key or click skips it. Returns a function that finishes it at once.
    intro() {
      if (reduce() || typeof Element.prototype.animate !== "function") return () => {};
      const anims = [];
      const pop = (el, delay, dur = 260) => { try { anims.push(el.animate([{ opacity: 0, transform: "scale(0.82)" }, { opacity: 1, transform: "scale(1)" }], { duration: dur, delay, easing: "ease-out", fill: "backwards" })); } catch { /* ignore */ } };
      const fade = (el, delay, dur = 400) => { try { anims.push(el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: dur, delay, easing: "ease-out", fill: "backwards" })); } catch { /* ignore */ } };
      const by = (ring) => geo.circles.map((c, i) => [c, latEls[i]]).filter(([c]) => c.ring === ring).map(([, e]) => e);
      pop(latEls[0], 0);
      by("r1").forEach((e, k) => pop(e, 260 + k * 60));
      [...by("r2a"), ...by("r2d")].forEach((e, k) => pop(e, 700 + k * 50));
      fade(bound, 1400, 300); fade(bound2, 1500, 300);
      fade(gFill, 1600, 500); fade(gLens, 1700, 500); fade(gBloom, 1800, 500); fade(gLab, 1800, 400); fade(gHub, 1300, 600);
      [...gDots.children].forEach((d, k, all) => pop(d, 2000 + Math.min(800, k * (800 / Math.max(1, all.length))), 220));
      const finish = () => { anims.forEach((a) => { try { a.finish(); } catch { /* done */ } }); document.removeEventListener("keydown", finish, true); container.removeEventListener("pointerdown", finish, true); };
      document.addEventListener("keydown", finish, true); container.addEventListener("pointerdown", finish, true);
      setTimeout(finish, 3100);
      return finish;
    },
  };
  return api;
}
export { BANDS, timeRadius, decimalYear };
