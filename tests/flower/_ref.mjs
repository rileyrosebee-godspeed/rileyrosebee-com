import { chromium, EXE, need, openOwner } from "./_open.mjs";
import { createRequire } from "node:module"; const rq = createRequire("/private/tmp/claude-501/s/287664215265/scratchpad/pw/");
const [base, out, engine = "chromium"] = process.argv.slice(2); need(base);
import fs from "node:fs"; fs.mkdirSync(out, { recursive: true });
if (engine === "chromium") {
  const b = await chromium.launch({ executablePath: EXE });
  const {ctx,p}=await openOwner(b,base,1288,900,"light",{intro:true}); const t0=Date.now();
  for (const t of [0.5,1.5,2.5,3.5,4.5,6]) { const w=t*1000-(Date.now()-t0); if(w>0) await p.waitForTimeout(w); await p.screenshot({path:`${out}/open-${t}.png`}); }
  await b.close();
} else {
  const wk = rq("playwright")[engine]; const b = await wk.launch();
  const ctx = await b.newContext({ viewport:{width:1288,height:900}, deviceScaleFactor:2 }); const p = await ctx.newPage();
  await p.addInitScript(()=>{try{localStorage.setItem("goals_theme","light");sessionStorage.setItem("welcome_seen","1");sessionStorage.setItem("goals_intro","1")}catch{}});
  await p.goto(base+"/goals/"); await p.fill("#pw",process.env.GOALS_PASSWORD); await p.click("button[type=submit]"); await p.waitForSelector(".bloom"); await p.waitForTimeout(3000);
  await p.screenshot({path:`${out}/${engine}.png`}); await b.close();
}
