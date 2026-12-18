// Floating "View interactive demo" button for case pages. Used by add-demo-button.mjs and dc-to-page.mjs (--demo).
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

// Hidden until the visitor's first scroll, then it stays (owner, Dec 17 2026: same mechanic on every case page).
// Lifts the button above the footer when the footer scrolls into view, so the page ends on the footer.
export const FAB_LIFT = `<script>(function(){var f=document.querySelector(".demo-fab");if(!f)return;var rm=matchMedia("(prefers-reduced-motion: reduce)").matches,on=false;f.style.opacity="0";f.style.visibility="hidden";f.style.transform="translateX(-50%) translateY(24px)";function lift(){var t=document.querySelector(".site-foot");if(t){var o=innerHeight-t.getBoundingClientRect().top;f.style.marginBottom=o>0?o+"px":""}}function show(){if(on)return;on=true;f.style.transition=rm?"none":"opacity .8s cubic-bezier(.22,1,.36,1),transform .9s cubic-bezier(.22,1,.36,1),visibility 0s";f.style.opacity="";f.style.visibility="";f.style.transform=""}function p(){if(scrollY>0)show();lift()}addEventListener("scroll",p,{passive:true});addEventListener("wheel",show,{passive:true});addEventListener("touchmove",show,{passive:true});addEventListener("resize",lift);addEventListener("DOMContentLoaded",p)})();</script>`;

// "← All cases": back to the exact place on the home page the visitor came from (history), else to the cases section.
export const BACK_NAV = `<script>(function(){var b=document.querySelector("header.site .back");if(!b)return;b.addEventListener("click",function(e){try{var r=new URL(document.referrer),h=new URL(b.href);if(r.origin===location.origin&&r.pathname.replace(/index\\.html$/,"")===h.pathname&&history.length>1){e.preventDefault();history.back()}}catch(_){}})})();</script>`;
export const BACK_LINK = `<a href="../../#cases" class="back">← All cases</a>`;

export const fabHtml = (href, title) =>
  `<a class="demo-fab" href="${esc(href)}" aria-label="View interactive demo: ${esc(title)}"><span class="demo-fab-i" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z"/></svg></span>View interactive demo</a>` + FAB_LIFT;

export const FAB_CSS = `/* demo-fab */
.demo-fab{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:300;display:inline-flex;align-items:center;gap:12px;height:56px;padding:0 26px 0 12px;border-radius:999px;background:#161616;color:#fff;font:600 16px/1 Inter,system-ui,-apple-system,sans-serif;letter-spacing:-.1px;text-decoration:none;white-space:nowrap;box-shadow:0 14px 34px -10px rgba(0,0,0,.5),0 0 0 1px rgba(255,255,255,.14)}
.demo-fab:hover{background:#2b2b2b}
.demo-fab:focus-visible{outline:3px solid #1F63D1;outline-offset:3px}
.demo-fab-i{display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:50%;background:#fff;color:#161616}
.demo-fab-i svg{display:block}

@media print{.demo-fab{display:none}}
/* /demo-fab */
`;
