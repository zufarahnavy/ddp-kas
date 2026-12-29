/* ============================================================================
 * gas-sim.js — Simulator layanan Google Apps Script (untuk UJI di Node & MODE DEMO di peramban)
 * Meniru perilaku penting: konversi angka/tanggal oleh Sheets (kolom non-teks),
 * batas CacheService 100 KB/nilai, Script Properties 9 KB/nilai, LockService tidak reentrant.
 * Menghitung getValues/setValues agar anggaran turbo2 bisa diukur.
 * ========================================================================== */
(function (root, buat) { if (typeof module === 'object' && module.exports) module.exports = buat(); else root.GasSim = buat(); })(this, function () {
  'use strict';
  /* ---------- SHA-256 / HMAC murni (sinkron) ---------- */
  var K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
  function sha256(bytes) {
    var h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19], l = bytes.length, bl = ((l + 9 + 63) >> 6) << 6, m = new Uint8Array(bl), w = new Array(64);
    m.set(bytes); m[l] = 0x80; var bits = l * 8; m[bl - 4] = (bits >>> 24) & 255; m[bl - 3] = (bits >>> 16) & 255; m[bl - 2] = (bits >>> 8) & 255; m[bl - 1] = bits & 255; m[bl - 5] = Math.floor(bits / 4294967296) & 255;
    for (var o = 0; o < bl; o += 64) {
      for (var i = 0; i < 16; i++) w[i] = (m[o + i * 4] << 24) | (m[o + i * 4 + 1] << 16) | (m[o + i * 4 + 2] << 8) | m[o + i * 4 + 3];
      for (i = 16; i < 64; i++) { var a0 = w[i - 15], a1 = w[i - 2]; var s0 = ((a0 >>> 7) | (a0 << 25)) ^ ((a0 >>> 18) | (a0 << 14)) ^ (a0 >>> 3), s1 = ((a1 >>> 17) | (a1 << 15)) ^ ((a1 >>> 19) | (a1 << 13)) ^ (a1 >>> 10); w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0; }
      var a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
      for (i = 0; i < 64; i++) {
        var S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7)), ch = (e & f) ^ (~e & g), t1 = (hh + S1 + ch + K[i] + w[i]) | 0;
        var S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10)), mj = (a & b) ^ (a & c) ^ (b & c), t2 = (S0 + mj) | 0;
        hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      h[0] = (h[0] + a) | 0; h[1] = (h[1] + b) | 0; h[2] = (h[2] + c) | 0; h[3] = (h[3] + d) | 0; h[4] = (h[4] + e) | 0; h[5] = (h[5] + f) | 0; h[6] = (h[6] + g) | 0; h[7] = (h[7] + hh) | 0;
    }
    var out = new Uint8Array(32); for (i = 0; i < 8; i++) { out[i * 4] = h[i] >>> 24; out[i * 4 + 1] = (h[i] >>> 16) & 255; out[i * 4 + 2] = (h[i] >>> 8) & 255; out[i * 4 + 3] = h[i] & 255; } return out;
  }
  function hmac(key, msg) {
    if (key.length > 64) key = sha256(key); var k = new Uint8Array(64); k.set(key); var ip = new Uint8Array(64 + msg.length), op = new Uint8Array(96);
    for (var i = 0; i < 64; i++) { ip[i] = k[i] ^ 0x36; op[i] = k[i] ^ 0x5c; } ip.set(msg, 64); op.set(sha256(ip), 64); return sha256(op);
  }
  var enc = new TextEncoder(), dec = new TextDecoder();
  function keBytes(v) { if (typeof v === 'string') return enc.encode(v); if (v instanceof Uint8Array) return v; return new Uint8Array(v.map(function (b) { return b & 255; })); }
  function bertanda(u8) { return Array.prototype.map.call(u8, function (b) { return b > 127 ? b - 256 : b; }); }
  var B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  function b64(bytes) { var s = '', i; for (i = 0; i + 2 < bytes.length; i += 3) { var n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2]; s += B64[n >> 18] + B64[(n >> 12) & 63] + B64[(n >> 6) & 63] + B64[n & 63]; }
    var r = bytes.length - i; if (r === 1) { var n1 = bytes[i] << 16; s += B64[n1 >> 18] + B64[(n1 >> 12) & 63] + '=='; } else if (r === 2) { var n2 = (bytes[i] << 16) | (bytes[i + 1] << 8); s += B64[n2 >> 18] + B64[(n2 >> 12) & 63] + B64[(n2 >> 6) & 63] + '='; } return s; }
  function unb64(s) { s = String(s).replace(/-/g, '+').replace(/_/g, '/').replace(/[^A-Za-z0-9+/]/g, ''); var out = [], buf = 0, bits = 0; for (var i = 0; i < s.length; i++) { buf = (buf << 6) | B64.indexOf(s[i]); bits += 6; if (bits >= 8) { bits -= 8; out.push((buf >> bits) & 255); } } return new Uint8Array(out); }
  function uuid() { var b = new Uint8Array(16); if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(b); else for (var i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    var h = Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20); }
  function pad(n, l) { n = String(n); while (n.length < l) n = '0' + n; return n; }
  function formatDate(d, tz, f) {
    var x = new Date(d.getTime() + 7 * 3600e3), Y = x.getUTCFullYear(), M = x.getUTCMonth() + 1, D = x.getUTCDate(), H = x.getUTCHours(), m = x.getUTCMinutes(), s = x.getUTCSeconds(), u = x.getUTCDay() || 7;
    return String(f).replace(/'([^']*)'|yyyy|yy|MM|dd|HH|mm|ss|u/g, function (t, lit) { if (lit !== undefined) return lit; return { yyyy: Y, yy: pad(Y % 100, 2), MM: pad(M, 2), dd: pad(D, 2), HH: pad(H, 2), mm: pad(m, 2), ss: pad(s, 2), u: u }[t]; });
  }

  /* ---------- pembuat lingkungan ---------- */
  function buatLingkungan(opsi) {
    opsi = opsi || {};
    var S = opsi.keadaan || { ss: {}, props: {}, folders: {}, files: {}, triggers: [], seq: 1 };
    var hitung = { getValues: 0, setValues: 0, cachePut: 0, urlFetch: 0, email: 0 }, cache = {}, lockDipegang = false, kirimEmail = [], log = [];
    var jam = { geser: 0 }; function kini() { return Date.now() + jam.geser; }
    function id(p) { return (p || 'ID') + '_' + (S.seq++) + '_' + Math.random().toString(36).slice(2, 8); }
    function konversi(v, teks) {
      if (v === null || v === undefined) return '';
      if (typeof v === 'string') {
        if (v.charAt(0) === "'") return v.slice(1);
        if (teks) return v;
        if (/^-?\d+(\.\d+)?$/.test(v) && v.length < 16) return Number(v);
        if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return { __tgl: new Date(v + 'T00:00:00+07:00').getTime() };
        if (v === 'TRUE' || v === 'FALSE') return v === 'TRUE';
        return v;
      }
      if (v instanceof Date) return { __tgl: v.getTime() };
      return v;
    }
    function keluar(v) { return v && typeof v === 'object' && v.__tgl !== undefined ? new Date(v.__tgl) : v; }
    function Sheet(ssid, nama) { this.ssid = ssid; this.nama = nama; }
    Sheet.prototype = {
      _d: function () { return S.ss[this.ssid].sheets[this.nama]; },
      getName: function () { return this.nama; },
      getLastRow: function () { var r = this._d().rows; for (var i = r.length; i > 0; i--) if (r[i - 1] && r[i - 1].some(function (x) { return x !== '' && x !== null && x !== undefined; })) return i; return 0; },
      getLastColumn: function () { var mx = 0; this._d().rows.forEach(function (r) { for (var i = r.length; i > 0; i--) if (r[i - 1] !== '' && r[i - 1] !== undefined) { mx = Math.max(mx, i); break; } }); return mx; },
      getMaxRows: function () { return Math.max(this._d().maxRows, this._d().rows.length); }, getMaxColumns: function () { return this._d().maxCols; },
      insertRowsAfter: function (r, n) { this._d().maxRows += n; }, insertColumnsAfter: function (c, n) { this._d().maxCols += n; },
      getRange: function (r, c, nr, nc) { return new Range(this, r, c, nr || 1, nc || 1); },
      getDataRange: function () { return new Range(this, 1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn())); },
      setFrozenRows: function () { return this; }, clear: function () { this._d().rows = []; return this; },
      deleteRow: function (r) { this._d().rows.splice(r - 1, 1); }
    };
    function Range(sh, r, c, nr, nc) { this.sh = sh; this.r = r; this.c = c; this.nr = nr; this.nc = nc; }
    Range.prototype = {
      getRow: function () { return this.r; }, getColumn: function () { return this.c; },
      getValues: function () { hitung.getValues++; var d = this.sh._d(), out = []; for (var i = 0; i < this.nr; i++) { var row = d.rows[this.r - 1 + i] || [], o = []; for (var j = 0; j < this.nc; j++) { var v = row[this.c - 1 + j]; o.push(v === undefined || v === null ? '' : keluar(v)); } out.push(o); } return out; },
      setValues: function (vals) {
        hitung.setValues++; var d = this.sh._d();
        if (vals.length !== this.nr || vals.some(function (r) { return r.length !== this.nc; }, this)) throw new Error('Jumlah baris/kolom data tidak cocok dengan rentang (' + vals.length + 'x' + (vals[0] || []).length + ' vs ' + this.nr + 'x' + this.nc + ').');
        for (var i = 0; i < this.nr; i++) { var ri = this.r - 1 + i; d.rows[ri] = d.rows[ri] || []; for (var j = 0; j < this.nc; j++) { var cj = this.c - 1 + j, s = vals[i][j]; if (typeof s === 'string' && s.length > 50000) throw new Error('Sel melebihi 50.000 karakter.'); d.rows[ri][cj] = konversi(s, d.fmt[cj] === '@'); } }
        return this;
      },
      setValue: function (v) { return this.setValues([[v]]); },
      clearContent: function () { hitung.setValues++; var d = this.sh._d(); for (var i = 0; i < this.nr; i++) { var r = d.rows[this.r - 1 + i]; if (r) for (var j = 0; j < this.nc; j++) r[this.c - 1 + j] = ''; } return this; },
      copyTo: function (z) { return z.setValues(this.getValues()); },
      setNumberFormat: function (f) { var d = this.sh._d(); for (var j = 0; j < this.nc; j++) d.fmt[this.c - 1 + j] = f; return this; },
      setFontWeight: function () { return this; }, setBackground: function () { return this; }, setFontColor: function () { return this; },
      createTextFinder: function (t) {
        var self = this, utuh = false;
        var cari = function (balik) { hitung.getValues++; var d = self.sh._d(), hasil = []; for (var i = 0; i < self.nr; i++) for (var j = 0; j < self.nc; j++) { var v = ((d.rows[self.r - 1 + i] || [])[self.c - 1 + j]); v = v === undefined ? '' : String(keluar(v)); if (utuh ? v === t : v.indexOf(t) > -1) hasil.push(self.r + i); } if (!hasil.length) return null; var row = balik ? hasil[hasil.length - 1] : hasil[0]; return { getRow: function () { return row; } }; };
        var semua = function () { hitung.getValues++; var d = self.sh._d(), h = []; for (var i = 0; i < self.nr; i++) for (var j = 0; j < self.nc; j++) { var v = ((d.rows[self.r - 1 + i] || [])[self.c - 1 + j]); v = v === undefined ? '' : String(keluar(v)); if (utuh ? v === t : v.indexOf(t) > -1) h.push(self.r + i); } return h.map(function (row) { return { getRow: function () { return row; } }; }); };
        var api = { matchEntireCell: function (b) { utuh = b; return api; }, findNext: function () { return cari(false); }, findPrevious: function () { return cari(true); }, findAll: semua }; return api;
      }
    };
    function Spreadsheet(ssid) { this.ssid = ssid; }
    Spreadsheet.prototype = {
      getId: function () { return this.ssid; }, getUrl: function () { return 'https://docs.google.com/spreadsheets/d/' + this.ssid + '/edit'; }, getName: function () { return S.ss[this.ssid].nama; },
      getSheetByName: function (n) { return S.ss[this.ssid].sheets[n] ? new Sheet(this.ssid, n) : null; },
      insertSheet: function (n) { S.ss[this.ssid].sheets[n] = { rows: [], fmt: {}, maxRows: 1000, maxCols: 26 }; S.ss[this.ssid].urut.push(n); return new Sheet(this.ssid, n); },
      getSheets: function () { var s = this; return S.ss[this.ssid].urut.map(function (n) { return new Sheet(s.ssid, n); }); },
      insertImage: function () { return this; }, deleteSheet: function (sh) { delete S.ss[this.ssid].sheets[sh.nama]; S.ss[this.ssid].urut = S.ss[this.ssid].urut.filter(function (x) { return x !== sh.nama; }); },
      setSpreadsheetTimeZone: function () { }, getActiveSheet: function () { return new Sheet(this.ssid, S.ss[this.ssid].urut[0]); }
    };
    function folder(fid) {
      return { getId: function () { return fid; }, getUrl: function () { return 'https://drive.google.com/drive/folders/' + fid; }, getName: function () { return S.folders[fid].nama; },
        createFolder: function (n) { var x = id('FLD'); S.folders[x] = { nama: n, induk: fid }; return folder(x); },
        createFile: function (blob) { var x = id('FIL'); S.files[x] = { nama: blob.getName ? blob.getName() : 'berkas', folder: fid, isi: opsi.simpanBlob && blob.getBytes ? blob.getBytes() : null, ukuran: (blob.getBytes ? blob.getBytes().length : 0), mime: blob.getContentType ? blob.getContentType() : '' }; return file(x); } };
    }
    function file(xid) { return { getId: function () { return xid; }, getUrl: function () { return 'https://drive.google.com/file/d/' + xid + '/view'; }, getName: function () { return S.files[xid] ? S.files[xid].nama : S.ss[xid] ? S.ss[xid].nama : ''; }, setSharing: function () { return this; }, moveTo: function () { return this; }, setTrashed: function (b) { if (S.files[xid]) S.files[xid].sampah = b; return this; }, getBlob: function () { return blob(S.files[xid].isi || '', 'application/pdf', S.files[xid].nama); }, getAs: function (m) { return blob(opsi.docPdf ? opsi.docPdf(xid) : 'PDF ' + xid, m, 'berkas'); },
      makeCopy: function (n, f) { var x = id('FIL'); S.files[x] = { nama: n, folder: f ? f.getId() : '' }; if (S.ss[xid]) { S.ss[x] = JSON.parse(JSON.stringify(S.ss[xid])); S.ss[x].nama = n; } if (opsi.salinDoc) opsi.salinDoc(xid, x); return file(x); } }; }
    function blob(data, mime, nama) {
      var bytes = keBytes(data || ''), b = { getBytes: function () { return bertanda(bytes); }, getDataAsString: function () { return dec.decode(bytes); }, getContentType: function () { return mime; }, getName: function () { return nama; },
        setName: function (n) { nama = n; return b; }, getAs: function (m) { return blob(bytes, m, nama); } }; return b;
    }
    var urlHandler = opsi.urlFetch || function () { return { code: 404, body: '{"error":"tidak ada mock"}' }; };
    function respon(x) { return { getResponseCode: function () { return x.code || 200; }, getContentText: function () { return typeof x.body === 'string' ? x.body : JSON.stringify(x.body); } }; }
    var G = {
      SpreadsheetApp: {
        openById: function (i) { if (!S.ss[i]) throw new Error('Spreadsheet tidak ditemukan: ' + i); return new Spreadsheet(i); },
        create: function (n) { var x = id('SS'); S.ss[x] = { nama: n, sheets: {}, urut: [] }; var s = new Spreadsheet(x); s.insertSheet('Sheet1'); return s; },
        getActiveSpreadsheet: function () { return null; }, flush: function () { }
      },
      CacheService: { getScriptCache: function () { return {
        get: function (k) { var e = cache[k]; if (!e) return null; if (e.x < kini()) { delete cache[k]; return null; } return e.v; },
        put: function (k, v, ttl) { v = String(v); if (v.length > 100000) throw new Error('Argument too large: value'); hitung.cachePut++; cache[k] = { v: v, x: kini() + Math.min(21600, ttl || 600) * 1000 }; },
        getAll: function (ks) { var o = {}; ks.forEach(function (k) { var v = this.get(k); if (v !== null) o[k] = v; }, this); return o; },
        putAll: function (m, ttl) { Object.keys(m).forEach(function (k) { this.put(k, m[k], ttl); }, this); },
        remove: function (k) { delete cache[k]; }, removeAll: function (ks) { ks.forEach(function (k) { delete cache[k]; }); }
      }; } },
      PropertiesService: { getScriptProperties: function () { return {
        getProperty: function (k) { return S.props.hasOwnProperty(k) ? S.props[k] : null; },
        setProperty: function (k, v) { v = String(v); if (v.length > 9000) throw new Error('Nilai properti terlalu besar: ' + k); S.props[k] = v; return this; },
        setProperties: function (o) { Object.keys(o).forEach(function (k) { this.setProperty(k, o[k]); }, this); return this; },
        getProperties: function () { return JSON.parse(JSON.stringify(S.props)); }, deleteProperty: function (k) { delete S.props[k]; return this; }
      }; } },
      LockService: { getScriptLock: function () { var punyaku = false; return {
        tryLock: function () { if (lockDipegang) return false; lockDipegang = true; punyaku = true; return true; },
        waitLock: function () { if (lockDipegang) throw new Error('Lock sedang dipegang (tidak reentrant)'); lockDipegang = true; punyaku = true; },
        releaseLock: function () { if (punyaku) { lockDipegang = false; punyaku = false; } }, hasLock: function () { return punyaku; }
      }; } },
      Utilities: {
        DigestAlgorithm: { SHA_256: 'SHA_256', MD5: 'MD5' }, Charset: { UTF_8: 'UTF-8' },
        getUuid: uuid, sleep: function () { }, formatDate: formatDate,
        computeDigest: function (alg, v) { if (alg !== 'SHA_256') throw new Error('Simulator hanya mendukung SHA_256'); return bertanda(sha256(keBytes(v))); },
        computeHmacSha256Signature: function (v, k) { return bertanda(hmac(keBytes(k), keBytes(v))); },
        base64Encode: function (v) { return b64(keBytes(v)); }, base64EncodeWebSafe: function (v) { return b64(keBytes(v)).replace(/\+/g, '-').replace(/\//g, '_'); },
        base64Decode: function (s) { return bertanda(unb64(s)); }, base64DecodeWebSafe: function (s) { return bertanda(unb64(s)); },
        newBlob: function (d, m, n) { return blob(d, m, n); }
      },
      ContentService: { MimeType: { JSON: 'JSON' }, createTextOutput: function (s) { var o = { getContent: function () { return s; }, setMimeType: function () { return o; } }; return o; } },
      Session: { getScriptTimeZone: function () { return 'Asia/Jakarta'; }, getEffectiveUser: function () { return { getEmail: function () { return 'owner@contoh.id'; } }; }, getActiveUser: function () { return { getEmail: function () { return ''; } }; } },
      UrlFetchApp: {
        fetch: function (url, o) { hitung.urlFetch++; return respon(urlHandler(url, o || {})); },
        fetchAll: function (reqs) { return reqs.map(function (r) { hitung.urlFetch++; return respon(urlHandler(r.url, r)); }); }
      },
      MailApp: { sendEmail: function (o) { hitung.email++; kirimEmail.push(o); }, getRemainingDailyQuota: function () { return 100 - hitung.email; } },
      DriveApp: {
        Access: { ANYONE_WITH_LINK: 'ANYONE_WITH_LINK' }, Permission: { VIEW: 'VIEW' },
        createFolder: function (n) { var x = id('FLD'); S.folders[x] = { nama: n }; return folder(x); },
        getFolderById: function (i) { if (!S.folders[i]) throw new Error('Folder tidak ditemukan'); return folder(i); },
        getFileById: function (i) { return file(i); }
      },
      ScriptApp: {
        getProjectTriggers: function () { return S.triggers.map(function (t) { return { getHandlerFunction: function () { return t.fn; }, _id: t.id }; }); },
        deleteTrigger: function (t) { S.triggers = S.triggers.filter(function (x) { return x.id !== t._id; }); },
        newTrigger: function (fn) { var b = { timeBased: function () { return b; }, everyMinutes: function () { return b; }, atHour: function () { return b; }, nearMinute: function () { return b; }, everyDays: function () { return b; },
          inTimezone: function () { return b; }, onMonthDay: function () { return b; }, create: function () { S.triggers.push({ fn: fn, id: id('TRG') }); return b; } }; return b; }
      },
      Logger: { log: function (s) { log.push(String(s)); if (opsi.cetakLog) console.log(String(s)); } }
    };
    return { G: G, S: S, hitung: hitung, cache: cache, email: kirimEmail, log: log, jam: jam, setUrlFetch: function (f) { urlHandler = f; }, lepasLock: function () { lockDipegang = false; } };
  }
  var RESET = '_DB={};_PEND={};_NQ=0;_SEQ={};_PROP=null;_PROP_UBAH={};_VERS=null;_SS=null;_SH={};_HEAD={};_LAST={};_DALAM_KUNCI=false;';
  return { buatLingkungan: buatLingkungan, sha256: sha256, hmac: hmac, RESET: RESET, formatDate: formatDate };
});
