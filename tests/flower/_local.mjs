// Opens the real goals page in a browser with NO server: files come from disk, /api goes straight into the real router in this process,
// on SCRATCH databases with invented goals. No network, no real data, no model. Usage: import { openLocal } from "./_local.mjs"
import fs from "node:fs"; import path from "node:path";
import { chromium, EXE } from "./_open.mjs";
import { onRequest } from "../../functions/api/[[path]].js";
import { scratchDb, SEED } from "../line/d1.mjs";
export { chromium, EXE };
const root = new URL("../../", import.meta.url).pathname, ORIGIN = "https://goals.test";
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".png": "image/png", ".woff2": "font/woff2", ".webp": "image/webp", ".jpg": "image/jpeg" };
export function localEnv() {
  const db = scratchDb(SEED); db.raw.exec(`INSERT INTO goals (id,name,domain,bridge,due,tier,status,flag,progress,focus,notes,created_at,updated_at) VALUES
    ('g1','Do ten pull-ups','body',NULL,'2026-12-20',1,'live',0,40,0,'','x','x'),('g2','Finish the book draft','craft','wealth','2027-06-20',1,'live',0,10,0,'','x','x'),
    ('g3','Host a harvest dinner','connection',NULL,'2027-03-01',1,'live',0,0,0,'','x','x'),('g4','Plant the garden','home',NULL,'2027-05-01',1,'live',0,20,0,'','x','x'),
    ('g5','Give a talk','contribution',NULL,'2027-09-01',1,'live',0,5,0,'','x','x'),('g6','Save six months','wealth',NULL,'2028-01-01',1,'live',0,30,0,'','x','x')`);
  return { DB: db, DEMO_DB: scratchDb(SEED), GOALS_PASSWORD: "owner-local", DEMO_PASSWORD: "demo-local", SESSION_SECRET: "s".repeat(40), LINE_TO: "+15555550100" };
}
export async function openLocal(w, h, { theme = "light", role = "owner", query = "", dpr = 1, hold = false, intro = true, mobile = false, reduced = false } = {}) {
  const b = await chromium.launch({ executablePath: EXE }), ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, isMobile: mobile, hasTouch: mobile }), p = await ctx.newPage(), env = localEnv();
  const errs = []; p.on("console", (m) => { if (["error", "warning"].includes(m.type())) errs.push(m.text().slice(0, 200)); }); p.on("pageerror", (e) => errs.push("pageerror " + e.message.slice(0, 200)));
  await p.addInitScript(([t, i, hd]) => {
    try { localStorage.setItem("goals_theme", t); sessionStorage.setItem("welcome_seen", "1"); if (!i) sessionStorage.setItem("goals_intro", "1"); } catch {}
    if (hd) { const d = Object.getOwnPropertyDescriptor(Animation.prototype, "startTime"); Object.defineProperty(Animation.prototype, "startTime", { get: d.get, set(v) { window.__held = (window.__held || 0) + 1; } }); }   // hold every animation at time 0 so frames can be sought exactly
  }, [theme, intro, hold]);
  await p.route(ORIGIN + "/**", async (r) => {
    const u = new URL(r.request().url());
    if (u.pathname.startsWith("/api/")) {
      const req = r.request(), body = req.postData();
      const res = await onRequest({ request: new Request(req.url(), { method: req.method(), headers: { ...req.headers(), origin: ORIGIN }, body: req.method() === "GET" ? undefined : body }), env, waitUntil: (x) => x });
      const hdr = Object.fromEntries(res.headers); return r.fulfill({ status: res.status, headers: hdr, body: Buffer.from(await res.arrayBuffer()) });
    }
    let f = path.join(root, decodeURIComponent(u.pathname)); if (u.pathname.endsWith("/")) f += "index.html";
    if (f.startsWith(root) && fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({ status: 200, contentType: types[path.extname(f)] || "application/octet-stream", body: fs.readFileSync(f) });
    return r.fulfill({ status: 404, body: "" });
  });
  await p.goto(ORIGIN + "/goals/" + (query ? "?" + query : "")); await p.fill("#pw", role === "demo" ? "demo-local" : "owner-local"); await p.click("button[type=submit]");
  return { b, ctx, p, errs, env };
}
