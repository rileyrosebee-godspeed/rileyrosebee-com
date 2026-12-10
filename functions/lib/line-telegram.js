// Telegram pairing for The Line. Owner database only. The owner's chat id is stored encrypted with a key made from the bot token,
// so the page and the daily sender (which both hold the token) can read it, and it is never in a log, a URL or a file.
import { tgOn, telegramSend } from "./line.js";

export const TG_TIME = "11:11";
export const TG_CONSENT = "By connecting Telegram you agree to receive one daily check-in message and replies from The Line by Riley Rosebee. Send /stop to stop, /help for help. See the Terms and Privacy Policy at rileyrosebee.com.";
export const TG_WELCOME = "The Line is connected. One message a day at 11:11 Mountain Time, and it answers when you write. Send /stop to stop, /help for help.";
export const TG_STOPPED = "Stopped. You will get no more messages. Send /start to turn it back on.";
const enc = new TextEncoder();
const b64 = (u8) => btoa(String.fromCharCode(...u8));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const hex = (buf) => [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, "0")).join("");
export const sha = async (s) => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
const key = async (env) => env.TELEGRAM_BOT_TOKEN ? crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", enc.encode("line-tg:" + env.TELEGRAM_BOT_TOKEN)), "AES-GCM", false, ["encrypt", "decrypt"]) : null;
async function seal(env, text) { const k = await key(env); if (!k) return null; const iv = crypto.getRandomValues(new Uint8Array(12)); return b64(iv) + "." + b64(new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, enc.encode(text)))); }
async function open(env, blob) { const k = await key(env); if (!k || !blob) return null; const [iv, ct] = blob.split("."); try { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, k, unb64(ct))); } catch { return null; } }

const get = async (db, k) => (await db.prepare("SELECT value FROM line_config WHERE key = ?").bind(k).first())?.value ?? null;
const put = (db, k, v) => db.prepare("INSERT INTO line_config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(k, String(v)).run();
const del = (db, ...ks) => Promise.all(ks.map((k) => db.prepare("DELETE FROM line_config WHERE key = ?").bind(k).run()));

export async function ownerChat(env, db) { return open(env, await get(db, "tg_chat")); }

export async function tgState(env, db, now = new Date()) {
  const chat = await get(db, "tg_chat"), exp = Number((await get(db, "tg_code_exp")) || 0), bot = await get(db, "tg_bot");
  const state = chat ? "on" : (await get(db, "tg_code")) && now.getTime() < exp ? "pending" : "none";
  return { channel: "telegram", state, time: TG_TIME, consent: TG_CONSENT, configured: tgOn(env), bot: bot || "" };
}

// A one-time code, good for 10 minutes, and a t.me link that carries it. Only its hash is kept.
export async function tgConnect(env, db, now = new Date(), fetchImpl = fetch) {
  if (!tgOn(env)) return [503, { error: "Telegram is not set up on this site yet." }];
  const day = now.toISOString().slice(0, 10), used = Number((await get(db, "tg_starts_" + day)) || 0);
  if (used >= 10) return [429, { error: "Too many tries today. Try again tomorrow." }];
  await put(db, "tg_starts_" + day, used + 1);
  let bot = await get(db, "tg_bot");
  if (!bot) {
    try { const r = await fetchImpl(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/getMe`); const j = await r.json(); if (j && j.ok && j.result && /^\w{5,64}$/.test(j.result.username || "")) { bot = j.result.username; await put(db, "tg_bot", bot); } } catch {}
  }
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789", r = crypto.getRandomValues(new Uint8Array(12));
  const code = [...r].map((x) => abc[x % abc.length]).join(""), salt = b64(crypto.getRandomValues(new Uint8Array(8)));
  await put(db, "tg_code", salt + "." + await sha(salt + code)); await put(db, "tg_code_exp", now.getTime() + 10 * 60000); await put(db, "tg_tries", 0);
  return [200, { ok: true, ...(await tgState(env, db, now)), code, link: bot ? `https://t.me/${bot}?start=${code}` : "" }];
}

export async function tgDisconnect(env, db) {
  await del(db, "tg_chat", "tg_code", "tg_code_exp", "tg_tries");
  return [200, { ok: true, ...(await tgState(env, db)) }];
}

// /start CODE from a private chat. Returns true when that chat is now the owner's.
export async function tgPair(env, db, chat, code, now = new Date()) {
  const stored = await get(db, "tg_code"), exp = Number((await get(db, "tg_code_exp")) || 0), tries = Number((await get(db, "tg_tries")) || 0);
  if (!stored || now.getTime() > exp || tries >= 5) return false;
  const [salt, h] = stored.split(".");
  if ((await sha(salt + code)) !== h) { await put(db, "tg_tries", tries + 1); return false; }
  const sealed = await seal(env, chat); if (!sealed) return false;
  await put(db, "tg_chat", sealed); await put(db, "optin_time", TG_TIME); await put(db, "stopped", "0");
  await db.prepare("INSERT OR IGNORE INTO line_consent (number_hash, opted_in_at, consent_text) VALUES (?, ?, ?)").bind(await sha("line:tg:" + chat), now.toISOString(), TG_CONSENT).run();
  await del(db, "tg_code", "tg_code_exp", "tg_tries");
  return true;
}
export { telegramSend };
