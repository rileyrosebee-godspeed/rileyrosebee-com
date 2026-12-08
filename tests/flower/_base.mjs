import { chromium, EXE, need, openOwner } from "./_open.mjs";
const [base, out = "private/art/flower/clarity/base"] = process.argv.slice(2); need(base);
import fs from "node:fs"; fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: EXE });
for (const [w,h] of [[1440,900],[1288,900]]) { const {ctx,p}=await openOwner(b,base,w,h,"light",{intro:false}); await p.waitForTimeout(3000); await p.screenshot({path:`${out}/base-${w}.png`}); await ctx.close(); }
await b.close();
