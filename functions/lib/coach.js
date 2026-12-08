// Pure helpers for the guide: retrieval and source labels. No data, no secrets.
// Not a route: it exports nothing named onRequest.

export const STOP = new Set("a an and are as at be but by for from has have he her him his i if in into is it its me my of on or our she so than that the their them then there they this to us was we were what when which who will with you your am do does did not no yes can could should would just about say said tell mean means".split(" "));

function stem(w) {
  if (w.length > 4 && w.endsWith("ies")) return w.slice(0, -3) + "y";
  if (w.length > 5 && w.endsWith("ing")) return w.slice(0, -3);
  if (w.length > 4 && w.endsWith("ed")) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}
export function terms(s) {
  return String(s || "").toLowerCase().replace(/'s\b/g, "").replace(/[^a-z0-9\s]/g, " ").split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w)).map(stem);
}

const BOOST = { 2: 1.5, 1: 1.25, 0: 1 };
const STARTER = /^00_starter/;

// chunks: [{id, source, authority, text}]. The first line of text is "Title > Heading".
export function retrieve(chunks, queryText, limit = 6) {
  const q = [...new Set(terms(queryText))];
  if (!q.length) return [];
  const richer = chunks.some((c) => !STARTER.test(c.source));
  const pool = richer ? chunks.filter((c) => !STARTER.test(c.source)) : chunks;
  const df = {};
  const docs = pool.map((c) => {
    const nl = c.text.indexOf("\n");
    const head = terms(nl > 0 ? c.text.slice(0, nl) : ""), body = terms(c.text);
    const tf = {};
    for (const w of body) tf[w] = (tf[w] || 0) + 1;
    for (const w of head) tf[w] = (tf[w] || 0) + 3;
    for (const w of Object.keys(tf)) df[w] = (df[w] || 0) + 1;
    return { c, tf, len: body.length };
  });
  const N = docs.length || 1;
  const scored = docs.map(({ c, tf, len }) => {
    let score = 0;
    for (const t of q) if (tf[t]) score += (1 + Math.log(tf[t])) * (1 + Math.log(1 + N / df[t]) / 2);
    score = score / Math.sqrt(Math.max(len, 80) / 120);
    return { c, score: score * (BOOST[c.authority] ?? 1) };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((x) => ({ ...x.c, score: Number(x.score.toFixed(3)) }));
}

export const AUTH_LABEL = { 2: "founder provided", 1: "official public", 0: "third party or inferred" };

// Titles and labels only. Never excerpt text.
export function describeSources(ids, titles) {
  const seen = new Set(), out = [];
  for (const id of ids) {
    const file = String(id).split("#")[0];
    if (seen.has(file)) continue;
    seen.add(file);
    const t = titles[file];
    if (t) out.push({ title: t.title, label: AUTH_LABEL[t.authority] ?? "" });
  }
  return out;
}

// Model settings shared by the Goals Guide and the Line. These models write short thinking blocks that count against max_tokens and can cut a reply off,
// so thinking is turned off ("between_tools" is how this model family says so) and the limit is 800.
export const REPLY_TOKENS = 800;
export function modelParams(env) {
  const model = env.COACH_MODEL || "claude-sonnet-5-5";
  return { model, max_tokens: REPLY_TOKENS, ...(/^claude-(sonnet|opus|haiku|fable)-5/.test(model) ? { thinking: { type: "between_tools" } } : {}) };
}
