// The Line: pure logic shared by the Pages webhook and the cron Worker. No secrets, no data, no routes.
// Rules in one place: the one daily text, the reply parser, quiet hours, the safety net, and the checks every outgoing text passes.

export const LINE_NAME = "Line";
// Names the Line must never write or speak for. Built from parts so no personal name sits in tracked code.
const NAMES = ["sus" + "anne", "bre" + "tt", "con" + "rad"], COMPANY = "light" + "year";
export const TZ = "America/Denver";
export const DAILY_TEXT = "How aligned do you feel with your future self today? Answer in a word, a sentence or a feeling.";
// The 11:11 text is built in code: an optional short lead-in (eight words or fewer) from this bank, then the fixed core question. Consecutive days never share a lead-in.
export const LEADS = ["Morning. A good day to notice what's working.", "A small pause in the day.", "Checking in. No pressure.", "Midday. A moment just for you.", "Here's your daily pause.", "Quick check-in before the day gets away.", "A breath between things."];
export const dailyLead = (date) => LEADS[Math.floor(Date.parse(date + "T00:00:00Z") / 86400000) % LEADS.length];
// Messages that need no model: thanks gets one short line from a small bank, a pure acknowledgment or a lone emoji gets nothing.
export const THANKS_BANK = ["Anytime.", "Glad to help.", "Of course."];
export function ackKind(body) {
  const t = String(body || "").trim().toLowerCase().replace(/[.!\s]+$/g, "");
  if (/^(thanks|thank you|thx|ty|thanks a lot|thank you so much|cheers)( \w+)?$/.test(t)) return "thanks";
  if (/^(cool|got it|great|nice|lol|haha|noted|perfect|awesome|good|k)$/.test(t) || (t.length > 0 && /^[\p{Extended_Pictographic}\p{Emoji_Modifier}\u200d\ufe0f\s]+$/u.test(t))) return "silent";
  return null;
}
export const INTRO_TEXT = `I am your ${LINE_NAME}. Text me anything: a goal, a win, a struggle, a question. Then: ${DAILY_TEXT}`;
export const OVER_CAP = "That is enough for today. Tomorrow starts fresh.";
export const UNAVAILABLE = "I cannot answer that right now.";
export const CRISIS_REPLY = "I am an AI, and I am worried about you. Please reach someone you trust right now. You can call or text 988 any time in the US. You do not have to carry this alone.";
export const STRUGGLE_Q = "Want to work it out here first, or is this one for a person?";
export const CONSENT_TEXT = `Riley asked for one daily text and an open text channel from the ${LINE_NAME}, to his own number, and can reply STOP at any time.`;
export const HELP_TEXT = `${LINE_NAME}: an AI that texts you once a day. Text it anything. Keywords: STOP, PAUSE, RESUME, UNDO, START, HELP.`;
export const SEGMENT = 153, MAX_REPLY = 480;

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
// The hard rules every model reply must pass, on every channel. Returns the list of rules it breaks (empty when clean).
// raw is what the model wrote, before it was cleaned; said is what he wrote, so a number he used himself is allowed back.
export const REPLY_LIMIT = 320;
export const FALLBACK_REPLY = "I'm here.";
const HYPE = /great job|amazing|awesome|incredible|fantastic|proud of you|so proud|you'?ve got this|you got this|crush it|journey|killing it/i;
const COUNTS = /\bstreaks?\b|\btiers?\b|\bscores?\b|\bpercent(age)?\b|%|\bdays? running\b|\b\d+ points?\b/i;
// Phrases the Line never uses, in any form.
const STOCK = /that'?s frustrating|that sounds frustrating|\bi hear you\b|what would right feel like|one good thing|something to be grateful|deep breath|(gentle|kind) (with|to) yourself|usually means|the hard part( is)? done|let it land|heavy\b[^.?!]{0,30}\bcarry(ing)?\b|too big\b/i;
const GAP = /\bprogress (toward|towards)\b|\byou(?:'re| are) (still )?at \$?\d|\byou(?:'ve| have) (made|earned|got|raised) \$?\d|\bfrom \$?\d[\d,]*k? (to|up to) \$?\d|\bso far (from|to go|away)\b|\byou'?re (so )?far\b|\bgap\b|\b(days?|weeks?|months?) left\b|\bshort of\b|\bstill need\b|\bfar from\b/i;
const STOPS = new Set("the a an and or but if of to in on at for with my me i am is are was be it its that this so as by from not no do you your we they he she them our their what how".split(" "));
const toks = (x) => String(x || "").toLowerCase().replace(/[^a-z0-9' ]+/g, " ").split(/\s+/).filter(Boolean);
const grams = (w, n) => { const o = []; for (let i = 0; i + n <= w.length; i++) o.push(w.slice(i, i + n)); return o; };
// The reply's first sentence repeats a run of four words from his message (at least two of them meaningful): an echo, not a reception.
export function echoesOpener(reply, said) {
  const first = String(reply || "").split(/[.!?]/)[0], mine = new Set(grams(toks(said), 4).map((g) => g.join(" ")));
  return grams(toks(first), 4).some((g) => mine.has(g.join(" ")) && g.filter((w) => !STOPS.has(w)).length >= 2);
}
// The example replies in the voice document are written as lines that begin  Line: "..."  Illustrative only; a reply that shares a long run of words with one is a copy.
export function exampleLines(voice) { return [...String(voice || "").matchAll(/^Line: "(.+)"\s*$/gm)].map((m) => m[1]); }
export function copiesExample(reply, voice, run = 6) {
  const r = new Set(grams(toks(reply), run).map((g) => g.join(" ")));
  return r.size > 0 && exampleLines(voice).some((e) => grams(toks(e), run).some((g) => r.has(g.join(" "))));
}
// What the Line may not do with numbers: state a dollar, percent or other large figure of its own, or a progress count. Small numbers (a clock time, "ten minutes", "3 sentences") are fine,
// and so is a figure the person gave, as long as the reply is not measuring them against it (the gap rule handles that).
const PROGRESS = /\b\d[\d,]*\s*(of|out of|\/)\s*\$?\d|\b(did|done|finished|completed|hit|made|sent|wrote|ran|logged)\s+\d+\b|\b\d+\s+(down|to go|left to go|so far|in a row)\b/i;
export function statesFigures(c, said = "") {
  const t = String(c).replace(/11:11|\b988\b/g, " ");
  if (PROGRESS.test(t)) return true;
  const big = t.match(/\$\s?\d[\d,.]*k?|\b\d{1,3}(,\d{3})+\b|\b\d+k\b|\b\d{3,}\b|\b\d+\s*(dollars|bucks)\b/gi) || [];
  return big.some((f) => !String(said).replace(/\s/g, "").toLowerCase().includes(f.replace(/\s/g, "").toLowerCase().replace(/^\$/, "")));
}
export function brokenRules(raw, said = "", voice = "") {
  const t = String(raw || ""), c = plain(t), out = [];
  if (c.length > REPLY_LIMIT) out.push("over_320");
  if ((t.match(/\?/g) || []).length > 1) out.push("more_than_one_question");
  if (/\p{Extended_Pictographic}/u.test(t)) out.push("emoji");
  if (HYPE.test(c) || (t.match(/!/g) || []).length > 1) out.push("hype");
  if (COUNTS.test(c)) out.push("counts_or_scores");
  if (statesFigures(c, said)) out.push("figures");
  if (speaksFor(c)) out.push("claims_to_be_or_speak_for_a_person");
  if (new RegExp(COMPANY, "i").test(t)) out.push("names_the_company");
  if (STOCK.test(c)) out.push("stock_phrase");
  if (GAP.test(c)) out.push("names_the_gap");
  if (said && echoesOpener(c, said)) out.push("echoes_opener");
  if (voice && copiesExample(c, voice)) out.push("copies_example");
  if (!c) out.push("empty");
  return out;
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

/* ---------- dates ---------- */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const shortDate = (iso) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}`;
export const longDate = (iso) => `${shortDate(iso)}, ${iso.slice(0, 4)}`;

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

/* ---------- Telegram ---------- */
// The Line talks on Telegram once a bot token is set (LINE_CHANNEL=sms forces texts). No carrier registration and no per-message fee.
// A message can go to exactly one chat: the owner's, paired with a one-time code and stored encrypted. Nothing is sent while LINE_DRY_RUN is not "0".
export const tgOn = (env) => !!(env && env.TELEGRAM_BOT_TOKEN) && env.LINE_CHANNEL !== "sms";
export const tgDry = (env) => env.LINE_DRY_RUN !== "0" || !env.TELEGRAM_BOT_TOKEN;
export async function telegramSend(env, chatId, body, fetchImpl = fetch) {
  if (tgDry(env)) return { ok: true, sid: null, dry: true };
  if (!chatId) return { ok: false, status: 403, blocked: true };
  try {
    const res = await fetchImpl(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: body, link_preview_options: { is_disabled: true } }),
    });
    if (!res.ok) return { ok: false, status: res.status };
    const j = await res.json().catch(() => ({}));
    return j && j.ok === false ? { ok: false, status: 400 } : { ok: true, sid: null };   // outgoing Telegram messages need no id: only incoming ones are de-duplicated
  } catch { return { ok: false, status: 0 }; }
}
export function sameSecret(a, b) {
  a = String(a || ""); b = String(b || "");
  if (!a || a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
// "/stop", "/help@MyBot" and the like become the plain keywords the texts already use.
export const tgCommand = (text) => { const m = String(text || "").trim().match(/^\/([a-z]+)(?:@\w+)?$/i); return m ? m[1].toUpperCase() : String(text || ""); };
