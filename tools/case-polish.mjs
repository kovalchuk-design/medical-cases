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
//  5. Full-bleed photos and textures (owner's rule: every background runs the full window width).
//     A photo that covers its module (an <img> with object-fit:cover, or a layer with a raster url()
//     background) is moved from the 1400px module onto its band: <img class="band-photo"> /
//     <div class="band-photo">, left:0;right:0, the band's height, object-fit:cover; any full-size
//     overlay layers right after it (legibility gradients) move with it, and the module's own
//     background becomes transparent so the text stays in place over the photo. The wider crop at
//     1920/2560px cuts the photo vertically: set the crop with --photo-pos "<module n>=<x y>" (e.g.
//     "3=50% 0%" keeps heads in frame) and check it at 1920 and 2560px.
//     A repeating texture that covers its module (repeating-linear-gradient line grid, tiled url())
//     gets a copy on the band (<div class="band-tex">) aligned to the module's own tiles, so the
//     grid runs on into the side fields. Bands marked .bleed (dc-to-case --bleed) are left alone.
// Result bars: the label over a bar ends 23px above the track (12px clear of the knob); the bar moves 8px down into the card padding so card heights stay the same, clear of the 50px knob and its shadow (owner, Dec 17 2026).
// Idempotent. Usage: node tools/case-polish.mjs cases/<slug>/index.html [...] [--photo-pos "3=50% 0%;7=50% 20%"]
import fs from "node:fs";

const STYLE_ID = "case-polish";
const CSS = `<style id="${STYLE_ID}">
#main a,#main button,#main input,#main select,#main textarea,#main label,#main [role=button],#main [role=radio],#main [role=tab]{pointer-events:none!important;cursor:default!important}
#main [style*="overflow-y: auto"],#main [style*="overflow-y:auto"],#main [style*="overflow: auto"],#main [style*="overflow:auto"],#main [style*="overflow-y: scroll"],#main [style*="overflow-y:scroll"],#main [style*="overflow: scroll"],#main [style*="overflow:scroll"],#main [style*="overflow-x: auto"],#main [style*="overflow-x:auto"]{overflow:hidden!important}
.band.sh-bleed,.band.sh-bleed>.wrap{overflow:visible!important}
.band.sh-bleed{z-index:1}
#main,.band.sh-bleed{overflow-x:clip!important}
#main .kpi-arr{display:inline-block;font-size:.5em;vertical-align:.2em;margin:0 .6em;letter-spacing:0}
#main .bar:has(>.bub){margin-top:38px!important;margin-bottom:-8px!important}#main .bar:has(>.bub)>.blab{top:-38px!important}#main .bar:has(>.bub)>.bfrom>b{top:-30px!important}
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

const argv = process.argv.slice(2);
const files = [], photoPos = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === "--photo-pos") { for (const kv of (argv[++i] || "").split(";")) { const [k, v] = kv.split("="); if (k && v) photoPos[k.trim()] = v.trim(); } }
  else files.push(argv[i]);
}

// style value of a property in an inline style ("left: 0px" and "left:0" alike)
const prop = (st, name) => { const m = st.match(new RegExp(`(?:^|;)\\s*${name}:\\s*([^;]+)`)); return m ? m[1].trim() : null; };
// does an absolutely placed layer cover the whole module (W x H)?
function covers(st, H) {
  if (/(?:^|;)\s*inset:\s*0(?:px)?\s*(?:;|$)/.test(st)) return true;
  const L = prop(st, "left"), T = prop(st, "top"), Wd = prop(st, "width"), Ht = prop(st, "height");
  return /^0(px)?$/.test(L || "") && /^0(px)?$/.test(T || "") && /^(100%|1400px)$/.test(Wd || "") && (Ht === "100%" || px(Ht) === H);
}
// the module root's leading childless layers: <img …> or <div …></div> / <i …></i>, in paint order
function leadingLayers(body) {
  const out = []; let pos = 0;
  for (;;) {
    const m = body.slice(pos).match(/^\s*(<img\b[^>]*>|<(div|i)\b[^>]*><\/\2>)/);
    if (!m) break;
    out.push({ html: m[1], start: pos + m[0].indexOf(m[1]), end: pos + m[0].length });
    pos += m[0].length;
  }
  return out;
}

// 5. full-bleed photos (moved to the band) and textures (copied to the band)
function bleedPhotos(mainHtml, counts) {
  return mainHtml.replace(/<div class="band([^"]*)"([^>]*)>([\s\S]*?)(<div class="wrap"><section aria-label="Module (\d+)">)(<(?:div|section)\b[^>]*>)([\s\S]*?)(?=<div class="band|$)/g,
    (m, cls, rest, pre, wrapHead, n, rootTag, body) => {
      if (/\bbleed\b/.test(cls) || /class="band-tex"/.test(pre)) return m;
      const rootSt = (rootTag.match(/style="([^"]*)"/) || [])[1] || "";
      const H = px(prop(rootSt, "height"));
      if (!H) return m;
      const leading = leadingLayers(body);
      const layers = leading.filter(l => { const st = (l.html.match(/style="([^"]*)"/) || [])[1] || ""; return covers(st, H); });
      const style = l => (l.html.match(/style="([^"]*)"/) || [])[1] || "";
      const isPhoto = l => (/^<img\b/.test(l.html) && /object-fit:\s*cover/.test(style(l))) || /url\((?:&quot;|["'])?[^)]*\.(?:jpe?g|png|webp|avif)/i.test(style(l));
      const iPhoto = leading.findIndex(l => isPhoto(l) && layers.includes(l));
      if (iPhoto >= 0) {
        // move every covering layer from the first one through the photo and the overlays straight after it
        let last = iPhoto; while (last + 1 < leading.length && layers.includes(leading[last + 1])) last++;
        const moved = leading.slice(0, last + 1).filter(l => layers.includes(l));
        if (moved.length !== last + 1) return m;          // a non-covering layer sits under the photo: leave it to a person
        const pos = photoPos[n];
        const toBand = moved.map(l => {
          let st = style(l).replace(/(?:^|;)\s*(?:inset|left|right|top|bottom|width|height|position):[^;]*/g, "").replace(/^;+/, "");
          if (pos && isPhoto(l)) st = /object-position:/.test(st) ? st.replace(/object-position:\s*[^;]*/, `object-position:${pos}`) : /^<img/.test(l.html) ? st + `;object-position:${pos}` : st.replace(/background-position:\s*[^;]*/, "") + `;background-position:${pos}`;
          const tag = l.html.match(/^<(\w+)/)[1];
          const attrs = l.html.replace(/^<\w+/, "").replace(/\sstyle="[^"]*"/, "").replace(/\sclass="([^"]*)"/, "").replace(/><\/\w+>$|>$/, "");
          const cls2 = isPhoto(l) ? "band-photo" : "band-overlay";
          const aria = tag === "img" || /aria-hidden/.test(attrs) ? "" : ' aria-hidden="true"';
          const open = `<${tag} class="${cls2}"${attrs}${aria} style="position:absolute;left:0;right:0;top:0;width:100%;height:100%;pointer-events:none;${st.replace(/;\s*;/g, ";").replace(/^[\s;]+|[\s;]+$/g, "")}">`;
          return tag === "img" ? open : open + `</${tag}>`;
        }).join("");
        const body2 = body.slice(0, moved[0].start) + body.slice(moved[moved.length - 1].end);
        const rootTag2 = /style="[^"]*?background:/.test(rootTag) ? rootTag.replace(/(style="[^"]*?)(background:\s*[^;"]*)/, "$1background:transparent") : rootTag.replace(/style="([^"]*)"/, (_, v) => `style="${v.replace(/;?$/, ";")}background:transparent"`); // modules that paint through a class (Rounds .bhm)
        counts.photo++;
        return `<div class="band${cls}"${rest}>${pre}${toBand}${wrapHead}${rootTag2}${body2}`;
      }
      // textures: a copy on the band, tiles lined up with the module's
      const tex = layers.filter(l => /repeating-linear-gradient\(\s*(?:90deg|to right)/.test(style(l)) || /url\([^)]*\)/.test(style(l)) && /background-size:\s*\d/.test(style(l)));
      if (!tex.length) return m;
      const copies = tex.map(l => {
        const st = style(l);
        let P = 0;
        const g = st.match(/repeating-linear-gradient\(([^]*)\)/);
        if (g) P = Math.max(...(g[1].match(/(\d+(?:\.\d+)?)px/g) || ["0"]).map(px));
        else P = px((st.match(/background-size:\s*([\d.]+)px/) || [])[1]);
        if (!P) return "";
        const K = Math.ceil(2100 / P) * P;              // side reach, a whole number of tiles
        const bg = st.replace(/(?:^|;)\s*(?:inset|left|right|top|bottom|width|height|position|z-index):[^;]*/g, "").replace(/^;+/, "").replace(/;+$/, "");
        return `<div class="band-tex" aria-hidden="true" style="position:absolute;top:0;bottom:0;left:calc(50% - ${700 + K}px);width:${1400 + 2 * K}px;pointer-events:none;${bg}"></div>`;
      }).join("");
      if (!copies) return m;
      counts.tex++;
      return `<div class="band${cls}"${rest}>${pre}${copies}${wrapHead}${rootTag}${body}`;
    });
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
  mainHtml = mainHtml.replace(/<div class="band([^"]*)"([^>]*)>((?:<div [^>]*><\/div>)*<div class="wrap"><section aria-label="Module \d+"><(?:div|section)[^>]*?style="[^"]*?height:\s*([\d.]+)px[^"]*"[^>]*>)([\s\S]*?)(?=<div class="band|$)/g,
    (m, cls, rest, head, hStr, body) => {
      // re-run: undo this pass's own marks first, so the clip is worked out again from the current markup
      if (/\bsh-bleed\b/.test(cls)) {
        cls = cls.replace(/\s*\bsh-bleed\b/, "");
        rest = rest.replace(/z-index:\d+;?/, "").replace(/\sstyle=""/, "");
        head = head.replace(/overflow:visible!important;clip-path:inset\([^)]*\);/, "");
        m = `<div class="band${cls}"${rest}>${head}${body}`;
      }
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
      // a device or picture that runs past the 1400px column by design runs on to the window edge instead of being
      // cut in the middle of a wide screen (owner, Dec 16 2026: Carefill hero laptop). Full-size layers (0..1400) don't count.
      const cross = { l: false, r: false };
      const re2 = /style="([^"]*)"/g; let m2;
      while ((m2 = re2.exec(body))) {
        const st = m2[1];
        if (!/position:\s*absolute/.test(st)) continue;
        const L = st.match(/(?:^|;)\s*left:\s*(-?[\d.]+)px/), Wd = st.match(/(?:^|;)\s*width:\s*([\d.]+)px/);
        if (!L || !Wd) continue;
        const x = px(L[1]), w = px(Wd[1]);
        if (w >= 200 && x > 0 && x + w > W + 8) cross.r = true;
        if (w >= 200 && x < -8 && x + w < W) cross.l = true;
      }
      if (cross.r) need.r = Math.max(need.r, 2000);
      if (cross.l) need.l = Math.max(need.l, 2000);
      // a .bleed band (dc-to-case --bleed) keeps its own overflow: opening it lets its glows spill into the next band
      if (Math.max(need.t, need.r, need.b, need.l) <= 1 || /\bbleed\b/.test(cls)) return m;
      nBands++;
      const c = v => (v > 1 ? `-${Math.ceil(v) + 4}px` : "0");
      // a .bleed band's glows run past 1400px on purpose (dc-to-case --bleed): never clip its sides
      const side = v => (/\bbleed\b/.test(cls) ? "-2000px" : c(v));
      const clip = `overflow:visible!important;clip-path:inset(${c(need.t)} ${side(need.r)} ${c(need.b)} ${side(need.l)})`;
      const head2 = head.replace(/(<section aria-label="Module \d+"><(?:div|section)[^>]*?style=")/, `$1${clip};`);
      // a shadow that runs down must paint over the next band, which is later in the page: earlier bands sit higher
      const n = +(head.match(/Module (\d+)/) || [0, 0])[1];
      const z = need.b > 1 ? 200 - n : 1;
      const rest2 = /style="/.test(rest) ? rest.replace(/style="/, `style="z-index:${z};`) : ` style="z-index:${z}"${rest}`;
      return `<div class="band${cls} sh-bleed"${rest2}>${head2}${body}`;
    });

  // 5. photos and textures run the full window width
  const counts = { photo: 0, tex: 0 };
  mainHtml = bleedPhotos(mainHtml, counts);

  s = s.slice(0, start) + mainHtml + s.slice(end);
  if (s.includes(`id="${STYLE_ID}"`)) s = s.replace(new RegExp(`<style id="${STYLE_ID}">[\\s\\S]*?</style>`), () => CSS);
  else s = s.replace("</head>", CSS + "\n</head>");
  fs.writeFileSync(file, s);
  console.log(`${file}: ${nArr} big arrows halved, ${nLinks} links and ${nCtl} controls made static, ${nBands} band(s) let shadows through, ${counts.photo} photo(s) moved to their band, ${counts.tex} texture(s) run into the side fields`);
}

for (const f of files) polish(f);
