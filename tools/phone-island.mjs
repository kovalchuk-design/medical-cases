#!/usr/bin/env node
// Dynamic Island on every phone screen (owner, Dec 18 2026). A phone drawn as a mock-up always shows a correct Dynamic Island:
// 126x37 on a 393pt screen, i.e. 32% of the screen width wide, 9.4% high, 2.8% from the top, fully rounded; black; never smaller than
// that, and the first line of content clears it by at least 8px. Screens that come from the Design artifact without an island get one here.
//   --dcimp            artifact screens imported as a 390x844 `.dc-imp` (Baseline RPM, Carefill): island by CSS at exact size, and the
//                      screen content moves down 28px (its root loses 28px of height, so bottom bars stay where they are).
//   --sel "<selector>" any other phone screen container (the one with overflow:hidden and the rounded screen corners): a small script
//                      adds the island in proportion to that container's width, in every page, preview and cover that uses it.
// Idempotent. Usage: node tools/phone-island.mjs [--dcimp | --sel ".bh-disp"] file.html [...]
import { readFileSync, writeFileSync } from "node:fs";
const args = process.argv.slice(2);
const dc = args.includes("--dcimp"), si = args.indexOf("--sel"), sel = si >= 0 ? args[si + 1] : null;
const files = args.filter((a, i) => !a.startsWith("--") && i !== si + 1);
if (!dc && !sel) { console.error("usage: phone-island.mjs [--dcimp | --sel <selector>] files"); process.exit(1); }
const DC_CSS = `<style id="phone-island">.dc-imp:is([style*="width:390px"],[style*="width: 390px"]):is([style*="height:844px"],[style*="height: 844px"]){display:flex;flex-direction:column;padding-top:28px;box-sizing:border-box}.dc-imp:is([style*="width:390px"],[style*="width: 390px"]):is([style*="height:844px"],[style*="height: 844px"])>*{flex:1 1 auto;min-height:0;height:auto!important;display:flex;flex-direction:column}.dc-imp:is([style*="width:390px"],[style*="width: 390px"]):is([style*="height:844px"],[style*="height: 844px"])>*>*{flex:1 1 auto;min-height:0;height:auto!important}.dc-imp:is([style*="width:390px"],[style*="width: 390px"]):is([style*="height:844px"],[style*="height: 844px"])::after{content:"";position:absolute;left:50%;top:11px;width:126px;height:37px;margin-left:-63px;border-radius:18.5px;background:#000;z-index:60;pointer-events:none}</style>`;
const JS = s => `<script id="phone-island-js">(function(){var SEL=${JSON.stringify(s)};function run(){[].forEach.call(document.querySelectorAll(SEL),function(el){if(el.querySelector(":scope>.phone-island"))return;var w=el.offsetWidth,h=el.offsetHeight;if(!w||!h)return;var a=w/h,cs=getComputedStyle(el),r=parseFloat(cs.borderTopLeftRadius)||0;if(w<150||w>470||a<.4||a>.6||r<22)return;if(cs.position==="static")el.style.position="relative";var i=document.createElement("i");i.className="phone-island";i.setAttribute("aria-hidden","true");i.style.cssText="position:absolute;left:50%;top:"+(w*.028)+"px;width:"+(w*.32)+"px;height:"+(w*.094)+"px;margin-left:-"+(w*.16)+"px;border-radius:"+(w*.047)+"px;background:#000;z-index:60;pointer-events:none";el.appendChild(i)})}run();addEventListener("load",run);addEventListener("resize",run);addEventListener("hashchange",function(){setTimeout(run,80)});if(window.MutationObserver)new MutationObserver(function(){run()}).observe(document.body,{subtree:true,attributes:true,attributeFilter:["hidden"]});if(document.fonts&&document.fonts.ready)document.fonts.ready.then(run);setTimeout(run,500)})();</script>`;
for (const f of files) {
  let s = readFileSync(f, "utf8");
  s = s.replace(/<style id="phone-island">[\s\S]*?<\/style>/, "").replace(/<script id="phone-island-js">[\s\S]*?<\/script>/, "");
  if (dc) s = s.replace("</head>", DC_CSS + "</head>");
  if (sel) s = s.replace("</body>", JS(sel) + "</body>");
  writeFileSync(f, s); console.log(`${f}: island ${dc ? "(.dc-imp css)" : "script for " + sel}`);
}
