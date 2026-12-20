/* =====================================================================
   SITE EDITOR (admin dashboard)
   Static-hosting friendly: drafts are kept in this browser (localStorage
   for text, IndexedDB for uploads) and published by committing
   content/<tenant>.json and media files to GitHub with the customer's
   own access token. No server or database is involved.
   ===================================================================== */
(function () {
  'use strict';
  var C = window.SITE_CONFIG, d = document, ROOT = '../';
  var ID_RE = /^[a-z0-9][a-z0-9-]{1,39}$/;
  var $ = function (s, r) { return (r || d).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); };
  var S = { id: null, role: 'customer', row: {}, wb: null, pages: [], slots: {}, published: {}, draft: null, hist: {}, sel: null, group: null, blobs: {}, urls: {}, frameReady: false, dev: 390 };
  var HIST_MAX = 3;

  /* ---------------- small utilities ---------------- */
  function el(tag, attrs, kids) {
    var e = d.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'text') e.textContent = attrs[k]; else if (k === 'on') Object.keys(attrs.on).forEach(function (ev) { e.addEventListener(ev, attrs.on[ev]); });
      else if (attrs[k] === true) e.setAttribute(k, ''); else if (attrs[k] !== false && attrs[k] != null) e.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (k) { if (k) e.appendChild(typeof k === 'string' ? d.createTextNode(k) : k); });
    return e;
  }
  function toast(msg) { var t = $('#toast'); t.textContent = msg; t.classList.add('is-on'); clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('is-on'); }, 2600); }
  async function sha256(s) { var b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return Array.prototype.map.call(new Uint8Array(b), function (x) { return x.toString(16).padStart(2, '0'); }).join(''); }
  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  function fmtBytes(n) { return n >= 1073741824 ? (n / 1073741824).toFixed(n % 1073741824 ? 2 : 0) + ' GB' : n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function rand() { var a = new Uint8Array(6); crypto.getRandomValues(a); return Array.prototype.map.call(a, function (x) { return x.toString(16).padStart(2, '0'); }).join(''); }
  function gcd(a, b) { return b ? gcd(b, a % b) : a; }
  function ratioTxt(w, h) { var g = gcd(w, h); var r = (w / g) + ':' + (h / g); return (w / g) > 50 ? (w / h).toFixed(2) + ':1' : r; }
  function safeText(s, max) { return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').slice(0, max || 2000); }

  /* ---------------- persistence ---------------- */
  function dKey() { return 'adm.draft.' + S.id; }
  function saveDraft() {
    S.draft.updated = new Date().toISOString();
    try { localStorage.setItem(dKey(), JSON.stringify({ draft: S.draft, hist: S.hist })); } catch (e) { toast('Could not save draft in this browser: ' + e.message); }
    $('#draftFlag').hidden = JSON.stringify(stripMeta(S.draft)) === JSON.stringify(stripMeta(S.published));
  }
  function stripMeta(o) { o = clone(o || {}); delete o.updated; delete o.published; return o; }
  var idb = null;
  function db() {
    if (idb) return idb;
    idb = new Promise(function (res, rej) { var r = indexedDB.open('site-editor', 1); r.onupgradeneeded = function () { r.result.createObjectStore('blobs'); }; r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; });
    return idb;
  }
  async function blobPut(path, blob) { var x = await db(); return new Promise(function (res, rej) { var t = x.transaction('blobs', 'readwrite'); t.objectStore('blobs').put(blob, path); t.oncomplete = res; t.onerror = function () { rej(t.error); }; }); }
  async function blobGet(path) { var x = await db(); return new Promise(function (res) { var r = x.transaction('blobs').objectStore('blobs').get(path); r.onsuccess = function () { res(r.result || null); }; r.onerror = function () { res(null); }; }); }
  async function blobDel(path) { var x = await db(); return new Promise(function (res) { var t = x.transaction('blobs', 'readwrite'); t.objectStore('blobs').delete(path); t.oncomplete = res; t.onerror = res; }); }

  /* ---------------- login ---------------- */
  function attempts() { try { return JSON.parse(localStorage.getItem('adm.att') || '{"n":0,"t":0}'); } catch (e) { return { n: 0, t: 0 }; } }
  async function loadWorkbook() {
    var r = await fetch(ROOT + C.tenantsWorkbook, { cache: 'no-cache' });
    if (!r.ok) throw new Error('Could not read the customer workbook (' + r.status + ').');
    S.wb = await XLSXLite.read(await r.arrayBuffer());
  }
  async function login(e) {
    e.preventDefault();
    var err = $('#loginErr'); err.textContent = '';
    var a = attempts();
    if (a.n >= 5 && Date.now() - a.t < 60000) { err.textContent = 'Too many attempts. Please wait a minute and try again.'; return; }
    var id = $('#lgTenant').value.trim().toLowerCase(), pw = $('#lgPass').value;
    if (!ID_RE.test(id)) { err.textContent = 'Website id should be lowercase letters, numbers and hyphens.'; return; }
    try { if (!S.wb) await loadWorkbook(); } catch (x) { err.textContent = x.message; return; }
    var row = (S.wb.Tenants || []).filter(function (r) { return (r.tenant_id || '').toLowerCase() === id; })[0];
    var settings = {}; (S.wb.Settings || []).forEach(function (s) { settings[s.key] = s.value; });
    var role = null;
    if (row && row.admin_password_sha256 && (await sha256(id + ':' + pw)) === row.admin_password_sha256.toLowerCase()) role = 'customer';
    else if (row && settings.owner_password_sha256 && (await sha256('owner:' + pw)) === String(settings.owner_password_sha256).toLowerCase()) role = 'owner';
    if (!role) { a = { n: (Date.now() - a.t > 60000 ? 0 : a.n) + 1, t: Date.now() }; localStorage.setItem('adm.att', JSON.stringify(a)); err.textContent = 'Website id or password is not correct.'; return; }
    localStorage.removeItem('adm.att');
    sessionStorage.setItem('adm.sess', JSON.stringify({ id: id, role: role, t: Date.now() }));
    $('#lgPass').value = '';
    start(id, role);
  }
  function logout() { sessionStorage.removeItem('adm.sess'); sessionStorage.removeItem('adm.gh'); location.replace(location.pathname + '?t=' + encodeURIComponent(S.id || '')); }

  /* ---------------- start ---------------- */
  async function start(id, role) {
    S.id = id; S.role = role;
    if (!S.wb) await loadWorkbook();
    S.row = (S.wb.Tenants || []).filter(function (r) { return (r.tenant_id || '').toLowerCase() === id; })[0] || {};
    S.themes = {}; (S.wb.Themes || []).forEach(function (t) { if (t.name) S.themes[t.name] = t; });
    var pj = await (await fetch(ROOT + 'data/pages.json', { cache: 'no-cache' })).json();
    S.pages = pj.pages; S.slots = pj.slots;
    try { var pr = await fetch(ROOT + 'content/' + id + '.json', { cache: 'no-cache' }); S.published = pr.ok ? await pr.json() : {}; } catch (e) { S.published = {}; }
    S.published = normalise(S.published);
    var local = null; try { local = JSON.parse(localStorage.getItem(dKey()) || 'null'); } catch (e) {}
    if (local && local.draft && (!S.published.updated || local.draft.updated > S.published.updated || local.draft.published === S.published.updated)) { S.draft = normalise(local.draft); S.hist = local.hist || {}; }
    else { S.draft = clone(S.published); S.hist = {}; }
    // restore object URLs for pending uploads
    for (var p in (S.draft.registry || {})) { if (S.draft.registry[p].pending) { var b = await blobGet(p); if (b) { S.blobs[p] = b; S.urls[p] = URL.createObjectURL(b); } } }
    $('#login').hidden = true; $('#app').hidden = false;
    $('#tName').textContent = S.row.business_name || id; $('#tRole').textContent = role === 'owner' ? 'Owner' : 'Editor';
    $('#menuTab').hidden = role !== 'owner';
    $('#viewLive').href = ROOT + '?t=' + encodeURIComponent(id);
    var gh = {}; try { gh = JSON.parse(sessionStorage.getItem('adm.gh') || '{}'); } catch (e) {}
    $('#ghRepo').value = gh.repo || S.row.github_repo || ''; $('#ghBranch').value = gh.branch || 'main'; $('#ghToken').value = gh.token || '';
    // pages
    var sel = $('#pageSel'); sel.textContent = '';
    S.pages.forEach(function (p) { sel.appendChild(el('option', { value: p.path, text: p.title + (p.path ? '  (/' + p.path + ')' : '  (home)') })); });
    sel.addEventListener('change', function () { loadPage(sel.value); });
    buildBusiness(); buildTheme(); buildMenu(); renderMedia(); saveDraft();
    loadPage(new URLSearchParams(location.search).get('page') || '');
  }
  function normalise(o) {
    o = o && typeof o === 'object' ? o : {};
    ['info', 'theme', 'menu', 'sec', 'registry'].forEach(function (k) { if (!o[k] || typeof o[k] !== 'object') o[k] = {}; });
    o.version = 1; return o;
  }

  /* ---------------- preview frame ---------------- */
  function loadPage(path) {
    S.frameReady = false; S.sel = null;
    $('#pageSel').value = path;
    var f = $('#frame');
    f.src = ROOT + path + '?t=' + encodeURIComponent(S.id) + '&edit=1';
    f.onload = onFrame;
    sizeFrame();
  }
  function sizeFrame() {
    var wrap = $('#frameWrap'), stage = $('#stage'), w = S.dev;
    var avail = stage.clientWidth - 36, sc = Math.min(1, avail / w), h = Math.max(500, (stage.clientHeight - 36) / sc);
    wrap.style.width = w + 'px'; wrap.style.height = h + 'px'; wrap.style.transform = 'scale(' + sc + ')';
    wrap.style.marginBottom = (-(h * (1 - sc))) + 'px';
  }
  async function onFrame() {
    var w = $('#frame').contentWindow, fd = w.document;
    if (!w.TT) { toast('Preview could not start editing mode.'); return; }
    await w.TT.ready;
    var lnk = fd.createElement('link'); lnk.rel = 'stylesheet'; lnk.href = new URL(ROOT + 'assets/css/admin-frame.css', location.href).href; fd.head.appendChild(lnk);
    fd.addEventListener('click', frameClick, true);
    fd.addEventListener('submit', function (e) { e.preventDefault(); }, true);
    S.frameReady = true; applyFrame(); renderSections();
  }
  function previewDraft() {
    var o = clone(S.draft);
    Object.keys(o.sec).forEach(function (k) {
      var m = o.sec[k].media || {};
      Object.keys(m).forEach(function (mk) { ['d', 't', 'm', 'p'].forEach(function (v) { if (m[mk][v] && S.urls[m[mk][v]]) m[mk][v] = S.urls[m[mk][v]]; }); });
    });
    return o;
  }
  function applyFrame() { if (!S.frameReady) return; try { $('#frame').contentWindow.TT.apply(previewDraft()); } catch (e) { console.error(e); } markSel(); }
  function frameDoc() { return $('#frame').contentDocument; }

  /* ---------------- sections + history ---------------- */
  function secKeyOf(node) { var s = node.closest('[data-section]'); return s ? s.getAttribute('data-section') : null; }
  function groupState(g) { if (g === 'info' || g === 'theme' || g === 'menu') return clone(S.draft[g]); return clone(S.draft.sec[g] || null); }
  function setGroupState(g, v) { if (g === 'info' || g === 'theme' || g === 'menu') S.draft[g] = v || {}; else if (v) S.draft.sec[g] = v; else delete S.draft.sec[g]; }
  function snapshot(g) {
    var h = S.hist[g] || (S.hist[g] = { past: [], future: [] });
    h.past.push(JSON.stringify(groupState(g))); if (h.past.length > HIST_MAX) h.past.shift(); h.future = [];
  }
  function undo(g) { var h = S.hist[g]; if (!h || !h.past.length) return; h.future.push(JSON.stringify(groupState(g))); if (h.future.length > HIST_MAX) h.future.shift(); setGroupState(g, JSON.parse(h.past.pop())); after(g); toast('Undone'); }
  function redo(g) { var h = S.hist[g]; if (!h || !h.future.length) return; h.past.push(JSON.stringify(groupState(g))); setGroupState(g, JSON.parse(h.future.pop())); after(g); toast('Redone'); }
  function after(g) {
    cleanup(); saveDraft(); applyFrame(); renderSections(); updHist();
    if (g === 'info') buildBusiness(); if (g === 'theme') buildTheme(); if (g === 'menu') buildMenu();
    if (S.sel) renderEdit();
    renderMedia();
  }
  function sec(k) { return S.draft.sec[k] || (S.draft.sec[k] = {}); }
  function cleanup() {
    Object.keys(S.draft.sec).forEach(function (k) {
      var s = S.draft.sec[k];
      ['text', 'links', 'media'].forEach(function (f) { if (s[f] && !Object.keys(s[f]).length) delete s[f]; });
      if (!Object.keys(s).length) delete S.draft.sec[k];
    });
  }
  function updHist() {
    var g = S.group, h = g && S.hist[g];
    $('#undoBtn').disabled = !(h && h.past.length); $('#redoBtn').disabled = !(h && h.future.length);
    $('#histScope').textContent = g ? (labelOf(g) + ' · ' + (h ? h.past.length : 0) + '/' + HIST_MAX) : 'Select a section';
  }
  function labelOf(g) {
    if (g === 'info') return 'Business details'; if (g === 'theme') return 'Theme'; if (g === 'menu') return 'Menu';
    var s = S.frameReady && frameDoc().querySelector('[data-section="' + CSS.escape(g) + '"]'); return s ? s.getAttribute('data-label') : g;
  }
  function renderSections() {
    var ul = $('#secList'); ul.textContent = '';
    if (!S.frameReady) return;
    $$('[data-section]', frameDoc()).forEach(function (s) {
      var k = s.getAttribute('data-section'), st = S.draft.sec[k] || {}, h = S.hist[k] || { past: [], future: [] };
      var hidden = typeof st.hidden === 'boolean' ? st.hidden : s.classList.contains('sec-hidden');
      var global = k.indexOf('global.') === 0;
      var cb = el('input', { type: 'checkbox', 'aria-label': 'Show ' + s.getAttribute('data-label') });
      cb.checked = !hidden;
      cb.addEventListener('change', function () { snapshot(k); sec(k).hidden = !cb.checked; S.group = k; after(k); });
      var li = el('li', { class: (k === S.group ? 'is-sel ' : '') + (hidden ? 'is-off' : '') }, [
        el('span', { class: 'switch' }, [cb, el('span')]),
        el('button', { type: 'button', class: 'secs__name', on: { click: function () { S.group = k; updHist(); renderSections(); s.scrollIntoView({ behavior: 'smooth', block: 'start' }); } } }, [s.getAttribute('data-label'), el('small', { text: global ? 'Shown on every page' : k })]),
        el('span', { class: 'secs__h' }, [
          el('button', { type: 'button', class: 'a-btn', title: 'Undo in this section', disabled: !h.past.length, on: { click: function () { S.group = k; undo(k); } } }, ['\u21b6 ' + h.past.length]),
          el('button', { type: 'button', class: 'a-btn', title: 'Redo in this section', disabled: !h.future.length, on: { click: function () { S.group = k; redo(k); } } }, ['\u21b7 ' + h.future.length])])
      ]);
      ul.appendChild(li);
    });
  }

  /* ---------------- selecting and editing in the preview ---------------- */
  function frameClick(e) {
    var t = e.target;
    if (t.closest('[contenteditable]')) return; // typing in place
    var hit = t.closest('[data-k], [data-img], [data-video], [data-b], [data-lk]');
    var link = t.closest('a, button, summary');
    if (link || hit) { e.preventDefault(); e.stopPropagation(); }
    if (!hit) { var sk = secKeyOf(t); if (sk) { S.group = sk; updHist(); renderSections(); } return; }
    if (hit.hasAttribute('data-b')) { showTab('business'); var f = $('#biz_' + hit.getAttribute('data-b')); if (f) f.focus(); return; }
    S.sel = hit; S.group = secKeyOf(hit); updHist(); renderSections(); markSel(); renderEdit(); showTab('edit');
    if (hit.hasAttribute('data-k') && !hit.hasAttribute('data-img')) inlineEdit(hit);
  }
  function markSel() { if (!S.frameReady) return; $$('.adm-sel', frameDoc()).forEach(function (x) { x.classList.remove('adm-sel'); }); if (S.sel && S.sel.isConnected) S.sel.classList.add('adm-sel'); }
  function curText(key) { var s = S.draft.sec[secFor(key)]; return s && s.text && s.text[key]; }
  function secFor(key) { var n = S.frameReady && frameDoc().querySelector('[data-k="' + CSS.escape(key) + '"], [data-img="' + CSS.escape(key) + '"], [data-video="' + CSS.escape(key) + '"], [data-lk="' + CSS.escape(key) + '"]'); return (n && secKeyOf(n)) || key.split('.').slice(0, 2).join('.'); }
  function setText(key, val, snap) {
    var g = secFor(key); if (snap) snapshot(g); S.group = g;
    var s = sec(g); s.text = s.text || {};
    var orig = defaultText(key);
    if (val == null || val === orig) delete s.text[key]; else s.text[key] = safeText(val, 2000);
    cleanup(); saveDraft(); updHist(); renderSections();
  }
  function defaultText(key) { var n = frameDoc().querySelector('[data-k="' + CSS.escape(key) + '"]'); return n ? (n.getAttribute('data-t') || n.getAttribute('data-orig') || '') : ''; }
  function inlineEdit(node) {
    var key = node.getAttribute('data-k'), snapped = false;
    try { node.contentEditable = 'plaintext-only'; } catch (e) { node.contentEditable = 'true'; }
    if (node.contentEditable === 'inherit' || node.contentEditable === 'false') node.contentEditable = 'true';
    node.focus();
    function onInput() { if (!snapped) { snapshot(secFor(key)); snapped = true; } setText(key, node.textContent, false); var ta = $('#edText'); if (ta && ta !== d.activeElement) ta.value = node.textContent; }
    function onKey(e) { if (e.key === 'Enter' && !/^(P|BLOCKQUOTE)$/.test(node.tagName)) { e.preventDefault(); node.blur(); } if (e.key === 'Escape') node.blur(); }
    function onPaste(e) { e.preventDefault(); var t = (e.clipboardData || window.clipboardData).getData('text/plain'); frameDoc().execCommand('insertText', false, t.replace(/\s+/g, ' ')); }
    function done() { node.removeAttribute('contenteditable'); node.removeEventListener('input', onInput); node.removeEventListener('keydown', onKey); node.removeEventListener('paste', onPaste); node.removeEventListener('blur', done); applyFrame(); renderEdit(); }
    node.addEventListener('input', onInput); node.addEventListener('keydown', onKey); node.addEventListener('paste', onPaste); node.addEventListener('blur', done);
  }

  function renderEdit() {
    var box = $('#editBox'); box.textContent = '';
    var n = S.sel; if (!n || !n.isConnected) { box.appendChild(el('p', { class: 'hint', text: 'Click any text, image, video or button in the preview to edit it.' })); return; }
    var wrap = el('div', { class: 'edit' }); box.appendChild(wrap);
    var g = secFor(n.getAttribute('data-k') || n.getAttribute('data-img') || n.getAttribute('data-video') || n.getAttribute('data-lk'));
    wrap.appendChild(el('p', { class: 'path', text: 'Section: ' + labelOf(g) }));
    if (n.hasAttribute('data-k') && !n.hasAttribute('data-img')) {
      var key = n.getAttribute('data-k'), cur = curText(key);
      wrap.appendChild(el('h3', { text: 'Text' }));
      var ta = el('textarea', { id: 'edText', maxlength: '2000' }); ta.value = cur != null ? cur : defaultText(key);
      var snapped = false;
      ta.addEventListener('input', function () { if (!snapped) { snapshot(g); snapped = true; } setText(key, ta.value, false); applyFrame(); });
      ta.addEventListener('blur', function () { snapped = false; });
      wrap.appendChild(ta);
      var tok = el('p', { class: 'tokens' }, ['Insert business details: ']);
      ['business_name', 'city', 'state', 'phone', 'email'].forEach(function (t) { tok.appendChild(el('code', { tabindex: '0', role: 'button', text: '{' + t + '}', on: { click: function () { ta.value += ' {' + t + '}'; ta.dispatchEvent(new Event('input')); } } })); tok.appendChild(d.createTextNode(' ')); });
      wrap.appendChild(tok);
      wrap.appendChild(el('button', { type: 'button', class: 'a-btn', on: { click: function () { snapshot(g); setText(key, null, false); applyFrame(); renderEdit(); } } }, ['Reset to original text']));
    }
    var lk = n.closest('[data-lk]') || (n.hasAttribute('data-lk') ? n : null) || (n.parentElement && n.parentElement.closest('[data-lk]'));
    if (lk) {
      var lkey = lk.getAttribute('data-lk'), s = S.draft.sec[g] || {};
      wrap.appendChild(el('h3', { text: 'Button link' }));
      var inp = el('input', { type: 'text', maxlength: '300', placeholder: 'e.g. projects/ or https://...' });
      inp.value = (s.links && s.links[lkey]) || lk.getAttribute('data-orig-href') || '';
      var msg = el('p', { class: 'hint small', text: 'Use a page path such as contact/ or projects/, a full https:// address, tel:+91... or mailto:...' });
      inp.addEventListener('change', function () {
        var v = inp.value.trim(), ok = !v || $('#frame').contentWindow.TT.safeLink(v);
        if (!ok) { msg.textContent = 'This link is not allowed. Use https://, tel:, mailto: or a page path.'; msg.className = 'msg msg--bad'; return; }
        snapshot(g); var ss = sec(g); ss.links = ss.links || {}; if (v) ss.links[lkey] = v; else delete ss.links[lkey];
        msg.className = 'hint small'; msg.textContent = 'Saved.'; after(g);
      });
      wrap.appendChild(inp); wrap.appendChild(msg);
    }
    if (n.hasAttribute('data-img')) imageEditor(wrap, n, g);
    if (n.hasAttribute('data-video')) videoEditor(wrap, n, g);
    // other media in this section (e.g. the hero video behind its poster)
    var secEl = n.closest('[data-section]');
    var vids = secEl ? $$('[data-video]', secEl).filter(function (v) { return v !== n; }) : [];
    vids.forEach(function (v) { wrap.appendChild(el('hr')); videoEditor(wrap, v, g); });
  }

  /* ---------------- image upload with size checks ---------------- */
  var VLABEL = { d: 'Laptop and desktop', t: 'Tablet', m: 'Mobile', p: 'Mobile (tall hero)' };
  function slotNeeds(n) {
    var slot = n.getAttribute('data-slot') || 'card', need = clone(S.slots[slot] || S.slots.card);
    if (!n.querySelector('source[media*="1024"]')) delete need.d;
    if (!need.p || !(n.closest('.hero') || n.classList.contains('soon__img'))) delete need.p;
    return need;
  }
  function imageEditor(wrap, n, g) {
    var key = n.getAttribute('data-img'), need = slotNeeds(n), cur = (S.draft.sec[g] && S.draft.sec[g].media && S.draft.sec[g].media[key]) || null;
    wrap.appendChild(el('h3', { text: 'Image' }));
    var tbl = el('table', null, [el('tr', null, [el('th', { text: 'Screen' }), el('th', { text: 'Size needed' }), el('th', { text: 'Shape' })])]);
    Object.keys(need).forEach(function (v) { tbl.appendChild(el('tr', null, [el('td', { text: VLABEL[v] }), el('td', { text: need[v][0] + ' \u00d7 ' + need[v][1] + ' px' }), el('td', { text: ratioTxt(need[v][0], need[v][1]) })])); });
    wrap.appendChild(el('div', { class: 'need' }, [el('strong', { text: 'Each screen size uses its own crop' }), tbl]));
    var prev = el('div', { class: 'vprev' });
    Object.keys(need).forEach(function (v) {
      var src = cur && cur[v] ? (S.urls[cur[v]] || ROOT + cur[v]) : currentSrc(n, v);
      prev.appendChild(el('figure', null, [el('img', { src: src, alt: '' }), el('figcaption', { text: VLABEL[v] })]));
    });
    wrap.appendChild(prev);
    var alt = el('input', { type: 'text', maxlength: '180', placeholder: 'Describe the photo for screen readers and Google' });
    alt.value = (cur && cur.alt) || (n.querySelector('img') || {}).alt || '';
    alt.addEventListener('change', function () { snapshot(g); var s = sec(g); s.media = s.media || {}; s.media[key] = Object.assign({}, s.media[key] || {}, { alt: safeText(alt.value, 180) }); after(g); });
    wrap.appendChild(el('label', { text: 'Image description (alt text)' })); wrap.appendChild(alt);
    var out = el('div');
    var file = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', hidden: true });
    var drop = el('label', { class: 'drop' }, [el('strong', { text: 'Upload a new photo' }), el('br'), el('span', { class: 'hint small', text: 'JPG, PNG or WebP, up to 15 MB. One good photo is enough: we crop it for every screen size.' }), file]);
    drop.addEventListener('dragover', function (e) { e.preventDefault(); drop.classList.add('is-over'); });
    drop.addEventListener('dragleave', function () { drop.classList.remove('is-over'); });
    drop.addEventListener('drop', function (e) { e.preventDefault(); drop.classList.remove('is-over'); if (e.dataTransfer.files[0]) handleImage(e.dataTransfer.files[0], n, key, g, need, out); });
    file.addEventListener('change', function () { if (file.files[0]) handleImage(file.files[0], n, key, g, need, out); file.value = ''; });
    wrap.appendChild(drop); wrap.appendChild(out);
    if (cur && (cur.d || cur.t || cur.m)) wrap.appendChild(el('button', { type: 'button', class: 'a-btn', on: { click: function () { snapshot(g); var s = sec(g); delete s.media[key]; after(g); } } }, ['Restore original image']));
  }
  function currentSrc(n, v) {
    var s = n.querySelector(v === 'd' ? 'source[media*="1024"]' : 'source[media*="768"]');
    var base = n.ownerDocument.baseURI;
    if ((v === 'd' || v === 't') && s) return new URL(s.getAttribute('srcset'), base).href;
    var i = n.querySelector('img'); return i ? new URL(i.getAttribute('src'), base).href : '';
  }
  function loadImg(file) { return new Promise(function (res, rej) { var u = URL.createObjectURL(file), i = new Image(); i.onload = function () { res({ img: i, url: u }); }; i.onerror = function () { rej(new Error('This file could not be read as an image.')); }; i.src = u; }); }
  function quotaCheck(type, addBytes) {
    var q = quotas(), u = usage();
    if (type === 'image' && u.images + 1 > q.images) return 'Your plan includes ' + q.images + ' images and all are used. Remove unused images in the Media tab, or contact us to add more (billed extra).';
    if (type === 'video' && u.videos + 1 > q.videos) return 'Your plan includes ' + q.videos + ' videos and all are used. Contact us to add more (billed extra).';
    if (u.bytes + addBytes > q.bytes) return 'This upload would exceed your ' + fmtBytes(q.bytes) + ' storage. Contact us to add more space (billed extra).';
    return null;
  }
  async function handleImage(file, n, key, g, need, out) {
    out.textContent = '';
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { out.appendChild(msgBox('bad', 'Please upload a JPG, PNG or WebP photo.', [])); return; }
    if (file.size > 15 * 1048576) { out.appendChild(msgBox('bad', 'This photo is ' + fmtBytes(file.size) + '. Please use a photo under 15 MB.', ['Free tool: squoosh.app lets you reduce the file size in your browser.'])); return; }
    var L; try { L = await loadImg(file); } catch (e) { out.appendChild(msgBox('bad', e.message, [])); return; }
    var w = L.img.naturalWidth, h = L.img.naturalHeight, problems = [], tooSmall = [];
    Object.keys(need).forEach(function (v) {
      var nw = need[v][0], nh = need[v][1], rNeed = nw / nh, rHave = w / h;
      if (Math.abs(rHave - rNeed) / rNeed > 0.03) problems.push(VLABEL[v] + ': needs a ' + ratioTxt(nw, nh) + ' shape (' + nw + ' \u00d7 ' + nh + '), your photo is ' + ratioTxt(w, h) + ' (' + w + ' \u00d7 ' + h + ').');
      var scale = Math.max(nw / w, nh / h); if (scale > 1.05) tooSmall.push(VLABEL[v] + ': at least ' + nw + ' \u00d7 ' + nh + ' px is needed after cropping.');
    });
    if (tooSmall.length) {
      out.appendChild(msgBox(tooSmall.length && Math.max.apply(null, Object.keys(need).map(function (v) { return Math.max(need[v][0] / w, need[v][1] / h); })) > 1.6 ? 'bad' : 'warn', 'Your photo is ' + w + ' \u00d7 ' + h + ' px, which is smaller than this space needs, so it may look blurry.', tooSmall.concat(['How to fix: upload the original photo from your camera or phone instead of a WhatsApp or screenshot copy (those are compressed and small).'])));
      if (Math.max.apply(null, Object.keys(need).map(function (v) { return Math.max(need[v][0] / w, need[v][1] / h); })) > 1.6) return;
    }
    if (problems.length) out.appendChild(msgBox('warn', 'The photo shape does not match every screen size. We can crop it for you automatically below.', problems.concat(['Prefer to crop it yourself? In Canva choose "Custom size" with the sizes above, or at squoosh.app use Resize, or on a phone use the Photos app Crop tool with the ratio shown, then upload each version.'])));
    var q = quotaCheck('image', file.size * 0.6); if (q) { out.appendChild(msgBox('bad', q, [])); return; }
    // focal point crop
    var fx = el('input', { type: 'range', min: '0', max: '100', value: '50', 'aria-label': 'Move crop left or right' });
    var fy = el('input', { type: 'range', min: '0', max: '100', value: '50', 'aria-label': 'Move crop up or down' });
    var pv = el('div', { class: 'vprev' });
    var cvs = {};
    function render() {
      pv.textContent = '';
      Object.keys(need).forEach(function (v) {
        var c = d.createElement('canvas'), nw = need[v][0], nh = need[v][1];
        c.width = nw; c.height = nh; var ctx = c.getContext('2d'); ctx.imageSmoothingQuality = 'high';
        var s = Math.max(nw / w, nh / h), sw = nw / s, sh = nh / s;
        var sx = (w - sw) * (+fx.value / 100), sy = (h - sh) * (+fy.value / 100);
        ctx.drawImage(L.img, sx, sy, sw, sh, 0, 0, nw, nh); cvs[v] = c;
        var th = el('img', { alt: '' }); th.src = c.toDataURL('image/jpeg', 0.5);
        pv.appendChild(el('figure', null, [th, el('figcaption', { text: VLABEL[v] + ' ' + nw + '\u00d7' + nh })]));
      });
    }
    fx.addEventListener('input', render); fy.addEventListener('input', render); render();
    var save = el('button', { type: 'button', class: 'a-btn a-btn--pri' }, ['Use these crops']);
    save.addEventListener('click', async function () {
      save.disabled = true; save.textContent = 'Saving\u2026';
      var entry = { alt: (n.querySelector('img') || {}).alt || '' }, total = 0, base = 'content/' + S.id + '/media/' + rand();
      for (var v of Object.keys(need)) {
        var blob = await new Promise(function (r) { cvs[v].toBlob(r, 'image/webp', 0.82); });
        if (!blob) blob = await new Promise(function (r) { cvs[v].toBlob(r, 'image/jpeg', 0.85); });
        var path = base + '-' + v + (blob.type === 'image/webp' ? '.webp' : '.jpg');
        await blobPut(path, blob); S.blobs[path] = blob; S.urls[path] = URL.createObjectURL(blob); total += blob.size;
        S.draft.registry[path] = { type: v === Object.keys(need)[0] ? 'image' : 'image-variant', bytes: blob.size, w: need[v][0], h: need[v][1], pending: true, key: key };
        entry[v] = path;
      }
      var qq = quotaCheck('image', 0); if (qq && usage().bytes > quotas().bytes) { toast(qq); }
      snapshot(g); var s = sec(g); s.media = s.media || {}; s.media[key] = entry;
      URL.revokeObjectURL(L.url); after(g); toast('Image updated (' + fmtBytes(total) + ')');
    });
    out.appendChild(el('div', { class: 'crop' }, [el('strong', { text: 'Adjust the crop' }), el('label', { text: 'Left / right' }), fx, el('label', { text: 'Up / down' }), fy, pv, save]));
  }
  function msgBox(kind, title, items) { return el('div', { class: 'msg msg--' + kind }, [el('strong', { text: title }), items.length ? el('ul', null, items.map(function (t) { return el('li', { text: t }); })) : null]); }

  /* ---------------- video upload ---------------- */
  var VNEED = { d: [1280, 720, 'Laptop and tablet (landscape 16:9)'], m: [720, 1280, 'Mobile (portrait 9:16)'] };
  function videoEditor(wrap, n, g) {
    var key = n.getAttribute('data-video'), cur = (S.draft.sec[g] && S.draft.sec[g].media && S.draft.sec[g].media[key]) || {};
    var isHero = !!n.closest('.hero');
    wrap.appendChild(el('h3', { text: isHero ? 'Background video (silent loop)' : 'Video' }));
    wrap.appendChild(el('p', { class: 'hint small', text: isHero ? 'Keep it 6 to 10 seconds, no sound, under 4 MB per file for fast mobile loading.' : 'Up to 60 seconds and 25 MB per file works best.' }));
    Object.keys(VNEED).forEach(function (v) {
      var out = el('div'), f = el('input', { type: 'file', accept: 'video/mp4,video/webm', hidden: true });
      var lab = el('label', { class: 'drop' }, [el('strong', { text: VNEED[v][2] }), el('br'), el('span', { class: 'hint small', text: VNEED[v][0] + ' \u00d7 ' + VNEED[v][1] + ' px, MP4 (H.264)' + (cur[v] ? ' \u00b7 custom video set' : '') }), f]);
      f.addEventListener('change', function () { if (f.files[0]) handleVideo(f.files[0], v, key, g, out, isHero); f.value = ''; });
      wrap.appendChild(lab); wrap.appendChild(out);
    });
    if (n.hasAttribute('data-reel')) {
      var yt = el('input', { type: 'text', maxlength: '80', placeholder: 'YouTube link or 11-character video id' }); yt.value = cur.youtube || '';
      var ym = el('p', { class: 'hint small', text: 'Optional: show a YouTube video instead of an uploaded one. Leave blank to use the uploaded video.' });
      yt.addEventListener('change', function () {
        var m = /(?:v=|youtu\.be\/|embed\/|shorts\/)?([\w-]{11})(?:\b|$)/.exec(yt.value.trim()), id = yt.value.trim() ? (m && m[1]) : '';
        if (yt.value.trim() && !id) { ym.className = 'msg msg--bad'; ym.textContent = 'That does not look like a YouTube link.'; return; }
        snapshot(g); var s = sec(g); s.media = s.media || {}; s.media[key] = Object.assign({}, s.media[key] || {}, { youtube: id || '' }); after(g);
      });
      wrap.appendChild(el('label', { text: 'YouTube video' })); wrap.appendChild(yt); wrap.appendChild(ym);
    }
    if (cur.d || cur.m || cur.youtube) wrap.appendChild(el('button', { type: 'button', class: 'a-btn', on: { click: function () { snapshot(g); delete sec(g).media[key]; after(g); } } }, ['Restore original video']));
  }
  function readVideo(file) { return new Promise(function (res, rej) { var v = d.createElement('video'), u = URL.createObjectURL(file); v.preload = 'metadata'; v.muted = true; v.onloadedmetadata = function () { res({ w: v.videoWidth, h: v.videoHeight, dur: v.duration, url: u }); }; v.onerror = function () { rej(new Error('This video could not be read. Please use an MP4 (H.264) file.')); }; v.src = u; }); }
  async function handleVideo(file, v, key, g, out, isHero) {
    out.textContent = '';
    if (!/^video\/(mp4|webm)$/.test(file.type)) { out.appendChild(msgBox('bad', 'Please upload an MP4 or WebM video.', [])); return; }
    var maxMB = isHero ? 8 : 25;
    var info; try { info = await readVideo(file); } catch (e) { out.appendChild(msgBox('bad', e.message, [])); return; }
    var nw = VNEED[v][0], nh = VNEED[v][1], issues = [];
    if (Math.abs(info.w / info.h - nw / nh) > 0.03) issues.push('Shape: this space needs ' + ratioTxt(nw, nh) + ' (' + nw + ' \u00d7 ' + nh + '); your video is ' + info.w + ' \u00d7 ' + info.h + '.');
    if (info.w < nw * 0.95 || info.h < nh * 0.95) issues.push('Size: at least ' + nw + ' \u00d7 ' + nh + ' px is needed; your video is ' + info.w + ' \u00d7 ' + info.h + '.');
    if (file.size > maxMB * 1048576) issues.push('File size: ' + fmtBytes(file.size) + ' is above the ' + maxMB + ' MB limit for this space.');
    if (isHero && info.dur > 15) issues.push('Length: background videos should be 6 to 10 seconds; yours is ' + Math.round(info.dur) + ' seconds.');
    if (issues.length) {
      out.appendChild(msgBox('bad', 'This video needs a quick fix before it can be used.', issues.concat([
        'Easiest fix: open the free HandBrake app, choose the "Fast 720p30" preset, set Dimensions to ' + nw + ' \u00d7 ' + nh + ' with cropping set to Automatic, untick audio for background videos, and save as MP4.',
        'On a phone: use CapCut or InShot, choose the ' + ratioTxt(nw, nh) + ' canvas, trim to the right length and export at 720p.',
        'Advanced (ffmpeg): ffmpeg -i input.mp4 -vf "scale=' + nw + ':' + nh + ':force_original_aspect_ratio=increase,crop=' + nw + ':' + nh + '" -c:v libx264 -crf 26 -preset slow ' + (isHero ? '-an -t 10 ' : '') + '-movflags +faststart output.mp4'])));
      URL.revokeObjectURL(info.url); return;
    }
    var q = quotaCheck('video', file.size); if (q) { out.appendChild(msgBox('bad', q, [])); return; }
    var path = 'content/' + S.id + '/media/' + rand() + '-' + v + (file.type === 'video/webm' ? '.webm' : '.mp4');
    await blobPut(path, file); S.blobs[path] = file; S.urls[path] = info.url;
    S.draft.registry[path] = { type: 'video', bytes: file.size, w: info.w, h: info.h, pending: true, key: key };
    snapshot(g); var s = sec(g); s.media = s.media || {}; s.media[key] = Object.assign({}, s.media[key] || {}); s.media[key][v] = path;
    after(g); toast('Video added');
  }

  /* ---------------- quota + media list ---------------- */
  function quotas() {
    var r = S.row;
    return { images: +r.quota_images || C.quotas.images, videos: +r.quota_videos || C.quotas.videos, bytes: (+r.quota_mb ? +r.quota_mb * 1048576 : C.quotas.bytes) };
  }
  function usedPaths() {
    var used = {};
    Object.keys(S.draft.sec).forEach(function (k) { var m = S.draft.sec[k].media || {}; Object.keys(m).forEach(function (mk) { ['d', 't', 'm', 'p'].forEach(function (v) { if (m[mk][v]) used[m[mk][v]] = 1; }); }); });
    return used;
  }
  function usage() {
    var u = { images: 0, videos: 0, bytes: 0 };
    Object.keys(S.draft.registry).forEach(function (p) { var r = S.draft.registry[p]; u.bytes += r.bytes || 0; if (r.type === 'image') u.images++; if (r.type === 'video') u.videos++; });
    return u;
  }
  function meter(label, val, max, fmt) {
    var pct = Math.min(100, Math.round(val / max * 100));
    var m = el('div', { class: 'meter' + (pct >= 100 ? ' is-full' : pct >= 80 ? ' is-high' : '') }, [el('b', { text: label + ': ' + (fmt ? fmt(val) : val) + ' of ' + (fmt ? fmt(max) : max) }), el('div', { class: 'meter__bar' }, [el('i')])]);
    m.querySelector('i').style.width = pct + '%'; return m;
  }
  function renderMedia() {
    var q = quotas(), u = usage(), box = $('#quota'); box.textContent = '';
    box.appendChild(meter('Images', u.images, q.images)); box.appendChild(meter('Videos', u.videos, q.videos)); box.appendChild(meter('Storage', u.bytes, q.bytes, fmtBytes));
    box.appendChild(el('p', { class: 'hint small', text: 'The built-in demo photos do not count. Extra images, videos or storage beyond your plan are billed separately.' }));
    var used = usedPaths(), ul = $('#mediaList'); ul.textContent = '';
    Object.keys(S.draft.registry).forEach(function (p) {
      var r = S.draft.registry[p]; if (r.type === 'image-variant') return;
      var src = S.urls[p] || ROOT + p, isV = r.type === 'video';
      var rm = el('button', { type: 'button', class: 'a-btn', text: used[p] ? 'In use' : 'Remove', disabled: !!used[p] });
      rm.addEventListener('click', async function () {
        var base = p.replace(/-[dtmp]\.(webp|jpg|mp4|webm)$/, '');
        Object.keys(S.draft.registry).forEach(function (x) { if (x.indexOf(base) === 0 && !used[x]) { delete S.draft.registry[x]; blobDel(x); } });
        saveDraft(); renderMedia(); toast('Removed. It will be deleted from the server on the next publish.');
      });
      ul.appendChild(el('li', null, [isV ? el('video', { src: src, muted: true }) : el('img', { src: src, alt: '' }), el('span', null, [el('strong', { text: (isV ? 'Video ' : 'Image ') + (r.w || '') + '\u00d7' + (r.h || '') }), el('br'), (r.pending ? 'Not published yet \u00b7 ' : '') + fmtBytes(r.bytes || 0)]), rm]));
    });
    if (!ul.children.length) ul.appendChild(el('li', null, [el('span'), el('span', { class: 'hint', text: 'No uploads yet. Click a photo in the preview to replace it.' })]));
  }

  /* ---------------- business details ---------------- */
  var BIZ = [['business_name', 'Business name'], ['tagline', 'Tagline'], ['designer_name', 'Lead designer name'], ['phone', 'Phone (with +91)'], ['whatsapp', 'WhatsApp number'], ['email', 'Email'], ['address', 'Full address'], ['city', 'City'], ['state', 'State'], ['pincode', 'PIN code'], ['areas', 'Areas served (comma separated)'], ['hours', 'Working hours'], ['google_maps_url', 'Google Maps link'], ['map_query', 'Map search text (name and address)'], ['facebook', 'Facebook page'], ['instagram', 'Instagram'], ['youtube', 'YouTube channel'], ['pinterest', 'Pinterest'], ['linkedin', 'LinkedIn'], ['showreel_youtube', 'Showreel YouTube id (optional)'], ['price_1bhk', '1 BHK starting price'], ['price_2bhk', '2 BHK starting price'], ['price_3bhk', '3 BHK starting price'], ['stat_projects', 'Projects completed (real number)'], ['stat_years', 'Years in practice'], ['stat_cities', 'Cities served']];
  var VALID = {
    phone: /^\+?[\d ()-]{8,18}$/, whatsapp: /^\+?[\d ()-]{8,18}$/, email: /^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/i, pincode: /^\d{6}$/,
    google_maps_url: /^https:\/\/(www\.)?(google\.[a-z.]+\/maps|maps\.app\.goo\.gl|goo\.gl\/maps)/i,
    facebook: /^https:\/\/([\w-]+\.)?(facebook\.com|fb\.com)\//i, instagram: /^https:\/\/(www\.)?instagram\.com\//i, youtube: /^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i, pinterest: /^https:\/\/([\w-]+\.)?(pinterest\.[a-z.]+|pin\.it)\//i, linkedin: /^https:\/\/([\w-]+\.)?linkedin\.com\//i,
    showreel_youtube: /^[\w-]{11}$/, stat_projects: /^\d[\d,]*\+?$/, stat_years: /^\d[\d,]*\+?$/, stat_cities: /^\d[\d,]*\+?$/
  };
  function buildBusiness() {
    var f = $('#bizForm'); f.textContent = '';
    BIZ.forEach(function (b) {
      var k = b[0], inp = el(k === 'areas' || k === 'address' ? 'textarea' : 'input', { id: 'biz_' + k, maxlength: '300', rows: '2' });
      inp.value = S.draft.info[k] != null ? S.draft.info[k] : (S.row[k] || '');
      var note = el('span', { class: 'src', text: S.draft.info[k] != null ? 'Changed here (Excel: ' + (S.row[k] || 'blank') + ')' : 'From Excel' });
      var snapped = false;
      inp.addEventListener('input', function () {
        var v = safeText(inp.value, 300).trim();
        if (v && VALID[k] && !VALID[k].test(v)) { inp.setAttribute('aria-invalid', 'true'); note.textContent = 'Please check this value.'; return; }
        inp.removeAttribute('aria-invalid');
        if (!snapped) { snapshot('info'); snapped = true; S.group = 'info'; updHist(); }
        if (v === (S.row[k] || '')) delete S.draft.info[k]; else S.draft.info[k] = v;
        note.textContent = S.draft.info[k] != null ? 'Changed here' : 'From Excel';
        saveDraft(); applyFrame();
      });
      inp.addEventListener('blur', function () { snapped = false; updHist(); });
      f.appendChild(el('label', { for: 'biz_' + k, text: b[1] })); f.appendChild(inp); f.appendChild(note);
    });
  }

  /* ---------------- theme ---------------- */
  var TV = [['accent', 'Accent (buttons, highlights)'], ['accent_ink', 'Text on accent'], ['bg', 'Page background'], ['surface', 'Cards'], ['tint', 'Soft section background'], ['ink', 'Main text'], ['muted', 'Secondary text'], ['dark', 'Dark sections'], ['dark_ink', 'Text on dark'], ['brass', 'Metallic accent']];
  function themeNow() { var p = S.themes[S.draft.theme.preset || S.row.theme_preset] || S.themes['Terracotta Ivory'] || {}; return Object.assign({}, p, S.draft.theme); }
  function buildTheme() {
    var f = $('#themeForm'); f.textContent = ''; var t = themeNow();
    var ps = el('select', { id: 'thPreset' });
    Object.keys(S.themes).forEach(function (n) { var o = el('option', { value: n, text: n }); if (n === (S.draft.theme.preset || S.row.theme_preset)) o.selected = true; ps.appendChild(o); });
    ps.addEventListener('change', function () { snapshot('theme'); S.group = 'theme'; S.draft.theme = { preset: ps.value }; after('theme'); });
    f.appendChild(el('label', { for: 'thPreset', text: 'Colour preset' })); f.appendChild(ps);
    var grid = el('div', { class: 'row2' }); f.appendChild(grid);
    TV.forEach(function (v) {
      var inp = el('input', { type: 'color', id: 'th_' + v[0] }); inp.value = /^#[0-9a-f]{6}$/i.test(t[v[0]] || '') ? t[v[0]] : '#000000';
      inp.addEventListener('change', function () { snapshot('theme'); S.group = 'theme'; S.draft.theme[v[0]] = inp.value; after('theme'); });
      grid.appendChild(el('div', null, [el('label', { for: 'th_' + v[0], text: v[1] }), inp]));
    });
    ['font_heading', 'font_body'].forEach(function (k) {
      var s = el('select', { id: 'th_' + k });
      Object.keys(C.fonts).forEach(function (n) { var o = el('option', { value: n, text: n }); if (n === t[k]) o.selected = true; s.appendChild(o); });
      s.addEventListener('change', function () { snapshot('theme'); S.group = 'theme'; S.draft.theme[k] = s.value; after('theme'); });
      f.appendChild(el('label', { for: 'th_' + k, text: k === 'font_heading' ? 'Heading font' : 'Body font' })); f.appendChild(s);
    });
    f.appendChild(el('button', { type: 'button', class: 'a-btn', on: { click: function () { snapshot('theme'); S.draft.theme = {}; after('theme'); } } }, ['Reset to Excel theme']));
    contrast(t);
  }
  function lum(hex) { var c = hex.replace('#', ''); if (c.length === 3) c = c.split('').map(function (x) { return x + x; }).join(''); var rgb = [0, 2, 4].map(function (i) { var v = parseInt(c.substr(i, 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]; }
  function ratio(a, b) { try { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); } catch (e) { return 21; } }
  function contrast(t) {
    var box = $('#contrast'); box.textContent = '';
    [['ink', 'bg', 'Main text on page'], ['muted', 'bg', 'Secondary text on page'], ['accent_ink', 'accent', 'Button text'], ['dark_ink', 'dark', 'Text on dark sections'], ['accent', 'bg', 'Accent text on page']].forEach(function (p) {
      var r = ratio(t[p[0]] || '#000', t[p[1]] || '#fff'), ok = r >= 4.5;
      box.appendChild(el('p', { class: ok ? 'ok' : 'bad', text: (ok ? '\u2713 ' : '\u26a0 ') + p[2] + ': contrast ' + r.toFixed(1) + ':1' + (ok ? '' : ' (aim for 4.5:1 or more so everyone can read it)') }));
    });
  }

  /* ---------------- menu visibility (owner) ---------------- */
  function buildMenu() {
    var ul = $('#menuTree'); ul.textContent = '';
    var tree = {};
    S.pages.forEach(function (p) {
      if (!p.path || /^(privacy-policy|terms-and-conditions|cookie-policy|disclaimer|refund-and-return-policy|sitemap|contact)\//.test(p.path)) return;
      var parts = p.key.split('/'), node = tree;
      parts.forEach(function (part, i) { var k = parts.slice(0, i + 1).join('/'); node[k] = node[k] || { title: null, kids: {} }; if (i === parts.length - 1) node[k].title = p.title; node = node[k].kids; });
    });
    var vis = $('#frame').contentWindow && $('#frame').contentWindow.TT ? null : null;
    function render(nodes, parent) {
      Object.keys(nodes).forEach(function (k) {
        var n = nodes[k], cb = el('input', { type: 'checkbox' });
        cb.checked = isVisible(k);
        cb.addEventListener('change', function () { snapshot('menu'); S.group = 'menu'; S.draft.menu[k] = cb.checked; Object.keys(S.draft.menu).forEach(function (x) { if (x.indexOf(k + '/') === 0) delete S.draft.menu[x]; }); after('menu'); });
        var li = el('li', null, [el('label', null, [cb, n.title || k])]);
        if (Object.keys(n.kids).length) { var sub = el('ul'); li.appendChild(sub); render(n.kids, sub); }
        parent.appendChild(li);
      });
    }
    render(tree, ul);
    $('#menuAll').onclick = function () { snapshot('menu'); S.draft.menu = {}; Object.keys(tree).forEach(function (k) { S.draft.menu[k] = true; }); after('menu'); };
    $('#menuNone').onclick = function () { snapshot('menu'); S.draft.menu = {}; Object.keys(tree).forEach(function (k) { S.draft.menu[k] = false; }); after('menu'); };
    $('#menuReset').onclick = function () { snapshot('menu'); S.draft.menu = {}; after('menu'); };
  }
  function isVisible(key) {
    var m = S.draft.menu, parts = key.split('/');
    for (var i = parts.length; i > 0; i--) { var a = parts.slice(0, i).join('/'); if (Object.prototype.hasOwnProperty.call(m, a)) return !!m[a]; }
    var list = String(S.row.visible_pages || 'all').toLowerCase().split(/[,;\n]+/).map(function (s) { return s.trim(); }).filter(Boolean);
    var anc = []; for (var j = parts.length; j > 0; j--) anc.push(parts.slice(0, j).join('/'));
    if (anc.some(function (a) { return list.indexOf('-' + a) >= 0; })) return false;
    if (!list.length || list.indexOf('all') >= 0) return true;
    return anc.some(function (a) { return list.indexOf(a) >= 0; }) || list.some(function (l) { return l.indexOf(key + '/') === 0; });
  }

  /* ---------------- publish ---------------- */
  function log(t, cls) { $('#pubLog').appendChild(el('li', { class: cls || '', text: t })); }
  function b64(buf) { var s = '', u = new Uint8Array(buf), CH = 0x8000; for (var i = 0; i < u.length; i += CH) s += String.fromCharCode.apply(null, u.subarray(i, i + CH)); return btoa(s); }
  async function gh(method, path, body) {
    var repo = $('#ghRepo').value.trim(), token = $('#ghToken').value.trim();
    var r = await fetch('https://api.github.com/repos/' + repo + '/contents/' + path.split('/').map(encodeURIComponent).join('/') + (method === 'GET' ? '?ref=' + encodeURIComponent($('#ghBranch').value.trim() || 'main') : ''), {
      method: method, headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, body: body ? JSON.stringify(body) : undefined });
    if (method === 'GET' && r.status === 404) return null;
    if (!r.ok) { var j = {}; try { j = await r.json(); } catch (e) {} throw new Error((j.message || 'GitHub error') + ' (' + r.status + ')'); }
    return r.json();
  }
  async function publish() {
    showTab('publish'); $('#pubLog').textContent = '';
    var repo = $('#ghRepo').value.trim(), token = $('#ghToken').value.trim(), branch = $('#ghBranch').value.trim() || 'main';
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || !token) { log('Enter the repository (owner/name) and a GitHub access token first, or use "Download changes" and send the file to your web designer.', 'bad'); return; }
    sessionStorage.setItem('adm.gh', JSON.stringify({ repo: repo, branch: branch, token: token }));
    var btns = [$('#publishBtn'), $('#publishBtn2')]; btns.forEach(function (b) { b.disabled = true; });
    try {
      var used = usedPaths();
      var pending = Object.keys(S.draft.registry).filter(function (p) { return S.draft.registry[p].pending && used[p]; });
      for (var i = 0; i < pending.length; i++) {
        var p = pending[i], blob = S.blobs[p] || await blobGet(p);
        if (!blob) { log('Missing local file for ' + p + ', skipped.', 'bad'); continue; }
        log('Uploading ' + (i + 1) + ' of ' + pending.length + ' (' + fmtBytes(blob.size) + ')\u2026');
        var ex = await gh('GET', p);
        await gh('PUT', p, { message: 'Upload media for ' + S.id, content: b64(await blob.arrayBuffer()), branch: branch, sha: ex ? ex.sha : undefined });
        S.draft.registry[p].pending = false;
      }
      // drop pending uploads that are no longer used anywhere
      Object.keys(S.draft.registry).forEach(function (p) { if (S.draft.registry[p].pending && !used[p]) { delete S.draft.registry[p]; blobDel(p); } });
      cleanup();
      var out = clone(S.draft); out.published = new Date().toISOString(); out.updated = out.published;
      var path = 'content/' + S.id + '.json', cur = await gh('GET', path);
      log('Saving page content\u2026');
      await gh('PUT', path, { message: 'Publish site changes for ' + S.id, content: b64(new TextEncoder().encode(JSON.stringify(out, null, 1)).buffer), branch: branch, sha: cur ? cur.sha : undefined });
      // remove media that was deleted in the Media tab
      var oldReg = (S.published && S.published.registry) || {};
      for (var op in oldReg) { if (!S.draft.registry[op] && op.indexOf('content/' + S.id + '/') === 0) { var x = await gh('GET', op); if (x) { await gh('DELETE', op, { message: 'Remove unused media', sha: x.sha, branch: branch }); log('Removed unused file.'); } } }
      S.published = clone(out); S.draft = clone(out); saveDraft();
      log('Published. Your live website updates in about one minute.', 'ok'); toast('Published');
    } catch (e) { log('Publishing stopped: ' + e.message + '. Your changes are still saved in this browser.', 'bad'); }
    btns.forEach(function (b) { b.disabled = false; }); renderMedia();
  }
  function exportDraft() {
    var blob = new Blob([JSON.stringify(S.draft, null, 1)], { type: 'application/json' });
    var a = el('a', { href: URL.createObjectURL(blob), download: S.id + '.json' }); d.body.appendChild(a); a.click(); a.remove();
    var pend = Object.keys(S.draft.registry).filter(function (p) { return S.draft.registry[p].pending; }).length;
    if (pend) toast('Note: ' + pend + ' uploaded files are only in this browser. Use Publish to upload them.');
  }
  async function importDraft(file) {
    try {
      var j = JSON.parse(await file.text());
      if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('Not a changes file');
      ['info', 'theme', 'menu', 'sec', 'registry'].forEach(function (k) { if (j[k] && typeof j[k] !== 'object') throw new Error('Unexpected ' + k); });
      S.draft = normalise(j); S.hist = {}; saveDraft(); applyFrame(); buildBusiness(); buildTheme(); buildMenu(); renderSections(); renderMedia(); toast('Changes imported');
    } catch (e) { toast('Could not import: ' + e.message); }
  }

  /* ---------------- tabs ---------------- */
  function showTab(name) {
    $$('.tabs [role=tab]').forEach(function (t) { t.setAttribute('aria-selected', String(t.getAttribute('data-tab') === name)); });
    $$('.panel').forEach(function (p) { p.hidden = p.getAttribute('data-panel') !== name; });
    if (name === 'menu' && S.role !== 'owner') showTab('sections');
  }

  /* ---------------- boot ---------------- */
  function boot() {
    if (!window.XLSXLite || !XLSXLite.supported) { d.body.textContent = 'Please use a recent version of Chrome, Edge, Safari or Firefox to edit your website.'; return; }
    if (window.top !== window.self) { d.body.textContent = ''; return; }
    $('#loginForm').addEventListener('submit', login);
    $('#hMake').addEventListener('click', async function () { var t = $('#hTenant').value.trim().toLowerCase(), p = $('#hPass').value; if (!t || p.length < 8) { $('#hOut').textContent = 'Enter a website id and a password of at least 8 characters.'; return; } $('#hOut').textContent = await sha256(t + ':' + p); });
    $$('.tabs [role=tab]').forEach(function (t) { t.addEventListener('click', function () { showTab(t.getAttribute('data-tab')); }); });
    $$('.seg button').forEach(function (b) { b.addEventListener('click', function () { $$('.seg button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); S.dev = +b.getAttribute('data-dev'); sizeFrame(); }); });
    window.addEventListener('resize', sizeFrame);
    $('#undoBtn').addEventListener('click', function () { if (S.group) undo(S.group); });
    $('#redoBtn').addEventListener('click', function () { if (S.group) redo(S.group); });
    $('#publishBtn').addEventListener('click', publish); $('#publishBtn2').addEventListener('click', publish);
    $('#exportBtn').addEventListener('click', exportDraft);
    $('#importFile').addEventListener('change', function (e) { if (e.target.files[0]) importDraft(e.target.files[0]); e.target.value = ''; });
    $('#discardBtn').addEventListener('click', function () { if (!window.confirm('Discard all unpublished changes?')) return; S.draft = clone(S.published); S.hist = {}; saveDraft(); applyFrame(); buildBusiness(); buildTheme(); buildMenu(); renderSections(); renderMedia(); });
    $('#logoutBtn').addEventListener('click', logout);
    d.addEventListener('keydown', function (e) { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && S.group && !/INPUT|TEXTAREA/.test(d.activeElement.tagName)) { e.preventDefault(); e.shiftKey ? redo(S.group) : undo(S.group); } });
    var q = new URLSearchParams(location.search).get('t'); if (q && ID_RE.test(q)) $('#lgTenant').value = q;
    var sess = null; try { sess = JSON.parse(sessionStorage.getItem('adm.sess') || 'null'); } catch (e) {}
    if (sess && ID_RE.test(sess.id) && Date.now() - sess.t < 8 * 3600e3) { start(sess.id, sess.role).catch(function (e) { $('#login').hidden = false; $('#loginErr').textContent = e.message; }); }
    else $('#login').hidden = false;
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', boot); else boot();
})();
