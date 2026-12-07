// A tiny D1 look-alike on node:sqlite, so the Line's database code runs in tests with no network and no real data.
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
const root = path.resolve(import.meta.dirname, "../..");
export function scratchDb(extraSql = "") {
  const raw = new DatabaseSync(":memory:");
  for (const f of fs.readdirSync(path.join(root, "migrations")).sort()) raw.exec(fs.readFileSync(path.join(root, "migrations", f), "utf8"));
  if (extraSql) raw.exec(extraSql);
  const wrap = (sql, args = []) => ({
    bind: (...a) => wrap(sql, a),
    run: async () => { const r = raw.prepare(sql).run(...args); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; },
    first: async () => raw.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: raw.prepare(sql).all(...args) }),
  });
  return { raw, prepare: (sql) => wrap(sql), batch: async (stmts) => { const out = []; for (const s of stmts) out.push(s.all ? await s.all() : await s.run()); return out; } };
}
export const SEED = `
INSERT OR IGNORE INTO domains (id,label,declaration,sort) VALUES ('wealth','Wealth','',1),('craft','Craft','',2),('connection','Connection','',3),('home','Home','',4),('body','Vitality','',5),('contribution','Contribution','',6);
`;
