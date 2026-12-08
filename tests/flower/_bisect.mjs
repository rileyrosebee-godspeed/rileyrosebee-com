import { chromium, EXE, need, openOwner } from "./_open.mjs";
const [base, out] = process.argv.slice(2); need(base);
import fs from "node:fs"; fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: EXE });
const {ctx,p}=await openOwner(b,base,1288,900,"light",{intro:true});
await p.waitForTimeout(3700);
await p.evaluate(()=>document.getAnimations().forEach(a=>{try{a.pause()}catch{}}));
const groups = await p.evaluate(()=>{ const r=document.querySelector(".bloom"); const hub=r.querySelector(".b-hub"); const bb=hub.getBoundingClientRect(); return {cx:bb.x+bb.width/2,cy:bb.y+bb.height/2, kids:[...r.querySelectorAll("svg > g, svg > ellipse, svg > g > g")].map(e=>e.getAttribute("class")||e.tagName).slice(0,40)}; });
console.log(JSON.stringify(groups));
async function lum(tag){ const buf=await p.screenshot({path:`${out}/${tag}.png`}); return buf.length; }
await p.screenshot({path:`${out}/b0-all.png`});
const tests=[".b-flare",".b-sun",".b-trace",".b-atmos",".b-petals",".b-travel"];
for(const sel of tests){ await p.evaluate((s)=>document.querySelectorAll(".bloom "+s).forEach(e=>e.style.visibility="hidden"),sel); await p.screenshot({path:`${out}/b-hide${sel.replace(/\W/g,"_")}.png`}); await p.evaluate((s)=>document.querySelectorAll(".bloom "+s).forEach(e=>e.style.visibility=""),sel); }
await p.evaluate(()=>document.querySelectorAll(".bloom .b-flare > *").forEach(e=>{ if(e.getAttribute("class")?.includes("b-bloom")) e.style.visibility="hidden"})); await p.screenshot({path:`${out}/b-hide_flarebloom.png`});
await b.close();
