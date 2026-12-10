// Phone opt-in for The Line. Owner database only. The number is stored encrypted (AES-GCM, key from LINE_ENC_KEY),
// never in a log, never in a URL. Texts still go through twilioSend, so LINE_DRY_RUN decides whether anything is sent.
import { twilioSend, isDry } from "./line.js";

export const OPTIN_TIME = "11:11";
export const CONSENT_LINE = "By adding your number you agree to receive one daily check-in text and replies from The Line by Riley Rosebee. Message and data rates may apply. Reply STOP to stop, HELP for help. See the Terms and Privacy Policy at rileyrosebee.com.";
const enc = new TextEncoder();
const b64 = (u8) => btoa(String.fromCharCode(...u8));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const hex = (buf) => [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha = async (s) => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));

async function key(env) {
  if (!env.LINE_ENC_KEY) return null;
  return crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", enc.encode("line-enc:" + env.LINE_ENC_KEY)), "AES-GCM", false, ["encrypt", "decrypt"]);
}
export async function seal(env, text) { const k = await key(env); if (!k) return null; const iv = crypto.getRandomValues(new Uint8Array(12)); return b64(iv) + "." + b64(new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, enc.encode(text)))); }
export async function open(env, blob) { const k = await key(env); if (!k || !blob) return null; const [iv, ct] = blob.split("."); try { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, k, unb64(ct))); } catch { return null; } }

export function normalizePhone(raw) {
  const d = String(raw || "").replace(/[^\d+]/g, "");
  if (/^\+[1-9]\d{9,14}$/.test(d)) return d;
  const n = d.replace(/\D/g, "");
  if (n.length === 10) return "+1" + n;
  if (n.length === 11 && n[0] === "1") return "+" + n;
  return null;
}
export const validZone = (tz) => { try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return typeof tz === "string" && tz.length < 60; } catch { return false; } };

const get = async (db, k) => (await db.prepare("SELECT value FROM line_config WHERE key = ?").bind(k).first())?.value ?? null;
const put = (db, k, v) => db.prepare("INSERT INTO line_config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(k, v).run();
const del = (db, ...ks) => Promise.all(ks.map((k) => db.prepare("DELETE FROM line_config WHERE key = ?").bind(k).run()));

export async function optinState(env, db) {
  const phone = await get(db, "optin_phone"), pending = await get(db, "optin_pending");
  const out = { state: phone ? "on" : pending ? "pending" : "none", time: OPTIN_TIME, consent: CONSENT_LINE, tz: (await get(db, "optin_tz")) || null, configured: !!env.LINE_ENC_KEY, number: env.TWILIO_FROM || "" };
  const num = phone ? await open(env, phone) : null; if (num) out.last4 = num.slice(-4);
  return out;
}

export async function optinStart(env, db, body, now = new Date()) {
  if (!env.LINE_ENC_KEY) return [503, { error: "Phone storage is not set up yet." }];
  const phone = normalizePhone(body.phone), tz = String(body.tz || "");
  if (!phone) return [400, { error: "Enter a full mobile number." }];
  if (!validZone(tz)) return [400, { error: "Time zone not recognised." }];
  const day = now.toISOString().slice(0, 10), used = Number((await get(db, "optin_starts_" + day)) || 0);
  if (used >= 5) return [429, { error: "Too many tries today. Try again tomorrow." }];
  await put(db, "optin_starts_" + day, String(used + 1));
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0"), salt = b64(crypto.getRandomValues(new Uint8Array(8)));
  await put(db, "optin_pending", await seal(env, phone));
  await put(db, "optin_code", salt + "." + await sha(salt + code)); await put(db, "optin_code_exp", String(now.getTime() + 10 * 60000)); await put(db, "optin_tries", "0"); await put(db, "optin_tz_pending", tz);
  const msg = `Your Line code is ${code}. It expires in 10 minutes.`, dry = isDry(env);
  const res = await twilioSend(env, msg, fetch, phone);
  await db.prepare("INSERT INTO line_messages (direction, kind, body, created_at, status) VALUES ('out', 'verify', ?, ?, ?)").bind(dry ? "verification code (dry run)" : "verification code", now.toISOString(), dry ? "dryrun" : res.ok ? "sent" : "error").run();
  if (!res.ok) return [502, { error: "The code could not be sent. Try again." }];
  // In a dry run nothing is sent, so the code is shown on screen so the flow can be tested. Never in a live run.
  return [200, { ok: true, dry, ...(dry ? { devCode: code } : {}) }];
}

export async function optinVerify(env, db, body, now = new Date()) {
  const pending = await get(db, "optin_pending"), stored = await get(db, "optin_code"), exp = Number((await get(db, "optin_code_exp")) || 0), tries = Number((await get(db, "optin_tries")) || 0);
  if (!pending || !stored) return [400, { error: "Ask for a code first." }];
  if (now.getTime() > exp) { await del(db, "optin_pending", "optin_code", "optin_code_exp", "optin_tries", "optin_tz_pending"); return [400, { error: "That code expired. Ask for a new one." }]; }
  if (tries >= 5) return [429, { error: "Too many wrong codes. Ask for a new one." }];
  const [salt, h] = stored.split("."), code = String(body.code || "").replace(/\D/g, "");
  if (code.length !== 6 || (await sha(salt + code)) !== h) { await put(db, "optin_tries", String(tries + 1)); return [400, { error: "That code is not right." }]; }
  const phone = await open(env, pending); if (!phone) return [500, { error: "Could not save the number." }];
  await put(db, "optin_phone", pending); await put(db, "optin_tz", (await get(db, "optin_tz_pending")) || "America/Denver"); await put(db, "optin_time", OPTIN_TIME);
  await db.prepare("INSERT OR IGNORE INTO line_consent (number_hash, opted_in_at, consent_text) VALUES (?, ?, ?)").bind(await sha("line:" + phone), now.toISOString(), CONSENT_LINE).run();
  await del(db, "optin_pending", "optin_code", "optin_code_exp", "optin_tries", "optin_tz_pending");
  return [200, { ok: true, ...(await optinState(env, db)) }];
}

export async function optinRemove(env, db) {
  await del(db, "optin_phone", "optin_pending", "optin_code", "optin_code_exp", "optin_tries", "optin_tz", "optin_time", "optin_tz_pending");
  return [200, { ok: true, state: "none" }];
}
