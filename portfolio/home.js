// Home page: case gallery (live HTML covers), filter, arrows, reveal, floating contact.
(function () {
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  // units and leading signs a step smaller than the digits (owner, Dec 16 2026)
  function units(h) { return h.replace(/^(\s*)(&lt;|&gt;|[≤≥≈~])/, '$1<span class="u-pre">$2</span>').replace(/(\d)(\s?)(%|min|h|d|s)(?![A-Za-z0-9])/g, '$1$2<span class="u">$3</span>'); }
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var KINDS = [
    { id: "all", label: "All" },
    { id: "patient", label: "Patient apps" },
    { id: "clinician", label: "Clinician tools" },
    { id: "ops", label: "Care operations" },
    { id: "ai", label: "AI" }
  ];
  var all = window.CASES || [];
  var ready = all.filter(function (c) { return c.status === "ready" && c.metric; });
  var later = all.filter(function (c) { return c.status !== "ready"; });

  var track = document.getElementById("track");
  var cards = ready.map(function (c) {
    var base = "cases/" + esc(c.slug) + "/";
    return '<li data-kind="' + esc((c.kind || []).join(" ")) + '">' +
      '<a class="cc-link" href="' + base + '">' +
        '<div class="cc-media" style="--tint:' + esc(c.accent) + '">' +
          '<iframe src="' + base + 'cover.html?v=10' + (c.coverX != null ? '&ax=' + c.coverX : '') + '" loading="lazy" tabindex="-1" aria-hidden="true" title="' + esc(c.title) + ' cover"></iframe></div>' +
        '<div class="cc-body">' +
          '<div class="cc-row"><h3>' + esc(c.title) + '</h3><span class="cc-n mono">' + esc(c.n) + '</span></div>' +
          '<p class="cc-plat mono">' + esc(c.platform) + '</p>' +
          '<p class="cc-tag">' + esc(c.tagline) + '</p>' +
          '<p class="cc-metric"><b>' + units(esc(c.metric.v)) + '</b><span>' + esc(c.metric.l) + '</span></p>' +
        '</div></a>' +
        '<a class="cc-demo" href="' + base + esc(c.demo || "demo/") + '" aria-label="Open the ' + esc(c.title) + ' interactive demo"><span class="play" aria-hidden="true"><svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l13-7.5z"/></svg></span>Demo</a>' +
    '</li>';
  });
  if (later.length) {
    cards.push('<li data-kind="all"><div class="cc-more"><p class="mono" style="color:var(--ink-3)">In progress</p><h3>' + later.length + ' more cases on the way</h3><p>Same format: a full case page and an interactive demo.</p><ul>' +
      later.map(function (c) { return "<li>" + esc(c.title) + "<span>" + esc(c.tags[0]) + "</span></li>"; }).join("") + '</ul></div></li>');
  }
  track.innerHTML = cards.join("");
  var items = Array.prototype.slice.call(track.children);

  // filter
  var chips = document.getElementById("chips");
  var live = document.getElementById("live");
  chips.innerHTML = KINDS.map(function (k, i) {
    var n = k.id === "all" ? ready.length : ready.filter(function (c) { return (c.kind || []).indexOf(k.id) > -1; }).length;
    return '<button class="chip" type="button" data-k="' + k.id + '" aria-pressed="' + (i === 0) + '">' + k.label + '<span class="ct">' + n + '</span></button>';
  }).join("");
  chips.addEventListener("click", function (e) {
    var b = e.target.closest(".chip"); if (!b) return;
    var k = b.dataset.k;
    chips.querySelectorAll(".chip").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
    var shown = 0;
    items.forEach(function (li) {
      var kinds = li.dataset.kind.split(" ");
      var on = k === "all" || kinds.indexOf(k) > -1;
      li.hidden = !on;
      if (on && li.querySelector(".cc-link")) shown++;
    });
    track.scrollTo({ left: 0, behavior: reduce ? "auto" : "smooth" });
    live.textContent = shown + (shown === 1 ? " case" : " cases") + " shown";
    setTimeout(update, 60);
  });

  // arrows and progress
  var prev = document.getElementById("prev"), next = document.getElementById("next"), bar = document.getElementById("bar");
  function step() {
    var first = items.filter(function (li) { return !li.hidden; })[0];
    var gap = parseFloat(getComputedStyle(track).columnGap) || 16;
    return first ? first.getBoundingClientRect().width + gap : track.clientWidth;
  }
  function update() {
    var max = track.scrollWidth - track.clientWidth;
    prev.disabled = track.scrollLeft <= 4;
    next.disabled = track.scrollLeft >= max - 4;
    var vis = track.clientWidth / Math.max(track.scrollWidth, 1);
    bar.style.width = Math.min(100, vis * 100) + "%";
    bar.style.transform = "translateX(" + (max > 0 ? (track.scrollLeft / max) * ((1 - vis) / vis) * 100 : 0) + "%)";
  }
  prev.addEventListener("click", function () { track.scrollBy({ left: -step(), behavior: reduce ? "auto" : "smooth" }); });
  next.addEventListener("click", function () { track.scrollBy({ left: step(), behavior: reduce ? "auto" : "smooth" }); });
  track.addEventListener("scroll", update, { passive: true });
  addEventListener("resize", update);

  // cards in the gallery line up: taglines and result labels take the height of the tallest one, so the rule above each result sits at the same height in every card (owner, Dec 16 2026)
  function evenCards() {
    [".cc-row", ".cc-tag", ".cc-metric span"].forEach(function (sel) {
      var els = Array.prototype.slice.call(track.querySelectorAll(sel));
      els.forEach(function (el) { el.style.minHeight = ""; });
      var h = Math.max.apply(null, els.map(function (el) { return el.getBoundingClientRect().height; }).concat(0));
      els.forEach(function (el) { el.style.minHeight = h + "px"; });
    });
  }
  evenCards();
  addEventListener("resize", evenCards);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(evenCards);
  update();

  // drag to scroll with a mouse (touch already scrolls)
  var down = null, moved = false;
  track.addEventListener("pointerdown", function (e) {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    down = { x: e.clientX, left: track.scrollLeft }; moved = false;
  });
  addEventListener("pointermove", function (e) {
    if (!down) return;
    var dx = e.clientX - down.x;
    if (Math.abs(dx) > 6) { moved = true; track.style.scrollSnapType = "none"; }
    if (moved) track.scrollLeft = down.left - dx;
  });
  addEventListener("pointerup", function () {
    if (!down) return; down = null;
    track.style.scrollSnapType = "";
  });
  track.addEventListener("click", function (e) { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
  track.addEventListener("dragstart", function (e) { e.preventDefault(); });

  // coming back from a case or a demo: keep the filter and the gallery where they were
  var KEY = "mc-home";
  addEventListener("pagehide", function () {
    var on = chips.querySelector('[aria-pressed="true"]');
    try { sessionStorage.setItem(KEY, JSON.stringify({ k: on ? on.dataset.k : "all", x: track.scrollLeft, y: scrollY })); } catch (e) {}
  });
  var navE = performance.getEntriesByType ? performance.getEntriesByType("navigation")[0] : null;
  if (navE && navE.type === "back_forward") {
    var st = null; try { st = JSON.parse(sessionStorage.getItem(KEY)); } catch (e) {}
    if (st) {
      if (st.k && st.k !== "all") { var c = chips.querySelector('.chip[data-k="' + st.k + '"]'); if (c) c.click(); }
      setTimeout(function () {
        var h = document.documentElement, sb = h.style.scrollBehavior;
        h.style.scrollBehavior = "auto"; track.style.scrollSnapType = "none";
        track.scrollLeft = st.x; scrollTo(0, st.y);
        h.style.scrollBehavior = sb; track.style.scrollSnapType = ""; update();
      }, 80);
    }
  }

  // top bar border, floating contact
  var top = document.getElementById("top"), fab = document.getElementById("fab");
  var hero = document.querySelector(".hero"), contact = document.getElementById("contact");
  var pastHero = false, atContact = false;
  function fabState() { fab.classList.toggle("off", !pastHero || atContact); }
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (es) { pastHero = !es[0].isIntersecting; top.classList.toggle("scrolled", pastHero); fabState(); }).observe(hero);
    new IntersectionObserver(function (es) { atContact = es[0].isIntersecting; fabState(); }, { rootMargin: "0px 0px -20% 0px" }).observe(contact);
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    document.querySelectorAll(".rv").forEach(function (el) { io.observe(el); });
  } else {
    document.querySelectorAll(".rv").forEach(function (el) { el.classList.add("in"); });
    fab.classList.remove("off");
  }
})();
