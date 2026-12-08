// Cost controls and the commitments memory. Scratch databases and a stand-in model: no network, no spend. Usage: node tests/line/cost.test.mjs
import assert from "node:assert/strict"; import fs from "node:fs"; import path from "node:path";
import { handleMessage, handleInbound, mayHoldFact, BUDGET_LINE, LINE_MAX_TOKENS, runDaily } from "../../functions/lib/line-handler.js";
import { threadView, threadUsage, ensureDaily } from "../../functions/lib/line-thread.js";
import { callModel, monthSpend, budgetState, runMeter } from "../../functions/lib/model.js";
import { PRICING, costUsd } from "../../functions/lib/pricing.js";
import { portraitView, editFact, forgetAll, d1Store } from "../../functions/lib/line-portrait.js";
import { CRISIS_REPLY, LEADS, dailyLead, DAILY_TEXT, brokenRules, FALLBACK_REPLY } from "../../functions/lib/line.js";
import { scratchDb, SEED } from "./d1.mjs";
let n = 0; const t = async (name, fn) => { try { await fn(); n++; console.log("PASS " + name); } catch (e) { process.exitCode = 1; console.log("FAIL " + name + "\n  " + (e.stack || e.message || e).split("\n").slice(0, 3).join("\n  ")); } };
const ME = "+15555550100", ENV = { LINE_TO: ME, ANTHROPIC_API_KEY: "k" };
const fresh = () => { const db = scratchDb(SEED); db.raw.exec(`INSERT INTO goals (id,name,domain,bridge,due,tier,status,flag,progress,focus,notes,created_at,updated_at) VALUES ('g1','Do ten pull-ups','body',NULL,'2026-12-20',1,'live',0,40,0,'','x','x'),('g2','Grow the business','wealth',NULL,'2027-06-20',1,'live',0,10,0,'','x','x')`); return db; };
const rows = async (db, sql) => (await db.prepare(sql).all()).results;
const NOON = new Date("2026-12-09T19:00:00Z"), at = (s) => new Date(s);
const OKR = { intent: "other", reply: "Worth one message to Dave today about the quote. What would you say first?", proposal: null, win: "", portrait: [], commitment: null, crisis: false };
function stub(obj, log = []) { const f = async (url, init) => { const body = JSON.parse(init.body); log.push(body); const o = typeof obj === "function" ? obj(body, log.length) : obj; return { ok: true, json: async () => ({ content: [{ text: JSON.stringify(o) }], usage: { input_tokens: 400, output_tokens: 60, cache_read_input_tokens: 2500, cache_creation_input_tokens: 0 } }) }; }; f.log = log; return f; }
const web = (db, body, o = {}) => handleMessage(o.env || ENV, db, { channel: "web", body }, { now: o.now || NOON, fetch: o.fetch, sleep: async () => {} });
const sms = (db, body, o = {}) => handleMessage(o.env || ENV, db, { channel: "sms", body, sid: "SM" + Math.random() }, { now: o.now || NOON, fetch: o.fetch, sleep: async () => {} });

/* ---------- one door ---------- */
await t("no file talks to the API except the wrapper (and none sets its own key header)", () => {
  const root = new URL("../../", import.meta.url).pathname, bad = [];
  const walk = (d) => { for (const f of fs.readdirSync(path.join(root, d), { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) { if (!["node_modules", ".git"].includes(f.name)) walk(p); } else if (/\.(js|mjs)$/.test(f.name) && p !== "functions/lib/model.js") { const src = fs.readFileSync(path.join(root, p), "utf8"); if (/api\.anthropic\.com|x-api-key|\/v1\/messages/.test(src)) bad.push(p); } } };
  for (const d of ["functions", "goals", "line-cron"]) if (fs.existsSync(path.join(root, d))) walk(d);
  assert.deepEqual(bad, [], JSON.stringify(bad));
});
await t("every call is logged once with real usage fields and a cost from the pricing file", async () => {
  const db = fresh(), log = []; const r = await web(db, "Stuck on the website.", { fetch: stub(OKR, log) }); assert.equal(r.replies[0], OKR.reply);
  const u = await rows(db, "SELECT * FROM model_usage"); assert.equal(u.length, 1);
  assert.deepEqual([u[0].channel, u[0].purpose, u[0].model, u[0].input_tokens, u[0].output_tokens, u[0].cache_read_tokens, u[0].cache_write_tokens], ["web", "reply", "claude-haiku-5-5", 400, 60, 2500, 0]);
  const p = PRICING.models["claude-haiku-5-5"]; assert.ok(Math.abs(u[0].cost_usd - (400 * p.in + 60 * p.out + 2500 * p.cache_read) / 1e6) < 1e-12);
  assert.equal(costUsd("claude-haiku-5-5", { input_tokens: 1e6 }), p.in); assert.equal(costUsd("unknown-model", { input_tokens: 5 }), 0);
});

/* ---------- budget ---------- */
await t("the monthly budget stops model calls: 80 percent logs a warning once, 100 percent gives the calm line, crisis keeps working", async () => {
  const db = fresh(), calls = []; const f = stub(OKR, calls);
  const spend = (usd) => db.raw.exec(`INSERT INTO model_usage (ts, channel, purpose, model, cost_usd) VALUES ('2026-12-03T10:00:00Z','web','reply','claude-haiku-5-5',${usd})`);
  assert.equal((await budgetState(ENV, db, NOON)).limit, 5);
  spend(4.1); await web(db, "hello there friend", { fetch: f }); await web(db, "and another message", { fetch: f, now: new Date(NOON.getTime() + 60000) });
  assert.equal(calls.length, 2); assert.equal((await rows(db, "SELECT * FROM model_usage WHERE purpose = 'budget_warning'")).length, 1, "one warning row a month");
  spend(1.0); const over = await web(db, "still here and writing", { fetch: f, now: new Date(NOON.getTime() + 120000) });
  assert.equal(over.replies[0], BUDGET_LINE); assert.equal(calls.length, 2, "no model call over the limit");
  const sm = await sms(db, "texting you now please", { fetch: f, now: new Date(NOON.getTime() + 180000) }); assert.equal(sm.replies[0], BUDGET_LINE); assert.equal(calls.length, 2);
  const c = await web(db, "I don't want to be here anymore.", { fetch: f, now: new Date(NOON.getTime() + 240000) }); assert.equal(c.replies[0], CRISIS_REPLY); assert.equal(c.crisis, true);
  const y = await web(db, "yes", { fetch: f, now: new Date(NOON.getTime() + 300000) }); assert.equal(typeof y.replies[0], "string", "keywords still work");
  assert.equal((await budgetState({ ...ENV, MONTHLY_BUDGET_USD: "50" }, db, NOON)).over, false, "the limit is a setting");
  assert.equal((await budgetState({ ...ENV, MONTHLY_BUDGET_USD: "junk" }, db, NOON)).limit, 5);
});
await t("a dev run stops at its own ceiling", async () => {
  const db = fresh(); runMeter.total = 0; runMeter.limit = 0.00005;
  try {
    const f = stub(OKR); const a = await callModel(ENV, db, { purpose: "eval", channel: "eval", model: "claude-haiku-5-5", system: [], messages: [], max_tokens: 10, fetch: f });
    assert.equal(a.ok, true); const b = await callModel(ENV, db, { purpose: "eval", channel: "eval", model: "claude-haiku-5-5", system: [], messages: [], max_tokens: 10, fetch: f }); assert.equal(b.reason, "run_limit");
  } finally { runMeter.total = 0; runMeter.limit = Infinity; }
});

/* ---------- zero cost paths ---------- */
await t("YES, NO, HELP, STOP, START, thanks, a lone emoji, empty and a double tap make no model call", async () => {
  const db = fresh(), calls = []; const f = stub(OKR, calls); let k = 0; const step = () => new Date(NOON.getTime() + ++k * 30000);
  for (const w of ["HELP", "YES", "NO", "UNDO"]) await web(db, w, { fetch: f, now: step() });
  for (const w of ["STOP", "START", "PAUSE", "RESUME", "HELP"]) await sms(db, w, { fetch: f, now: step() });
  const th = await web(db, "thanks!", { fetch: f, now: step() }); assert.ok(["Anytime.", "Glad to help.", "Of course."].includes(th.replies[0]));
  assert.deepEqual((await web(db, "\u{1F44D}", { fetch: f, now: step() })).replies, []); assert.deepEqual((await web(db, "got it", { fetch: f, now: step() })).replies, []);
  assert.equal((await web(db, "   ", { fetch: f, now: step() })).ignored, "empty");
  assert.equal(calls.length, 0, "no API call for any of them");
  await web(db, "I want to work on the proposal tonight", { fetch: f, now: step() }); assert.equal(calls.length, 1);
  const dup = await web(db, "I want to work on the proposal tonight", { fetch: f, now: new Date(NOON.getTime() + k * 30000 + 4000) }); assert.equal(dup.ignored, "double_tap"); assert.equal(calls.length, 1, "a double tap is one message");
  const later = await web(db, "I want to work on the proposal tonight", { fetch: f, now: new Date(NOON.getTime() + k * 30000 + 20000) }); assert.equal(calls.length, 2, "ten seconds later it is a new message");
  const y1 = await web(db, "YES", { fetch: f, now: new Date(NOON.getTime() + 900000) }), y2 = await web(db, "YES", { fetch: f, now: new Date(NOON.getTime() + 903000) }); assert.equal(y2.ignored, "double_tap");
});
await t("over the daily cap: no model call", async () => {
  const db = fresh(), calls = []; const f = stub(OKR, calls); db.raw.exec("INSERT INTO line_usage (day, answered, tokens_in, tokens_out) VALUES ('2026-12-09', 0, 0, 7000)");
  const r = await sms(db, "texting a long thought now", { fetch: f }); assert.equal(calls.length, 0); assert.ok(r.replies[0]);
});
await t("the daily text is built in code: a lead-in from a bank (eight words or fewer, never the same two days running), or a commitment follow-up, then the fixed question", async () => {
  for (const l of LEADS) assert.ok(l.split(" ").length <= 8, l);
  for (let d = 1; d < 28; d++) assert.notEqual(dailyLead(`2026-12-${String(d).padStart(2, "0")}`), dailyLead(`2026-12-${String(d + 1).padStart(2, "0")}`));
  const db = fresh(); db.raw.exec("INSERT INTO line_consent (number_hash, opted_in_at, consent_text) VALUES ('h','2026-12-01','x')");
  const calls = []; await ensureDaily(db, NOON); const th = await threadView(ENV, db, NOON); assert.ok(th.messages[0].text.endsWith(DAILY_TEXT)); assert.ok(th.messages[0].text.startsWith(dailyLead("2026-12-09")));
  assert.equal(calls.length, 0);
});

/* ---------- the prompt that is sent ---------- */
await t("the static prefix carries cache control and holds nothing that varies; the rest comes after it", async () => {
  const db = fresh(), log = []; await web(db, "Stuck on the website.", { fetch: stub(OKR, log) });
  const b = log[0]; assert.deepEqual(b.system[0].cache_control, { type: "ephemeral" }); assert.equal(b.max_tokens, LINE_MAX_TOKENS); assert.ok(LINE_MAX_TOKENS <= 400);
  assert.ok(!/2026-12-09|Do ten pull-ups|The Portrait/.test(b.system[0].text), "date, goals and Portrait are after the prefix");
  assert.ok(b.system.slice(1).some((x) => /Data card/.test(x.text)));
  assert.deepEqual(b.thinking, { type: "disabled" }); assert.equal(b.model, "claude-haiku-5-5");
  const l = []; await web(fresh(), "Stuck on the website.", { env: { ...ENV, LINE_CACHE_TTL: "1h" }, fetch: stub(OKR, l) }); assert.deepEqual(l[0].system[0].cache_control, { type: "ephemeral", ttl: "1h" });
});
await t("history window: only the last six messages are sent; the Portrait is capped at fifteen facts", async () => {
  const db = fresh(); for (let i = 0; i < 12; i++) db.raw.exec(`INSERT INTO line_messages (direction,kind,body,day,created_at,status,channel) VALUES ('${i % 2 ? "out" : "in"}','guide','message number ${i}','2026-12-09','2026-12-09T1${i % 10}:00:00Z','ok','web')`);
  for (let i = 0; i < 30; i++) db.raw.exec(`INSERT INTO line_portrait (facet, text, created_at, updated_at) VALUES ('fills', 'fact number ${i} about gardening', '2026-12-0${1 + (i % 8)}T00:00:00Z', 'x')`);
  const log = []; await web(db, "something new to say", { fetch: stub(OKR, log) });
  const card = JSON.parse(log[0].system.at(-1).text.split("Data card\n")[1].split("\nMethod excerpt")[0]); assert.equal(card.last_messages.length, 6);
  const pt = log[0].system.find((x) => /The Portrait/.test(x.text)).text; assert.ok((pt.match(/fact number/g) || []).length <= 15);
});
await t("the care rule: a hurting message goes to the better model, an ordinary one to the cheap one, a failed rule check steps up once", async () => {
  const a = [], b = []; await web(fresh(), "I'm exhausted and down on myself", { fetch: stub(OKR, a) }); await web(fresh(), "Stuck on the website.", { fetch: stub(OKR, b) });
  assert.equal(a[0].model, "claude-sonnet-5-5"); assert.equal(b[0].model, "claude-haiku-5-5");
  const db = fresh(), c = []; await web(db, "Stuck on the website.", { fetch: stub((body, k) => (k === 1 ? { ...OKR, reply: "That sounds frustrating. What would right feel like?" } : OKR), c) });
  assert.deepEqual(c.map((x) => x.model), ["claude-haiku-5-5", "claude-sonnet-5-5"]); assert.deepEqual((await rows(db, "SELECT purpose, model FROM model_usage ORDER BY id")).map((r) => r.purpose), ["reply", "escalate"]);
  const d2 = fresh(), e = []; const r = await web(d2, "Stuck on the website.", { fetch: stub({ ...OKR, reply: "I hear you. That sounds frustrating." }, e) }); assert.equal(e.length, 2, "regenerated once, never again"); assert.notEqual(r.replies[0], FALLBACK_REPLY, "stuck never gets the bare line"); assert.equal(brokenRules(r.replies[0]).length, 0);
});
await t("the rules that keep it from sounding canned: stock phrases, an echoed opener, naming the gap, and copying an example", () => {
  assert.ok(brokenRules("That sounds frustrating.").includes("stock_phrase")); assert.ok(brokenRules("I hear you. Take a deep breath.").includes("stock_phrase"));
  assert.ok(brokenRules("That's heavy to carry.").includes("stock_phrase") && brokenRules("That's a heavy one to carry today.").includes("stock_phrase"));
  assert.ok(brokenRules("I keep rewriting the same headline, so try the next section.", "I keep rewriting the same headline and nothing feels right.").includes("echoes_opener"));
  assert.ok(brokenRules("Rough gap to close with a month left. Message one client.", "no money").includes("names_the_gap")); assert.ok(brokenRules("You are at 3,300 of it.", "I am at 3,300").includes("names_the_gap"));
  const voice = 'Line: "Venting about money, who is the first person who comes to mind with a problem you solve"\n';
  assert.ok(brokenRules("Who is the first person who comes to mind with a problem you solve", "x", voice).includes("copies_example"));
  assert.deepEqual(brokenRules("Maybe a ten minute pass on the pricing page. Which section first?", "I am stuck"), []); assert.deepEqual(brokenRules("Spend 25 minutes on the deck.", "x"), []);
});
await t("the extraction heuristic: asks for facts only when a message could hold one, with no false negatives on labelled messages", () => {
  const holds = ["I run a small drone mapping business for farms", "Okay, I'll message Dave about the quote today", "my sister Ana lives in Denver and helps me a lot", "I feel best when I get outside in the morning", "will do", "ok", "I'm going to call the bank tomorrow", "I wake up at 5 and my hardest day is Monday", "My friend Dave is in my corner on this", "I'll send the proposal Friday"];
  const none = ["Stuck on the website", "Feeling scattered", "thanks", "Tired.", "Hmm", "lol that's funny"];
  for (const m of holds) assert.equal(mayHoldFact(m), true, m); const fp = none.filter((m) => mayHoldFact(m)); assert.ok(fp.length <= 2, "few false positives: " + fp);
});

/* ---------- the usage line ---------- */
await t("the usage line: spend, messages, cache hit rate; quiet, one line", async () => {
  const db = fresh(); db.raw.exec("INSERT INTO model_usage (ts, channel, purpose, model, input_tokens, cache_read_tokens, cost_usd) VALUES ('2026-12-03T10:00:00Z','web','reply','claude-haiku-5-5',100,900,0.42)");
  db.raw.exec("INSERT INTO line_messages (direction,kind,body,day,created_at,status,channel) VALUES ('in','guide','hi','2026-12-03','2026-12-03T10:00:00Z','ok','web')");
  const u = await threadUsage(ENV, db, NOON); assert.equal(u.line, "This month: $0.42 of $5.00. 1 messages. 90% of the prompt read from cache."); assert.ok(!u.line.includes("\n"));
  db.raw.exec("INSERT INTO model_usage (ts, channel, purpose, model, cost_usd) VALUES ('2026-12-04T10:00:00Z','web','reply','claude-haiku-5-5',3.9)"); assert.match((await threadUsage(ENV, db, NOON)).line, /Nearing the limit/);
});

/* ---------- commitments ---------- */
const COMMIT = { ...OKR, reply: "Good. Send it before lunch.", commitment: { text: "message Dave about the quote", ask: "How did the message to Dave go?" } };
await t("commitments: stored with the date, shown and editable in the Portrait panel, followed up once, then dropped", async () => {
  const db = fresh(); await web(db, "Okay, I'll message Dave about the quote today.", { fetch: stub(COMMIT) });
  let v = await portraitView(d1Store(db)); const c = v.items.find((i) => i.facet === "commitment"); assert.ok(c && c.text === "message Dave about the quote" && c.day === "2026-12-09" && c.label === "What I said I would do");
  const day2 = new Date(NOON.getTime() + 20 * 3600 * 1000), log = [];
  await web(db, "Morning, slow start.", { fetch: stub({ ...OKR, reply: "Did the message to Dave go out?" }, log), now: day2 }); assert.ok(log[0].system.some((x) => /he would: message Dave about the quote/.test(x.text)), "the follow-up is asked for");
  const log2 = []; await web(db, "Another thing on my mind", { fetch: stub(OKR, log2), now: new Date(day2.getTime() + 120000) }); assert.ok(!log2[0].system.some((x) => /he would:/.test(x.text)), "one follow-up only");
  assert.ok(!JSON.stringify(log2[0].system).includes("open_commitments"), "and it is no longer listed as open");
  const ed = await editFact(d1Store(db), c.id, "email Dave the quote today"); assert.equal(ed[0], 200); assert.equal((await rows(db, "SELECT text, ask FROM line_portrait WHERE facet='commitment'"))[0].ask, null, "an edit drops the lead-in question");
  const dr = await forgetAll(d1Store(db), { confirm: true }); assert.equal(dr[0], 200); const log3 = []; await web(db, "Morning again", { fetch: stub(OKR, log3), now: new Date(day2.getTime() + 86400000) }); assert.ok(!JSON.stringify(log3[0].system).includes("he would:"), "nothing after Forget everything");
});
await t("commitments: the 11:11 text may lead with the follow-up question, once; nothing is stored that was not said", async () => {
  const db = fresh(); await web(db, "Okay, I'll message Dave about the quote today.", { fetch: stub(COMMIT) });
  const day2 = new Date(NOON.getTime() + 24 * 3600 * 1000); await ensureDaily(db, day2); const th = await threadView(ENV, db, day2); assert.equal(th.messages.at(-1).text, `How did the message to Dave go? ${DAILY_TEXT}`);
  assert.equal((await rows(db, "SELECT followed_up FROM line_portrait WHERE facet='commitment'"))[0].followed_up, "2026-12-10");
  const db2 = fresh(); await web(db2, "Stuck on the website.", { fetch: stub({ ...OKR, commitment: { text: "launch a rocket to the moon", ask: "How was the moon?" } }) }); assert.equal((await rows(db2, "SELECT * FROM line_portrait WHERE facet='commitment'")).length, 0, "ungrounded commitments are dropped");
  const db3 = fresh(); await web(db3, "I'll send the proposal Friday", { fetch: stub({ ...OKR, commitment: { text: "send the proposal Friday", ask: "This is a very long follow up question that has too many words in it?" } }) }); assert.equal((await rows(db3, "SELECT ask FROM line_portrait WHERE facet='commitment'"))[0].ask, null, "an over-long question is dropped, the commitment stays");
});
await t("no streak, count or scolding language in the code or the replies", () => {
  const root = new URL("../../", import.meta.url).pathname;
  for (const f of ["functions/lib/line-handler.js", "functions/lib/line-portrait.js", "functions/lib/line-thread.js", "goals/thread.js"]) { const s = fs.readFileSync(path.join(root, f), "utf8").replace(/const (STOCK|GAP|COUNTS|HYPE) = .*\n/g, "").replace(/const MECHANICS = `[^`]*`;/, "").replace(/const OUT_(FULL|LEAN) = `[^`]*`;/g, ""); const hit = s.match(/streak|days running|you said you would|you promised/i); assert.ok(!hit, f + ": " + (hit && s.slice(Math.max(0, hit.index - 40), hit.index + 40))); assert.ok(!/streak|days running|you said you would|you promised/i.test(s.replace(/Never count, never a streak[^"]*"/g, "").replace(/No streaks[^.]*\./g, "")), f); }
});
console.log(`cost tests done: ${n} passed${process.exitCode ? ", some FAILED" : ""}`);

/* ---------- the money gap fix ---------- */
const MONEY = "I'm not making any money. I want to hit 20,000 this month and I'm at 3,300 with no idea where the next dollar is coming from.";
await t("figures rule: rejects a dollar, percent, big or progress figure; accepts small numbers, times, and the person's own figures that are not measured", () => {
  const no = ["You're at $3,300 of $20,000.", "That is 16% of the goal.", "You have 3 of 10 done.", "You did 3 things today.", "You need $16,700 more.", "Reach 5k by Friday.", "You're at 3,300 right now.", "Only 17 days left.", "Thats a big gap to close."];
  for (const r of no) assert.ok(brokenRules(r, MONEY).length > 0, "should reject: " + r);
  const yes = ["Message one past client today and offer a fresh survey.", "Send it before 9:30 and keep it to 2 sentences.", "Give it 25 minutes, then stop.", "Ask three people for one name each.", "Money moves when someone gets asked. Pick the warmest name and write them tonight.", "Call or text 988 any time.", "Text Dave and ask what 20,000 would take."];
  for (const r of yes) assert.deepEqual(brokenRules(r, MONEY), [], "should accept: " + r);
  assert.deepEqual(brokenRules("Message one past client today. Who is the warmest name?", MONEY), []);
});
await t("the money gap message: a clean reply goes out, a reply with the model's own acknowledgement of the figures is retried, never the bare fallback", async () => {
  const db = fresh(), calls = []; const good = "Money moves when someone gets asked. Which past client would pick up if you called today?";
  const r = await web(db, MONEY, { fetch: stub((b, k) => (k === 1 ? { ...OKR, reply: "That gap is real. You're at $3,300 of $20,000." } : { ...OKR, reply: good }), calls) });
  assert.equal(r.replies[0], good); assert.equal(calls.length, 2);
  const v = await rows(db, "SELECT rule, attempt, action FROM line_violations"); assert.ok(v.every((x) => x.attempt === 1 && x.action === "regenerated"));
});
await t("the fallback is never the bare line for money, stuck or overwhelmed; it is in voice, from their goals, and it is logged as an alert", async () => {
  const bad = { ...OKR, reply: "I hear you. That sounds frustrating. Take a deep breath." };
  for (const [name, msg, intent] of [["money", MONEY, "vent"], ["stuck", "Stuck on the website. I keep rewriting the same headline and nothing feels right.", "stuck"], ["overwhelmed", "Everything is due this week. The client deck, taxes, the garden, my mom's visit. I don't know where to start.", "overwhelmed"]]) {
    const db = fresh(), log = []; const r = await web(db, msg, { fetch: stub({ ...bad, intent }, log) }); const text = r.replies[0];
    assert.equal(log.length, 2, name + ": one retry only"); assert.notEqual(text, FALLBACK_REPLY, name); assert.deepEqual(brokenRules(text, msg), [], name + ": " + text);
    assert.ok(/Do ten pull-ups|Grow the business/.test(text), name + " names one of their goals: " + text);
    const v = await rows(db, "SELECT rule, action FROM line_violations WHERE action = 'fallback'"); assert.ok(v.some((x) => x.rule === "fallback_used"), name + " alert row");
  }
  const hurt = await web(fresh(), "rough day, down on myself", { fetch: stub({ ...bad, intent: "struggle" }) }); assert.ok(!/ten minutes|message them/.test(hurt.replies[0]), "no task for someone hurting: " + hurt.replies[0]);
});
await t("the extraction heuristic counts a short answer that closes out an open commitment", () => {
  assert.equal(mayHoldFact("Didn't get to it."), false); assert.equal(mayHoldFact("Didn't get to it.", true), true); assert.equal(mayHoldFact("Yes, I messaged him.", true), true); assert.equal(mayHoldFact("Tired.", true), false);
});
console.log(`cost tests (with the money gap fix): ${n} passed${process.exitCode ? ", some FAILED" : ""}`);
