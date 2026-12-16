#!/usr/bin/env node
// Applies tools/copy-fixes.json and the NDA footer/title wording to built case pages and demos. Idempotent.
//   node tools/nda-copy.mjs            (all cases)
import { readFile, writeFile, readdir, access } from "node:fs/promises";
import path from "node:path";
export const NDA_NOTE = "Client work under NDA · names and logos changed, results are real";
// One footer line for every page of the site (home, case pages)
export const FOOTER_LINE = `<span class="fc">© <span class="yr-now">2026</span> Serhii Kovalchuk · </span>${NDA_NOTE}`;
// the year in the footer follows the visitor's clock, so it never goes stale
export const YEAR_SCRIPT = '<script>document.querySelectorAll(".yr-now").forEach(function(e){e.textContent=new Date().getFullYear()})</script>';
export const SLIM_FOOT_CSS = "/* slim-foot */.site-foot{padding:12px 24px;font:400 11px/1.4 system-ui,-apple-system,sans-serif;text-align:left;letter-spacing:.01em;color:#8F9690}.site-foot p{max-width:none;margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.site-foot{padding-bottom:14px}@media (max-width:720px){.site-foot{padding:8px 16px;font-size:10px}.site-foot p{white-space:normal}header.site{padding:6px 10px;gap:6px;font-size:13px}header.site a{padding:9px 12px;min-height:0}.demo-fab{height:44px;bottom:12px;gap:8px;padding:0 16px 0 7px;font-size:14px}.demo-fab-i{width:30px;height:30px}}/* /slim-foot */";
export async function copyFixes() { return JSON.parse(await readFile(new URL("./copy-fixes.json", import.meta.url), "utf8")).fixes; }
export function applyFixes(html, fixes) { for (const [a, b] of fixes) html = html.split(a).join(b); return html; }
// Safari before 18 draws glass cards without blur unless the -webkit- prefix is there.
export const webkitBackdrop = html => html
  .replace(/-webkit-backdrop-filter\s*:\s*[^;"}]+;?\s*/g, "")
  .replace(/(^|[^-])backdrop-filter\s*:\s*([^;"}]+)/g, (m, pre, val) => `${pre}-webkit-backdrop-filter: ${val.trim()}; backdrop-filter: ${val.trim()}`);

export function ndaPage(html) {
  return webkitBackdrop(html)
    .replace(/<title>([^<]*?) · Concept case study<\/title>/, "<title>$1 · Case study</title>")
    .replace(/(<meta name="description" content="[^"]*?)\s*Concept,? self-initiated[^"]*?"/, '$1"')
    .replace(/<footer class="site-foot"><p>[\s\S]*?<\/p>(?:<script>[^<]*<\/script>)?<\/footer>/, `<footer class="site-foot"><p>${FOOTER_LINE}</p>${YEAR_SCRIPT}</footer>`);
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
