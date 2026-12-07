// Fails when art.css uses a layout value that is not on the golden scale. Usage: node tests/art/spacing-audit.mjs
// Allowed pixel values: the Fibonacci steps (0 1 2 3 5 8 13 21 34 55 89 144 233 377 610) and 44, the minimum tap target.
import fs from "node:fs";
const css = fs.readFileSync(new URL("../../goals/art.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const OK = new Set([0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377, 610, 44]);
const LAYOUT = /^(margin|padding|gap|row-gap|column-gap|width|height|min-width|min-height|max-width|max-height|top|right|bottom|left|inset|border-radius|grid-template-columns|grid-template-rows)(-[a-z]+)?$/;
let bad = 0, n = 0;
for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
  const sel = m[1].trim();
  if (/^@keyframes/.test(sel)) continue;
  for (const d of m[2].split(";")) {
    const i = d.indexOf(":"); if (i < 0) continue;
    const prop = d.slice(0, i).trim(), val = d.slice(i + 1);
    if (prop.startsWith("--") && !/^--s\d$/.test(prop) || !prop.startsWith("--") && !LAYOUT.test(prop)) continue;
    for (const px of val.matchAll(/(-?\d*\.?\d+)px/g)) { n++; if (!OK.has(Math.abs(Number(px[1])))) { bad++; console.log(`OFF SCALE ${px[0]} in ${sel} { ${prop}: ${val.trim()} }`); } }
  }
}
console.log(bad ? `FAIL ${bad} off-scale values of ${n} checked` : `PASS ${n} layout pixel values, all on the golden scale`);
process.exit(bad ? 1 : 0);
