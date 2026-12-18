#!/usr/bin/env node
// Post-process a built demo (cases/<slug>/demo/index.html). Owner's rules, Dec 16 2026:
//  1. Screens inside a demo are fixed: nothing scrolls inside a phone or laptop screen, so content
//     never slides under the camera and the outline around the next control stays on its control.
//  2. Card previews are pictures: hovering a card lifts the card only; nothing inside its preview
//     reacts (no hover tints, no dark arrow buttons inside the screen). A preview is .pv-prev (demo-cards.mjs
//     adds it) or, failing that, any imported screen (.dc-imp) inside a card.
//  3. The card's own arrow fills dark on hover (class pv-arrow on the overview card's round arrow).
//  4. Buttons that denest() turned into <span> inside card previews keep a button's centred label.
//  5. Nothing jumps between screens: tab labels in an app's top nav (.navp) keep the width of their
//     semibold active state, so switching the active tab never shifts the other tabs by a pixel.
//  6. The outline around the next control sits on that control in every browser (Mac too): each outline link
//     carries data-hk = the index of its control in slide.querySelectorAll('*') (tools/hot-anchor.mjs bakes it
//     from tools/hot-map.html), and a small script sizes the outline from the control's real box on every
//     slide change, with one ring position for all demos: the dashed line runs 2 to 4 px outside the control.
// Idempotent. Usage: node tools/demo-polish.mjs cases/<slug>/demo/index.html [...]
import fs from "node:fs";

const ID = "demo-polish";
const CSS = `<style id="${ID}">
.slide:not(.screen),.slide:not(.screen)>:first-child{overflow:visible!important}
.slide [style*="overflow-y: auto"],.slide [style*="overflow-y:auto"],.slide [style*="overflow: auto"],.slide [style*="overflow:auto"],.slide [style*="overflow-y: scroll"],.slide [style*="overflow-y:scroll"],.slide [style*="overflow-x: auto"],.slide [style*="overflow-x:auto"]{overflow:hidden!important}
.slide a.pv-hcard *,.slide .pv-hcard .pv-prev,.slide .pv-hcard .pv-prev *,.slide .pv-hcard .dc-imp,.slide .pv-hcard .dc-imp *{pointer-events:none!important}
.slide [data-btn]{display:inline-flex;align-items:center;justify-content:center;text-align:center}
.slide .navp>[data-t]{display:inline-grid!important;justify-items:center;align-content:center}
.slide .navp>[data-t]::before{content:attr(data-t);font-weight:600;height:0;overflow:hidden;visibility:hidden}
</style>`;

const HOT_ID = "hot-fit";
const HOT = `<script id="${HOT_ID}">(function(){
var RING=4;
function fit(sl){
  var all=null;
  [].forEach.call(sl.querySelectorAll("a[data-hk]"),function(h){
    all=all||sl.querySelectorAll("*");
    var t=all[+h.getAttribute("data-hk")],p=h.offsetParent;
    if(!t||!p||!t.getBoundingClientRect().width)return;
    var pr=p.getBoundingClientRect(),cp=getComputedStyle(p),pw=parseFloat(cp.width);if(cp.boxSizing==="content-box")pw+=(parseFloat(cp.paddingLeft)||0)+(parseFloat(cp.paddingRight)||0)+(parseFloat(cp.borderLeftWidth)||0)+(parseFloat(cp.borderRightWidth)||0);var k=pr.width/(pw||p.offsetWidth)||1,r=t.getBoundingClientRect(),cs=getComputedStyle(h);
    var g=cs.outlineStyle==="dashed"?RING-(parseFloat(cs.outlineWidth)||2):RING;
    var w=r.width/k,ht=r.height/k,tr=parseFloat(getComputedStyle(t).borderTopLeftRadius)||0,tk=(t.offsetWidth?r.width/t.offsetWidth:1)/k;
    h.style.boxSizing="border-box";
    h.style.left=((r.left-pr.left)/k-p.clientLeft-g)+"px";
    h.style.top=((r.top-pr.top)/k-p.clientTop-g)+"px";
    h.style.width=(w+2*g)+"px";
    h.style.height=(ht+2*g)+"px";
    if(tr>0)h.style.borderRadius=(Math.min(tr*tk,Math.min(w,ht)/2)+g)+"px";
  });
}
function run(){[].forEach.call(document.querySelectorAll(".slide"),function(sl){if(sl.offsetParent||sl.getClientRects().length)fit(sl);});}
function later(){requestAnimationFrame(function(){requestAnimationFrame(run);});}
addEventListener("hashchange",later);addEventListener("resize",later);addEventListener("load",later);
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(later);
later();setTimeout(run,600);
if(window.MutationObserver)new MutationObserver(later).observe(document.body,{subtree:true,attributes:true,attributeFilter:["hidden"]});
})();</script>`;

for (const file of process.argv.slice(2)) {
  let s = fs.readFileSync(file, "utf8");
  // the card's own arrow fills on hover, never an arrow-styled control inside the card's screen preview
  s = s.replace(/(\.slide (?:a\.pv-hcard:hover|\.pv-hcard:has\(> \.pv-ovl:hover\)) \.pv-arrow)(?!:not)/g, "$1:not(.pv-prev *)");
  // ...also when the preview has no pv-prev class: the screens inside a card are always imported (.dc-imp)
  s = s.replace(/(\.slide (?:a\.pv-hcard:hover|\.pv-hcard:has\(> \.pv-ovl:hover\)) \.pv-arrow:not\(\.pv-prev \*\))(?!:not\(\.dc-imp)/g, "$1:not(.dc-imp *)");
  // the runtime never tags a round icon button inside a preview screen as the card's arrow (Carefill, Dec 16 2026)
  s = s.replace('if (isArrow(e)) e.classList.add("pv-arrow");', 'if (isArrow(e) && !e.closest(".pv-prev,.dc-imp")) e.classList.add("pv-arrow");');
  // the card's own round arrow (bottom-right of an overview card) is the one that fills on hover
  s = s.replace(/(<span class="pv-bot"><span>[^<]*<\/span>)<i>/g, '$1<i class="pv-arrow">');
  // ex-buttons inside card links: a span with a fixed height and padding but no display of its own
  let nBtn = 0;
  s = s.replace(/<a class="pv-[^"]*"[\s\S]*?<\/a>/g, card => card.replace(/<span style="(?![^"]*display\s*:)([^"]*height:\s*\d[^"]*padding[^"]*|[^"]*padding[^"]*height:\s*\d[^"]*)"/g, (m, st) => { nBtn++; return `<span data-btn style="${st}"`; }));
  // tab labels reserve their semibold width (rule 5)
  s = s.replace(/(<div class="[^"]*\bnavp\b[^"]*">)([\s\S]*?)(<\/div>)/g, (m, a, inner, z) =>
    a + inner.replace(/<(a|span)((?: [a-z-]+="[^"]*")*)>([^<]+)<\/\1>/g, (t, tag, attrs, txt) =>
      attrs.includes("data-t=") ? t : `<${tag}${attrs} data-t="${txt.replace(/"/g, "&quot;")}">${txt}</${tag}>`) + z);
  s = s.includes(`id="${HOT_ID}"`) ? s.replace(new RegExp(`<script id="${HOT_ID}">[\\s\\S]*?</script>`), () => HOT) : s.replace("</body>", HOT + "\n</body>");
  s = s.includes(`id="${ID}"`) ? s.replace(new RegExp(`<style id="${ID}">[\\s\\S]*?</style>`), () => CSS) : s.replace("</head>", CSS + "\n</head>");
  fs.writeFileSync(file, s);
  console.log(`${file}: ${nBtn} button labels centred`);
}
