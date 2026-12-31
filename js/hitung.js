/* =====================================================================
 * Hitung.gs — Rumus, tanggal, format angka, pengurai teks WA/Excel, dan teks laporan WA.
 * Dipakai BERSAMA oleh server dan tampilan (disalin ke js/hitung.js), sehingga
 * angka di layar dan angka di server selalu dihitung oleh kode yang sama.
 * ===================================================================== */
var HT = (function () {
  'use strict';
  var BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  var BLN3 = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  var HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

  /* ---------- angka ---------- */
  function bulat(v) { var n = Math.round(Number(v)); return isFinite(n) ? n : 0; }
  function ribuan(n) { n = bulat(n); var s = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); return (n < 0 ? '-' : '') + s; }
  function rupiah(n) { n = bulat(n); return (n < 0 ? '-' : '') + 'Rp ' + ribuan(Math.abs(n)); }
  function ringkasRp(n) {                       // label sumbu grafik: 2,3 jt
    var a = Math.abs(n), t = n < 0 ? '-' : '';
    if (a >= 1e9) return t + String(Math.round(a / 1e8) / 10).replace('.', ',') + ' M';
    if (a >= 1e6) return t + String(Math.round(a / 1e5) / 10).replace('.', ',') + ' jt';
    if (a >= 1e3) return t + Math.round(a / 1e3) + ' rb';
    return t + a;
  }
  function satuAngka(t) {                       // satu token angka → bilangan bulat, atau NaN
    t = String(t).toLowerCase().replace(/rp\.?/g, '').replace(/\s+/g, '');
    if (!t) return NaN;
    var kali = 1, m = t.match(/(rb|ribu|jt|juta|k)$/);
    if (m) { kali = /^(jt|juta)$/.test(m[1]) ? 1e6 : 1e3; t = t.slice(0, -m[1].length); }
    if (/^\d+$/.test(t)) return Number(t) * kali;
    if (kali > 1 && /^\d+[.,]\d{1,3}$/.test(t)) return Math.round(Number(t.replace(',', '.')) * kali);   // 1,5jt
    if (/^\d{1,3}([.,]\d{3})+$/.test(t)) return Number(t.replace(/[.,]/g, '')) * kali;                      // 1.200.000 / 1,200,000
    if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(t)) return Math.round(Number(t.replace(/\./g, '').replace(',', '.')));
    if (/^\d{1,3}(,\d{3})+\.\d{1,2}$/.test(t)) return Math.round(Number(t.replace(/,/g, '')));
    if (/^\d+[.,]\d{1,2}$/.test(t)) return Math.round(Number(t.replace(',', '.')));
    return NaN;
  }
  /* Nominal boleh berupa penjumlahan: "1.200.000+52.700". Kosong → null. Tidak terbaca → NaN. */
  function nominal(v) {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number') return isFinite(v) ? Math.round(v) : NaN;
    var s = String(v).replace(/^\s*=/, '').replace(/[\u2212\u2013]/g, '-').trim(); if (!s) return null;
    var minus = false; if (/^\(.*\)$/.test(s)) { minus = true; s = s.slice(1, -1); }
    var bagian = s.match(/[+-]?[^+-]+/g); if (!bagian) return NaN;
    var jumlah = 0;
    for (var i = 0; i < bagian.length; i++) {
      var b = bagian[i].trim(), t = 1;
      if (b.charAt(0) === '+') b = b.slice(1); else if (b.charAt(0) === '-') { t = -1; b = b.slice(1); }
      var n = satuAngka(b); if (isNaN(n)) return NaN; jumlah += t * n;
    }
    return minus ? -jumlah : jumlah;
  }

  /* ---------- tanggal (selalu teks 'yyyy-MM-dd', tanpa zona waktu) ---------- */
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function sahTgl(s) { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s))) return false; var p = s.split('-').map(Number), d = new Date(Date.UTC(p[0], p[1] - 1, p[2])); return d.getUTCMonth() === p[1] - 1 && d.getUTCDate() === p[2]; }
  function utc(s) { var p = String(s).split('-').map(Number); return Date.UTC(p[0], p[1] - 1, p[2]); }
  function keIso(ms) { var d = new Date(ms); return d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate()); }
  function tambahHari(s, n) { return keIso(utc(s) + n * 864e5); }
  function selisihHari(a, b) { return Math.round((utc(b) - utc(a)) / 864e5); }      // b − a
  function hariKe(s) { return new Date(utc(s)).getUTCDay(); }                         // 0 = Minggu
  function awalBulan(s) { return s.slice(0, 8) + '01'; }
  function akhirBulan(s) { var p = s.split('-').map(Number); return keIso(Date.UTC(p[0], p[1], 0)); }
  function tambahBulan(s, n) { var p = s.split('-').map(Number); return keIso(Date.UTC(p[0], p[1] - 1 + n, 1)); }
  function awalMinggu(s, mulai) { var g = (hariKe(s) - (mulai === undefined ? 1 : Number(mulai)) + 7) % 7; return tambahHari(s, -g); }
  /* Hari kerja: dari hari awal minggu sampai hari kerja terakhir (0 = Minggu … 4 = Kamis). Sisanya libur. */
  function akhirKerja(awal, akhir) { return tambahHari(awal, terisi(akhir) ? (Number(akhir) - hariKe(awal) + 7) % 7 : 6); }
  function hariKerja(s, mulai, akhir) { return s <= akhirKerja(awalMinggu(s, mulai), akhir); }
  function tgl(s, gaya) {                       // 'pendek' 16 Des 2026 · 'hari' Rab, 16 Des 2026 · 'penuh' Rabu, 16 Desember 2026 · 'mini' 16 Des
    if (!sahTgl(s)) return '-'; var p = s.split('-').map(Number), h = HARI[hariKe(s)];
    if (gaya === 'mini') return p[2] + ' ' + BLN3[p[1] - 1];
    if (gaya === 'hari') return h.slice(0, 3) + ', ' + p[2] + ' ' + BLN3[p[1] - 1] + ' ' + p[0];
    if (gaya === 'penuh') return h + ', ' + p[2] + ' ' + BLN[p[1] - 1] + ' ' + p[0];
    if (gaya === 'panjang') return p[2] + ' ' + BLN[p[1] - 1] + ' ' + p[0];
    return p[2] + ' ' + BLN3[p[1] - 1] + ' ' + p[0];
  }
  function rentang(a, b) {
    if (a === b) return tgl(a);
    if (a.slice(0, 7) === b.slice(0, 7)) return Number(a.slice(8)) + ' – ' + tgl(b);
    if (a.slice(0, 4) === b.slice(0, 4)) return tgl(a, 'mini') + ' – ' + tgl(b);
    return tgl(a) + ' – ' + tgl(b);
  }
  function namaBulan(s) { var p = s.split('-').map(Number); return BLN[p[1] - 1] + ' ' + p[0]; }
  /* Baca tanggal dari teks bebas: "15 Des 2026", "16 Des 26", "15/12/2026", "2026-12-15" */
  function bacaTgl(t) {
    t = String(t || '').toLowerCase(); var m = t.match(/(\d{4})-(\d{2})-(\d{2})/); if (m) return sahTgl(m[0]) ? m[0] : '';
    m = t.match(/(\d{1,2})\s*[\/.-]\s*(\d{1,2})\s*[\/.-]\s*(\d{2,4})/); var b, y;
    if (m) { b = Number(m[2]); y = Number(m[3]); }
    else {
      m = t.match(/(\d{1,2})\s*(jan|feb|mar|apr|mei|may|jun|jul|agu|agt|aug|sep|okt|oct|nov|des|dec)[a-z]*\.?\s*(\d{4}|\d{2})?/); if (!m) return '';
      b = { jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, agt: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12 }[m[2]]; y = Number(m[3] || 0); if (!y) return '';
    }
    if (y < 100) y += 2000; var iso = y + '-' + p2(b) + '-' + p2(Number(m[1])); return sahTgl(iso) ? iso : '';
  }

  /* ---------- rumus PRD 5.3 ----------
   * l   : { sisa, penyesuaian, dana, cair_bm }
   * bl  : [{ metode:'cash'|'tempo', nominal, pantau }]
   * ops : [{ nominal }]
   * cr  : [{ estimasi, realisasi (null = belum cair), potongan }]                                   */
  function terisi(v) { return v !== null && v !== undefined && v !== ''; }
  function diterima(c) { return terisi(c.realisasi) ? bulat(c.realisasi) - bulat(c.potongan) : null; }
  function ringkas(l, bl, ops, cr) {
    var r = { saldo_awal: bulat(l.sisa) + bulat(l.penyesuaian) + bulat(l.dana), cash: 0, tempo: 0, operasional: 0, cair: 0, estimasi: 0, realisasi: 0, potongan: 0, beli_pantau: 0 }, sudah = 0;
    bl.forEach(function (b) { var n = bulat(b.nominal); if (b.metode === 'tempo') r.tempo += n; else { r.cash += n; if (b.pantau) r.beli_pantau += n; } });
    ops.forEach(function (o) { r.operasional += bulat(o.nominal); });
    cr.forEach(function (c) { var d = diterima(c); r.estimasi += bulat(c.estimasi); if (d === null) r.cair += bulat(c.estimasi); else { sudah++; r.cair += d; r.realisasi += d; r.potongan += bulat(c.potongan); } });
    r.saldo_akhir = r.saldo_awal - r.cash;
    r.saldo_bersih = r.saldo_akhir - r.operasional;
    r.keluar = r.cash + r.tempo;
    r.laba_kotor = r.cair - r.keluar;
    r.laba_bersih = r.laba_kotor - r.operasional;
    r.cair_bm = terisi(l.cair_bm) ? bulat(l.cair_bm) : null;
    r.laba_bm = r.cair_bm === null ? null : r.cair_bm - r.beli_pantau;
    r.label = !cr.length || sudah === cr.length ? 'Realisasi' : sudah ? 'Sebagian estimasi' : 'Estimasi';
    return r;
  }

  /* ---------- pengurai teks WA / Excel ---------- */
  function rapi(s) { return String(s || '').replace(/[*_~`>]/g, ' ').replace(/[\u00a0\t]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  function kunciNama(s) { return rapi(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
  function kasPertama(k) { return !k.dari && !k.sisa && !k.diterima && !k.dibayar; }     // belum ada laporan, saldo awal, atau penyelesaian sebelumnya
  function pantauBaru(s) { return /^(beras|minyak)( |$)/.test(kunciNama(s)); }   // nama baru yang langsung ikut laba beras dan minyak
  function kapital(s) { s = rapi(s); return s.replace(/(^|\s)([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); }); }
  var ANGKA = '(?:rp\\.?\\s*)?\\d[\\d.,]*(?:\\s*(?:rb|ribu|jt|juta))?(?:\\s*[+]\\s*(?:rp\\.?\\s*)?\\d[\\d.,]*)*';
  var RE_BELAKANG = new RegExp('^(.*?[^\\d\\s=:.,+-].*?)\\s*(?:[=:]|\\s-\\s|\\s)\\s*(' + ANGKA + ')\\s*(?:,-)?$', 'i');
  var RE_DEPAN = new RegExp('^(' + ANGKA + ')\\s+([^\\d=]+.*)$', 'i');
  function angkaTerakhir(s) { var m = String(s).match(new RegExp('(-?\\s*' + ANGKA + ')\\s*[.,-]*\\s*$', 'i')); return m ? nominal(m[1].replace(/\s+/g, '')) : null; }
  /* Mengembalikan { baris:[{ bagian, nama, nominal, ket, asli, masalah }], tanggal, dana, sisa, cair_bm, jatuh_tempo, cek:[{ label, tertulis, hitung }] } */
  function uraiTeks(teks, bagianAwal) {
    var h = { baris: [], tanggal: '', dana: null, sisa: null, cair_bm: null, jatuh_tempo: '', cek: [], kosong: {} }, bag = bagianAwal || '', bm = false, klaim = {};
    String(teks || '').replace(/\r/g, '').split('\n').forEach(function (asli) {
      if (asli.indexOf('\t') > -1) {                                                   // tempelan Excel / Google Sheets
        var sel = asli.split('\t').map(function (x) { return x.trim(); }), nm = '', nom = null, met = '', ket = [];
        if (!sel.some(Boolean)) return;
        sel.forEach(function (x) {
          if (!x) return; if (/^(cash|tunai|tempo)$/i.test(x)) { met = /tempo/i.test(x) ? 'tempo' : 'cash'; return; }
          var n = /\d/.test(x) ? nominal(x) : NaN;
          if (n !== null && !isNaN(n) && nom === null && nm) { nom = n; return; }
          if (!nm) { if (!/^\d+[.)]?$/.test(x)) nm = x; } else ket.push(x);
        });
        if (/^(nama|item|uraian|dapur|barang)$/i.test(nm) || /^(grand\s*)?total/i.test(nm)) return;
        h.baris.push({ bagian: met || bag, nama: kapital(nm), nominal: nom, ket: ket.join(' '), asli: asli, masalah: !nm ? 'Nama kosong' : nom === null ? 'Nominal tidak terbaca' : '' }); return;
      }
      var s = rapi(asli), k = s.toLowerCase(); if (!s || /^[=\-–—_.\s]+$/.test(s)) return;
      if (/^note\b/.test(k) || (/^\s*_[^_]+_\s*$/.test(asli) && !/\d|pengeluaran|pencairan|operasional/i.test(asli))) return;   // catatan & tanda tangan usaha
      if (/^tidak ada transaksi/.test(k)) { if (bag) h.kosong[bag] = true; return; }
      if (/laba\s+beras/.test(k)) { bm = true; return; }
      if (bm) { if (/pencairan\s*-\s*pembelian/.test(k)) return; var mb = s.match(/^([\d.,]+)\s*-\s*[\d.,]+/); if (mb) { h.cair_bm = nominal(mb[1]); bm = false; return; } }
      if (/laporan\s+harian|saldo\s+awal/.test(k)) {
        h.tanggal = bacaTgl(s) || h.tanggal; var ms = s.match(/([\d.]{4,})\s*\+\s*([\d.]{1,})\s*=/);
        if (ms) { h.dana = nominal(ms[1]); h.sisa = nominal(ms[2]); } return;
      }
      if (/^(grand\s*)?total|^estimasi\s+total|^saldo\s+akhir|^sub\s*total/.test(k)) {
        var ak = angkaTerakhir(s); if (ak !== null && !isNaN(ak)) {
          if (/cash|bahan\s+baku/.test(k)) klaim.cash = ak; else if (/tempo/.test(k)) klaim.tempo = ak; else if (/pencairan/.test(k)) klaim.cair = ak; else if (/operasional/.test(k)) klaim.ops = ak;
        } return;
      }
      if (/^laba\b/.test(k) || /^[\d.,\s+\-=]+$/.test(s)) return;                       // baris hitungan
      if (/non\s*bahan\s*baku|operasional/.test(k) && !/\d{4,}/.test(k)) { bag = 'ops'; return; }
      if (/(pengeluaran|pembelian|belanja)\s+cash|^cash\b/.test(k) && !/\d{4,}/.test(k.replace(/\./g, ''))) { bag = 'cash'; return; }
      if (/(pengeluaran|pembelian|belanja)?\s*tempo/.test(k) && !/=\s*[\d.]{4,}$/.test(k)) { bag = 'tempo'; h.jatuh_tempo = bacaTgl(s) || h.jatuh_tempo; return; }
      if (/pencairan/.test(k) && !/=\s*[\d.]{4,}$/.test(k)) { bag = 'cair'; h.tanggal = h.tanggal || bacaTgl(s); return; }
      s = s.replace(/^\d{1,2}\s*[.)]\s*(?=\D)/, '').replace(/^[-•·]\s*/, '');
      var m = s.match(RE_BELAKANG), nama = '', n = null;
      if (m) { nama = m[1]; n = nominal(m[2]); } else { m = s.match(RE_DEPAN); if (m) { nama = m[2]; n = nominal(m[1]); } }
      if (!m) { h.baris.push({ bagian: bag, nama: kapital(s), nominal: null, ket: '', asli: asli, masalah: 'Nominal tidak terbaca' }); return; }
      nama = nama.replace(/[\s=:.-]+$/, '');
      h.baris.push({ bagian: bag, nama: kapital(nama), nominal: isNaN(n) ? null : n, ket: '', asli: asli, masalah: isNaN(n) ? 'Nominal tidak terbaca' : '' });
    });
    Object.keys(klaim).forEach(function (b) {
      var j = 0; h.baris.forEach(function (x) { if (x.bagian === b) j += x.nominal || 0; });
      h.cek.push({ bagian: b, tertulis: klaim[b], hitung: j, selisih: klaim[b] - j });
    });
    return h;
  }

  /* ---------- teks laporan WA (urutan sama dengan laporan WA yang dipakai selama ini) ---------- */
  function teksWA(l, usaha) {
    var g = '============================', b = [], r = l.r, no = 0, R = ribuan, t = tgl(l.tanggal);
    b.push('> *_Laporan harian_ ( saldo awal )  ' + R(l.dana) + ' + ' + R(l.sisa) + (l.penyesuaian ? (l.penyesuaian < 0 ? ' - ' : ' + ') + R(Math.abs(l.penyesuaian)) : '') + ' = ' + R(r.saldo_awal) + ', tgl ' + t + '*', '');
    b.push('- _Pengeluaran cash_'); l.belanja.filter(function (x) { return x.metode !== 'tempo'; }).forEach(function (x) { b.push((++no) + '. ' + x.nama + ' ' + R(x.nominal)); }); if (!no) b.push('Tidak ada transaksi');
    b.push('', '*Total cash bahan baku = Rp. ' + R(r.cash) + '*', '', g, '*Saldo akhir = ' + R(r.saldo_akhir) + '*', '', 'Pengeluaran non bahan baku / kebutuhan operasional.', '');
    no = 0; l.ops.forEach(function (x) { b.push((++no) + '. ' + x.nama + ' = ' + R(x.nominal)); }); if (!no) b.push('Tidak ada transaksi');
    b.push('', '> *Grandtotal saldo akhir ' + R(r.saldo_akhir) + ' - ' + R(r.operasional) + ' = _' + R(r.saldo_bersih) + '_*', g, '');
    var tp = l.belanja.filter(function (x) { return x.metode === 'tempo'; }), jt = tp.length ? tp[0].jatuh_tempo : '';
    b.push('- _Pengeluaran tempo' + (jt ? ' ( dibayar tgl ' + tgl(jt) + ' )' : '') + '_'); no = 0; tp.forEach(function (x) { b.push((++no) + '. ' + x.nama + ' = ' + R(x.nominal)); }); if (!no) b.push('Tidak ada transaksi');
    b.push('', 'Total Tempo = ' + R(r.tempo), g, '*Grandtotal pengeluaran = ' + R(r.keluar) + '*', g, '', '> *' + r.label + ' pencairan nota tgl ' + t + '*', '');
    l.cair.forEach(function (x) { var d = diterima(x); b.push(x.nama + ' = ' + R(d === null ? x.estimasi : d) + (x.potongan ? ' (potongan ' + R(x.potongan) + ')' : '')); }); if (!l.cair.length) b.push('Tidak ada transaksi');
    b.push('', 'Total pencairan nota = ' + R(r.cair), '', g, 'Laba = pencairan - pengeluaran', '', R(r.cair) + ' - ' + R(r.keluar) + ' = *' + R(r.laba_kotor) + '*', 'Laba bersih (dikurangi operasional) = *' + R(r.laba_bersih) + '*', g);
    if (r.laba_bm !== null) b.push('', 'Note :', 'Laba beras & minyak', 'Pencairan - pembelian', R(r.cair_bm) + ' - ' + R(r.beli_pantau) + ' = ' + R(r.laba_bm));
    if (usaha) b.push('', '_' + usaha + '_');
    return b.join('\n');
  }

  function terbilang(n) {
    n = Math.abs(bulat(n)); var S = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
    function f(x) {
      if (x < 12) return S[x]; if (x < 20) return S[x - 10] + ' belas'; if (x < 100) return f(Math.floor(x / 10)) + ' puluh ' + f(x % 10);
      if (x < 200) return 'seratus ' + f(x - 100); if (x < 1000) return f(Math.floor(x / 100)) + ' ratus ' + f(x % 100); if (x < 2000) return 'seribu ' + f(x - 1000);
      if (x < 1e6) return f(Math.floor(x / 1e3)) + ' ribu ' + f(x % 1e3); if (x < 1e9) return f(Math.floor(x / 1e6)) + ' juta ' + f(x % 1e6);
      if (x < 1e12) return f(Math.floor(x / 1e9)) + ' miliar ' + f(x % 1e9); return f(Math.floor(x / 1e12)) + ' triliun ' + f(x % 1e12);
    }
    return n ? f(n).replace(/\s+/g, ' ').trim() : 'nol';
  }

  return { bulat: bulat, ribuan: ribuan, rupiah: rupiah, ringkasRp: ringkasRp, nominal: nominal, terisi: terisi, diterima: diterima, ringkas: ringkas, uraiTeks: uraiTeks, teksWA: teksWA, terbilang: terbilang,
    kunciNama: kunciNama, pantauBaru: pantauBaru, kasPertama: kasPertama, kapital: kapital, sahTgl: sahTgl, tambahHari: tambahHari, selisihHari: selisihHari, hariKe: hariKe, awalBulan: awalBulan, akhirBulan: akhirBulan, tambahBulan: tambahBulan, awalMinggu: awalMinggu, akhirKerja: akhirKerja, hariKerja: hariKerja,
    tgl: tgl, rentang: rentang, namaBulan: namaBulan, bacaTgl: bacaTgl, BLN: BLN, BLN3: BLN3, HARI: HARI };
})();
if (typeof window !== 'undefined') window.HT = HT;
