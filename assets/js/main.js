/* Text animations, reveals, counters, videos, sticky action dock and the WhatsApp enquiry form. */
(function () {
  'use strict';
  var d = document, html = d.documentElement, C = window.SITE_CONFIG;
  if (!html.classList.contains('ok')) return;
  var EDIT = html.classList.contains('is-edit');
  var ANIM = html.classList.contains('js-anim') && !EDIT;
  var mqTab = window.matchMedia('(min-width:768px)');

  /* ---------- split headings into words for the reveal ---------- */
  function splitText() {
    if (!ANIM) return;
    d.querySelectorAll('.split').forEach(function (el) {
      if (el.classList.contains('is-split')) return;
      var text = el.textContent.trim(); if (!text) return;
      el.setAttribute('aria-label', text);
      var frag = d.createDocumentFragment();
      text.split(/\s+/).forEach(function (w, i) {
        var o = d.createElement('span'); o.className = 'w'; o.setAttribute('aria-hidden', 'true');
        var inner = d.createElement('span'); inner.textContent = w; inner.style.setProperty('--i', i);
        o.appendChild(inner); frag.appendChild(o); frag.appendChild(d.createTextNode(' '));
      });
      el.textContent = ''; el.appendChild(frag); el.classList.add('is-split');
    });
  }
  /* ---------- reveal on scroll (no observers needed) ---------- */
  var pending = [];
  function markReveal() {
    if (!ANIM) return;
    d.querySelectorAll('.sh, .pf__i, .gc, .step, .why__i, .tc, .pc, .faq__i, .ig li, .inc li, .rel li, .sc, .pj, .bc, .tm, .grid > li, .split2 > *, .cta, .ci li, .sgrp, .tl__i').forEach(function (el) { el.classList.add('rv'); });
    pending = Array.prototype.slice.call(d.querySelectorAll('.rv, .split'));
    check();
  }
  var ticking = false;
  function check() {
    ticking = false; var vh = window.innerHeight;
    pending = pending.filter(function (el) {
      var r = el.getBoundingClientRect();
      if (r.top < vh * 0.92 && r.bottom > -40) { el.classList.add('in'); return false; }
      return true;
    });
  }
  function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(check); } }

  /* ---------- counters ---------- */
  function counters() {
    d.querySelectorAll('[data-count][data-to]').forEach(function (el) {
      var to = el.getAttribute('data-to'), n = parseInt(to.replace(/[^\d]/g, ''), 10), plus = /\+$/.test(to);
      if (!ANIM || !n) { el.textContent = to; return; }
      var t0 = null; function step(t) { t0 = t0 || t; var p = Math.min(1, (t - t0) / 1400); el.textContent = Math.round(n * (1 - Math.pow(1 - p, 3))).toLocaleString('en-IN') + (plus && p === 1 ? '+' : ''); if (p < 1) requestAnimationFrame(step); }
      requestAnimationFrame(step);
    });
  }

  /* ---------- hero showreel ---------- */
  function heroVideo() {
    var v = d.querySelector('.hero__vid'); if (!v) return;
    var saveData = navigator.connection && navigator.connection.saveData;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || saveData) return;
    function load() {
      var src = v.getAttribute(mqTab.matches ? 'data-src-d' : 'data-src-m'); if (!src || v.getAttribute('src') === src) return;
      v.classList.remove('is-ready'); v.src = src; v.muted = true;
      var p = v.play(); if (p && p.catch) p.catch(function () {});
    }
    v.addEventListener('playing', function () { v.classList.add('is-ready'); });
    v.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    load(); mqTab.addEventListener('change', load);
  }
  /* ---------- signature showreel ---------- */
  function reel() {
    d.querySelectorAll('[data-reel]').forEach(function (f) {
      var btn = f.querySelector('.reel__play'); if (!btn) return;
      btn.addEventListener('click', function () {
        if (EDIT) return;
        var yt = f.getAttribute('data-youtube'), el;
        if (yt) {
          el = d.createElement('iframe');
          el.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(yt) + '?autoplay=1&rel=0&modestbranding=1&playsinline=1';
          el.title = 'Showreel video'; el.allow = 'autoplay; encrypted-media; picture-in-picture'; el.allowFullscreen = true;
        } else {
          el = d.createElement('video');
          el.src = f.getAttribute(mqTab.matches ? 'data-src-d' : 'data-src-m');
          el.controls = true; el.autoplay = true; el.playsInline = true; el.disablePictureInPicture = true;
          el.setAttribute('controlslist', 'nodownload noplaybackrate'); el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
        }
        btn.remove(); var poster = f.querySelector('.reel__poster'); if (poster) poster.remove();
        f.appendChild(el); if (el.play) { var p = el.play(); if (p && p.catch) p.catch(function () {}); }
      });
    });
  }
  /* ---------- sticky dock appears after the hero on phones ---------- */
  function dock() {
    var k = d.querySelector('.dock'); if (!k) return;
    function upd() { k.classList.toggle('is-off', !mqTab.matches && window.scrollY < window.innerHeight * 0.35 && d.body.classList.contains('has-hero')); }
    upd(); window.addEventListener('scroll', upd, { passive: true }); mqTab.addEventListener('change', upd);
  }
  /* ---------- enquiry form -> WhatsApp ---------- */
  function forms() {
    d.querySelectorAll('.js-enquiry').forEach(function (form) {
      var status = form.querySelector('.form__status');
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (EDIT) return;
        var ok = true;
        Array.prototype.forEach.call(form.elements, function (el) {
          if (!el.name) return; el.value = el.value.replace(/[<>]/g, '').slice(0, +el.getAttribute('maxlength') || 600);
          var bad = !el.checkValidity(); el.setAttribute('aria-invalid', String(bad)); if (bad && ok) { el.focus(); ok = false; }
        });
        if (!ok) { status.textContent = 'Please check the highlighted fields.'; status.classList.add('err'); return; }
        status.classList.remove('err');
        var f = form.elements, info = (window.TT && TT.state().info) || C.business;
        var lines = ['Hello ' + (info.business_name || '') + ', I would like to book a consultation.', '', 'Name: ' + f.name.value, 'Phone: ' + f.phone.value, 'Service: ' + f.service.value];
        if (f.date.value) lines.push('Preferred date: ' + f.date.value);
        if (f.location.value) lines.push('Location: ' + f.location.value);
        if (f.message.value) lines.push('Details: ' + f.message.value);
        var w = String(info.whatsapp || info.phone || '').replace(/\D/g, ''); if (w.length === 10) w = '91' + w;
        if (C.formEndpoint && /^https:\/\/formspree\.io\//.test(C.formEndpoint)) {
          fetch(C.formEndpoint, { method: 'POST', headers: { Accept: 'application/json' }, body: new FormData(form) }).catch(function () {});
        }
        if (!w) { status.textContent = 'WhatsApp number is not configured yet. Please call us instead.'; status.classList.add('err'); return; }
        status.textContent = 'Opening WhatsApp with your message\u2026';
        window.open('https://wa.me/' + w + '?text=' + encodeURIComponent(lines.join('\n')), '_blank', 'noopener');
      });
    });
  }

  function start() {
    splitText(); markReveal(); counters();
    window.addEventListener('scroll', onScroll, { passive: true }); window.addEventListener('resize', onScroll);
  }
  function init() {
    heroVideo(); reel(); dock(); forms();
    var started = false; function go() { if (!started) { started = true; start(); } }
    d.addEventListener('tenant:ready', go);
    if (window.TT) TT.ready.then(go);
    setTimeout(go, 1500);
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', init); else init();
})();
