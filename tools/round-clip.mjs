// Rounded blocks clip their children in Safari too (owner, Dec 18 2026: Rosterline stages and the logo tile
// showed square glow corners outside the rounded edge). Safari ignores border-radius + overflow:hidden when a
// child is composited (scaled device, blurred glow, animated block); isolation:isolate and will-change:transform give the box its own
// layer and the clip holds. No mask on boxes with their own shadow or ring: a mask cuts them (owner, Dec 18 2026, logo tile). Idempotent. Usage: node tools/round-clip.mjs cases/<slug> [...]
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
const MARK = "/* round-clip */";
const RULE = `${MARK}
.bh-abs,.bh-disp,.card,[style*="border-radius"][style*="overflow: hidden"],[style*="border-radius"][style*="overflow:hidden"]{isolation:isolate}
.bh-abs[style*="overflow: hidden"],.bh-disp{will-change:transform}
@supports (-webkit-hyphens:none){.bh-disp{-webkit-mask-image:-webkit-radial-gradient(#fff,#000)}}
`;
for (const dir of process.argv.slice(2)) {
  const css = path.join(dir, "case", "site.css");
  let s = await readFile(css, "utf8");
  if (s.includes(MARK)) { console.log(dir, "already"); continue; }
  await writeFile(css, s + "\n" + RULE);
  const idx = path.join(dir, "index.html");
  const h = (await readFile(idx, "utf8")).replace(/site\.css\?v=(\d+)/, (m, v) => `site.css?v=${+v + 1}`);
  await writeFile(idx, h);
  console.log(dir, "ok");
}
