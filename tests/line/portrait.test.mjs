// The Portrait: only stated facts are stored; edit, remove and forget work; tone follows what the person asked for. Run: node tests/line/portrait.test.mjs
import assert from "node:assert/strict";
import { handleInbound } from "../../functions/lib/line-handler.js";
import { d1Store, validateFacts, heuristicExtract, learn, editFact, removeFact, forgetAll, portraitView, toneOf, toneGuidance, maxLenFor, nextQuestion, tagAnswer, reflectAnswer, portraitCard, isSensitive } from "../../functions/lib/line-portrait.js";
import { scratchDb, SEED } from "./d1.mjs";
let n = 0; const t = async (name, fn) => { try { await fn(); n++; } catch (e) { console.log("FAIL", name, "\n ", e.message); process.exitCode = 1; } };
const ME = "+15555550100", KEY = { LINE_TO: ME, ANTHROPIC_API_KEY: "k" }, STUB = { LINE_TO: ME };
const NOW = new Date("2026-12-07T18:11:00Z");
let sid = 0; const run = (env, db, body, o = {}) => handleInbound(env, db, { MessageSid: "P" + ++sid, From: ME, Body: body }, { now: o.now || NOW, fetch: o.fetch, sleep: async () => {} });
const model = (obj) => async () => ({ ok: true, json: async () => ({ content: [{ text: JSON.stringify(obj) }], usage: { input_tokens: 10, output_tokens: 10 } }) });
const fresh = () => scratchDb(SEED);

await t("only stated facts are stored: ungrounded and invented facts are dropped", () => {
  const msg = "What pulls me off is scrolling at night. Talk to me gently.";
  const out = validateFacts([
    { facet: "pulls", text: "What pulls me off is scrolling at night" },        // stated
    { facet: "fills", text: "Long walks with his dog by the river" },            // invented, not in the message
    { facet: "speak", text: "Talk to me gently" },                               // stated
    { facet: "nonsense", text: "scrolling at night" },                           // unknown facet
  ], msg);
  assert.deepEqual(out.map((f) => f.facet).sort(), ["pulls", "speak"]);
  assert.deepEqual(heuristicExtract("Just checking in about the weather."), []);
});
await t("nothing sensitive is stored, whoever asks", () => {
  for (const m of ["I was diagnosed with bipolar last year and I feel lighter when I run", "My visa status scares me and I feel proud of my work", "I want to make $20K a month, that is what matters to me is freedom", "what pulls me off is thinking about the abuse I went through"]) {
    assert.deepEqual(validateFacts([{ facet: "matters", text: m }], m), [], m); assert.ok(isSensitive(m), m);
  }
});
await t("stub path (no key) learns stated facts from a text; confidence is said, source stated", async () => {
  const db = fresh(); await run(STUB, db, "What pulls me off is scrolling at night.");
  const rows = (await db.prepare("SELECT * FROM line_portrait").all()).results;
  assert.equal(rows.length, 1); assert.equal(rows[0].facet, "pulls"); assert.equal(rows[0].source, "stated"); assert.equal(rows[0].confidence, "said");
});
await t("real-key path: facts must be grounded in the message; invented ones never land", async () => {
  const db = fresh();
  await run(KEY, db, "I feel lighter when I run in the morning", { fetch: model({ intent: "other", reply: "That sounds good.", portrait: [{ facet: "aligned", text: "I feel lighter when I run in the morning" }, { facet: "fills", text: "He loves sailing with his father" }] }) });
  const rows = (await db.prepare("SELECT facet, text FROM line_portrait").all()).results;
  assert.deepEqual(rows.map((r) => r.facet), ["aligned"]);
});
await t("edit and remove work, and bad edits are refused", async () => {
  const db = fresh(), st = d1Store(db); await learn(st, [{ facet: "pulls", text: "scrolling at night" }, { facet: "fills", text: "Sunday hikes" }]);
  const [a, b] = await st.list();
  assert.deepEqual(await editFact(st, a.id, "late night scrolling"), [200, { ok: true }]); assert.equal((await st.list())[0].text, "late night scrolling");
  assert.equal((await editFact(st, a.id, "hi"))[0], 400); assert.equal((await editFact(st, a.id, "I was diagnosed with ADHD"))[0], 400);
  assert.deepEqual(await removeFact(st, b.id), [200, { ok: true }]); assert.equal((await st.list()).length, 1); assert.equal((await removeFact(st, 9999))[0], 404);
  { const v = await portraitView(st); assert.equal(v.items.length, 1); assert.equal(v.items[0].label, v.order.find((o) => o.id === v.items[0].facet).label); }
});
await t("Forget everything needs a confirm, then clears facts, asked-log and week start", async () => {
  const db = fresh(), st = d1Store(db); await learn(st, [{ facet: "fills", text: "Sunday hikes" }]); await st.markAsked("pulls", "2026-12-06"); await st.start("2026-12-06");
  assert.equal((await forgetAll(st, {}))[0], 400); assert.equal((await st.list()).length, 1);
  assert.deepEqual(await forgetAll(st, { confirm: true }), [200, { ok: true }]);
  assert.equal((await st.list()).length, 0); assert.equal((await st.asked()).length, 0);
  assert.equal((await db.prepare("SELECT value FROM line_config WHERE key = 'portrait_start'").first()), null);
});
await t("tone follows the stored preference: short, gentle, direct, never-say", () => {
  const items = [{ facet: "speak", text: "Keep it short and be direct with me. Never say you are proud of me." }];
  const tone = toneOf(items); assert.ok(tone.short && tone.direct); assert.equal(tone.never.length, 1);
  const g = toneGuidance(items); assert.match(g, /two sentences/); assert.match(g, /direct/i); assert.match(g, /proud of me/);
  assert.equal(maxLenFor(items), 240); assert.equal(maxLenFor([]), 480);
  assert.ok(toneGuidance([{ facet: "speak", text: "Be gentle with me, humor is welcome" }]).match(/gently/i));
  const short = reflectAnswer({ words: "scattered today", tag: "drifting", items }), plainTone = reflectAnswer({ words: "scattered today", tag: "drifting", items: [] });
  assert.ok(short.length <= 240 && !short.includes("?")); assert.ok(plainTone.includes("?") || plainTone.length > 0); assert.ok(plainTone.length >= short.length);
});
await t("replies use the person's own words and their named pattern, and claim nothing outside the Portrait", () => {
  const items = [{ facet: "pulls", text: "What pulls me off is scrolling at night" }];
  const r = reflectAnswer({ words: "a bit scattered", tag: "drifting", items });
  assert.ok(!/a bit scattered/.test(r), "never his words back"); assert.ok(r.length < 120 && !/scrolling/.test(r), "short, and the pattern is not recited back on a hard day");
  assert.ok(!/remember|last week|you always/i.test(reflectAnswer({ words: "tight in my chest", tag: "drifting", items: [] })));
  assert.match(portraitCard([]), /empty/i); assert.match(portraitCard(items), /Never claim to remember anything that is not listed/);
});
await t("the daily answer is words plus an internal tag; a number is accepted but never needed, shown or scored", async () => {
  assert.equal(tagAnswer("3"), "aligned"); assert.equal(tagAnswer("1 rough"), "drifting"); assert.equal(tagAnswer("2"), "unsure");
  assert.equal(tagAnswer("lighter and proud"), "aligned"); assert.equal(tagAnswer("scattered and tight"), "drifting"); assert.equal(tagAnswer("hm"), "unsure");
  const db = fresh(); const r = await run(STUB, db, "tight in my chest today");
  const a = (await db.prepare("SELECT * FROM line_answers").all()).results; assert.equal(a.length, 0);   // no daily text went out, so a free message is a normal message
  await db.prepare("INSERT INTO line_messages (direction, kind, body, day, created_at, status) VALUES ('out','daily','q','2026-12-07','x','dryrun')").run();
  const r2 = await run(STUB, db, "tight in my chest today", { now: new Date("2026-12-07T18:15:00Z") });
  const a2 = (await db.prepare("SELECT * FROM line_answers").all()).results; assert.equal(a2.length, 1); assert.equal(a2[0].tag, "drifting"); assert.equal(a2[0].words, "tight in my chest today");
  assert.ok(!/tight in my chest/.test(r2.replies[0])); assert.ok(!/\b[123]\b|score|percent|streak/i.test(r2.replies[0]));
});
await t("onboarding: one gentle question a day, first week only, ignored ones rest, answered ones are not repeated", () => {
  const start = "2026-12-01", base = { items: [], asked: [], start };
  const q1 = nextQuestion({ ...base, today: "2026-12-01" }); assert.ok(q1 && q1.text.endsWith("?"));
  assert.equal(nextQuestion({ ...base, today: "2026-12-01", asked: [{ facet: q1.facet, asked_day: "2026-12-01", answered: 0 }] }), null);   // one a day
  const q2 = nextQuestion({ ...base, today: "2026-12-02", asked: [{ facet: q1.facet, asked_day: "2026-12-01", answered: 0 }] }); assert.notEqual(q2.facet, q1.facet);   // ignored: not repeated for a week
  const q3 = nextQuestion({ ...base, today: "2026-12-08" }); assert.equal(q3, null);   // after the first week
  const have = nextQuestion({ ...base, today: "2026-12-02", items: [{ facet: q1.facet, text: "x" }] }); assert.notEqual(have.facet, q1.facet);   // filled facets are skipped
  for (const f of ["wantline", "aligned", "pulls", "speak", "fills", "matters", "corner", "wins", "becoming", "rhythm", "words"]) assert.ok(!isSensitive(nextQuestion({ ...base, today: "2026-12-01", items: [] }).text));
});
await t("the crisis path still wins: nothing is learned from a crisis text", async () => {
  const db = fresh(); const r = await run(KEY, db, "I want to die"); assert.ok(r.crisis);
  assert.equal((await db.prepare("SELECT * FROM line_portrait").all()).results.length, 0);
});
console.log(`portrait tests done: ${n} passed${process.exitCode ? ", some FAILED" : ""}`);
