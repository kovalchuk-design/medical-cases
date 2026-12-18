#!/usr/bin/env node
// Draws a Dynamic Island on phone screens whose Design-artifact markup has none (Baseline RPM, Carefill; owner, Dec 18 2026).
// The fake status bar is removed everywhere (no-status-bar.mjs); the island stays, so a phone with no island of its own gets one.
// Every phone screen imported from the artifact is a `.dc-imp` box of 390x844, on pages, in demos, in card previews and covers,
// so one CSS rule covers them all (96x24 pill, 4px from the top: these artifact screens start their content right under the old bar, so a full-size island would cover the first line).
// Idempotent. Usage: node tools/phone-island.mjs cases/<slug>/index.html cases/<slug>/demo/index.html cases/<slug>/cover.html
import { readFileSync, writeFileSync } from "node:fs";
const CSS = `<style id="phone-island">.dc-imp[style*="width:390px"][style*="height:844px"]::after{content:"";position:absolute;left:50%;top:3px;width:94px;height:22px;margin-left:-47px;border-radius:11px;background:#000;z-index:60;pointer-events:none}</style>`;
for (const f of process.argv.slice(2)) {
  let s = readFileSync(f, "utf8");
  if (s.includes('id="phone-island"')) { console.log(`${f}: already has the island`); continue; }
  if (!/<\/head>/.test(s)) { console.log(`${f}: no </head>, skipped`); continue; }
  s = s.replace("</head>", CSS + "</head>");
  writeFileSync(f, s); console.log(`${f}: island rule added`);
}
