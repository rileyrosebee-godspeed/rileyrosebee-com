// The ONE door to the model. Every call in the app goes through here: the monthly budget is checked before the call, and every call is logged to model_usage
// with its real usage fields and its cost (prices from pricing.js). A test fails if any other file talks to the API.
import { PRICING, costUsd } from "./pricing.js";

export const DEFAULT_BUDGET_USD = 5, WARN_AT = 0.8;
export const runMeter = { total: 0, limit: Infinity };   // dev scripts set a ceiling for one run; production never touches it
const monthOf = (now) => now.toISOString().slice(0, 7);

export async function monthSpend(db, now = new Date()) {
  const r = await db.prepare("SELECT COALESCE(SUM(cost_usd), 0) AS usd, SUM(CASE WHEN purpose IN ('reply','escalate','regen') THEN 1 ELSE 0 END) AS calls, COALESCE(SUM(cache_read_tokens), 0) AS cr, COALESCE(SUM(input_tokens + cache_read_tokens + cache_write_tokens), 0) AS allin FROM model_usage WHERE ts LIKE ?").bind(monthOf(now) + "%").first();
  return { usd: r?.usd || 0, calls: r?.calls || 0, cacheHit: r?.allin ? r.cr / r.allin : 0 };
}
export const budgetOf = (env) => { const n = Number(env.MONTHLY_BUDGET_USD); return n > 0 ? n : DEFAULT_BUDGET_USD; };
export async function budgetState(env, db, now = new Date()) {
  const limit = budgetOf(env), s = await monthSpend(db, now);
  return { limit, spent: s.usd, pct: s.usd / limit, over: s.usd >= limit, warn: s.usd >= limit * WARN_AT, cacheHit: s.cacheHit };
}
async function record(db, o, now, usage, cost) {
  await db.prepare("INSERT INTO model_usage (ts, channel, purpose, model, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, cost_usd) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(now.toISOString(), o.channel || "web", o.purpose, o.model || "", usage.input_tokens || 0, usage.output_tokens || 0, usage.cache_read_input_tokens || 0, usage.cache_creation_input_tokens || 0, cost).run();
  runMeter.total += cost;
}
// Check the budget (and log the 80 percent warning once a month) before any call. Returns null when a call may go ahead.
async function gate(env, db, o, now) {
  if (runMeter.total >= runMeter.limit) return "run_limit";
  let b; try { b = await budgetState(env, db, now); } catch { return null; }   // before the usage migration is applied there is nothing to count yet
  if (b.over) return "budget";
  if (b.warn) {
    const had = await db.prepare("SELECT 1 AS x FROM model_usage WHERE purpose = 'budget_warning' AND ts LIKE ?").bind(monthOf(now) + "%").first();
    if (!had) await record(db, { channel: o.channel, purpose: "budget_warning", model: "" }, now, {}, 0);
  }
  return null;
}
const headers = (env) => ({ "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" });

// One message, whole reply. o: { purpose, channel, model, system, messages, max_tokens, thinking?, cacheTtl?, now?, fetch?, apiBase? }
export async function callModel(env, db, o) {
  const now = o.now || new Date();
  if (!env.ANTHROPIC_API_KEY) return { ok: false, reason: "no_key" };
  const why = await gate(env, db, o, now); if (why) return { ok: false, reason: why };
  try {
    const body = { model: o.model, max_tokens: o.max_tokens, ...(o.thinking ? { thinking: o.thinking } : {}), system: o.system, messages: o.messages };
    const res = await (o.fetch || fetch)(`${o.apiBase || "https://api.anthropic.com"}/v1/messages`, { method: "POST", headers: headers(env), body: JSON.stringify(body) });
    if (!res.ok) return { ok: false, reason: "http_" + res.status };
    const j = await res.json(), u = j.usage || {}, cost = costUsd(o.model, u, o.cacheTtl);
    try { await record(db, o, now, u, cost); } catch { runMeter.total += cost; }
    return { ok: true, text: (j.content || []).map((p) => p.text || "").join(""), usage: u, cost, stop: j.stop_reason };
  } catch { return { ok: false, reason: "error" }; }
}

// The same door for a streamed reply (the Guide). Returns { ok, upstream, log(usage) }: the caller streams upstream.body to the browser, then calls log() with the usage it read.
export async function openStream(env, db, o) {
  const now = o.now || new Date();
  if (!env.ANTHROPIC_API_KEY) return { ok: false, reason: "no_key" };
  const why = await gate(env, db, o, now); if (why) return { ok: false, reason: why };
  try {
    const upstream = await (o.fetch || fetch)(`${o.apiBase || "https://api.anthropic.com"}/v1/messages`, { method: "POST", signal: o.signal, headers: headers(env), body: JSON.stringify({ ...o.body, model: o.model || o.body.model, stream: true }) });
    return { ok: true, upstream, log: async (u) => { try { await record(db, { ...o, model: o.model || o.body.model }, now, u, costUsd(o.model || o.body.model, u, o.cacheTtl)); } catch { /* the reply is already out */ } } };
  } catch { return { ok: false, reason: "error" }; }
}
