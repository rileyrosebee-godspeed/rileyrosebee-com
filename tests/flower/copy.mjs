// Copy audit: pulls every user-visible string literal from the goals page sources and checks the house rules.
// Usage: node tests/flower/copy.mjs [out.md]
import fs from "node:fs";
const files = ["goals/index.html", "goals/goals.js", "goals/dash.js", "goals/bloom.js", "goals/optin.js", "goals/line.js", "goals/app.js", "goals/growth.js", "goals/guide.js", "goals/programs.js", "goals/util.js", "goals/verdict.js", "goals/flower-geometry.js", "functions/lib/line-optin.js"];
const BAN = /\b(journey|sacred|universe|cosmic|divine|spiritual|manifest(ing|ation)?|energy|vibration|abundance|magic(al)?|destiny|soul|awaken(ing)?|transform(ation)?|unlock|empower(ed|ing|ment)?|unleash|supercharge)\b/i;
const rows = []; let bad = 0;
for (const f of files) {
  if (!fs.existsSync(f)) continue; const src = fs.readFileSync(f, "utf8");
  const re = f.endsWith(".html") ? />([^<>{}\n][^<>{}]*?)</g : /(["`])((?:\\.|(?!\1)[^\\\n])*)\1/g;
  let m; while ((m = re.exec(src))) {
    const t = (f.endsWith(".html") ? m[1] : m[2]).trim();
    if (!/[A-Za-z]{3,}.*\s.*[A-Za-z]{2,}|^[A-Z][a-z]{3,}\.?$/.test(t)) continue;           // prose-like only
    if (/^(https?:|\/|\.|#|[a-z-]+\s*:|M\d|[a-z]+-[a-z-]+$|\$\{)/.test(t) || /[{};=<>]|=>|\bfunction\b|\bconst\b|\breturn\b|\(\)/.test(t)) continue;
    if (/^[a-z0-9_.-]+(\s[a-z0-9_.-]+)*$/.test(t) && !/\s/.test(t)) continue;
    const issues = [];
    if (/[\u2014\u2013]/.test(t)) issues.push("dash");
    if (BAN.test(t)) issues.push("mystic word");
    if (/!/.test(t)) issues.push("exclamation");
    if (/\b(please|sorry|oops)\b/i.test(t)) issues.push("filler");
    rows.push({ f, t, issues }); if (issues.length) bad++;
  }
}
const uniq = [...new Map(rows.map((r) => [r.f + "|" + r.t, r])).values()];
let md = "# Copy deck: the goals page\n\nEvery user-visible string pulled from source by `tests/flower/copy.mjs`, checked against the house rules: no em or en dashes, no mystic words, no exclamation marks, no filler apologies. Generated, not hand-picked.\n\n";
for (const f of files) { const r = uniq.filter((x) => x.f === f); if (!r.length) continue; md += `## ${f}\n\n`; for (const x of r) md += `- ${x.issues.length ? "**FLAG (" + x.issues.join(", ") + ")** " : ""}${x.t.replace(/\|/g, "/")}\n`; md += "\n"; }
md += `\n## Result\n\n${uniq.length} strings checked. ${uniq.filter((x) => x.issues.length).length} flagged.\n`;
if (process.argv[2]) fs.writeFileSync(process.argv[2], md); console.log(`${uniq.length} strings, ${uniq.filter((x) => x.issues.length).length} flagged`);
for (const x of uniq.filter((x) => x.issues.length)) console.log("FLAG", x.issues.join(","), x.f, "|", x.t);
