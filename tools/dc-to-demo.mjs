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
import { execFileSync } from "node:child_process";
import { dcRenderer, assetize, esc , denest } from "./dc-render.mjs";
import { copyFixes, applyFixes } from "./nda-copy.mjs";

const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf("--" + k); return i >= 0 ? args[i + 1] : null; };
const slug = opt("slug"), src = path.resolve(opt("src") || ""), start = opt("start"), title = opt("title") || slug;
const bg = opt("bg") || "#E9ECE4", fontsHref = opt("fonts") || "../fonts/fonts.css";
if (!slug || !opt("src") || !start) { console.error("see header for usage"); process.exit(1); }
const PROJ = path.join(src, "project");
const OUT = path.resolve("cases", slug, "demo"), ASSETS = path.join(OUT, "case");
const exists = p => access(p).then(() => true, () => false);

const { load, renderFile, cssFiles, gfonts, styles, cache } = dcRenderer(PROJ);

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

const slides = [], imgRefs = new Set();
for (const [i, f] of order.entries()) {
  const d = await load(f);
  let html = denest(await renderFile(d, {})).html;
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
  html = assetize(html, imgRefs);
  const [w, h] = d.size || [1920, 1080];
  slides.push({ id: idOf.get(f), title: d.title, html, w, h });
}

// ---- assets ----
await mkdir(ASSETS, { recursive: true });
const cssLinks = [];
for (const c of cssFiles) { await copyFile(path.join(PROJ, c), path.join(ASSETS, path.basename(c))); cssLinks.push("case/" + path.basename(c)); }
for (const c of cssFiles) assetize(await readFile(path.join(PROJ, c), "utf8"), imgRefs);   // css urls stay relative to case/
const pageStyles = styles.map(s => assetize(s, imgRefs));
for (const r of imgRefs) { const s = path.join(PROJ, r), d = path.join(ASSETS, r); await mkdir(path.dirname(d), { recursive: true }); if (await exists(s)) await copyFile(s, d); else console.warn("  missing image", r); }
// fonts: the case page already ships the families as local files; check every family the slides ask for is there
const fontsCss = await readFile(path.resolve(OUT, fontsHref), "utf8").catch(() => "");
for (const u of gfonts) for (const fam of u.matchAll(/family=([^:&]+)/g)) { const name = decodeURIComponent(fam[1].replace(/\+/g, " ")); if (!fontsCss.includes(`'${name}'`)) console.warn(`  ! font ${name} is not in ${fontsHref}; run dc-to-page or fetch-fonts for it`); }

// ---- page ----
const W = slides[0].w, H = slides[0].h;
// A demo is the overview + 3-4 journeys only (owner, Dec 17 2026). Stand-alone product screens (a size other than the journey
// slide) are never part of it: drop them and make every link that led to one inert.
const dropIds = new Set(slides.filter(s => s.w !== W || s.h !== H).map(s => s.id));
for (let i = slides.length - 1; i >= 0; i--) if (dropIds.has(slides[i].id)) slides.splice(i, 1);
for (const s of slides) { s.screen = false; for (const id of dropIds) s.html = s.html.split(`href="#${id}"`).join('href="#"'); }
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · Interactive demo</title>
<meta name="description" content="${esc(title)}: click through the main journeys on real screens. Client work under NDA; names and logos are changed, results are real.">
<link rel="stylesheet" href="${esc(fontsHref)}">
${cssLinks.map(l => `<link rel="stylesheet" href="${l}">`).join("\n")}
<style>${pageStyles.join("\n")}</style>
<style>
html,body{margin:0;height:100%;overflow:hidden;background:${bg};-webkit-text-size-adjust:100%;text-size-adjust:100%}
#fit{position:absolute;left:0;top:0;transform-origin:0 0}
.slide{position:absolute;left:0;top:0;overflow:hidden}
.slide.screen{border-radius:28px;box-shadow:0 30px 60px -20px rgba(0,0,0,.35),0 0 0 1px rgba(0,0,0,.06)}
.demo-back{position:fixed;top:16px;left:16px;z-index:20;display:inline-flex;align-items:center;gap:8px;height:44px;padding:0 18px 0 14px;border:0;border-radius:999px;background:#fff;color:#161616;font:600 15px/1 Inter,system-ui,sans-serif;cursor:pointer;box-shadow:0 8px 24px -8px rgba(0,0,0,.35),0 0 0 1px rgba(0,0,0,.08)}
.demo-back[hidden]{display:none}
.demo-back:focus-visible{outline:3px solid #1F63D1;outline-offset:3px}
.slide[hidden]{display:none}
.demo-close{position:fixed;top:16px;right:16px;z-index:20;display:inline-flex;align-items:center;gap:8px;height:44px;padding:0 18px 0 14px;border-radius:999px;background:#161616;color:#fff;font:600 15px/1 Inter,system-ui,sans-serif;text-decoration:none;box-shadow:0 8px 24px -8px rgba(0,0,0,.45)}
.demo-close:hover{background:#2c2c2c}
.demo-close:focus-visible{outline:3px solid #1F63D1;outline-offset:3px}
.demo-hint{position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:20;margin:0;padding:6px 12px;border-radius:999px;background:rgba(22,22,22,.72);color:#fff;font:500 13px/1.3 Inter,system-ui,sans-serif;opacity:0;transition:opacity .25s;pointer-events:none}
.demo-hint.on{opacity:1}
@media (max-width:760px){.demo-hint{font-size:12px;max-width:calc(100% - 24px);text-align:center}}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
@media (prefers-reduced-motion:reduce){.demo-hint{transition:none}}
@media (max-width:760px){.demo-close,.demo-back{top:10px;height:36px;padding:0 12px 0 10px;font-size:13px;gap:6px}.demo-close{right:10px}.demo-back{left:10px}}
.demo-rotate{position:fixed;left:50%;transform:translateX(-50%);z-index:19;margin:0;display:none;align-items:center;gap:8px;padding:8px 14px;border-radius:999px;background:rgba(22,22,22,.86);color:#fff;font:500 13px/1.3 Inter,system-ui,sans-serif;white-space:nowrap;pointer-events:none}
@media (orientation:portrait) and (max-width:1100px){.demo-rotate{display:inline-flex}}
#bgfill{position:fixed;inset:0;z-index:0;overflow:hidden;pointer-events:none}
#bgin{position:absolute;left:0;top:0;transform-origin:0 0}
#bgin>*{position:absolute!important;inset:0!important;width:auto!important;height:auto!important}
#fit{z-index:1}
.slide a[href^="#"]:not([href="#"]){cursor:pointer}
.slide a:focus{outline:none}
.slide a:focus-visible{outline:2px solid #161616;outline-offset:3px}
.slide .pv-logo{transition:opacity .25s;border-radius:12px}.slide .pv-logo:hover{opacity:.72}
.slide .pv-hbtn:hover{background-image:linear-gradient(color-mix(in srgb,currentColor 9%,transparent),color-mix(in srgb,currentColor 9%,transparent))!important}
.slide .pv-hcard{transition:transform .55s cubic-bezier(.22,1,.36,1),box-shadow .55s cubic-bezier(.22,1,.36,1)}
.slide a.pv-hcard:hover,.slide .pv-hcard:has(> .pv-ovl:hover){transform:translateY(-4px);box-shadow:0 22px 40px rgba(20,22,26,.13)}
.slide .pv-hcard .pv-prev{-webkit-mask-image:-webkit-radial-gradient(#fff,#000);mask-image:radial-gradient(#fff,#000)}
.slide .pv-arrow{transition:background-color .18s,box-shadow .18s}
.slide .pv-arrow svg,.slide .pv-arrow svg *{transition:stroke .18s}
.slide a.pv-hcard:hover .pv-arrow,.slide .pv-hcard:has(> .pv-ovl:hover) .pv-arrow,.slide a.pv-arrow:hover{background-color:#161616!important;box-shadow:none!important}
.slide a.pv-hcard:hover .pv-arrow svg,.slide a.pv-hcard:hover .pv-arrow svg *,.slide .pv-hcard:has(> .pv-ovl:hover) .pv-arrow svg,.slide .pv-hcard:has(> .pv-ovl:hover) .pv-arrow svg *,.slide a.pv-arrow:hover svg,.slide a.pv-arrow:hover svg *{stroke:#fff!important}
@media (hover:none){.slide .pv-hbtn:hover{background-image:none!important}.slide a.pv-hcard:hover,.slide .pv-hcard:has(> .pv-ovl:hover){transform:none;box-shadow:none}}
@media (prefers-reduced-motion:reduce){.slide .pv-hcard,.slide .pv-arrow{transition:none}.slide a.pv-hcard:hover,.slide .pv-hcard:has(> .pv-ovl:hover){transform:none}}
@media (prefers-reduced-motion:reduce){.slide a{transition:none}}
</style>
</head><body>
<div id="bgfill" aria-hidden="true"><div id="bgin"></div></div>
<a class="demo-close" href="../" aria-label="Close demo and go back to the ${esc(title)} case"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>Close demo</a>
<button class="demo-back" id="back" type="button" hidden><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>Back to the journey</button>
<main id="fit" aria-label="${esc(title)} interactive demo">
${slides.map(s => `<section class="slide${s.screen ? " screen" : ""}" id="${s.id}" data-title="${esc(s.title)}" data-w="${s.w}" data-h="${s.h}" style="width:${s.w}px;height:${s.h}px" aria-label="${esc(s.title)}" hidden>${s.html}</section>`).join("\n")}
</main>
<p class="demo-hint" id="hint" aria-hidden="true">Use the outlined control, Next and Back, or the ← → keys. Esc closes the demo.</p>
<p class="demo-rotate" id="rotate" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="2" width="10" height="20" rx="2"/><path d="M3 9a9 9 0 0 1 3-5M21 15a9 9 0 0 1-3 5"/></svg>Turn your screen sideways for a bigger view</p>
<p class="sr" id="live" aria-live="polite"></p>
<script>
(function () {
  var fit = document.getElementById("fit"), live = document.getElementById("live"), hint = document.getElementById("hint");
  var back = document.getElementById("back"), slides = [].slice.call(document.querySelectorAll(".slide")), first = slides[0].id, ret = null, cur = null, t, moved = false;
  var bgfill = document.getElementById("bgfill"), bgin = document.getElementById("bgin"), painted = null;
  // The slide's own background and its full-size decoration layers are drawn once across the whole window, so the
  // background is not cut at the slide's edges; the slide keeps its content on a transparent root.
  // Hover roles, worked out once per slide: whole cards lift and their round arrow turns black, other controls get a soft tint.
  function isArrow(el) {
    var w = el.offsetWidth, h = el.offsetHeight;
    return w >= 32 && w <= 88 && Math.abs(w - h) <= 2 && !el.textContent.trim() && el.querySelector("svg") && parseFloat(getComputedStyle(el).borderTopLeftRadius) >= w / 2 - 1;
  }
  function classify(sl) {
    [].forEach.call(sl.querySelectorAll('a[href^="#"]:not([href="#"])'), function (a) {
      var p = a.parentElement, k = getComputedStyle(a);
      if (!a.textContent.trim() && k.position === "absolute" && p && a.offsetWidth >= p.offsetWidth * 0.9 && a.offsetHeight >= p.offsetHeight * 0.9 && a.offsetWidth >= 200) {
        a.classList.add("pv-ovl"); p.classList.add("pv-hcard"); host(p);
      } else if (a.offsetWidth >= 300 && a.offsetHeight >= 200) { a.classList.add("pv-hcard"); host(a); }
      else if (isArrow(a)) a.classList.add("pv-arrow");
      else if (/(^|\\s|-)(mark|logo)(\\s|$)/.test(a.className)) a.classList.add("pv-logo");
      else a.classList.add("pv-hbtn");
    });
    function host(c) { [].forEach.call(c.querySelectorAll("span,div"), function (e) { if (isArrow(e)) e.classList.add("pv-arrow"); }); }
  }
  function paintBg(s) {
    if (cur.classList.contains("screen")) return;
    var r = cur.firstElementChild; if (!r) return;
    if (!r.__deco) {
      var cs = getComputedStyle(r);
      r.__bg = { c: cs.backgroundColor, i: cs.backgroundImage, z: cs.backgroundSize, p: cs.backgroundPosition, r: cs.backgroundRepeat };
      r.__deco = [].filter.call(r.children, function (c) {
        var k = getComputedStyle(c);
        return k.position === "absolute" && !c.textContent.trim() && !c.querySelector("a,button,img,svg,input") &&
          c.offsetWidth >= r.offsetWidth * 0.98 && c.offsetHeight >= r.offsetHeight * 0.98;
      });
      r.style.background = "transparent";
      r.__deco.forEach(function (c) { c.style.visibility = "hidden"; });
    }
    if (painted !== r) {
      painted = r; bgin.innerHTML = "";
      bgin.style.backgroundColor = r.__bg.c; bgin.style.backgroundImage = r.__bg.i; bgin.style.backgroundSize = r.__bg.z;
      bgin.style.backgroundPosition = r.__bg.p; bgin.style.backgroundRepeat = r.__bg.r;
      r.__deco.forEach(function (c) { var n = c.cloneNode(true); n.style.visibility = "visible"; n.removeAttribute("id"); bgin.appendChild(n); });
    }
    bgin.style.width = innerWidth / s + "px"; bgin.style.height = innerHeight / s + "px"; bgin.style.transform = "scale(" + s + ")";
  }
  var closeA = document.querySelector(".demo-close");
  try { var ref = new URL(document.referrer); if (ref.origin === location.origin && ref.pathname !== location.pathname) { closeA.href = ref.href; closeA.setAttribute("aria-label", "Close demo and go back"); closeA.addEventListener("click", function (e) { if (history.length > 1) { e.preventDefault(); history.back(); } }); } } catch (e) {}
  function scale() {
    if (!cur) return;
    var w = +cur.dataset.w, h = +cur.dataset.h, pad = cur.classList.contains("screen") ? 88 : 0;
    var s = Math.min(innerWidth / w, (innerHeight - pad * 2) / h, cur.classList.contains("screen") ? 1.25 : 99);
    fit.style.width = w + "px"; fit.style.height = h + "px";
    fit.style.transform = "translate(" + (innerWidth - w * s) / 2 + "px," + (innerHeight - h * s) / 2 + "px) scale(" + s + ")"; paintBg(s);
    var rt = document.getElementById("rotate"); if (rt) rt.style.top = Math.min(innerHeight - 56, (innerHeight + h * s) / 2 + 20) + "px";
  }
  function show() {
    var id = decodeURIComponent(location.hash.slice(1)) || first;
    var el = document.getElementById(id);
    if (!el || !el.classList.contains("slide")) el = document.getElementById(first);
    if (cur === el) return;
    if (el.classList.contains("screen") && cur && !cur.classList.contains("screen")) ret = cur.id;
    if (cur) cur.hidden = true;
    el.hidden = false; cur = el; if (!el.__h) { el.__h = 1; classify(el); } back.hidden = !el.classList.contains("screen"); scale();
    document.title = el.dataset.title + " · ${esc(title).replace(/"/g, '\\"')} demo";
    live.textContent = el.dataset.title;
  }
  function flash() { hint.classList.add("on"); clearTimeout(t); t = setTimeout(function () { hint.classList.remove("on"); }, 2600); }
  function go(re, fb) {
    var a = [].slice.call(cur.querySelectorAll('a[href^="#"]')).filter(function (x) { return re.test(x.textContent.trim()) && x.getAttribute("href").length > 1; })[0];
    if (!a && fb) a = [].slice.call(cur.querySelectorAll('a[href^="#"]')).filter(function (x) { var h = x.getAttribute("href"); return h.length > 1 && h !== "#" + cur.id; })[0];
    if (a) location.replace(a.getAttribute("href")); else flash();
  }
  document.addEventListener("click", function (e) {
    var a = e.target.closest("a");
    if (a && a.getAttribute("href") === "#") { e.preventDefault(); flash(); return; }
    if (a && /^#./.test(a.getAttribute("href")) && a.closest(".slide")) { e.preventDefault(); location.replace(a.getAttribute("href")); return; }   // slides replace each other, so Close and the browser Back leave the demo in one step   // screen controls that lead nowhere
    if (!a && e.target.closest(".slide")) flash();
  });
  document.addEventListener("keydown", function (e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "ArrowRight") { e.preventDefault(); if (!cur.classList.contains("screen")) { var nx = [].slice.call(cur.querySelectorAll('a[href^="#j"]')).filter(function (x) { return cur.id === "overview" || /^(next|continue)\\b/i.test(x.textContent.trim()); })[0]; if (nx) location.replace(nx.getAttribute("href")); else flash(); } }
    else if (e.key === "ArrowLeft") { e.preventDefault(); if (cur.classList.contains("screen")) back.click(); else go(/^back\\b/i); }
    else if (e.key === "Escape") { if (cur.classList.contains("screen")) back.click(); else closeA.click(); }
  });
  back.addEventListener("click", function () { location.replace("#" + (ret || first)); });
  addEventListener("resize", scale); addEventListener("hashchange", function () { moved = true; show(); });
  show(); setTimeout(flash, 600);
})();
</script>
</body></html>
`;
await writeFile(path.join(OUT, "index.html"), applyFixes(html, await copyFixes()));
// the Design artifact's screens draw a fake iOS status bar; none is allowed (owner, Dec 17 2026), so every build strips it
execFileSync(process.execPath, [new URL("./no-status-bar.mjs", import.meta.url).pathname, path.join(OUT, "index.html")], { stdio: "inherit" });
const dead = slides.reduce((n, s) => n + (s.html.match(/href="#"/g) || []).length, 0);
console.log(`✓ ${slug} demo: ${slides.length} slides (${slides.map(s => s.id).join(", ")}), ${cssLinks.length} css, ${imgRefs.size} images, ${(html.length / 1024).toFixed(0)} KB, ${dead} inert screen links`);
