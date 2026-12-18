// Dev check (owner, Dec 18 2026): text blocks at the same top, size and font in a row of cards (also flat absolute layouts that case-audit ROW misses) must take the same number of lines.
// Usage: node dev-server on :8000, then NODE_PATH=$(npm root -g) node tools/row-lines.cjs. Product screens are skipped; pairs inside intro quotes and timelines are by design.
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1920,height:1080}});
for(const c of ['01-rosterline','02-attest','03-visitready','04-baseline-rpm','05-titra','06-carefill']){
await p.goto(`http://localhost:8000/cases/${c}/`,{waitUntil:'load'});
const r=await p.evaluate(()=>{
const lines=e=>{const r=document.createRange();r.selectNodeContents(e);return new Set([...r.getClientRects()].map(x=>Math.round(x.top/4))).size};
const els=[...document.querySelectorAll('#main p,#main h1,#main h2,#main h3,#main h4,#main div,#main span')].filter(e=>!e.closest('.sc-host,[data-sc-name],.bh-disp,.rl,.ph,.phone')&&[...e.childNodes].some(n=>n.nodeType==3&&n.textContent.trim().length>12)&&e.getBoundingClientRect().width>200);
const g={};els.forEach(e=>{const r=e.getBoundingClientRect();const k=e.tagName+Math.round(r.top/6)+'|'+Math.round(parseFloat(getComputedStyle(e).fontSize));(g[k]=g[k]||[]).push(e)});
const res=[];Object.values(g).forEach(a=>{if(a.length<2)return;const n=a.map(lines);if(new Set(n).size>1)res.push(n.join('/')+' : '+a.map(e=>e.textContent.trim().slice(0,45)).join(' || '))});return res});
console.log('==',c);r.forEach(x=>console.log(x))}
await b.close()})();
