#!/usr/bin/env node
// One template for the journey cards on a demo's overview slide (owner, Dec 16 2026). The tuned Titra card
// (cases/05-titra/demo/) is the reference; this brings any other demo's overview cards to it, keeping the
// case's own colours and fonts:
//  - card: preview on top, then stage pill, key number, its label, and at the bottom the description beside
//    the round arrow (flex column, gap 12px; preview 6px above the pill; KPI 4px lower than the gap).
//  - stage pill 15/20px, padding 6px 14px, weight 500; KPI 60/66px, weight 300, letter-spacing -2px, nowrap;
//    an "A → B" arrow becomes Titra's inline SVG arrow (0.51em, .34em gaps, 55% opacity); a leading sign is
//    <span class="u-pre"> with its own .14em gap (kpi-units.py styles .u and .u-pre); label 16/22px.
//  - description 17/25px, exactly two lines: every card of a row gets the same max-width, worked out from the
//    case's own font file (fonts/fonts.css) so the shortest text still wraps and the longest still fits.
//  - round arrow 56px with a 1px inset ring in a muted colour; it fills dark on card hover (dc-to-demo CSS).
//  - the preview container gets class pv-prev, so it is a still picture: pointer-events off and no hover
//    rule reaches inside it (see demo-polish.mjs).
// Figures and texts are kept as they are. Cards already in the template (Titra) are left untouched; cards
// this script made (data-card-tpl) only get their description width recomputed. Idempotent.
// Usage: node tools/demo-cards.mjs cases/<slug>/demo/index.html [...]
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const ID = "demo-cards";
const CSS = `<style id="${ID}">
.slide .pv-card{display:flex;flex-direction:column;gap:12px;box-sizing:border-box;text-decoration:none}
.slide a.pv-card{color:inherit}
.slide .pv-card>.pv-prev{flex:none}
.slide .pv-card .pv-stage{position:static;align-self:flex-start;display:inline-block;height:auto;margin:0;padding:6px 14px;border-radius:999px;font-size:15px;line-height:20px;font-weight:500;white-space:nowrap}
.slide .pv-card .pv-kpi{display:block;margin-top:4px;font-size:60px;line-height:66px;font-weight:300;letter-spacing:-2px;white-space:nowrap}
.slide .pv-card .pv-kl{display:block;font-size:16px;line-height:22px}
.slide .pv-card .pv-bot{margin-top:auto;display:flex;align-items:flex-end;justify-content:space-between;gap:16px}
.slide .pv-card .pv-bot>span{flex:1;font-size:17px;line-height:25px;min-height:50px;text-wrap:balance}
.slide .pv-card .pv-bot>i{width:56px;height:56px;border-radius:28px;display:flex;align-items:center;justify-content:center;flex:none;font-style:normal}
</style>`;
// Titra's arrow between two values in a KPI, copied exactly
const KPI_ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:inline-block;width:0.51em;height:0.51em;margin:0 0.34em;vertical-align:0.06em;opacity:0.55"><path d="M3 12h17M14.5 6.5 20 12l-5.5 5.5"/></svg>';
const DESC_PX = 17, LABEL_PX = 16, ARROW_W = 56, BOT_GAP = 16;
const SLACK = 1.06; // keep 6% between a text and the width that would change its line count (kerning, other renderers)

// ---------- tiny HTML tree (enough for generated demo markup) ----------
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const RAW = new Set(["script", "style"]);
function parse(s, from, to) {
  const root = { tag: "#root", children: [], start: from, end: to };
  const stack = [root];
  const re = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w:-]*)((?:\s+[^\s=/>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>/g;
  re.lastIndex = from;
  let m;
  while ((m = re.exec(s)) && m.index < to) {
    if (m[0].startsWith("<!--")) continue;
    const [all, close, tagRaw, attrs, self] = m, tag = tagRaw.toLowerCase();
    if (close) {
      let k = stack.length - 1;
      while (k > 0 && stack[k].tag !== tag) k--;
      if (k === 0) continue;
      while (stack.length > k) { const n = stack.pop(); n.closeStart = m.index; n.end = stack.length === k ? re.lastIndex : m.index; }
      continue;
    }
    const node = { tag, attrs, start: m.index, openEnd: re.lastIndex, children: [], parent: stack[stack.length - 1] };
    node.parent.children.push(node);
    if (self || VOID.has(tag)) { node.end = node.closeStart = re.lastIndex; continue; }
    if (RAW.has(tag)) { const e = s.indexOf(`</${tag}`, re.lastIndex); node.closeStart = e; node.end = s.indexOf(">", e) + 1; re.lastIndex = node.end; continue; }
    stack.push(node);
  }
  return root;
}
const attr = (n, name) => { const m = n.attrs.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i")); return m ? (m[1] ?? m[2]) : null; };
const classes = n => (attr(n, "class") || "").split(/\s+/).filter(Boolean);
const inner = (s, n) => s.slice(n.openEnd, n.closeStart);
const outer = (s, n) => s.slice(n.start, n.end);
const ENT = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", ndash: "–", mdash: "—", hellip: "…", rarr: "→", ge: "≥", le: "≤", asymp: "≈", middot: "·", thinsp: " " };
const decode = t => t.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e] ?? m));
const text = (s, n) => decode(inner(s, n).replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, "").replace(/<[^>]+>/g, ""));
function decls(style) {
  const out = [];
  for (const part of (style || "").split(/;(?![^(]*\))/)) { const i = part.indexOf(":"); if (i > 0) out.push([part.slice(0, i).trim().toLowerCase(), part.slice(i + 1).trim()]); }
  return out;
}
const get = (d, k) => { const e = d.find(x => x[0] === k); return e ? e[1] : null; };
const px = v => v == null ? null : (m => m ? +m[1] : null)(String(v).match(/^(-?[\d.]+)px$/));
const join = d => d.map(([k, v]) => `${k}:${v}`).join(";");
const descendants = function* (n) { for (const c of n.children) { yield c; yield* descendants(c); } };
const has = (n, f) => { for (const d of descendants(n)) if (f(d)) return true; return false; };
const hasImp = n => has(n, d => classes(d).includes("dc-imp"));

// ---------- colours ----------
function rgb(c) {
  c = (c || "").trim();
  let m = c.match(/^#([0-9a-f]{3,8})$/i);
  if (m) { let h = m[1]; if (h.length <= 4) h = [...h].map(x => x + x).join(""); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); }
  m = c.match(/^rgba?\(([^)]+)\)$/i);
  if (m) return m[1].split(/[\s,/]+/).slice(0, 3).map(Number);
  return null;
}
const hex = a => "#" + a.map(v => Math.round(v).toString(16).padStart(2, "0")).join("").toUpperCase();
const lum = a => (0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]) / 255;
const toWhite = (a, k) => a.map(v => v * k + 255 * (1 - k)); // k of the colour over white

// ---------- font metrics from the case's own WOFF2 (cmap + hmtx; kerning ignored, hence SLACK) ----------
const TAGS = "cmap head hhea hmtx maxp name OS/2 post cvt_ fpgm glyf loca prep CFF_ VORG EBDT EBLC gasp hdmx kern LTSH PCLT VDMX vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH CBDT CBLC COLR CPAL SVG_ sbix acnt avar bdat bloc bsln cvar fdsc feat fmtx fvar gvar hsty just lcar mort morx opbd prop trak Zapf Silf Glat Gloc Feat Sill".split(" ").map(t => t.replace("_", " "));
function woff2Font(file) {
  const b = fs.readFileSync(file);
  if (b.toString("latin1", 0, 4) !== "wOF2") throw new Error("not WOFF2");
  const num = b.readUInt16BE(12), comp = b.readUInt32BE(20);
  let p = 48;
  const base128 = () => { let v = 0; for (let i = 0; i < 5; i++) { const x = b[p++]; v = v * 128 + (x & 127); if (!(x & 128)) return v; } throw new Error("bad UIntBase128"); };
  const dir = [];
  for (let i = 0; i < num; i++) {
    const f = b[p++]; let tag;
    if ((f & 63) === 63) { tag = b.toString("latin1", p, p + 4); p += 4; } else tag = TAGS[f & 63];
    const tv = f >> 6, orig = base128();
    const transformed = (tag === "glyf" || tag === "loca") ? tv === 0 : tv !== 0;
    dir.push({ tag, len: transformed ? base128() : orig, transformed });
  }
  const data = zlib.brotliDecompressSync(b.subarray(p, p + comp));
  const t = {}; let o = 0;
  for (const d of dir) { t[d.tag] = { o, len: d.len, transformed: d.transformed }; o += d.len; }
  if (t.hmtx.transformed) throw new Error("transformed hmtx");
  const u16 = q => data.readUInt16BE(q), u32 = q => data.readUInt32BE(q), i16 = q => data.readInt16BE(q);
  const upm = u16(t.head.o + 18), nH = u16(t.hhea.o + 34);
  const adv = g => u16(t.hmtx.o + 4 * Math.min(g, nH - 1));
  // cmap: prefer a full-repertoire (format 12) subtable, else BMP format 4
  const c = t.cmap.o, n = u16(c + 2); let sub4 = null, sub12 = null;
  for (let i = 0; i < n; i++) {
    const pid = u16(c + 4 + i * 8), eid = u16(c + 6 + i * 8), off = c + u32(c + 8 + i * 8), fmt = u16(off);
    if (fmt === 12 && (pid === 3 || pid === 0)) sub12 = off;
    if (fmt === 4 && (pid === 3 || pid === 0) && (eid === 1 || pid === 0)) sub4 = off;
  }
  function glyph(cp) {
    if (sub12 != null) {
      const ng = u32(sub12 + 12);
      for (let i = 0; i < ng; i++) { const g = sub12 + 16 + i * 12, a = u32(g), z = u32(g + 4); if (cp >= a && cp <= z) return u32(g + 8) + cp - a; }
      return 0;
    }
    if (sub4 == null || cp > 0xffff) return 0;
    const seg = u16(sub4 + 6) / 2, ends = sub4 + 14, starts = ends + 2 * seg + 2, deltas = starts + 2 * seg, ros = deltas + 2 * seg;
    for (let i = 0; i < seg; i++) {
      if (cp > u16(ends + 2 * i)) continue;
      const st = u16(starts + 2 * i); if (cp < st) return 0;
      const ro = u16(ros + 2 * i), d = i16(deltas + 2 * i);
      if (!ro) return (cp + d) & 0xffff;
      const gi = u16(ros + 2 * i + ro + 2 * (cp - st)); return gi ? (gi + d) & 0xffff : 0;
    }
    return 0;
  }
  const cache = new Map();
  return { width(str, size) { let w = 0; for (const ch of str) { const cp = ch.codePointAt(0); if (!cache.has(cp)) cache.set(cp, adv(glyph(cp))); w += cache.get(cp); } return w / upm * size; } };
}
const FALLBACK = { width: (str, size) => [...str].length * 0.5 * size, approx: true };
function caseFont(file, html) {
  const css = path.join(path.dirname(file), "..", "fonts", "fonts.css");
  if (!fs.existsSync(css)) return FALLBACK;
  const faces = [...fs.readFileSync(css, "utf8").matchAll(/@font-face\s*{([^}]*)}/g)].map(m => {
    const f = m[1], fam = (f.match(/font-family:\s*['"]?([^;'"]+)/) || [])[1], src = (f.match(/url\(['"]?([^)'"]+)/) || [])[1];
    const w = ((f.match(/font-weight:\s*([^;]+)/) || [])[1] || "400").trim().split(/\s+/).map(Number);
    return { fam, src, lo: w[0], hi: w[1] ?? w[0], uni: /unicode-range:[^;]*U\+0000-00FF/i.test(f) || !/unicode-range/.test(f) };
  }).filter(f => f.fam && f.src && f.uni);
  // the family the demo's text is set in: the most used font-family that fonts.css serves
  const count = fam => (html.match(new RegExp(`font-family:\\s*['"]?${fam.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}['"]?\\s*[,;}"]`, "g")) || []).length;
  const fams = [...new Set(faces.map(f => f.fam))].sort((a, b) => count(b) - count(a));
  const face = faces.find(f => f.fam === fams[0] && f.lo <= 400 && f.hi >= 400) || faces.find(f => f.fam === fams[0]);
  if (!face) return FALLBACK;
  try { const font = woff2Font(path.join(path.dirname(css), face.src)); font.name = face.fam; return font; }
  catch (e) { console.warn(`  ! ${face.src}: ${e.message}; text widths are estimated`); return FALLBACK; }
}
// single-line width, and the narrowest box that holds the text in two lines
function lines2(font, str, size) {
  const words = str.replace(/[ \t\r\n]+/g, " ").trim().split(" "), sp = font.width(" ", size), w = words.map(x => font.width(x, size));
  const total = w.reduce((a, x) => a + x, 0) + sp * (words.length - 1);
  let best = total, l1 = 0;
  for (let k = 0; k < words.length - 1; k++) { l1 += w[k] + (k ? sp : 0); best = Math.min(best, Math.max(l1, total - l1 - sp)); }
  return { total, two: best };
}

// ---------- the overview slide and its cards ----------
function overview(s) {
  const a = s.indexOf('<section class="slide"');
  if (a < 0) return null;
  const re = /<section\b|<\/section>/g; re.lastIndex = a; let d = 0, m;
  while ((m = re.exec(s))) { if (m[0] === "<section") d++; else if (!--d) return [a, re.lastIndex]; }
  return null;
}
const isLink = n => n.tag === "a" && /^#./.test(attr(n, "href") || "");
function findCards(s, node, out = []) {
  for (const c of node.children) {
    const first = c.children[0];
    const ovl = c.children.find(k => isLink(k) && !text(s, k).trim());
    if ((c.tag === "div" || c.tag === "a") && first && hasImp(first) && (isLink(c) || ovl) && text(s, c).replace(text(s, first), "").trim()) out.push({ node: c, prev: first, ovl: isLink(c) ? null : ovl });
    else findCards(s, c, out);
  }
  return out;
}
const isArrowEl = (s, n) => !text(s, n).trim() && has(n, d => d.tag === "svg");
const UNIT = new Set(["span", "svg", "br", "b", "i", "em", "strong", "sup", "sub"]);
// the card's text parts in reading order: stage, KPI, label, description; and the round arrow
function parts(s, card) {
  const texts = [], arrows = [];
  const walk = n => {
    for (const c of n.children) {
      if (c === card.prev || c === card.ovl) continue;
      if (isArrowEl(s, c)) { arrows.push(c); continue; }
      if (!text(s, c).trim()) continue;
      const nested = c.children.some(k => isArrowEl(s, k) || !UNIT.has(k.tag));
      if (nested) walk(c); else texts.push(c);
    }
  };
  walk(card.node);
  return { texts, arrow: arrows[arrows.length - 1] };
}

function kpiHtml(h) {
  const sp = "(?:\\s|&nbsp;|&#160;| )*";
  h = h.replace(new RegExp(`${sp}(?:→|&rarr;|&#8594;)${sp}`, "g"), KPI_ARROW);
  // a leading sign keeps its own .14em gap (kpi-units.py adds u-sp when a space follows the sign)
  h = h.replace(new RegExp(`(<span class="u-pre)(?: u-sp)?(">[^<]*</span>)${sp}`), "$1$2");
  return h.trim();
}

function convert(s, card, font) {
  const { node, prev, ovl } = card;
  const { texts, arrow } = parts(s, card);
  if (texts.length !== 4 || !arrow) throw new Error(`expected stage, KPI, label, description and an arrow; found ${texts.length} text parts${arrow ? "" : " and no arrow"}`);
  const [stage, kpi, label, desc] = texts;
  const ks = decls(attr(kpi, "style"));
  if ((px(get(ks, "font-size")) || 0) < 40 && !classes(kpi).includes("pv-kpi")) throw new Error(`second text part "${text(s, kpi).trim()}" does not look like the key number`);
  const cd = decls(attr(node, "style")), pd = decls(attr(prev, "style")), sd = decls(attr(stage, "style"));
  const absPrev = get(pd, "position") === "absolute";
  const pad = px(get(cd, "padding")) ?? 0;
  const pIn = absPrev ? px(get(pd, "left")) : pad, pTop = absPrev ? px(get(pd, "top")) : pad;
  const tIn = get(sd, "position") === "absolute" && px(get(sd, "left")) != null ? px(get(sd, "left")) : pIn;
  const cardW = px(get(cd, "width")), prevH = px(get(pd, "height")), prevW = px(get(pd, "width")) ?? (cardW - 2 * pIn);
  if (cardW == null || prevH == null || pIn == null || pTop == null) throw new Error("card or preview has no pixel geometry");
  // card: same box and look; the layout becomes Titra's flex column
  const keepCard = cd.filter(([k]) => !/^(display|padding|padding-.*|flex-direction|box-sizing|gap|justify-content|align-items)$/.test(k));
  keepCard.push(["padding", `${pTop}px ${tIn}px ${tIn}px`]);
  const cls = [...new Set(["pv-card", ...classes(node)])].join(" ");
  const nodeAttrs = node.attrs.replace(/\sclass\s*=\s*"[^"]*"/i, "").replace(/\sstyle\s*=\s*"[^"]*"/i, "").replace(/\sdata-card-tpl(?:="[^"]*")?/i, "");
  const open = `<${node.tag} class="${cls}"${nodeAttrs} data-card-tpl style="${join(keepCard)}">`;
  // preview: same size and inset, now the first flex item; class pv-prev makes it a still picture
  const keepPrev = pd.filter(([k]) => !/^(position|left|top|right|bottom|width|margin|margin-.*|flex|flex-shrink|align-self)$/.test(k));
  keepPrev.unshift(["position", "relative"]);
  keepPrev.push(["width", `${prevW}px`], ["margin", `0 0 6px ${pIn - tIn}px`]);
  const pcls = [...new Set(["pv-prev", ...classes(prev)])].join(" ");
  const prevOpen = `<${prev.tag} class="${pcls}"${prev.attrs.replace(/\sclass\s*=\s*"[^"]*"/i, "").replace(/\sstyle\s*=\s*"[^"]*"/i, "")} style="${join(keepPrev)}">`;
  const prevHtml = prevOpen + s.slice(prev.openEnd, prev.end);
  // text parts keep the case's colours (and font family where one is set); sizes come from the template
  const colours = d => join(d.filter(([k]) => /^(color|background|background-color|background-image|font-family)$/.test(k)));
  const st = (d, extra = "") => { const c = colours(d); return c ? ` style="${c}${extra}"` : ""; };
  const scls = [...new Set(["pv-stage", ...classes(stage).filter(c => c !== "pv-stage")])].join(" ");
  const ld = decls(attr(label, "style")), dd = decls(attr(desc, "style"));
  const ad = decls(attr(arrow, "style"));
  // ring: the arrow's own ring when it is already a muted (light) colour, else the label colour at 60% over white
  const ringOwn = rgb(((get(ad, "box-shadow") || "").match(/(#[0-9a-f]{3,8}|rgba?\([^)]*\))\s*$/i) || [])[1]);
  const lab = rgb(get(ld, "color"));
  const ring = ringOwn && lum(ringOwn) > 0.45 ? hex(ringOwn) : lab ? hex(toWhite(lab, 0.6)) : "#9FABC0";
  const svg = (inner(s, arrow).match(/<svg[\s\S]*<\/svg>/) || [""])[0];
  const descText = text(s, desc).trim(), labelText = text(s, label).trim();
  return {
    node, ovl, tIn, cardW,
    descText, labelText, kpiText: text(s, kpi).trim(),
    build: maxW => `${open}
  ${prevHtml}
  <span class="${scls}"${st(sd)}>${inner(s, stage).trim()}</span>
  <span class="pv-kpi"${st(ks)}>${kpiHtml(inner(s, kpi))}</span>
  <span class="pv-kl"${st(ld)}>${inner(s, label).trim()}</span>
  <span class="pv-bot"><span style="${colours(dd) ? colours(dd) + ";" : ""}max-width:${maxW}px">${inner(s, desc).trim()}</span><i class="pv-arrow" style="box-shadow:inset 0 0 0 1px ${ring}">${svg}</i></span>
${ovl ? outer(s, ovl).replace(/aria-label="Open journey"/, `aria-label="Start: ${text(s, stage).trim().replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;")}"`) + "\n" : ""}</${node.tag}>`,
  };
}

// every description of a row wraps to exactly two lines: one shared max-width, inside the column beside the arrow
function rowWidth(font, items, file) {
  const avail = Math.min(...items.map(c => c.cardW - 2 * c.tIn - ARROW_W - BOT_GAP));
  const m = items.map(c => ({ c, ...lines2(font, c.descText, DESC_PX) }));
  const lo = Math.max(...m.map(x => x.two)) * SLACK, hi = Math.min(...m.map(x => x.total)) / SLACK;
  let w;
  if (lo <= Math.min(hi, avail)) w = Math.round(Math.min(avail, Math.sqrt(lo * Math.min(hi, avail * 1.5))));
  else {
    w = Math.round(Math.min(avail, Math.max(lo, hi)));
    for (const x of m) {
      if (x.total < w * SLACK) console.warn(`  ! ${file}: "${x.c.descText}" is short (${Math.round(x.total)}px on one line, box ${w}px): it may take one line; lengthen it a little`);
      if (x.two > w / SLACK) console.warn(`  ! ${file}: "${x.c.descText}" is long (needs ${Math.round(x.two)}px for two lines, box ${w}px): shorten it`);
    }
  }
  for (const x of m) console.log(`    "${x.c.descText}" one line ${Math.round(x.total)}px, two lines need ${Math.round(x.two)}px → box ${w}px`);
  for (const c of items) {
    const lw = font.width(c.labelText, LABEL_PX), col = c.cardW - 2 * c.tIn;
    if (lw * SLACK > col) console.warn(`  ! ${file}: label "${c.labelText}" (${Math.round(lw)}px) may wrap in a ${col}px column`);
  }
  return w;
}

for (const file of process.argv.slice(2)) {
  let s = fs.readFileSync(file, "utf8");
  const range = overview(s);
  if (!range) { console.warn(`${file}: no slides, skipped`); continue; }
  const tree = parse(s, range[0], range[1]);
  const cards = findCards(s, tree);
  const font = caseFont(file, s);
  const todo = [], done = [];
  for (const card of cards) {
    const cl = classes(card.node);
    if (cl.includes("pv-card") && !/\sdata-card-tpl\b/.test(card.node.attrs)) continue; // the reference template (Titra)
    if (/\sdata-card-tpl\b/.test(card.node.attrs)) { done.push(card); continue; }
    try { todo.push(convert(s, card, font)); } catch (e) { console.warn(`  ! ${file}: card ${attr(card.node, "href") || (card.ovl && attr(card.ovl, "href"))} left as it is: ${e.message}`); }
  }
  if (!todo.length && !done.length) { console.log(`${file}: overview cards already follow the template (${cards.length} cards), nothing to do`); continue; }
  console.log(`${file}: ${todo.length} cards converted, ${done.length} already converted (font: ${font.name || "estimated"})`);
  const edits = [];
  // rows: cards sharing a parent and a top
  const rowKey = n => { const d = decls(attr(n, "style")); return `${n.parent.start}:${get(d, "top") ?? ""}`; };
  const rows = new Map();
  for (const t of todo) { const k = rowKey(t.node); if (!rows.has(k)) rows.set(k, []); rows.get(k).push(t); }
  for (const items of rows.values()) { const w = rowWidth(font, items, file); for (const t of items) edits.push([t.node.start, t.node.end, t.build(w)]); }
  // cards made earlier: recompute the description box from the current texts
  const rows2 = new Map();
  for (const c of done) {
    const bot = [...descendants(c.node)].find(d => classes(d).includes("pv-bot"));
    const span = bot && bot.children.find(k => k.tag === "span"), ring = bot && bot.children.find(k => k.tag === "i");
    if (!span) continue;
    const d = decls(attr(c.node, "style")), pad = (get(d, "padding") || "").split(/\s+/).map(px);
    const it = { span, descText: text(s, span).trim(), labelText: "", cardW: px(get(d, "width")), tIn: pad[1] ?? pad[0] ?? 0 };
    const k = rowKey(c.node); if (!rows2.has(k)) rows2.set(k, []); rows2.get(k).push(it);
  }
  for (const items of rows2.values()) {
    const w = rowWidth(font, items.map(x => ({ ...x, labelText: "" })), file);
    for (const it of items) {
      const open = s.slice(it.span.start, it.span.openEnd), nopen = open.replace(/max-width:\s*[\d.]+px/, `max-width:${w}px`);
      if (nopen !== open) edits.push([it.span.start, it.span.openEnd, nopen]);
    }
  }
  edits.sort((a, b) => b[0] - a[0]);
  for (const [a, b, r] of edits) s = s.slice(0, a) + r + s.slice(b);
  s = s.includes(`id="${ID}"`) ? s.replace(new RegExp(`<style id="${ID}">[\\s\\S]*?</style>`), () => CSS) : s.replace("</head>", CSS + "\n</head>");
  fs.writeFileSync(file, s);
}
