#!/usr/bin/env node
// Case pages: the header is a floating glass bar, not a white strip across the top (owner, Dec 16 2026).
// The bar is the width of the content column (its text lines up with the module's 96px margin), sits 16px
// below the top of the window over the hero, blurs what is behind it and takes its tint from the band it
// floats over: light glass with dark text on light bands, dark glass with light text on dark ones.
// The bar is 48px tall at 14px from the top (ends at 62px): hero content starts at 80px or lower, so nothing is covered.
// Left: "← All cases"; right: the home page's sections (AI approach, Experience, Contact) and the "Open to work" pill,
// as on the home header (owner, Dec 16 2026: the case name only repeated the page). Idempotent.
// Usage: node tools/float-header.mjs cases/<slug>/index.html [...]   (patches that case's case/site.css too)
import fs from "node:fs";
import path from "node:path";

const CSS = `/* float-head */
header.site{position:fixed;top:14px;left:50%;transform:translateX(-50%);width:min(1240px,calc(100% - 32px));height:48px;box-sizing:border-box;z-index:300;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:0 6px 0 4px;border:1px solid rgba(255,255,255,.45);border-radius:999px;background:rgba(246,247,244,.58);backdrop-filter:blur(18px) saturate(1.5);-webkit-backdrop-filter:blur(18px) saturate(1.5);box-shadow:0 8px 28px -16px rgba(16,18,20,.28);font:500 14px/1 system-ui,-apple-system,sans-serif;color:#161616;transition:background-color .35s,border-color .35s,color .35s}
header.site a{color:inherit;min-height:38px;padding:0 14px}
header.site a:hover{background:rgba(22,22,22,.07)}
header.site .hd-right{display:flex;align-items:center;gap:2px}
header.site .hd-nav{display:flex;gap:2px}
header.site .hd-status{gap:9px;margin-left:6px;background:#161616;color:#fff;border-radius:99px;white-space:nowrap}
header.site a.hd-status:hover{background:#2c2c2c}
header.site .hd-dot{width:8px;height:8px;border-radius:50%;background:#D8F35C;flex:none;animation:hd-ping 2.4s infinite}
@keyframes hd-ping{0%{box-shadow:0 0 0 0 rgba(216,243,92,.67)}70%,100%{box-shadow:0 0 0 9px rgba(216,243,92,0)}}
header.site.on-dark .hd-status{background:#F4F5F2;color:#161616}
header.site.on-dark a.hd-status:hover{background:#fff}
header.site.on-dark{background:rgba(24,26,28,.38);border-color:rgba(255,255,255,.12);color:#F4F5F2;box-shadow:0 8px 28px -16px rgba(0,0,0,.5)}
header.site.on-dark a:hover{background:rgba(255,255,255,.1)}
header.site.on-dark a:focus-visible{outline-color:#fff}
@media (max-width:720px){header.site{top:8px;height:44px;width:calc(100% - 16px);padding:0 4px 0 2px}header.site .hd-nav{display:none}}
@media (prefers-reduced-motion:reduce){header.site{transition:none}header.site .hd-dot{animation:none}}
/* /float-head */
`;
const SCRIPT = `<script id="float-head">(function(){var h=document.querySelector("header.site");if(!h)return;var y=0,q=0;
function lum(c){var m=c&&c.match(/rgba?\\(([^)]+)\\)/);if(m){var p=m[1].split(/[ ,\\/]+/).map(parseFloat);if(p.length>3&&p[3]===0)return -1;return (0.2126*p[0]+0.7152*p[1]+0.0722*p[2])/255}m=c&&c.match(/#([0-9a-f]{6})/i);if(m){var n=parseInt(m[1],16);return (0.2126*(n>>16)+0.7152*(n>>8&255)+0.0722*(n&255))/255}return -1}
function tint(){q=0;var mid=h.getBoundingClientRect(),cy=mid.top+mid.height/2,b=null;[].some.call(document.querySelectorAll("#main .band"),function(e){var r=e.getBoundingClientRect();if(r.top<=cy&&r.bottom>cy){b=e;return true}});var l=-1;if(b){var cs=getComputedStyle(b);l=lum(cs.backgroundColor);if(l<0)l=lum(cs.backgroundImage)}h.classList.toggle("on-dark",l>=0&&l<.42)}
function req(){if(!q)q=requestAnimationFrame(tint)}addEventListener("scroll",req,{passive:true});addEventListener("resize",req);addEventListener("load",tint);tint()})();</script>`;

for (const file of process.argv.slice(2)) {
  let s = fs.readFileSync(file, "utf8");
  const name = ((s.match(/<title>([^<]+)/) || [])[1] || "").split(/ [·—|–-] /)[0].trim();
  s = s.replace(/<span class="hd-title">[^<]*<\/span>/, "").replace(/<div class="hd-right">[\s\S]*?<\/a><\/div>(?=<\/header>)/, "");
  const RIGHT = `<div class="hd-right"><nav class="hd-nav" aria-label="Portfolio"><a href="../../#approach">AI approach</a><a href="../../#experience">Experience</a><a href="../../#contact">Contact</a></nav><a class="hd-status" href="../../#contact"><span class="hd-dot" aria-hidden="true"></span>Open to work</a></div>`;
  // start in the right tint, so the bar does not flash light over a dark hero before the script runs
  const band = (s.slice(s.indexOf("<main")).match(/<div class="band[^"]*"[^>]*>/) || [""])[0];
  const c0 = (band.match(/background:[^;"]*?(#[0-9a-fA-F]{6}|rgb\([^)]*\))/) || [])[1];
  let dark = false;
  if (c0) { const v = c0.startsWith("#") ? [1, 3, 5].map(i => parseInt(c0.slice(i, i + 2), 16)) : c0.match(/\d+/g).map(Number); dark = (0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]) / 255 < 0.42; }
  s = s.replace(/<header class="site[^"]*">/, `<header class="site${dark ? " on-dark" : ""}">`);
  s = s.replace(/(<header class="site[^"]*">[\s\S]*?)(<\/header>)/, (m, a, b) => `${a}${RIGHT}${b}`);
  s = s.replace(/<script id="float-head">[\s\S]*?<\/script>/, "");
  s = s.replace(/<\/header>/, `</header>${SCRIPT}`);
  fs.writeFileSync(file, s);
  const cssFile = path.join(path.dirname(file), "case", "site.css");
  let css = fs.readFileSync(cssFile, "utf8").replace(/\/\* float-head \*\/[\s\S]*?\/\* \/float-head \*\/\n?/, "");
  fs.writeFileSync(cssFile, css.trimEnd() + "\n" + CSS);
  console.log(`${file}: floating header (${name})`);
}
