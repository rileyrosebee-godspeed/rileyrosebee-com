// The web thread and the shared message handler. Scratch databases, a stand-in model, no network. Usage: node tests/line/thread.test.mjs
import assert from "node:assert/strict";
import { handleMessage, handleInbound, WEB_DAILY_CAP, LATER } from "../../functions/lib/line-handler.js";
import { threadView, threadSend, ensureDaily, DAILY_AT } from "../../functions/lib/line-thread.js";
import { sampleThread } from "../../functions/lib/line-sample.js";
import { CRISIS_REPLY, FALLBACK_REPLY, DAILY_TEXT } from "../../functions/lib/line.js";
import { scratchDb, SEED } from "./d1.mjs";

let n = 0; const t = async (name, fn) => { try { await fn(); n++; console.log("PASS " + name); } catch (e) { process.exitCode = 1; console.log("FAIL " + name + "\n  " + (e.message || e).split("\n")[0]); } };
const ME = "+15555550100", ENV = { LINE_TO: ME, ANTHROPIC_API_KEY: "k" };
const fresh = () => { const db = scratchDb(SEED); db.raw.exec(`INSERT INTO goals (id,name,domain,bridge,due,tier,status,flag,progress,focus,notes,created_at,updated_at) VALUES ('g1','Do ten pull-ups','body',NULL,'2026-12-20',1,'live',0,40,0,'','x','x'),('g2','Finish the book draft','craft','wealth','2027-06-20',1,'live',0,10,0,'','x','x')`); return db; };
const rows = async (db, sql) => (await db.prepare(sql).all()).results;
const NOON = new Date("2026-12-09T19:00:00Z"), EARLY = new Date("2026-12-09T16:00:00Z");   // 12:00 and 09:00 Denver
const model = (obj) => async () => ({ ok: true, json: async () => ({ content: [{ text: JSON.stringify(obj) }], usage: { input_tokens: 100, output_tokens: 50 } }) });
const web = (db, body, o = {}) => handleMessage(o.env || ENV, db, { channel: "web", body }, { now: o.now || NOON, fetch: o.fetch, sleep: async () => {} });
const sms = (db, body, o = {}) => handleMessage(o.env || ENV, db, { channel: "sms", body, sid: "SM" + Math.random() }, { now: o.now || NOON, fetch: o.fetch, sleep: async () => {} });
const OK = { intent: "other", reply: "Scattered is information, not a verdict. What would make today feel like yours?", proposal: null, win: "", portrait: [], crisis: false };

await t("channel parity: the same message gets the same kind of reply, the same goal flow and the same Portrait on web and sms", async () => {
  for (const send of [web, sms]) {
    const db = fresh();
    const r = await send(db, "Feeling scattered today.", { fetch: model(OK) }); assert.equal(r.replies[0], OK.reply);
    const add = { intent: "new_goal", reply: "", proposal: { type: "add_goal", name: "Run a half marathon", domain: "body", bridge: null, due: "2027-06-01" }, win: "", portrait: [], crisis: false };
    const p = await send(db, "Add goal: half marathon by June.", { fetch: model(add) }); assert.equal(p.replies[0], "Got it: Run a half marathon, Vitality, due Jun 1, 2027. Reply YES to add it.");
    assert.equal((await rows(db, "SELECT * FROM goals WHERE name = 'Run a half marathon'")).length, 0);   // nothing changes without YES
    const y = await send(db, "YES"); assert.match(y.replies[0], /^Added to Vitality/);
    assert.equal((await rows(db, "SELECT * FROM goals WHERE name = 'Run a half marathon'")).length, 1);
    const u = await send(db, "UNDO"); assert.match(u.replies[0], /^Removed/);
    const learn = { ...OK, reply: "Noted.", portrait: [{ facet: "fills", text: "time outside" }] };
    await send(db, "Time outside fills me up.", { fetch: model(learn) }); assert.ok((await rows(db, "SELECT * FROM line_portrait")).some((r) => /outside/.test(r.text)));
  }
  const db = fresh(); await web(db, "hello there", { fetch: model(OK) }); await sms(db, "hello again", { fetch: model(OK) });
  const ch = (await rows(db, "SELECT DISTINCT channel FROM line_messages ORDER BY channel")).map((r) => r.channel); assert.deepEqual(ch, ["sms", "web"]);
  const th = await threadView(ENV, db, NOON); assert.ok(th.messages.filter((m) => m.from === "me").length === 2, "one conversation across both channels");
});

await t("the webhook door and the thread door end in the same handler", async () => {
  const db = fresh(); const r = await handleInbound(ENV, db, { MessageSid: "SMX", From: ME, Body: "hi" }, { now: NOON, fetch: model(OK) });
  assert.equal(r.replies[0], OK.reply); assert.equal((await rows(db, "SELECT channel FROM line_messages WHERE direction = 'in'"))[0].channel, "sms");
  const stranger = await handleInbound(ENV, db, { MessageSid: "SMY", From: "+15555550999", Body: "hi" }, { now: NOON, fetch: model(OK) }); assert.equal(stranger.ignored, "foreign");
});

await t("crisis path on the web: the 988 reply, no coaching, a 24 hour quiet, nothing stored", async () => {
  const db = fresh(); let called = 0; const spy = async () => { called++; return model(OK)(); };
  const r = await web(db, "I don't want to be here anymore.", { fetch: spy }); assert.equal(r.crisis, true); assert.equal(r.replies[0], CRISIS_REPLY); assert.equal(called, 0);
  assert.ok(/988/.test(CRISIS_REPLY));
  const quiet = (await rows(db, "SELECT value FROM line_config WHERE key = 'crisis_until'"))[0].value; assert.ok(Date.parse(quiet) - NOON.getTime() === 24 * 3600 * 1000);
  const th = await threadView(ENV, db, new Date(NOON.getTime() + 3600 * 1000)); assert.ok(th.messages.some((m) => m.text === CRISIS_REPLY)); assert.ok(!JSON.stringify(th).includes("want to be here"));
  assert.equal((await rows(db, "SELECT * FROM line_messages WHERE direction = 'in' AND body != ''")).length, 0);
  assert.equal(await ensureDaily(db, new Date(NOON.getTime() + 3600 * 1000)), null, "no daily text appears during the quiet");
  const modelCrisis = await web(fresh(), "Talk to me", { fetch: model({ ...OK, crisis: true }) }); assert.equal(modelCrisis.crisis, true);
});

await t("rule regeneration: a broken reply is written again once; a second broken reply becomes the shortest safe reply; both are logged, never shown", async () => {
  const db = fresh(); let calls = 0;
  const twice = async () => { calls++; return model(calls === 1 ? { ...OK, reply: "Great job, you're crushing it!!! 100% aligned, three days running." } : OK)(); };
  const a = await web(db, "I ran today", { fetch: twice }); assert.equal(calls, 2); assert.equal(a.replies[0], OK.reply);
  const v = await rows(db, "SELECT rule, attempt, action FROM line_violations"); assert.ok(v.length >= 3 && v.every((r) => r.attempt === 1 && r.action === "regenerated"), JSON.stringify(v));
  const rules = new Set(v.map((r) => r.rule)); for (const r of ["hype", "counts_or_scores", "figures"]) assert.ok(rules.has(r), r);
  const db2 = fresh(); const bad = await web(db2, "tell me", { fetch: model({ ...OK, reply: "Are you ok? Are you sure? Why? " + "x".repeat(400) }) }); assert.notEqual(bad.replies[0], FALLBACK_REPLY); assert.ok(bad.replies[0].length < 320);
  const v2 = await rows(db2, "SELECT attempt, action FROM line_violations"); assert.ok(v2.some((r) => r.attempt === 2 && r.action === "fallback"));
  const th = await threadView(ENV, db2, NOON); assert.ok(!/violation|rule|regenerat/i.test(JSON.stringify(th)), "violations never reach the thread");
  for (const [reply, rule] of [["Susanne would say you should rest.", "claims_to_be_or_speak_for_a_person"], ["Nice 😀 keep going", "emoji"], ["Day one of your streak.", "counts_or_scores"], ["You are on tier two.", "counts_or_scores"], ["That is a lot. Does it help? What next?", "more_than_one_question"]]) {
    const d = fresh(); await web(d, "hello", { fetch: model({ ...OK, reply }) }); assert.ok((await rows(d, "SELECT rule FROM line_violations")).some((r) => r.rule === rule), rule);
  }
});

await t("the daily time and 988 are allowed numbers; other numbers are not", async () => {
  const { brokenRules } = await import("../../functions/lib/line.js");
  assert.deepEqual(brokenRules("The daily text goes out at 11:11 Mountain Time and cannot change by text."), []);
  assert.deepEqual(brokenRules("Call or text 988 any time."), []);
  assert.ok(brokenRules("You did 3 things today.").includes("figures"));
  assert.deepEqual(brokenRules("You said 3 things.", "3 things done"), []);
});

await t("the daily cap: the 61st web message of a day gets the in-voice line and no model call; the next day starts fresh", async () => {
  const db = fresh(); let calls = 0; const f = async () => { calls++; return model(OK)(); };
  for (let i = 0; i < WEB_DAILY_CAP; i++) await web(db, "note " + i, { fetch: f });
  assert.equal(calls, WEB_DAILY_CAP);
  const over = await web(db, "one more", { fetch: f }); assert.equal(over.replies[0], LATER); assert.equal(LATER, "Let's pick this up tomorrow."); assert.equal(calls, WEB_DAILY_CAP);
  const tomorrow = await web(db, "fresh start", { fetch: f, now: new Date(NOON.getTime() + 24 * 3600 * 1000) }); assert.equal(tomorrow.replies[0], OK.reply);
  const u = await rows(db, "SELECT SUM(tokens_in) AS i, SUM(tokens_out) AS o FROM line_usage"); assert.ok(u[0].i > 0 && u[0].o > 0, "token usage is logged");
});

await t("the daily text: nothing new before 11:11 Mountain, today's text after, and one on demand", async () => {
  const db = fresh(); assert.equal(DAILY_AT, 671);
  let v = await threadView(ENV, db, EARLY); assert.equal(v.messages.length, 0);
  v = await threadView(ENV, db, NOON); assert.equal(v.messages.length, 1); assert.ok(v.messages[0].text.endsWith(DAILY_TEXT) && v.messages[0].text.length < DAILY_TEXT.length + 50); assert.equal(v.messages[0].from, "line");
  v = await threadView(ENV, db, NOON); assert.equal(v.messages.length, 1, "only once a day");
  const db2 = fresh(); await ensureDaily(db2, EARLY, { force: true }); assert.equal((await threadView(ENV, db2, EARLY)).messages.length, 1);
  const db3 = fresh(); await ensureDaily(db3, new Date("2026-12-09T18:10:00Z")); assert.equal((await rows(db3, "SELECT * FROM line_messages")).length, 0);   // 11:10
  await ensureDaily(db3, new Date("2026-12-09T18:11:00Z")); assert.equal((await rows(db3, "SELECT * FROM line_messages")).length, 1);                  // 11:11
  const db4 = fresh(); db4.raw.exec(`INSERT INTO line_messages (direction,kind,body,day,created_at,status,channel) VALUES ('out','daily','${DAILY_TEXT}','2026-12-09','2026-12-09T18:11:00Z','sent','sms')`);
  assert.equal((await threadView(ENV, db4, NOON)).messages.length, 1, "a text already sent today is the one shown, not a second");
  const db5 = fresh(); await threadView(ENV, db5, NOON); const sms5 = await sms(db5, "lighter, I ran before work", { fetch: model(OK) }); assert.ok(!sms5.replies[0].includes("ran before work") && sms5.replies[0].length < 120);   // the reply to today's text is the daily answer
});

await t("pending: leaving mid reply loses nothing; the reply is there on return; a stuck one lapses quietly", async () => {
  const db = fresh(); let release; const gate = new Promise((r) => { release = r; });
  const slow = async () => { await gate; return model(OK)(); };
  const work = web(db, "I am stuck", { fetch: slow });
  await new Promise((r) => setTimeout(r, 30));
  let v = await threadView(ENV, db, NOON); assert.equal(v.pending, true); assert.ok(v.messages.some((m) => m.from === "me" && m.text === "I am stuck"));
  release(); await work;
  v = await threadView(ENV, db, NOON); assert.equal(v.pending, false); assert.equal(v.messages.at(-1).text, OK.reply);
  const since = v.messages.at(-2).id; const part = await threadView(ENV, db, NOON, { since }); assert.equal(part.messages.length, 1);
  const stuck = fresh(); await stuck.prepare("INSERT INTO line_messages (direction, kind, body, day, created_at, status, channel) VALUES ('in','guide','hello','2026-12-09',?, 'ok','web')").bind(NOON.toISOString()).run();
  assert.equal((await threadView(ENV, stuck, new Date(NOON.getTime() + 20000))).pending, true); assert.equal((await threadView(ENV, stuck, new Date(NOON.getTime() + 120000))).pending, false);
});

await t("missing key: one calm answer, no crash, nothing written", async () => {
  const db = fresh(); const [c, j] = await threadSend({ LINE_TO: ME }, db, { text: "hello" }, NOON); assert.equal(c, 503); assert.equal(j.error, "unavailable");
  assert.equal((await rows(db, "SELECT * FROM line_messages WHERE direction = 'in'")).length, 0);
  const v = await threadView({ LINE_TO: ME }, db, NOON); assert.equal(v.available, false);
  const [c2] = await threadSend(ENV, db, { text: "   " }, NOON); assert.equal(c2, 400);
  const r = await web(db, "still here", { env: { LINE_TO: ME } }); assert.equal(typeof r.replies[0], "string");   // the core itself falls back, it does not throw
});

/* ---------- through the real router: who may use it ---------- */
const { onRequest } = await import("../../functions/api/[[path]].js");
const mkEnv = () => ({ DB: fresh(), DEMO_DB: scratchDb(SEED), GOALS_PASSWORD: "owner-pass-xyz", DEMO_PASSWORD: "demo-pass-xyz", SESSION_SECRET: "s".repeat(40), ANTHROPIC_API_KEY: "k", LINE_TO: ME });
const call = async (env, method, path, { cookie, body } = {}) => {
  const url = "https://example.test" + path, headers = { Origin: "https://example.test", "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) };
  const res = await onRequest({ request: new Request(url, { method, headers, body: body ? JSON.stringify(body) : undefined }), env, waitUntil: null });
  return { status: res.status, json: await res.json().catch(() => null), cookie: (res.headers.get("Set-Cookie") || "").split(";")[0] };
};
await t("owner only: logged out gets nothing, the demo gets only its invented thread, the owner gets the real one", async () => {
  const env = mkEnv(); env.DB.raw.exec(`INSERT INTO line_messages (direction,kind,body,day,created_at,status,channel) VALUES ('in','guide','a private thing I said','2026-12-09','2026-12-09T19:00:00Z','ok','web')`);
  for (const [m, p, b] of [["GET", "/api/line/thread"], ["POST", "/api/line/thread", { text: "hi" }], ["POST", "/api/line/thread/daily", {}], ["GET", "/api/line/portrait"]]) { const r = await call(env, m, p, { body: b }); assert.equal(r.status, 401, m + " " + p); }
  const demo = await call(env, "POST", "/api/login", { body: { password: "demo-pass-xyz" } }); assert.equal(demo.status, 200);
  const g = await call(env, "GET", "/api/line/thread", { cookie: demo.cookie }); assert.equal(g.status, 200); assert.equal(g.json.sample, true); assert.ok(!JSON.stringify(g.json).includes("private thing")); assert.ok(g.json.messages.length >= 10);
  assert.ok(!/susanne|brett|lightyear|streak|tier|score/i.test(JSON.stringify(g.json)), "the demo thread names no one and counts nothing");
  for (const [m, p, b] of [["POST", "/api/line/thread", { text: "hi" }], ["POST", "/api/line/thread/daily", {}], ["GET", "/api/line/portrait"]]) { const r = await call(env, m, p, { cookie: demo.cookie, body: b }); assert.equal(r.status, 403, "demo " + m + " " + p); }
  assert.equal((await rows(env.DB, "SELECT * FROM line_messages WHERE direction = 'in'")).length, 1, "the demo wrote nothing to the owner database");
  const owner = await call(env, "POST", "/api/login", { body: { password: "owner-pass-xyz" } });
  const og = await call(env, "GET", "/api/line/thread", { cookie: owner.cookie }); assert.equal(og.status, 200); assert.ok(JSON.stringify(og.json).includes("private thing"));
  assert.equal((await call(env, "POST", "/api/line/thread/daily", { cookie: owner.cookie, body: {} })).status, 200);
  const noKey = { ...env, ANTHROPIC_API_KEY: "" }; const nk = await call(noKey, "POST", "/api/line/thread", { cookie: owner.cookie, body: { text: "hi" } }); assert.equal(nk.status, 503);
});

await t("the demo sample is read only and invented", () => {
  const s = sampleThread("2026-12-09"); assert.equal(s.sample, true); assert.equal(s.available, false);
  assert.deepEqual([...new Set(s.messages.map((m) => m.day))], ["2026-12-07", "2026-12-08", "2026-12-09"]);
});
console.log(`thread tests done: ${n} passed${process.exitCode ? ", some FAILED" : ""}`);
