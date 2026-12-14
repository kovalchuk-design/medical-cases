#!/usr/bin/env node
// Applies tools/copy-fixes.json and the NDA footer/title wording to built case pages and demos. Idempotent.
//   node tools/nda-copy.mjs            (all cases)
import { readFile, writeFile, readdir, access } from "node:fs/promises";
import path from "node:path";
export const NDA_NOTE = "Client work under NDA: company names and logos are replaced with fictional ones. The results shown are real outcomes from the project.";
export async function copyFixes() { return JSON.parse(await readFile(new URL("./copy-fixes.json", import.meta.url), "utf8")).fixes; }
export function applyFixes(html, fixes) { for (const [a, b] of fixes) html = html.split(a).join(b); return html; }
export function ndaPage(html) {
  return html
    .replace(/<title>([^<]*?) · Concept case study<\/title>/, "<title>$1 · Case study</title>")
    .replace(/(<meta name="description" content="[^"]*?)\s*Concept,? self-initiated[^"]*?"/, '$1"')
    .replace(/<footer class="site-foot"><p>[\s\S]*?<\/p><\/footer>/, `<footer class="site-foot"><p>${NDA_NOTE} Product design: research to prototype · 2026.</p></footer>`);
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const fixes = await copyFixes();
  for (const slug of await readdir("cases")) for (const f of ["index.html", "demo/index.html"]) {
    const p = path.join("cases", slug, f);
    if (!(await access(p).then(() => 1, () => 0))) continue;
    const a = await readFile(p, "utf8"), b = ndaPage(applyFixes(a, fixes));
    if (a !== b) { await writeFile(p, b); console.log("  updated", p); }
  }
}
