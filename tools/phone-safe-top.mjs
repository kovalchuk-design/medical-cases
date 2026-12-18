#!/usr/bin/env node
// Island clearance (owner, Dec 18 2026): on every phone screen the first content (text, pill, round button)
// starts at least 12pt (on a 393pt screen) below the Dynamic Island, i.e. at 15.27% of the screen width.
// Injects <script id="phone-safe-top-js"> that finds each phone screen, measures the first content and, if it is
// closer, adds the missing space to the padding-top of the box that holds it (height stays, content below compresses).
// The same shift (in pt on a 393pt screen) is applied to every phone of a case, so the first rows of consecutive screens stay on one line
// (a per-screen correction made screens jump). Pick N = 12 - (smallest gap measured in the case). Idempotent.
// Usage: node tools/phone-safe-top.mjs --shift <N> <html files…>
import fs from 'node:fs';
const SHIFT = +(process.argv[process.argv.indexOf('--shift') + 1] || 0);
if (!(SHIFT > 0)) { console.error('usage: phone-safe-top.mjs --shift <pt> files'); process.exit(1); }
const JS = `(function(){var BASE=393,SHIFT=__SHIFT__;
function isPhone(e){var r=e.getBoundingClientRect(),k=getComputedStyle(e);if(r.width<150||r.width>470||r.height<330)return false;var a=r.width/r.height;if(a<.4||a>.6)return false;if(parseFloat(k.borderTopLeftRadius)<22||!/hidden|clip/.test(k.overflow))return false;return true}
function inScreen(e){for(var q=e.parentElement;q;q=q.parentElement){var r=q.getBoundingClientRect();if(r.width>=900&&r.width<=1300&&r.height<=900&&parseFloat(getComputedStyle(q).borderTopLeftRadius)>=8&&parseFloat(getComputedStyle(q).borderTopLeftRadius)<=20&&/hidden|clip/.test(getComputedStyle(q).overflow))return true}return false}
function tilted(e){for(var q=e;q;q=q.parentElement){var t=getComputedStyle(q).transform;if(/matrix3d/.test(t))return true;var m=t.match(/matrix\\(([^)]+)\\)/);if(m){var v=m[1].split(",").map(Number);if(Math.abs(v[1])>.02||Math.abs(v[2])>.02)return true}}return false}
function first(e,r){var min=1e9,el=null,tw=document.createTreeWalker(e,4),n;
while((n=tw.nextNode())){if(!n.nodeValue.trim())continue;var p=n.parentElement;if(p.closest(".phone-island")||getComputedStyle(p).visibility==="hidden")continue;var rg=document.createRange();rg.selectNode(n);var rc=rg.getClientRects();for(var i=0;i<rc.length;i++){var c=rc[i];if(c.width<2||c.height<4)continue;if(c.top<min){min=c.top;el=p}}}
e.querySelectorAll("*").forEach(function(d){if(d.closest("[hidden]")||d.closest(".phone-island")||d.classList.contains("phone-island"))return;var dr=d.getBoundingClientRect(),k=getComputedStyle(d);if(dr.width<8||dr.height<8||dr.width>r.width*.9)return;if(dr.top<r.top+r.width*.05||dr.top>r.top+r.width*.5)return;var vis=(k.backgroundColor!=="rgba(0, 0, 0, 0)"||parseFloat(k.borderTopWidth)>0)&&k.visibility!=="hidden";if(vis&&dr.top<min){min=dr.top;el=d}});
return el?{top:min,el:el}:null}
function fix(e){var r=e.getBoundingClientRect(),k=e.offsetWidth?r.width/e.offsetWidth:1;var f=first(e,r);if(!f)return;var a=null;
for(var q=f.el;q&&q!==e;q=q.parentElement){var qr=q.getBoundingClientRect();if(Math.abs(qr.top-r.top)<=3*k){if(parseFloat(getComputedStyle(q).paddingTop)>0){a=q;break}if(!a)a=q}}
if(!a||a.getAttribute("data-safe-top"))return;var ar=a.getBoundingClientRect(),ka=a.offsetWidth?ar.width/a.offsetWidth:k,want=SHIFT*(r.width/BASE),target=f.top+want,h=a.offsetHeight,pt=parseFloat(getComputedStyle(a).paddingTop)||0,add=want/ka,ratio=1;a.setAttribute("data-safe-top","1");
for(var it=0;it<4;it++){a.style.setProperty("padding-top",(pt+add)+"px","important");if(a.offsetHeight>h+.5){a.style.setProperty("box-sizing","border-box","important");a.style.setProperty("height",h+"px","important")}
var g=first(e,e.getBoundingClientRect());if(!g)break;var need=target-g.top;if(Math.abs(need)<.5)break;var got=g.top-f.top;ratio=got>.5?got/(add*ka):ratio;add+=need/ka/Math.max(ratio,.2)}}
function run(){document.querySelectorAll("*").forEach(function(e){if(!e.offsetWidth||!isPhone(e))return;for(var p=e.parentElement;p;p=p.parentElement)if(isPhone(p))return;if(tilted(e)||inScreen(e))return;fix(e)})}
run();addEventListener("load",function(){run();setTimeout(run,300)});addEventListener("resize",run);addEventListener("hashchange",function(){setTimeout(run,80);setTimeout(run,400)});
if(window.MutationObserver)new MutationObserver(function(){setTimeout(run,60)}).observe(document.body,{subtree:true,attributes:true,attributeFilter:["hidden"]});
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(run);setTimeout(run,600)})();`;
for (const f of process.argv.slice(2).filter((a, i, v) => !a.startsWith('--') && v[i - 1] !== '--shift')) {
  let s = fs.readFileSync(f, 'utf8');
  s = s.replace(/<script id="phone-safe-top-js">[\s\S]*?<\/script>/, '');
  if (!s.includes('</body>')) { console.log('skip (no </body>)', f); continue; }
  s = s.replace('</body>', `<script id="phone-safe-top-js">${JS.replace("__SHIFT__", SHIFT)}</script></body>`);
  fs.writeFileSync(f, s); console.log('safe-top', f);
}
