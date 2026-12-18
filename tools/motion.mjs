#!/usr/bin/env node
// Light, modern motion for a built case page (pilot: Titra, Dec 15 2026).
//  - Blocks of each module rise in softly (fade + 24px + slight blur) as they enter the view, staggered.
//  - Key numbers count up once when seen: "45%→55%" counts the second value up from the first,
//    "64.8%" or "≈ $720K" count from zero. Zeros and "<24 h"-style values stay as they are.
//  - Result bars grow from their baseline marker (or from zero) to the value, the bubble rides along.
//  - Result cards lift a little on hover; phones drift a few pixels against the scroll (CSS scroll timeline).
//  - prefers-reduced-motion turns all of it off; without JS the page is the static page.
// Usage: node tools/motion.mjs cases/<slug>/index.html --count ".kp .big,.rs .big" [--cards ".kp>div"] [--drift ".ph"]
import fs from "node:fs";

const args = process.argv.slice(2);
const file = args.find(a => !a.startsWith("--") && !args[args.indexOf(a) - 1]?.startsWith("--"));
const opt = (k, d) => { const i = args.indexOf("--" + k); return i >= 0 ? args[i + 1] : d; };
const COUNT = opt("count", ".big,.big2");
const CARDS = opt("cards", "");
const DRIFT = opt("drift", "");

const css = `<style id="case-motion">
html.mo #main section[aria-label^="Module"]>*>*:not(.mo-skip){opacity:0;transform:translate3d(0,24px,0);filter:blur(6px);transition:opacity .9s cubic-bezier(.2,.7,.2,1) var(--mo-d,0ms),transform .9s cubic-bezier(.2,.7,.2,1) var(--mo-d,0ms),filter .9s cubic-bezier(.2,.7,.2,1) var(--mo-d,0ms),translate .6s cubic-bezier(.22,1,.36,1) 0s,box-shadow .6s cubic-bezier(.22,1,.36,1) 0s}
html.mo #main section[aria-label^="Module"]>*>*.mo-in{opacity:1;transform:none;filter:none}
html.mo .mo-bar{transition:width 1.4s cubic-bezier(.25,1,.5,1),left 1.4s cubic-bezier(.25,1,.5,1)}
.mo-num{font-variant-numeric:tabular-nums}
${CARDS ? `${CARDS.split(",").map(s => "#main " + s.trim()).join(",")}{transition:translate .6s cubic-bezier(.22,1,.36,1),box-shadow .6s cubic-bezier(.22,1,.36,1)}
@media (hover:hover){${CARDS.split(",").map(s => "#main " + s.trim() + ":hover").join(",")}{translate:0 -4px;box-shadow:0 30px 70px rgba(39,56,105,.12)}}` : ""}
${DRIFT ? `@supports (animation-timeline: view()){${DRIFT.split(",").map(s => "#main " + s.trim()).join(",")}{animation:mo-drift linear both;animation-timeline:view();animation-range:cover}}
@keyframes mo-drift{from{translate:0 18px}to{translate:0 -18px}}` : ""}
@media (prefers-reduced-motion:reduce){html.mo #main section[aria-label^="Module"]>*>*{opacity:1!important;transform:none!important;filter:none!important;transition:none!important;translate:none!important}${CARDS ? CARDS.split(",").map(s => "#main " + s.trim()).join(",") + "{translate:none!important;transition:none!important}" : ""}${DRIFT ? DRIFT.split(",").map(s => "#main " + s.trim()).join(",") + "{animation:none!important}" : ""}}
</style>
<script id="case-motion-head">if(!matchMedia('(prefers-reduced-motion: reduce)').matches)document.documentElement.classList.add('mo')</script>`;

const js = `<script id="case-motion-js">(function(){
var root=document.documentElement;if(!root.classList.contains('mo')||!('IntersectionObserver' in window)){root.classList.remove('mo');return}
var COUNT=${JSON.stringify(COUNT)};
function ease(t){return 1-Math.pow(1-t,4)}
function fmt(v,src){var d=(src.split('.')[1]||'').length;var s=v.toFixed(d);if(src.indexOf(',')>=0){var p=s.split('.');p[0]=p[0].replace(/\\B(?=(\\d{3})+(?!\\d))/g,',');s=p.join('.')}return s}
function counter(el){var tn=null,ar=null,pre='';for(var c=el.firstChild;c;c=c.nextSibling){if(c.nodeType===1&&c.classList.contains('kpi-arr')){ar=c;break}}var n0=el.firstChild;if(ar){for(var q=el.firstChild;q!==ar;q=q.nextSibling)pre+=q.textContent;n0=ar.nextSibling;if(!/\\d/.test(pre))ar=null}for(var n=n0;n;n=n.nextSibling){if(n.nodeType===3&&/\\d/.test(n.nodeValue)){tn=n;break}}if(!tn)return null;var t=tn.nodeValue;if(ar){el.dataset.moFrom=(pre.match(/[\\d][\\d.,]*/)||['0'])[0].replace(/,/g,'')}
 if(/^\\s*</.test(t)||/^\\s*[<\\u2264]/.test(el.textContent))return null;var to,from,head='',tail='',src;
 var a=t.indexOf('\\u2192');
 if(a>=0){var left=t.slice(0,a+1),right=t.slice(a+1);var m=right.match(/[\\d][\\d.,]*/);var f=left.match(/[\\d][\\d.,]*/);if(!m||!f)return null;src=m[0];to=parseFloat(src.replace(/,/g,''));from=parseFloat(f[0].replace(/,/g,''));head=left+right.slice(0,m.index);tail=right.slice(m.index+src.length)}
 else{var m2=t.match(/[\\d][\\d.,]*/);if(!m2)return null;src=m2[0];to=parseFloat(src.replace(/,/g,''));from=el.dataset.moFrom?parseFloat(el.dataset.moFrom):0;head=t.slice(0,m2.index);tail=t.slice(m2.index+src.length)}
 if(!to&&to!==0||to===0||from===to)return null;
 if(!el.hasAttribute('aria-label'))el.setAttribute('aria-label',el.textContent.trim());tn.nodeValue=head+fmt(from,src)+tail;
 return function(){el.classList.add('mo-num');var t0=performance.now(),D=1400;(function step(now){var k=Math.max(0,Math.min(1,(now-t0)/D));tn.nodeValue=head+fmt(from+(to-from)*ease(k),src)+tail;if(k<1)requestAnimationFrame(step);else{tn.nodeValue=t;el.classList.remove('mo-num')}})(t0)}}
function bar(b){var fill=b.querySelector('.bfill');if(!fill)return null;var w=fill.style.width,fr=b.querySelector('.bfrom'),bub=b.querySelector('.bub');var start=fr?fr.style.left:'0%';
 fill.classList.add('mo-bar');fill.style.width=start;var bl=null;if(bub){bl=bub.style.left;bub.classList.add('mo-bar');bub.style.left='calc('+start+' - 25px)'}
 if(bub&&fr){var fb=(fr.textContent.match(/[\\d.]+/)||[])[0];if(fb)bub.dataset.moFrom=fb}var c=bub?counter(bub):null;
 return function(){fill.style.width=w;if(bub)bub.style.left=bl;if(c)c()}}
var io=new IntersectionObserver(function(es){es.forEach(function(e){if(!e.isIntersecting)return;io.unobserve(e.target);var el=e.target;el.classList.add('mo-in');(el.__mo||[]).forEach(function(f){setTimeout(f,250)})})},{rootMargin:'0px 0px -12% 0px',threshold:0.12});
document.querySelectorAll('#main section[aria-label^="Module"]>*').forEach(function(mod){var kids=[].slice.call(mod.children),i=0;
 kids.forEach(function(k){var cs=getComputedStyle(k);var bm=cs.backgroundColor.match(/rgba?\\(([^)]+)\\)/),ba=bm?(bm[1].split(',')[3]===undefined?1:parseFloat(bm[1].split(',')[3])):0;/* a full-width block that paints its own colour (a lime or black closing block) never fades: the white module under it would show for a second beside the coloured side fields */if((k.offsetWidth>=1300&&k.offsetHeight>=mod.offsetHeight*.9)||(k.offsetWidth>=1300&&k.offsetHeight>=400&&ba>=.9)||(!k.textContent.trim()&&!k.querySelector('img,svg,video,canvas,picture')&&(k.offsetWidth>=240||k.offsetHeight>=240)&&!/url\\(/.test(cs.backgroundImage))){k.classList.add('mo-skip');return}
  k.style.setProperty('--mo-d',Math.min(i*70,420)+'ms');i++;k.__mo=[];
  k.querySelectorAll(COUNT).forEach(function(n){var f=counter(n);if(f)k.__mo.push(f)});
  if(k.matches&&k.matches(COUNT)){var f0=counter(k);if(f0)k.__mo.push(f0)}
  k.querySelectorAll('.bar').forEach(function(b){var f=bar(b);if(f)k.__mo.push(f)});
  io.observe(k)})});
})();</script>`;

let s = fs.readFileSync(file, "utf8");
s = s.replace(/<style id="case-motion">[\s\S]*?<\/style>\s*<script id="case-motion-head">[\s\S]*?<\/script>/, "");
s = s.replace(/<script id="case-motion-js">[\s\S]*?<\/script>/, "");
s = s.replace("</head>", css + "\n</head>");
s = s.replace(/<\/body>(?![\s\S]*<\/body>)/, js + "\n</body>");
fs.writeFileSync(file, s);
console.log(`${file}: motion added (count: ${COUNT}${CARDS ? `; cards: ${CARDS}` : ""}${DRIFT ? `; drift: ${DRIFT}` : ""})`);
