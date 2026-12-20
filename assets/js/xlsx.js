/* Minimal, dependency-free .xlsx reader (reads text and numbers from every sheet).
   Uses the browser's built-in DecompressionStream, so no library is needed.
   window.XLSXLite.read(arrayBuffer) -> Promise<{ SheetName: [ {header: value, ...}, ... ] }> */
(function () {
  'use strict';
  function u16(v, o) { return v.getUint16(o, true); }
  function u32(v, o) { return v.getUint32(o, true); }
  async function inflate(bytes) {
    var ds = new DecompressionStream('deflate-raw');
    var stream = new Blob([bytes]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  async function unzip(buf) {
    var v = new DataView(buf), u8 = new Uint8Array(buf), eocd = -1;
    for (var i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) { if (u32(v, i) === 0x06054b50) { eocd = i; break; } }
    if (eocd < 0) throw new Error('Not a zip file');
    var n = u16(v, eocd + 10), off = u32(v, eocd + 16), files = {}, dec = new TextDecoder();
    for (var k = 0; k < n; k++) {
      if (u32(v, off) !== 0x02014b50) throw new Error('Bad zip directory');
      var method = u16(v, off + 10), csize = u32(v, off + 20), nlen = u16(v, off + 28), elen = u16(v, off + 30), clen = u16(v, off + 32), lho = u32(v, off + 42);
      var name = dec.decode(u8.subarray(off + 46, off + 46 + nlen));
      var start = lho + 30 + u16(v, lho + 26) + u16(v, lho + 28);
      files[name] = { method: method, data: u8.subarray(start, start + csize) };
      off += 46 + nlen + elen + clen;
    }
    return {
      text: async function (name) {
        var f = files[name]; if (!f) return null;
        var raw = f.method === 8 ? await inflate(f.data) : f.data;
        return dec.decode(raw);
      }
    };
  }
  function xml(s) { return new DOMParser().parseFromString(s, 'application/xml'); }
  function byTag(node, tag) { return node.getElementsByTagNameNS('*', tag); }
  function colIndex(ref) { var m = /^([A-Z]+)/.exec(ref || ''), n = 0; if (!m) return -1; for (var i = 0; i < m[1].length; i++) n = n * 26 + (m[1].charCodeAt(i) - 64); return n - 1; }
  function textOf(el) { var out = ''; var ts = byTag(el, 't'); for (var i = 0; i < ts.length; i++) out += ts[i].textContent; return out; }
  async function read(buf) {
    var z = await unzip(buf);
    var wb = xml(await z.text('xl/workbook.xml'));
    var rels = xml(await z.text('xl/_rels/workbook.xml.rels'));
    var relMap = {}, rs = byTag(rels, 'Relationship');
    for (var i = 0; i < rs.length; i++) relMap[rs[i].getAttribute('Id')] = rs[i].getAttribute('Target');
    var ss = [], sst = await z.text('xl/sharedStrings.xml');
    if (sst) { var si = byTag(xml(sst), 'si'); for (var j = 0; j < si.length; j++) ss.push(textOf(si[j])); }
    var out = {}, sheets = byTag(wb, 'sheet');
    for (var s = 0; s < sheets.length; s++) {
      var rid = sheets[s].getAttribute('r:id') || sheets[s].getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
      var target = (relMap[rid] || '').replace(/^\/?xl\//, '').replace(/^\//, '');
      var doc = xml(await z.text('xl/' + target) || '<x/>');
      var rows = [], rEls = byTag(doc, 'row');
      for (var r = 0; r < rEls.length; r++) {
        var row = [], cells = byTag(rEls[r], 'c');
        for (var c = 0; c < cells.length; c++) {
          var cell = cells[c], t = cell.getAttribute('t'), idx = colIndex(cell.getAttribute('r')), vEl = byTag(cell, 'v')[0], val = '';
          if (t === 's') val = ss[+(vEl ? vEl.textContent : 0)] || '';
          else if (t === 'inlineStr') val = textOf(cell);
          else if (t === 'b') val = vEl && vEl.textContent === '1' ? 'TRUE' : 'FALSE';
          else val = vEl ? vEl.textContent : '';
          if (idx < 0) idx = row.length;
          row[idx] = String(val);
        }
        rows.push(row);
      }
      var head = (rows.shift() || []).map(function (x) { return String(x || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''); });
      out[sheets[s].getAttribute('name')] = rows.filter(function (r) { return r.some(function (x) { return x && String(x).trim(); }); }).map(function (r) {
        var o = {}; head.forEach(function (h, i) { if (h) o[h] = r[i] == null ? '' : String(r[i]).trim(); }); return o;
      });
    }
    return out;
  }
  window.XLSXLite = { read: read, supported: typeof DecompressionStream === 'function' };
})();
