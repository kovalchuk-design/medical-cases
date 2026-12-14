#!/usr/bin/env node
// Design-canvas journey slides (*.dc.html, e.g. Main + J1-1 … J3-4, 1920×1080) → one static clickable demo page.
//   cases/<slug>/demo/index.html   every slide reachable from --start, links between slides become #hash links
//   cases/<slug>/demo/case/        css + images the slides use
// No browser needed: the slides and screens are static DC files (renderVals returns {}), so <dc-import> is inlined
// here by reading the imported file. Element ids are prefixed per slide so SVG refs never point into a hidden slide.
//
// Usage:
//   node tools/dc-to-demo.mjs --slug 01-rosterline --src <dir with project/> --start Main-r2.dc.html --title Rosterline
//        [--bg "#E9ECE4"] [--fonts ../fonts/fonts.css]
import { readFile, writeFile, mkdir, copyFile, access } from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";
import { copyFixes, applyFixes } from "./nda-copy.mjs";

const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf("--" + k); return i >= 0 ? args[i + 1] : null; };
const slug = opt("slug"), src = path.resolve(opt("src") || ""), start = opt("start"), title = opt("title") || slug;
const bg = opt("bg") || "#E9ECE4", fontsHref = opt("fonts") || "../fonts/fonts.css";
if (!slug || !opt("src") || !start) { console.error("see header for usage"); process.exit(1); }
const PROJ = path.join(src, "project");
const OUT = path.resolve("cases", slug, "demo"), ASSETS = path.join(OUT, "case");
const exists = p => access(p).then(() => true, () => false);
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

// ---- parse one DC file ----
const cache = new Map();
async function load(file) {
  if (cache.has(file)) return cache.get(file);
  const raw = await readFile(path.join(PROJ, file), "utf8");
  const head = raw.slice(0, raw.indexOf("<body"));
  const titleM = head.match(/<title>([\s\S]*?)<\/title>/);
  const links = [...raw.matchAll(/<link\b[^>]*>/g)].map(m => m[0]).filter(l => /rel="stylesheet"/.test(l)).map(l => (l.match(/href="([^"]+)"/) || [])[1]).filter(Boolean).map(h => h.replace(/&amp;/g, "&"));
  const xdc = raw.match(/<x-dc>([\s\S]*?)<\/x-dc>/);
  if (!xdc) throw new Error("no <x-dc> in " + file);
  let body = xdc[1];
  const helmet = body.match(/<helmet>([\s\S]*?)<\/helmet>/);
  const styles = helmet ? [...helmet[1].matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => m[1]) : [];
  body = body.replace(/<helmet>[\s\S]*?<\/helmet>/, "").trim();
  const props = raw.match(/data-props='([^']*)'/);
  let size = null; try { const p = JSON.parse(props[1]).$preview; size = [p.width, p.height]; } catch {}
  const logic = raw.match(/<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/);
  // prop defaults declared for the canvas editor
  const defaults = {}; try { for (const [k, v] of Object.entries(JSON.parse(props[1]))) if (k[0] !== "$" && v && "default" in v) defaults[k] = v.default; } catch {}
  const d = { file, title: titleM ? titleM[1].trim() : file, links, styles, body, size, code: logic ? logic[1] : "", defaults };
  cache.set(file, d); return d;
}

// ---- inline <dc-import> recursively ----
const cssFiles = new Set(), gfonts = new Set(), styleSeen = new Set(), styles = [];
function collect(d) {
  for (const l of d.links) { if (/^https:\/\/fonts\.googleapis\.com/.test(l)) gfonts.add(l); else if (!/^https?:/.test(l)) cssFiles.add(l); }
  for (const s of d.styles) { const t = s.trim(); if (t && t !== "body{margin:0}" && !styleSeen.has(t)) { styleSeen.add(t); styles.push(t); } }
}
// ---- DC templates: run the component's renderVals() once with its default props (initial state) ----
// and expand <sc-if>, <sc-for> and {{ expr }}; event handlers are dropped, so the screen is its first state.
function runComponent(d, props) {
  if (!/renderVals/.test(d.code)) return {};
  const ctx = vm.createContext({ console: { log() {}, warn() {} } });
  const Component = vm.runInContext(`class DCLogic { constructor(props) { this.props = props || {}; this.state = {}; } setState() {} forceUpdate() {} }\n${d.code}\n;Component`, ctx, { timeout: 1000 });
  const inst = new Component({ ...d.defaults, ...props });
  if (inst.componentWillMount) try { inst.componentWillMount(); } catch {}
  try { return inst.renderVals() || {}; } catch (e) { console.warn(`  ! ${d.file}: renderVals failed (${e.message}); rendered without values`); return {}; }
}
const evalExpr = (expr, scope) => { try { return Function("__s", `with (__s) { return (${expr}); }`)(new Proxy(scope, { has: () => true, get: (t, k) => k === Symbol.unscopables ? undefined : (k in t ? t[k] : globalThis[k]) })); } catch { return undefined; } };
function subst(html, scope) {
  // attributes: handlers go, false/null drop the attribute, a lone expression keeps its value
  html = html.replace(/\s([\w:.-]+)="([^"]*\{\{[^"]*)"/g, (m, name, val) => {
    if (/^on[A-Z]/.test(name)) return "";
    const lone = val.match(/^\{\{([^}]*)\}\}$/);
    if (lone) { const v = evalExpr(lone[1], scope); if (v === false || v == null) return ""; if (v === true) return ` ${name}=""`; if (typeof v === "function") return ""; return ` ${name}="${esc(v)}"`; }
    return ` ${name}="${esc(val.replace(/\{\{([^}]*)\}\}/g, (_, e) => { const v = evalExpr(e, scope); return v == null || v === false ? "" : String(v); }))}"`;
  });
  return html.replace(/\{\{([^}]*)\}\}/g, (_, e) => { const v = evalExpr(e, scope); return v == null || v === false || typeof v === "function" ? "" : esc(v); });
}
function template(html, scope) {
  let out = "", i = 0;
  const open = /<sc-(if|for)\b([^>]*)>/g;
  for (;;) {
    open.lastIndex = i;
    const m = open.exec(html);
    if (!m) break;
    out += subst(html.slice(i, m.index), scope);
    // find the matching close tag
    const tag = m[1], re = new RegExp(`<sc-${tag}\\b[^>]*>|</sc-${tag}>`, "g");
    re.lastIndex = open.lastIndex; let depth = 1, end = -1, endLen = 0, t;
    while ((t = re.exec(html))) { if (t[0][1] === "/") { if (!--depth) { end = t.index; endLen = t[0].length; break; } } else depth++; }
    if (end < 0) throw new Error("unclosed <sc-" + tag + ">");
    const inner = html.slice(open.lastIndex, end), attr = k => (m[2].match(new RegExp(`\\b${k}="([^"]*)"`)) || [])[1];
    const expr = v => (v || "").replace(/^\{\{|\}\}$/g, "");
    if (tag === "if") { if (evalExpr(expr(attr("value")), scope)) out += template(inner, scope); }
    else { const list = evalExpr(expr(attr("list")), scope) || [], as = attr("as") || "item"; [...list].forEach((it, idx) => { out += template(inner, { ...scope, [as]: it, [as + "Index"]: idx }); }); }
    i = end + endLen;
  }
  return out + subst(html.slice(i), scope);
}
const camel = s => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
async function renderFile(d, props, depth = 0) {
  if (depth > 6) throw new Error("dc-import nesting too deep");
  collect(d);
  const html = template(d.body, { ...runComponent(d, props) });
  const re = /<dc-import\b([^>]*)>(?:\s*<\/dc-import>)?/g;
  let out = "", last = 0, m;
  while ((m = re.exec(html))) {
    out += html.slice(last, m.index); last = re.lastIndex;
    const attrs = Object.fromEntries([...m[1].matchAll(/([\w:.-]+)="([^"]*)"/g)].map(a => [a[1], a[2].replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&amp;/g, "&")]));
    const name = attrs.name, hint = attrs["hint-size"], style = attrs.style || "";
    const p = {}; for (const [k, v] of Object.entries(attrs)) if (!["name", "hint-size", "style", "class"].includes(k) && !/^(data|aria)-/.test(k)) p[camel(k)] = v === "true" ? true : v === "false" ? false : v;
    const sub = await load(name + ".dc.html");
    const [w, h] = (hint || "").split(",").map(s => s.trim());
    out += `<div class="dc-imp" style="position:relative;${w ? `width:${w};` : ""}${h ? `height:${h};` : ""}${esc(style)}">${await renderFile(sub, p, depth + 1)}</div>`;
  }
  return out + html.slice(last);
}

// ---- crawl slides from --start ----
const order = [], seen = new Set([start]), queue = [start], missingLinks = new Set();
while (queue.length) {
  const f = queue.shift(); order.push(f);
  const d = await load(f);
  for (const m of d.body.matchAll(/href="([^"#?]+\.dc\.html)"/g)) if (!seen.has(m[1])) {
    seen.add(m[1]);
    if (await exists(path.join(PROJ, m[1]))) queue.push(m[1]); else { missingLinks.add(m[1]); console.warn(`  ! ${f} links to ${m[1]}, which is not in the source; it goes to the start slide`); }
  }
}
// stable, readable hash ids: Main-r2.dc.html → overview, J1-2-r2.dc.html → j1-2
const idOf = new Map();
for (const f of order) {
  let id = f.replace(/\.dc\.html$/, "").replace(/-(r|v)\d+$/, "").toLowerCase().replace(/[^a-z0-9-]+/g, "-");
  if (id === "main") id = "overview";
  while ([...idOf.values()].includes(id)) id += "-b";
  idOf.set(f, id);
}
for (const f of missingLinks) idOf.set(f, idOf.get(start));

const slides = [];
for (const [i, f] of order.entries()) {
  const d = await load(f);
  let html = await renderFile(d, {});
  // prefix element ids (and every reference to them) per slide
  const p = `s${i}-`;
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));
  if (ids.size) {
    html = html.replace(/\sid="([^"]+)"/g, (_, v) => ` id="${p}${v}"`)
      .replace(/url\(#([^)]+)\)/g, (s, v) => ids.has(v) ? `url(#${p}${v})` : s)
      .replace(/((?:xlink:)?href)="#([^"]+)"/g, (s, a, v) => ids.has(v) ? `${a}="#${p}${v}"` : s)
      .replace(/(aria-(?:labelledby|describedby|controls)|for)="([^"]+)"/g, (s, a, v) => `${a}="${v.split(/\s+/).map(x => ids.has(x) ? p + x : x).join(" ")}"`);
  }
  // empty links (prototype hotspots) get a name from the slide they open
  html = html.replace(/<a\b([^>]*?)href="([^"#?]+\.dc\.html)"([^>]*)>(\s*)<\/a>/g, (m, a, t, b, ws) => /aria-label=/.test(a + b) ? m : `<a${a}href="${t}"${b} aria-label="${esc("Go to: " + (cache.get(t)?.title || "next step"))}">${ws}</a>`);
  html = html.replace(/href="([^"#?]+\.dc\.html)"/g, (_, t) => `href="#${idOf.get(t) || ""}"`);
  html = html.replace(/(src|href)="img\//g, '$1="case/img/').replace(/url\((["']?)img\//g, "url($1case/img/");
  const [w, h] = d.size || [1920, 1080];
  slides.push({ id: idOf.get(f), title: d.title, html, w, h });
}

// ---- assets ----
await mkdir(ASSETS, { recursive: true });
const cssLinks = [];
for (const c of cssFiles) { await copyFile(path.join(PROJ, c), path.join(ASSETS, path.basename(c))); cssLinks.push("case/" + path.basename(c)); }
const imgRefs = new Set();
for (const s of [...slides.map(s => s.html), ...styles]) for (const m of s.matchAll(/case\/(img\/[\w./-]+\.(?:jpg|jpeg|png|webp|svg|gif))/g)) imgRefs.add(m[1]);
for (const c of cssFiles) for (const m of (await readFile(path.join(PROJ, c), "utf8")).matchAll(/url\(["']?(img\/[\w./-]+)["']?\)/g)) imgRefs.add(m[1]);
for (const r of imgRefs) { const s = path.join(PROJ, r), d = path.join(ASSETS, r); await mkdir(path.dirname(d), { recursive: true }); if (await exists(s)) await copyFile(s, d); else console.warn("  missing image", r); }
// fonts: the case page already ships the families as local files; check every family the slides ask for is there
const fontsCss = await readFile(path.resolve(OUT, fontsHref), "utf8").catch(() => "");
for (const u of gfonts) for (const fam of u.matchAll(/family=([^:&]+)/g)) { const name = decodeURIComponent(fam[1].replace(/\+/g, " ")); if (!fontsCss.includes(`'${name}'`)) console.warn(`  ! font ${name} is not in ${fontsHref}; run dc-to-page or fetch-fonts for it`); }

// ---- page ----
const W = slides[0].w, H = slides[0].h;
for (const s of slides) s.screen = s.w !== W || s.h !== H;   // a single product screen opened from a slide ("Open screen")
const fixStyle = s => s.replace(/url\((["']?)img\//g, "url($1case/img/");
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · Interactive demo</title>
<meta name="description" content="${esc(title)}: click through the main journeys on real screens. Client work under NDA; names and logos are changed, results are real.">
<link rel="stylesheet" href="${esc(fontsHref)}">
${cssLinks.map(l => `<link rel="stylesheet" href="${l}">`).join("\n")}
<style>${styles.map(fixStyle).join("\n")}</style>
<style>
html,body{margin:0;height:100%;overflow:hidden;background:${bg}}
#fit{position:absolute;left:0;top:0;transform-origin:0 0}
.slide{position:absolute;left:0;top:0;overflow:hidden}
.slide.screen{border-radius:28px;box-shadow:0 30px 60px -20px rgba(0,0,0,.35),0 0 0 1px rgba(0,0,0,.06)}
.demo-back{position:fixed;top:16px;left:16px;z-index:20;display:inline-flex;align-items:center;gap:8px;height:44px;padding:0 18px 0 14px;border:0;border-radius:999px;background:#fff;color:#161616;font:600 15px/1 Inter,system-ui,sans-serif;cursor:pointer;box-shadow:0 8px 24px -8px rgba(0,0,0,.35),0 0 0 1px rgba(0,0,0,.08)}
.demo-back[hidden]{display:none}
.demo-back:focus-visible{outline:3px solid #1F63D1;outline-offset:3px}
.slide[hidden]{display:none}
.demo-close{position:fixed;top:16px;right:16px;z-index:20;display:inline-flex;align-items:center;gap:8px;height:44px;padding:0 18px 0 14px;border-radius:999px;background:#161616;color:#fff;font:600 15px/1 Inter,system-ui,sans-serif;text-decoration:none;box-shadow:0 8px 24px -8px rgba(0,0,0,.45)}
.demo-close:hover{background:#2c2c2c}
.demo-close:focus-visible,.slide a:focus-visible{outline:3px solid #1F63D1;outline-offset:3px}
.demo-hint{position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:20;margin:0;padding:6px 12px;border-radius:999px;background:rgba(22,22,22,.72);color:#fff;font:500 13px/1.3 Inter,system-ui,sans-serif;opacity:0;transition:opacity .25s;pointer-events:none}
.demo-hint.on{opacity:1}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
@media (prefers-reduced-motion:reduce){.demo-hint{transition:none}}
</style>
</head><body>
<a class="demo-close" href="../" aria-label="Close demo and go back to the ${esc(title)} case"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>Close demo</a>
<button class="demo-back" id="back" type="button" hidden><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>Back to the journey</button>
<main id="fit" aria-label="${esc(title)} interactive demo">
${slides.map(s => `<section class="slide${s.screen ? " screen" : ""}" id="${s.id}" data-title="${esc(s.title)}" data-w="${s.w}" data-h="${s.h}" style="width:${s.w}px;height:${s.h}px" aria-label="${esc(s.title)}" hidden>${s.html}</section>`).join("\n")}
</main>
<p class="demo-hint" id="hint" aria-hidden="true">Use the outlined control, Next and Back, or the ← → keys. Esc closes the demo.</p>
<p class="sr" id="live" aria-live="polite"></p>
<script>
(function () {
  var fit = document.getElementById("fit"), live = document.getElementById("live"), hint = document.getElementById("hint");
  var back = document.getElementById("back"), slides = [].slice.call(document.querySelectorAll(".slide")), first = slides[0].id, cur = null, t, moved = false;
  function scale() {
    if (!cur) return;
    var w = +cur.dataset.w, h = +cur.dataset.h, pad = cur.classList.contains("screen") ? 88 : 0;
    var s = Math.min(innerWidth / w, (innerHeight - pad * 2) / h, cur.classList.contains("screen") ? 1.25 : 99);
    fit.style.width = w + "px"; fit.style.height = h + "px";
    fit.style.transform = "translate(" + (innerWidth - w * s) / 2 + "px," + (innerHeight - h * s) / 2 + "px) scale(" + s + ")";
  }
  function show() {
    var id = decodeURIComponent(location.hash.slice(1)) || first;
    var el = document.getElementById(id);
    if (!el || !el.classList.contains("slide")) el = document.getElementById(first);
    if (cur === el) return;
    if (cur) cur.hidden = true;
    el.hidden = false; cur = el; back.hidden = !el.classList.contains("screen"); scale();
    document.title = el.dataset.title + " · ${esc(title).replace(/"/g, '\\"')} demo";
    live.textContent = el.dataset.title;
  }
  function flash() { hint.classList.add("on"); clearTimeout(t); t = setTimeout(function () { hint.classList.remove("on"); }, 2600); }
  function go(re) {
    var a = [].slice.call(cur.querySelectorAll('a[href^="#"]')).filter(function (x) { return re.test(x.textContent.trim()) && x.getAttribute("href").length > 1; })[0];
    if (a) location.hash = a.getAttribute("href"); else flash();
  }
  document.addEventListener("click", function (e) {
    var a = e.target.closest("a");
    if (a && a.getAttribute("href") === "#") { e.preventDefault(); flash(); return; }   // screen controls that lead nowhere
    if (!a && e.target.closest(".slide")) flash();
  });
  document.addEventListener("keydown", function (e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "ArrowRight") { e.preventDefault(); go(/^(next|start|continue)\\b/i); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); if (cur.classList.contains("screen")) back.click(); else go(/^back\\b/i); }
    else if (e.key === "Escape") { if (cur.classList.contains("screen")) back.click(); else location.href = "../"; }
  });
  back.addEventListener("click", function () { if (moved) history.back(); else location.hash = first; });
  addEventListener("resize", scale); addEventListener("hashchange", function () { moved = true; show(); });
  show(); setTimeout(flash, 600);
})();
</script>
</body></html>
`;
await writeFile(path.join(OUT, "index.html"), applyFixes(html, await copyFixes()));
const dead = slides.reduce((n, s) => n + (s.html.match(/href="#"/g) || []).length, 0);
console.log(`✓ ${slug} demo: ${slides.length} slides (${slides.map(s => s.id).join(", ")}), ${cssLinks.length} css, ${imgRefs.size} images, ${(html.length / 1024).toFixed(0)} KB, ${dead} inert screen links`);
