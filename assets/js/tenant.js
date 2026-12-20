/* Multi-tenant runtime.
   1. Works out which customer (tenant) this URL is for: ?t=<id> or /t/<id>.
   2. Reads that customer's row from data/tenants.xlsx (business details, theme, menu).
   3. Reads published edits from content/<id>.json (made in the admin dashboard).
   4. Applies everything to the page safely (text only, validated URLs, no HTML injection). */
(function () {
  'use strict';
  var C = window.SITE_CONFIG, d = document, html = d.documentElement;
  if (!html.classList.contains('ok')) return;
  var ROOT = html.getAttribute('data-root') || './';
  var ID_RE = /^[a-z0-9][a-z0-9-]{1,39}$/;
  var EDIT = html.classList.contains('is-edit');
  var readyResolve, ready = new Promise(function (r) { readyResolve = r; });
  var state = { id: null, info: {}, row: {}, themes: {}, settings: {}, published: {}, draft: null };

  /* ---------------- helpers ---------------- */
  function tenantId() {
    var q = new URLSearchParams(location.search).get('t');
    if (q) { q = q.toLowerCase(); if (ID_RE.test(q)) { try { sessionStorage.setItem('tt.id', q); } catch (e) {} return q; } }
    try { var s = sessionStorage.getItem('tt.id'); if (s && ID_RE.test(s)) return s; } catch (e) {}
    return C.defaultTenant;
  }
  function digits(s) { return String(s || '').replace(/[^\d]/g, ''); }
  function fill(tpl, info) {
    return String(tpl).replace(/\{(\w+)\}/g, function (m, k) { var v = info[k]; return v == null || v === '' ? (k === 'designer_name' ? 'Lead Designer' : m) : String(v); });
  }
  var SOCIAL_HOSTS = { facebook: /(^|\.)facebook\.com$|(^|\.)fb\.com$/, instagram: /(^|\.)instagram\.com$/, youtube: /(^|\.)youtube\.com$|(^|\.)youtu\.be$/, pinterest: /(^|\.)pinterest\.(com|in|co\.uk)$|(^|\.)pin\.it$/, linkedin: /(^|\.)linkedin\.com$/ };
  function safeHttps(u, hostRe) {
    try { var x = new URL(String(u || '').trim()); if (x.protocol !== 'https:') return ''; if (hostRe && !hostRe.test(x.hostname)) return ''; return x.href; } catch (e) { return ''; }
  }
  /* media/content paths must stay inside this site (no ../, no other schemes) */
  function safeMedia(p) {
    p = String(p || '').trim();
    if (EDIT && /^blob:/.test(p)) return p;
    if (/^(assets|content)\/[A-Za-z0-9_\-./]+$/.test(p) && p.indexOf('..') < 0) return ROOT + p;
    return '';
  }
  function safeLink(u) {
    u = String(u || '').trim();
    if (/^(tel:\+?[\d ]{6,20}|mailto:[^\s"'<>]+@[^\s"'<>]+)$/i.test(u)) return u;
    if (/^#[\w-]*$/.test(u)) return u;
    if (/^[a-z0-9][a-z0-9\-./]*\/?(#[\w-]*)?$/i.test(u) && u.indexOf('..') < 0) return ROOT + u; // internal page path, e.g. projects/
    return safeHttps(u);
  }
  function setText(el, v) { if (el.textContent !== v) el.textContent = v; }

  /* ---------------- data loading ---------------- */
  async function loadWorkbook() {
    var key = 'tt.wb.v1';
    try { var c = JSON.parse(sessionStorage.getItem(key) || 'null'); if (c && Date.now() - c.t < 120000 && !EDIT) return c.wb; } catch (e) {}
    if (!window.XLSXLite || !XLSXLite.supported) return null;
    var res = await fetch(ROOT + C.tenantsWorkbook, { cache: 'no-cache' });
    if (!res.ok) throw new Error('Workbook ' + res.status);
    var wb = await XLSXLite.read(await res.arrayBuffer());
    try { sessionStorage.setItem(key, JSON.stringify({ t: Date.now(), wb: wb })); } catch (e) {}
    return wb;
  }
  async function loadPublished(id) {
    try {
      var r = await fetch(ROOT + 'content/' + id + '.json', { cache: 'no-cache' });
      if (!r.ok) return {};
      var j = await r.json(); return j && typeof j === 'object' ? j : {};
    } catch (e) { return {}; }
  }

  /* ---------------- theme ---------------- */
  var VARS = { bg: '--c-bg', surface: '--c-surface', tint: '--c-tint', ink: '--c-ink', muted: '--c-muted', accent: '--c-accent', accent_ink: '--c-accent-ink', brass: '--c-brass', dark: '--c-dark', dark_ink: '--c-dark-ink' };
  function applyTheme(info, ov) {
    var preset = state.themes[(ov && ov.preset) || info.theme_preset] || {};
    var t = Object.assign({}, preset, ov || {});
    Object.keys(VARS).forEach(function (k) {
      var v = String(t[k] || '').trim();
      if (/^#[0-9a-f]{3,8}$/i.test(v)) html.style.setProperty(VARS[k], v); else html.style.removeProperty(VARS[k]);
    });
    var fh = C.fonts[t.font_heading || preset.font_heading], fb = C.fonts[t.font_body || preset.font_body];
    if (fh) html.style.setProperty('--f-head', fh); else html.style.removeProperty('--f-head');
    if (fb) html.style.setProperty('--f-body', fb); else html.style.removeProperty('--f-body');
    var serif = /Playfair|Cormorant|Marcellus/.test(t.font_heading || preset.font_heading || '');
    if (serif) { html.style.setProperty('--head-case', 'none'); html.style.setProperty('--head-weight', '500'); } else { html.style.removeProperty('--head-case'); html.style.removeProperty('--head-weight'); }
    var mc = d.querySelector('meta[name="theme-color"]'); if (mc && /^#/.test(t.dark || '')) mc.setAttribute('content', t.dark);
  }

  /* ---------------- menu visibility ---------------- */
  function visibleFn(info, menuOv) {
    var list = String(info.visible_pages || 'all').toLowerCase().split(/[,\n;]+/).map(function (s) { return s.trim().replace(/^\/|\/$/g, ''); }).filter(Boolean);
    var all = list.indexOf('all') >= 0 || !list.length;
    var inc = {}, exc = {};
    list.forEach(function (k) { if (k[0] === '-') exc[k.slice(1)] = 1; else inc[k] = 1; });
    var ALWAYS = { home: 1, contact: 1, 'privacy-policy': 1, 'terms-and-conditions': 1, 'cookie-policy': 1, disclaimer: 1, 'refund-and-return-policy': 1, sitemap: 1 };
    return function (key) {
      if (!key || ALWAYS[key]) return true;
      if (menuOv && Object.prototype.hasOwnProperty.call(menuOv, key)) return !!menuOv[key];
      var parts = key.split('/'), anc = [];
      for (var i = parts.length; i > 0; i--) anc.push(parts.slice(0, i).join('/'));
      if (anc.some(function (a) { return exc[a] || (menuOv && menuOv[a] === false); })) return false;
      if (all) return true;
      if (anc.some(function (a) { return inc[a]; })) return true;
      // a group is shown if any of its children is listed
      return Object.keys(inc).some(function (k) { return k.indexOf(key + '/') === 0; });
    };
  }

  /* ---------------- apply everything ---------------- */
  function apply(over) {
    over = over || {};
    var info = Object.assign({}, C.business, state.row, over.info || {});
    // whatsapp falls back to phone
    if (!info.whatsapp) info.whatsapp = info.phone;
    state.info = info;
    applyTheme(info, over.theme);

    // templated text (titles, meta, paragraphs with {city} etc.)
    d.querySelectorAll('[data-t]').forEach(function (el) {
      if (el.hasAttribute('data-k') && sectionText(over, el.getAttribute('data-k')) != null) return;
      var v = fill(el.getAttribute('data-t'), info);
      if (el.tagName === 'META') el.setAttribute('content', v);
      else if (el.tagName === 'TITLE') d.title = v;
      else setText(el, v);
    });
    // edited text from the admin dashboard
    d.querySelectorAll('[data-k]').forEach(function (el) {
      if (!el.hasAttribute('data-orig') && !el.hasAttribute('data-t')) el.setAttribute('data-orig', el.textContent);
      var v = sectionText(over, el.getAttribute('data-k'));
      if (v != null) setText(el, fill(v, info));
      else if (el.hasAttribute('data-orig')) setText(el, fill(el.getAttribute('data-orig'), info));
    });
    // edited links
    d.querySelectorAll('[data-lk]').forEach(function (el) {
      if (!el.hasAttribute('data-orig-href')) el.setAttribute('data-orig-href', el.getAttribute('href') || '');
      var v = sectionLink(over, el.getAttribute('data-lk'));
      var safe = v ? safeLink(v) : '';
      el.setAttribute('href', safe || el.getAttribute('data-orig-href'));
    });
    // business fields
    d.querySelectorAll('[data-b]').forEach(function (el) {
      var k = el.getAttribute('data-b'), v = info[k];
      if (!el.hasAttribute('data-orig')) el.setAttribute('data-orig', el.textContent);
      if (k === 'whatsapp' && !v) v = info.phone;
      if (v != null && String(v).trim() !== '') setText(el, String(v)); else setText(el, el.getAttribute('data-orig'));
    });
    // action links
    var waText = encodeURIComponent('Hello ' + (info.business_name || '') + ', I would like to discuss an interior design project.');
    d.querySelectorAll('[data-href]').forEach(function (el) {
      var k = el.getAttribute('data-href'), u = '';
      if (k === 'tel') u = digits(info.phone).length >= 8 ? 'tel:+' + (digits(info.phone).length === 10 ? '91' : '') + digits(info.phone) : '';
      else if (k === 'wa') { var w = digits(info.whatsapp); if (w.length === 10) w = '91' + w; u = w.length >= 10 ? 'https://wa.me/' + w + '?text=' + waText : ''; }
      else if (k === 'mail') u = /^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/i.test(info.email || '') ? 'mailto:' + info.email : '';
      else if (k === 'map') u = safeHttps(info.google_maps_url, /(^|\.)google\.[a-z.]+$|(^|\.)goo\.gl$|^maps\.app\.goo\.gl$/) || ('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(info.map_query || info.address || ''));
      else if (SOCIAL_HOSTS[k]) { u = safeHttps(info[k], SOCIAL_HOSTS[k]); if (el.classList.contains('soc')) el.hidden = !u; }
      if (u) { el.setAttribute('href', u); if (/^https:/.test(u)) { el.setAttribute('target', '_blank'); el.setAttribute('rel', 'noopener noreferrer'); } }
      else if (k === 'instagram' || SOCIAL_HOSTS[k]) { el.setAttribute('href', ROOT + 'gallery/'); el.removeAttribute('target'); }
    });
    // maps
    d.querySelectorAll('[data-map] iframe').forEach(function (f) {
      var src = 'https://www.google.com/maps?q=' + encodeURIComponent(info.map_query || info.address || info.city || '') + '&output=embed';
      if (f.getAttribute('src') !== src) f.setAttribute('src', src);
    });
    // areas
    var areas = String(info.areas || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 40);
    d.querySelectorAll('[data-areas]').forEach(function (ul) {
      if (!areas.length) return;
      var tpl = ul.querySelector('li'); if (!tpl) return;
      var icon = tpl.querySelector('svg'); ul.textContent = '';
      areas.forEach(function (a) { var li = d.createElement('li'); if (icon) li.appendChild(icon.cloneNode(true)); var s = d.createElement('span'); s.textContent = a; li.appendChild(s); ul.appendChild(li); });
    });
    // stats (only shown when the customer supplies real numbers)
    var anyStat = false;
    d.querySelectorAll('[data-stat]').forEach(function (li) {
      var v = String(info[li.getAttribute('data-stat')] || '').trim();
      li.hidden = !/^\d[\d,]*\+?$/.test(v); if (!li.hidden) { anyStat = true; li.querySelector('[data-count]').setAttribute('data-to', v); }
    });
    d.querySelectorAll('.stats').forEach(function (s) { s.classList.toggle('has-items', anyStat); });
    // media
    d.querySelectorAll('[data-img]').forEach(function (pic) {
      var key = pic.getAttribute('data-img'), m = sectionMedia(over, key);
      var img = pic.querySelector('img'), srcs = pic.querySelectorAll('source');
      if (!pic._orig) pic._orig = { img: img.getAttribute('src'), s: Array.prototype.map.call(srcs, function (s) { return s.getAttribute('srcset'); }) };
      srcs.forEach(function (s, i) {
        var mq = s.getAttribute('media') || '', v = /1024/.test(mq) ? 'd' : 't';
        var p = m && safeMedia(m[v]); s.setAttribute('srcset', p || pic._orig.s[i]);
      });
      var mv = m && (safeMedia(m.p) || safeMedia(m.m));
      img.setAttribute('src', mv || pic._orig.img);
      if (m && m.alt) img.setAttribute('alt', String(m.alt).slice(0, 180));
    });
    d.querySelectorAll('[data-video]').forEach(function (v) {
      var m = sectionMedia(over, v.getAttribute('data-video'));
      if (!v._orig) v._orig = { d: v.getAttribute('data-src-d'), m: v.getAttribute('data-src-m') };
      v.setAttribute('data-src-d', (m && safeMedia(m.d)) || v._orig.d);
      v.setAttribute('data-src-m', (m && safeMedia(m.m)) || (m && safeMedia(m.d)) || v._orig.m);
      if (v.hasAttribute('data-reel')) { var yt = String((m && m.youtube) || info.showreel_youtube || '').trim(); v.setAttribute('data-youtube', /^[\w-]{11}$/.test(yt) ? yt : ''); }
    });
    // video testimonial
    d.querySelectorAll('[data-video-testimonial]').forEach(function (card) {
      var m = sectionMedia(over, 'home.testi.video') || sectionMedia(over, 'testi.video');
      var src = m && (safeMedia(m.m) || safeMedia(m.d)), ex = card.querySelector('video');
      if (src && !ex) { ex = d.createElement('video'); ex.controls = true; ex.preload = 'metadata'; ex.playsInline = true; ex.setAttribute('controlslist', 'nodownload'); ex.disablePictureInPicture = true; card.insertBefore(ex, card.children[2] || null); }
      if (ex) { if (src) ex.src = src; else ex.remove(); }
    });
    // sections on or off
    var hiddenXls = String(info.hidden_sections || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
    d.querySelectorAll('[data-section]').forEach(function (s) {
      var k = s.getAttribute('data-section'), o = over.sec && over.sec[k];
      var hide = o && typeof o.hidden === 'boolean' ? o.hidden : hiddenXls.indexOf(k) >= 0;
      s.classList.toggle('sec-hidden', !!hide);
    });
    // menu visibility
    var vis = visibleFn(info, over.menu);
    d.querySelectorAll('[data-page]').forEach(function (el) { if (el === html) return; el.hidden = !vis(el.getAttribute('data-page')); });
    // watermark for demos
    var wm = /^(y|yes|true|1)$/i.test(String(info.demo_watermark || ''));
    html.classList.toggle('wm-on', wm);
    if (wm) html.style.setProperty('--wm', JSON.stringify(String(info.business_name || '') + ' \u00b7 preview'));
    // structured data
    var ld = d.getElementById('ld-business');
    if (ld) {
      try {
        var j = JSON.parse(ld.textContent);
        j.name = info.business_name; j.telephone = info.phone; j.email = info.email;
        j.address = Object.assign(j.address || {}, { streetAddress: info.address, addressLocality: info.city, addressRegion: info.state, postalCode: info.pincode || undefined });
        j.areaServed = areas.map(function (a) { return { '@type': 'City', name: a }; });
        j.sameAs = ['facebook', 'instagram', 'youtube', 'pinterest', 'linkedin'].map(function (k) { return safeHttps(info[k], SOCIAL_HOSTS[k]); }).filter(Boolean);
        ld.textContent = JSON.stringify(j).replace(/</g, '\\u003c');
      } catch (e) {}
    }
    d.querySelectorAll('[data-year]').forEach(function (y) { y.textContent = String(new Date().getFullYear()); });
  }
  function secOf(over, key) {
    if (!over.sec) return null;
    var best = null, bl = -1;
    Object.keys(over.sec).forEach(function (s) { if ((key === s || key.indexOf(s + '.') === 0) && s.length > bl) { best = over.sec[s]; bl = s.length; } });
    return best;
  }
  function sectionText(over, key) { var s = secOf(over, key); return s && s.text && typeof s.text[key] === 'string' ? s.text[key] : null; }
  function sectionLink(over, key) { var s = secOf(over, key); return s && s.links && typeof s.links[key] === 'string' ? s.links[key] : null; }
  function sectionMedia(over, key) { var s = secOf(over, key); return s && s.media && s.media[key] && typeof s.media[key] === 'object' ? s.media[key] : null; }

  /* keep the tenant in every internal link so a customer's demo URL stays theirs */
  function keepTenant(id) {
    if (id === C.defaultTenant && !new URLSearchParams(location.search).get('t')) return;
    d.querySelectorAll('a[href]').forEach(function (a) {
      var h = a.getAttribute('href');
      if (!h || /^(https?:|mailto:|tel:|#|data:|blob:)/i.test(h)) return;
      try { var u = new URL(h, location.href); if (u.origin !== location.origin) return; u.searchParams.set('t', id); a.setAttribute('href', u.pathname + u.search + u.hash); } catch (e) {}
    });
  }

  function expired(info) {
    var s = String(info.demo_expires || '').trim(); if (!s) return false;
    var dt = /^\d{5}$/.test(s) ? new Date(Date.UTC(1899, 11, 30) + (+s) * 864e5) : new Date(s);
    return !isNaN(dt) && dt.getTime() + 864e5 < Date.now();
  }
  function blockPage(msg) {
    html.classList.remove('ok'); var m = d.querySelector('.lock-msg'); if (m) m.textContent = msg;
  }

  async function init() {
    var id = tenantId(); state.id = id;
    try {
      var wb = await loadWorkbook();
      if (wb) {
        (wb.Themes || []).forEach(function (t) { if (t.name) state.themes[t.name] = t; });
        (wb.Settings || []).forEach(function (s) { if (s.key) state.settings[s.key] = s.value; });
        var rows = wb.Tenants || [];
        var row = rows.filter(function (r) { return String(r.tenant_id || '').toLowerCase() === id; })[0];
        if (!row) { console.warn('Unknown tenant "' + id + '", showing default.'); row = rows.filter(function (r) { return String(r.tenant_id || '').toLowerCase() === C.defaultTenant; })[0] || {}; state.id = id = C.defaultTenant; }
        if (/^(inactive|disabled|no)$/i.test(row.status || '') && !EDIT) { blockPage('This website preview is not active. Please contact the designer.'); return; }
        if (expired(row) && !EDIT) { blockPage('This website preview has expired. Please contact the designer to extend it.'); return; }
        delete row.admin_password_sha256; delete row.github_token;
        state.row = row;
      }
    } catch (e) { console.warn('Tenant workbook not loaded:', e.message); }
    if (!EDIT) state.published = await loadPublished(id);
    apply(EDIT && state.draft ? state.draft : state.published);
    keepTenant(id);
    html.setAttribute('data-tenant', id);
    readyResolve(state);
    d.dispatchEvent(new CustomEvent('tenant:ready', { detail: { id: id } }));
  }

  window.TT = Object.freeze({ ready: ready, apply: function (o) { state.draft = o; apply(o); }, state: function () { return state; }, fill: fill, safeMedia: safeMedia, safeLink: safeLink, ID_RE: ID_RE });
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', init); else init();
})();
