#!/usr/bin/env node
// Design-canvas Behance modules (*.dc.html, 1400px artboards) → one static case page, without a browser.
// Same page shape as dc-to-page.mjs (full-bleed bands, 1400px modules zoomed to fit), but rendered by dc-render.mjs,
// so it runs where no Chromium is installed. Band colour = the module root's own background.
//   cases/<slug>/index.html, cases/<slug>/case/ (css, images, site.css); fonts: run fetch-fonts.mjs first.
//
// Usage:
//   node tools/dc-to-case.mjs --slug 06-carefill --src <dir with project/> --title Carefill
//        --modules "BV-00-cover.dc.html,BV-01-about.dc.html,…" [--desc "…"] [--demo demo/] [--figma <fileKey>] [--bleed 1]
import { readFile, writeFile, mkdir, copyFile, access } from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { dcRenderer, assetize, esc } from "./dc-render.mjs";
import { FAB_CSS, fabHtml, BACK_LINK, BACK_NAV } from "./demo-button.mjs";
import { NDA_NOTE, FOOTER_LINE, SLIM_FOOT_CSS, copyFixes, applyFixes } from "./nda-copy.mjs";

const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf("--" + k); return i >= 0 ? args[i + 1] : null; };
const slug = opt("slug"), src = path.resolve(opt("src") || ""), title = opt("title") || slug, desc = opt("desc") || "";
const demo = opt("demo"), figma = opt("figma");
// --bleed "1,5": 1-based module numbers whose decorative background layers (glows, beams, full-size texture) run past
// the 1400px artboard into the side fields, so a wide screen shows one continuous background instead of a cut edge.
const bleed = new Set((opt("bleed") || "").split(",").map(Number).filter(Boolean));
const modules = (opt("modules") || "").split(",").map(s => s.trim()).filter(Boolean);
if (!slug || !opt("src") || !modules.length) { console.error("see header for usage"); process.exit(1); }
const PROJ = path.join(src, "project"), OUT = path.resolve("cases", slug), CASE = path.join(OUT, "case");
const exists = p => access(p).then(() => true, () => false);
const { load, renderFile, cssFiles, gfonts, styles } = dcRenderer(PROJ);

const refs = new Set(), parts = [];
for (const [i, f] of modules.entries()) {
  let html = await renderFile(await load(f), {});
  const p = `m${i}-`;
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));
  if (ids.size) html = html.replace(/\sid="([^"]+)"/g, (_, v) => ` id="${p}${v}"`).replace(/url\(#([^)]+)\)/g, (s, v) => ids.has(v) ? `url(#${p}${v})` : s).replace(/((?:xlink:)?href)="#([^"]+)"/g, (s, a, v) => ids.has(v) ? `${a}="#${p}${v}"` : s);
  html = html.replace(/\s(href)="[^"#]*\.dc\.html"/g, "").replace(/<a\b(?![^>]*\bhref=)/g, "<a");
  html = assetize(html, refs);
  const root = html.match(/^\s*<[a-z]+\b[^>]*style="([^"]*)"/i);
  const bg = root && (root[1].match(/background(?:-color)?:\s*([^;]+(?:\([^)]*\)[^;]*)*)/) || [])[1];
  const vbg = root && (root[1].match(/--bg:\s*([^;]+)/) || [])[1]; // modules that set their fill through --bg (Rounds .bhm)
  parts.push({ f, html, bg: bg || vbg || "transparent" });
  console.log(`  ${f}`);
}

await mkdir(CASE, { recursive: true });
const cssLinks = [];
for (const c of cssFiles) { await copyFile(path.join(PROJ, c), path.join(CASE, path.basename(c))); cssLinks.push("case/" + path.basename(c)); assetize(await readFile(path.join(PROJ, c), "utf8"), refs); }
const pageStyles = styles.map(s => assetize(s, refs));
for (const r of refs) { const s = path.join(PROJ, r), d = path.join(CASE, r); await mkdir(path.dirname(d), { recursive: true }); if (await exists(s)) await copyFile(s, d); else console.warn("  missing", r); }
const fontsCss = await readFile(path.join(OUT, "fonts", "fonts.css"), "utf8").catch(() => "");
for (const u of gfonts) for (const fam of u.matchAll(/family=([^:&]+)/g)) { const n = decodeURIComponent(fam[1].replace(/\+/g, " ")); if (!fontsCss.includes(`'${n}'`)) console.warn(`  ! font ${n} missing: node tools/fetch-fonts.mjs ${slug} "${n}:300..700"`); }

// Header holds only "← All cases" (owner, Dec 16 2026): no Case pill, no Figma link; the demo has its floating button.
const links = [`<a href="./" aria-current="page">Case</a>`, ...(demo ? [`<a href="${esc(demo)}">Interactive demo</a>`] : []), ...(figma ? [`<a href="https://www.figma.com/design/${figma}" rel="noopener">Figma file</a>`] : [])];
const bands = parts.map((p, i) => `<div class="band${bleed.has(i + 1) ? " bleed" : ""}" style="background:${esc(p.bg)}"><div class="wrap"><section aria-label="Module ${i + 1}">${p.html}</section></div></div>`).join("\n");
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · Case study</title><meta name="description" content="${esc(desc)}">
<link rel="stylesheet" href="fonts/fonts.css">
${cssLinks.map(l => `<link rel="stylesheet" href="${l}">`).join("\n")}
<style>${pageStyles.join("\n")}</style>
<link rel="stylesheet" href="case/site.css?v=7">
</head><body>
<a class="skip" href="#main">Skip to content</a>
<header class="site">${BACK_LINK}</header>${BACK_NAV}${demo ? fabHtml(demo, title) : ""}
<main id="main" class="page"><h1 class="sr">${esc(title)}</h1>
${bands}
</main>
<footer class="site-foot"><p>${FOOTER_LINE}</p></footer>
<script>/* fit: modules below 1400px are scaled as a whole with transform, never CSS zoom (iPad Safari zoomed the boxes but not the text, so text ran over text; owner, Dec 16 2026) */(function(){var W=document.querySelectorAll('.wrap');function fit(){var s=Math.min(1,document.documentElement.clientWidth/1400);W.forEach(function(el,i){var b=el.parentNode,top=i?0:56;if(s<1){el.style.transform='scale('+s+')';el.style.transformOrigin='0 0';el.style.marginLeft='0';b.style.boxSizing='content-box';b.style.paddingTop=top?top+'px':'';b.style.height=el.offsetHeight*s+'px'}else{el.style.transform='';el.style.transformOrigin='';el.style.marginLeft='';b.style.boxSizing='';b.style.paddingTop='';b.style.height=''}})}fit();addEventListener('resize',fit);addEventListener('load',fit);if(window.ResizeObserver){var ro=new ResizeObserver(fit);W.forEach(function(el){ro.observe(el)})}})();</script>
</body></html>
`;
await writeFile(path.join(OUT, "index.html"), applyFixes(html, await copyFixes()));
// the Design artifact's screens draw a fake iOS status bar; none is allowed (owner, Dec 17 2026), so every build strips it
execFileSync(process.execPath, [new URL("./no-status-bar.mjs", import.meta.url).pathname, path.join(OUT, "index.html")], { stdio: "inherit" });
await writeFile(path.join(CASE, "site.css"), `html{scroll-behavior:smooth;-webkit-text-size-adjust:100%;text-size-adjust:100%}
body{margin:0;background:#E9ECE4}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.page{width:100%}
.band{position:relative;width:100%;overflow:hidden}
.wrap{position:relative;width:1400px;margin:0 auto;overflow:hidden}
.band.bleed .wrap,.band.bleed .wrap>section>.m{overflow:visible}
.band.bleed .m>.bh-abs[style*="width:1400px"]{left:-1400px!important;width:4200px!important}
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
console.log(`✓ ${slug}: ${parts.length} modules, ${refs.size} images, ${(html.length / 1024).toFixed(0)} KB`);
