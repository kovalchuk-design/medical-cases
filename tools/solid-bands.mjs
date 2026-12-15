// Collapses a band's side fills (.bl/.br gradients) into one solid band colour when both edges are one flat colour.
// Safari can draw a flat gradient a shade off a solid fill, which shows as two strips beside a 1400px module.
// Usage: node tools/solid-bands.mjs cases/<slug>/index.html [...]
import { readFileSync, writeFileSync } from "node:fs";
const rgb = s => [...s.matchAll(/rgb\((\d+),(\d+),(\d+)\)/g)].map(m => m.slice(1, 4).map(Number));
const flat = cs => cs.length && cs.every(c => c.every((v, i) => Math.abs(v - cs[0][i]) <= 2));
for (const f of process.argv.slice(2)) {
  let html = readFileSync(f, "utf8"), n = 0;
  html = html.replace(/<div class="band"><i class="bl" style="background:([^"]*)"><\/i><i class="br" style="background:([^"]*)"><\/i>/g, (all, l, r) => {
    const cl = rgb(l), cr = rgb(r);
    if (!flat(cl) || !flat(cr) || !flat([cl[0], cr[0]])) return all;
    // take the module's own colour where it sets one, else the edge colour
    n++;
    const [a, b, c] = cl[0];
    return `<div class="band" style="background:rgb(${a},${b},${c})">`;
  });
  writeFileSync(f, html);
  console.log(f, n, "bands made solid");
}
