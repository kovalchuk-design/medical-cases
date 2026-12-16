#!/usr/bin/env node
// Adds the floating "View interactive demo" button (and a header link) to a built case page. Idempotent.
//   node tools/add-demo-button.mjs <slug> [href=demo/] [--no-nav]
// The same markup and CSS are emitted by dc-to-page.mjs when it is run with --demo.
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { FAB_CSS, fabHtml } from "./demo-button.mjs";

const [slug, href = "demo/"] = process.argv.slice(2).filter(a => !a.startsWith("--"));
const noNav = process.argv.includes("--no-nav");
if (!slug) { console.error("usage: node tools/add-demo-button.mjs <slug> [href] [--no-nav]"); process.exit(1); }
const dir = path.resolve("cases", slug);
const pagePath = path.join(dir, "index.html"), cssPath = path.join(dir, "case", "site.css");
let page = await readFile(pagePath, "utf8");
const title = (page.match(/<nav aria-label="([^"]+)"/) || [])[1] || ((page.match(/<title>([^<]+)/) || [])[1] || "").split(/ [·—|–-] /)[0].trim() || slug;

page = page.replace(/<a class="demo-fab"[\s\S]*?<\/a>/, "");
page = page.replace(/<\/header>/, `</header>${fabHtml(href, title)}`);
if (!noNav && !page.includes(`href="${href}">Interactive demo</a>`))
  page = page.replace(/(<a href="\.\/" aria-current="page">Case<\/a>)/, `$1<a href="${href}">Interactive demo</a>`);
await writeFile(pagePath, page);

let css = await readFile(cssPath, "utf8");
css = css.replace(/\/\* demo-fab \*\/[\s\S]*?\/\* \/demo-fab \*\/\n?/, "");
await writeFile(cssPath, css.trimEnd() + "\n" + FAB_CSS);
console.log(`✓ ${slug}: demo button → ${href}`);
