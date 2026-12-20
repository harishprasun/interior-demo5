/* Licence lock and copy deterrents. Loaded synchronously in <head>.
   These measures raise the effort needed to copy the site; no website can
   make copying impossible, because browsers must download what they show. */
(function () {
  'use strict';
  var C = window.SITE_CONFIG || {}, d = document, h = d.documentElement;
  var host = location.hostname.toLowerCase();
  function hostOk() {
    if (location.protocol !== 'https:' && location.protocol !== 'http:') return false; // file:// copies
    return (C.allowedHosts || []).some(function (p) {
      p = String(p).toLowerCase();
      return p.indexOf('*.') === 0 ? (host.slice(-p.length + 1) === p.slice(1) && host.length > p.length - 1) : host === p;
    });
  }
  // Refuse to render inside another site's frame (clickjacking / re-skinning).
  var framedBySelf = false;
  if (window.top !== window.self) {
    try { framedBySelf = window.top.location.origin === location.origin; } catch (e) { framedBySelf = false; }
    if (!framedBySelf) { try { window.top.location = location.href; } catch (e) {} return; }
  }
  if (!hostOk()) return; // html stays without .ok, CSS hides the page
  h.classList.add('ok');
  h.classList.remove('no-js');
  h.classList.add('js');
  if (/(\?|&)edit=1(&|$)/.test(location.search) && framedBySelf) { h.classList.add('is-edit'); return; }
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) h.classList.add('js-anim');

  function isField(t) { return t && t.closest && t.closest('input,textarea,select,[contenteditable="true"]'); }
  d.addEventListener('contextmenu', function (e) { if (!isField(e.target)) e.preventDefault(); });
  d.addEventListener('dragstart', function (e) { if (e.target && /^(IMG|VIDEO|PICTURE|SOURCE)$/.test(e.target.tagName)) e.preventDefault(); });
  d.addEventListener('copy', function (e) {
    var sel = String(window.getSelection ? window.getSelection() : '');
    if (sel.length > 400 && e.clipboardData) { e.clipboardData.setData('text/plain', sel.slice(0, 400) + '\u2026\n\nSource: ' + location.href); e.preventDefault(); }
  });
  d.addEventListener('keydown', function (e) {
    var k = (e.key || '').toLowerCase(), mod = e.ctrlKey || e.metaKey;
    if (k === 'f12' || (mod && (k === 's' || k === 'u' || k === 'p')) || (mod && e.shiftKey && (k === 'i' || k === 'j' || k === 'c'))) { e.preventDefault(); e.stopPropagation(); }
  }, true);
})();
