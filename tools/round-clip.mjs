// Rounded blocks must clip their children in Safari (owner, Dec 18 2026: Rosterline stages and the logo tile
// showed square glow corners outside the rounded edge). Safari ignores border-radius + overflow:hidden when a
// child is composited (scaled device, blurred glow, animated block); only a mask on the clipping box holds.
// A mask also cuts the box's own shadow and ring (it cut the logo tile's), so the clip moves to an inner
// wrapper: the outer .bh-abs keeps its radius, background, ring and shadow and gets overflow:visible; its
// children go into <div class="rc-in"> (inset 0, same radius, overflow hidden, Safari mask).
// Idempotent. Usage: node tools/round-clip.mjs cases/<slug> [...]
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
const MARK = "/* round-clip */";
const RULE = `${MARK}
.rc-in{position:absolute;left:0;top:0;right:0;bottom:0;border-radius:inherit;overflow:hidden;isolation:isolate}
[data-rc]{overflow:visible!important}
.card{isolation:isolate}
@supports (-webkit-hyphens:none){.rc-in,.bh-disp{-webkit-mask-image:-webkit-radial-gradient(#fff,#000)}}
`;
const JS = `<script>/* round-clip */(function(){var m=document.getElementById('main')||document;var l=m.querySelectorAll('.bh-abs');for(var i=0;i<l.length;i++){var e=l[i],c=getComputedStyle(e);if(c.overflow!=='hidden'||c.display!=='block'||!(parseFloat(c.borderTopLeftRadius)>0)||!e.firstChild||e.firstElementChild&&e.firstElementChild.className==='rc-in')continue;var w=document.createElement('div');w.className='rc-in';while(e.firstChild)w.appendChild(e.firstChild);e.appendChild(w);e.setAttribute('data-rc','')}})()</script>`;
for (const dir of process.argv.slice(2)) {
  const css = path.join(dir, "case", "site.css");
  let s = await readFile(css, "utf8");
  const i = s.indexOf(MARK);
  if (i >= 0) s = s.slice(0, i).replace(/\s+$/, "\n");
  await writeFile(css, s + "\n" + RULE);
  const idx = path.join(dir, "index.html");
  let h = await readFile(idx, "utf8");
  h = h.replace(/<script>\/\* round-clip \*\/.*?<\/script>/s, "");
  h = h.replace(/site\.css\?v=(\d+)/, (m, v) => `site.css?v=${+v + 1}`);
  h = h.replace(/<\/body>/, JS + "</body>");
  await writeFile(idx, h);
  console.log(dir, "ok");
}
