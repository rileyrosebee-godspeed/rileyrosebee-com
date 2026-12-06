// Goals API. Every route except /api/login needs a valid session cookie.
// Secrets (set in Cloudflare, never in this repo): GOALS_PASSWORD, SESSION_SECRET.
// Data lives only in the D1 database bound as DB.

const COOKIE = "rr_goals";
const SESSION_SECONDS = 30 * 24 * 3600;
const MAX_FAILS = 5;
const WINDOW_SECONDS = 15 * 60;
const TZ = "America/Denver";
const enc = new TextEncoder();

const BASE = {
  "X-Robots-Tag": "noindex, nofollow",
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status, headers: { ...BASE, "Content-Type": "application/json; charset=utf-8", ...extra },
  });
}
const bad = (msg = "That didn't look right.") => json({ error: msg }, 400);

/* ---------- crypto ---------- */

function b64url(buf) {
  let s = "";
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function unb64url(str) {
  const s = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
async function hmacKey(secret) {
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
async function sha256(text) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(text)));
}
// Hash both sides so length never leaks, then compare every byte with no early exit.
async function passwordMatches(given, expected) {
  const a = await sha256(String(given));
  const b = await sha256(String(expected));
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
async function makeToken(env) {
  const now = Math.floor(Date.now() / 1000);
  const body = b64url(enc.encode(JSON.stringify({ iat: now, exp: now + SESSION_SECONDS })));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(env.SESSION_SECRET), enc.encode(body));
  return `${body}.${b64url(sig)}`;
}
async function tokenValid(env, token) {
  try {
    if (!token || !env.SESSION_SECRET) return false;
    const [body, sig] = token.split(".");
    if (!body || !sig) return false;
    const ok = await crypto.subtle.verify("HMAC", await hmacKey(env.SESSION_SECRET), unb64url(sig), enc.encode(body));
    if (!ok) return false;
    const { exp } = JSON.parse(new TextDecoder().decode(unb64url(body)));
    return typeof exp === "number" && exp > Date.now() / 1000;
  } catch { return false; }
}
function readCookie(request, name) {
  for (const part of (request.headers.get("Cookie") || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return "";
}
const cookieHeader = (value, maxAge) =>
  `${COOKIE}=${value}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${maxAge}`;

/* ---------- time (Denver) ---------- */

function denverDate(d = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
function addDays(iso, n) {
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}
function weekStartOf(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 Sunday
  return addDays(iso, -((dow + 6) % 7));
}
const isDate = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  !Number.isNaN(Date.parse(s + "T00:00:00Z")) && new Date(s + "T00:00:00Z").toISOString().slice(0, 10) === s;

/* ---------- validation ---------- */

const STATUSES = ["live", "parked", "done"];
const text = (v, max = 500, { min = 0 } = {}) => typeof v === "string" && v.length >= min && v.length <= max;
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

async function domainIds(db) {
  const { results } = await db.prepare("SELECT id FROM domains ORDER BY sort").all();
  return results.map((r) => r.id);
}
function adjacent(ids, a, b) {
  const i = ids.indexOf(a), j = ids.indexOf(b);
  if (i < 0 || j < 0 || i === j) return false;
  const d = Math.abs(i - j);
  return d === 1 || d === ids.length - 1;
}

async function validateGoal(db, g, { partial = false } = {}) {
  const ids = await domainIds(db);
  const out = {};
  if (!partial || "name" in g) { if (!text(g.name, 500, { min: 1 })) return "Give the goal a name."; out.name = g.name.trim(); }
  if (!partial || "domain" in g) { if (!ids.includes(g.domain)) return "Pick a domain."; out.domain = g.domain; }
  if (!partial || "due" in g) { if (!isDate(g.due)) return "Pick a due date."; out.due = g.due; }
  if (!partial || "tier" in g) { if (!int(g.tier ?? 1, 0, 2)) return "Tier is 0, 1 or 2."; out.tier = g.tier ?? 1; }
  if ("status" in g) { if (!STATUSES.includes(g.status)) return "Status is live, parked or done."; out.status = g.status; }
  if ("flag" in g) { if (!(g.flag === 0 || g.flag === 1 || typeof g.flag === "boolean")) return "Flag is on or off."; out.flag = g.flag ? 1 : 0; }
  if ("progress" in g) { if (!int(g.progress, 0, 100)) return "Progress is 0 to 100."; out.progress = g.progress; }
  if ("notes" in g) { if (!text(g.notes)) return "Notes are too long."; out.notes = g.notes; }
  if ("bridge" in g) {
    if (g.bridge === null || g.bridge === "") out.bridge = null;
    else if (!ids.includes(g.bridge)) return "Pick a bridge domain.";
    else out.bridge = g.bridge;
  }
  return out;
}

/* ---------- snapshots ---------- */

async function snapshot(db, today) {
  const { results } = await db.prepare("SELECT id, progress, status FROM goals").all();
  const data = {};
  for (const r of results) data[r.id] = { progress: r.progress, status: r.status };
  await db.prepare("INSERT INTO snapshots (day, data) VALUES (?, ?) ON CONFLICT(day) DO UPDATE SET data = excluded.data")
    .bind(today, JSON.stringify(data)).run();
}

/* ---------- handlers ---------- */

async function login(request, env, db) {
  const ip = request.headers.get("CF-Connecting-IP") || "local";
  const now = Math.floor(Date.now() / 1000);
  await db.prepare("DELETE FROM login_attempts WHERE at < ?").bind(now - WINDOW_SECONDS).run();
  const row = await db.prepare("SELECT COUNT(*) AS n FROM login_attempts WHERE ip = ? AND at >= ?").bind(ip, now - WINDOW_SECONDS).first();
  if (row.n >= MAX_FAILS) return json({ error: "Too many tries. Wait a few minutes." }, 429);
  let body;
  try { body = await request.json(); } catch { body = {}; }
  const ok = await passwordMatches(typeof body.password === "string" ? body.password : "", env.GOALS_PASSWORD || "");
  if (!ok) {
    await db.prepare("INSERT INTO login_attempts (ip, at) VALUES (?, ?)").bind(ip, now).run();
    return json({ error: "That's not it. Try again." }, 401);
  }
  await db.prepare("DELETE FROM login_attempts WHERE ip = ?").bind(ip).run();
  return json({ ok: true }, 200, { "Set-Cookie": cookieHeader(await makeToken(env), SESSION_SECONDS) });
}

async function getState(db) {
  const today = denverDate();
  const weekStart = weekStartOf(today);
  const since = addDays(today, -400);
  const weekSince = addDays(weekStart, -26 * 7);
  const [domains, goals, practices, checkins, daily, wins, focus, reviews, snaps, grat, wibg] = await db.batch([
    db.prepare("SELECT * FROM domains ORDER BY sort"),
    db.prepare("SELECT * FROM goals ORDER BY due, rowid"),
    db.prepare("SELECT * FROM practices ORDER BY sort"),
    db.prepare("SELECT * FROM checkins WHERE day >= ?").bind(since),
    db.prepare("SELECT * FROM daily WHERE day >= ?").bind(since),
    db.prepare("SELECT * FROM wins ORDER BY day DESC, id DESC LIMIT 1000"),
    db.prepare("SELECT * FROM weekly_focus WHERE week_start >= ?").bind(weekSince),
    db.prepare("SELECT * FROM reviews WHERE week_start >= ? ORDER BY week_start DESC").bind(weekSince),
    db.prepare("SELECT * FROM snapshots ORDER BY day"),
    db.prepare("SELECT * FROM gratitudes WHERE day >= ? ORDER BY day, slot, pos").bind(since),
    db.prepare("SELECT * FROM wibg ORDER BY day DESC, id DESC"),
  ]);
  return json({
    today, weekStart,
    domains: domains.results, goals: goals.results, practices: practices.results,
    checkins: checkins.results, daily: daily.results, wins: wins.results,
    weekly_focus: focus.results, reviews: reviews.results,
    gratitudes: grat.results, wibg: wibg.results,
    snapshots: snaps.results.map((s) => ({ day: s.day, data: JSON.parse(s.data) })),
  });
}

async function createGoal(db, body) {
  const v = await validateGoal(db, body);
  if (typeof v === "string") return bad(v);
  const ids = await domainIds(db);
  if (v.bridge && !adjacent(ids, v.domain, v.bridge)) return bad("The bridge has to sit next to the domain.");
  const today = denverDate();
  const now = new Date().toISOString();
  const id = "g-" + b64url(crypto.getRandomValues(new Uint8Array(6)));
  const status = v.status || "live";
  await db.prepare(`INSERT INTO goals (id, name, domain, bridge, due, tier, status, flag, progress, focus, notes, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`)
    .bind(id, v.name, v.domain, v.bridge ?? null, v.due, v.tier, status, v.flag || 0,
      status === "done" ? 100 : v.progress || 0, v.notes || "", now, now).run();
  await snapshot(db, today);
  const goal = await db.prepare("SELECT * FROM goals WHERE id = ?").bind(id).first();
  return json({ goal }, 201);
}

async function patchGoal(db, id, body) {
  const cur = await db.prepare("SELECT * FROM goals WHERE id = ?").bind(id).first();
  if (!cur) return json({ error: "Not found." }, 404);
  const v = await validateGoal(db, body, { partial: true });
  if (typeof v === "string") return bad(v);
  const next = { ...cur, ...v };
  const ids = await domainIds(db);
  if (next.bridge && !adjacent(ids, next.domain, next.bridge)) return bad("The bridge has to sit next to the domain.");
  if (v.status === "done" && !("progress" in v)) next.progress = 100;
  if (next.status !== "live") next.focus = 0;
  const today = denverDate();
  const stmts = [db.prepare(`UPDATE goals SET name=?, domain=?, bridge=?, due=?, tier=?, status=?, flag=?, progress=?, focus=?, notes=?, updated_at=? WHERE id=?`)
    .bind(next.name, next.domain, next.bridge ?? null, next.due, next.tier, next.status, next.flag, next.progress, next.focus, next.notes, new Date().toISOString(), id)];
  if (cur.focus && !next.focus) stmts.push(db.prepare("DELETE FROM weekly_focus WHERE goal_id = ? AND week_start = ?").bind(id, weekStartOf(today)));
  await db.batch(stmts);
  if (next.progress !== cur.progress || next.status !== cur.status) await snapshot(db, today);
  const goal = await db.prepare("SELECT * FROM goals WHERE id = ?").bind(id).first();
  return json({ goal });
}

async function deleteGoal(db, id) {
  await db.batch([
    db.prepare("DELETE FROM weekly_focus WHERE goal_id = ?").bind(id),
    db.prepare("UPDATE wins SET goal_id = NULL WHERE goal_id = ?").bind(id),
    db.prepare("UPDATE wibg SET goal_id = NULL WHERE goal_id = ?").bind(id),
    db.prepare("DELETE FROM goals WHERE id = ?").bind(id),
  ]);
  await snapshot(db, denverDate());
  return json({ ok: true });
}

async function patchDomain(db, id, body) {
  const cur = await db.prepare("SELECT * FROM domains WHERE id = ?").bind(id).first();
  if (!cur) return json({ error: "Not found." }, 404);
  const label = "label" in body ? body.label : cur.label;
  const declaration = "declaration" in body ? body.declaration : cur.declaration;
  if (!text(label, 80, { min: 1 }) || !text(declaration, 500, { min: 1 })) return bad("Keep it short and not empty.");
  await db.prepare("UPDATE domains SET label = ?, declaration = ? WHERE id = ?").bind(label.trim(), declaration.trim(), id).run();
  return json({ domain: { ...cur, label: label.trim(), declaration: declaration.trim() } });
}

async function createPractice(db, body) {
  const ids = await domainIds(db);
  if (!ids.includes(body.domain) || !text(body.text, 200, { min: 1 })) return bad();
  const id = "p-" + b64url(crypto.getRandomValues(new Uint8Array(6)));
  const max = await db.prepare("SELECT COALESCE(MAX(sort), 0) AS m FROM practices").first();
  await db.prepare("INSERT INTO practices (id, domain, text, active, sort) VALUES (?, ?, ?, 1, ?)").bind(id, body.domain, body.text.trim(), max.m + 1).run();
  return json({ practice: await db.prepare("SELECT * FROM practices WHERE id = ?").bind(id).first() }, 201);
}
async function patchPractice(db, id, body) {
  const cur = await db.prepare("SELECT * FROM practices WHERE id = ?").bind(id).first();
  if (!cur) return json({ error: "Not found." }, 404);
  const t = "text" in body ? body.text : cur.text;
  const active = "active" in body ? (body.active ? 1 : 0) : cur.active;
  if (!text(t, 200, { min: 1 })) return bad();
  await db.prepare("UPDATE practices SET text = ?, active = ? WHERE id = ?").bind(t.trim(), active, id).run();
  return json({ practice: { ...cur, text: t.trim(), active } });
}

const AUTO_PRACTICES = { "p-grat-am": "am", "p-grat-pm": "pm" };

async function putGratitude(db, body) {
  const today = denverDate();
  if (!editableDay(body.day, today) || !["am", "pm"].includes(body.slot) || !int(body.pos, 1, 5) || typeof body.text !== "string" || body.text.length > 200) return bad();
  const t = body.text.trim();
  if (!t) await db.prepare("DELETE FROM gratitudes WHERE day = ? AND slot = ? AND pos = ?").bind(body.day, body.slot, body.pos).run();
  else await db.prepare("INSERT INTO gratitudes (day, slot, pos, text) VALUES (?, ?, ?, ?) ON CONFLICT(day, slot, pos) DO UPDATE SET text = excluded.text").bind(body.day, body.slot, body.pos, t).run();
  // Five lines in a slot complete the matching practice.
  const n = await db.prepare("SELECT COUNT(*) AS n FROM gratitudes WHERE day = ? AND slot = ?").bind(body.day, body.slot).first();
  const pid = body.slot === "am" ? "p-grat-am" : "p-grat-pm";
  const has = await db.prepare("SELECT id FROM practices WHERE id = ?").bind(pid).first();
  if (has) await db.prepare("INSERT INTO checkins (practice_id, day, done) VALUES (?, ?, ?) ON CONFLICT(practice_id, day) DO UPDATE SET done = excluded.done").bind(pid, body.day, n.n >= 5 ? 1 : 0).run();
  return json({ ok: true, count: n.n });
}

async function createWibg(db, body) {
  if (!text(body.text, 300, { min: 1 }) || !body.text.trim()) return bad("Write it first.");
  let goalId = null;
  if (body.goalId) {
    const g = await db.prepare("SELECT id FROM goals WHERE id = ?").bind(String(body.goalId)).first();
    if (!g) return bad();
    goalId = g.id;
  }
  const day = denverDate(), now = new Date().toISOString();
  const r = await db.prepare("INSERT INTO wibg (day, text, goal_id, created_at) VALUES (?, ?, ?, ?)").bind(day, body.text.trim(), goalId, now).run();
  return json({ wibg: { id: r.meta.last_row_id, day, text: body.text.trim(), goal_id: goalId, created_at: now } }, 201);
}
async function patchWibg(db, id, body) {
  const cur = await db.prepare("SELECT * FROM wibg WHERE id = ?").bind(Number(id)).first();
  if (!cur) return json({ error: "Not found." }, 404);
  let t = cur.text, goalId = cur.goal_id;
  if ("text" in body) { if (!text(body.text, 300, { min: 1 }) || !body.text.trim()) return bad(); t = body.text.trim(); }
  if ("goalId" in body) {
    if (body.goalId === null || body.goalId === "") goalId = null;
    else { const g = await db.prepare("SELECT id FROM goals WHERE id = ?").bind(String(body.goalId)).first(); if (!g) return bad(); goalId = g.id; }
  }
  await db.prepare("UPDATE wibg SET text = ?, goal_id = ? WHERE id = ?").bind(t, goalId, cur.id).run();
  return json({ wibg: { ...cur, text: t, goal_id: goalId } });
}
async function deleteWibg(db, id) {
  await db.prepare("DELETE FROM wibg WHERE id = ?").bind(Number(id)).run();
  return json({ ok: true });
}

function editableDay(day, today) {
  return isDate(day) && (day === today || day === addDays(today, -1));
}

async function putCheckin(db, body) {
  const today = denverDate();
  if (!editableDay(body.day, today) || typeof body.practiceId !== "string") return bad("Only today and yesterday can change.");
  const p = await db.prepare("SELECT id FROM practices WHERE id = ?").bind(body.practiceId).first();
  if (!p) return bad();
  if (AUTO_PRACTICES[body.practiceId]) return bad("That one checks itself.");
  const done = body.done ? 1 : 0;
  await db.prepare("INSERT INTO checkins (practice_id, day, done) VALUES (?, ?, ?) ON CONFLICT(practice_id, day) DO UPDATE SET done = excluded.done")
    .bind(body.practiceId, body.day, done).run();
  return json({ ok: true });
}
async function putDaily(db, body) {
  const today = denverDate();
  if (!editableDay(body.day, today) || !text(body.moneyMove) || !text(body.craftMove)) return bad("Only today and yesterday can change.");
  await db.prepare("INSERT INTO daily (day, money_move, craft_move) VALUES (?, ?, ?) ON CONFLICT(day) DO UPDATE SET money_move = excluded.money_move, craft_move = excluded.craft_move")
    .bind(body.day, body.moneyMove, body.craftMove).run();
  return json({ ok: true });
}

async function createWin(db, body) {
  if (!text(body.text, 500, { min: 1 })) return bad("Write the win first.");
  let goalId = null;
  if (body.goalId) {
    const g = await db.prepare("SELECT id FROM goals WHERE id = ?").bind(String(body.goalId)).first();
    if (!g) return bad();
    goalId = g.id;
  }
  const day = denverDate();
  const r = await db.prepare("INSERT INTO wins (day, text, goal_id) VALUES (?, ?, ?)").bind(day, body.text.trim(), goalId).run();
  return json({ win: { id: r.meta.last_row_id, day, text: body.text.trim(), goal_id: goalId } }, 201);
}
async function deleteWin(db, id) {
  await db.prepare("DELETE FROM wins WHERE id = ?").bind(Number(id)).run();
  return json({ ok: true });
}

async function putFocus(db, body) {
  const week = weekStartOf(denverDate());
  if (body.weekStart !== week || !Array.isArray(body.items)) return bad();
  if (body.items.length > 3) return bad("Three is the limit. Swap one out first.");
  const seen = new Set();
  for (const it of body.items) {
    if (!it || typeof it.goalId !== "string" || seen.has(it.goalId) || !text(it.outcome ?? "")) return bad();
    seen.add(it.goalId);
    const g = await db.prepare("SELECT status FROM goals WHERE id = ?").bind(it.goalId).first();
    if (!g || g.status !== "live") return bad("Only live goals can take focus.");
  }
  const stmts = [
    db.prepare("DELETE FROM weekly_focus WHERE week_start = ?").bind(week),
    db.prepare("UPDATE goals SET focus = 0"),
  ];
  for (const it of body.items) {
    stmts.push(db.prepare("INSERT INTO weekly_focus (week_start, goal_id, outcome) VALUES (?, ?, ?)").bind(week, it.goalId, it.outcome ?? ""));
    stmts.push(db.prepare("UPDATE goals SET focus = 1 WHERE id = ?").bind(it.goalId));
  }
  await db.batch(stmts);
  return json({ ok: true });
}

async function putReview(db, body) {
  const week = weekStartOf(denverDate());
  const ok = body.weekStart === week || body.weekStart === addDays(week, -7);
  if (!ok || !text(body.moved) || !text(body.drifted) || !text(body.parking)) return bad();
  await db.prepare(`INSERT INTO reviews (week_start, moved, drifted, parking, created_at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(week_start) DO UPDATE SET moved = excluded.moved, drifted = excluded.drifted, parking = excluded.parking`)
    .bind(body.weekStart, body.moved, body.drifted, body.parking, new Date().toISOString()).run();
  return json({ ok: true });
}

/* ---------- router ---------- */

export async function onRequest({ request, env }) {
  try {
    const url = new URL(request.url);
    const parts = url.pathname.replace(/^\/api\/?/, "").split("/").filter(Boolean);
    const method = request.method;
    const db = env.DB;
    if (!db) return json({ error: "Not set up." }, 500);

    if (method === "OPTIONS" || method === "HEAD") return new Response(null, { status: 405, headers: BASE });

    const mutating = method !== "GET";
    if (mutating) {
      // CSRF defense: same origin only, and only JSON bodies.
      if (request.headers.get("Origin") !== url.origin) return json({ error: "Not allowed." }, 403);
      if (!(request.headers.get("Content-Type") || "").toLowerCase().startsWith("application/json")) return json({ error: "Not allowed." }, 415);
    }

    if (parts[0] === "login" && parts.length === 1 && method === "POST") return await login(request, env, db);

    if (parts[0] === "session" && method === "GET") return json({ authed: await tokenValid(env, readCookie(request, COOKIE)) });

    if (parts[0] === "logout" && method === "POST") return json({ ok: true }, 200, { "Set-Cookie": cookieHeader("", 0) });

    if (!(await tokenValid(env, readCookie(request, COOKIE)))) return json({ error: "locked" }, 401);

    if (parts[0] === "state" && method === "GET") return await getState(db);

    let body = {};
    if (mutating && method !== "DELETE") {
      try { body = await request.json(); } catch { return bad(); }
      if (!body || typeof body !== "object" || Array.isArray(body)) return bad();
    }
    const [res, id] = parts;
    if (res === "goals") {
      if (method === "POST" && !id) return await createGoal(db, body);
      if (method === "PATCH" && id) return await patchGoal(db, id, body);
      if (method === "DELETE" && id) return await deleteGoal(db, id);
    }
    if (res === "domains" && method === "PATCH" && id) return await patchDomain(db, id, body);
    if (res === "practices") {
      if (method === "POST" && !id) return await createPractice(db, body);
      if (method === "PATCH" && id) return await patchPractice(db, id, body);
    }
    if (res === "checkins" && method === "PUT") return await putCheckin(db, body);
    if (res === "daily" && method === "PUT") return await putDaily(db, body);
    if (res === "wins") {
      if (method === "POST" && !id) return await createWin(db, body);
      if (method === "DELETE" && id) return await deleteWin(db, id);
    }
    if (res === "gratitudes" && method === "PUT") return await putGratitude(db, body);
    if (res === "wibg") {
      if (method === "POST" && !id) return await createWibg(db, body);
      if (method === "PATCH" && id) return await patchWibg(db, id, body);
      if (method === "DELETE" && id) return await deleteWibg(db, id);
    }
    if (res === "focus" && method === "PUT") return await putFocus(db, body);
    if (res === "reviews" && method === "PUT") return await putReview(db, body);
    return json({ error: "Not found." }, 404);
  } catch (e) {
    return json({ error: "Couldn't save. Try again." }, 500);
  }
}
