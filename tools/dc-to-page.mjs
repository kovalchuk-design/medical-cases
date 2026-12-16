#!/usr/bin/env node
// Design-canvas Behance modules (*.dc.html, 1400px artboards) → one static case page.
//   cases/<slug>/index.html      modules stacked, each on a full-bleed band (colours sampled from the module's own edges)
//   cases/<slug>/case/           copied css + img (everything the modules reference)
//   cases/<slug>/fonts/          Google Fonts the modules use (latin subset) + fonts.css
//   cases/<slug>/cover.webp      808x632 card cover (a cover artboard, or a crop of the first module)
// The modules are rendered with the canvas runtime in headless Chromium, so imported screens (<dc-import>) are inlined.
//
// Usage:
//   node tools/dc-to-page.mjs --slug 01-rosterline --src <dir with project/> --runtime <dc-runtime.js>
//        --modules "BW-01-Cover.dc.html,BW-02-Overview.dc.html,…" --title Rosterline
//        [--desc "…"] [--figma <fileKey>] [--cover BAcover.dc.html] [--extra "Label|url,Label|url"] [--demo demo/]
import { createRequire } from "node:module";
import { readFile, writeFile, mkdir, copyFile, access } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import sharp from "sharp";
import { FAB_CSS, fabHtml, BACK_LINK, BACK_NAV } from "./demo-button.mjs";
import { NDA_NOTE, FOOTER_LINE, SLIM_FOOT_CSS, copyFixes, applyFixes } from "./nda-copy.mjs";
import { setGlobalDispatcher, EnvHttpProxyAgent } from "undici";
const { chromium } = createRequire(import.meta.url)("playwright");
if (process.env.HTTPS_PROXY || process.env.https_proxy) setGlobalDispatcher(new EnvHttpProxyAgent());

const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf("--" + k); return i >= 0 ? args[i + 1] : null; };
const slug = opt("slug"), src = path.resolve(opt("src") || ""), runtime = path.resolve(opt("runtime") || "");
const modules = (opt("modules") || "").split(",").map(s => s.trim()).filter(Boolean);
const title = opt("title") || slug, desc = opt("desc") || "", figma = opt("figma"), coverFile = opt("cover");
const demo = opt("demo");
const extra = (opt("extra") || "").split(",").filter(Boolean).map(s => s.split("|"));
if (!slug || !opt("src") || !opt("runtime") || !modules.length) { console.error("see header for usage"); process.exit(1); }
const OUT = path.resolve("cases", slug), CASE = path.join(OUT, "case"), FONTS = path.join(OUT, "fonts");
const exists = p => access(p).then(() => true, () => false);
const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

// ---- static server: project/ + runtime as support.js ----
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".json": "application/json" };
const srv = http.createServer(async (q, r) => {
  const u = decodeURIComponent(q.url.split("?")[0]);
  const f = u === "/project/support.js" ? runtime : path.join(src, u);
  try { const d = await readFile(f); r.writeHead(200, { "Content-Type": MIME[path.extname(f)] || "application/octet-stream" }); r.end(d); }
  catch { r.writeHead(404); r.end("nf"); }
}).listen(0);
await new Promise(r => srv.on("listening", r));
const BASE = `http://localhost:${srv.address().port}/project/`;

await mkdir(CASE, { recursive: true }); await mkdir(FONTS, { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({ deviceScaleFactor: 1 });

async function renderModule(file, scale = 1) {
  const page = await (scale === 1 ? ctx : await browser.newContext({ deviceScaleFactor: scale })).newPage();
  const bad = [];
  page.on("requestfailed", r => !/fonts\.(googleapis|gstatic)/.test(r.url()) && bad.push("RF " + r.url()));
  page.on("response", r => r.status() >= 400 && !/fonts\./.test(r.url()) && bad.push(r.status() + " " + r.url()));
  await page.setViewportSize({ width: 1400, height: 1200 });
  await page.goto(BASE + file, { waitUntil: "load" });
  await page.waitForSelector(".sc-host > *", { timeout: 20000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1200);
  return { page, bad };
}

// ---- 1. render + extract ----
const parts = [], cssFiles = new Set(), gfonts = new Set(), styleSeen = new Set(), styles = [], imgRefs = new Set();
for (const f of modules) {
  const { page, bad } = await renderModule(f);
  const data = await page.evaluate(() => {
    const host = document.querySelector(".sc-host");
    const root = host.firstElementChild;
    root.querySelectorAll("[data-dc-tpl]").forEach(e => e.removeAttribute("data-dc-tpl"));
    const links = [...document.head.querySelectorAll("link[rel=stylesheet]")].map(l => l.getAttribute("href"));
    const st = [...document.head.querySelectorAll("style")].map(s => s.textContent).filter(t => !/^\s*\.sc-placeholder/.test(t) && !/^\s*x-dc\s*\{/.test(t) && t.trim() !== "body{margin:0}");
    const b = root.getBoundingClientRect();
    return { html: root.outerHTML, w: Math.round(b.width), h: Math.round(b.height), links, st, title: document.title };
  });
  const shot = await page.locator(".sc-host > *").first().screenshot();
  await page.close();
  for (const l of data.links) { if (/^https:\/\/fonts\.googleapis\.com/.test(l)) gfonts.add(l.replace(/&amp;/g, "&")); else if (!/^https?:/.test(l) && l !== "support.js") cssFiles.add(l); }
  for (const s of data.st) if (!styleSeen.has(s)) { styleSeen.add(s); styles.push(s); }
  for (const m of data.html.matchAll(/img\/[\w./-]+\.(?:jpg|jpeg|png|webp|svg)/g)) imgRefs.add(m[0]);
  // band colours from the module's own left/right edges
  const raw = await sharp(shot).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = raw.info;
  const sample = x0 => { const out = []; const N = Math.min(24, Math.max(2, Math.floor(H / 60))); for (let i = 0; i < N; i++) { const y = Math.min(H - 1, Math.round((i + .5) * H / N)); let r = 0, g = 0, b = 0, n = 0; for (let x = x0; x < x0 + 3; x++) for (let yy = Math.max(0, y - 3); yy <= Math.min(H - 1, y + 3); yy++) { const o = (yy * W + x) * 3; r += raw.data[o]; g += raw.data[o + 1]; b += raw.data[o + 2]; n++; } out.push([r / n, g / n, b / n].map(Math.round)); } return out; };
  const grad = c => `linear-gradient(to bottom,${c.map((v, i) => `rgb(${v}) ${(i / (c.length - 1) * 100).toFixed(1)}%`).join(",")})`;
  parts.push({ file: f, data, left: grad(sample(4)), right: grad(sample(W - 7)), shot });
  if (bad.length) console.warn("  !", f, [...new Set(bad)].slice(0, 4));
  console.log(`  ${f}: ${data.w}×${data.h}`);
}

// ---- 2. copy css + images ----
const cssLinks = [];
for (const c of cssFiles) { await copyFile(path.join(src, "project", c), path.join(CASE, path.basename(c))); cssLinks.push(`case/${path.basename(c)}`); }
let missing = 0;
for (const r of imgRefs) { const s = path.join(src, "project", r), d = path.join(CASE, r); await mkdir(path.dirname(d), { recursive: true }); if (await exists(s)) await copyFile(s, d); else { missing++; console.warn("  missing image", r); } }
// image urls inside copied css (relative to the css file) are served from case/ too
for (const c of cssFiles) { const t = await readFile(path.join(CASE, path.basename(c)), "utf8"); for (const m of t.matchAll(/url\(["']?(img\/[\w./-]+)["']?\)/g)) { const s = path.join(src, "project", m[1]), d = path.join(CASE, m[1]); await mkdir(path.dirname(d), { recursive: true }); if (await exists(s)) await copyFile(s, d); } }

// ---- 3. fonts (latin subset) ----
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";
let fontsCss = "", fi = 0; const done = new Map();
for (const url of gfonts) {
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if (!res.ok) { console.warn("  font css failed", url); continue; }
  for (const m of (await res.text()).matchAll(/\/\*\s*([\w-]+)\s*\*\/\s*(@font-face\s*\{[^}]+\})/g)) {
    if (m[1] !== "latin") continue;
    const u = m[2].match(/url\((https:[^)]+)\)/)[1];
    if (!done.has(u)) { const name = `font-${++fi}.woff2`; await writeFile(path.join(FONTS, name), Buffer.from(await (await fetch(u)).arrayBuffer())); done.set(u, name); }
    fontsCss += m[2].replace(/url\([^)]+\)/, `url(${done.get(u)})`) + "\n";
  }
}
await writeFile(path.join(FONTS, "fonts.css"), fontsCss);

// ---- 4. compose the page ----
const fix = h => h.replace(/url\((["']?)img\//g, "url($1case/img/").replace(/(src|href)="img\//g, '$1="case/img/');
const allStyles = styles.map(fix).join("\n");
const nav = [BACK_LINK];
// Header holds only "← All cases" (owner, Dec 16 2026): no Case pill, no Figma link; the demo has its floating button.
const links = [`<a href="./" aria-current="page">Case</a>`, ...(demo ? [`<a href="${esc(demo)}">Interactive demo</a>`] : []), ...extra.map(([l, u]) => `<a href="${esc(u)}">${esc(l)}</a>`), ...(figma ? [`<a href="https://www.figma.com/design/${figma}" rel="noopener">Figma file</a>`] : [])];
const bands = parts.map((p, i) => `<div class="band"><i class="bl" style="background:${p.left}"></i><i class="br" style="background:${p.right}"></i><div class="wrap"><section aria-label="Module ${i + 1}">${fix(p.data.html)}</section></div></div>`).join("\n");
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · Case study</title><meta name="description" content="${esc(desc)}">
<link rel="stylesheet" href="fonts/fonts.css">
${cssLinks.map(l => `<link rel="stylesheet" href="${l}">`).join("\n")}
<style>${allStyles}</style>
<link rel="stylesheet" href="case/site.css?v=7">
</head><body>
<a class="skip" href="#main">Skip to content</a>
<header class="site">${nav.join("")}</header>${BACK_NAV}${demo ? fabHtml(demo, title) : ""}
<main id="main" class="page"><h1 class="sr">${esc(title)}</h1>
${bands}
</main>
<footer class="site-foot"><p>${FOOTER_LINE}</p></footer>
<script>/* fit: modules below 1400px are scaled as a whole with transform, never CSS zoom (iPad Safari zoomed the boxes but not the text, so text ran over text; owner, Dec 16 2026) */(function(){var W=document.querySelectorAll('.wrap');function fit(){var s=Math.min(1,document.documentElement.clientWidth/1400);W.forEach(function(el,i){var b=el.parentNode,top=i?0:56;if(s<1){el.style.transform='scale('+s+')';el.style.transformOrigin='0 0';el.style.marginLeft='0';b.style.boxSizing='content-box';b.style.paddingTop=top?top+'px':'';b.style.height=el.offsetHeight*s+'px'}else{el.style.transform='';el.style.transformOrigin='';el.style.marginLeft='';b.style.boxSizing='';b.style.paddingTop='';b.style.height=''}})}fit();addEventListener('resize',fit);addEventListener('load',fit);if(window.ResizeObserver){var ro=new ResizeObserver(fit);W.forEach(function(el){ro.observe(el)})}})();</script>
</body></html>
`;
await writeFile(path.join(OUT, "index.html"), applyFixes(html, await copyFixes()));
await writeFile(path.join(CASE, "site.css"), `html{scroll-behavior:smooth;-webkit-text-size-adjust:100%;text-size-adjust:100%}
body{margin:0;background:#E9ECE4}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.page{width:100%}
.band{position:relative;width:100%;overflow:hidden}
.band .bl,.band .br{position:absolute;top:0;bottom:0;width:50.2%}
.band .bl{left:0}.band .br{right:0}
.wrap{position:relative;width:1400px;margin:0 auto;overflow:hidden}
.skip{position:absolute;left:8px;top:-60px;background:#161616;color:#fff;padding:10px 16px;border-radius:8px;z-index:50;font:500 14px system-ui,sans-serif}
.skip:focus{top:8px}
header.site{position:sticky;top:0;z-index:30;display:flex;align-items:center;gap:24px;justify-content:space-between;padding:10px 24px;background:#F4F5F2e6;backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border-bottom:1px solid #DADDD8;font:500 14px/1 system-ui,-apple-system,sans-serif}
header.site a{color:#161616;text-decoration:none;padding:10px 14px;border-radius:99px;min-height:40px;display:inline-flex;align-items:center}
header.site a:hover{background:#16161614}
@media (max-width:720px){header.site{gap:8px;padding:8px 12px}header.site a{padding:8px 10px;white-space:nowrap}header.site nav{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;min-width:0}header.site nav::-webkit-scrollbar{display:none}header.site .back{flex:none}}
header.site a[aria-current=page]{background:#161616;color:#fff}
header.site nav{display:flex;gap:4px;flex-wrap:wrap}
header.site a:focus-visible,.skip:focus-visible{outline:3px solid #1F63D1;outline-offset:2px}
.site-foot{background:#161616;color:#C9D0CA;padding:40px 24px;text-align:center;font:400 14px/1.5 system-ui,sans-serif}
.site-foot p{margin:0 auto;max-width:760px}
${SLIM_FOOT_CSS}
` + (demo ? FAB_CSS : ""));

// ---- 5. cover ----
if (coverFile) {
  const { page } = await renderModule(coverFile, 2);
  await sharp(await page.locator(".sc-host > *").first().screenshot()).resize(1616, 1264, { fit: "cover" }).webp({ quality: 86 }).toFile(path.join(OUT, "cover.webp"));
  await page.close();
} else {
  const m0 = await sharp(parts[0].shot).metadata();
  await sharp(parts[0].shot).extract({ left: 0, top: 0, width: m0.width, height: Math.min(m0.height, Math.round(m0.width * 632 / 808)) }).resize(1616, 1264, { fit: "cover" }).webp({ quality: 86 }).toFile(path.join(OUT, "cover.webp"));
}

// ---- 6. verify: each section of the composed page vs the module rendered alone ----
const vp = await (await browser.newContext({ deviceScaleFactor: 1 })).newPage();
await vp.setViewportSize({ width: 1400, height: 1000 });
await vp.goto("file://" + path.join(OUT, "index.html"), { waitUntil: "load" });
await vp.addStyleTag({ content: "header.site{display:none!important}" });
await vp.evaluate(() => document.fonts.ready); await vp.waitForTimeout(800);
const errs = []; let worst = 0;
for (let i = 0; i < parts.length; i++) {
  const el = vp.locator(".wrap").nth(i);
  const a = await sharp(await el.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const b = await sharp(parts[i].shot).resize(a.info.width, a.info.height, { fit: "fill" }).removeAlpha().raw().toBuffer();
  let s = 0; for (let k = 0; k < a.data.length; k += 7) s += Math.abs(a.data[k] - b[k]);
  const d = s / (a.data.length / 7); worst = Math.max(worst, d);
  if (d > 2) errs.push(`${parts[i].file}: diff ${d.toFixed(2)}`);
}
console.log(`✓ ${slug}: ${parts.length} modules, ${imgRefs.size - missing} images, ${done.size} font files, worst section diff ${worst.toFixed(2)}${errs.length ? "\n  check: " + errs.join("; ") : ""}`);
await browser.close(); srv.close();
