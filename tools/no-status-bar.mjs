// Removes the fake iOS status bar (time, signal, Wi-Fi, battery) from phone screens. Owner's rule (Dec 17 2026): no case,
// page, demo, cover or frame shows it. The bar's box stays (it holds the screen's top inset) and the Dynamic Island stays.
// Usage: node tools/no-status-bar.mjs <file.html> [...]       (idempotent; run after every build, see CLAUDE.md)
// Patterns: Figma frames <div class="n" data-name="Status bar…"> (removed whole), Attest home screen (inline time + icon group), Attest  <div class="ajx60l"> (keeps the .a23u66 island), Rosterline <div class="sbar">, Rounds <div class="sb"><b>9:41</b>.
// A new case with another status-bar markup: add a pattern below, then run the tool.
import { readFileSync, writeFileSync } from "node:fs";
const TIME = /\b\d{1,2}:\d{2}\b/;
const PATTERNS = [
  { name: "attest", open: /<div class="(?:[^"]*\s)?ajx60l(?:\s[^"]*)?"[^>]*>/g, keep: /<div class="(?:[^"]*\s)?a23u66(?:\s[^"]*)?"[^>]*>/ },
  { name: "rosterline", open: /<div class="(?:[^"]*\s)?sbar(?:\s[^"]*)?"[^>]*>/g, need: /class="tm"/ },
  { name: "rounds", open: /<div class="sb"[^>]*>/g, need: /^<b>\d{1,2}:\d{2}<\/b>/ },
];
// end index of the element that opens at `at` (a <div ...>): balances nested divs
function closeOf(html, from) {
  const re = /<(\/?)div\b[^>]*>/g; re.lastIndex = from; let depth = 1, m;
  while ((m = re.exec(html))) { depth += m[1] ? -1 : 1; if (!depth) return m.index; }
  return -1;
}
// elements removed whole (absolutely positioned, so nothing around them moves)
const WHOLE = [
  /<div class="n"[^>]*data-name="Status bar[^"]*"[^>]*>/g,                                                     // Figma frames (Rounds)
  /<div style="position:\s*absolute;\s*left:\s*[\d.]+px;\s*top:\s*\d+px;\s*font-size:\s*16px;\s*font-weight:\s*600;[^"]*">\d{1,2}:\d{2}<\/div>/g,  // inline time (Attest home screen)
  /<div style="position:\s*absolute;\s*right:\s*[\d.]+px;\s*top:\s*\d+px;\s*display:\s*flex;\s*gap:\s*6px;\s*align-items:\s*center;">/g,  // inline signal / Wi-Fi / battery group
];
for (const f of process.argv.slice(2)) {
  let html = readFileSync(f, "utf8"), total = 0;
  for (const re of WHOLE) {
    let out = "", last = 0, m; re.lastIndex = 0;
    while ((m = re.exec(html))) {
      let end = m[0].endsWith("</div>") ? m.index + m[0].length : closeOf(html, m.index + m[0].length);
      if (end < 0) continue;
      if (!m[0].endsWith("</div>")) end = html.indexOf(">", end) + 1;
      out += html.slice(last, m.index); last = end; re.lastIndex = end; total++;
    }
    html = out + html.slice(last);
  }
  for (const p of PATTERNS) {
    let out = "", last = 0, m; p.open.lastIndex = 0;
    while ((m = p.open.exec(html))) {
      const innerStart = m.index + m[0].length, end = closeOf(html, innerStart);
      if (end < 0) continue;
      const inner = html.slice(innerStart, end);
      if (!TIME.test(inner)) continue;                       // already clean, or not a status bar
      if (p.need && !p.need.test(inner)) continue;
      let keep = "";
      if (p.keep) { const k = p.keep.exec(inner); if (k) { const ke = closeOf(inner, k.index + k[0].length); keep = inner.slice(k.index, inner.indexOf(">", ke) + 1); } }
      out += html.slice(last, innerStart) + keep; last = end; total++;
    }
    html = out + html.slice(last);
  }
  // The r2 Design artifact (Rounds) draws the bar with CSS, not markup: `.sb{-webkit-mask:url(data:image/svg+xml…)}` paints time, signal,
  // Wi-Fi and battery. Markup removal cannot reach it, so any page with `.sb` boxes gets a style that drops the mask and draws the
  // Dynamic Island instead (126x37 pill, 11px from the top; the rule keeps the island).
  if (/class="sb"/.test(html) && !html.includes('id="no-status-bar-css"')) {
    html = html.replace("</head>", `<style id="no-status-bar-css">.sb{-webkit-mask:none!important;mask:none!important;background:none!important}.sb::after{content:"";position:absolute;left:50%;top:11px;width:126px;height:37px;margin-left:-63px;border-radius:19px;background:#000}</style></head>`);
    total++;
  }
  if (total) writeFileSync(f, html);
  console.log(`${f}: ${total} status bar${total === 1 ? "" : "s"} removed`);
}
