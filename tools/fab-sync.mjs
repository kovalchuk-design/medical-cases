// Puts the one canonical "View interactive demo" script (hidden until the first scroll, then shown) on case pages. Idempotent.
// Usage: node tools/fab-sync.mjs cases/<slug>/index.html [...]
import { readFileSync, writeFileSync } from "node:fs";
import { FAB_LIFT } from "./demo-button.mjs";
for (const f of process.argv.slice(2)) {
  let html = readFileSync(f, "utf8");
  if (!html.includes('class="demo-fab"')) { console.log(`${f}: no demo button`); continue; }
  const before = html;
  html = html.replace(/<script>(?:(?!<\/script>)[\s\S])*\.demo-fab(?:(?!<\/script>)[\s\S])*<\/script>/g, "");   // drop every old button script
  html = html.replace(/(<a class="demo-fab"[\s\S]*?<\/a>)/, `$1${FAB_LIFT}`);
  if (html !== before) writeFileSync(f, html);
  console.log(`${f}: demo button script ${html !== before ? "synced" : "already current"}`);
}
