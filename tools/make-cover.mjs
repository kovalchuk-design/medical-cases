#!/usr/bin/env node
// Live HTML cover for the index gallery: the first module of a case page, on its own page.
// usage: node tools/make-cover.mjs <slug> [<slug> …]   → cases/<slug>/cover.html
// The cover fills its frame (object-fit: cover, anchored top; cover.html?ax=0 keeps the left edge, default centre) and is drawn from the case's own
// HTML and CSS, so no raster is involved. The index shows it in an iframe with pointer-events off.
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

function firstBand(html) {
  const start = html.search(/<div class="band[ "]/);
  if (start < 0) throw new Error("no .band in page");
  const re = /<div\b|<\/div>/g;
  re.lastIndex = start;
  let depth = 0, m;
  while ((m = re.exec(html))) {
    depth += m[0] === "</div>" ? -1 : 1;
    if (depth === 0) return html.slice(start, m.index + 6);
  }
  throw new Error("unbalanced .band");
}

for (const slug of process.argv.slice(2)) {
  const dir = path.join(root, "cases", slug);
  const html = fs.readFileSync(path.join(dir, "index.html"), "utf8");
  const head = html.slice(html.indexOf("<head>") + 6, html.indexOf("</head>"));
  const keep = [...head.matchAll(/<link[^>]+rel="stylesheet"[^>]*>|<style[\s\S]*?<\/style>/g)]
    .map((m) => m[0])
    .filter((s) => !/site\.css/.test(s));
  let band = firstBand(html)
    .replace(/<a\b([^>]*)\bhref="[^"]*"/g, "<a$1")      // nothing inside is a link
    .replace(/\stabindex="[^"]*"/g, "");
  // ids go, except those an SVG paint or clip refers to (url(#id), href="#id"): without them a
  // gradient logo mark paints black in Safari (owner, Dec 16 2026: VisitReady mark on the home card)
  const used = new Set([...band.matchAll(/url\(#([^)\s"']+)\)|href="#([^"]+)"/g)].map((m) => m[1] || m[2]));
  band = band.replace(/\sid="([^"]*)"/g, (all, id) => (used.has(id) ? all : ""));
  const out = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${slug} cover</title>
${keep.join("\n")}
<style>html,body{margin:0;height:100%;overflow:hidden;-webkit-text-size-adjust:100%;text-size-adjust:100%}
.cv{position:absolute;left:0;top:0;width:1400px;transform-origin:0 0}.cv .band{margin:0;position:relative}.cv .wrap{position:relative;width:1400px;overflow:hidden}.cv .bl,.cv .br{display:none}
*{animation:none!important;transition:none!important}</style></head>
<body aria-hidden="true"><div class="cv">${band}</div>
<script>(function(){var cv=document.querySelector('.cv'),m=/[?&]ax=([0-9.]+)/.exec(location.search),ax=m?Math.min(1,Math.max(0,+m[1])):.5;function fit(){var w=innerWidth,h=innerHeight,ch=cv.scrollHeight||1;var s=Math.max(w/1400,h/ch);cv.style.transform='translate('+((w-1400*s)*ax)+'px,0) scale('+s+')'}fit();addEventListener('resize',fit);document.fonts&&document.fonts.ready.then(fit)})();</script>
</body></html>`;
  fs.writeFileSync(path.join(dir, "cover.html"), out);
  console.log(slug, "cover.html", out.length);
}
