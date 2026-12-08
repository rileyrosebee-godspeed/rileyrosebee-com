// The Portrait: what the Line learns about one person, slowly, from what they actually say. Pure logic plus a thin store.
// Rules: only what was stated (confidence is always "said"); nothing inferred; nothing sensitive is stored; the person can see, edit and erase all of it.
import { plain, clip } from "./line.js";

export const FACETS = [
  { id: "becoming", label: "Who I am becoming", ask: "When you picture the you a few years from now, what is that person like?" },
  { id: "matters", label: "What matters and why", ask: "What is the feeling you are really after, underneath your goals?" },
  { id: "aligned", label: "What alignment feels like", ask: "How do you know when you are in flow, and what does drifting feel like?" },
  { id: "pulls", label: "What pulls me off", ask: "When you drift, what usually pulls you there?" },
  { id: "fills", label: "What fills me up", ask: "What people, places or routines fill you back up?" },
  { id: "speak", label: "How to speak to me", ask: "How do you like to be spoken to: gentle or direct, short or longer?" },
  { id: "corner", label: "Who is in my corner", ask: "Who are the people you lean on when it gets hard?" },
  { id: "rhythm", label: "My rhythm", ask: "What does a typical day look like, and which days are hardest?" },
  { id: "wins", label: "Wins and turning points", ask: "What is a moment you are proud of, the kind that reminds you who you are?" },
  { id: "wantline", label: "What I want from the Line", ask: "What would a good day with this Line look like for you?" },
  { id: "words", label: "Names and words that matter", ask: "Is there a name, place or word that carries special meaning that I should use right?" },
  { id: "commitment", label: "What I said I would do", ask: null },   // a small commitment he made or accepted; followed up once, then dropped
];
export const FACET_IDS = FACETS.map((f) => f.id);
export const FACET_LABEL = Object.fromEntries(FACETS.map((f) => [f.id, f.label]));
export const COMMIT = "commitment";
const ASK_ORDER = ["wantline", "aligned", "pulls", "speak", "fills", "matters", "corner", "wins", "becoming", "rhythm", "words"];

// Never stored, never asked about: health conditions, trauma, abuse, self-harm, immigration or legal status, private relationship detail, money figures.
const SENSITIVE = [
  /\b(diagnos\w*|bipolar|schizo\w*|depress(ed|ion)|anxiety disorder|adhd|ptsd|ocd|eating disorder|anorex\w*|bulimi\w*|cancer|hiv|medicat\w*|prescri\w*|therap(y|ist)|rehab|relapse|addict\w*)\b/i,
  /\b(abus(e|ed|ive)|assault\w*|rape\w*|molest\w*|trauma\w*|violen(t|ce)|neglect\w*)\b/i,
  /\b(suicid\w*|self[- ]?harm\w*|kill my ?self|hurt my ?self|end my life|want to die)\b/i,
  /\b(immigra\w*|visa|green card|undocumented|asylum|deport\w*|citizenship status|arrest\w*|convict\w*|felony|lawsuit|custody|restraining order|probation|parole)\b/i,
  /(\$\s?\d[\d,.]*\s?[kKmMbB]?\b|\b\d[\d,.]*\s?(dollars|usd|k a month|\/month)\b|\bsalary of\b|\bnet worth\b|\bdebt of\b)/i,
  /\b(affair|cheat(ed|ing)|divorce|miscarriage|abortion|pregnan\w*|sex\w*)\b/i,
];
export const isSensitive = (t) => SENSITIVE.some((r) => r.test(String(t || "")));

const STOP = new Set("the a an and or but if of to in on at for with my me i am is are was be been it its that this so as by from not no do does did have has had you your we they he she them our their".split(" "));
const words = (s) => String(s || "").toLowerCase().normalize("NFKC").replace(/[^a-z0-9' ]+/g, " ").split(/\s+/).filter((w) => w && !STOP.has(w));

// A fact counts only if it is grounded in what was said: most of its meaningful words must appear in the message.
export function grounded(text, message) {
  const w = words(text); if (!w.length) return false;
  const m = new Set(words(message));
  return w.filter((x) => m.has(x)).length / w.length >= 0.7;
}

// Keep only well-formed, stated, non-sensitive facts. Anything else is dropped without a trace.
export function validateFacts(raw, message) {
  const out = [], seen = new Set();
  for (const f of Array.isArray(raw) ? raw : []) {
    if (!f || typeof f !== "object" || !FACET_IDS.includes(f.facet)) continue;
    const text = plain(f.text).replace(/\s+/g, " ").slice(0, 240).trim();
    if (text.length < 3 || isSensitive(text) || isSensitive(message) || !grounded(text, message)) continue;
    const k = f.facet + "|" + text.toLowerCase(); if (seen.has(k)) continue; seen.add(k);
    out.push({ facet: f.facet, text });
  }
  return out.slice(0, 4);
}

// The stub path (no model key): conservative patterns over the person's own sentence. Only literal statements; never a guess.
const PATTERNS = [
  ["pulls", /\b(what pulls me off|i get pulled off|i drift when|i get derailed (by|when)|i lose (it|focus) when)\b[^.!?]*/i],
  ["fills", /\b(what fills me up|fills me up|recharges me|restores me|i feel (full|restored|recharged) (when|after))\b[^.!?]*/i],
  ["aligned", /\b(i feel (aligned|in flow|lighter|proud|at ease) when|when i'?m (in flow|aligned) i feel|drifting feels like|aligned feels like)\b[^.!?]*/i],
  ["speak", /\b(talk to me|speak to me|be (gentle|direct|short|brief|blunt) with me|keep it (short|brief)|don'?t (push|nag|lecture) me|never say)\b[^.!?]*/i],
  ["corner", /\b(i lean on|i can always call|in my corner|my (sister|brother|mom|dad|mother|father|friend|partner|coach|mentor)\b[^.!?]{0,40}\b(helps|supports|gets me))\b[^.!?]*/i],
  ["rhythm", /\b(i wake up at|i go to bed at|i work (nights|mornings|weekends)|my (hardest|worst) (day|days) (is|are))\b[^.!?]*/i],
  ["wins", /\b(i'?m (really )?proud (of|that)|my proudest|a turning point (was|for me))\b[^.!?]*/i],
  ["wantline", /\b(a good day with (you|this)|i want you to|what i want from (you|this))\b[^.!?]*/i],
  ["matters", /\b(what matters (most )?to me is|i care (most )?about|i really want to feel)\b[^.!?]*/i],
  ["becoming", /\b(the (me|person) i'?m becoming|my future self (is|will be)|in (five|5|ten|10) years i('ll| will) be)\b[^.!?]*/i],
];
export function heuristicExtract(message) {
  const m = String(message || ""), out = [];
  for (const [facet, re] of PATTERNS) { const hit = re.exec(m); if (hit) out.push({ facet, text: hit[0] }); }
  return validateFacts(out, m);
}

/* ---------- the daily answer: words first, a tag only to pick a tone ---------- */
const DRIFT = /\b(drift\w*|scatter\w*|off|tight|heavy|stuck|tired|lost|behind|overwhelm\w*|flat|meh|rough|hard|not today|nope)\b/i;
const ALIGN = /\b(aligned|light\w*|proud|good|great|strong|clear|flow\w*|on track|steady|calm|happy|full|energi[sz]ed|focused|yes)\b/i;
export function tagAnswer(text) {
  const t = String(text || "").trim();
  const d = /^([123])\b/.exec(t);   // a number is accepted if they offer it; it is never asked for
  if (d) return d[1] === "3" ? "aligned" : d[1] === "1" ? "drifting" : "unsure";
  const dr = DRIFT.test(t), al = ALIGN.test(t);
  return dr && !al ? "drifting" : al && !dr ? "aligned" : "unsure";
}
export const answerWords = (text) => plain(String(text || "").replace(/^[123]\b[\s.,:;)\-]*/, "")).slice(0, 300);

/* ---------- tone: what the person asked for ---------- */
export function toneOf(items) {
  const s = items.filter((i) => i.facet === "speak").map((i) => i.text.toLowerCase()).join(" ");
  const has = (r) => r.test(s);
  return {
    short: has(/\b(short|brief|few words|keep it (short|brief)|concise)\b/), longer: has(/\b(longer|more detail|in depth|talk it through)\b/),
    gentle: has(/\b(gentle|soft|kind|easy)\b/), direct: has(/\b(direct|blunt|straight|honest with me|no fluff)\b/),
    humor: has(/\b(humou?r|funny|playful|joke)\b/), calm: has(/\b(calm|quiet|steady)\b/),
    noPush: has(/\b(don'?t push|no pushing|never push|don'?t nag|don'?t lecture)\b/),
    never: items.filter((i) => i.facet === "speak" && /\bnever say\b/i.test(i.text)).map((i) => i.text),
  };
}
export function toneGuidance(items) {
  const t = toneOf(items), g = [];
  if (t.short) g.push("Keep every reply very short, two sentences at most.");
  if (t.longer && !t.short) g.push("They like a little more detail; up to four sentences is fine.");
  if (t.gentle) g.push("Speak gently."); if (t.direct) g.push("Be direct and plain; skip cushioning.");
  if (t.humor) g.push("A light touch of humor is welcome."); if (t.calm) g.push("Keep the tone calm and unhurried.");
  if (t.noPush) g.push("Do not push, nag or lecture.");
  for (const n of t.never) g.push("They asked: " + n);
  return g.join(" ");
}
export const maxLenFor = (items, dflt = 480) => (toneOf(items).short ? 240 : dflt);

/* ---------- what the model sees ---------- */
export const PORTRAIT_CAP = 15;
// At most PORTRAIT_CAP facts, ranked in plain code: words shared with the message count most, then recency. Open commitments are in the data card, not here.
export function rankFacts(items, message = "", cap = PORTRAIT_CAP) {
  const m = new Set(words(message)), live = items.filter((i) => i.facet !== COMMIT);
  return live.map((i, k) => ({ i, score: words(i.text).filter((w) => m.has(w)).length * 3 + k / Math.max(1, live.length) })).sort((a, b) => b.score - a.score).slice(0, cap).map((x) => x.i);
}
export function portraitCard(items, message = "") {
  const keep = rankFacts(items, message);
  if (!keep.length) return "The Portrait is empty. You know nothing about this person beyond their goals. Do not claim to remember anything else.";
  const by = {}; for (const i of keep) (by[i.facet] ||= []).push(i.text);
  return "The Portrait: only what they have told you, in their words. Use it. Never claim to remember anything that is not listed here.\n" + FACETS.filter((f) => by[f.id]).map((f) => `${f.label}: ${by[f.id].join(" / ")}`).join("\n");
}

/* ---------- onboarding: one gentle question at a time, first week only ---------- */
export const ONBOARD_DAYS = 7, REST_DAYS = 7;
const dayDiff = (a, b) => Math.round((Date.parse(a + "T00:00:00Z") - Date.parse(b + "T00:00:00Z")) / 86400000);
export function nextQuestion({ items, asked, today, start }) {
  if (!start || dayDiff(today, start) >= ONBOARD_DAYS || dayDiff(today, start) < 0) return null;
  if (asked.some((a) => a.asked_day === today)) return null;   // at most one a day
  const have = new Set(items.map((i) => i.facet));
  for (const id of ASK_ORDER) {
    if (have.has(id)) continue;
    const a = asked.find((x) => x.facet === id);
    if (a && (a.answered || dayDiff(today, a.asked_day) < REST_DAYS)) continue;   // an ignored question rests for a week
    return { facet: id, text: FACETS.find((f) => f.id === id).ask };
  }
  return null;
}

/* ---------- the store: D1 in production, any object with the same shape in tests ---------- */
const now = (d) => (d || new Date()).toISOString();
export function d1Store(db) {
  return {
    list: async () => (await db.prepare("SELECT id, facet, text, source, confidence, created_at, followed_up, ask FROM line_portrait ORDER BY facet, id").all()).results,
    add: async (facet, text, at) => { const r = await db.prepare("INSERT INTO line_portrait (facet, text, created_at, updated_at) VALUES (?, ?, ?, ?)").bind(facet, text, now(at), now(at)).run(); return r.meta.last_row_id; },
    update: async (id, text, at) => (await db.prepare("UPDATE line_portrait SET text = ?, ask = NULL, updated_at = ? WHERE id = ?").bind(text, now(at), id).run()).meta.changes,
    remove: async (id) => (await db.prepare("DELETE FROM line_portrait WHERE id = ?").bind(id).run()).meta.changes,
    clear: async () => { await db.prepare("DELETE FROM line_portrait").run(); await db.prepare("DELETE FROM line_asked").run(); await db.prepare("DELETE FROM line_config WHERE key = 'portrait_start'").run(); },
    addCommitment: async (text, ask, at) => { const r = await db.prepare("INSERT INTO line_portrait (facet, text, ask, created_at, updated_at) VALUES ('commitment', ?, ?, ?, ?)").bind(text, ask, now(at), now(at)).run(); return r.meta.last_row_id; },
    markFollowed: async (id, day) => { await db.prepare("UPDATE line_portrait SET followed_up = ? WHERE id = ?").bind(day, id).run(); },
    asked: async () => (await db.prepare("SELECT facet, asked_day, answered FROM line_asked").all()).results,
    markAsked: async (facet, day) => { await db.prepare("INSERT INTO line_asked (facet, asked_day, answered) VALUES (?, ?, 0) ON CONFLICT(facet) DO UPDATE SET asked_day = excluded.asked_day, answered = 0").bind(facet, day).run(); },
    markAnswered: async (facet) => { await db.prepare("UPDATE line_asked SET answered = 1 WHERE facet = ?").bind(facet).run(); },
    start: async (day) => { const r = await db.prepare("SELECT value FROM line_config WHERE key = 'portrait_start'").first(); if (r) return r.value; await db.prepare("INSERT INTO line_config (key, value) VALUES ('portrait_start', ?)").bind(day).run(); return day; },
  };
}

// Write only validated, new facts. Returns what was added.
export async function learn(store, facts, at) {
  const have = new Set((await store.list()).map((i) => i.facet + "|" + i.text.toLowerCase())), added = [];
  for (const f of facts) { const k = f.facet + "|" + f.text.toLowerCase(); if (have.has(k)) continue; have.add(k); await store.add(f.facet, f.text, at); added.push(f); }
  return added;
}
export async function editFact(store, id, text, at) {
  const t = plain(text).replace(/\s+/g, " ").slice(0, 240).trim();
  if (t.length < 3) return [400, { error: "Write a sentence first." }];
  if (isSensitive(t)) return [400, { error: "That is better kept out of here." }];
  return (await store.update(Number(id), t, at)) ? [200, { ok: true }] : [404, { error: "Not found." }];
}
export async function removeFact(store, id) { return (await store.remove(Number(id))) ? [200, { ok: true }] : [404, { error: "Not found." }]; }
export async function forgetAll(store, body) { if (!body || body.confirm !== true) return [400, { error: "Confirm first." }]; await store.clear(); return [200, { ok: true }]; }
export async function portraitView(store) {
  const items = await store.list();
  return { items: items.map((i) => ({ id: i.id, facet: i.facet, label: FACET_LABEL[i.facet] || i.facet, text: i.text, ...(i.facet === COMMIT ? { day: String(i.created_at || "").slice(0, 10) } : {}) })), order: FACETS.map((f) => ({ id: f.id, label: f.label })) };
}
export const clipTo = clip;

/* ---------- commitments: something small he said he would do, or accepted. Followed up once, lightly, then dropped ---------- */
// context is what he said plus the Line's last message, so an accepted suggestion ("ok, will do") is grounded in what was suggested.
export function validateCommitment(c, context) {
  if (!c || typeof c !== "object") return null;
  const text = plain(c.text).replace(/\s+/g, " ").trim().slice(0, 120);
  if (text.split(" ").length < 2 || text.length < 6 || isSensitive(text) || !grounded(text, context)) return null;
  let ask = plain(c.ask).replace(/\s+/g, " ").trim();
  if (!ask || ask.split(" ").length > 8 || ask.length > 70 || !/\?$/.test(ask) || ask.includes("\n")) ask = null;
  return { text, ask };
}
export async function saveCommitment(store, c, context, at) {
  const v = validateCommitment(c, context); if (!v) return null;
  const open = (await store.list()).filter((i) => i.facet === COMMIT && !i.followed_up);
  if (open.some((i) => i.text.toLowerCase() === v.text.toLowerCase()) || open.length >= 5) return null;
  return store.addCommitment(v.text, v.ask, at);
}
// The oldest commitment made on an earlier day and not yet followed up. Followed up exactly once: the caller marks it.
export async function dueCommitment(store, today) {
  return (await store.list()).find((i) => i.facet === COMMIT && !i.followed_up && String(i.created_at).slice(0, 10) < today) || null;
}

/* ---------- the reply to the daily answer: short, in the Line's own words, never his repeated back, never a score ---------- */
const pick = (list, seed) => list[[...String(seed || "")].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7) % list.length];
export function reflectAnswer({ words: w, tag, items = [], question = null }) {
  const tone = toneOf(items), win = items.find((i) => i.facet === "wins"), fills = items.find((i) => i.facet === "fills");
  const quoteOf = (t, max) => { const n = plain(t).replace(/["\n]/g, " ").trim(); return n.length <= max ? n : n.slice(0, max).replace(/\s+\S*$/, ""); };
  let s;
  if (tag === "aligned") s = pick(["Good. Make the most of that today.", "Glad to hear it. Carry that into one thing today.", "Nice. Use it on something that matters to you."], w) + (win && !tone.short ? " That is the person who " + quoteOf(win.text.replace(/^i('m| am)? /i, ""), 60) + "." : "");
  else if (tag === "drifting") s = pick(["Okay. Thanks for telling me straight.", "Got it. Some days run like that.", "Noted. No pressure from me today."], w) + (fills && !tone.short ? ` Maybe a little ${quoteOf(fills.text.replace(/^(what fills me up is|fills me up)\s*/i, ""), 40)} today?` : "");
  else s = pick(["Thanks for telling me.", "Got it. Thanks for the honest answer.", "Okay. Thanks for checking in."], w);
  const out = clip(plain(s), maxLenFor(items, 240));
  return question && tag !== "drifting" ? clip(plain(out + " " + question), maxLenFor(items, 300)) : out;   // a hard day gets no quiz
}
