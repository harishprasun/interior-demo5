/* Category filters and an accessible lightbox. No third-party libraries. */
(function () {
  'use strict';
  var d = document, html = d.documentElement;
  if (!html.classList.contains('ok')) return;
  function init() {
    /* filters */
    d.querySelectorAll('.js-filter').forEach(function (bar) {
      var target = bar.parentElement.querySelector('.js-filter-target'); if (!target) return;
      bar.addEventListener('click', function (e) {
        var b = e.target.closest('[data-filter]'); if (!b) return;
        var f = b.getAttribute('data-filter');
        bar.querySelectorAll('[data-filter]').forEach(function (x) { var on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', String(on)); });
        Array.prototype.forEach.call(target.children, function (li) {
          var cats = (li.getAttribute('data-cat') || '').split(/\s+/);
          li.classList.toggle('is-filtered-out', f !== 'all' && cats.indexOf(f) < 0);
        });
      });
    });
    /* lightbox */
    var lb = d.querySelector('dialog.lb'); if (!lb || typeof lb.showModal !== 'function') return;
    var img = lb.querySelector('img'), cap = lb.querySelector('figcaption'), list = [], idx = 0, opener = null;
    function visible(btn) { return !btn.closest('.is-filtered-out, .sec-hidden'); }
    function show(i) {
      idx = (i + list.length) % list.length; var b = list[idx];
      img.src = b.getAttribute('data-full');
      var alt = (b.getAttribute('aria-label') || '').replace(/^View larger:\s*/, '');
      img.alt = alt; cap.textContent = alt + ' (' + (idx + 1) + ' of ' + list.length + ')';
    }
    d.addEventListener('click', function (e) {
      if (html.classList.contains('is-edit')) return;
      var b = e.target.closest('.js-lb .gi__btn'); if (!b) return;
      var group = b.closest('.js-lb');
      list = Array.prototype.filter.call(group.querySelectorAll('.gi__btn'), visible);
      opener = b; lb.showModal(); show(list.indexOf(b));
    });
    lb.querySelector('.lb__close').addEventListener('click', function () { lb.close(); });
    lb.querySelector('.lb__prev').addEventListener('click', function () { show(idx - 1); });
    lb.querySelector('.lb__next').addEventListener('click', function () { show(idx + 1); });
    lb.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') show(idx + 1); else if (e.key === 'ArrowLeft') show(idx - 1); });
    lb.addEventListener('click', function (e) { if (e.target === lb || e.target.tagName === 'FIGURE') lb.close(); });
    lb.addEventListener('close', function () { img.src = 'data:,'; if (opener) opener.focus(); });
    var sx = null;
    lb.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', function (e) { if (sx == null) return; var dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) show(idx + (dx < 0 ? 1 : -1)); sx = null; });
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', init); else init();
})();
