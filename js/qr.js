/* =====================================================================
 * Qr.gs — Pembuat kode QR mandiri (mode byte, koreksi M, versi 1–12) dan
 * pembungkus PNG. Dipakai bersama server dan tampilan (js/qr.js). Tanpa layanan luar.
 * ===================================================================== */
var QR = (function () {
  'use strict';
  var EC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22], BLOK = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8];      // koreksi tingkat M
  var EXP = [], LOG = [], x = 1; for (var i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 285; } for (i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  function kali(a, b) { return a && b ? EXP[LOG[a] + LOG[b]] : 0; }
  function modulMentah(v) { var r = (16 * v + 128) * v + 64; if (v >= 2) { var n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; } return r; }
  function posSejajar(v) { if (v === 1) return []; var n = Math.floor(v / 7) + 2, uk = v * 4 + 17, l = Math.ceil((uk - 13) / (n * 2 - 2)) * 2, o = [6]; for (var p = uk - 7; o.length < n; p -= l) o.splice(1, 0, p); return o; }
  function pembagi(n) { var g = [], i, j, r = 1; for (i = 0; i < n - 1; i++) g.push(0); g.push(1); for (i = 0; i < n; i++) { for (j = 0; j < n; j++) { g[j] = kali(g[j], r); if (j + 1 < n) g[j] ^= g[j + 1]; } r = kali(r, 2); } return g; }
  function sisa(d, g) { var r = g.map(function () { return 0; }); d.forEach(function (b) { var f = b ^ r.shift(); r.push(0); g.forEach(function (c, i) { r[i] ^= kali(c, f); }); }); return r; }
  function buat(teks) {
    var s = unescape(encodeURIComponent(teks)), data = [], v, i, j; for (i = 0; i < s.length; i++) data.push(s.charCodeAt(i));
    for (v = 1; v <= 12; v++) { var kap = Math.floor(modulMentah(v) / 8) - EC[v] * BLOK[v]; if (data.length * 8 + 4 + (v < 10 ? 8 : 16) <= kap * 8) break; } if (v > 12) throw new Error('Teks QR terlalu panjang.');
    var bit = [], tulis = function (n, p) { for (var k = p - 1; k >= 0; k--) bit.push((n >>> k) & 1); }; tulis(4, 4); tulis(data.length, v < 10 ? 8 : 16); data.forEach(function (b) { tulis(b, 8); });
    tulis(0, Math.min(4, kap * 8 - bit.length)); tulis(0, (8 - bit.length % 8) % 8); for (var pad = 236; bit.length < kap * 8; pad ^= 236 ^ 17) tulis(pad, 8);
    var kw = []; for (i = 0; i < bit.length; i += 8) kw.push(parseInt(bit.slice(i, i + 8).join(''), 2));
    var nb = BLOK[v], ec = EC[v], total = Math.floor(modulMentah(v) / 8), pendek = nb - total % nb, pj = Math.floor(total / nb), blok = [], g = pembagi(ec), k = 0;
    for (i = 0; i < nb; i++) { var d = kw.slice(k, k + pj - ec + (i < pendek ? 0 : 1)); k += d.length; var e = sisa(d, g); if (i < pendek) d.push(null); blok.push(d.concat(e)); }
    var akhir = []; for (i = 0; i < blok[0].length; i++) for (j = 0; j < nb; j++) if (blok[j][i] !== null) akhir.push(blok[j][i]);
    var uk = v * 4 + 17, M = [], F = []; for (i = 0; i < uk; i++) { M.push([]); F.push([]); for (j = 0; j < uk; j++) { M[i].push(0); F[i].push(0); } }
    var set = function (x, y, n) { M[y][x] = n ? 1 : 0; F[y][x] = 1; };
    for (i = 0; i < uk; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    [[3, 3], [uk - 4, 3], [3, uk - 4]].forEach(function (c) { for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) { var t = Math.max(Math.abs(dx), Math.abs(dy)), xx = c[0] + dx, yy = c[1] + dy; if (xx >= 0 && xx < uk && yy >= 0 && yy < uk) set(xx, yy, t !== 2 && t !== 4); } });
    var ps = posSejajar(v), np = ps.length; for (i = 0; i < np; i++) for (j = 0; j < np; j++) { if ((i === 0 && j === 0) || (i === 0 && j === np - 1) || (i === np - 1 && j === 0)) continue; for (var ay = -2; ay <= 2; ay++) for (var ax = -2; ax <= 2; ax++) set(ps[i] + ax, ps[j] + ay, Math.max(Math.abs(ax), Math.abs(ay)) !== 1); }
    var format = function (m) { var d = m, r = d, q; for (q = 0; q < 10; q++) r = (r << 1) ^ ((r >>> 9) * 0x537); var b = (d << 10 | r) ^ 0x5412, B = function (n) { return (b >>> n) & 1; };
      for (q = 0; q <= 5; q++) set(8, q, B(q)); set(8, 7, B(6)); set(8, 8, B(7)); set(7, 8, B(8)); for (q = 9; q < 15; q++) set(14 - q, 8, B(q)); for (q = 0; q < 8; q++) set(uk - 1 - q, 8, B(q)); for (q = 8; q < 15; q++) set(8, uk - 15 + q, B(q)); set(8, uk - 8, 1); };
    format(0);
    if (v >= 7) { var rv = v; for (i = 0; i < 12; i++) rv = (rv << 1) ^ ((rv >>> 11) * 0x1F25); var bv = v << 12 | rv; for (i = 0; i < 18; i++) { var aa = uk - 11 + i % 3, bb = Math.floor(i / 3); set(aa, bb, (bv >>> i) & 1); set(bb, aa, (bv >>> i) & 1); } }
    var n = 0; for (var kn = uk - 1; kn >= 1; kn -= 2) { if (kn === 6) kn = 5; for (var vt = 0; vt < uk; vt++) for (j = 0; j < 2; j++) { var px = kn - j, naik = ((kn + 1) & 2) === 0, py = naik ? uk - 1 - vt : vt; if (!F[py][px] && n < akhir.length * 8) { M[py][px] = (akhir[n >>> 3] >>> (7 - (n & 7))) & 1; n++; } } }
    var topeng = [function (x, y) { return (x + y) % 2; }, function (x, y) { return y % 2; }, function (x) { return x % 3; }, function (x, y) { return (x + y) % 3; }, function (x, y) { return (Math.floor(x / 3) + Math.floor(y / 2)) % 2; }, function (x, y) { return x * y % 2 + x * y % 3; }, function (x, y) { return (x * y % 2 + x * y % 3) % 2; }, function (x, y) { return ((x + y) % 2 + x * y % 3) % 2; }];
    var pakai = function (m) { for (var y = 0; y < uk; y++) for (var x = 0; x < uk; x++) if (!F[y][x] && topeng[m](x, y) === 0) M[y][x] ^= 1; };
    var nilai = function () { var h = 0, gelap = 0; for (var t = 0; t < 2; t++) for (var y = 0; y < uk; y++) { var w = -1, r = 0, s = ''; for (var x = 0; x < uk; x++) { var c = t ? M[x][y] : M[y][x]; s += c; if (!t) gelap += c; if (c === w) { r++; if (r === 5) h += 3; else if (r > 5) h++; } else { w = c; r = 1; } } var q = -1; while ((q = s.indexOf('10111010000', q + 1)) > -1) h += 40; q = -1; while ((q = s.indexOf('00001011101', q + 1)) > -1) h += 40; } for (y = 0; y < uk - 1; y++) for (x = 0; x < uk - 1; x++) { c = M[y][x]; if (c === M[y][x + 1] && c === M[y + 1][x] && c === M[y + 1][x + 1]) h += 3; } return h + Math.floor(Math.abs(gelap * 20 - uk * uk * 10) / (uk * uk)) * 10; };
    var terbaik = 0, min = 1e9; for (i = 0; i < 8; i++) { pakai(i); format(i); var nn = nilai(); if (nn < min) { min = nn; terbaik = i; } pakai(i); } pakai(terbaik); format(terbaik); return M;
  }
  /* PNG hitam-putih tanpa kompresi (blok deflate "stored"): cukup untuk disisipkan ke Google Docs/Sheets. Hasil: larik byte. */
  function png(M, skala) {
    skala = skala || 8; var tp = 4, uk = (M.length + tp * 2) * skala, lebar = Math.ceil(uk / 8), raw = [], y, x;
    for (y = 0; y < uk; y++) { raw.push(0); var my = Math.floor(y / skala) - tp; for (var b = 0; b < lebar; b++) { var by = 0; for (var k = 0; k < 8; k++) { x = b * 8 + k; var mx = Math.floor(x / skala) - tp, g = my >= 0 && mx >= 0 && my < M.length && mx < M.length && M[my][mx]; by = by << 1 | (g ? 0 : 1); } raw.push(by); } }
    var T = [], n, c; for (n = 0; n < 256; n++) { c = n; for (k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0; }
    var crc = function (d) { var r = 0xFFFFFFFF; for (var q = 0; q < d.length; q++) r = T[(r ^ d[q]) & 255] ^ (r >>> 8); return (r ^ 0xFFFFFFFF) >>> 0; }, u32 = function (v) { return [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]; };
    var potong = function (nama, isi) { var d = nama.split('').map(function (h) { return h.charCodeAt(0); }).concat(isi); return u32(isi.length).concat(d, u32(crc(d))); };
    var z = [0x78, 0x01], a = 1, bb = 0; for (n = 0; n < raw.length; n += 65535) { var bl = raw.slice(n, n + 65535), L = bl.length; z.push(n + 65535 >= raw.length ? 1 : 0, L & 255, L >> 8, ~L & 255, (~L >> 8) & 255); z = z.concat(bl); }
    for (n = 0; n < raw.length; n++) { a = (a + raw[n]) % 65521; bb = (bb + a) % 65521; } z = z.concat(u32(((bb << 16) | a) >>> 0));
    return [137, 80, 78, 71, 13, 10, 26, 10].concat(potong('IHDR', u32(uk).concat(u32(uk), [1, 0, 0, 0, 0])), potong('IDAT', z), potong('IEND', []));
  }
  function svg(M, kelas) { var d = ''; M.forEach(function (r, y) { r.forEach(function (c, x) { if (c) d += 'M' + (x + 2) + ' ' + (y + 2) + 'h1v1h-1z'; }); }); var u = M.length + 4; return '<svg class="' + (kelas || 'qr') + '" viewBox="0 0 ' + u + ' ' + u + '" shape-rendering="crispEdges" role="img" aria-label="Kode QR verifikasi"><path fill="#fff" d="M0 0h' + u + 'v' + u + 'H0z"/><path fill="#021C57" d="' + d + '"/></svg>'; }
  return { buat: buat, png: png, svg: svg };
})();
if (typeof window !== 'undefined') window.QR = QR;
