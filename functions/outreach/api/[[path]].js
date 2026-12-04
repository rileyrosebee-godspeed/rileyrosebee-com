// Private outreach CRM API. Every route except /login needs a valid session.
// Secrets (set in Cloudflare, never in this repo): CRM_PASSWORD, SESSION_SECRET.
// Data lives in the KV namespace bound as CRM:
//   biz:<id>   static business fields (written by the seed script)
//   pdf:<id>   audit PDF bytes (written by the seed script)
//   meta:*     field card and starting priority order (written by the seed script)
//   queue:order Riley's own priority order (written only by the app)
//   added:<id> businesses added in the app
//   state:<id> status, visit history, follow-up (written only by the app)
//   sess:<id>  live sessions;  rl:<ip>  failed login counter

const COOKIE = "crm_session";
const SESSION_DAYS = 30;
const MAX_FAILS = 5;
const WINDOW_SEC = 15 * 60;
const STATUSES = ["To visit", "Visited", "Follow up", "Interested", "Meeting booked", "Won", "Not a fit"];
const OUTCOMES = ["Left it with the owner", "Left it with staff", "Spoke with the owner",
  "Closed, try again", "No walk-in, will email", "Not interested"];
const enc = new TextEncoder();

const baseHeaders = {
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status, headers: { ...baseHeaders, "Content-Type": "application/json; charset=utf-8", ...extra },
  });
}
const unauthorized = () => json({ error: "Not signed in." }, 401);

function b64url(buf) {
  let s = "";
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return crypto.subtle.sign("HMAC", key, enc.encode(msg));
}
async function safeEqual(secret, a, b) {
  // Compare fixed-length HMACs in constant time, so length and content do not leak.
  const [x, y] = await Promise.all([hmac(secret, a), hmac(secret, b)]);
  return crypto.subtle.timingSafeEqual(x, y);
}
function getCookie(request, name) {
  const raw = request.headers.get("Cookie") || "";
  for (const part of raw.split(/;\s*/)) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i) === name) return part.slice(i + 1);
  }
  return null;
}
function sessionCookie(value, maxAge) {
  return `${COOKIE}=${value}; Path=/outreach; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}

async function validSession(request, env) {
  if (!env.SESSION_SECRET) return false;
  const c = getCookie(request, COOKIE);
  if (!c || !/^[A-Za-z0-9_-]{20,80}\.[A-Za-z0-9_-]{40,50}$/.test(c)) return false;
  const [id, sig] = c.split(".");
  const expect = b64url(await hmac(env.SESSION_SECRET, "s:" + id));
  if (!(await safeEqual(env.SESSION_SECRET, sig, expect))) return false;
  return (await env.CRM.get("sess:" + id)) !== null;
}

function clean(v, max = 2000) {
  return typeof v === "string" ? v.replace(/\u2014/g, ", ").trim().slice(0, max) : "";
}
function slug(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);
}
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || "");

async function getJSON(env, key, fallback = null) {
  const v = await env.CRM.get(key, "json");
  return v === null ? fallback : v;
}
async function listKeys(env, prefix) {
  const out = [];
  let cursor;
  do {
    const r = await env.CRM.list({ prefix, cursor });
    out.push(...r.keys.map((k) => k.name));
    cursor = r.list_complete ? null : r.cursor;
  } while (cursor);
  return out;
}

function autoStatus(visit, current) {
  if (visit.outcome === "Not interested") return "Not a fit";
  if (visit.interest === "Hot") return "Interested";
  if (visit.followUp) return "Follow up";
  if (visit.outcome === "Closed, try again") return current === "To visit" ? "To visit" : current;
  if (visit.outcome === "No walk-in, will email") return "Follow up";
  return "Visited";
}

async function loadAll(env) {
  const order = await getJSON(env, "meta:order", []);
  const seeded = await Promise.all(order.map((id) => getJSON(env, "biz:" + id)));
  const addedKeys = await listKeys(env, "added:");
  const added = await Promise.all(addedKeys.map((k) => getJSON(env, k)));
  const all = [...seeded.filter(Boolean), ...added.filter(Boolean)];
  const states = await Promise.all(all.map((b) => getJSON(env, "state:" + b.id, null)));
  return all.map((b, i) => ({ ...b, state: states[i] || { status: "To visit", visits: [], followUp: null } }));
}

async function readState(env, id) {
  return getJSON(env, "state:" + id, { status: "To visit", visits: [], followUp: null });
}
async function exists(env, id) {
  return (await env.CRM.get("biz:" + id)) !== null || (await env.CRM.get("added:" + id)) !== null;
}

function localStamp(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return "";
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", year: "numeric",
    month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false })
    .formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour === "24" ? "00" : p.hour}:${p.minute}`;
}

function csvCell(v) {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

async function login(request, env) {
  if (!env.CRM_PASSWORD || !env.SESSION_SECRET) return json({ error: "Sign-in is not set up yet." }, 503);
  const ip = request.headers.get("CF-Connecting-IP") || "local";
  const rlKey = "rl:" + ip;
  const rl = await getJSON(env, rlKey, { n: 0, t: Date.now() });
  if (Date.now() - rl.t > WINDOW_SEC * 1000) { rl.n = 0; rl.t = Date.now(); }
  if (rl.n >= MAX_FAILS) {
    const wait = Math.ceil((rl.t + WINDOW_SEC * 1000 - Date.now()) / 60000);
    return json({ error: `Too many tries. Try again in ${wait} minute${wait === 1 ? "" : "s"}.` }, 429);
  }
  let body = {};
  try { body = await request.json(); } catch { /* empty body */ }
  const pw = typeof body.password === "string" ? body.password : "";
  if (!(await safeEqual(env.SESSION_SECRET, pw, env.CRM_PASSWORD))) {
    rl.n += 1;
    await env.CRM.put(rlKey, JSON.stringify(rl), { expirationTtl: WINDOW_SEC + 60 });
    return json({ error: "That password did not work. Try again." }, 401);
  }
  await env.CRM.delete(rlKey);
  const id = b64url(crypto.getRandomValues(new Uint8Array(24)));
  const maxAge = SESSION_DAYS * 86400;
  await env.CRM.put("sess:" + id, "1", { expirationTtl: maxAge });
  const sig = b64url(await hmac(env.SESSION_SECRET, "s:" + id));
  return json({ ok: true }, 200, { "Set-Cookie": sessionCookie(`${id}.${sig}`, maxAge) });
}

async function logout(request, env) {
  const c = getCookie(request, COOKIE);
  if (c && c.includes(".")) await env.CRM.delete("sess:" + c.split(".")[0]);
  return json({ ok: true }, 200, { "Set-Cookie": sessionCookie("", 0) });
}

export async function onRequest(context) {
  const { request, env, params } = context;
  const path = (params.path || []).join("/");
  const method = request.method;

  if (!env.CRM) return json({ error: "Storage is not connected." }, 503);
  if (path === "login" && method === "POST") return login(request, env);
  if (path === "logout" && method === "POST") return logout(request, env);

  if (!(await validSession(request, env))) return unauthorized();
  if (method === "POST") {
    // Same-origin check on writes, on top of SameSite=Strict.
    const origin = request.headers.get("Origin");
    if (origin && origin !== new URL(request.url).origin) return json({ error: "Bad origin." }, 403);
  }

  if (path === "me" && method === "GET") return json({ ok: true });

  if (path === "data" && method === "GET") {
    const [businesses, fieldcard, queue] = await Promise.all([loadAll(env), getJSON(env, "meta:fieldcard", null),
      getJSON(env, "queue:order", null)]);
    return json({ businesses, fieldcard, queue, statuses: STATUSES, outcomes: OUTCOMES });
  }

  if (path === "order" && method === "POST") {
    const b = await request.json().catch(() => ({}));
    if (!Array.isArray(b.ids) || b.ids.length > 500) return json({ error: "Bad order." }, 400);
    const ids = [...new Set(b.ids.filter((x) => typeof x === "string").map(slug).filter(Boolean))];
    await env.CRM.put("queue:order", JSON.stringify(ids));
    return json({ ok: true, queue: ids });
  }

  if (path === "map" && method === "GET") {
    const bytes = await env.CRM.get("asset:map", "arrayBuffer");
    if (!bytes) return json({ error: "No map on file." }, 404);
    return new Response(bytes, { headers: { ...baseHeaders, "Content-Type": "image/png" } });
  }

  if (path.startsWith("pdf/") && method === "GET") {
    const id = slug(path.slice(4));
    const bytes = await env.CRM.get("pdf:" + id, "arrayBuffer");
    if (!bytes) return json({ error: "No audit on file." }, 404);
    const biz = await getJSON(env, "biz:" + id, {});
    const name = (biz.file || id).replace(/[^A-Za-z0-9 ]/g, "");
    return new Response(bytes, { headers: { ...baseHeaders, "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${name} Digital Review.pdf"` } });
  }

  if (path === "visit" && method === "POST") {
    const b = await request.json().catch(() => ({}));
    const id = slug(b.id || "");
    if (!id || !(await exists(env, id))) return json({ error: "Unknown business." }, 404);
    const v = b.visit || {};
    if (!OUTCOMES.includes(v.outcome)) return json({ error: "Pick an outcome." }, 400);
    const visit = {
      id: clean(v.id, 64) || crypto.randomUUID(),
      at: clean(v.at, 40) || new Date().toISOString(),
      savedAt: new Date().toISOString(),
      outcome: v.outcome,
      who: clean(v.who, 200),
      notes: clean(v.notes, 5000),
      contact: clean(v.contact, 200),
      interest: ["Cold", "Warm", "Hot"].includes(v.interest) ? v.interest : "",
      followUp: isDate(v.followUp) ? v.followUp : "",
      next: clean(v.next, 300),
      // Minutes since the previous visit logged that day, stamped by the phone.
      gapMin: Number.isInteger(v.gapMin) && v.gapMin >= 0 && v.gapMin <= 1440 ? v.gapMin : null,
    };
    const st = await readState(env, id);
    if (!st.visits.some((x) => x.id === visit.id)) {
      st.visits.unshift(visit);
      st.visits.sort((a, c) => (a.at < c.at ? 1 : -1));
      if (st.visits[0].id === visit.id) {
        st.status = autoStatus(visit, st.status);
        st.followUp = visit.followUp ? { date: visit.followUp, action: visit.next, done: false } : null;
      }
      await env.CRM.put("state:" + id, JSON.stringify(st));
    }
    return json({ ok: true, state: st });
  }

  if (path === "status" && method === "POST") {
    const b = await request.json().catch(() => ({}));
    const id = slug(b.id || "");
    if (!id || !(await exists(env, id)) || !STATUSES.includes(b.status)) return json({ error: "Bad request." }, 400);
    const st = await readState(env, id);
    st.status = b.status;
    await env.CRM.put("state:" + id, JSON.stringify(st));
    return json({ ok: true, state: st });
  }

  if (path === "followup" && method === "POST") {
    const b = await request.json().catch(() => ({}));
    const id = slug(b.id || "");
    if (!id || !(await exists(env, id))) return json({ error: "Unknown business." }, 404);
    const st = await readState(env, id);
    if (b.done) { if (st.followUp) st.followUp.done = true; }
    else if (isDate(b.date)) st.followUp = { date: b.date, action: clean(b.action, 300), done: false };
    await env.CRM.put("state:" + id, JSON.stringify(st));
    return json({ ok: true, state: st });
  }

  if (path === "add" && method === "POST") {
    const b = await request.json().catch(() => ({}));
    const name = clean(b.name, 120);
    if (!name) return json({ error: "Add a business name." }, 400);
    let id = slug(name) || "business";
    if (await exists(env, id)) id = `${id}-${Date.now().toString(36)}`;
    const address = clean(b.address, 200);
    const biz = {
      id, name, added: true, town: clean(b.town, 80) || "Confirm by phone",
      address: address || "Confirm by phone",
      mapsUrl: address ? "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(address) : "",
      phone: clean(b.phone, 40) || "Confirm by phone",
      hours: "Confirm by phone", arrive: "", walkIn: true, ask: "Ask for the owner or manager.",
      opener: "", finding: clean(b.notes, 500), sites: [], rank: 999,
    };
    await env.CRM.put("added:" + id, JSON.stringify(biz));
    return json({ ok: true, business: biz });
  }

  if (path === "remove-added" && method === "POST") {
    const b = await request.json().catch(() => ({}));
    const id = slug(b.id || "");
    if (!id || (await env.CRM.get("added:" + id)) === null) return json({ error: "Only businesses you added can be removed." }, 400);
    await Promise.all([env.CRM.delete("added:" + id), env.CRM.delete("state:" + id)]);
    return json({ ok: true });
  }

  if (path === "export" && method === "GET") {
    const [all, queue] = await Promise.all([loadAll(env), getJSON(env, "queue:order", null)]);
    const order = queue || (await getJSON(env, "meta:order", []));
    const rows = [["date", "business", "stop order", "visited (y/n)", "who I spoke with", "reaction",
      "audit left (y/n)", "follow-up date", "notes", "status"]];
    for (const b of all) {
      const at = order.indexOf(b.id);
      const stop = at >= 0 ? `Priority ${at + 1}` : (b.added ? "Added" : "");
      const visits = b.state.visits || [];
      if (!visits.length) rows.push(["", b.name, stop, "n", "", "", "n", b.state.followUp?.date || "", "", b.state.status]);
      for (const v of visits) {
        const visited = v.outcome === "No walk-in, will email" ? "n" : "y";
        const left = v.outcome.startsWith("Left it") ? "y" : "n";
        const notes = [v.outcome, v.interest && `Interest: ${v.interest}`, v.contact && `Contact: ${v.contact}`,
          v.next && `Next: ${v.next}`].filter(Boolean).join(". ");
        rows.push([localStamp(v.at), b.name, stop, visited, v.who, v.notes, left, v.followUp, notes, b.state.status]);
      }
    }
    const csv = rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
    const day = new Date().toISOString().slice(0, 10);
    return new Response(csv, { headers: { ...baseHeaders, "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="field_log_${day}.csv"` } });
  }

  return json({ error: "Not found." }, 404);
}
