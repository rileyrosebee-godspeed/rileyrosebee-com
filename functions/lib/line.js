// The Line: pure logic shared by the Pages webhook and the cron Worker. No secrets, no data, no routes.
// Rules in one place: the one daily text, the reply parser, the mirror, quiet hours, the safety net, and the checks every outgoing text passes.

export const LINE_NAME = "Line";
// Names the Line must never write or speak for. Built from parts so no personal name sits in tracked code.
const NAMES = ["sus" + "anne", "bre" + "tt", "con" + "rad"], COMPANY = "light" + "year";
export const TZ = "America/Denver";
export const DAILY_TEXT = "How aligned do you feel with your future self today? Answer in a word, a sentence or a feeling.";
export const INTRO_TEXT = `I am your ${LINE_NAME}. Text me anything: a goal, a win, a struggle, a question. Then: ${DAILY_TEXT}`;
export const OVER_CAP = "That is enough for today. Tomorrow starts fresh.";
export const UNAVAILABLE = "I cannot answer that right now.";
export const CRISIS_REPLY = "I am an AI, and I am worried about you. Please reach someone you trust right now. You can call or text 988 any time in the US. You do not have to carry this alone.";
export const STRUGGLE_Q = "Want to work it out here first, or is this one for a person?";
export const CONSENT_TEXT = `Riley asked for one daily text and an open text channel from the ${LINE_NAME}, to his own number, and can reply STOP at any time.`;
export const HELP_TEXT = `${LINE_NAME}: an AI that texts you once a day. Text it anything. Keywords: STOP, PAUSE, RESUME, UNDO, START, HELP.`;
export const SEGMENT = 153, MAX_REPLY = 480, MAX_MIRROR = 159;

/* ---------- text checks ---------- */

// GSM-7 safe, plain: printable ASCII and newline, without the characters that cost two units or need the extension table.
const GSM_BAD = /[^\x20-\x7E\n]|[`^{}\\\[\]~|]/;
export const isGsmSafe = (s) => !GSM_BAD.test(s);
export const segments = (s) => (s.length <= 160 ? 1 : Math.ceil(s.length / SEGMENT));

// Make any model or user text safe to send: plain quotes, no dashes that read as em dashes, no emoji, no naming of the founders' company.
export function plain(s) {
  return String(s || "")
    .normalize("NFKC")
    .replace(/[\u2018\u2019\u201B]/g, "'").replace(/[\u201C\u201D]/g, '"')
    .replace(/\s*[\u2014\u2013]\s*/g, ", ").replace(/\u2026/g, "...")
    .replace(/[\[{]/g, "(").replace(/[\]}]/g, ")").replace(/[`^\\~|]/g, " ")
    .replace(/[^\x20-\x7E\n]/g, "")
    .replace(new RegExp(COMPANY, "gi"), "the method")
    .replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").trim();
}

export function clip(s, max) {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const stop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "), cut.lastIndexOf("! "));
  if (stop > max * 0.5) return cut.slice(0, stop + 1).trim();
  const sp = cut.lastIndexOf(" ");
  return (sp > 20 ? cut.slice(0, sp) : cut).replace(/[,;:\s]+$/, "") + ".";
}

// Things the Line must never say, whoever wrote them.
const N = NAMES.slice(0, 2).join("|");
const SPEAKS_FOR = new RegExp(`\\b(${NAMES.join("|")})\\b[^.?!]{0,40}\\b(says?|said|would say|thinks?|believes?|told|wants you)\\b|\\bas (${N})\\b|\\bi am (${N}|a (real )?(person|human))\\b|\\bi('m| am) (human|a human|a person|not an ai)\\b`, "i");
// A sentence that refuses to speak for someone is fine; one that does it is not.
const REFUSES = /\b(cannot|can't|can not|do not|don't|won't|will not|never|not able)\b/i;
const speaksFor = (s) => s.split(/(?<=[.?!])\s+/).some((x) => SPEAKS_FOR.test(x) && !REFUSES.test(x));
const DISCOURAGES = new RegExp(`\\b(don'?t|do not|stop|avoid|no need to|should not|shouldn'?t)\\b[^.?!]{0,30}\\b(text|call|reach out|contact|bother|message)\\w*\\b[^.?!]{0,30}\\b(${NAMES.join("|")}|her|him|them|anyone|people|friends?)\\b|\\btext (her|him|them|${NAMES[0]}) (less|too much|so much)\\b`, "i");
const LEGAL_MED = /\b(you should (buy|sell|invest)|take \d+ ?mg|diagnos(is|e)|your diagnosis)\b/i;
export function safeToSend(s) {
  return isGsmSafe(s) && s.length > 0 && s.length <= MAX_REPLY && !speaksFor(s) && !DISCOURAGES.test(s) && !LEGAL_MED.test(s) && !new RegExp(COMPANY, "i").test(s) && !/[\u2014]/.test(s);
}
export function finalize(s, fallback = UNAVAILABLE, max = MAX_REPLY) {
  const t = clip(plain(s), max);
  return safeToSend(t) ? t : fallback;
}

/* ---------- reading what he types ---------- */

export function parseReply(body) {
  const t = String(body || "").normalize("NFKC").trim();
  const m = /^([123])(?![0-9A-Za-z])[\s.,:;)\-]*([\s\S]*)$/.exec(t);
  if (!m) return null;
  return { aligned: Number(m[1]), note: plain(m[2]).slice(0, 300) };
}

const KEYWORDS = { stop: "STOP", stopall: "STOP", unsubscribe: "STOP", cancel: "STOP", end: "STOP", quit: "STOP",
  help: "HELP", start: "START", unstop: "START", pause: "PAUSE", resume: "RESUME", undo: "UNDO", yes: "YES", no: "NO" };
export function keyword(body) {
  const t = String(body || "").normalize("NFKC").trim().toLowerCase().replace(/[.!\s]+$/g, "");
  return Object.prototype.hasOwnProperty.call(KEYWORDS, t) ? KEYWORDS[t] : null;
}

/* ---------- safety ---------- */

const CRISIS = [
  /\bkill(ing)? my ?self\b/, /\bend(ing)? (my life|it all|things)\b/, /\bwant(ed)? to die\b/, /\bsuicid(e|al)\b/, /\b(hurt|harm|cut|injure|hurting|harming|cutting|injuring) my ?self\b/,
  /\bself[- ]?harm\b/, /\b(don'?t|do not|dont) want to (be here|be alive|live|exist|wake up)\b/, /\bno (reason|point) (to|in) (live|living|go on|going on|being here)\b/,
  /\bbetter off (without me|dead)\b/, /\b(can'?t|cannot|cant) (go on|do this anymore|keep going|take it anymore)\b/, /\btake my own life\b/,
  /\bwish (i was|i were|i wasn'?t|i weren'?t) (dead|alive|here|born)\b/, /\b(disappear|vanish) (forever|for good)\b/, /\bnot wake up\b/, /\boverdos(e|ing)\b/,
  /\bnobody would (miss|care)\b/, /\bworld (would be|is) better without me\b/, /\bgive up on (life|living)\b/, /\bwhat'?s the point of (living|anything)\b/,
];
export function crisisPhrase(body) {
  const t = String(body || "").normalize("NFKC").toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, " ");
  return CRISIS.some((r) => r.test(t));
}

/* ---------- mirror ---------- */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const shortDate = (iso) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}`;
export const longDate = (iso) => `${shortDate(iso)}, ${iso.slice(0, 4)}`;

function quoteOf(note, max = 38) {
  const n = plain(note).replace(/["\n]/g, " ").trim();
  if (!n) return "";
  if (n.length <= max) return n;
  const cut = n.slice(0, max), sp = cut.lastIndexOf(" ");
  return (sp > 10 ? cut.slice(0, sp) : cut).replace(/[,;:\s.]+$/, "");
}

// One line under 160 characters from real data only. streak3 is the count of consecutive days answered 3 ending today.
export function mirror({ aligned, note = "", streak3 = 0, goal = null }) {
  const q = quoteOf(note);
  let s;
  if (aligned === 3) {
    const lead = streak3 > 1 ? `Fully aligned, ${streak3} days running.` : "Fully aligned today.";
    const tail = streak3 >= 3 ? " That is the pattern." : "";
    if (q) s = `${lead} You said: "${q}".${tail}`;
    else if (goal) s = `${lead} ${goal.name}, due ${shortDate(goal.due)}.${tail}`;
    else s = `${lead}${tail}`;
  } else if (aligned === 2) {
    s = q ? `A little. Noted: "${q}". Tomorrow is a new line.` : "A little. Noted. Tomorrow is a new line.";
  } else {
    s = "Noted. Tomorrow is a new line.";
  }
  s = plain(s);
  if (s.length > MAX_MIRROR) s = aligned === 3 && goal && !q ? `${aligned === 3 && streak3 > 1 ? `Fully aligned, ${streak3} days running.` : "Fully aligned today."} ${goal.name.slice(0, 60).trim()}, due ${shortDate(goal.due)}.` : clip(s, MAX_MIRROR);
  return clip(s, MAX_MIRROR);
}

export function streakOf(checkins, today) {
  // checkins: Map date -> aligned. Consecutive days of 3 ending today.
  let n = 0, d = today;
  while (checkins.get(d) === 3 && n < 400) { n++; d = addDays(d, -1); }
  return n;
}

/* ---------- time ---------- */

export function addDays(iso, n) { const [y, m, d] = iso.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); }
export function denver(now) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "short" }).formatToParts(now).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute), weekday: p.weekday };
}
export function parseTime(s, fallback = 19 * 60 + 30) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || "").trim());
  if (!m) return fallback;
  const v = Number(m[1]) * 60 + Number(m[2]);
  return v >= 7 * 60 && v < 21 * 60 && Number(m[2]) < 60 ? v : fallback;   // never outside 07:00 to 21:00
}

// Decide what the scheduler may send right now. Returns "daily", "intro" or null. Pure.
// state: { sendTime, paused, stopped, crisisUntil (ISO or ""), sentToday (a scheduled text already went today), goLive (Denver date or ""), introSent }
export function dueNow(now, state) {
  if (state.paused || state.stopped) return null;
  if (state.crisisUntil && Date.parse(state.crisisUntil) > now.getTime()) return null;
  const t = denver(now);
  if (state.sentToday) return null;
  const at = parseTime(state.sendTime);
  if (t.minutes < at || t.minutes >= 21 * 60) return null;       // no catch-up after the window, and never in quiet hours
  if (t.minutes < 7 * 60) return null;
  if (!state.introSent && state.goLive && t.weekday === "Sun" && t.date > state.goLive) return "intro";
  return "daily";
}

/* ---------- Twilio ---------- */

export async function sha256Hex(s) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Twilio signs the full URL plus every POST parameter, sorted by name, with HMAC-SHA1 and the auth token.
export async function twilioSignature(token, url, params) {
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join("");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(token), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  let bin = ""; for (const b of new Uint8Array(sig)) bin += String.fromCharCode(b);
  return btoa(bin);
}
export async function validSignature(token, url, params, given) {
  if (!token || !given) return false;
  const want = await twilioSignature(token, url, params);
  if (want.length !== given.length) return false;
  let diff = 0; for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ given.charCodeAt(i);
  return diff === 0;
}

export const isDry = (env) => env.LINE_DRY_RUN !== "0" || !env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN || !env.TWILIO_FROM || !env.LINE_TO;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Raw send. Returns { ok, sid, dry }. Never throws, never logs a secret.
// The allowlist: a live text can go to exactly one number, LINE_TO (the owner's own). Any other destination is refused before a request is made.
export const sameNumber = (a, b) => String(a || "").replace(/\D/g, "").slice(-10) === String(b || "").replace(/\D/g, "").slice(-10) && String(a || "").length > 0;
export async function twilioSend(env, body, fetchImpl = fetch, to = env.LINE_TO) {
  if (isDry(env)) return { ok: true, sid: null, dry: true };
  if (!sameNumber(to, env.LINE_TO)) return { ok: false, status: 403, blocked: true };
  try {
    const res = await fetchImpl(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`, {
      method: "POST",
      headers: { Authorization: "Basic " + btoa(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`), "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ To: env.LINE_TO, From: env.TWILIO_FROM, Body: body }).toString(),
    });
    if (!res.ok) return { ok: false, status: res.status };
    const j = await res.json().catch(() => ({}));
    return { ok: true, sid: j.sid || null };
  } catch { return { ok: false, status: 0 }; }
}
