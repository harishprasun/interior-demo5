/* Sticky header, desktop mega menu and dropdowns, mobile drawer with accordions. */
(function () {
  'use strict';
  var d = document, html = d.documentElement;
  if (!html.classList.contains('ok')) return;
  function init() {
    var hdr = d.querySelector('.hdr'), drawer = d.getElementById('drawer'), burger = d.querySelector('.burger');
    if (!hdr) return;
    var desk = window.matchMedia('(min-width:1200px)');
    var finePointer = window.matchMedia('(hover:hover) and (pointer:fine)');

    /* solid header once the page scrolls */
    function onScroll() { hdr.classList.toggle('is-solid', window.scrollY > 40); }
    onScroll(); window.addEventListener('scroll', onScroll, { passive: true });

    /* current page */
    var here = location.pathname.replace(/index\.html$/, '');
    d.querySelectorAll('.nav a, .dr a').forEach(function (a) {
      try { if (new URL(a.getAttribute('href'), location.href).pathname.replace(/index\.html$/, '') === here) a.setAttribute('aria-current', 'page'); } catch (e) {}
    });

    /* ---------- desktop menus ---------- */
    var triggers = Array.prototype.slice.call(d.querySelectorAll('.nav__trigger'));
    var openT = null, hoverTimer = null;
    function panelOf(t) { return d.getElementById(t.getAttribute('aria-controls')); }
    function close(t, focus) {
      if (!t) return; t.setAttribute('aria-expanded', 'false'); panelOf(t).hidden = true;
      if (openT === t) openT = null; if (focus) t.focus();
    }
    function open(t) {
      if (openT && openT !== t) close(openT);
      t.setAttribute('aria-expanded', 'true'); panelOf(t).hidden = false; openT = t;
    }
    triggers.forEach(function (t, i) {
      var item = t.parentElement, panel = panelOf(t);
      t.addEventListener('click', function () { t.getAttribute('aria-expanded') === 'true' ? close(t) : open(t); });
      t.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown') { e.preventDefault(); open(t); var f = panel.querySelector('a'); if (f) f.focus(); }
        else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault(); var items = Array.prototype.slice.call(d.querySelectorAll('.nav__list > li:not([hidden]) > .nav__link, .nav__list > li:not([hidden]) > .nav__trigger'));
          var idx = items.indexOf(t) + (e.key === 'ArrowRight' ? 1 : -1); if (items[idx]) items[idx].focus();
        }
      });
      panel.addEventListener('keydown', function (e) {
        var links = Array.prototype.slice.call(panel.querySelectorAll('li:not([hidden]) > a, a.mega__feature'));
        var idx = links.indexOf(d.activeElement);
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); var n = links[(idx + (e.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length]; if (n) n.focus(); }
      });
      item.addEventListener('mouseenter', function () { if (!finePointer.matches || !desk.matches) return; clearTimeout(hoverTimer); hoverTimer = setTimeout(function () { open(t); }, 90); });
      item.addEventListener('mouseleave', function () { if (!finePointer.matches || !desk.matches) return; clearTimeout(hoverTimer); hoverTimer = setTimeout(function () { close(t); }, 180); });
      item.addEventListener('focusout', function (e) { if (!item.contains(e.relatedTarget)) close(t); });
    });
    d.addEventListener('click', function (e) { if (openT && !openT.parentElement.contains(e.target)) close(openT); });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape' && openT) close(openT, true); });

    /* ---------- mobile drawer ---------- */
    if (!drawer || !burger) return;
    drawer.hidden = false; // visibility is controlled by .is-open so it can animate
    var lastY = 0, isOpen = false;
    var closeBtn = drawer.querySelector('.drawer__close');
    function lockScroll() { lastY = window.scrollY; d.body.style.position = 'fixed'; d.body.style.top = -lastY + 'px'; d.body.style.left = '0'; d.body.style.right = '0'; html.classList.add('no-scroll'); }
    function unlockScroll() { d.body.style.position = ''; d.body.style.top = ''; d.body.style.left = ''; d.body.style.right = ''; html.classList.remove('no-scroll'); window.scrollTo(0, lastY); }
    function openDrawer() { if (isOpen) return; isOpen = true; drawer.classList.add('is-open'); burger.setAttribute('aria-expanded', 'true'); lockScroll(); setTimeout(function () { closeBtn.focus(); }, 60); }
    function closeDrawer(focus) { if (!isOpen) return; isOpen = false; drawer.classList.remove('is-open'); burger.setAttribute('aria-expanded', 'false'); unlockScroll(); if (focus !== false) burger.focus(); }
    burger.addEventListener('click', openDrawer);
    closeBtn.addEventListener('click', function () { closeDrawer(); });
    drawer.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { closeDrawer(); return; }
      if (e.key !== 'Tab') return;
      var f = Array.prototype.filter.call(drawer.querySelectorAll('a[href],button'), function (x) { return x.offsetParent !== null; });
      if (!f.length) return;
      if (e.shiftKey && d.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && d.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
    drawer.addEventListener('click', function (e) {
      var a = e.target.closest('a'); if (a) { closeDrawer(false); return; }
      var b = e.target.closest('.acc__btn'); if (!b) return;
      var p = d.getElementById(b.getAttribute('aria-controls')), exp = b.getAttribute('aria-expanded') === 'true';
      drawer.querySelectorAll('.acc__btn[aria-expanded="true"]').forEach(function (o) { if (o !== b) { o.setAttribute('aria-expanded', 'false'); d.getElementById(o.getAttribute('aria-controls')).hidden = true; } });
      b.setAttribute('aria-expanded', String(!exp)); p.hidden = exp;
    });
    desk.addEventListener('change', function (m) { if (m.matches) closeDrawer(false); });
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', init); else init();
})();
