// The web thread: the same conversation as the texts, read and written from the goals site. Owner database only.
// Nothing here sends a text. A message goes through handleMessage (channel "web"); the thread reads the conversation back.
import { DAILY_TEXT, denver, dailyLead } from "./line.js";
import { handleMessage, config, leadIn } from "./line-handler.js";
import { d1Store } from "./line-portrait.js";
import { budgetState } from "./model.js";

export const DAILY_AT = 11 * 60 + 11;       // 11:11 Mountain
export const PENDING_SECONDS = 90;          // a reply still being written is shown as waiting for this long, then dropped quietly
const iso = (d) => d.toISOString();

// Today's 11:11 text, made for the thread. After 11:11 Mountain it appears by itself; before then nothing new shows. force makes it on demand.
// It is its own kind (daily_web), so it can never stand in the way of the one scheduled text.
export async function ensureDaily(db, now, { force = false } = {}) {
  const t = denver(now);
  const have = await db.prepare("SELECT id FROM line_messages WHERE day = ? AND kind IN ('daily', 'daily_web', 'intro') LIMIT 1").bind(t.date).first();
  if (have) return have.id;
  if (!force) {
    if (t.minutes < DAILY_AT) return null;
    const c = await config(db);
    if (c.crisis_until && Date.parse(c.crisis_until) > now.getTime()) return null;   // the quiet after a hard moment holds here too
  }
  const lead = await leadIn(db, t.date);
  const r = await db.prepare("INSERT INTO line_messages (direction, kind, body, day, created_at, status, channel) VALUES ('out', 'daily_web', ?, ?, ?, 'ok', 'web')").bind(`${lead ? lead.ask : dailyLead(t.date)} ${DAILY_TEXT}`, t.date, iso(now)).run();
  if (lead) await d1Store(db).markFollowed(lead.id, t.date);
  return r.meta.last_row_id;
}

export async function threadView(env, db, now = new Date(), { since = 0 } = {}) {
  await ensureDaily(db, now);
  const { results } = await db.prepare("SELECT id, direction, kind, body, created_at FROM line_messages WHERE kind NOT IN ('foreign', 'verify') AND status != 'flag' AND body != '' ORDER BY id DESC LIMIT 400").all();
  const seenDaily = new Set(), messages = [];
  for (const m of results.slice().reverse()) {
    const day = denver(new Date(m.created_at)).date;
    if (m.kind === "daily" || m.kind === "daily_web" || m.kind === "intro") { if (seenDaily.has(day)) continue; seenDaily.add(day); }
    if (m.id > since) messages.push({ id: m.id, from: m.direction === "in" ? "me" : "line", kind: m.kind, text: m.body, day });
  }
  const last = await db.prepare("SELECT direction, kind, status, channel, created_at FROM line_messages WHERE kind NOT IN ('daily', 'daily_web', 'intro') ORDER BY id DESC LIMIT 1").first();
  const pending = !!last && last.direction === "in" && last.channel === "web" && last.status !== "flag" && now.getTime() - Date.parse(last.created_at) < PENDING_SECONDS * 1000;
  return { messages, pending, available: !!env.ANTHROPIC_API_KEY, today: denver(now).date };
}

// A message from the thread. The reply is written in the background, so leaving the page mid reply loses nothing: it is there on return.
export async function threadSend(env, db, body, now = new Date(), x = {}, waitUntil = null) {
  const text = String((body && body.text) ?? "").replace(/\s+/g, " ").trim().slice(0, 1000);
  if (!text) return [400, { error: "Write something first." }];
  if (!env.ANTHROPIC_API_KEY) return [503, { error: "unavailable" }];
  const work = handleMessage(env, db, { channel: "web", body: text }, { ...x, now }).catch(() => {});
  if (waitUntil) waitUntil(work); else await work;
  return [200, { ok: true }];
}

// One quiet line for the owner: this month's spend, messages, and how much of the prompt came from the cache. No charts.
export async function threadUsage(env, db, now = new Date()) {
  const b = await budgetState(env, db, now);
  const n = await db.prepare("SELECT COUNT(*) AS n FROM line_messages WHERE direction = 'in' AND kind NOT IN ('foreign','verify','crisis') AND created_at LIKE ?").bind(now.toISOString().slice(0, 7) + "%").first();
  const usd = (x) => "$" + x.toFixed(2);
  return { line: `This month: ${usd(b.spent)} of ${usd(b.limit)}. ${n?.n || 0} messages. ${Math.round(b.cacheHit * 100)}% of the prompt read from cache.${b.over ? " The limit is reached, so replies are paused." : b.warn ? " Nearing the limit." : ""}`, spent: b.spent, limit: b.limit, over: b.over };
}
