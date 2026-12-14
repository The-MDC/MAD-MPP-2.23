/* getmadg.com: parallax, the pinned chart, header and menu. No dependencies. */
(function () {
  "use strict";
  var doc = document.documentElement;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* ── Load sequence ── */
  function loaded() { doc.classList.remove("is-loading"); doc.classList.add("is-loaded"); }
  if (reduce.matches) { loaded(); }
  else if (document.fonts && document.fonts.ready) {
    Promise.race([document.fonts.ready, new Promise(function (r) { setTimeout(r, 900); })]).then(function () { requestAnimationFrame(loaded); });
  } else { loaded(); }

  /* ── Header and menu ── */
  var bar = document.querySelector("[data-bar]");
  var menuBtn = document.querySelector("[data-menu]");
  var nav = document.getElementById("primary-nav");
  if (menuBtn && nav) {
    menuBtn.addEventListener("click", function () {
      var open = menuBtn.getAttribute("aria-expanded") === "true";
      menuBtn.setAttribute("aria-expanded", String(!open));
      nav.classList.toggle("is-open", !open);
    });
    nav.addEventListener("click", function (e) {
      if (e.target.closest("a")) { menuBtn.setAttribute("aria-expanded", "false"); nav.classList.remove("is-open"); }
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && nav.classList.contains("is-open")) { menuBtn.setAttribute("aria-expanded", "false"); nav.classList.remove("is-open"); menuBtn.focus(); }
    });
  }

  /* ── The chart: one deterministic storyline, drawn by scroll ── */
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  var N = 140, CLOSE_X = 520, pts = [];
  (function build() {
    var r = rng(188), y = 250, v = 0;
    for (var i = 0; i <= N; i++) {
      var x = i / N * 1000;
      v = v * 0.82 + (r() - 0.5) * 22;
      if (i > 22 && i < 30) v -= 5;          // a scandal breaks
      if (i > 74 && i < 82) v += 6;          // the story turns after the binary market has closed
      y = Math.max(70, Math.min(330, y + v));
      pts.push([x, y]);
    }
  })();
  var closeIdx = Math.round(CLOSE_X / 1000 * N);

  var scrolly = document.querySelector("[data-scrolly]");
  var el = scrolly && {
    cont: scrolly.querySelector("[data-cont]"),
    fill: scrolly.querySelector("[data-cont-fill]"),
    bin: scrolly.querySelector("[data-binary]"),
    dead: scrolly.querySelector("[data-binary-dead]"),
    line: scrolly.querySelector("[data-close-line]"),
    label: scrolly.querySelector("[data-close-label]"),
    dot: scrolly.querySelector("[data-cont-dot]"),
    box: scrolly.querySelector(".chart-box"),
    steps: scrolly.querySelectorAll("[data-step]")
  };
  function pathTo(xEnd) {
    var d = "", last = pts[0];
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i];
      if (p[0] > xEnd) {
        var a = pts[i - 1], t = (xEnd - a[0]) / (p[0] - a[0]);
        last = [xEnd, a[1] + (p[1] - a[1]) * t];
        d += "L" + last[0].toFixed(1) + " " + last[1].toFixed(1);
        break;
      }
      d += (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1);
      last = p;
    }
    return { d: d, end: last };
  }
  var lastStep = -1;
  function drawChart(prog) {
    if (!el) return;
    var xEnd = Math.max(2, Math.min(1000, prog * 1.18 * 1000));
    var c = pathTo(xEnd);
    el.cont.setAttribute("d", c.d);
    el.fill.setAttribute("d", c.d + "L" + c.end[0].toFixed(1) + " 420L0 420Z");
    var b = pathTo(Math.min(xEnd, CLOSE_X));
    var closed = xEnd > CLOSE_X;
    var resY = 40; // it resolved YES; the price snaps to the top and stops
    el.bin.setAttribute("d", b.d + (closed ? "L" + CLOSE_X + " " + resY : ""));
    el.dead.setAttribute("d", closed ? "M" + CLOSE_X + " " + resY + "L" + xEnd.toFixed(1) + " " + resY : "");
    el.line.classList.toggle("is-on", closed);
    el.label.classList.toggle("is-on", closed);
    var w = el.box.clientWidth, h = el.box.clientHeight;
    el.dot.style.transform = "translate(" + (c.end[0] / 1000 * w).toFixed(1) + "px," + (c.end[1] / 420 * h).toFixed(1) + "px)";
    if (reduce.matches) { for (var s = 0; s < el.steps.length; s++) el.steps[s].classList.add("is-on"); return; }
    var step = prog < 0.36 ? 0 : prog < 0.7 ? 1 : 2;
    if (step !== lastStep) {
      for (var i = 0; i < el.steps.length; i++) el.steps[i].classList.toggle("is-on", i === step);
      lastStep = step;
    }
  }

  /* ── Parallax ── */
  var depthEls = Array.prototype.slice.call(document.querySelectorAll("[data-depth]"));
  var driftEls = Array.prototype.slice.call(document.querySelectorAll("[data-drift]"));
  var vh = window.innerHeight;

  function frame() {
    ticking = false;
    var y = window.scrollY || window.pageYOffset;
    if (bar) bar.classList.toggle("is-solid", y > 40);
    if (scrolly) {
      var r = scrolly.getBoundingClientRect();
      var span = r.height - vh;
      drawChart(reduce.matches ? 1 : span > 0 ? Math.max(0, Math.min(1, -r.top / span)) : 1);
    }
    if (reduce.matches) return;
    for (var i = 0; i < driftEls.length; i++) {
      driftEls[i].style.transform = "translate3d(0," + (-y * parseFloat(driftEls[i].dataset.drift)).toFixed(1) + "px,0)";
    }
    for (var j = 0; j < depthEls.length; j++) {
      var e = depthEls[j], host = e.parentElement.getBoundingClientRect();
      if (host.bottom < -vh * 0.5 || host.top > vh * 1.5) continue;
      var offset = (host.top + host.height / 2) - vh / 2;
      e.style.transform = "translate3d(0," + (offset * -parseFloat(e.dataset.depth)).toFixed(1) + "px,0)";
    }
  }
  var ticking = false;
  function request() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
  window.addEventListener("scroll", request, { passive: true });
  window.addEventListener("resize", function () { vh = window.innerHeight; request(); });
  reduce.addEventListener && reduce.addEventListener("change", function () {
    if (reduce.matches) { depthEls.concat(driftEls).forEach(function (n) { n.style.transform = ""; }); loaded(); }
    request();
  });
  if (reduce.matches && el) { drawChart(1); for (var k = 0; k < el.steps.length; k++) el.steps[k].classList.add("is-on"); }
  frame();
})();
