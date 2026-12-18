# Repo rules for Claude

- Owner: Serhii K. (Serhii Kovalchuk; owner, Dec 16 2026: this spelling everywhere), Senior UX/UI Product Designer. Reply in Ukrainian; UI copy, case text and commit messages in English.
- Purpose: **Case Studio** — a Figma-like workspace for 11 healthcare cases, and the place where new projects are designed in code (Claude Design is no longer available). Desktop only.
- Push straight to `main` (agreed fast mode); GitHub Pages deploys on push: https://kovalchuk-design.github.io/medical-cases/
- Static HTML/CSS/vanilla ES modules, no build step, no frameworks unless the owner asks. Node scripts in `tools/` run only locally (`npm i` first).
- Each case in `cases/<slug>/` is self-contained: own tokens, fonts and components. Never share them between cases. `studio/` and `portfolio/` are only the chrome.
- Case pages are Behance-style presentations (owner, Dec 16 2026): their look comes from the owner's artifacts. Don't restyle them to the frontend-design skill's AI-pattern advice (accent words, numbered labels, colours); only fix what the owner picks.
- Cases are real client work under NDA (owner's rule, Dec 14 2026, settled): company names and logos are replaced with fictional ones, the results are real outcomes. Never label them concept, self-initiated, synthetic, projected or design targets; the site note is `NDA_NOTE` in `tools/nda-copy.mjs`, label fixes in `tools/copy-fixes.json`. No real brands (EHR vendors, insurers, drug trade names).
- WCAG 2.2 AA for the chrome and for screens in code.
- Case content source: Claude Docs doc "Medical Portfolio: 10 Healthcare Product Directions & PRDs" (https://claude.ai/artifact/WZiAAYqweMMGzSEE6YEHdB), one tab per PRD. Case 11 (Rounds) has no PRD.
- Approved plan: `/root/.claude/plans/unified-watching-fog.md` in the session that wrote it; summary below.

## How the studio works

- `studio/?case=<slug>&page=<pageId>&node=<nodeId>&v=x,y,zoom` — sidebar = Figma pages (dividers `———` kept) + frames list; canvas = frames at Figma coordinates; `#present/<nodeId>` = presentation.
- Data: `cases/<slug>/manifest.json` (pages → nodes {id,name,type,x,y,w,h,img,scale,parent?,text?} · presentation page also has `flows` and `links` {from,to,label,rect}). Images: `cases/<slug>/img/<id>@1x.webp` and `@2x.webp` (when `scale` ≥ 2).
- Canvas keys: scroll = pan, Ctrl/⌘+scroll = zoom at cursor, drag = pan, click = select, double-click = zoom to frame, Shift+1 fit, Shift+2 selection, Shift+0 100%, +/−, PageUp/PageDown = pages.
- Presentation: hotspots from Figma prototype links; → follows Next/Start/Hotspot, ← follows Back, Esc closes; click outside a hotspot flashes them.
- Index card opens the studio when the case has `studio: true` in `portfolio/cases.js`; otherwise `cases/<slug>/index.html` (the case page; Rounds: Behance preview page with full-bleed section backgrounds, assets in `cases/11-rounds/case/`; links to studio and prototype in its header).

## Figma sync (zero-LLM-token import)

```
npm i
node tools/figma-sync.mjs <slug> <fileKey> [--force] [--pages "Cover,▶ Case presentation"]
```
Needs a session on the **`medical-cases`** cloud environment with hosts `api.figma.com` and the S3 host Figma returns image URLs on (check the first failing download; usually `figma-alpha-api.s3.us-west-2.amazonaws.com`), plus a Figma personal access token saved via `request_credential` (host `api.figma.com`, header `X-Figma-Token`, no prefix). Never ask for the token in chat.

| Case | slug | Figma file key | Status |
|---|---|---|---|
| 01 Rosterline | 01-rosterline | Xpl0Fa7f8VpRiwWe2F6znZ | case page from Behance modules `BW` (final v3); Figma not synced |
| 02 Attest | 02-attest | 36fjAO68F9iPxaKCT7K50i | case page from Behance set `BB v3` (white editorial; images stay in rounded containers, owner decision for this case only); demo and cover from `r2`; Figma not synced |
| 03 VisitReady | 03-visitready | YxaZkKeULhsAPNH6qI1GjX | case page (Dec 15) from the mint set `BehanceC0x_*-mint` with hero `BehanceC01_hero-bgB` (owner's pick), built by `dc-to-case.mjs --bleed 1,6`; Figma not synced; `case.css`/`tokens.css` in the folder belong to the old hand-made page and are unused |
| 04 Baseline RPM | 04-baseline-rpm | — | case page (Dec 17) from Behance modules `BV-01-hero`, `BV-06-mobile` (v2, only two on the canvas), built by `dc-to-case.mjs --bleed 1,2` plus a `data-fullbg` post-step (module-level gradient/solid blocks run full width); demo from `Overview` + J1–J4 (15 slides); labels "modelled", "synthetic", "AI-generated" removed via `copy-fixes.json`; no Figma |
| 11 Rounds | 11-rounds | WJLm1lMxLmretjcMmGhqRy | live HTML (232 frames + thumbs), rasters removed; todo: connector arrows as SVG, comments layer |

After a sync: set `cover` and `studio: true` for the case in `portfolio/cases.js`, make `cases/<slug>/index.html` redirect to the studio (see `cases/11-rounds/index.html`).

## Live HTML pipeline (Rounds is done this way; use it for every Figma-synced case)

```
node tools/figma-sync.mjs <slug> <fileKey> --no-images           # structure + prototype links only
node tools/fetch-fonts.mjs <slug> "Poppins:300,400,500,600" "Inter:100..900"
node tools/figma-to-html.mjs <slug> <fileKey>                     # frames/<id>.html: DOM text, CSS boxes, inline SVG; sets node.html
node tools/thumbs.mjs <slug>                                      # thumbs/<id>.webp for zoomed-out canvas; sets node.thumb
node tools/verify-html.mjs <slug>                                 # needs old img/*@1x.webp rasters to diff against; skip when absent
```
- Studio shows `html` nodes as live iframes (≥25% zoom) and `thumb` below; presentation uses iframes. No Figma rasters are kept.
- Auto-layout is flattened to absolute boxes (pixel-exact, not responsive). SF Pro is not redistributable → Inter stand-in; SF Symbols glyphs are exported from Figma as inline SVG.
- Needs hosts `api.figma.com`, `s3-alpha-sig.figma.com` (image fills), `fonts.googleapis.com`, `fonts.gstatic.com`.
- Every element has `data-id` (Figma node id) so comments/edits can target it.

## Case pages from Design-canvas Behance modules (01, 02, 03, 05)

The owner builds each case's Behance preview as 1400px `*.dc.html` artboards in a claude.ai Design artifact. Rule for picking the set: the **rightmost** set on the canvas (`x` in `project/canvas.json`) is the final one; sets noted "do not use" are skipped.
```
# download the artifact files (Artifact tool, read with paths) into a scratch dir with project/ and artifact-type/dc-runtime.js
node tools/dc-to-page.mjs --slug <slug> --src <dir> --runtime <dir>/artifact-type/dc-runtime.js --title <Name> \
  --modules "<m1.dc.html>,<m2.dc.html>,…" [--cover <808x632 artboard>] [--figma <fileKey>] [--desc "…"]
```
It renders each module in headless Chromium with the canvas runtime (imported screens inlined), writes `cases/<slug>/index.html` (modules on full-bleed bands coloured from each module's edges; then run `node tools/solid-bands.mjs cases/<slug>/index.html` so flat edges become one solid band colour, since Safari draws a flat gradient a shade off a solid fill), `case/` (css, images, site.css), `fonts/` and `cover.webp`. `tools/dc-to-case.mjs` does the same without a browser (static render) and takes `--bleed 1,6`: those modules' glows, beams, shadows and full-size texture run past 1400px into the side fields instead of being cut. Rounds' page was built from a ready `behance.html` instead (assets in `cases/11-rounds/case/`).

## Full-width backgrounds (owner's rule, Dec 15 2026, settled: never come back to it)

The Design artifact is a narrow 1400px canvas; the site is a full web page seen at 1920px (Full HD) and wider. On every case page and demo **every background runs the full width of the window, with no cut edges, seams or strips at the sides**. This is our job to work out when a case is added, not the owner's to spot. Before pushing any new or rebuilt case page or demo:
- Bands are one solid colour where a module's edge is flat (`tools/solid-bands.mjs`; Safari draws a flat gradient a shade off a solid fill). No visible join between a module and its band.
- Any module whose glow, beam, noise/texture, gradient or shadow touches the 1400px edge gets `--bleed <n>` in `dc-to-case.mjs`, so it continues into the side fields instead of being cut. Look at every module, not only the hero.
- Demos paint the slide background across the whole window (`paintBg`), never a 1400px box on a flat field.
- Check live at 1920px and 2560px wide (and in Safari terms: solid fills, `-webkit-backdrop-filter`) before reporting the case as done. A cut background, a seam or a side strip means the case is not finished.

## Case page finishing steps (owner's notes, Dec 15 2026)

After building or rebuilding any case page (`dc-to-page` / `dc-to-case`), run, in this order:
```
node tools/shadow-fix.mjs cases/<slug>/index.html cases/<slug>/cover.html   # filter:drop-shadow → box-shadow (Safari paints a drop-shadow on a moving block as a dark rectangle; audit DROP-SHADOW)
node tools/case-polish.mjs cases/<slug>/index.html      # screens are pictures: no live links (tel:, Continue), no inner scroll over the phone camera; shadows that pass the module box are let through
python3 -I tools/side-gradients.py cases/<slug>/index.html   # side fields use the module's own vertical gradient where it matches, so there is no faint seam at the 1400px edge
node tools/solid-bands.mjs cases/<slug>/index.html
node tools/round-clip.mjs cases/<slug>                       # rounded stages/tiles/cards clip their children in Safari (isolation + mask); idempotent
python3 -I tools/kpi-units.py cases/<slug>/index.html  # units and leading signs in big numbers a step smaller
python3 -I tools/nbsp.py cases/<slug>/index.html cases/<slug>/demo/index.html   # "1 in 12", "6 min", "Step 2" never split; last two words of every block kept together (no orphans); a line never ends on a short word (a, the, to, for, with…: owner, Dec 16 2026)
node tools/no-status-bar.mjs cases/<slug>/index.html cases/<slug>/cover.html cases/<slug>/demo/index.html   # no fake iOS status bar (the builds already run it; run again after any hand edit; audit STATUSBAR)
```
- Square corners outside a rounded block (owner, Dec 18 2026, Rosterline stages and logo tile, seen in Safari): `overflow:hidden` + `border-radius` does not clip composited children (scaled device, glow, revealed block) there; `isolation`/`will-change` do not help, only a mask does, but a mask also cuts the box's own shadow and ring (it cut the logo tile's). So `tools/round-clip.mjs` moves the clip into an inner wrapper `.rc-in` (same radius, overflow hidden, Safari-only mask) while the outer `.bh-abs` keeps its ring and shadow (`data-rc`, overflow visible); a small script in each case page does the wrapping. Applied to cases 01–06, run it for every new case. Chromium cannot reproduce the bug, so ask the owner for a Safari screenshot.
- Full-bleed photos (owner, Dec 16 2026): a photo that fills its module (Carefill's care-visit photo) runs the full window width. `case-polish.mjs` moves it from the 1400px module onto its band (`.band-photo`, object-fit:cover, overlays after it move too, the module background turns transparent so text stays in the column) and copies full-module line/tile textures onto the band (`.band-tex`, tiles lined up). The wider crop cuts the photo top and bottom: pass `--photo-pos "<module n>=50% 0%"` so heads stay in frame (Carefill: `--photo-pos "3=50% 0%"`), then check it at 1920 and 2560px; the source photo needs ~3840px width (Retina at 1920) or it goes soft; Carefill uses a 3840px Magnific upscale (Dec 16 2026).
- Arrow between two values (owner, Dec 16 2026, everywhere: case pages, demos, home): always a clear space between the arrow and each value (about .3em of the digits), never touching. In demo KPI cards (60px digits) the arrow icon is 0.51em; on case pages with massive digits it is half the digit size.
- Units and signs in big numbers (owner, Dec 16 2026, everywhere: case pages, demos, home): the unit after a number (%, min, h, d, s) is 0.75 of the digit size on the same baseline (`.u`); a leading sign (<, ≥, ≈, ~) is .58em raised to the middle of the digits (`.u-pre`). `tools/kpi-units.py` does it for figures ≥ 40px outside product screens; home does it in `units()` in `portfolio/home.js` and in `index.html`. Units that are already smaller in the artifact (Rosterline, Carefill labels) stay as they are.
- Result bars with a round knob (owner, Dec 17 2026): the label over the bar ("time saved per decision", "from 45%") sits 12px clear of the knob and its shadow; `case-polish.mjs` lifts the labels and moves the bar 8px down into the card padding, so card heights stay the same. Audit: KNOB.
- Big "A→B" numbers (KPI cards): the arrow is half the digit size (owner, Dec 16 2026). `case-polish.mjs` wraps it in `.kpi-arr` (font-size .5em, raised .2em); `motion.mjs` counts the number after it from the number before it.
- Why links were live: the case page is rendered from the real app screens, so their `<a href>` (tel:911, Continue, sheet rows) came along. Screens on a case page are illustrations; the clickable version is the demo.
- A band whose shadow runs down gets a higher `z-index` than the band after it (`200 - module number`), otherwise the next band's background covers the shadow. Check every phone and card shadow at the module edges live.
- **A full-width block with its own solid colour never fades in** (owner, Dec 18 2026, Attest: the lime phone block and the black "Thank you" block showed a white module underneath for about a second while the side fields were already lime and black, so they looked like a boxed column on a coloured page). `motion.mjs` marks every module child that is ≥1300px wide, ≥400px tall and has an opaque background `mo-skip`; its content then simply appears with it. Applied to all seven built pages. Always scroll a page in the browser and look at the first second of each block, not only at a settled screenshot.
- **Decor layers never animate** (owner, Dec 17 2026: hard black stripes flashed in the VisitReady hero for ~1 s on load). Glows, beams and other empty full-bleed decor children are marked `mo-skip` by the `motion.mjs` runtime (no text, no img/svg/video/canvas, ≥240px, no url() background), so they never fade, blur or translate. Re-run or patch every case when this rule changes.
- **A demo is the overview + 3–4 journeys, nothing else** (owner, Dec 17 2026). No stand-alone product screens without a description: `dc-to-demo.mjs` drops every slide whose size differs from the journey slide and turns links to it into inert `href="#"`. Never add "Open screen" slides.
- **Motion is required on every case page** (owner, Dec 16 2026: Titra, Rosterline, VisitReady and Carefill have it; every new case gets it too): `node tools/motion.mjs cases/<slug>/index.html --count "<key number selectors>" --cards "<card selectors>" --drift ".ph"`. Blocks fade and rise in as they enter the view, key numbers count up (A→B counts from A), result bars grow from the baseline, cards lift 4px on hover over 0.6s (hover devices only; the reveal transition list must include translate and box-shadow with 0s delay, or the reveal rule overrides the hover transition and the card jumps), phones drift slightly with scroll. All off under prefers-reduced-motion. Count only the key numbers, not every figure.

- Case page header (owner, Dec 16 2026): a floating glass bar (`node tools/float-header.mjs cases/<slug>/index.html`), the width of the content column, 16px below the top over the hero, blurred, tinted from the band under it (light or dark), never a white strip across the page. It holds "← All cases" on the left and, on the right, the home header's sections (AI approach, Experience, Contact → `../../#…`) and the "Open to work" pill; no case name (it only repeats the page). The home page uses the same floating bar. No "Case" pill, no "Interactive demo" link (the floating button opens the demo), no "Figma file" link. Audit: HEADER.
- Cover (`make-cover.mjs`) keeps the ids its SVG gradients and clips point to; without them the VisitReady mark painted black on the home card. Audit: COVER-REF.
- Home gallery cards: the cover iframe overhangs its rounded box by 2px and the box behind it is neutral grey, so no coloured line shows at the card edge (owner, Dec 16 2026).

## Interactive demos and the floating button

Each case page has a fixed "View interactive demo" button (`tools/demo-button.mjs`) that opens `cases/<slug>/demo/` (Rounds too, since Dec 18 2026). One mechanic on every case (owner, Dec 17 2026): it is hidden when the page opens, appears with the first scroll and then stays; no per-case timing, no hiding over the hero. `node tools/fab-sync.mjs cases/<slug>/index.html` puts the canonical script on a page (dc-to-page / add-demo-button already emit it); audit: FAB-FIRST-SCROLL. The page ends on the dark footer line; when the footer scrolls into view, `FAB_LIFT` raises the button above it (no empty strip under the footer).
```
# download the Design artifact's Main/Overview slide, J* journey slides, every screen they import or link, css and img into <dir>/project/
node tools/dc-to-demo.mjs --slug <slug> --src <dir> --start Main-r2.dc.html --title <Name>   # static, no browser
node tools/demo-cards.mjs cases/<slug>/demo/index.html                               # overview cards on the Titra template (pill 15px, KPI 60px with 0.51em svg arrow, label 16px, 2-line 17px caption, 56px ring arrow)
# deploy, open tools/hot-map.html?page=cases/<slug>/demo/ live, save its lines to map.txt:
node tools/hot-anchor.mjs cases/<slug>/demo/index.html map.txt                     # ties each outline to its control (data-hk)
node tools/demo-polish.mjs cases/<slug>/demo/index.html                              # screens fixed (no inner scroll), previews static on hover, ex-button labels centred, outlines sized from their control in the browser
python3 -I tools/kpi-units.py cases/<slug>/demo/index.html                          # units/signs in big numbers .75em / .58em
node tools/add-demo-button.mjs <slug> [demo/]                                                 # or dc-to-page --demo demo/
node tools/nda-copy.mjs
node tools/no-status-bar.mjs cases/<slug>/demo/index.html                                   # audit STATUSBAR
```
The demo is one page: the slide background (root fill and full-size decoration layers) is drawn across the whole window (`paintBg`), links between slides get a hover outline, Close goes back to the page the demo was opened from (same-origin referrer, else the case page); nested links inside card previews are rewritten to spans (`denest` in `tools/dc-render.mjs`), → on the overview starts the first journey, → on a journey slide follows its Next/Continue link only and does nothing on a bare screen (owner, Dec 17 2026: arrows never page through screens without their description), phones in portrait get a "turn sideways" hint. slides scaled to fit, links between slides are `#hash` links, screens opened from a slide show with a Back button, ←/→ follow Back/Next, Esc closes. Rightmost set on the canvas (`-r2`) is the final one.

## No iOS status bar anywhere (owner, Dec 17 2026)
Phone screens never show the fake iOS status bar (time 9:41, signal, Wi-Fi, battery): not in case pages, demos, covers (`cover.html` and `cover.webp`), Figma-frame HTML or thumbnails, in any case, now or later. The bar's box stays (it holds the screen's top inset) and the Dynamic Island stays (and every phone has one, see "Dynamic Island on every phone"). Run `node tools/no-status-bar.mjs <html files>` after every build (it is idempotent; a new status-bar markup gets a pattern in the tool), regenerate `thumbs` (`tools/thumbs.mjs`) and repaint the bar out of `cover.webp` if the cover shows a phone. **The r2 Design artifact (Rounds) draws the bar with CSS, not markup** (`.sb{-webkit-mask:url(data:image/svg+xml…)}` in `rounds.css`), so removing markup is not enough: `no-status-bar.mjs` also injects `<style id="no-status-bar-css">` that drops the mask and draws the Dynamic Island (126×37 pill) instead, and the STATUSBAR audit now also reports a masked `.sb`. Always judge the result by looking at a rendered phone, never by searching for "9:41" alone (that is how Rounds shipped with the bar on Dec 18 2026). A real clock inside the product (visit time, notification time) is content and stays. Applied to Rosterline, Attest and Rounds Dec 17 2026. **A rebuild from the Design artifact always brings the bar back** (its screens still draw it: Rounds was rebuilt on Dec 18 2026 and showed it again). So `dc-to-case.mjs` and `dc-to-demo.mjs` now run `no-status-bar.mjs` on their output themselves, and `tools/case-audit.html` reports STATUSBAR for any `.sb` / "Status bar" element that still draws a time or icons. Any other build path (a hand-made page, a Figma sync) must call the tool too.

## Dynamic Island on every phone (owner, Dec 18 2026)

Every phone mock-up, everywhere (case page, demo journey slide, demo card preview, cover, any screen in code), shows a Dynamic Island, and it is the same island: black, fully rounded, **126×37 on a 393pt screen = 32% of the screen width, 9.4% high (ratio 3.4:1), 2.8% from the top**, centred. Never a slimmer or smaller pill, never missing from one place while another place shows it (the demo frame drew it while the case page did not). **Clearance (owner, Dec 18 2026, VisitReady date row and pills almost touched it): the first content (text, pill, round button) starts at least 12pt below the island, measured on a 393pt screen, i.e. at 15.27% of the screen width from the top of the screen (island bottom is at 12.2%); the same on every phone in every case.** Screens whose content started under the old status bar move down; their bottom bars stay put. `tools/phone-safe-top.mjs --shift <N> <html…>` enforces it at runtime: the SAME shift N (pt on a 393pt screen) on every phone of a case, so rows of consecutive screens stay on one line (N = 12 − the smallest gap measured in the case; a per-screen correction made screens jump). It adds the space to the padding-top of the box that holds the first content, keeps the box height and re-measures until the content moved by N (centred headers need more than N of padding). Shifts: Rosterline 5, VisitReady 14, Baseline RPM 14, Carefill 12, Titra 8; Attest and Rounds already clear 12pt and have none. Run it after `phone-island.mjs` on the page, the demo and `cover.html`. The `--dcimp` CSS must match the screen also when a script rewrites its style attribute (`width: 390px` with a space), so it uses `:is()` with both spellings and shrinks the screen root two levels down. Audit: ISLAND-CLEAR. `tools/phone-island.mjs` adds it where the artifact screen has none: `--dcimp` for 390×844 `.dc-imp` screens (Baseline RPM, Carefill: exact-size CSS plus a 28px content shift) and `--sel "<phone screen selector>"` for any other container, sized from that container's width by a small script (Rosterline `.bh-disp` on page and cover and `.pv-prev .pv-disp` in the demo overview; VisitReady `.bh-glass` on page and cover; Attest the three 360×720 story screens, whose header rows also move below the island). Rounds draws its island with `no-status-bar.mjs`; Titra and Attest demos have it in their frames. A new case: build, then find every phone screen (`tools/case-audit.html` reports ISLAND for a phone with no island or one out of proportion) and give it the island with the tool, on the page, the demo and `cover.html`; check the result by looking at the top of every phone (a contact sheet of the tops of all phone screens is the fastest way). The raster `cover.webp` of Baseline RPM (a phone in a hand) has no island: repaint it by hand if it is ever shown.

## Demo standard: one set of rules for every demo (owner, Dec 18 2026)

All demos (`cases/<slug>/demo/`) are built by the same pipeline and must pass the same checks. When a demo is added or rebuilt, do all of it in this order:
1. `dc-to-demo.mjs --start <overview slide>` (the overview, not a cover with no links: Rounds starts at `Overview-r2`, since `Main-r2` is a cover). It already strips the fake iOS status bar (`no-status-bar.mjs`).
2. Copy fixes for NDA names and labels (`tools/copy-fixes.json` plus a regex pass when `nbsp.py` has glued words with non-breaking spaces; Rounds does this in `tools/rounds-demo-post.py`). Owner's name is always "Serhii K.".
3. Overview cards (one template, checked Dec 18 2026 by measuring every demo: stage pill 15/20px weight 500, KPI 60px with units at 45px, label 16/22px, description 17/25px two lines, round 56px ring arrow with the **up-right arrow ↗** path `M7 17 17 7M8 7h9v9`; never a right arrow →): `demo-cards.mjs` (preview, stage pill, KPI 60px, label, two-line description, round ring arrow). If the card's overlay link is its first child (Attest) move it after the preview, the tool needs the preview first. If the artifact's card has more parts (title row, "N steps", a CTA button), reshape it first so it has exactly stage, KPI, label, description and an arrow: the step count goes into the stage pill, the arrow replaces the CTA (Rounds: `rounds-demo-post.py`).
4. `demo-polish.mjs`, `kpi-units.py`, `nbsp.py`.
5. Outlines: open `tools/hot-map.html?page=cases/<slug>/demo/`, save its lines, `hot-anchor.mjs` (accepts `.pv-hs`, `.pv-hot`, `.hs` and inline dashed links), `demo-polish.mjs` again.
6. Common rules the audit checks: the dashed outline ends exactly 4px outside its control on every side and has the same radius logic on every slide (OUTLINE-RING, OUTLINE-UNEVEN); nothing jumps between steps (JUMP): the slide's own Back/Next buttons and caption block stay put, so both buttons get one fixed min-width and the caption block one fixed height with the "open this screen" link at its bottom; screens in a demo never scroll (SCROLL) and a card preview never reacts to hover; no content runs under a footer (CLIPPED); no fake status bar (STATUSBAR); no real brand (BRAND); full-window slide background; Close demo returns where the demo was opened; turn-sideways hint on portrait tablets; cards lift 4px on hover (pointer devices only), their arrow fills dark.
7. Check: `tools/case-audit.html?page=cases/<slug>/demo/` and `tools/a11y-audit.html?page=cases/<slug>/demo/` at 1920px, then step through every slide. Every finding is fixed, or written here as a known gap with the reason.

Known gaps after the Dec 18 2026 clean-up (everything else the audits report is fixed): (1) a11y `target-size` on the outline link of Rosterline j3-1 and Attest j1-1..j1-3 appears only when the slide is scaled below 1 (viewport under 1920px): those links hug small 26-28px controls, and the same step is reachable with the Next button (WCAG 2.5.8 "Equivalent" exception). (2) SHADOW-CUT in Titra module 7 is a phone cropped by its rounded panel on purpose; in the Attest overview it is a card shadow at the edge of a card's screen preview; ROW in Baseline RPM module 1 compares vertical (rotated) swatch labels of different length. (3) Rounds: J2-2 to J2-3 shifts the Terms card by 2 to 8px because the artifact's Face ID screen is a simplified variant of the term sheet (needs a fix in the artifact: the "dialog keeps the screen before it" rule), J1-2 to J1-3 and J3-3 to J3-4 differ because the artifact's screens differ, and ROW "≈ / →" on module 12 compares different lead symbols of three result cards.

## Demo pages feel like a live site (owner's rule, Dec 15 2026, settled; VisitReady is the reference)

Every case demo must look and behave like a polished, interactive page of a real website, as `cases/03-visitready/demo/` does (built by `tools/dc-to-demo.mjs`). Never ship a demo with blue focus or hover outlines around slide links, or the early "hotspot box" look.
- Background: the slide's fill and full-size decoration run across the whole window (`paintBg`), see Full-width backgrounds.
- Cards that open a screen or journey (`.pv-hcard`): lift 4px with a soft shadow on hover; their round arrow button (`.pv-arrow`) fills dark with a white arrow; a click goes to the next page.
- Buttons and tabs (`.pv-hbtn`, `.pv-seg`, `.pv-btn`): a quiet grey or dark tint on hover, never a coloured outline. Keyboard focus stays visible (`:focus-visible`, dark ring), as WCAG asks.
- Touch screens (`hover:none`) and `prefers-reduced-motion` turn the lift off.
- The outline that marks the clickable control on a phone screen ("Click the outlined control…") must sit at **the same offset from its element on every slide**: same gap, same radius logic, same stroke. Before reporting a demo as done, open every slide and check each outline against its control (no shift, no clipped side, no different gap). This is an extra check the owner asked for, every time.
- **One template for demo overview cards** (owner, Dec 16 2026): every demo's journey cards look like Titra's (sizes, arrow, units, 2-line captions, ring arrow that fills on hover); only each case's colours and fonts differ. `tools/demo-cards.mjs` converts a built demo; re-run it after text changes.
- **The outline sits on its control on every computer** (owner, Dec 16 2026, after it slid off buttons on a Mac): outlines are never placed by fixed coordinates. Each outline link carries `data-hk` (its control, found by `tools/hot-map.html`, baked by `tools/hot-anchor.mjs`) and the `hot-fit` script from `demo-polish.mjs` sizes it from the control's real box, with the dashed line 2 to 4 px outside the control in every demo. Re-map after any change to a slide's markup. The audit reports OUTLINE-FIXED and OUTLINE-RING.
- **A dialog step keeps the screen of the step before it** (owner, Dec 16 2026, Rosterline and Carefill): under a modal, the app screen is the same markup as the previous step (same tab, same rows, same badges), never a simplified variant, so nothing changes when the dialog opens.
- **Screens inside a demo are fixed** (owner, Dec 16 2026): nothing scrolls inside a phone or laptop screen (content would slide under the camera and the outline would leave its control), and a card's screen preview never reacts to hover: only the card lifts. `tools/demo-polish.mjs` does both; run it after every demo build.
- **Fixed footer height.** In a flow, the primary button sits at the same y on every screen: a footer with one button keeps an invisible second row (`<span aria-hidden="true" style="height: 52px">`) and the same gap as footers with a secondary link (10px), so "Skip this question" or "Remind me tonight" on one screen does not move Continue on the next. Then check the screen's content still fits above the footer (audit: CLIPPED).
- **Logo and icon links** in demo slides fade softly on hover (`.pv-logo`), never get the grey button tint box. Phone shadows run past the slide edge (`overflow:visible` on non-screen slides, `demo-polish.mjs`).
- **Nothing jumps between screens.** Rows that repeat from screen to screen (top bar, date/badge row, step/progress row, title, tab bar) start at exactly the same y on every screen of a flow, so nothing shifts when the visitor clicks Next. A 2px jump already reads as unprofessional. Before shipping or after any change, check **every screen of every demo**: compare the root padding, gap and the first rows' sizes of consecutive screens in the code, then step through all slides in the browser. Fix it in the artifact screen and every inlined copy (demo, case page modules, cover).

## Tablet and phone (owner, Dec 16 2026)

The owner checks the site on an iPad in both orientations; tablet and phone must look finished, not like a squeezed desktop.
- Case pages: below 1400px each `.wrap` is scaled as a whole with `transform: scale()` and its band gets the scaled height (the `fit` script in `dc-to-case.mjs` / `dc-to-page.mjs`). Never CSS `zoom`: iPad Safari zoomed the boxes but kept the text size, so text ran over text. The hero band gets 56px on top so the floating header does not cover it. Audit: ZOOM, SCALE.
- Home on tablet (≤1280px): section titles use the full width (2 lines, not 3 in a narrow column) with the description under them; the wide RxLogix card puts the number on the left and its title, figures and note on the right; gallery cards line up (number beside the title, platform one line, no tag chips, tagline and result label heights matched by `evenCards` in `home.js`).
- Demos: the "turn your screen sideways" hint shows on portrait tablets too (≤1100px).
- Before reporting: run `tools/case-audit.html?w=820` and `?w=1180` as well as the default 1920 (at tablet widths the pixel-vs-em arrow and shadow checks are skipped on case pages, since the layout is the 1920 one scaled), and look at home, a case page and a demo at 820 and 1180 wide.

## QA before showing a case (owner, Dec 16 2026)

Every case, new or rebuilt, is checked against the checklist before it is shown to the owner. **Every new comment the owner makes about an error is added to the checklist Doc the same day** (a row in "Типові помилки" and a line in "Чекліст"), and to `tools/case-audit.html` when a script can catch it, then the other cases are checked for the same error.

The owner's typical errors and the checklist live in the Claude Doc "Medical Cases: типові помилки й чекліст перевірки кейсу" (https://claude.ai/artifact/4YBZUTkpwftUfv3vUpCRc5). Before reporting any case page or demo as done:
- Open `tools/case-audit.html?page=cases/<slug>/` and `?page=cases/<slug>/demo/` on the live site (also with `&font=arimo`, Mac-like metrics). It also reports STATUSBAR (fake iOS status bar) and BRAND (real brand names: EHR vendors, hospital systems, banks, insurers, drug and test trade names). It reports ROW (matching text in a row of cards wraps to different line counts: rewrite or shorten so all cards match; titles in a row of cards take the same number of lines), ORPHAN, HANG (a heading or lead line ends on a, the, to, for…), UNIT, SIGN, ARROW-TIGHT, SHADOW-CUT / SHADOW-UNDER, SCROLL, CLIPPED, ICON-TINT, OUTLINE-UNEVEN and JUMP. A device cropped by its module by design and the window edge are not reported. Fix every finding or know why it is by design.
- Card rows (owner, Dec 18 2026): matching text in a row of cards takes the same number of lines (Rosterline roles 3/2/2 → 2/2/2, Titra KPI captions 1/2/1 → 1/1/1, Baseline impact captions 1/2/1/1 → 1). Reword without changing the meaning; keep the unit/NBSP markup. `tools/row-lines.cjs` catches flat layouts that the ROW audit misses.
- Demo overview card captions (`.pv-bot span`) take exactly 2 lines (17px).
- Accessibility: open `tools/a11y-audit.html` (all pages) or `?page=cases/<slug>/` on the live site. It runs axe-core (WCAG 2.2 AA, vendored in `tools/vendor/`) on every page and every demo slide and checks that each focusable element outside product screens shows a focus ring and has a name. Every `SITE` line must be fixed; `SCREEN` lines are inside product screens (pictures of the app) and are known.
- Then look with your own eyes at 1920 and 2560px and step through every demo slide.

## Home page (index.html)

- Return to origin: "← All cases" (`BACK_LINK`/`BACK_NAV` in `tools/demo-button.mjs`) goes back in history when the visitor came from the home page, else to `../../#cases`; the demo keeps one history entry (slides use `location.replace`), so Close (`history.back()`) lands where it was opened; the home page saves filter, gallery and scroll position in sessionStorage (`mc-home`) for back navigation.
- Home type: section labels (`.label.mono`, 13px) are one style everywhere; `.sec-head p:not(.label)` styles only the description text.

- Portfolio intro built from the owner's CV (https://kovalchuk-design.github.io/): hero, proof bento (RxLogix, Carnival), horizontal case gallery, 4 regulated-AI rules, experience, contact, floating "Get in touch". Chrome only: `portfolio/home.css`, `portfolio/home.js`, fonts in `portfolio/fonts/` (Instrument Sans, Geist Mono). `portfolio/shell.css` is still used by the stub pages of planned cases.
- The site is its own product, separate from the CV (owner, Dec 17 2026): no link to the CV anywhere (the "Open the full CV" line under Experience is gone).
- Gallery shows cases with `status: "ready"` and a `metric` in `portfolio/cases.js` (`kind` drives the filter: patient · clinician · ops · ai; `demo` is the demo path; `coverX: 0` keeps the cover's left edge). Planned cases go into the "In progress" card.
- Covers are live HTML, no images: `node tools/make-cover.mjs <slug> …` writes `cases/<slug>/cover.html` from the first module of the case page; re-run it after rebuilding a case page. Bump the `?v=` on the assets in `index.html` and on `cover.html` in `home.js` after a change, so browsers do not show the old one. Same for `case/site.css?v=` in case pages and in `tools/dc-to-case.mjs` / `dc-to-page.mjs`.
- Deploy: if the Pages run fails with "Fetching artifact metadata failed", start a fresh run (`gh api -X POST repos/kovalchuk-design/medical-cases/actions/workflows/pages.yml/dispatches -f ref=main`); re-running the failed job fails again with duplicate artifacts.

## Rounds (case 11)

Case page and demo are built from the Design artifact (Dec 18 2026), set r2: modules B01–B12 → `dc-to-case`, journeys Overview + J1–J3 → `dc-to-demo --start Overview-r2.dc.html` (Main is a cover with no links). The old Figma-slide prototype `app/` is gone; studio and Figma live HTML stay. Demo overview cards keep the artifact's own layout (`pv-hcard` lift only); they do not use the Titra template. The photo on module 6 was extended to the window edge with Magnific (expand + 2x upscale); module 8 photo runs full width on its band.

## Next steps (plan stages)

1. ~~Sync 11 Rounds with images~~ done; still to verify every page against Figma (frame counts per page).
2. Sync 01, 02, 03; real covers on the index.
3. Code-authored cases: `studio/frame-html.js` (live iframes, already supported in `canvas.js` via node `html`), `tools/thumbs.mjs`, auto Style guide / Icons / Components from `tokens.css`, `cases/_template/`; demo with one VisitReady screen.
4. Clean up: old VisitReady page and stubs replaced by the studio; update README.

## Local preview & checks

`node tools/dev-server.mjs 8000` (live reload; report the port with `report_preview_port`). Check with Playwright at 1440×900: no console errors, zoom/fit/selection, presentation path. Screenshots for review at deviceScaleFactor 1.
