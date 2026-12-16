#!/usr/bin/env node
// Post-process a built demo (cases/<slug>/demo/index.html). Owner's rules, Dec 16 2026:
//  1. Screens inside a demo are fixed: nothing scrolls inside a phone or laptop screen, so content
//     never slides under the camera and the outline around the next control stays on its control.
//  2. Card previews are pictures: hovering a card lifts the card only; nothing inside its preview
//     reacts (no hover tints, no dark arrow buttons inside the screen).
//  3. The card's own arrow fills dark on hover (class pv-arrow on the overview card's round arrow).
//  4. Buttons that denest() turned into <span> inside card previews keep a button's centred label.
//  5. Nothing jumps between screens: tab labels in an app's top nav (.navp) keep the width of their
//     semibold active state, so switching the active tab never shifts the other tabs by a pixel.
// Idempotent. Usage: node tools/demo-polish.mjs cases/<slug>/demo/index.html [...]
import fs from "node:fs";

const ID = "demo-polish";
const CSS = `<style id="${ID}">
.slide:not(.screen),.slide:not(.screen)>:first-child{overflow:visible!important}
.slide [style*="overflow-y: auto"],.slide [style*="overflow-y:auto"],.slide [style*="overflow: auto"],.slide [style*="overflow:auto"],.slide [style*="overflow-y: scroll"],.slide [style*="overflow-y:scroll"],.slide [style*="overflow-x: auto"],.slide [style*="overflow-x:auto"]{overflow:hidden!important}
.slide a.pv-hcard *,.slide .pv-hcard .pv-prev,.slide .pv-hcard .pv-prev *{pointer-events:none!important}
.slide [data-btn]{display:inline-flex;align-items:center;justify-content:center;text-align:center}
.slide .navp>[data-t]{display:inline-grid!important;justify-items:center;align-content:center}
.slide .navp>[data-t]::before{content:attr(data-t);font-weight:600;height:0;overflow:hidden;visibility:hidden}
</style>`;

for (const file of process.argv.slice(2)) {
  let s = fs.readFileSync(file, "utf8");
  // the card's own arrow fills on hover, never an arrow-styled control inside the card's screen preview
  s = s.replace(/(\.slide (?:a\.pv-hcard:hover|\.pv-hcard:has\(> \.pv-ovl:hover\)) \.pv-arrow)(?!:not)/g, "$1:not(.pv-prev *)");
  // the card's own round arrow (bottom-right of an overview card) is the one that fills on hover
  s = s.replace(/(<span class="pv-bot"><span>[^<]*<\/span>)<i>/g, '$1<i class="pv-arrow">');
  // ex-buttons inside card links: a span with a fixed height and padding but no display of its own
  let nBtn = 0;
  s = s.replace(/<a class="pv-[^"]*"[\s\S]*?<\/a>/g, card => card.replace(/<span style="(?![^"]*display\s*:)([^"]*height:\s*\d[^"]*padding[^"]*|[^"]*padding[^"]*height:\s*\d[^"]*)"/g, (m, st) => { nBtn++; return `<span data-btn style="${st}"`; }));
  // tab labels reserve their semibold width (rule 5)
  s = s.replace(/(<div class="[^"]*\bnavp\b[^"]*">)([\s\S]*?)(<\/div>)/g, (m, a, inner, z) =>
    a + inner.replace(/<(a|span)((?: [a-z-]+="[^"]*")*)>([^<]+)<\/\1>/g, (t, tag, attrs, txt) =>
      attrs.includes("data-t=") ? t : `<${tag}${attrs} data-t="${txt.replace(/"/g, "&quot;")}">${txt}</${tag}>`) + z);
  s = s.includes(`id="${ID}"`) ? s.replace(new RegExp(`<style id="${ID}">[\\s\\S]*?</style>`), () => CSS) : s.replace("</head>", CSS + "\n</head>");
  fs.writeFileSync(file, s);
  console.log(`${file}: ${nBtn} button labels centred`);
}
