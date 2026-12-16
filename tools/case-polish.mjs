#!/usr/bin/env node
// Post-process a built case page (cases/<slug>/index.html) so it reads as one static web page:
//  1. Screens are pictures, not apps: links, buttons and fields inside <main> do nothing
//     (no hand cursor, no tel:/href, not focusable). Header, demo button and footer are untouched.
//  2. Nothing scrolls inside a phone or a laptop: inner scroll areas are fixed (no content sliding
//     under the camera).
//  3. Shadows are not cut at the edge of a 1400px module: when an element's box-shadow runs past
//     its module, the module (and its band) may paint that far, and the band sits above the next one.
//  4. In a big "A→B" number the arrow is set at half the size of the digits (owner, Dec 16 2026):
//     the → between two numbers at the start of an element is wrapped in <span class="kpi-arr">.
// Idempotent. Usage: node tools/case-polish.mjs cases/<slug>/index.html [...]
import fs from "node:fs";

const STYLE_ID = "case-polish";
const CSS = `<style id="${STYLE_ID}">
#main a,#main button,#main input,#main select,#main textarea,#main label,#main [role=button],#main [role=radio],#main [role=tab]{pointer-events:none!important;cursor:default!important}
#main [style*="overflow-y: auto"],#main [style*="overflow-y:auto"],#main [style*="overflow: auto"],#main [style*="overflow:auto"],#main [style*="overflow-y: scroll"],#main [style*="overflow-y:scroll"],#main [style*="overflow: scroll"],#main [style*="overflow:scroll"],#main [style*="overflow-x: auto"],#main [style*="overflow-x:auto"]{overflow:hidden!important}
.band.sh-bleed,.band.sh-bleed>.wrap{overflow:visible!important}
.band.sh-bleed{z-index:1}
#main .kpi-arr{display:inline-block;font-size:.5em;vertical-align:.2em;margin:0 .18em;letter-spacing:0}
</style>`;

function px(v) { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; }

// largest extent of a box-shadow list past the element box: {t,r,b,l}
function shadowExtent(value) {
  const out = { t: 0, r: 0, b: 0, l: 0 };
  // split on commas that are not inside parentheses
  const parts = []; let depth = 0, cur = "";
  for (const ch of value) {
    if (ch === "(") depth++; if (ch === ")") depth--;
    if (ch === "," && depth === 0) { parts.push(cur); cur = ""; } else cur += ch;
  }
  parts.push(cur);
  for (const p of parts) {
    if (/inset/.test(p)) continue;
    const nums = p.replace(/rgba?\([^)]*\)|#[0-9a-f]+/gi, "").match(/-?\d*\.?\d+px|\b0\b/g) || [];
    const [x = 0, y = 0, blur = 0, spread = 0] = nums.map(px);
    const reach = blur + spread;
    out.t = Math.max(out.t, reach - y); out.b = Math.max(out.b, reach + y);
    out.l = Math.max(out.l, reach - x); out.r = Math.max(out.r, reach + x);
  }
  return out;
}

function polish(file) {
  let s = fs.readFileSync(file, "utf8");
  const start = s.indexOf('<main id="main"');
  const end = s.lastIndexOf("</main>");
  if (start < 0 || end < 0) { console.log(file, "no main, skipped"); return; }
  let mainHtml = s.slice(start, end);

  // 4. half-size arrow in "A→B" numbers (element text starts with a number, then →, then a number)
  let nArr = 0;
  mainHtml = mainHtml.replace(/(<(?:span|p|div|b|strong)\b[^>]*>\s*[≈~$<]?\s*[\d][\d.,]*\s*[%x×]?)\s*→\s*(?=[$<]?\s*\d)/g, (m, head) => {
    nArr++; return `${head.replace(/\s+$/, "")}<span class="kpi-arr">→</span>`;
  });

  // 1. inert links and controls
  let nLinks = 0, nCtl = 0;
  mainHtml = mainHtml.replace(/<a\b([^>]*)>/g, (m, attrs) => {
    if (!/\shref=/.test(attrs)) return m;
    nLinks++;
    attrs = attrs.replace(/\s(href|target|rel|download)="[^"]*"/g, "");
    return `<a${attrs}>`;
  });
  mainHtml = mainHtml.replace(/<(button|input|select|textarea)\b([^>]*?)(\/?)>/g, (m, tag, attrs, slash) => {
    if (/\stabindex=/.test(attrs)) return m;
    nCtl++;
    let extra = ' tabindex="-1"';
    if ((tag === "input" || tag === "textarea") && !/\sreadonly/.test(attrs)) extra += " readonly";
    return `<${tag}${attrs}${extra}${slash}>`;
  });

  // 3. shadows past the module box
  let nBands = 0;
  mainHtml = mainHtml.replace(/<div class="band([^"]*)"([^>]*)>(<div class="wrap"><section aria-label="Module \d+"><div[^>]*?style="[^"]*?height:\s*([\d.]+)px[^"]*"[^>]*>)([\s\S]*?)(?=<div class="band|$)/g,
    (m, cls, rest, head, hStr, body) => {
      const H = px(hStr), W = 1400;
      const need = { t: 0, r: 0, b: 0, l: 0 };
      const re = /style="([^"]*box-shadow:[^"]*)"/g; let mm;
      while ((mm = re.exec(body))) {
        const st = mm[1];
        const L = st.match(/(?:^|;)\s*left:\s*(-?[\d.]+)px/), T = st.match(/(?:^|;)\s*top:\s*(-?[\d.]+)px/);
        const Wd = st.match(/(?:^|;)\s*width:\s*([\d.]+)px/), Ht = st.match(/(?:^|;)\s*height:\s*([\d.]+)px/);
        if (!L || !T || !Wd || !Ht) continue;           // only absolutely placed boxes in module coordinates
        const x = px(L[1]), y = px(T[1]), w = px(Wd[1]), h = px(Ht[1]);
        if (x < 0 || y < 0 || x + w > W || y + h > H) continue; // the box itself is cropped by design
        const sh = shadowExtent(st.match(/box-shadow:\s*([^;]+)/)[1]);
        need.t = Math.max(need.t, sh.t - y); need.b = Math.max(need.b, y + h + sh.b - H);
        need.l = Math.max(need.l, sh.l - x); need.r = Math.max(need.r, x + w + sh.r - W);
      }
      if (Math.max(need.t, need.r, need.b, need.l) <= 1 || /sh-bleed/.test(cls)) return m;
      nBands++;
      const c = v => (v > 1 ? `-${Math.ceil(v) + 4}px` : "0");
      const clip = `overflow:visible!important;clip-path:inset(${c(need.t)} ${c(need.r)} ${c(need.b)} ${c(need.l)})`;
      const head2 = head.replace(/(<section aria-label="Module \d+"><div[^>]*?style=")/, `$1${clip};`);
      // a shadow that runs down must paint over the next band, which is later in the page: earlier bands sit higher
      const n = +(head.match(/Module (\d+)/) || [0, 0])[1];
      const z = need.b > 1 ? 200 - n : 1;
      const rest2 = /style="/.test(rest) ? rest.replace(/style="/, `style="z-index:${z};`) : ` style="z-index:${z}"${rest}`;
      return `<div class="band${cls} sh-bleed"${rest2}>${head2}${body}`;
    });

  s = s.slice(0, start) + mainHtml + s.slice(end);
  if (s.includes(`id="${STYLE_ID}"`)) s = s.replace(new RegExp(`<style id="${STYLE_ID}">[\\s\\S]*?</style>`), () => CSS);
  else s = s.replace("</head>", CSS + "\n</head>");
  fs.writeFileSync(file, s);
  console.log(`${file}: ${nArr} big arrows halved, ${nLinks} links and ${nCtl} controls made static, ${nBands} band(s) let shadows through`);
}

for (const f of process.argv.slice(2)) polish(f);
