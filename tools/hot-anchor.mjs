#!/usr/bin/env node
// Bakes into a demo which control each outlined "next step" link belongs to (data-hk), so the outline
// follows its control in every browser (owner, Dec 16 2026: on a Mac the outline had slid off its button).
// 1. Open tools/hot-map.html?page=cases/<slug>/demo/ on the live site (a design-exact Chromium), copy the
//    lines "<slide>|<n>|<index>|…" into a text file.
// 2. node tools/hot-anchor.mjs cases/<slug>/demo/index.html <map.txt>
// 3. node tools/demo-polish.mjs cases/<slug>/demo/index.html   (adds the script that sizes the outlines)
// Re-run 1–3 whenever a slide's markup changes. An outline link with no data-hk is reported by case-audit.html.
import fs from "node:fs";
const [file, mapFile] = process.argv.slice(2);
let s = fs.readFileSync(file, "utf8");
const map = {};
for (const line of fs.readFileSync(mapFile, "utf8").split(/\n/)) {
  const m = line.trim().match(/^([\w-]+)\|(\d+)\|(-?\d+)/);
  if (m && +m[3] >= 0) (map[m[1]] ||= {})[m[2]] = m[3];
}
const isHot = tag => /class="(?:pv-h(?:ot|s)|hs)\b/.test(tag) || (/dashed/.test(tag) && /position:\s*absolute/.test(tag));
const starts = [...s.matchAll(/<section class="slide" id="([^"]+)"/g)].map(m => [m.index, m[1]]);
let out = "", last = 0, n = 0, miss = [];
starts.forEach(([at, id], i) => {
  const end = i + 1 < starts.length ? starts[i + 1][0] : s.length;
  let k = 0;
  const sec = s.slice(at, end).replace(/<a\b[^>]*>(?=<\/a>)/g, tag => {
    if (!isHot(tag)) return tag;
    const idx = map[id]?.[k++];
    tag = tag.replace(/ data-hk="[^"]*"/, "");
    if (idx === undefined) { miss.push(id); return tag; }
    n++;
    return tag.replace(/^<a\b/, `<a data-hk="${idx}"`);
  });
  out += s.slice(last, at) + sec; last = end;
});
out += s.slice(last);
fs.writeFileSync(file, out);
console.log(`${file}: ${n} outlines anchored` + (miss.length ? `; NO MAP for ${miss.join(", ")}` : ""));
