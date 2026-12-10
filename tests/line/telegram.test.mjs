// The Line on Telegram: pairing, owner-only filter, webhook secret, send path. Run: node tests/line/telegram.test.mjs
// No network: every Telegram call goes to a fake fetch. Invented token and chat ids only.
import assert from "node:assert/strict";
import { tgCommand, sameSecret, telegramSend, tgOn } from "../../functions/lib/line.js";
import { handleTelegram, runDaily, sendLogged } from "../../functions/lib/line-handler.js";
import { tgConnect, tgState, tgDisconnect, ownerChat } from "../../functions/lib/line-telegram.js";
import { onRequestPost } from "../../functions/api/line/telegram.js";
import { scratchDb, SEED } from "./d1.mjs";

let n = 0; const t = async (name, fn) => { try { await fn(); n++; console.log("PASS", name); } catch (e) { console.log("FAIL", name, "\n ", e.stack); process.exitCode = 1; } };
const ENV = { TELEGRAM_BOT_TOKEN: "123:fake-token", TELEGRAM_WEBHOOK_SECRET: "s3cret-s3cret", LINE_DRY_RUN: "0", ANTHROPIC_API_KEY: "k" };
const ME = 4242, STRANGER = 777;
const NOW = new Date("2026-12-10T22:00:00Z");
function fakeFetch() {
  const calls = [];
  const f = async (url, init = {}) => {
    calls.push({ url: String(url), body: init.body ? JSON.parse(init.body) : null });
    if (String(url).endsWith("/getMe")) return { ok: true, json: async () => ({ ok: true, result: { username: "TheLineTestBot" } }) };
    if (String(url).endsWith("/sendMessage")) return { ok: true, json: async () => ({ ok: true, result: { message_id: calls.length } }) };
    return { ok: true, json: async () => ({ content: [{ text: JSON.stringify({ reply: "Noted." }) }], usage: { input_tokens: 1, output_tokens: 1 } }) };
  };
  f.calls = calls; f.sent = () => calls.filter((c) => c.url.endsWith("/sendMessage"));
  return f;
}
let uid = 0; const upd = (chat, text, o = {}) => ({ update_id: o.id ?? ++uid, message: { message_id: uid, chat: { id: chat, type: o.type || "private" }, text } });
const x = (f, now = NOW) => ({ now, fetch: f, sleep: async () => {} });
const rows = async (db, sql) => (await db.prepare(sql).all()).results;

await t("channel: Telegram is on only with a token, and LINE_CHANNEL=sms forces texts", () => {
  assert.equal(tgOn({}), false); assert.equal(tgOn({ TELEGRAM_BOT_TOKEN: "x" }), true); assert.equal(tgOn({ TELEGRAM_BOT_TOKEN: "x", LINE_CHANNEL: "sms" }), false);
});
await t("commands map to the text keywords", () => {
  assert.equal(tgCommand("/stop"), "STOP"); assert.equal(tgCommand("/help@TheLineTestBot"), "HELP"); assert.equal(tgCommand("/start"), "START"); assert.equal(tgCommand("feeling good"), "feeling good");
});
await t("secret compare", () => { assert.ok(sameSecret("abc", "abc")); assert.ok(!sameSecret("abc", "abd")); assert.ok(!sameSecret("", "")); assert.ok(!sameSecret(null, "a")); });
await t("dry run sends nothing; no chat means blocked", async () => {
  const f = fakeFetch();
  assert.deepEqual(await telegramSend({ ...ENV, LINE_DRY_RUN: "1" }, "1", "hi", f), { ok: true, sid: null, dry: true });
  assert.equal((await telegramSend(ENV, null, "hi", f)).blocked, true); assert.equal(f.calls.length, 0);
});

await t("pairing: code, link, owner chat stored encrypted, welcome sent to that chat only", async () => {
  const db = scratchDb(SEED), f = fakeFetch();
  const [c, j] = await tgConnect(ENV, db, NOW, f);
  assert.equal(c, 200); assert.equal(j.state, "pending"); assert.match(j.code, /^[A-Za-z0-9]{12}$/); assert.equal(j.link, `https://t.me/TheLineTestBot?start=${j.code}`);
  const raw = (await rows(db, "SELECT key, value FROM line_config")).map((r) => r.key + "=" + r.value).join("\n");
  assert.ok(!raw.includes(j.code), "the code itself is never stored");
  const r = await handleTelegram(ENV, db, upd(ME, `/start ${j.code}`), x(f));
  assert.equal(r.paired, true); assert.equal(await ownerChat(ENV, db), String(ME));
  const stored = (await rows(db, "SELECT value FROM line_config WHERE key = 'tg_chat'"))[0].value; assert.ok(!stored.includes(String(ME)), "chat id is encrypted");
  assert.equal(f.sent().length, 1); assert.equal(f.sent()[0].body.chat_id, String(ME)); assert.match(f.sent()[0].body.text, /connected/);
  assert.equal((await tgState(ENV, db, NOW)).state, "on");
  assert.equal((await rows(db, "SELECT COUNT(*) AS n FROM line_consent"))[0].n, 1);
});
await t("pairing refuses a wrong code, an expired code, and a group chat", async () => {
  const db = scratchDb(SEED), f = fakeFetch(); const [, j] = await tgConnect(ENV, db, NOW, f);
  assert.equal((await handleTelegram(ENV, db, upd(ME, "/start WRONGWRONG12"), x(f))).ignored, "foreign");
  assert.equal((await handleTelegram(ENV, db, upd(ME, `/start ${j.code}`, { type: "group" }), x(f))).ignored, "not_text");
  const late = new Date(NOW.getTime() + 11 * 60000);
  assert.equal((await handleTelegram(ENV, db, upd(ME, `/start ${j.code}`), x(f, late))).ignored, "foreign");
  assert.equal(await ownerChat(ENV, db), null); assert.equal(f.sent().length, 0);
});
await t("five wrong codes lock the code", async () => {
  const db = scratchDb(SEED), f = fakeFetch(); const [, j] = await tgConnect(ENV, db, NOW, f);
  for (let i = 0; i < 5; i++) await handleTelegram(ENV, db, upd(STRANGER, "/start BADBADBAD" + i), x(f));
  await handleTelegram(ENV, db, upd(ME, `/start ${j.code}`), x(f)); assert.equal(await ownerChat(ENV, db), null);
});

async function paired() {
  const db = scratchDb(SEED), f = fakeFetch(); const [, j] = await tgConnect(ENV, db, NOW, f);
  await handleTelegram(ENV, db, upd(ME, `/start ${j.code}`), x(f)); f.calls.length = 0; return { db, f };
}
await t("owner only: a stranger is logged without content and never answered, and cannot take over with a code", async () => {
  const { db, f } = await paired();
  assert.equal((await handleTelegram(ENV, db, upd(STRANGER, "hello"), x(f))).ignored, "foreign");
  const [, j] = await tgConnect(ENV, db, NOW, f); f.calls.length = 0;
  assert.equal((await handleTelegram(ENV, db, upd(STRANGER, `/start ${j.code}`), x(f))).ignored, "foreign");
  assert.equal(await ownerChat(ENV, db), String(ME)); assert.equal(f.sent().length, 0);
  const foreign = await rows(db, "SELECT body FROM line_messages WHERE kind = 'foreign'"); assert.ok(foreign.length >= 2 && foreign.every((r) => r.body === ""));
});
await t("duplicate update ids are handled once", async () => {
  const { db, f } = await paired();
  await handleTelegram(ENV, db, upd(ME, "/help", { id: 9001 }), x(f));
  assert.equal((await handleTelegram(ENV, db, upd(ME, "/help", { id: 9001 }), x(f))).ignored, "duplicate");
  assert.equal(f.sent().length, 1);
});
await t("/help answers; /stop stops with a confirmation; nothing after; /start turns it back on", async () => {
  const { db, f } = await paired();
  await handleTelegram(ENV, db, upd(ME, "/help"), x(f)); assert.match(f.sent().at(-1).body.text, /STOP/);
  await handleTelegram(ENV, db, upd(ME, "/stop"), x(f)); assert.match(f.sent().at(-1).body.text, /Stopped/);
  const before = f.sent().length;
  const later = new Date(NOW.getTime() + 60000);
  assert.equal((await handleTelegram(ENV, db, upd(ME, "anyone there"), x(f, later))).ignored, "stopped"); assert.equal(f.sent().length, before);
  await handleTelegram(ENV, db, upd(ME, "/start"), x(f, later)); assert.match(f.sent().at(-1).body.text, /Back on/);
  assert.ok(f.sent().every((c) => c.body.chat_id === String(ME)));
});
await t("daily: goes to the paired chat at 11:11 Denver; nothing without a paired chat", async () => {
  const { db, f } = await paired();
  const at1111 = new Date("2026-12-11T18:11:00Z");
  await db.prepare("INSERT OR REPLACE INTO line_config (key, value) VALUES ('golive', '2026-12-01'), ('intro_sent', '1')").run();
  const r = await runDaily(ENV, db, x(f, at1111));
  assert.ok(r.sent, JSON.stringify(r)); assert.equal(f.sent().length, 1); assert.equal(f.sent()[0].body.chat_id, String(ME));
  await tgDisconnect(ENV, db); f.calls.length = 0;
  assert.equal((await runDaily(ENV, db, x(f, new Date("2026-12-12T18:11:00Z")))).why, "no_chat"); assert.equal(f.calls.length, 0);
});
await t("a reply never goes to a number or another chat when Telegram is on", async () => {
  const { db, f } = await paired();
  await sendLogged({ ...ENV, LINE_TO: "+15555550100" }, db, { kind: "reply", body: "Hello there." }, { ...x(f), to: "+15555550199" });
  assert.equal(f.sent().length, 1); assert.equal(f.sent()[0].body.chat_id, String(ME)); assert.ok(f.calls.every((c) => !c.url.includes("twilio")));
});
await t("webhook: wrong or missing secret is refused; right secret is accepted", async () => {
  const db = scratchDb(SEED), env = { ...ENV, DB: db };
  const req = (sec) => new Request("https://x.test/api/line/telegram", { method: "POST", headers: sec ? { "X-Telegram-Bot-Api-Secret-Token": sec } : {}, body: JSON.stringify(upd(STRANGER, "hi")) });
  assert.equal((await onRequestPost({ request: req(null), env })).status, 403);
  assert.equal((await onRequestPost({ request: req("nope"), env })).status, 403);
  assert.equal((await onRequestPost({ request: req(ENV.TELEGRAM_WEBHOOK_SECRET), env })).status, 200);
  assert.equal((await onRequestPost({ request: req(ENV.TELEGRAM_WEBHOOK_SECRET), env: { DB: db } })).status, 503);
});
console.log(`telegram tests done: ${n} passed`);
