#!/usr/bin/env node
// Turn CSS `filter: drop-shadow(...)` on solid rounded boxes into `box-shadow` (owner, Dec 16 2026).
// Why: the reveal motion (tools/motion.mjs) moves blocks with a transform, which puts them on their
// own compositing layer. Safari/WebKit then paints a drop-shadow filter only inside the element's
// own box until the page repaints: a dark rectangle behind a rounded phone, its corners filled,
// the soft shadow cut off at the box edge. box-shadow is not cut and costs less to draw.
//  - .bh-phone (rounded phone body): the drop-shadow joins its box-shadow (inline and class rule).
//  - .bh-w wrappers around a scaled screen card (vr-* root with transform:scale(s)): the wrapper's
//    filter goes away and every top-level card inside gets box-shadow with offsets/blur divided by s,
//    so the shadow looks the same after the scale.
// Idempotent. Usage: node tools/shadow-fix.mjs cases/<slug>/index.html [cases/<slug>/cover.html ...]
// Audit: tools/case-audit.html reports DROP-SHADOW for any drop-shadow left on a moving block.
import fs from "node:fs";

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const DS = /;?\s*filter:\s*drop-shadow\(((?:[^()]|\([^()]*\))*)\)/;

function addShadow(style, sh) {
  const m = style.match(/box-shadow:\s*([^;]+)/);
  if (m) return style.replace(m[0], `box-shadow: ${m[1].trim()}, ${sh}`);
  return style.replace(/;?\s*$/, "") + `;box-shadow:${sh}`;
}
function scaleShadow(sh, s) {
  // "0 18px 30px rgba(...)" → lengths divided by s
  return sh.replace(/(-?[\d.]+)px/g, (_, n) => `${+(n / s).toFixed(2)}px`);
}
// top-level element children of the element whose start tag ends at `from`
function topChildren(html, from) {
  const re = /<!--[\s\S]*?-->|<(\/)?([a-zA-Z][\w-]*)([^>]*?)(\/)?>/g;
  re.lastIndex = from;
  let depth = 0, m;
  const out = [];
  while ((m = re.exec(html))) {
    if (!m[2]) continue;
    const tag = m[2].toLowerCase();
    if (m[1]) { if (depth === 0) break; depth--; continue; }
    if (depth === 0) out.push({ start: m.index, end: re.lastIndex, tag: m[0] });
    if (!VOID.has(tag) && !m[4]) depth++;
  }
  return out;
}

for (const file of process.argv.slice(2)) {
  let s = fs.readFileSync(file, "utf8"), n = 0;
  // class rule
  s = s.replace(/(\.bh-phone\{[^}]*?)filter:drop-shadow\(([^()]*\([^()]*\))\)/g, (_, a, sh) => { n++; return `${a}box-shadow:${sh}`; });
  // inline phones
  s = s.replace(/<div class="bh-phone[^"]*" style="([^"]*)"/g, (tag, st) => {
    const m = st.match(DS);
    if (!m) return tag;
    n++;
    return tag.replace(st, addShadow(st.replace(m[0], ""), m[1].trim()));
  });
  // device wrappers: a div with `filter: drop-shadow(...)` whose first child is the rounded body (`inset:0; border-radius:Rpx`),
  // as in the Behance-module phones. The shadows move onto that body as box-shadow (same offsets and blur), the wrapper keeps no filter.
  s = s.replace(/<div style="([^"]*?;\s*)filter:\s*((?:drop-shadow\((?:[^()]|\([^()]*\))*\)\s*)+);?\s*"><div style="(position:\s*absolute;\s*inset:\s*0(?:px)?;\s*border-radius:\s*[\d.]+px;[^"]*)"/g, (all, pre, filt, body) => {
    const shs = [...filt.matchAll(/drop-shadow\(((?:[^()]|\([^()]*\))*)\)/g)].map(x => x[1].trim());
    if (!shs.length) return all;
    n++;
    return `<div style="${pre.replace(/;\s*$/, ";")}"><div style="${addShadow(body, shs.join(", "))}"`;
  });
  // card wrappers
  for (;;) {
    const m = /<div class="bh-w" style="([^"]*?filter:\s*drop-shadow[^"]*)">/.exec(s);
    if (!m) break;
    const st = m[1], d = st.match(DS), sh = d[1].trim();
    const after = m.index + m[0].length;
    const root = /<div class="(vr-[\w-]+)" style="([^"]*)">/y;
    root.lastIndex = after;
    const r = root.exec(s);
    const scale = r && (r[2].match(/scale\(([\d.]+)\)/) || [])[1];
    const kids = r ? topChildren(s, root.lastIndex) : [];
    if (!r || !kids.length) { console.warn(`${file}: bh-w without a vr-* card, left as is`); s = s.replace(m[0], m[0].replace("filter", "filter-kept")); continue; }
    const ksh = scaleShadow(sh, +(scale || 1));
    // rewrite children from the last one, so indexes stay valid
    for (const k of kids.reverse()) {
      let t = k.tag;
      const sm = t.match(/ style="([^"]*)"/);
      t = sm ? t.replace(sm[0], ` style="${addShadow(sm[1], ksh)}"`) : t.replace(/^<([\w-]+)/, `<$1 style="box-shadow:${ksh}"`);
      s = s.slice(0, k.start) + t + s.slice(k.end);
    }
    s = s.slice(0, m.index) + m[0].replace(st, st.replace(d[0], "")) + s.slice(after);
    n++;
  }
  s = s.replace(/filter-kept/g, "filter");
  fs.writeFileSync(file, s);
  console.log(`${file}: ${n} drop-shadows → box-shadow`);
}
