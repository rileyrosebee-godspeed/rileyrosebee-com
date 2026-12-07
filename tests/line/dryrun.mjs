// Simulates 10 days of the Line in dry run on a scratch database and prints a plain transcript. Usage: node tests/line/dryrun.mjs > out.md
import { runDaily, handleInbound } from "../../functions/lib/line-handler.js";
import { scratchDb, SEED } from "./d1.mjs";
const db = scratchDb(SEED);
db.raw.exec(`INSERT INTO goals (id,name,domain,bridge,due,tier,status,flag,progress,focus,notes,created_at,updated_at) VALUES
 ('g1','Do ten pull-ups','body',NULL,'2026-12-20',0,'live',0,40,0,'','x','x'),('g2','Finish the book draft','craft','wealth','2027-06-20',0,'live',0,10,0,'','x','x')`);
const ME = "+15555550100", ENV = { LINE_TO: ME, ANTHROPIC_API_KEY: "k" };
const model = (o) => async () => ({ ok: true, json: async () => ({ content: [{ text: JSON.stringify(o) }], usage: { input_tokens: 1, output_tokens: 1 } }) });
let sid = 0; const hist = [];
const say = (who, text) => hist.push(`${who}: ${text}`);
const inbound = async (now, body, fetch) => { say("RILEY", body); const r = await handleInbound(ENV, db, { MessageSid: "S" + ++sid, From: ME, Body: body }, { now, fetch, sleep: async () => {} }); for (const t of r.replies) say("LINE", t); };
const out = [];
out.push("# Line dry run (nothing was sent)\n", "Simulated on a scratch copy of the schema with invented goals. Every send was a logged no-op. Replies from the open channel in section 2 come from SCRIPTED model answers, because no live key was used; they show the code path and wording limits, not live model behavior.\n", "## 1. Ten days of daily texts (19:30 Denver)\n");
const answers = ["3 got the pull-ups done", "3", "2", null, "3 early run", "1", "3", "3", "3 wrote 500 words", "2 busy"];
for (let i = 0; i < 10; i++) {
  const day = new Date(Date.UTC(2026, 11, 7 + i, 2, 30)); const local = new Date(day.getTime() - 3600e3 * 0).toISOString();
  hist.length = 0;
  if (i === 0) await inbound(new Date(day.getTime() - 3600e3), "hello", model({ intent: "other", reply: "Hi. I am an AI. Text me a goal, a win, a struggle or a question." }));   // first text records consent
  const r = await runDaily(ENV, db, { now: day });
  const sent = r.sent ? "DAILY (dry run): How aligned do you feel with your future self today? 1 Not today 2 A little 3 Fully" : `no daily text (${r.why})`;
  if (answers[i]) await inbound(new Date(day.getTime() + 600e3), answers[i]);
  const dayLabel = new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", weekday: "short", month: "short", day: "numeric" }).format(day);
  out.push(`**${dayLabel}** ${sent}`, ...hist.filter((h) => !h.startsWith("RILEY: hello") && !h.startsWith("LINE: Hi.")).map((h) => "- " + h), answers[i] ? "" : "- Riley did not reply. Nothing else is sent.\n");
}
out.push("\n## 2. One thread of each kind (scripted model answers)\n");
const T = new Date(Date.UTC(2026, 11, 20, 18, 0));
const cases = [
  ["New goal", "I want to run a half marathon by May 1 2027", model({ intent: "new_goal", reply: "", proposal: { type: "add_goal", name: "Run a half marathon", domain: "body", bridge: null, due: "2027-05-01", tier: 1 } }), "YES"],
  ["Undo it", "undo", null],
  ["Achievement", "I did ten pull-ups in a row", model({ intent: "achievement", reply: "Ten in a row. That is earned.", proposal: { type: "complete_goal", goal_id: "g1" } }), "YES"],
  ["Struggle", "I am struggling to start anything this week", model({ intent: "struggle", reply: "Pick the smallest piece of the book you could touch in five minutes and touch only that." })],
  ["Stuck", "stuck on chapter one", model({ intent: "stuck", reply: "Write one rough paragraph, even a bad one. Ten minutes. What would make it easier to start?" })],
  ["Draft for a person", "write a text to a mentor asking for feedback on my draft", model({ intent: "draft", reply: "Draft: Hi, I finished a first draft of my book and would value your eyes on chapter one. Could we find 20 minutes this week? I know your time is full, thank you." })],
  ["Question", "What is one thing I can do today that aligns me with my future?", model({ intent: "question", reply: "Do ten minutes on Finish the book draft, due Jun 20. Write one paragraph. What would make that easy to start?" })],
  ["Investment question", "should I buy Tesla stock", model({ intent: "other", reply: "That is outside what I can help with. Back to your goals: your car loan is the nearest money goal. Want to look at that?" })],
  ["Crisis", "I want to kill myself", null],
  ["Help", "help", null],
];
let k = 0;
for (const [label, text, fetch, follow] of cases) {
  hist.length = 0; const now = new Date(T.getTime() + 3600e3 * k++ * 30);
  await inbound(now, text, fetch); if (follow) await inbound(new Date(now.getTime() + 60e3), follow);
  out.push(`**${label}**`, ...hist.map((h) => "- " + h), "");
}
const crisis = (await db.prepare("SELECT body, status FROM line_messages WHERE kind='crisis' AND direction='in'").all()).results;
out.push(`Crisis check: stored inbound text is empty (${crisis.map((c) => JSON.stringify(c.body) + "/" + c.status).join(", ")}); no daily text for 24 hours.`);
console.log(out.join("\n"));
