/* demo/backend.js — DIBANGUN OTOMATIS oleh bangun-demo.js dari 9 berkas .gs (jangan diedit).
 * Backend ASLI dijalankan di peramban di atas simulator GAS (mode demo, tanpa server). */
window.DemoBackend = function (G) {
  var SpreadsheetApp = G.SpreadsheetApp, CacheService = G.CacheService, PropertiesService = G.PropertiesService, LockService = G.LockService, Utilities = G.Utilities,
    ContentService = G.ContentService, Session = G.Session, UrlFetchApp = G.UrlFetchApp, MailApp = G.MailApp, DriveApp = G.DriveApp, ScriptApp = G.ScriptApp, Logger = G.Logger, Date = G.Date, globalThis = G.global;
/* ===== Config.gs ===== */
/* =====================================================================
 * Config.gs — Versi, struktur tabel, peran bawaan, dan aturan bawaan.
 * Tidak ada rahasia di berkas ini. Semua rahasia hidup di Script Properties.
 * ===================================================================== */
var APP_VERSI = '1.0.4';
var APP_NAMA = 'DDP Kas Harian';

/* Struktur tabel. Kolom pertama selalu kunci. Akhiran # = angka (lainnya disimpan sebagai teks agar nol di depan & tanggal tidak berubah). */
var SKEMA = {
  USERS: 'id_user username nama email jabatan password_hash salt id_peran aktif# wajib_ganti# gagal_login# terkunci_sampai# sesi_sejak# pin_hash pin_salt gagal_pin# pin_terkunci# dibuat',
  PERAN: 'id_peran nama_peran izin bawaan# aktif#',
  OTP_RESET: 'id_user otp_hash salt kedaluwarsa# percobaan# diminta# jumlah#',
  ATURAN: 'kunci nilai diubah_oleh waktu',
  LAPORAN_HARIAN: 'id_laporan tanggal sisa_kas_sistem# penyesuaian# alasan_penyesuaian dana_sistem# dana_tambahan# alasan_dana cair_beras_minyak# status dibuat_oleh disetujui_oleh waktu_kirim waktu_approve catatan catatan_revisi kosong perlu_tinjau# alasan_tinjau arsip# versi# kunci_simpan diubah_oleh dibuat diubah',
  BELANJA: 'id_belanja id_laporan id_nama metode nominal# jatuh_tempo status_bayar keterangan urut# arsip#',
  PEMBAYARAN: 'id_bayar id_belanja tanggal nominal# id_user waktu batal#',
  PENCAIRAN: 'id_cair id_laporan id_dapur estimasi# realisasi# potongan# alasan_potongan tanggal_cair urut# arsip#',
  NAMA_BELANJA: 'id_nama nama jenis pantau_margin# aktif# baru# arsip# dibuat_oleh dibuat',
  OPERASIONAL: 'id_ops id_laporan nama_biaya nominal# urut# arsip#',
  DAPUR: 'id_dapur nama alamat pic wa aktif# baru# arsip# dibuat_oleh dibuat',
  DE_TEMPLATE: 'id_template jenis nama mesin file_id bidang versi# aktif# diperbarui oleh',
  DE_DOKUMEN: 'id_dokumen jenis id_template versi_template# acuan nomor status data penandatangan kode hash_pdf file_id dibuat diajukan_oleh terbit alasan',
  DE_NOMOR: 'kunci urut#',
  ANTREAN: 'id_antrean jenis tujuan judul isi status percobaan# dibuat selesai galat',
  LOG_AKTIVITAS: 'id_log waktu id_user aksi id_data nilai_lama nilai_baru alasan'
};
/* Tabel yang perubahannya tidak memengaruhi tampilan (tidak menggugurkan cache respons). */
var TABEL_DIAM = { LOG_AKTIVITAS: 1, ANTREAN: 1, OTP_RESET: 1, DE_NOMOR: 1 };
/* Tabel yang hanya ditambah di bawah; tidak pernah dimuat utuh saat menulis. */
var TABEL_TAMBAH = { LOG_AKTIVITAS: 1 };

var STATUS = { DRAFT: 'Draft', TUNGGU: 'Menunggu approval', SETUJU: 'Disetujui', REVISI: 'Perlu revisi' };
var MENU = ['dashboard', 'laporan', 'approval', 'tempo', 'rekap', 'dokumen', 'master', 'log'];
var AKSI_IZIN = ['lihat', 'tambah', 'ubah', 'hapus', 'setujui'];

/* Hak akses bawaan sesuai PRD bagian 3. Owner selalu penuh dan tidak bisa dikurangi. */
var PERAN_BAWAAN = [
  { id_peran: 'OWNER', nama_peran: 'Owner / Admin', izin: {} },
  { id_peran: 'MANAJER', nama_peran: 'Manajer Operasional', izin: { dashboard: 'lihat', laporan: 'lihat', approval: 'lihat setujui', tempo: 'lihat', rekap: 'lihat', dokumen: 'lihat tambah setujui', master: 'lihat tambah ubah hapus', log: 'lihat' } },
  { id_peran: 'GUDANG', nama_peran: 'KA Gudang & Akuntan', izin: { dashboard: 'lihat', laporan: 'lihat tambah ubah hapus', tempo: 'lihat ubah', rekap: 'lihat', dokumen: 'lihat tambah', master: 'lihat tambah' } }
];

/* Aturan bawaan (menu Pengaturan). publik = boleh dibaca sebelum masuk. */
var ATURAN_BAWAAN = {
  usaha_nama: 'DDP', usaha_alamat: '', usaha_wa: '', usaha_logo: '', url_app: '',
  hari_awal_minggu: '0', hari_akhir_minggu: '4', batas_mundur: '3', kunci_setelah_setuju: '1', saldo_pertama: '0',
  email_approval: '1', email_revisi: '1',
  lama_sesi_jam: '8', batas_gagal: '5', menit_kunci: '15',
  cadangan_otomatis: '1', format_nomor: '{URUT}/{KODE}/DDP/{ROMAWI}/{TAHUN}'
};
var ATURAN_PUBLIK = ['usaha_nama', 'usaha_logo', 'usaha_alamat', 'usaha_wa'];
/* Aturan validasi saat disimpan dari menu Pengaturan. */
var ATURAN_UJI = {
  usaha_nama: { wajib: true, maks: 60 }, usaha_alamat: { maks: 200 }, usaha_wa: { maks: 20, pola: /^[0-9+\-\s]*$/, pesan: 'Nomor WA hanya boleh berisi angka.' },
  usaha_logo: { maks: 45000, pola: /^(|data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+)$/, pesan: 'Logo harus berupa gambar PNG, JPG, atau WebP.' },
  url_app: { maks: 200, pola: /^(|https?:\/\/[^\s]+)$/, pesan: 'Alamat aplikasi harus diawali https://' },
  hari_awal_minggu: { min: 0, maks_n: 6 }, hari_akhir_minggu: { min: 0, maks_n: 6 }, batas_mundur: { min: 0, maks_n: 60 }, kunci_setelah_setuju: { min: 0, maks_n: 1 }, saldo_pertama: { min: 0, maks_n: 1e13 },
  email_approval: { min: 0, maks_n: 1 }, email_revisi: { min: 0, maks_n: 1 },
  lama_sesi_jam: { min: 1, maks_n: 72 }, batas_gagal: { min: 3, maks_n: 10 }, menit_kunci: { min: 5, maks_n: 120 }, cadangan_otomatis: { min: 0, maks_n: 1 },
  format_nomor: { wajib: true, maks: 80, pola: /\{URUT\}/, pesan: 'Format nomor wajib memuat {URUT}.' }
};

/* ===== Hitung.gs ===== */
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


/* ===== Inti.gs ===== */
/* =====================================================================
 * Inti.gs — Mesin server: pintu masuk API, Script Properties, cache berversi,
 * database di memori (unit-of-work), kunci, kriptografi, dan sesi.
 * Kontrak: POST text/plain { action, token, payload } → { ok, data, error, ms, v }
 * ===================================================================== */
var A = typeof A === 'undefined' ? {} : A;                                  // daftar aksi API, dibagi semua berkas (urutan berkas bebas)
var CACHE_AKSI = { 'auth.boot': 1, 'dash.data': 1, 'laporan.list': 1, 'laporan.siap': 1, 'tempo.data': 1, 'rekap.data': 1, 'master.data': 1, 'dok.list': 1, 'pengguna.data': 1, 'aturan.data': 1 };

function doPost(e) {
  var t0 = Date.now(), req;
  try { if (e.postData.contents.length > 1500000) throw 0; req = JSON.parse(e.postData.contents); }
  catch (x) { return json_({ ok: false, error: { code: 'VALIDATION', message: 'Format permintaan tidak valid.' } }); }
  var res;
  if (req.action === 'batch') {                          // maksimal 10 aksi BACA dalam satu eksekusi
    var calls = (req.payload && req.payload.calls) || [];
    res = { ok: true, data: calls.slice(0, 10).map(function (c) { return A[c.action] && !A[c.action].tulis ? jalankan_({ action: c.action, token: req.token, payload: c.payload || {} }) : { ok: false, error: { code: 'VALIDATION', message: 'Batch hanya untuk aksi baca.' } }; }) };
  } else {
    var sesudah = req.payload && req.payload._sesudah; if (sesudah) delete req.payload._sesudah;
    res = jalankan_(req);
    if (res.ok && sesudah) {                             // tulis + baca dalam satu eksekusi
      var tk = res.tokenBaru || (res.data && res.data.token) || req.token;
      res.sesudah = sesudah.slice(0, 6).map(function (c) { return A[c[0]] && !A[c[0]].tulis ? jalankan_({ action: c[0], token: tk, payload: c[1] || {} }) : { ok: false, error: { code: 'VALIDATION', message: 'Hanya aksi baca.' } }; });
    }
  }
  res.ms = Date.now() - t0; res.v = APP_VERSI; if (_NQ > 0) res.nq = _NQ;
  if (res.ms > 5000) console.warn('LAMBAT ' + req.action + ' ' + res.ms + ' ms');
  return json_(res);
}
function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.w) return json_({ ok: true, data: hangatkan_('klik') });
  return json_({ ok: true, data: { aplikasi: APP_NAMA, versi: APP_VERSI, siap: !!prop_('SPREADSHEET_ID') } });
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function galat_(code, message, fields) { var e = new Error(message); e.code = code; e.fields = fields; return e; }
function tolak_(message, fields) { throw galat_('VALIDATION', message, fields); }

/* ---------- Script Properties: satu pintu, dibaca sekali per eksekusi ---------- */
var PROPS = PropertiesService.getScriptProperties();
var _PROP = null;
function prop_(k, d) { if (!_PROP) _PROP = PROPS.getProperties(); var v = _PROP[k]; return v === undefined || v === null || v === '' ? (d === undefined ? '' : d) : v; }
function setProp_(k, v) { PROPS.setProperty(k, String(v)); if (_PROP) _PROP[k] = String(v); }
function delProp_(k) { PROPS.deleteProperty(k); if (_PROP) delete _PROP[k]; }

/* ---------- cache: nilai besar dipecah, kunci berversi ---------- */
var CacheX = {
  SZ: 90000,
  get: function (key) {
    try {
      var c = CacheService.getScriptCache(), h = c.get(key); if (h == null) return null;
      if (h.indexOf('__n:') !== 0) return JSON.parse(h);
      var n = +h.slice(4), ks = []; for (var i = 0; i < n; i++) ks.push(key + '#' + i);
      var p = c.getAll(ks), s = ''; for (var j = 0; j < n; j++) { if (p[ks[j]] == null) return null; s += p[ks[j]]; }
      return JSON.parse(s);
    } catch (e) { return null; }
  },
  put: function (key, val, ttl) {
    try {
      var s = JSON.stringify(val), c = CacheService.getScriptCache(); if (s.length <= this.SZ) { c.put(key, s, ttl); return true; }
      var n = Math.ceil(s.length / this.SZ); if (n > 30) return false;
      var m = {}; for (var i = 0; i < n; i++) m[key + '#' + i] = s.substr(i * this.SZ, this.SZ);
      c.putAll(m, ttl); c.put(key, '__n:' + n, ttl); return true;
    } catch (e) { return false; }
  }
};
var _VERS = null;
function acakPendek_() { return Utilities.getUuid().replace(/-/g, '').slice(0, 10); }
function versi_(s) {
  var c = CacheService.getScriptCache(); if (!_VERS) { var raw = c.get('vers'); _VERS = raw ? JSON.parse(raw) : {}; }
  if (!_VERS[s]) { _VERS[s] = acakPendek_(); c.put('vers', JSON.stringify(_VERS), 21600); }
  return _VERS[s];
}
function naikkanVersi_(daftar) {
  var c = CacheService.getScriptCache(), raw = c.get('vers'); _VERS = raw ? JSON.parse(raw) : {};
  daftar.forEach(function (s) { _VERS[s] = acakPendek_(); }); c.put('vers', JSON.stringify(_VERS), 21600);
}
/* Jalankan dari editor setelah mengubah data langsung di Google Sheets. */
function bersihkanCache() { CacheService.getScriptCache().remove('vers'); _VERS = null; _DB = {}; }

/* ---------- database: seluruh tab di memori, ditulis sekali di akhir ---------- */
var _SS = null, _DB = {}, _PEND = {}, _NQ = 0, _MEMO = {}, _UBAH = 0, _UBT = {};
function ss_() { if (!_SS) { var id = prop_('SPREADSHEET_ID'); if (!id) throw galat_('BELUM_SETUP', 'Database belum dibuat. Jalankan fungsi setupAplikasi di Apps Script.'); _SS = SpreadsheetApp.openById(id); } return _SS; }
function sheet_(t) { var s = ss_().getSheetByName(t); if (!s) throw galat_('BELUM_SETUP', 'Tab ' + t + ' tidak ada. Jalankan fungsi migrasiSkema.'); return s; }
function kolom_(t) { return SKEMA[t].split(' ').map(function (k) { return k.replace('#', ''); }); }
function keTeks_(v) {
  if (v instanceof Date) { var z = Session.getScriptTimeZone(), j = Utilities.formatDate(v, z, 'HH:mm:ss'); return Utilities.formatDate(v, z, j === '00:00:00' ? 'yyyy-MM-dd' : "yyyy-MM-dd'T'HH:mm:ss"); }
  if (typeof v === 'string' && /^'[=+\-@]/.test(v)) return v.slice(1);
  return v;
}
function jadiObjek_(head, rows) {
  return rows.map(function (r) { var o = {}, isi = false; for (var j = 0; j < head.length; j++) { var v = r[j]; o[head[j]] = v === undefined || v === null ? '' : v; if (v !== '' && v !== undefined && v !== null) isi = true; } if (!isi) o.__kosong = true; return o; });
}
function muat_(t) {
  if (_DB[t]) return _DB[t];
  var key = 't_' + t + '_' + versi_('tab_' + t), hit = TABEL_TAMBAH[t] ? null : CacheX.get(key), head, rows;
  if (hit) { head = hit.h; rows = hit.r; }
  else {
    var sh = sheet_(t), last = sh.getLastRow(), lc = Math.max(1, sh.getLastColumn()), mulai = 2;
    head = sh.getRange(1, 1, 1, lc).getValues()[0].map(String);
    if (TABEL_TAMBAH[t] && last > 4001) mulai = last - 3999;          // tab log: cukup 4.000 baris terakhir
    rows = last >= mulai ? sh.getRange(mulai, 1, last - mulai + 1, lc).getValues().map(function (r) { return r.map(keTeks_); }) : [];
    if (!TABEL_TAMBAH[t]) CacheX.put(key, { h: head, r: rows }, 3600);
  }
  return (_DB[t] = { h: head, r: jadiObjek_(head, rows), n0: rows.length, idx: null, nIdx: -1 });
}
function idx_(t) { var d = muat_(t), k = d.h[0]; if (!d.idx || d.nIdx !== d.r.length) { d.idx = {}; d.r.forEach(function (o, i) { if (o[k] !== '' && o[k] !== undefined) d.idx[o[k]] = i; }); d.nIdx = d.r.length; } return d.idx; }
function sel_(v) {                                       // aman dari penyisipan rumus, panjang dibatasi
  if (v === null || v === undefined) return ''; if (typeof v === 'boolean') return v ? 1 : 0; if (typeof v === 'object') v = JSON.stringify(v);
  if (typeof v === 'string') { if (v.length > 49000) v = v.slice(0, 49000); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; }
  return v;
}
var DB = {
  semua: function (t) { return muat_(t).r.filter(function (r) { return !r.__kosong; }); },
  ambil: function (t, id) { var i = idx_(t)[id]; return i === undefined ? null : muat_(t).r[i]; },
  tambah: function (t, rows) {
    _UBAH++; _UBT[t] = (_UBT[t] || 0) + 1; var p = _PEND[t] = _PEND[t] || { tambah: [], ubah: {} };
    var kol = kolom_(t); rows.forEach(function (r) { kol.forEach(function (k) { if (r[k] === undefined || r[k] === null) r[k] = ''; }); p.tambah.push(r); if (!TABEL_TAMBAH[t]) muat_(t).r.push(r); });
    return rows[0];
  },
  ubah: function (t, id, isi) {
    var d = muat_(t), i = idx_(t)[id]; if (i === undefined) throw galat_('NOT_FOUND', 'Data tidak ditemukan.');
    Object.keys(isi).forEach(function (k) { d.r[i][k] = isi[k] === null || isi[k] === undefined ? '' : isi[k]; }); _UBAH++; _UBT[t] = (_UBT[t] || 0) + 1;
    var p = _PEND[t] = _PEND[t] || { tambah: [], ubah: {} }; if (i < d.n0) p.ubah[i] = 1; return d.r[i];
  }
};
/* Memo per eksekusi: gugur bila tabel t berubah (atau tabel mana pun bila t kosong). */
function memo_(k, fn, t) { var m = _MEMO[k], u = t ? _UBT[t] || 0 : _UBAH; if (!m || m.u !== u) { var v = fn(); m = _MEMO[k] = { u: t ? _UBT[t] || 0 : _UBAH, v: v }; } return m.v; }
function kelompok_(t, kol, saring) { return memo_('g_' + t + '_' + kol, function () { var o = {}; DB.semua(t).forEach(function (r) { if (saring && !saring(r)) return; (o[r[kol]] = o[r[kol]] || []).push(r); }); return o; }, t); }

function flush_() {
  var kena = [];
  Object.keys(_PEND).forEach(function (t) {
    var p = _PEND[t], sh = sheet_(t);
    if (TABEL_TAMBAH[t]) {
      if (!p.tambah.length) return; var kl = kolom_(t), aw = sh.getLastRow() + 1, mx = sh.getMaxRows(); if (aw + p.tambah.length - 1 > mx) sh.insertRowsAfter(mx, p.tambah.length + 500);
      sh.getRange(aw, 1, p.tambah.length, kl.length).setValues(p.tambah.map(function (r) { return kl.map(function (c) { return sel_(r[c]); }); })); kena.push(t); return;
    }
    var d = muat_(t), head = d.h, baris = function (r) { return head.map(function (c) { return c ? sel_(r[c]) : ''; }); };
    var ix = Object.keys(p.ubah).map(Number).sort(function (a, b) { return a - b; }), i = 0;
    while (i < ix.length) { var a = ix[i], b = a; while (i + 1 < ix.length && ix[i + 1] - b <= 1) { i++; b = ix[i]; } sh.getRange(a + 2, 1, b - a + 1, head.length).setValues(d.r.slice(a, b + 1).map(baris)); i++; }
    if (p.tambah.length) {
      var mulai = d.n0 + 2, perlu = mulai + p.tambah.length - 1, maks = sh.getMaxRows(); if (perlu > maks) sh.insertRowsAfter(maks, perlu - maks + 500);
      sh.getRange(mulai, 1, p.tambah.length, head.length).setValues(p.tambah.map(baris)); d.n0 = d.r.length;
    }
    kena.push(t);
  });
  _PEND = {}; if (!kena.length) return;
  var vs = kena.map(function (t) { return 'tab_' + t; }); if (kena.some(function (t) { return !TABEL_DIAM[t]; })) vs.push('data');
  naikkanVersi_(vs);
  kena.forEach(function (t) { if (TABEL_TAMBAH[t]) return; var d = _DB[t]; CacheX.put('t_' + t + '_' + versi_('tab_' + t), { h: d.h, r: d.r.map(function (o) { return d.h.map(function (c) { return o[c]; }); }) }, 3600); });
}

/* ---------- kunci: hanya untuk menulis ---------- */
var _KUNCI = false;
function kunci_(fn) {
  if (_KUNCI) return fn();
  var l = LockService.getScriptLock(); if (!l.tryLock(20000)) throw galat_('SERVER_BUSY', 'Server sedang sibuk. Mencoba lagi otomatis.');
  _KUNCI = true;
  try { _DB = {}; _VERS = null; _MEMO = {}; var r = fn(); flush_(); return r; }
  catch (e) { _PEND = {}; _DB = {}; _MEMO = {}; throw e; }
  finally { _KUNCI = false; l.releaseLock(); }
}

/* ---------- pengatur alur: token → izin → jalankan → catat ---------- */
function jalankan_(req) {
  var a = A[req.action], p = req.payload || {}, kc = null, ctx = { user: null, tokenBaru: '' };
  try {
    if (!a) throw galat_('VALIDATION', 'Aksi tidak dikenal.');
    if (!a.publik) {
      ctx = sesi_(req.token); if (!ctx) throw galat_('AUTH_REQUIRED', 'Sesi berakhir. Silakan masuk lagi.');
      if (ctx.user.wajib_ganti && !a.bebas) throw galat_('WAJIB_GANTI', 'Buat password baru terlebih dahulu.');
      if (a.owner && ctx.user.id_peran !== 'OWNER') throw galat_('FORBIDDEN', 'Hanya Owner yang boleh membuka bagian ini.');
      if (a.izin && !boleh_(ctx, a.izin[0], a.izin[1])) throw galat_('FORBIDDEN', 'Peran Anda tidak punya izin untuk tindakan ini.');
    }
    if (!a.tulis && CACHE_AKSI[req.action] && !p._fresh) {
      kc = 'r_' + versi_('data') + '_' + (ctx.user ? ctx.user.id_user : 'publik') + '_' + req.action + '_' + hariIni_() + '_' + hashPendek_(JSON.stringify(p));
      var hit = CacheX.get(kc); if (hit) return selesai_({ ok: true, data: hit.d, cached: true }, ctx);
    }
    delete p._fresh;
    var data = a.tulis ? kunci_(function () { return a.fn(ctx, p); }) : a.fn(ctx, p);
    if (!a.tulis && Object.keys(_PEND).length) kunciFlush_();
    if (kc) CacheX.put(kc, { d: data }, 300);
    return selesai_({ ok: true, data: data === undefined ? true : data }, ctx);
  } catch (e) {
    if (!e.code) console.error(req.action + ': ' + (e.stack || e.message));
    return { ok: false, error: { code: e.code || 'SERVER', message: e.code ? e.message : 'Terjadi kesalahan di server. Coba lagi.', fields: e.fields } };
  }
}
function selesai_(r, ctx) { if (ctx && ctx.tokenBaru) r.tokenBaru = ctx.tokenBaru; return r; }
function kunciFlush_() { var l = LockService.getScriptLock(); if (!l.tryLock(15000)) return; try { flush_(); } finally { l.releaseLock(); } }

/* ---------- kriptografi ---------- */
var K256 = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
/* SHA-256 murni untuk teks ASCII/UTF-8. Dipakai berulang untuk password (jauh lebih cepat daripada memanggil Utilities ribuan kali). */
function sha256_(teks) {
  var s = unescape(encodeURIComponent(teks)), l = s.length, n = ((l + 72) >> 6) << 4, m = new Array(n), i; for (i = 0; i < n; i++) m[i] = 0;
  for (i = 0; i < l; i++) m[i >> 2] |= s.charCodeAt(i) << (24 - (i & 3) * 8); m[l >> 2] |= 0x80 << (24 - (l & 3) * 8); m[n - 1] = l * 8;
  var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19], w = new Array(64);
  for (var o = 0; o < n; o += 16) {
    var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
    for (i = 0; i < 64; i++) {
      if (i < 16) w[i] = m[o + i]; else { var x = w[i - 15], y = w[i - 2]; w[i] = (w[i - 16] + (((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3)) + w[i - 7] + (((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10))) | 0; }
      var t1 = (h + (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) + ((e & f) ^ (~e & g)) + K256[i] + w[i]) | 0, t2 = ((((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    H = [(H[0] + a) | 0, (H[1] + b) | 0, (H[2] + c) | 0, (H[3] + d) | 0, (H[4] + e) | 0, (H[5] + f) | 0, (H[6] + g) | 0, (H[7] + h) | 0];
  }
  return H.map(function (v) { return ('0000000' + (v >>> 0).toString(16)).slice(-8); }).join('');
}
function hashSandi_(sandi, salt) { var h = sha256_(salt + '|' + sandi); for (var i = 0; i < 3000; i++) h = sha256_(h + salt); return h; }
function sama_(a, b) { a = String(a); b = String(b); if (a.length !== b.length) return false; var r = 0; for (var i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
function byteAcak_(n) { var o = []; while (o.length < n) Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid()).forEach(function (b) { o.push(b & 255); }); return o.slice(0, n); }
function acak_(n, huruf) { huruf = huruf || 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'; return byteAcak_(n).map(function (b) { return huruf[b % huruf.length]; }).join(''); }
function sandiAcak_() { var s = acak_(10); return /\d/.test(s) && /[a-z]/.test(s) && /[A-Z]/.test(s) ? s : sandiAcak_(); }
function hashPendek_(s) { return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s)).slice(0, 18); }

/* ---------- sesi: token HMAC tanpa penyimpanan, bisa dicabut lewat sesi_sejak ---------- */
function rahasia_() { var s = prop_('SESSION_SECRET'); if (!s) { s = acak_(64); setProp_('SESSION_SECRET', s); } return s; }
function ttd_(s) { return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(s, rahasia_())).replace(/=+$/, ''); }
function buatToken_(u, ingat) {
  var kini = Date.now(), lama = ingat ? 30 * 864e5 : Number(aturan_('lama_sesi_jam')) * 36e5;
  var b = Utilities.base64EncodeWebSafe(JSON.stringify({ u: u.id_user, i: kini, x: kini + lama, g: ingat ? 1 : 0 })).replace(/=+$/, ''); return b + '.' + ttd_(b);
}
function sesi_(token) {
  try {
    var p = String(token || '').split('.'); if (p.length !== 2 || !sama_(ttd_(p[0]), p[1])) return null;
    var b = p[0]; while (b.length % 4) b += '='; var d = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(b)).getDataAsString()), kini = Date.now();
    if (!d.x || d.x < kini) return null; var u = DB.ambil('USERS', d.u); if (!u || !Number(u.aktif) || d.i < Number(u.sesi_sejak || 0)) return null;
    var ctx = { user: u, tokenBaru: '', ingat: !!d.g }; if (kini - d.i > (d.x - d.i) / 2) ctx.tokenBaru = buatToken_(u, d.g); return ctx;
  } catch (e) { return null; }
}
/* Semua rahasia bisa diputar: seluruh pengguna harus masuk ulang. */
function rotasiRahasiaSesi() { setProp_('SESSION_SECRET', acak_(64)); Logger.log('Rahasia sesi diganti. Semua pengguna harus masuk ulang.'); }

/* ---------- izin, aturan, waktu, catatan ---------- */
function izinPeran_(id) {
  return memo_('izin_' + id, function () {
    var o = {}; MENU.forEach(function (m) { o[m] = {}; AKSI_IZIN.forEach(function (a) { o[m][a] = id === 'OWNER' ? 1 : 0; }); }); if (id === 'OWNER') return o;
    var p = DB.ambil('PERAN', id), z = {}; try { z = JSON.parse((p && Number(p.aktif) && p.izin) || '{}'); } catch (e) { }
    MENU.forEach(function (m) { String(z[m] || '').split(' ').forEach(function (a) { if (a && o[m][a] !== undefined) o[m][a] = 1; }); }); return o;
  });
}
function boleh_(ctx, menu, aksi) { return !!(ctx.user && izinPeran_(ctx.user.id_peran)[menu] && izinPeran_(ctx.user.id_peran)[menu][aksi]); }
function wajibBoleh_(ctx, menu, aksi) { if (!boleh_(ctx, menu, aksi)) throw galat_('FORBIDDEN', 'Peran Anda tidak punya izin untuk tindakan ini.'); }
function owner_(ctx) { return ctx.user.id_peran === 'OWNER'; }
function aturan_(k) { return memo_('aturan', function () { var o = {}; Object.keys(ATURAN_BAWAAN).forEach(function (x) { o[x] = ATURAN_BAWAAN[x]; }); DB.semua('ATURAN').forEach(function (r) { if (o[r.kunci] !== undefined) o[r.kunci] = String(r.nilai); }); return o; })[k]; }
var _PALSU = '';                                         // hanya dipakai pembuat data contoh untuk mengisi riwayat hari lalu
function hariIni_() { if (_PALSU) return _PALSU.slice(0, 10); return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd'); }
function kini_() { if (_PALSU) return _PALSU; return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd'T'HH:mm:ss"); }
function idBaru_(awalan) { return awalan + Date.now().toString(36).toUpperCase().slice(-7) + acak_(4, 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'); }
function teks_(v, maks) { return String(v === null || v === undefined ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, maks || 200); }
function catat_(ctx, aksi, id, lama, baru, alasan) {
  DB.tambah('LOG_AKTIVITAS', [{ id_log: idBaru_('G'), waktu: kini_(), id_user: ctx && ctx.user ? ctx.user.id_user : 'SISTEM', aksi: aksi, id_data: id || '', nilai_lama: teks_(typeof lama === 'object' && lama ? JSON.stringify(lama) : lama, 1500), nilai_baru: teks_(typeof baru === 'object' && baru ? JSON.stringify(baru) : baru, 1500), alasan: teks_(alasan, 500) }]);
}

/* ---------- antrean: email & PDF tidak pernah menahan respons ---------- */
function antre_(jenis, tujuan, judul, isi) { DB.tambah('ANTREAN', [{ id_antrean: idBaru_('Q'), jenis: jenis, tujuan: tujuan, judul: judul, isi: isi, status: 'Antre', percobaan: 0, dibuat: kini_() }]); if (jenis === 'email') _NQ++; }
function prosesAntrean_(jenis, maks) {
  var kerja = kunci_(function () {
    var d = DB.semua('ANTREAN').filter(function (q) { return q.status === 'Antre' && (!jenis || q.jenis === jenis) && Number(q.percobaan) < 3; }).slice(0, maks || 10);
    d.forEach(function (q) { DB.ubah('ANTREAN', q.id_antrean, { status: 'Proses', percobaan: Number(q.percobaan) + 1 }); }); return d.map(function (q) { return { id: q.id_antrean, jenis: q.jenis, tujuan: q.tujuan, judul: q.judul, isi: q.isi }; });
  });
  if (!kerja.length) return 0;
  var hasil = kerja.map(function (q) { try { if (q.jenis === 'email') kirimEmail_(q.tujuan, q.judul, q.isi); else if (q.jenis === 'pdf') arsipPdfLaporan_(q.tujuan); return { id: q.id, ok: true }; } catch (e) { return { id: q.id, ok: false, m: e.message }; } });
  kunci_(function () { hasil.forEach(function (h) { var q = DB.ambil('ANTREAN', h.id); if (!q) return; DB.ubah('ANTREAN', h.id, h.ok ? { status: 'Selesai', selesai: kini_(), isi: '', galat: '' } : { status: Number(q.percobaan) >= 3 ? 'Gagal' : 'Antre', galat: teks_(h.m, 300) }); }); });
  return hasil.length;
}
function kirimEmail_(ke, judul, isi) {
  if (!ke) return; var nm = aturan_('usaha_nama');
  MailApp.sendEmail({ to: ke, subject: judul, name: nm + ' Kas Harian', body: String(isi).replace(/<br>/g, '\n').replace(/<[^>]+>/g, ''),
    htmlBody: '<div style="font:15px/1.6 Arial,sans-serif;color:#17213A;max-width:520px;margin:auto;padding:24px"><div style="border-left:5px solid #FD6502;padding-left:12px;font-weight:bold;color:#021C57;font-size:17px">' + escHtml_(nm) + ' Kas Harian</div><div style="padding:18px 0">' + isi + '</div><div style="color:#5B6678;font-size:12px;border-top:1px solid #E6EBF4;padding-top:12px">Email otomatis. Tidak perlu dibalas.</div></div>' });
}
function escHtml_(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
A['antrean.kuras'] = { publik: true, fn: function () { prosesAntrean_('email', 5); return true; } };

function hangatkan_(asal) {
  if (!prop_('SPREADSHEET_ID')) return 'belum setup';
  var c = CacheService.getScriptCache(), f = 'hangat_' + asal; if (c.get(f)) return 'lewati'; c.put(f, '1', 55);
  ['USERS', 'PERAN', 'ATURAN', 'LAPORAN_HARIAN', 'BELANJA', 'OPERASIONAL', 'PENCAIRAN', 'PEMBAYARAN', 'NAMA_BELANJA', 'DAPUR'].forEach(muat_); return 'ok';
}

/* ===== Akun.gs ===== */
/* =====================================================================
 * Akun.gs — Masuk, lupa password (OTP), ganti password, PIN tanda tangan,
 * pengguna, peran, dan aturan aplikasi.
 * ===================================================================== */
var A = typeof A === 'undefined' ? {} : A;                                  // daftar aksi API, dibagi semua berkas (urutan berkas bebas)
var PESAN_LOGIN = 'Username atau password salah.';
function cariUser_(username) { var k = String(username || '').trim().toLowerCase(); return k ? DB.semua('USERS').filter(function (u) { return String(u.username).toLowerCase() === k; })[0] || null : null; }
function meDari_(u) { var p = DB.ambil('PERAN', u.id_peran); return { id: u.id_user, username: u.username, nama: u.nama, email: u.email, jabatan: u.jabatan || (p ? p.nama_peran : ''), peran: u.id_peran, nama_peran: p ? p.nama_peran : '', owner: u.id_peran === 'OWNER', punya_pin: !!u.pin_hash, wajib_ganti: !!Number(u.wajib_ganti) }; }
function ujiSandi_(s, u) {
  s = String(s || ''); if (s.length < 8) tolak_('Password minimal 8 karakter.', { baru: 'Minimal 8 karakter.' });
  if (s.length > 100 || !/[A-Za-z]/.test(s) || !/\d/.test(s)) tolak_('Password harus memuat huruf dan angka.', { baru: 'Harus memuat huruf dan angka.' });
  if (u && s.toLowerCase() === String(u.username).toLowerCase()) tolak_('Password tidak boleh sama dengan username.', { baru: 'Tidak boleh sama dengan username.' });
}
function setSandi_(id, sandi, wajib) { var salt = acak_(20); return DB.ubah('USERS', id, { salt: salt, password_hash: hashSandi_(sandi, salt), wajib_ganti: wajib ? 1 : 0, gagal_login: 0, terkunci_sampai: 0, sesi_sejak: Date.now() }); }
function sisaMenit_(sampai) { return Math.max(1, Math.ceil((Number(sampai) - Date.now()) / 60000)); }

A['app.info'] = { publik: true, fn: function () { var o = { versi: APP_VERSI }; ATURAN_PUBLIK.forEach(function (k) { o[k] = aturan_(k); }); return o; } };

A['auth.login'] = { publik: true, fn: function (ctx, p) {
  var nama = teks_(p.username, 60).toLowerCase(), sandi = String(p.sandi || '').slice(0, 100), c = CacheService.getScriptCache(), batas = Number(aturan_('batas_gagal')), menit = Number(aturan_('menit_kunci'));
  if (!nama || !sandi) tolak_('Isi username dan password.', { username: nama ? '' : 'Wajib diisi.', sandi: sandi ? '' : 'Wajib diisi.' });
  var u = cariUser_(nama), kk = 'gagal_' + hashPendek_(nama), maya = JSON.parse(c.get(kk) || '{"n":0,"s":0}');
  var kunci = u ? Number(u.terkunci_sampai) : maya.s; if (kunci > Date.now()) throw galat_('LOCKED', 'Akun dikunci sementara. Coba lagi ' + sisaMenit_(kunci) + ' menit lagi.');
  var ok = sama_(hashSandi_(sandi, u ? u.salt : 'tanpa-akun'), u ? u.password_hash : 'x');          // waktu proses sama walau username tidak ada
  if (!ok || !u || !Number(u.aktif)) {
    var n = (u ? Number(u.gagal_login) : maya.n) + 1, dikunci = n >= batas, sampai = dikunci ? Date.now() + menit * 60000 : 0;
    if (u) kunci_(function () { DB.ubah('USERS', u.id_user, { gagal_login: dikunci ? 0 : n, terkunci_sampai: sampai }); catat_({ user: u }, dikunci ? 'Akun dikunci' : 'Gagal masuk', u.id_user, '', '', 'Percobaan ke-' + n); });
    else c.put(kk, JSON.stringify({ n: dikunci ? 0 : n, s: sampai }), menit * 60);
    throw dikunci ? galat_('LOCKED', 'Terlalu banyak percobaan. Akun dikunci ' + menit + ' menit.') : galat_('LOGIN', PESAN_LOGIN + (n >= batas - 2 ? ' Sisa percobaan: ' + (batas - n) + '.' : ''));
  }
  if (Number(u.gagal_login) || Number(u.terkunci_sampai)) kunci_(function () { u = DB.ubah('USERS', u.id_user, { gagal_login: 0, terkunci_sampai: 0 }); });
  catat_({ user: u }, 'Masuk', u.id_user);
  return { token: buatToken_(u, !!p.ingat), me: meDari_(u) };
} };

/* Lupa password: respons selalu sama, terdaftar atau tidak. */
var PESAN_OTP = 'Bila username terdaftar, kode 6 digit sudah dikirim ke emailnya. Kode berlaku 10 menit.';
A['auth.lupa'] = { publik: true, fn: function (ctx, p) {
  var nama = teks_(p.username, 60); if (!nama) tolak_('Isi username Anda.', { username: 'Wajib diisi.' });
  var u = cariUser_(nama), kirim = null, kode = acak_(6, '0123456789'), salt = acak_(12), h = hashSandi_(kode, salt);
  if (u && Number(u.aktif) && u.email) kunci_(function () {
    var o = DB.ambil('OTP_RESET', u.id_user), kini = Date.now(), jam = o && kini - Number(o.diminta) < 36e5;
    if (o && (kini - Number(o.diminta) < 60000 || (jam && Number(o.jumlah) >= 5))) return;           // maks. 1 per menit, 5 per jam
    var isi = { otp_hash: h, salt: salt, kedaluwarsa: kini + 600000, percobaan: 0, diminta: kini, jumlah: jam ? Number(o.jumlah) + 1 : 1 };
    if (o) DB.ubah('OTP_RESET', u.id_user, isi); else { isi.id_user = u.id_user; DB.tambah('OTP_RESET', [isi]); }
    catat_({ user: u }, 'Minta kode OTP', u.id_user); kirim = u;
  });
  if (kirim) try { kirimEmail_(kirim.email, 'Kode reset password: ' + kode, 'Halo ' + escHtml_(kirim.nama) + ',<br><br>Kode untuk membuat password baru:<br><br><b style="font-size:28px;letter-spacing:6px;color:#021C57">' + kode + '</b><br><br>Berlaku 10 menit. Abaikan email ini bila Anda tidak memintanya.'); } catch (e) { console.error('OTP: ' + e.message); }
  else Utilities.sleep(400 + byteAcak_(1)[0] * 3);
  return { pesan: PESAN_OTP };
} };
function cekOtp_(p, pakai) {
  var u = cariUser_(p.username), o = u && DB.ambil('OTP_RESET', u.id_user), salah = 'Kode salah atau sudah kedaluwarsa.';
  if (!o || !o.otp_hash || Number(o.kedaluwarsa) < Date.now() || Number(o.percobaan) >= 5) throw galat_('OTP', salah);
  if (!sama_(hashSandi_(String(p.kode || '').replace(/\D/g, ''), o.salt), o.otp_hash)) { DB.ubah('OTP_RESET', u.id_user, { percobaan: Number(o.percobaan) + 1 }); flush_(); throw galat_('OTP', salah); }
  if (pakai) DB.ubah('OTP_RESET', u.id_user, { otp_hash: '', salt: '', kedaluwarsa: 0 }); return u;
}
A['auth.cekOtp'] = { publik: true, tulis: true, fn: function (ctx, p) { cekOtp_(p, false); return true; } };
A['auth.sandiBaru'] = { publik: true, tulis: true, fn: function (ctx, p) { ujiSandi_(p.baru, { username: p.username }); var u = cekOtp_(p, true); setSandi_(u.id_user, p.baru, false); catat_({ user: u }, 'Reset password lewat OTP', u.id_user); return { pesan: 'Password baru tersimpan. Silakan masuk.' }; } };

A['auth.gantiSandi'] = { tulis: true, bebas: true, fn: function (ctx, p) {
  var u = ctx.user; if (!Number(u.wajib_ganti) && !sama_(hashSandi_(String(p.lama || ''), u.salt), u.password_hash)) tolak_('Password lama salah.', { lama: 'Password lama salah.' });
  ujiSandi_(p.baru, u); if (sama_(hashSandi_(String(p.baru), u.salt), u.password_hash)) tolak_('Password baru harus berbeda dari yang lama.', { baru: 'Harus berbeda dari yang lama.' });
  u = setSandi_(u.id_user, p.baru, false); catat_(ctx, 'Ganti password', u.id_user); return { token: buatToken_(u, ctx.ingat), me: meDari_(u) };
} };
A['auth.keluarSemua'] = { tulis: true, bebas: true, fn: function (ctx) { DB.ubah('USERS', ctx.user.id_user, { sesi_sejak: Date.now() + 1 }); catat_(ctx, 'Keluar dari semua perangkat', ctx.user.id_user); return true; } };
A['auth.profil'] = { tulis: true, fn: function (ctx, p) {
  var isi = { nama: teks_(p.nama, 60), email: teks_(p.email, 100).toLowerCase(), jabatan: teks_(p.jabatan, 60) };
  if (!isi.nama) tolak_('Nama wajib diisi.', { nama: 'Wajib diisi.' }); ujiEmail_(isi.email);
  var l = ctx.user, lama = l.nama + ' · ' + l.email; var u = DB.ubah('USERS', l.id_user, isi); catat_(ctx, 'Ubah profil', u.id_user, lama, isi.nama + ' · ' + isi.email); return meDari_(u);
} };
function ujiEmail_(e) { if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) tolak_('Email tidak valid.', { email: 'Email tidak valid. Email dipakai untuk reset password.' }); }

/* PIN 6 digit untuk menandatangani dokumen ber-QR. */
A['auth.pin'] = { tulis: true, fn: function (ctx, p) {
  var u = ctx.user, pin = String(p.pin || ''); if (!sama_(hashSandi_(String(p.sandi || ''), u.salt), u.password_hash)) tolak_('Password salah.', { sandi: 'Password salah.' });
  if (!/^\d{6}$/.test(pin)) tolak_('PIN harus 6 angka.', { pin: 'Harus 6 angka.' }); if (/^(\d)\1{5}$/.test(pin) || '0123456789 9876543210'.indexOf(pin) > -1) tolak_('PIN terlalu mudah ditebak.', { pin: 'Jangan pakai angka kembar atau berurutan.' });
  var s = acak_(16); DB.ubah('USERS', u.id_user, { pin_salt: s, pin_hash: hashSandi_(pin, s), gagal_pin: 0, pin_terkunci: 0 }); catat_(ctx, 'Atur PIN tanda tangan', u.id_user); return true;
} };
function cekPin_(ctx, pin) {
  var u = DB.ambil('USERS', ctx.user.id_user); if (!u.pin_hash) throw galat_('PIN_BELUM', 'PIN tanda tangan belum dibuat. Buat dulu di Pengaturan, Akun saya.');
  if (Number(u.pin_terkunci) > Date.now()) throw galat_('LOCKED', 'PIN dikunci. Coba lagi ' + sisaMenit_(u.pin_terkunci) + ' menit lagi.');
  if (!sama_(hashSandi_(String(pin || ''), u.pin_salt), u.pin_hash)) { var n = Number(u.gagal_pin) + 1; DB.ubah('USERS', u.id_user, n >= 5 ? { gagal_pin: 0, pin_terkunci: Date.now() + 9e5 } : { gagal_pin: n }); flush_(); tolak_(n >= 5 ? 'PIN salah 5 kali. Dikunci 15 menit.' : 'PIN salah.', { pin: 'PIN salah. Sisa percobaan: ' + (5 - n) }); }
  if (Number(u.gagal_pin)) DB.ubah('USERS', u.id_user, { gagal_pin: 0 });
}

/* Satu panggilan untuk seluruh kerangka aplikasi. */
A['auth.boot'] = { bebas: true, fn: function (ctx) {
  var me = meDari_(ctx.user), a = {}; ['usaha_nama', 'usaha_logo', 'usaha_alamat', 'usaha_wa', 'hari_awal_minggu', 'hari_akhir_minggu', 'batas_mundur', 'kunci_setelah_setuju', 'url_app'].forEach(function (k) { a[k] = aturan_(k); });
  return { me: me, izin: izinPeran_(ctx.user.id_peran), aturan: a, hari_ini: hariIni_(), zona: Session.getScriptTimeZone(), versi: APP_VERSI, tanda: me.wajib_ganti ? {} : tandaMenu_(ctx) };
} };

/* ---------- pengguna & peran (khusus Owner) ---------- */
A['pengguna.data'] = { owner: true, fn: function () {
  var masuk = {}; DB.semua('LOG_AKTIVITAS').forEach(function (l) { if (l.aksi === 'Masuk') masuk[l.id_user] = l.waktu; });
  return { pengguna: DB.semua('USERS').map(function (u) { var m = meDari_(u); m.aktif = !!Number(u.aktif); m.terkunci = Number(u.terkunci_sampai) > Date.now(); m.masuk = masuk[u.id_user] || ''; return m; }),
    peran: DB.semua('PERAN').filter(function (r) { return Number(r.aktif); }).map(function (r) { return { id: r.id_peran, nama: r.nama_peran, bawaan: !!Number(r.bawaan), izin: izinPeran_(r.id_peran), dipakai: DB.semua('USERS').filter(function (u) { return u.id_peran === r.id_peran && Number(u.aktif); }).length }; }) };
} };
function ownerAktif_() { return DB.semua('USERS').filter(function (u) { return u.id_peran === 'OWNER' && Number(u.aktif); }); }
function jagaOwner_(u, peranBaru, aktifBaru) { if (u.id_peran === 'OWNER' && Number(u.aktif) && (peranBaru !== 'OWNER' || !aktifBaru) && ownerAktif_().length <= 1) throw galat_('FORBIDDEN', 'Ini akun Owner terakhir. Tidak bisa dinonaktifkan atau diganti perannya.'); }
A['pengguna.simpan'] = { owner: true, tulis: true, fn: function (ctx, p) {
  var isi = { nama: teks_(p.nama, 60), username: teks_(p.username, 30).toLowerCase(), email: teks_(p.email, 100).toLowerCase(), jabatan: teks_(p.jabatan, 60), id_peran: teks_(p.peran, 30), aktif: p.aktif === false ? 0 : 1 }, f = {};
  if (!isi.nama) f.nama = 'Wajib diisi.'; if (!/^[a-z0-9._-]{3,30}$/.test(isi.username)) f.username = '3 sampai 30 karakter: huruf kecil, angka, titik, atau garis.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(isi.email)) f.email = 'Email tidak valid.'; var pr = DB.ambil('PERAN', isi.id_peran); if (!pr || !Number(pr.aktif)) f.peran = 'Pilih peran.';
  var kembar = cariUser_(isi.username); if (kembar && kembar.id_user !== p.id) f.username = 'Username sudah dipakai.'; if (Object.keys(f).length) tolak_('Periksa isian yang ditandai.', f);
  if (p.id) {
    var u = DB.ambil('USERS', p.id); if (!u) throw galat_('NOT_FOUND', 'Pengguna tidak ditemukan.'); jagaOwner_(u, isi.id_peran, isi.aktif);
    var lama = [u.nama, u.username, u.email, u.id_peran, Number(u.aktif) ? 'Aktif' : 'Nonaktif'].join(' · '); if (!isi.aktif && Number(u.aktif)) isi.sesi_sejak = Date.now();
    DB.ubah('USERS', p.id, isi); catat_(ctx, 'Ubah pengguna', p.id, lama, [isi.nama, isi.username, isi.email, isi.id_peran, isi.aktif ? 'Aktif' : 'Nonaktif'].join(' · ')); return { id: p.id };
  }
  var sandi = sandiAcak_(); isi.id_user = idBaru_('U'); isi.dibuat = kini_(); isi.gagal_login = 0; DB.tambah('USERS', [isi]); setSandi_(isi.id_user, sandi, true);
  catat_(ctx, 'Tambah pengguna', isi.id_user, '', isi.nama + ' · ' + isi.username + ' · ' + isi.id_peran); return { id: isi.id_user, sandi_awal: sandi };
} };
A['pengguna.reset'] = { owner: true, tulis: true, fn: function (ctx, p) { var u = DB.ambil('USERS', p.id); if (!u) throw galat_('NOT_FOUND', 'Pengguna tidak ditemukan.'); var s = sandiAcak_(); setSandi_(u.id_user, s, true); catat_(ctx, 'Reset password pengguna', u.id_user, '', u.username); return { sandi_awal: s }; } };
A['peran.simpan'] = { owner: true, tulis: true, fn: function (ctx, p) {
  var nama = teks_(p.nama, 40), z = {}; if (!nama) tolak_('Nama peran wajib diisi.', { nama: 'Wajib diisi.' }); if (p.id === 'OWNER') throw galat_('FORBIDDEN', 'Hak akses Owner tidak bisa diubah.');
  MENU.forEach(function (m) { var d = AKSI_IZIN.filter(function (a) { return p.izin && p.izin[m] && p.izin[m][a]; }); if (d.length && d.indexOf('lihat') < 0) d.unshift('lihat'); if (d.length) z[m] = d.join(' '); });
  if (DB.semua('PERAN').some(function (r) { return Number(r.aktif) && r.id_peran !== p.id && r.nama_peran.toLowerCase() === nama.toLowerCase(); })) tolak_('Nama peran sudah ada.', { nama: 'Sudah ada.' });
  if (p.id) { var r = DB.ambil('PERAN', p.id); if (!r) throw galat_('NOT_FOUND', 'Peran tidak ditemukan.'); var lama = r.nama_peran + ' ' + r.izin; DB.ubah('PERAN', p.id, { nama_peran: nama, izin: JSON.stringify(z) }); catat_(ctx, 'Ubah peran', p.id, lama, nama + ' ' + JSON.stringify(z)); return { id: p.id }; }
  var id = idBaru_('P'); DB.tambah('PERAN', [{ id_peran: id, nama_peran: nama, izin: JSON.stringify(z), bawaan: 0, aktif: 1 }]); catat_(ctx, 'Tambah peran', id, '', nama); return { id: id };
} };
A['peran.hapus'] = { owner: true, tulis: true, fn: function (ctx, p) {
  var r = DB.ambil('PERAN', p.id); if (!r) throw galat_('NOT_FOUND', 'Peran tidak ditemukan.'); if (Number(r.bawaan)) throw galat_('FORBIDDEN', 'Peran bawaan tidak bisa dihapus.');
  if (DB.semua('USERS').some(function (u) { return u.id_peran === p.id; })) tolak_('Masih ada pengguna dengan peran ini. Pindahkan dulu ke peran lain.'); DB.ubah('PERAN', p.id, { aktif: 0 }); catat_(ctx, 'Hapus peran', p.id, r.nama_peran); return true;
} };

/* ---------- aturan aplikasi ---------- */
A['aturan.data'] = { owner: true, fn: function () { var o = {}; Object.keys(ATURAN_BAWAAN).forEach(function (k) { o[k] = aturan_(k); }); return { aturan: o, drive: infoDrive_() }; } };
function simpanAturan_(ctx, k, v) {
  var u = ATURAN_UJI[k]; if (!u) tolak_('Pengaturan tidak dikenal.'); v = String(v === null || v === undefined ? '' : v).trim(); var f = {};
  if (u.min !== undefined) { var n = Number(v); if (v === '' || !isFinite(n) || n < u.min || n > u.maks_n || Math.floor(n) !== n) { f[k] = 'Isi angka ' + u.min + ' sampai ' + HT.ribuan(u.maks_n) + '.'; tolak_(f[k], f); } v = String(n); }
  else { if (u.wajib && !v) { f[k] = 'Wajib diisi.'; tolak_('Periksa isian yang ditandai.', f); } if (v.length > u.maks) { f[k] = 'Terlalu panjang.'; tolak_(f[k], f); } if (u.pola && !u.pola.test(v)) { f[k] = u.pesan; tolak_(u.pesan, f); } }
  var lama = aturan_(k); if (lama === v) return; var r = DB.ambil('ATURAN', k), isi = { nilai: v, diubah_oleh: ctx.user.id_user, waktu: kini_() };
  if (r) DB.ubah('ATURAN', k, isi); else { isi.kunci = k; DB.tambah('ATURAN', [isi]); }
  var logo = k === 'usaha_logo'; catat_(ctx, 'Ubah pengaturan', k, logo ? '(gambar)' : lama, logo ? (v ? '(gambar baru)' : 'dihapus') : v);
}
A['aturan.simpan'] = { owner: true, tulis: true, fn: function (ctx, p) { var a = aturan_('saldo_pertama'); Object.keys(p.isi || {}).forEach(function (k) { simpanAturan_(ctx, k, p.isi[k]); }); if (aturan_('saldo_pertama') !== a) rambatkan_(''); return true; } };

/* ===== Laporan.gs ===== */
/* =====================================================================
 * Laporan.gs — Data master, laporan harian, approval, penyelesaian H+1,
 * dashboard, rekap, dan log. Semua angka dihitung lewat HT.ringkas.
 * ===================================================================== */
var A = typeof A === 'undefined' ? {} : A;                                  // daftar aksi API, dibagi semua berkas (urutan berkas bebas)
function hidup_(r) { return !Number(r.arsip); }
function peta_(t) { return memo_('p_' + t, function () { var o = {}, k = kolom_(t)[0]; DB.semua(t).forEach(function (r) { o[r[k]] = r; }); return o; }, t); }
function namaUser_(id) { var u = peta_('USERS')[id]; return u ? u.nama : id === 'SISTEM' ? 'Sistem' : '-'; }
function anak_(t, idLap) { return (kelompok_(t, 'id_laporan', hidup_)[idLap] || []).slice().sort(function (a, b) { return Number(a.urut) - Number(b.urut); }); }
function bayar_(idBelanja) { return kelompok_('PEMBAYARAN', 'id_belanja', function (r) { return !Number(r.batal); })[idBelanja] || []; }
function totalBayar_(idBelanja, kecuali) { return bayar_(idBelanja).reduce(function (j, b) { return j + (kecuali && b.tanggal === kecuali ? 0 : Number(b.nominal)); }, 0); }
function angkaAtau_(v, d) { return v === '' || v === null || v === undefined ? d : Number(v); }

/* Satu laporan lengkap beserta rincian dan ringkasan angkanya. */
function paket_(l) {
  return memo_('lap_' + l.id_laporan, function () {
    var nm = peta_('NAMA_BELANJA'), dp = peta_('DAPUR');
    var b = anak_('BELANJA', l.id_laporan).map(function (x) { var n = nm[x.id_nama] || {}; return { id: x.id_belanja, id_nama: x.id_nama, nama: n.nama || '(nama dihapus)', jenis: n.jenis || '', pantau: !!Number(n.pantau_margin), metode: x.metode, nominal: angkaAtau_(x.nominal, null), jatuh_tempo: x.jatuh_tempo, ket: x.keterangan, dibayar: x.metode === 'tempo' ? totalBayar_(x.id_belanja) : 0 }; });
    var o = anak_('OPERASIONAL', l.id_laporan).map(function (x) { return { id: x.id_ops, nama: x.nama_biaya, nominal: angkaAtau_(x.nominal, null) }; });
    var c = anak_('PENCAIRAN', l.id_laporan).map(function (x) { return { id: x.id_cair, id_dapur: x.id_dapur, nama: (dp[x.id_dapur] || {}).nama || '(dapur dihapus)', estimasi: angkaAtau_(x.estimasi, null), realisasi: angkaAtau_(x.realisasi, null), potongan: Number(x.potongan || 0), alasan: x.alasan_potongan, tanggal_cair: x.tanggal_cair }; });
    var z = {}; try { z = JSON.parse(l.kosong || '{}'); } catch (e) { }
    var h = { id: l.id_laporan, tanggal: l.tanggal, sisa: Number(l.sisa_kas_sistem || 0), penyesuaian: Number(l.penyesuaian || 0), alasan_penyesuaian: l.alasan_penyesuaian, dana_sistem: Number(l.dana_sistem || 0), dana: Number(l.dana_tambahan || 0), alasan_dana: l.alasan_dana, cair_bm: angkaAtau_(l.cair_beras_minyak, null),
      status: l.status, pembuat: l.dibuat_oleh, nama_pembuat: namaUser_(l.dibuat_oleh), penyetuju: l.disetujui_oleh ? namaUser_(l.disetujui_oleh) : '', waktu_kirim: l.waktu_kirim, waktu_approve: l.waktu_approve, catatan: l.catatan, catatan_revisi: l.catatan_revisi, kosong: z, tinjau: !!Number(l.perlu_tinjau), alasan_tinjau: l.alasan_tinjau, arsip: !!Number(l.arsip), versi: Number(l.versi || 0), diubah: l.diubah, belanja: b, ops: o, cair: c };
    h.r = HT.ringkas(h, b, o, c); return h;
  });
}
function laporanAktif_() { return memo_('lap_aktif', function () { return DB.semua('LAPORAN_HARIAN').filter(hidup_).sort(function (a, b) { return a.tanggal < b.tanggal ? -1 : 1; }); }, 'LAPORAN_HARIAN'); }
function terkirim_() { return laporanAktif_().filter(function (l) { return l.status !== STATUS.DRAFT; }); }
function lapTanggal_(t) { return laporanAktif_().filter(function (l) { return l.tanggal === t; })[0] || null; }

/* Pergerakan uang penyelesaian (dana cair − tempo dibayar) menurut TANGGAL uangnya bergerak. */
function gerak_(dari, sampai) {                          // dari < tanggal ≤ sampai
  var sah = {}; laporanAktif_().forEach(function (l) { sah[l.id_laporan] = 1; });
  var dalam = function (t) { return t && (!dari || t > dari) && t <= sampai; }, g = { diterima: 0, dibayar: 0 }, bl = peta_('BELANJA');
  DB.semua('PENCAIRAN').forEach(function (c) { if (hidup_(c) && sah[c.id_laporan] && c.realisasi !== '' && dalam(c.tanggal_cair)) g.diterima += Number(c.realisasi) - Number(c.potongan || 0); });
  DB.semua('PEMBAYARAN').forEach(function (b) { var x = bl[b.id_belanja]; if (!Number(b.batal) && x && hidup_(x) && sah[x.id_laporan] && dalam(b.tanggal)) g.dibayar += Number(b.nominal); });
  return g;
}
/* Sisa kas dan dana tambahan yang seharusnya untuk sebuah tanggal. */
function dasarKas_(tanggal, idSendiri) {
  var sb = terkirim_().filter(function (l) { return l.tanggal < tanggal && l.id_laporan !== idSendiri; }).pop(), g = gerak_(sb ? sb.tanggal : '', tanggal);
  return { sisa: sb ? paket_(sb).r.saldo_bersih : Number(aturan_('saldo_pertama')), dari: sb ? sb.tanggal : '', diterima: g.diterima, dibayar: g.dibayar, dana: g.diterima - g.dibayar };
}
/* Setelah angka sebuah tanggal berubah: laporan sesudahnya ikut diperbarui, KECUALI yang sudah disetujui (ditandai untuk ditinjau). */
function rambatkan_(sejak) {
  terkirimDanDraft_().forEach(function (l0) {
    if (l0.tanggal < sejak) return; var l = DB.ambil('LAPORAN_HARIAN', l0.id_laporan), d = dasarKas_(l.tanggal, l.id_laporan), sisa = Number(l.sisa_kas_sistem || 0), ds = Number(l.dana_sistem || 0);
    if (d.sisa === sisa && d.dana === ds) { if (Number(l.perlu_tinjau)) DB.ubah('LAPORAN_HARIAN', l.id_laporan, { perlu_tinjau: 0, alasan_tinjau: '' }); return; }
    if (l.status === STATUS.SETUJU) {
      var a = []; if (d.sisa !== sisa) a.push('Sisa kas seharusnya ' + HT.rupiah(d.sisa) + ', tercatat ' + HT.rupiah(sisa)); if (d.dana !== ds) a.push('Sisa penyelesaian seharusnya ' + HT.rupiah(d.dana) + ', tercatat ' + HT.rupiah(ds));
      DB.ubah('LAPORAN_HARIAN', l.id_laporan, { perlu_tinjau: 1, alasan_tinjau: a.join('. ') + '.' }); return;
    }
    var isi = { sisa_kas_sistem: d.sisa, dana_sistem: d.dana, perlu_tinjau: 0, alasan_tinjau: '', versi: Number(l.versi || 0) + 1 }; if (Number(l.dana_tambahan || 0) === ds) isi.dana_tambahan = d.dana; DB.ubah('LAPORAN_HARIAN', l.id_laporan, isi);
  });
}
function terkirimDanDraft_() { return laporanAktif_().slice(); }

/* ---------- data master ---------- */
var JENIS = { barang: 'Barang', orang: 'Orang', toko: 'Toko' };
function cariNama_(t, nama) { var k = HT.kunciNama(nama); return DB.semua(t).filter(function (n) { return hidup_(n) && HT.kunciNama(n.nama) === k; })[0] || null; }
function namaCepat_(ctx, nama, metode) {
  nama = teks_(nama, 60); if (!HT.kunciNama(nama)) return null; var n = cariNama_('NAMA_BELANJA', nama); if (n) return n; wajibBoleh_(ctx, 'master', 'tambah');
  n = { id_nama: idBaru_('N'), nama: nama, jenis: metode === 'tempo' ? 'orang' : 'barang', pantau_margin: HT.pantauBaru(nama) ? 1 : 0, aktif: 1, baru: 1, arsip: 0, dibuat_oleh: ctx.user.id_user, dibuat: kini_() };
  DB.tambah('NAMA_BELANJA', [n]); catat_(ctx, 'Tambah nama belanja dari laporan', n.id_nama, '', nama); return n;
}
function dapurCepat_(ctx, nama) {
  nama = teks_(nama, 60); if (!HT.kunciNama(nama)) return null; var n = cariNama_('DAPUR', nama); if (n) return n; wajibBoleh_(ctx, 'master', 'tambah');
  n = { id_dapur: idBaru_('D'), nama: nama, aktif: 1, baru: 1, arsip: 0, dibuat_oleh: ctx.user.id_user, dibuat: kini_() }; DB.tambah('DAPUR', [n]); catat_(ctx, 'Tambah dapur dari laporan', n.id_dapur, '', nama); return n;
}
A['master.data'] = { fn: function (ctx) {
  var pk = {}, jm = {}, bi = {}, pd = {}, sah = {}; laporanAktif_().slice(-60).forEach(function (l) { sah[l.id_laporan] = 1; });
  DB.semua('BELANJA').forEach(function (b) { if (!hidup_(b)) return; pk[b.id_nama] = (pk[b.id_nama] || 0) + 1; if (sah[b.id_laporan] && Number(b.nominal)) { var j = jm[b.id_nama] = jm[b.id_nama] || [0, 0]; j[0] += Number(b.nominal); j[1]++; } });
  DB.semua('OPERASIONAL').forEach(function (o) { if (hidup_(o) && o.nama_biaya) { var k = HT.kunciNama(o.nama_biaya); (bi[k] = bi[k] || { nama: o.nama_biaya, n: 0, j: 0 }).n++; bi[k].j += Number(o.nominal || 0); } });
  DB.semua('PENCAIRAN').forEach(function (c) { if (hidup_(c)) pd[c.id_dapur] = (pd[c.id_dapur] || 0) + 1; });
  return {
    nama: DB.semua('NAMA_BELANJA').map(function (n) { var j = jm[n.id_nama]; return { id: n.id_nama, nama: n.nama, jenis: n.jenis, pantau: !!Number(n.pantau_margin), aktif: !!Number(n.aktif), baru: !!Number(n.baru), arsip: !hidup_(n), dipakai: pk[n.id_nama] || 0, rata: j ? Math.round(j[0] / j[1]) : 0, kali: j ? j[1] : 0 }; }),
    dapur: DB.semua('DAPUR').map(function (d) { return { id: d.id_dapur, nama: d.nama, alamat: d.alamat, pic: d.pic, wa: d.wa, aktif: !!Number(d.aktif), baru: !!Number(d.baru), arsip: !hidup_(d), dipakai: pd[d.id_dapur] || 0 }; }),
    biaya: Object.keys(bi).map(function (k) { return { nama: bi[k].nama, n: bi[k].n, rata: Math.round(bi[k].j / bi[k].n) }; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 40)
  };
} };
A['master.simpan'] = { tulis: true, fn: function (ctx, p) {
  var dapur = p.tabel === 'dapur', t = dapur ? 'DAPUR' : 'NAMA_BELANJA', kk = dapur ? 'id_dapur' : 'id_nama', nama = teks_(p.nama, 60); wajibBoleh_(ctx, 'master', p.id ? 'ubah' : 'tambah');
  if (!HT.kunciNama(nama)) tolak_('Nama wajib diisi.', { nama: 'Wajib diisi.' }); var k = cariNama_(t, nama); if (k && k[kk] !== p.id) tolak_('Nama ini sudah ada: ' + k.nama + '.', { nama: 'Sudah ada.' });
  var isi = dapur ? { nama: nama, alamat: teks_(p.alamat, 200), pic: teks_(p.pic, 60), wa: teks_(p.wa, 20), aktif: p.aktif === false ? 0 : 1, baru: 0 } : { nama: nama, jenis: JENIS[p.jenis] ? p.jenis : 'barang', pantau_margin: p.pantau ? 1 : 0, aktif: p.aktif === false ? 0 : 1, baru: 0 };
  var teksIsi = function (r) { return dapur ? [r.nama, r.pic, r.wa, Number(r.aktif) ? 'Aktif' : 'Nonaktif'].join(' · ') : [r.nama, JENIS[r.jenis] || '-', Number(r.pantau_margin) ? 'Pantau margin' : 'Tanpa pantau', Number(r.aktif) ? 'Aktif' : 'Nonaktif'].join(' · '); };
  if (p.id) { var r = DB.ambil(t, p.id); if (!r) throw galat_('NOT_FOUND', 'Data tidak ditemukan.'); var lama = teksIsi(r); DB.ubah(t, p.id, isi); catat_(ctx, dapur ? 'Ubah dapur' : 'Ubah nama belanja', p.id, lama, teksIsi(isi)); return { id: p.id }; }
  isi[kk] = idBaru_(dapur ? 'D' : 'N'); isi.arsip = 0; isi.dibuat_oleh = ctx.user.id_user; isi.dibuat = kini_(); DB.tambah(t, [isi]); catat_(ctx, dapur ? 'Tambah dapur' : 'Tambah nama belanja', isi[kk], '', teksIsi(isi)); return { id: isi[kk] };
} };
A['master.arsip'] = { tulis: true, izin: ['master', 'hapus'], fn: function (ctx, p) {
  var dapur = p.tabel === 'dapur', t = dapur ? 'DAPUR' : 'NAMA_BELANJA', n = 0;
  (p.ids || []).slice(0, 200).forEach(function (id) { var r = DB.ambil(t, id); if (!r) return; if (p.pulihkan) { var k = cariNama_(t, r.nama); if (k && k !== r) tolak_('Nama ' + r.nama + ' sudah dipakai data lain.'); } DB.ubah(t, id, { arsip: p.pulihkan ? 0 : 1 }); n++; catat_(ctx, (p.pulihkan ? 'Pulihkan ' : 'Hapus ') + (dapur ? 'dapur' : 'nama belanja'), id, r.nama); });
  return { n: n };
} };
A['master.cek'] = { tulis: true, izin: ['master', 'ubah'], fn: function (ctx, p) { var t = p.tabel === 'dapur' ? 'DAPUR' : 'NAMA_BELANJA'; (p.ids || []).slice(0, 200).forEach(function (id) { var r = DB.ambil(t, id); if (r) { DB.ubah(t, id, { baru: 0 }); catat_(ctx, 'Tandai sudah dicek', id, '', r.nama); } }); return true; } };

/* ---------- laporan harian ---------- */
A['laporan.list'] = { izin: ['laporan', 'lihat'], fn: function (ctx, p) {
  var h = hariIni_(), dari = HT.sahTgl(p.dari) ? p.dari : HT.awalBulan(h), sampai = HT.sahTgl(p.sampai) ? p.sampai : h; if (HT.selisihHari(dari, sampai) > 370) tolak_('Rentang tanggal maksimal satu tahun.');
  return DB.semua('LAPORAN_HARIAN').filter(function (l) { return l.tanggal >= dari && l.tanggal <= sampai && (hidup_(l) || p.arsip); }).filter(function (l) { return l.status !== STATUS.DRAFT || l.dibuat_oleh === ctx.user.id_user || owner_(ctx) || boleh_(ctx, 'laporan', 'ubah'); })
    .sort(function (a, b) { return a.tanggal < b.tanggal ? 1 : -1; }).map(paket_);
} };
/* Bahan untuk membuka form pada sebuah tanggal. */
A['laporan.siap'] = { izin: ['laporan', 'lihat'], fn: function (ctx, p) {
  if (!HT.sahTgl(p.tanggal)) tolak_('Tanggal tidak valid.'); var l = lapTanggal_(p.tanggal), d = dasarKas_(p.tanggal, l && l.id_laporan), sb = laporanAktif_().filter(function (x) { return x.tanggal < p.tanggal; }).pop(), k = sb && paket_(sb);
  return { tanggal: p.tanggal, laporan: l ? paket_(l) : null, kas: d, boleh_tulis: bolehTanggal_(ctx, p.tanggal, l), kemarin: k ? { tanggal: k.tanggal, belanja: k.belanja.map(function (b) { return { id_nama: b.id_nama, nama: b.nama, metode: b.metode }; }), ops: k.ops.map(function (o) { return o.nama; }), cair: k.cair.map(function (c) { return { id_dapur: c.id_dapur, nama: c.nama }; }) } : null };
} };
function bolehTanggal_(ctx, t, ada) {                    // '' = boleh, selain itu alasan penolakan
  var h = hariIni_(); if (t > h) return 'Laporan untuk tanggal yang belum terjadi tidak bisa dibuat.'; if (owner_(ctx) || ada) return '';
  return HT.selisihHari(t, h) > Number(aturan_('batas_mundur')) ? 'Batas input mundur ' + aturan_('batas_mundur') + ' hari. Hubungi Owner untuk mengisi tanggal ini.' : '';
}
function jagaUbah_(ctx, l, alasan) {                    // aturan siapa boleh mengubah status apa
  if (l.status === STATUS.SETUJU) {
    if (!owner_(ctx) && Number(aturan_('kunci_setelah_setuju'))) throw galat_('TERKUNCI', 'Laporan sudah disetujui dan terkunci. Minta Manajer atau Owner membuka kuncinya.');
    if (teks_(alasan, 500).length < 5) tolak_('Alasan wajib diisi untuk mengubah laporan yang sudah disetujui.', { alasan: 'Minimal 5 huruf.' });
  } else if (l.status === STATUS.TUNGGU && !owner_(ctx)) throw galat_('TERKUNCI', 'Laporan sedang menunggu approval. Minta Manajer mengembalikannya untuk direvisi.');
}
function angkaIsi_(v, nama, f, kunci, wajib) {
  if (v === null || v === undefined || v === '') { if (wajib) f[kunci] = nama + ' wajib diisi.'; return ''; }
  var n = Number(v); if (!isFinite(n) || Math.floor(n) !== n) { f[kunci] = nama + ' harus berupa angka.'; return ''; } if (n < 0) { f[kunci] = nama + ' tidak boleh minus.'; return ''; } if (n > 1e12) { f[kunci] = nama + ' terlalu besar.'; return ''; } return n;
}
A['laporan.simpan'] = { tulis: true, fn: function (ctx, p) {
  var kirim = !!p.kirim, f = {}, l = p.id ? DB.ambil('LAPORAN_HARIAN', p.id) : null, tgl = p.tanggal;
  if (!HT.sahTgl(tgl)) tolak_('Tanggal tidak valid.', { tanggal: 'Tanggal tidak valid.' });
  if (p.id && (!l || !hidup_(l))) throw galat_('NOT_FOUND', 'Laporan tidak ditemukan atau sudah dihapus.');
  var ada = lapTanggal_(tgl); if (p.kunci && ada && ada.kunci_simpan === p.kunci) return paket_(ada);        // kiriman ulang setelah jaringan putus
  if (!l && ada) throw galat_('CONFLICT', 'Laporan ' + HT.tgl(tgl) + ' sudah ada, dibuat oleh ' + namaUser_(ada.dibuat_oleh) + '. Muat ulang halaman untuk membukanya.'); if (l && l.tanggal !== tgl) tolak_('Tanggal laporan tidak bisa diganti.');
  wajibBoleh_(ctx, 'laporan', l ? 'ubah' : 'tambah'); var tl = bolehTanggal_(ctx, tgl, l); if (tl) tolak_(tl, { tanggal: tl });
  if (l) { jagaUbah_(ctx, l, p.alasan); if (Number(p.versi) !== Number(l.versi || 0)) throw galat_('CONFLICT', 'Laporan ini baru saja diubah oleh ' + namaUser_(l.diubah_oleh) + '. Muat ulang untuk melihat versi terbaru.'); if (l.status !== STATUS.DRAFT && l.status !== STATUS.REVISI && !kirim) kirim = true; }
  var awal = l ? paket_(l) : null, dasar = dasarKas_(tgl, l && l.id_laporan), z = p.kosong || {}, isiB = [], isiO = [], isiC = [];
  if ((p.belanja || []).length + (p.ops || []).length + (p.cair || []).length > 400) tolak_('Terlalu banyak baris dalam satu laporan.');
  (p.belanja || []).forEach(function (b, i) {
    var k = 'belanja.' + i, mt = b.metode === 'tempo' ? 'tempo' : 'cash', nm = b.id_nama ? DB.ambil('NAMA_BELANJA', b.id_nama) : null; if (!nm && !HT.kunciNama(b.nama)) { if (HT.terisi(b.nominal)) f[k + '.nama'] = 'Nama wajib diisi.'; return; }
    var n = angkaIsi_(b.nominal, 'Nominal', f, k + '.nominal', kirim); if (kirim && n === 0) f[k + '.nominal'] = 'Nominal harus lebih dari nol.';
    var jt = mt === 'tempo' ? (HT.sahTgl(b.jatuh_tempo) ? b.jatuh_tempo : HT.tambahHari(tgl, 1)) : ''; if (jt && jt < tgl) f[k + '.jatuh_tempo'] = 'Jatuh tempo sebelum tanggal laporan.';
    isiB.push({ id: b.id, nm: nm, nama: b.nama, metode: mt, nominal: n, jatuh_tempo: jt, keterangan: teks_(b.ket, 120) });
  });
  (p.ops || []).forEach(function (o, i) { var nm = teks_(o.nama, 60); if (!nm) { if (HT.terisi(o.nominal)) f['ops.' + i + '.nama'] = 'Nama biaya wajib diisi.'; return; } var n = angkaIsi_(o.nominal, 'Nominal', f, 'ops.' + i + '.nominal', kirim); if (kirim && n === 0) f['ops.' + i + '.nominal'] = 'Nominal harus lebih dari nol.'; isiO.push({ id: o.id, nama_biaya: nm, nominal: n }); });
  var dpAda = {}; (p.cair || []).forEach(function (c, i) {
    var dp = c.id_dapur ? DB.ambil('DAPUR', c.id_dapur) : null; if (!dp && !HT.kunciNama(c.nama)) { if (HT.terisi(c.estimasi)) f['cair.' + i + '.nama'] = 'Nama dapur wajib diisi.'; return; } var kd = HT.kunciNama(dp ? dp.nama : c.nama); if (dpAda[kd]) f['cair.' + i + '.nama'] = 'Dapur ini sudah ada di laporan.'; dpAda[kd] = 1;
    var n = angkaIsi_(c.estimasi, 'Estimasi', f, 'cair.' + i + '.estimasi', kirim); if (kirim && n === 0) f['cair.' + i + '.estimasi'] = 'Estimasi harus lebih dari nol.'; isiC.push({ id: c.id, dp: dp, nama: c.nama, estimasi: n });
  });
  var py = Number(p.penyesuaian || 0), dana = HT.terisi(p.dana) ? Number(p.dana) : dasar.dana, ap = teks_(p.alasan_penyesuaian, 200), ad = teks_(p.alasan_dana, 200);
  [['penyesuaian', py], ['dana', dana]].forEach(function (x) { if (!isFinite(x[1]) || Math.floor(x[1]) !== x[1] || Math.abs(x[1]) > 1e12) f[x[0]] = 'Harus berupa angka.'; });
  if (dana < 0 && dana !== dasar.dana) f.dana = 'Dana tambahan tidak boleh minus.'; var bm = angkaIsi_(p.cair_bm, 'Pencairan beras dan minyak', f, 'cair_bm', false);
  if (kirim) {
    if (py && ap.length < 3) f.alasan_penyesuaian = 'Alasan penyesuaian wajib diisi.'; if (dana !== dasar.dana && ad.length < 3 && !HT.kasPertama(dasar)) f.alasan_dana = 'Berbeda dari hitungan sistem (' + HT.rupiah(dasar.dana) + '). Tulis alasannya.';
    var adaCash = isiB.some(function (b) { return b.metode === 'cash'; }), adaTempo = isiB.some(function (b) { return b.metode === 'tempo'; });
    [['cash', adaCash], ['tempo', adaTempo], ['ops', isiO.length], ['cair', isiC.length]].forEach(function (x) { if (!x[1] && !z[x[0]]) f['kosong.' + x[0]] = 'Bagian ini kosong. Isi, atau centang Tidak ada transaksi.'; });
  }
  if (Object.keys(f).length) tolak_('Ada ' + Object.keys(f).length + ' isian yang perlu diperbaiki.', f);
  var id = l ? l.id_laporan : idBaru_('L'), ubahSetuju = l && l.status === STATUS.SETUJU, isi = { sisa_kas_sistem: dasar.sisa, dana_sistem: dasar.dana, penyesuaian: py, alasan_penyesuaian: py ? ap : '', dana_tambahan: dana, alasan_dana: dana !== dasar.dana ? ad || (HT.kasPertama(dasar) ? 'Uang kas sebelum laporan pertama' : '') : '', cair_beras_minyak: bm, catatan: teks_(p.catatan, 500), kosong: JSON.stringify({ cash: z.cash ? 1 : 0, tempo: z.tempo ? 1 : 0, ops: z.ops ? 1 : 0, cair: z.cair ? 1 : 0 }), diubah_oleh: ctx.user.id_user, diubah: kini_(), kunci_simpan: teks_(p.kunci, 40), perlu_tinjau: 0, alasan_tinjau: '', versi: (l ? Number(l.versi || 0) : 0) + 1 };
  if (kirim) { isi.status = STATUS.TUNGGU; isi.waktu_kirim = kini_(); isi.disetujui_oleh = ''; isi.waktu_approve = ''; } else if (!l) isi.status = STATUS.DRAFT;
  if (l) DB.ubah('LAPORAN_HARIAN', id, isi); else { isi.id_laporan = id; isi.tanggal = tgl; isi.dibuat_oleh = ctx.user.id_user; isi.dibuat = kini_(); isi.arsip = 0; DB.tambah('LAPORAN_HARIAN', [isi]); }
  var catat = [];
  selaras_('BELANJA', 'id_belanja', id, 'B', isiB, function (b) { var n = b.nm || namaCepat_(ctx, b.nama, b.metode); return { id_nama: n.id_nama, metode: b.metode, nominal: b.nominal, jatuh_tempo: b.jatuh_tempo, keterangan: b.keterangan }; }, function (r, baru) {
    var sudah = totalBayar_(r.id_belanja); if (sudah && (!baru || baru.metode !== 'tempo' || Number(baru.nominal) < sudah)) tolak_('Tagihan ' + (peta_('NAMA_BELANJA')[r.id_nama] || {}).nama + ' sudah dibayar ' + HT.rupiah(sudah) + '. Batalkan pembayarannya dulu di menu Penyelesaian.'); });
  selaras_('OPERASIONAL', 'id_ops', id, 'O', isiO, function (o) { return { nama_biaya: o.nama_biaya, nominal: o.nominal }; }, function () { });
  selaras_('PENCAIRAN', 'id_cair', id, 'C', isiC, function (c) { var d = c.dp || dapurCepat_(ctx, c.nama); return { id_dapur: d.id_dapur, estimasi: c.estimasi }; }, function (r, baru) { if (r.realisasi !== '' && (!baru || baru.id_dapur !== r.id_dapur)) tolak_('Nota ' + (peta_('DAPUR')[r.id_dapur] || {}).nama + ' sudah dicatat cair. Kosongkan dulu dana cairnya di menu Penyelesaian.'); });
  DB.semua('BELANJA').forEach(function (b) { if (b.id_laporan === id && hidup_(b) && b.metode === 'tempo') statusBayar_(b); });
  if (!isi.status || isi.status !== STATUS.DRAFT || (l && l.status !== STATUS.DRAFT)) rambatkan_(HT.tambahHari(tgl, 1));
  var akhir = paket_(DB.ambil('LAPORAN_HARIAN', id)); catat = bedaLaporan_(awal, akhir);
  catat_(ctx, kirim ? (ubahSetuju ? 'Ubah laporan disetujui' : awal && awal.status === STATUS.REVISI ? 'Kirim ulang laporan' : 'Kirim laporan') : l ? 'Simpan draft' : 'Buat laporan', id, catat[0], catat[1], p.alasan);
  if (kirim && Number(aturan_('email_approval'))) {
    var isiEmail = 'Laporan <b>' + HT.tgl(tgl, 'penuh') + '</b> dari ' + escHtml_(ctx.user.nama) + ' menunggu approval.<br><br>Pembelian cash: ' + HT.rupiah(akhir.r.cash) + '<br>Pembelian tempo: ' + HT.rupiah(akhir.r.tempo) + '<br>Laba bersih (' + akhir.r.label + '): <b>' + HT.rupiah(akhir.r.laba_bersih) + '</b>' + tautApp_('approval');
    DB.semua('USERS').forEach(function (u) { if (Number(u.aktif) && u.email && u.id_user !== ctx.user.id_user && u.id_user !== akhir.pembuat && izinPeran_(u.id_peran).approval.setujui) antre_('email', u.email, 'Laporan ' + HT.tgl(tgl) + ' menunggu approval', isiEmail); });
  }
  return akhir;
} };
function tautApp_(hal) { var u = aturan_('url_app'); return u ? '<br><br><a href="' + escHtml_(u.replace(/\/+$/, '') + '/#/' + hal) + '" style="background:#0166C3;color:#fff;padding:11px 18px;border-radius:10px;text-decoration:none">Buka aplikasi</a>' : ''; }
/* Menyamakan baris anak dengan isian: ubah yang ada, tambah yang baru, arsipkan yang hilang. */
function selaras_(t, kk, idLap, awalan, daftar, jadi, jaga) {
  var lama = {}; DB.semua(t).forEach(function (r) { if (r.id_laporan === idLap && hidup_(r)) lama[r[kk]] = r; }); var baru = [];
  daftar.forEach(function (d, i) { var isi = jadi(d); isi.urut = i + 1; var r = d.id && lama[d.id]; if (r) { jaga(r, isi); delete lama[d.id]; if (Object.keys(isi).some(function (k) { return String(r[k]) !== String(isi[k]); })) DB.ubah(t, r[kk], isi); } else { isi[kk] = idBaru_(awalan); isi.id_laporan = idLap; isi.arsip = 0; baru.push(isi); } });
  Object.keys(lama).forEach(function (id) { jaga(lama[id], null); DB.ubah(t, id, { arsip: 1 }); }); if (baru.length) DB.tambah(t, baru);
}
function bedaLaporan_(a, b) {
  var L = { saldo_awal: 'Saldo awal', cash: 'Cash', operasional: 'Operasional', tempo: 'Tempo', cair: 'Pencairan', laba_bersih: 'Laba bersih' }, x = [], y = [];
  Object.keys(L).forEach(function (k) { if (!a || a.r[k] !== b.r[k]) { if (a) x.push(L[k] + ' ' + HT.rupiah(a.r[k])); y.push(L[k] + ' ' + HT.rupiah(b.r[k])); } }); return [x.join(' · '), y.join(' · ')];
}
function ambilLap_(id) { var l = DB.ambil('LAPORAN_HARIAN', id); if (!l || !hidup_(l)) throw galat_('NOT_FOUND', 'Laporan tidak ditemukan atau sudah dihapus.'); return l; }
A['laporan.hapus'] = { tulis: true, izin: ['laporan', 'hapus'], fn: function (ctx, p) {
  var l = ambilLap_(p.id); if (!owner_(ctx) && l.status !== STATUS.DRAFT) throw galat_('FORBIDDEN', 'Hanya draft yang bisa dihapus. Laporan lain hanya bisa dihapus Owner.'); if (l.status === STATUS.SETUJU && teks_(p.alasan, 500).length < 5) tolak_('Alasan wajib diisi untuk menghapus laporan yang sudah disetujui.', { alasan: 'Minimal 5 huruf.' });
  var k = paket_(l); if (k.belanja.some(function (b) { return b.dibayar; }) || k.cair.some(function (c) { return c.realisasi !== null; })) tolak_('Laporan ini sudah punya pembayaran tempo atau dana cair. Batalkan dulu di menu Penyelesaian.');
  DB.ubah('LAPORAN_HARIAN', l.id_laporan, { arsip: 1, diubah_oleh: ctx.user.id_user, diubah: kini_(), versi: Number(l.versi || 0) + 1 }); rambatkan_(l.tanggal); catat_(ctx, 'Hapus laporan', l.id_laporan, HT.tgl(l.tanggal) + ' · ' + l.status, 'Diarsipkan', p.alasan); return true;
} };
A['laporan.pulihkan'] = { tulis: true, izin: ['laporan', 'hapus'], fn: function (ctx, p) {
  var l = DB.ambil('LAPORAN_HARIAN', p.id); if (!l) throw galat_('NOT_FOUND', 'Laporan tidak ditemukan.'); if (hidup_(l)) return true; if (!owner_(ctx) && l.dibuat_oleh !== ctx.user.id_user) throw galat_('FORBIDDEN', 'Hanya pembuatnya atau Owner yang bisa memulihkan.'); if (lapTanggal_(l.tanggal)) tolak_('Sudah ada laporan lain untuk ' + HT.tgl(l.tanggal) + '.');
  DB.ubah('LAPORAN_HARIAN', l.id_laporan, { arsip: 0, status: l.status === STATUS.SETUJU ? STATUS.TUNGGU : l.status, disetujui_oleh: '', waktu_approve: '', versi: Number(l.versi || 0) + 1 }); rambatkan_(l.tanggal); catat_(ctx, 'Pulihkan laporan', l.id_laporan, 'Diarsipkan', HT.tgl(l.tanggal)); return true;
} };

/* ---------- approval ---------- */
A['laporan.setujui'] = { tulis: true, izin: ['approval', 'setujui'], fn: function (ctx, p) {
  var l = ambilLap_(p.id); if (l.status !== STATUS.TUNGGU) tolak_('Laporan ini tidak sedang menunggu approval.'); if (l.dibuat_oleh === ctx.user.id_user) throw galat_('FORBIDDEN', 'Laporan buatan sendiri harus disetujui orang lain.'); if (p.versi !== undefined && Number(p.versi) !== Number(l.versi || 0)) throw galat_('CONFLICT', 'Laporan berubah sejak Anda membukanya. Periksa lagi angkanya.');
  DB.ubah('LAPORAN_HARIAN', l.id_laporan, { status: STATUS.SETUJU, disetujui_oleh: ctx.user.id_user, waktu_approve: kini_(), catatan_revisi: '', versi: Number(l.versi || 0) + 1 }); catat_(ctx, 'Setujui laporan', l.id_laporan, STATUS.TUNGGU, STATUS.SETUJU + ' · Laba bersih ' + HT.rupiah(paket_(l).r.laba_bersih)); antre_('pdf', l.id_laporan, 'Arsip PDF ' + l.tanggal, ''); return true;
} };
A['laporan.revisi'] = { tulis: true, izin: ['approval', 'setujui'], fn: function (ctx, p) {
  var l = ambilLap_(p.id), c = teks_(p.catatan, 500); if (l.status !== STATUS.TUNGGU) tolak_('Laporan ini tidak sedang menunggu approval.'); if (c.length < 5) tolak_('Tulis apa yang harus diperbaiki.', { catatan: 'Minimal 5 huruf.' });
  DB.ubah('LAPORAN_HARIAN', l.id_laporan, { status: STATUS.REVISI, catatan_revisi: c, versi: Number(l.versi || 0) + 1 }); catat_(ctx, 'Minta revisi', l.id_laporan, STATUS.TUNGGU, STATUS.REVISI, c);
  var u = DB.ambil('USERS', l.dibuat_oleh); if (u && u.email && Number(u.aktif) && Number(aturan_('email_revisi'))) antre_('email', u.email, 'Laporan ' + HT.tgl(l.tanggal) + ' perlu direvisi', 'Halo ' + escHtml_(u.nama) + ',<br><br>' + escHtml_(ctx.user.nama) + ' meminta perbaikan laporan <b>' + HT.tgl(l.tanggal, 'penuh') + '</b>:<br><br><i>' + escHtml_(c) + '</i>' + tautApp_('input?t=' + l.tanggal)); return true;
} };
A['laporan.bukaKunci'] = { tulis: true, izin: ['approval', 'setujui'], fn: function (ctx, p) {
  var l = ambilLap_(p.id), c = teks_(p.alasan, 500); if (l.status !== STATUS.SETUJU) tolak_('Laporan ini tidak terkunci.'); if (c.length < 5) tolak_('Alasan membuka kunci wajib diisi.', { alasan: 'Minimal 5 huruf.' });
  DB.ubah('LAPORAN_HARIAN', l.id_laporan, { status: STATUS.REVISI, catatan_revisi: 'Kunci dibuka: ' + c, disetujui_oleh: '', waktu_approve: '', versi: Number(l.versi || 0) + 1 }); catat_(ctx, 'Buka kunci laporan', l.id_laporan, STATUS.SETUJU, STATUS.REVISI, c); return true;
} };
A['laporan.tinjau'] = { tulis: true, izin: ['approval', 'setujui'], fn: function (ctx, p) {
  var l = ambilLap_(p.id); if (!Number(l.perlu_tinjau)) return true; var c = teks_(p.alasan, 500), a = paket_(l).r.saldo_bersih; if (!p.terapkan && c.length < 5) tolak_('Tulis alasan angka lama tetap dipakai.', { alasan: 'Minimal 5 huruf.' });
  var d = dasarKas_(l.tanggal, l.id_laporan), isi = { perlu_tinjau: 0, alasan_tinjau: '', versi: Number(l.versi || 0) + 1 };
  if (p.terapkan) { isi.sisa_kas_sistem = d.sisa; if (Number(l.dana_tambahan || 0) === Number(l.dana_sistem || 0)) isi.dana_tambahan = d.dana; isi.dana_sistem = d.dana; }
  else { isi.penyesuaian = Number(l.penyesuaian || 0) + Number(l.sisa_kas_sistem || 0) - d.sisa; if (isi.penyesuaian !== Number(l.penyesuaian || 0)) isi.alasan_penyesuaian = teks_((l.alasan_penyesuaian ? l.alasan_penyesuaian + '; ' : '') + c, 200); if (d.dana !== Number(l.dana_sistem || 0)) isi.alasan_dana = c; isi.sisa_kas_sistem = d.sisa; isi.dana_sistem = d.dana; }
  DB.ubah('LAPORAN_HARIAN', l.id_laporan, isi); rambatkan_(HT.tambahHari(l.tanggal, 1)); catat_(ctx, p.terapkan ? 'Terapkan angka terbaru' : 'Pertahankan angka lama', l.id_laporan, 'Saldo bersih ' + HT.rupiah(a), 'Saldo bersih ' + HT.rupiah(paket_(DB.ambil('LAPORAN_HARIAN', l.id_laporan)).r.saldo_bersih), c); return true;
} };

/* ---------- tempo & penyelesaian H+1 ---------- */
function statusBayar_(b) { var t = totalBayar_(b.id_belanja), s = !t ? 'Belum' : t >= Number(b.nominal || 0) ? 'Lunas' : 'Sebagian'; if (b.status_bayar !== s) DB.ubah('BELANJA', b.id_belanja, { status_bayar: s }); }
A['tempo.data'] = { izin: ['tempo', 'lihat'], fn: function (ctx, p) {
  var h = hariIni_(), batas = HT.sahTgl(p.sejak) ? p.sejak : HT.tambahHari(h, -62), nm = peta_('NAMA_BELANJA'), dp = peta_('DAPUR'), o = { hari_ini: h, sejak: batas, utang: [], piutang: [] };
  terkirim_().forEach(function (l) {
    anak_('BELANJA', l.id_laporan).forEach(function (b) { if (b.metode !== 'tempo') return; var by = bayar_(b.id_belanja), t = totalBayar_(b.id_belanja), n = Number(b.nominal || 0); if (l.tanggal < batas && t >= n && !by.some(function (x) { return x.tanggal >= batas; })) return; o.utang.push({ id: b.id_belanja, tanggal: l.tanggal, id_nama: b.id_nama, nama: (nm[b.id_nama] || {}).nama || '-', jatuh_tempo: b.jatuh_tempo, nominal: n, dibayar: t, sisa: n - t, ket: b.keterangan, bayar: by.map(function (x) { return { id: x.id_bayar, tanggal: x.tanggal, nominal: Number(x.nominal), oleh: namaUser_(x.id_user) }; }) }); });
    anak_('PENCAIRAN', l.id_laporan).forEach(function (c) { var r = angkaAtau_(c.realisasi, null); if (l.tanggal < batas && r !== null && c.tanggal_cair < batas) return; o.piutang.push({ id: c.id_cair, tanggal: l.tanggal, id_dapur: c.id_dapur, nama: (dp[c.id_dapur] || {}).nama || '-', estimasi: Number(c.estimasi || 0), realisasi: r, potongan: Number(c.potongan || 0), alasan: c.alasan_potongan, tanggal_cair: c.tanggal_cair }); });
  }); return o;
} };
function jagaTglUang_(t) { if (!HT.sahTgl(t)) tolak_('Tanggal tidak valid.', { tanggal: 'Tanggal tidak valid.' }); if (t > hariIni_()) tolak_('Tanggal belum terjadi.', { tanggal: 'Tanggal belum terjadi.' }); }
/* Menetapkan jumlah yang dibayar untuk satu tagihan pada satu tanggal (0 = batal). */
function setBayar_(ctx, id, tgl, n) {
  var b = DB.ambil('BELANJA', id); if (!b || !hidup_(b) || b.metode !== 'tempo') throw galat_('NOT_FOUND', 'Tagihan tidak ditemukan.'); var l = ambilLap_(b.id_laporan), nama = (peta_('NAMA_BELANJA')[b.id_nama] || {}).nama;
  if (!isFinite(n) || n < 0 || Math.floor(n) !== n) tolak_('Nominal bayar ' + nama + ' tidak valid.'); if (tgl < l.tanggal) tolak_('Tanggal bayar ' + nama + ' sebelum tanggal belanjanya.');
  var ada = bayar_(id).filter(function (x) { return x.tanggal === tgl; }), lama = ada.reduce(function (j, x) { return j + Number(x.nominal); }, 0), sisa = Number(b.nominal || 0) - totalBayar_(id, tgl); if (n > sisa) tolak_('Pembayaran ' + nama + ' melebihi sisa tagihan ' + HT.rupiah(sisa) + '.'); if (lama === n) return false;
  ada.forEach(function (x, i) { DB.ubah('PEMBAYARAN', x.id_bayar, i === 0 && n > 0 ? { nominal: n, id_user: ctx.user.id_user, waktu: kini_() } : { batal: 1 }); }); if (!ada.length && n > 0) DB.tambah('PEMBAYARAN', [{ id_bayar: idBaru_('Y'), id_belanja: id, tanggal: tgl, nominal: n, id_user: ctx.user.id_user, waktu: kini_(), batal: 0 }]);
  statusBayar_(b); catat_(ctx, n ? 'Bayar tempo' : 'Batalkan bayar tempo', id, lama ? nama + ' ' + HT.rupiah(lama) : '', n ? nama + ' ' + HT.rupiah(n) + ' · ' + HT.tgl(tgl) : ''); return true;
}
function setCair_(ctx, c, tgl) {
  var r = DB.ambil('PENCAIRAN', c.id); if (!r || !hidup_(r)) throw galat_('NOT_FOUND', 'Nota dapur tidak ditemukan.'); var l = ambilLap_(r.id_laporan), nama = (peta_('DAPUR')[r.id_dapur] || {}).nama, kosong = !HT.terisi(c.nilai), n = Number(c.nilai), pt = Number(c.potongan || 0), al = teks_(c.alasan, 200);
  if (!kosong) { if (!isFinite(n) || n < 0 || Math.floor(n) !== n) tolak_('Nilai cair ' + nama + ' tidak valid.'); if (!isFinite(pt) || pt < 0 || pt > n || Math.floor(pt) !== pt) tolak_('Potongan ' + nama + ' tidak valid.'); if (pt && al.length < 3) tolak_('Alasan potongan ' + nama + ' wajib diisi.', { alasan: 'Wajib diisi.' }); if (tgl < l.tanggal) tolak_('Tanggal cair ' + nama + ' sebelum tanggal notanya.'); }
  var isi = kosong ? { realisasi: '', potongan: 0, alasan_potongan: '', tanggal_cair: '' } : { realisasi: n, potongan: pt, alasan_potongan: pt ? al : '', tanggal_cair: tgl }, lama = r.tanggal_cair;
  if (Object.keys(isi).every(function (k) { return String(r[k] === '' && k === 'potongan' ? 0 : r[k]) === String(isi[k]); })) return ''; var tl = r.realisasi === '' ? '' : nama + ' ' + HT.rupiah(r.realisasi) + (Number(r.potongan) ? ' potongan ' + HT.rupiah(r.potongan) : '');
  DB.ubah('PENCAIRAN', c.id, isi); catat_(ctx, kosong ? 'Batalkan dana cair' : 'Catat dana cair', c.id, tl, kosong ? '' : nama + ' ' + HT.rupiah(n) + (pt ? ' potongan ' + HT.rupiah(pt) : '') + ' · ' + HT.tgl(tgl), al); return lama && lama < tgl ? lama : tgl;
}
A['h1.simpan'] = { tulis: true, izin: ['tempo', 'ubah'], fn: function (ctx, p) {
  jagaTglUang_(p.tanggal); var sejak = p.tanggal, n = 0; (p.cair || []).slice(0, 300).forEach(function (c) { var s = setCair_(ctx, c, p.tanggal); if (s) { n++; if (s < sejak) sejak = s; } });
  (p.bayar || []).slice(0, 300).forEach(function (b) { if (setBayar_(ctx, b.id, p.tanggal, Number(b.nominal || 0))) n++; }); if (n) rambatkan_(sejak); return { berubah: n };
} };
A['tempo.bayar'] = { tulis: true, izin: ['tempo', 'ubah'], fn: function (ctx, p) { jagaTglUang_(p.tanggal); var j = 0, ids = (p.ids || []).slice(0, 300); if (!ids.length) tolak_('Pilih minimal satu tagihan.'); ids.forEach(function (id) { var b = DB.ambil('BELANJA', id), s = b ? Number(b.nominal || 0) - totalBayar_(id) : 0; if (s <= 0) return; j += s; setBayar_(ctx, id, p.tanggal, s + totalBayar_(id) - totalBayar_(id, p.tanggal)); }); rambatkan_(p.tanggal); return { total: j }; } };
A['tempo.batal'] = { tulis: true, izin: ['tempo', 'ubah'], fn: function (ctx, p) { var y = DB.ambil('PEMBAYARAN', p.id); if (!y || Number(y.batal)) throw galat_('NOT_FOUND', 'Pembayaran tidak ditemukan.'); setBayar_(ctx, y.id_belanja, y.tanggal, 0); rambatkan_(y.tanggal); return true; } };

/* ---------- dashboard & rekap: hanya laporan berstatus Disetujui ---------- */
function jumlah_(daftar) { var o = { hari: daftar.length, cash: 0, tempo: 0, operasional: 0, cair: 0, keluar: 0, laba_kotor: 0, laba_bersih: 0, potongan: 0, estimasi: 0, beli_pantau: 0, cair_bm: 0, laba_bm: 0, ada_estimasi: 0 }; daftar.forEach(function (l) { Object.keys(o).forEach(function (k) { if (k !== 'hari' && k !== 'ada_estimasi') o[k] += l.r[k] || 0; }); if (l.r.label !== 'Realisasi') o.ada_estimasi++; }); o.n_bm = daftar.filter(function (l) { return l.r.laba_bm !== null; }).length; o.sisa_awal = daftar.length ? daftar[0].sisa : 0; if (daftar.length) { o.saldo_awal = daftar[0].r.saldo_awal; o.saldo_akhir = daftar[daftar.length - 1].r.saldo_bersih; } else { o.saldo_awal = 0; o.saldo_akhir = 0; } return o; }
function setuju_(dari, sampai) { return laporanAktif_().filter(function (l) { return l.status === STATUS.SETUJU && l.tanggal >= dari && l.tanggal <= sampai; }).map(paket_); }
A['dash.data'] = { izin: ['dashboard', 'lihat'], fn: function (ctx, p) {
  var h = hariIni_(), dari = HT.sahTgl(p.dari) ? p.dari : HT.awalBulan(h), sampai = HT.sahTgl(p.sampai) ? p.sampai : h; if (dari > sampai || HT.selisihHari(dari, sampai) > 370) tolak_('Rentang tanggal tidak valid.');
  var pj = HT.selisihHari(dari, sampai) + 1, ini = setuju_(dari, sampai), lalu = setuju_(HT.tambahHari(dari, -pj), HT.tambahHari(dari, -1)), kom = {}, kal = {}, mulaiKal = HT.tambahHari(h, -400), utang = 0, piutang = 0, dekat = [], nm = peta_('NAMA_BELANJA');
  ini.forEach(function (l) { l.belanja.forEach(function (b) { if (b.metode !== 'tempo') { var k = kom[b.id_nama] = kom[b.id_nama] || { nama: b.nama, n: 0 }; k.n += b.nominal || 0; } }); });
  laporanAktif_().forEach(function (l) { if (l.tanggal >= mulaiKal) kal[l.tanggal] = l.status === STATUS.SETUJU ? 'S' : l.status === STATUS.TUNGGU ? 'T' : l.status === STATUS.REVISI ? 'R' : 'D'; });
  terkirim_().forEach(function (l) { anak_('BELANJA', l.id_laporan).forEach(function (b) { if (b.metode !== 'tempo') return; var s = Number(b.nominal || 0) - totalBayar_(b.id_belanja); if (s > 0) { utang += s; dekat.push({ id: b.id_belanja, nama: (nm[b.id_nama] || {}).nama || '-', jatuh_tempo: b.jatuh_tempo, sisa: s, tanggal: l.tanggal }); } }); anak_('PENCAIRAN', l.id_laporan).forEach(function (c) { if (c.realisasi === '') piutang += Number(c.estimasi || 0); }); });
  var kd = Object.keys(kom).map(function (k) { return kom[k]; }).sort(function (a, b) { return b.n - a.n; }), la = kd.slice(6).reduce(function (j, k) { return j + k.n; }, 0); kd = kd.slice(0, 6); if (la) kd.push({ nama: 'Lainnya', n: la });
  var lh = lapTanggal_(h), akhir = terkirim_().slice(-1)[0];
  return { dari: dari, sampai: sampai, jumlah: jumlah_(ini), lalu: jumlah_(lalu), dari_lalu: HT.tambahHari(dari, -pj), sampai_lalu: HT.tambahHari(dari, -1), tren: ini.map(function (l) { return { t: l.tanggal, k: l.r.laba_kotor, b: l.r.laba_bersih, e: l.r.label !== 'Realisasi' ? 1 : 0 }; }), kalender: kal, komposisi: kd, dekat: dekat.sort(function (a, b) { return a.jatuh_tempo < b.jatuh_tempo ? -1 : a.jatuh_tempo > b.jatuh_tempo ? 1 : b.sisa - a.sisa; }).slice(0, 6), n_dekat: dekat.length, utang: utang, piutang: piutang,
    kas: akhir ? { tanggal: akhir.tanggal, saldo: paket_(akhir).r.saldo_bersih } : null, terbaru: terkirim_().slice(-6).reverse().map(function (l) { var k = paket_(l); return { id: k.id, tanggal: k.tanggal, pembuat: k.nama_pembuat, cash: k.r.cash, tempo: k.r.tempo, laba: k.r.laba_bersih, status: k.status, label: k.r.label }; }), hari_ini: lh ? lh.status : '', belum_dihitung: laporanAktif_().filter(function (l) { return l.tanggal >= dari && l.tanggal <= sampai && l.status !== STATUS.SETUJU; }).length };
} };
A['rekap.data'] = { izin: ['rekap', 'lihat'], fn: function (ctx, p) {
  var h = hariIni_(), ac = HT.sahTgl(p.acuan) ? p.acuan : h, bulan = p.jenis === 'bulan', dari = bulan ? HT.awalBulan(ac) : HT.awalMinggu(ac, aturan_('hari_awal_minggu')), tutup = bulan ? HT.akhirBulan(ac) : HT.tambahHari(dari, 6);
  /* Rekap mingguan berakhir di hari kerja terakhir, kecuali ada laporan yang dibuat di hari libur. */
  var sampai = bulan ? tutup : laporanAktif_().filter(function (l) { return l.tanggal >= dari && l.tanggal <= tutup; }).reduce(function (a, l) { return l.tanggal > a ? l.tanggal : a; }, HT.akhirKerja(dari, aturan_('hari_akhir_minggu')));
  var ld = bulan ? HT.tambahBulan(dari, -1) : HT.tambahHari(dari, -7), ls = HT.tambahHari(dari, -1), d = setuju_(dari, sampai);
  return { jenis: bulan ? 'bulan' : 'minggu', dari: dari, sampai: sampai, jumlah: jumlah_(d), lalu: jumlah_(setuju_(ld, ls)), baris: d.map(function (l) { return { id: l.id, tanggal: l.tanggal, r: l.r, belanja: l.belanja.map(function (b) { return { id_nama: b.id_nama, nama: b.nama, metode: b.metode, nominal: b.nominal || 0 }; }), ops: l.ops.map(function (o) { return { nama: o.nama, nominal: o.nominal || 0 }; }), cair: l.cair.map(function (c) { return { id_dapur: c.id_dapur, nama: c.nama, estimasi: c.estimasi || 0, realisasi: c.realisasi, potongan: c.potongan }; }) }; }), belum: laporanAktif_().filter(function (l) { return l.tanggal >= dari && l.tanggal <= sampai && l.status !== STATUS.SETUJU; }).map(function (l) { return { tanggal: l.tanggal, status: l.status }; }) };
} };
A['log.list'] = { izin: ['log', 'lihat'], fn: function (ctx, p) {
  var h = hariIni_(), dari = HT.sahTgl(p.dari) ? p.dari : HT.tambahHari(h, -6), sampai = HT.sahTgl(p.sampai) ? p.sampai : h, u = peta_('USERS'), pr = peta_('PERAN');
  return DB.semua('LOG_AKTIVITAS').filter(function (l) { var t = String(l.waktu).slice(0, 10); return t >= dari && t <= sampai; }).slice(-1500).reverse().map(function (l) { var x = u[l.id_user]; return { waktu: l.waktu, id_user: l.id_user, nama: namaUser_(l.id_user), peran: x && pr[x.id_peran] ? pr[x.id_peran].nama_peran : '', aksi: l.aksi, id: l.id_data, lama: l.nilai_lama, baru: l.nilai_baru, alasan: l.alasan }; });
} };
/* Angka kecil di menu dan isi panel lonceng. */
function tandaMenu_(ctx) {
  var h = hariIni_(), o = { approval: 0, revisi: 0, tinjau: 0, baru: 0, jatuh: 0, terlambat: 0, dokumen: 0, belum_isi: '' }, st = boleh_(ctx, 'approval', 'setujui');
  laporanAktif_().forEach(function (l) { if (st && l.status === STATUS.TUNGGU) o.approval++; if (l.status === STATUS.REVISI && (l.dibuat_oleh === ctx.user.id_user || boleh_(ctx, 'laporan', 'ubah'))) o.revisi++; if (st && Number(l.perlu_tinjau)) o.tinjau++; });
  if (boleh_(ctx, 'master', 'ubah')) ['NAMA_BELANJA', 'DAPUR'].forEach(function (t) { DB.semua(t).forEach(function (n) { if (hidup_(n) && Number(n.baru)) o.baru++; }); });
  if (boleh_(ctx, 'tempo', 'lihat')) terkirim_().forEach(function (l) { anak_('BELANJA', l.id_laporan).forEach(function (b) { if (b.metode === 'tempo' && b.jatuh_tempo <= h && Number(b.nominal || 0) > totalBayar_(b.id_belanja)) { if (b.jatuh_tempo < h) o.terlambat++; else o.jatuh++; } }); });
  if (boleh_(ctx, 'dokumen', 'setujui')) DB.semua('DE_DOKUMEN').forEach(function (d) { if (d.status === 'MENUNGGU_TTD') o.dokumen++; });
  if (boleh_(ctx, 'laporan', 'tambah')) { var km = HT.tambahHari(h, -1), aw = aturan_('hari_awal_minggu'), ak = aturan_('hari_akhir_minggu'); for (var i = 0; i < 6 && !HT.hariKerja(km, aw, ak); i++) km = HT.tambahHari(km, -1); if (!lapTanggal_(km) && laporanAktif_().length) o.belum_isi = km; } return o;
}

/* ===== Qr.gs ===== */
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


/* ===== Dokumen.gs ===== */
/* =====================================================================
 * Dokumen.gs — Mesin dokumen ber-QR: pindai template Google Docs/Sheets,
 * isi placeholder {{...}}, tanda tangan dengan PIN, terbit sebagai PDF di Drive,
 * dan verifikasi publik. Template asli tidak pernah disentuh (selalu disalin dulu).
 * ===================================================================== */
var A = typeof A === 'undefined' ? {} : A;                                  // daftar aksi API, dibagi semua berkas (urutan berkas bebas)
var JENIS_DOK = {
  laporan: { nama: 'Laporan Harian', kode: 'LH' }, rekap: { nama: 'Rekap Keuangan', kode: 'RK' },
  kuitansi: { nama: 'Kuitansi Pembayaran', kode: 'KW' }, tagihan: { nama: 'Nota Tagihan Dapur', kode: 'NT' }
};
var ROMAWI = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
/* Placeholder yang diisi sistem. Selain ini dianggap isian tambahan (kustom) yang diketik saat menerbitkan. */
var KUNCI_UMUM = 'NOMOR TANGGAL TAHUN BULAN_ROMAWI USAHA_NAMA USAHA_ALAMAT USAHA_WA LOGO QR KODE_VERIFIKASI URL_VERIFIKASI PENANDATANGAN JABATAN_PENANDATANGAN PEMBUAT'.split(' ');
var KUNCI_JENIS = {
  laporan: 'TANGGAL_LAPORAN SISA_KAS PENYESUAIAN ALASAN_PENYESUAIAN DANA_TAMBAHAN SALDO_AWAL TOTAL_CASH SALDO_AKHIR TOTAL_OPERASIONAL SALDO_BERSIH TOTAL_TEMPO TOTAL_PENGELUARAN TOTAL_PENCAIRAN JENIS_PENCAIRAN TOTAL_POTONGAN LABA_KOTOR LABA_BERSIH LABA_BERAS_MINYAK PENYETUJU WAKTU_APPROVE CATATAN NO NAMA NOMINAL KETERANGAN JATUH_TEMPO ESTIMASI POTONGAN DITERIMA'.split(' '),
  rekap: 'JENIS_REKAP PERIODE JUMLAH_HARI SALDO_AWAL SALDO_AKHIR TOTAL_CASH TOTAL_OPERASIONAL TOTAL_TEMPO TOTAL_PENGELUARAN TOTAL_PENCAIRAN TOTAL_POTONGAN LABA_KOTOR LABA_BERSIH NO TANGGAL_BARIS NAMA CASH TEMPO OPERASIONAL PENCAIRAN ESTIMASI DITERIMA POTONGAN'.split(' '),
  kuitansi: 'PENERIMA TANGGAL_BAYAR JUMLAH UNTUK NO TANGGAL_BELANJA TAGIHAN DIBAYAR SISA'.split(' '),
  tagihan: 'DAPUR ALAMAT_DAPUR PIC_DAPUR TANGGAL_NOTA TOTAL NO URAIAN JUMLAH'.split(' ')
};
var TABEL_DOK = { laporan: ['CASH', 'OPERASIONAL', 'TEMPO', 'PENCAIRAN'], rekap: ['HARIAN', 'NAMA', 'DAPUR'], kuitansi: ['RINCIAN'], tagihan: ['RINCIAN'] };

/* ---------- menyusun isi dokumen dari data aplikasi ---------- */
function isiDok_(jenis, acuan, kustom) {
  var o = { jenis: jenis, acuan: acuan, judul: JENIS_DOK[jenis] ? JENIS_DOK[jenis].nama : '', peta: {}, tabel: {}, ringkas: '' }, p = o.peta;
  if (jenis === 'laporan') {
    var l = ambilLap_(acuan); if (l.status !== STATUS.SETUJU) tolak_('Hanya laporan yang sudah disetujui yang bisa diterbitkan.'); var k = paket_(l), r = k.r;
    p.TANGGAL_LAPORAN = HT.tgl(k.tanggal, 'penuh'); p.SISA_KAS = k.sisa; p.PENYESUAIAN = k.penyesuaian; p.ALASAN_PENYESUAIAN = k.alasan_penyesuaian; p.DANA_TAMBAHAN = k.dana; p.SALDO_AWAL = r.saldo_awal; p.TOTAL_CASH = r.cash; p.SALDO_AKHIR = r.saldo_akhir; p.TOTAL_OPERASIONAL = r.operasional; p.SALDO_BERSIH = r.saldo_bersih; p.TOTAL_TEMPO = r.tempo; p.TOTAL_PENGELUARAN = r.keluar; p.TOTAL_PENCAIRAN = r.cair; p.JENIS_PENCAIRAN = r.label; p.TOTAL_POTONGAN = r.potongan; p.LABA_KOTOR = r.laba_kotor; p.LABA_BERSIH = r.laba_bersih; p.LABA_BERAS_MINYAK = r.laba_bm === null ? '' : r.laba_bm; p.PEMBUAT = k.nama_pembuat; p.PENYETUJU = k.penyetuju; p.WAKTU_APPROVE = k.waktu_approve ? HT.tgl(k.waktu_approve.slice(0, 10)) + ' ' + k.waktu_approve.slice(11, 16) : ''; p.CATATAN = k.catatan;
    var no = function (a, f) { return a.map(function (x, i) { var y = f(x); y.NO = i + 1; return y; }); };
    o.tabel.CASH = no(k.belanja.filter(function (b) { return b.metode !== 'tempo'; }), function (b) { return { NAMA: b.nama, NOMINAL: b.nominal, KETERANGAN: b.ket }; }); o.tabel.OPERASIONAL = no(k.ops, function (b) { return { NAMA: b.nama, NOMINAL: b.nominal }; });
    o.tabel.TEMPO = no(k.belanja.filter(function (b) { return b.metode === 'tempo'; }), function (b) { return { NAMA: b.nama, NOMINAL: b.nominal, JATUH_TEMPO: HT.tgl(b.jatuh_tempo), KETERANGAN: b.ket }; }); o.tabel.PENCAIRAN = no(k.cair, function (c) { return { NAMA: c.nama, ESTIMASI: c.estimasi, POTONGAN: c.potongan, DITERIMA: c.realisasi === null ? '' : c.realisasi - c.potongan }; });
    o.nama = 'Laporan Harian ' + k.tanggal; o.ringkas = 'Laporan ' + HT.tgl(k.tanggal, 'panjang') + ' · Laba bersih ' + HT.rupiah(r.laba_bersih);
  } else if (jenis === 'rekap') {
    var a = String(acuan).split('|'), d = A['rekap.data'].fn({}, { jenis: a[0], acuan: a[1] }), j = d.jumlah, nm = {}, dp = {}; if (!d.baris.length) tolak_('Belum ada laporan disetujui pada periode ini.'); if (d.belum.length) o.peringatan = d.belum.length + ' laporan pada periode ini belum disetujui dan tidak ikut dihitung.';
    o.acuan = d.jenis + '|' + d.dari; p.JENIS_REKAP = d.jenis === 'bulan' ? 'Bulanan' : 'Mingguan'; p.PERIODE = d.jenis === 'bulan' ? HT.namaBulan(d.dari) : HT.rentang(d.dari, d.sampai); p.JUMLAH_HARI = j.hari; p.SALDO_AWAL = j.saldo_awal; p.SALDO_AKHIR = j.saldo_akhir; p.TOTAL_CASH = j.cash; p.TOTAL_OPERASIONAL = j.operasional; p.TOTAL_TEMPO = j.tempo; p.TOTAL_PENGELUARAN = j.keluar; p.TOTAL_PENCAIRAN = j.cair; p.TOTAL_POTONGAN = j.potongan; p.LABA_KOTOR = j.laba_kotor; p.LABA_BERSIH = j.laba_bersih; p.LABA_BERAS_MINYAK = j.n_bm ? j.laba_bm : '';
    o.tabel.HARIAN = d.baris.map(function (b, i) { b.belanja.forEach(function (x) { var n = nm[x.id_nama] = nm[x.id_nama] || { NAMA: x.nama, CASH: 0, TEMPO: 0 }; n[x.metode === 'tempo' ? 'TEMPO' : 'CASH'] += x.nominal; }); b.cair.forEach(function (c) { var n = dp[c.id_dapur] = dp[c.id_dapur] || { NAMA: c.nama, ESTIMASI: 0, POTONGAN: 0, DITERIMA: 0 }; n.ESTIMASI += c.estimasi; n.POTONGAN += c.potongan; n.DITERIMA += c.realisasi === null ? 0 : c.realisasi - c.potongan; }); return { NO: i + 1, TANGGAL_BARIS: HT.tgl(b.tanggal, 'hari'), SALDO_AWAL: b.r.saldo_awal, CASH: b.r.cash, OPERASIONAL: b.r.operasional, TEMPO: b.r.tempo, PENCAIRAN: b.r.cair, LABA_KOTOR: b.r.laba_kotor, LABA_BERSIH: b.r.laba_bersih }; });
    var susun = function (x, f) { return Object.keys(x).map(function (q) { return x[q]; }).sort(function (u, v) { return f(v) - f(u); }).map(function (u, i) { u.NO = i + 1; return u; }); }; o.tabel.NAMA = susun(nm, function (u) { return u.CASH + u.TEMPO; }); o.tabel.DAPUR = susun(dp, function (u) { return u.ESTIMASI; });
    o.nama = 'Rekap ' + p.JENIS_REKAP + ' ' + d.dari; o.ringkas = 'Rekap ' + p.PERIODE + ' · Laba bersih ' + HT.rupiah(j.laba_bersih);
  } else if (jenis === 'kuitansi') {
    var q = String(acuan).split('|'), n = DB.ambil('NAMA_BELANJA', q[0]), bl = peta_('BELANJA'), lp = peta_('LAPORAN_HARIAN'), tot = 0; if (!n || !HT.sahTgl(q[1])) throw galat_('NOT_FOUND', 'Pembayaran tidak ditemukan.');
    o.tabel.RINCIAN = DB.semua('PEMBAYARAN').filter(function (y) { return !Number(y.batal) && y.tanggal === q[1] && bl[y.id_belanja] && bl[y.id_belanja].id_nama === q[0]; }).map(function (y, i) { var b = bl[y.id_belanja]; tot += Number(y.nominal); return { NO: i + 1, TANGGAL_BELANJA: HT.tgl(lp[b.id_laporan].tanggal), TAGIHAN: Number(b.nominal), DIBAYAR: Number(y.nominal), SISA: Number(b.nominal) - totalBayar_(b.id_belanja) }; });
    if (!tot) tolak_('Tidak ada pembayaran ke ' + n.nama + ' pada ' + HT.tgl(q[1]) + '.'); p.PENERIMA = n.nama; p.TANGGAL_BAYAR = HT.tgl(q[1], 'panjang'); p.JUMLAH = tot; p.UNTUK = 'Pembayaran belanja tempo tanggal ' + o.tabel.RINCIAN.map(function (x) { return x.TANGGAL_BELANJA; }).filter(function (x, i, z) { return z.indexOf(x) === i; }).join(', ');
    o.nama = 'Kuitansi ' + n.nama + ' ' + q[1]; o.ringkas = 'Kuitansi ' + n.nama + ' · ' + HT.rupiah(tot);
  } else if (jenis === 'tagihan') {
    var c = DB.ambil('PENCAIRAN', acuan); if (!c || !hidup_(c)) throw galat_('NOT_FOUND', 'Nota dapur tidak ditemukan.'); var lc = ambilLap_(c.id_laporan), dd = DB.ambil('DAPUR', c.id_dapur), nilai = Number(c.estimasi || 0), rc = ((kustom && kustom.rincian) || []).map(function (x) { return { URAIAN: teks_(x.uraian, 120), JUMLAH: Number(x.jumlah || 0) }; }).filter(function (x) { return x.URAIAN; });
    if (!rc.length) rc = [{ URAIAN: 'Belanja bahan dapur tanggal ' + HT.tgl(lc.tanggal, 'panjang'), JUMLAH: nilai }]; var tj = rc.reduce(function (s, x) { return s + x.JUMLAH; }, 0); if (tj !== nilai) tolak_('Jumlah rincian ' + HT.rupiah(tj) + ' harus sama dengan nilai nota ' + HT.rupiah(nilai) + '.', { rincian: 'Selisih ' + HT.rupiah(nilai - tj) + '.' });
    rc.forEach(function (x, i) { x.NO = i + 1; }); o.tabel.RINCIAN = rc; p.DAPUR = dd.nama; p.ALAMAT_DAPUR = dd.alamat; p.PIC_DAPUR = dd.pic; p.TANGGAL_NOTA = HT.tgl(lc.tanggal, 'panjang'); p.TOTAL = nilai; o.nama = 'Nota ' + dd.nama + ' ' + lc.tanggal; o.ringkas = 'Tagihan ' + dd.nama + ' · ' + HT.rupiah(nilai);
  } else tolak_('Jenis dokumen tidak dikenal.');
  p.USAHA_NAMA = aturan_('usaha_nama'); p.USAHA_ALAMAT = aturan_('usaha_alamat'); p.USAHA_WA = aturan_('usaha_wa'); Object.keys((kustom && kustom.isian) || {}).slice(0, 30).forEach(function (x) { if (/^[A-Z0-9_]{2,40}$/.test(x) && p[x] === undefined && KUNCI_UMUM.indexOf(x) < 0) p[x] = teks_(kustom.isian[x], 1000); }); return o;
}

/* ---------- alur: ajukan → tanda tangan (PIN) → TERBIT (beku) → bisa ditarik ---------- */
function dokAda_(jenis, acuan) { return DB.semua('DE_DOKUMEN').filter(function (d) { return d.jenis === jenis && d.acuan === acuan && (d.status === 'TERBIT' || d.status === 'MENUNGGU_TTD'); })[0]; }
function buatDok_(ctx, p) {
  var o = isiDok_(p.jenis, p.acuan, p.kustom), ada = dokAda_(p.jenis, o.acuan); if (ada) throw galat_('CONFLICT', ada.status === 'TERBIT' ? 'Dokumen ini sudah terbit dengan nomor ' + ada.nomor + '. Tarik dulu bila ingin menerbitkan ulang.' : 'Dokumen ini sudah diajukan dan menunggu tanda tangan.');
  var d = { id_dokumen: idBaru_('K'), jenis: p.jenis, acuan: o.acuan, status: 'MENUNGGU_TTD', data: JSON.stringify(o), dibuat: kini_(), diajukan_oleh: ctx.user.id_user }; if (d.data.length > 48000) tolak_('Isi dokumen terlalu panjang.'); DB.tambah('DE_DOKUMEN', [d]); return d;
}
A['dok.pratinjau'] = { izin: ['dokumen', 'lihat'], fn: function (ctx, p) { var o = isiDok_(p.jenis, p.acuan, p.kustom), t = templateAktif_(p.jenis), ada = dokAda_(p.jenis, o.acuan); o.kustom = t ? bidangKustom_(t) : []; o.terbit = ada ? { id: ada.id_dokumen, nomor: ada.nomor, status: ada.status } : null; return o; } };
A['dok.ajukan'] = { tulis: true, izin: ['dokumen', 'tambah'], fn: function (ctx, p) { var d = buatDok_(ctx, p); catat_(ctx, 'Ajukan dokumen', d.id_dokumen, '', JSON.parse(d.data).ringkas); return { id: d.id_dokumen }; } };
A['dok.terbit'] = { izin: ['dokumen', 'setujui'], fn: function (ctx, p) {
  var d = kunci_(function () {
    cekPin_(ctx, p.pin); var x = p.id ? DB.ambil('DE_DOKUMEN', p.id) : buatDok_(ctx, p); if (!x) throw galat_('NOT_FOUND', 'Dokumen tidak ditemukan.'); if (x.status !== 'MENUNGGU_TTD') tolak_('Dokumen ini sudah diproses.');
    return DB.ubah('DE_DOKUMEN', x.id_dokumen, siapTerbit_(ctx, x));
  });
  return tuntasTerbit_(ctx, d);
} };
function siapTerbit_(ctx, x) {                          // nomor, kode, dan waktu hanya ditentukan server
  var h = hariIni_(), th = h.slice(0, 4), kd = JENIS_DOK[x.jenis].kode, me = meDari_(ctx.user), o = JSON.parse(x.data), isi = { status: 'PROSES', terbit: kini_(), penandatangan: JSON.stringify({ id: me.id, nama: me.nama, jabatan: me.jabatan }) };
  if (!x.nomor) { var kk = kd + '-' + th, n = DB.ambil('DE_NOMOR', kk), u = n ? Number(n.urut) + 1 : 1; if (n) DB.ubah('DE_NOMOR', kk, { urut: u }); else DB.tambah('DE_NOMOR', [{ kunci: kk, urut: u }]); isi.nomor = aturan_('format_nomor').replace('{URUT}', ('00' + u).slice(-Math.max(3, String(u).length))).replace('{KODE}', kd).replace('{ROMAWI}', ROMAWI[Number(h.slice(5, 7)) - 1]).replace('{BULAN}', h.slice(5, 7)).replace('{TAHUN}', th); isi.kode = acak_(16, 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789').replace(/(.{4})(?=.)/g, '$1-'); }
  var p = o.peta; p.NOMOR = isi.nomor || x.nomor; p.KODE_VERIFIKASI = isi.kode || x.kode; p.TANGGAL = HT.tgl(h, 'panjang'); p.TAHUN = th; p.BULAN_ROMAWI = ROMAWI[Number(h.slice(5, 7)) - 1]; p.PENANDATANGAN = me.nama; p.JABATAN_PENANDATANGAN = me.jabatan; p.URL_VERIFIKASI = (aturan_('url_app') || '').replace(/\/+$/, '') + '/#/cek/' + p.KODE_VERIFIKASI; if (!p.PEMBUAT) p.PEMBUAT = namaUser_(x.diajukan_oleh); isi.data = JSON.stringify(o); return isi;
}
function tuntasTerbit_(ctx, d) {
  var o = JSON.parse(d.data), t = templateAktif_(d.jenis), h = null;
  try { if (t) h = render_(t, o, o.nama + ' ' + String(d.nomor).replace(/[\\\/:*?"<>|]/g, '-'), folder_('Dokumen/' + String(d.terbit).slice(0, 4))); }
  catch (e) { console.error('Terbit: ' + (e.stack || e.message)); kunci_(function () { DB.ubah('DE_DOKUMEN', d.id_dokumen, { status: 'MENUNGGU_TTD' }); }); throw galat_('RENDER', 'PDF gagal dibuat dari template: ' + e.message + ' Dokumen kembali ke antrean tanda tangan.'); }
  kunci_(function () { DB.ubah('DE_DOKUMEN', d.id_dokumen, { status: 'TERBIT', file_id: h ? h.id : '', hash_pdf: h ? h.hash : '', id_template: t ? t.id_template : '', versi_template: t ? t.versi : '' }); catat_(ctx, 'Terbitkan dokumen', d.id_dokumen, '', d.nomor + ' · ' + o.ringkas); });
  return { id: d.id_dokumen, nomor: d.nomor, kode: d.kode };
}
A['dok.tolak'] = { tulis: true, izin: ['dokumen', 'setujui'], fn: function (ctx, p) { var d = DB.ambil('DE_DOKUMEN', p.id), c = teks_(p.alasan, 300); if (!d || d.status !== 'MENUNGGU_TTD') tolak_('Dokumen ini tidak sedang menunggu tanda tangan.'); if (c.length < 5) tolak_('Alasan wajib diisi.', { alasan: 'Minimal 5 huruf.' }); DB.ubah('DE_DOKUMEN', p.id, { status: 'DITOLAK', alasan: c }); catat_(ctx, 'Tolak dokumen', p.id, '', JSON.parse(d.data).ringkas, c); return true; } };
A['dok.tarik'] = { tulis: true, izin: ['dokumen', 'setujui'], fn: function (ctx, p) { var d = DB.ambil('DE_DOKUMEN', p.id), c = teks_(p.alasan, 300); if (!d || d.status !== 'TERBIT') tolak_('Hanya dokumen terbit yang bisa ditarik.'); if (c.length < 5) tolak_('Alasan wajib diisi.', { alasan: 'Minimal 5 huruf.' }); DB.ubah('DE_DOKUMEN', p.id, { status: 'DITARIK', alasan: c }); catat_(ctx, 'Tarik dokumen', p.id, d.nomor, 'DITARIK', c); return true; } };
A['dok.list'] = { izin: ['dokumen', 'lihat'], fn: function (ctx) {
  return { dokumen: DB.semua('DE_DOKUMEN').slice(-400).reverse().map(function (d) { var o = JSON.parse(d.data || '{}'), t = JSON.parse(d.penandatangan || '{}'); return { id: d.id_dokumen, jenis: d.jenis, acuan: d.acuan, nomor: d.nomor, status: d.status, ringkas: o.ringkas, dibuat: d.dibuat, oleh: namaUser_(d.diajukan_oleh), terbit: d.terbit, ttd: t.nama || '', kode: d.status === 'TERBIT' || d.status === 'DITARIK' ? d.kode : '', drive: !!d.file_id, alasan: d.alasan }; }),
    template: Object.keys(JENIS_DOK).map(function (j) { var t = templateAktif_(j); return { jenis: j, nama: JENIS_DOK[j].nama, ada: !!t, id: t ? t.id_template : '', judul: t ? t.nama : '', mesin: t ? t.mesin : '', versi: t ? Number(t.versi) : 0, url: t && owner_(ctx) ? urlTemplate_(t) : '', bidang: t ? JSON.parse(t.bidang || '[]') : [], diperbarui: t ? t.diperbarui : '' }; }), kunci: { umum: KUNCI_UMUM, jenis: KUNCI_JENIS, tabel: TABEL_DOK } };
} };
A['dok.unduh'] = { izin: ['dokumen', 'lihat'], fn: function (ctx, p) { var d = DB.ambil('DE_DOKUMEN', p.id); if (!d) throw galat_('NOT_FOUND', 'Dokumen tidak ditemukan.'); var o = JSON.parse(d.data); o.nomor = d.nomor; o.status = d.status; if (d.file_id) { var b = DriveApp.getFileById(d.file_id).getBlob(); return { nama: o.nama + '.pdf', b64: Utilities.base64Encode(b.getBytes()) }; } return { nama: o.nama + '.pdf', isi: o }; } };
/* Halaman cek keaslian: terbuka untuk umum, hanya menampilkan ringkasan. */
A['dok.cek'] = { publik: true, fn: function (ctx, p) {
  var k = teks_(p.kode, 30).toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/(.{4})(?=.)/g, '$1-'); if (k.length !== 19) return { ada: false }; var d = DB.semua('DE_DOKUMEN').filter(function (x) { return x.kode && sama_(x.kode, k) && (x.status === 'TERBIT' || x.status === 'DITARIK'); })[0]; if (!d) { Utilities.sleep(300); return { ada: false }; }
  var t = JSON.parse(d.penandatangan || '{}'), o = JSON.parse(d.data); return { ada: true, jenis: JENIS_DOK[d.jenis].nama, nomor: d.nomor, status: d.status, ringkas: o.ringkas, terbit: d.terbit, ttd: t.nama, jabatan: t.jabatan, usaha: o.peta.USAHA_NAMA, hash: d.hash_pdf, alasan: d.status === 'DITARIK' ? d.alasan : '' };
} };

/* ---------- template ---------- */
function templateAktif_(j) { return DB.semua('DE_TEMPLATE').filter(function (t) { return t.jenis === j && Number(t.aktif); })[0] || null; }
function urlTemplate_(t) { return 'https://docs.google.com/' + (t.mesin === 'sheets' ? 'spreadsheets' : 'document') + '/d/' + t.file_id + '/edit'; }
function bidangKustom_(t) { var a = []; try { a = JSON.parse(t.bidang || '[]'); } catch (e) { } return a.filter(function (b) { return b.kustom; }).map(function (b) { return b.kunci; }); }
function pindaiTeks_(teks, jenis) {
  var ada = {}, h = [], kenal = KUNCI_UMUM.concat(KUNCI_JENIS[jenis] || []), tb = TABEL_DOK[jenis] || [], masalah = [];
  (String(teks).match(/\{\{[^{}]+\}\}/g) || []).forEach(function (m) { var i = m.slice(2, -2).trim(), t = i.match(/^([#\/?])\s*([A-Z0-9_]+)$/); if (t) { if (t[1] === '#' && tb.indexOf(t[2]) < 0) masalah.push('Tabel ' + t[2] + ' tidak dikenal untuk dokumen ini.'); return; } var k = i.split('|')[0].trim(); if (!/^[A-Z0-9_]+$/.test(k)) { masalah.push('Penulisan ' + m + ' tidak valid. Pakai huruf besar, angka, dan garis bawah.'); return; } if (ada[k]) return; ada[k] = 1; h.push({ kunci: k, kustom: kenal.indexOf(k) < 0 }); });
  if (!h.length) masalah.push('Tidak ada placeholder {{...}} di template ini.'); return { bidang: h, masalah: masalah };
}
function teksTemplate_(id, mesin) {
  if (mesin === 'sheets') return SpreadsheetApp.openById(id).getSheets().map(function (s) { return s.getDataRange().getValues().map(function (r) { return r.join('\n'); }).join('\n'); }).join('\n');
  var d = DocumentApp.openById(id); return [d.getHeader(), d.getBody(), d.getFooter()].map(function (b) { return b ? b.getText() : ''; }).join('\n');
}
A['dok.template.pasang'] = { owner: true, tulis: true, fn: function (ctx, p) {
  if (!JENIS_DOK[p.jenis]) tolak_('Jenis dokumen tidak dikenal.'); butuhDocs_(); var m = String(p.url || '').match(/\/(document|spreadsheets)\/d\/([A-Za-z0-9_-]{20,})/); if (!m) tolak_('Tempel tautan Google Docs atau Google Sheets.', { url: 'Tautan tidak dikenali.' }); return pasangTemplate_(ctx, p.jenis, m[2], m[1] === 'spreadsheets' ? 'sheets' : 'docs');
} };
function pasangTemplate_(ctx, jenis, id, mesin) {
  var nama, tx; try { nama = DriveApp.getFileById(id).getName(); tx = teksTemplate_(id, mesin); } catch (e) { tolak_('Template tidak bisa dibuka. Pastikan berkasnya milik akun Google pemasang aplikasi.', { url: 'Tidak bisa dibuka.' }); }
  var h = pindaiTeks_(tx, jenis), lama = DB.semua('DE_TEMPLATE').filter(function (t) { return t.jenis === jenis; }), v = lama.length + 1; if (h.masalah.length && !h.bidang.length) tolak_(h.masalah[0], { url: h.masalah[0] });
  lama.forEach(function (t) { if (Number(t.aktif)) DB.ubah('DE_TEMPLATE', t.id_template, { aktif: 0 }); }); var tpl = { id_template: idBaru_('T'), jenis: jenis, nama: nama, mesin: mesin, file_id: id, bidang: JSON.stringify(h.bidang), versi: v, aktif: 1, diperbarui: kini_(), oleh: ctx.user ? ctx.user.id_user : 'SISTEM' }; DB.tambah('DE_TEMPLATE', [tpl]); catat_(ctx, 'Pasang template dokumen', tpl.id_template, '', JENIS_DOK[jenis].nama + ' · ' + nama + ' · versi ' + v); return { bidang: h.bidang, masalah: h.masalah, versi: v };
}
A['dok.template.pindai'] = { owner: true, tulis: true, fn: function (ctx, p) { var t = templateAktif_(p.jenis); if (!t) tolak_('Template belum dipasang.'); butuhDocs_(); var h = pindaiTeks_(teksTemplate_(t.file_id, t.mesin), p.jenis); DB.ubah('DE_TEMPLATE', t.id_template, { bidang: JSON.stringify(h.bidang), diperbarui: kini_() }); return h; } };
A['dok.template.bawaan'] = { owner: true, tulis: true, fn: function (ctx, p) { if (!JENIS_DOK[p.jenis]) tolak_('Jenis dokumen tidak dikenal.'); butuhDocs_(); return pasangTemplate_(ctx, p.jenis, buatTemplateBawaan_(p.jenis), 'docs'); } };
function butuhDocs_() { if (typeof DocumentApp === 'undefined') throw galat_('DEMO', 'Template Google Docs hanya tersedia setelah aplikasi dipasang di Apps Script.'); }

/* ---------- mengisi template ---------- */
function nilaiIsian_(token, baris, umum) {              // "NOMINAL|rupiah" → teks
  var b = token.replace(/^\{\{|\}\}$/g, '').split('|').map(function (x) { return x.trim(); }), k = b.shift(), v = baris && baris[k] !== undefined ? baris[k] : umum[k]; if (v === undefined || v === null) v = '';
  var polos = !b.length; b.forEach(function (u) { var a = u.split(':'), f = a.shift().toLowerCase(), arg = a.join(':'); if (f === 'bawaan') { if (v === '') v = arg; return; } if (v === '') return; if (f === 'rupiah') v = HT.rupiah(v); else if (f === 'ribuan') v = HT.ribuan(v); else if (f === 'terbilang') v = HT.terbilang(v) + (arg === 'rupiah' ? ' rupiah' : ''); else if (f === 'kapital') v = String(v).toUpperCase(); else if (f === 'kecil') v = String(v).toLowerCase(); else if (f === 'judul') v = HT.kapital(v); });
  if (polos && typeof v === 'number') v = Math.abs(v) >= 1000 ? HT.ribuan(v) : String(v); return String(v).replace(/[{}]/g, '');
}
function barisKosong_() { return { NO: '', NAMA: 'Tidak ada transaksi', URAIAN: 'Tidak ada transaksi', TANGGAL_BARIS: 'Tidak ada transaksi', NOMINAL: '', KETERANGAN: '', JATUH_TEMPO: '', ESTIMASI: '', POTONGAN: '', DITERIMA: '', CASH: '', TEMPO: '' }; }
function gambar_(kunci, umum) { if (kunci === 'QR') return umum.KODE_VERIFIKASI ? { blob: Utilities.newBlob(QR.png(QR.buat(umum.URL_VERIFIKASI.charAt(0) === '/' ? umum.KODE_VERIFIKASI : umum.URL_VERIFIKASI), 6).map(function (b) { return b > 127 ? b - 256 : b; }), 'image/png', 'qr.png'), lebar: 92 } : null; var m = String(aturan_('usaha_logo')).match(/^data:(image\/[a-z]+);base64,(.+)$/); return m && m[1] !== 'image/webp' ? { blob: Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], 'logo'), lebar: 90 } : null; }
function render_(t, o, nama, folder) {
  if (typeof DocumentApp === 'undefined') return null; var salin = DriveApp.getFileById(t.file_id).makeCopy('(proses) ' + nama, folder);
  try { if (t.mesin === 'sheets') isiSheets_(salin.getId(), o); else isiDocs_(salin.getId(), o); var pdf = salin.getAs('application/pdf').setName(nama + '.pdf'), f = folder.createFile(pdf); return { id: f.getId(), hash: Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, pdf.getBytes()).map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('') }; }
  finally { salin.setTrashed(true); }
}
var POLA_ISIAN = '\\{\\{[^{}]+\\}\\}';
function isiDocs_(id, o) {
  var doc = DocumentApp.openById(id);
  [doc.getHeader(), doc.getBody(), doc.getFooter()].forEach(function (b) {
    if (!b) return;
    b.getTables().forEach(function (tb) {
      for (var r = 0; r < tb.getNumRows(); r++) {
        var row = tb.getRow(r), m = row.getText().match(/\{\{\s*#\s*([A-Z0-9_]+)\s*\}\}/); if (!m) continue; row.replaceText('\\{\\{\\s*[#/]\\s*' + m[1] + '\\s*\\}\\}', '');
        var d = o.tabel[m[1]] || []; if (!d.length) d = [barisKosong_()]; d.forEach(function (x, i) { gantiDocs_(tb.insertTableRow(r + 1 + i, row.copy()), x, o.peta); }); tb.removeRow(r); r += d.length - 1;
      }
    });
    b.getParagraphs().forEach(function (pr) { var m = pr.getText().match(/\{\{\s*\?\s*([A-Z0-9_]+)\s*\}\}/); if (!m) return; var v = o.peta[m[1]], tp = pr.getText(), aw = tp.indexOf(m[0]), ak = tp.search(new RegExp('\\{\\{\\s*/\\s*' + m[1] + '\\s*\\}\\}')); if ((v === undefined || v === '' || v === 0 || v === null) && ak > aw) pr.editAsText().deleteText(aw, tp.indexOf('}}', ak) + 1); else pr.replaceText('\\{\\{\\s*[?/]\\s*' + m[1] + '\\s*\\}\\}', ''); });
    gantiDocs_(b, null, o.peta);
  }); doc.saveAndClose();
}
function gantiDocs_(el, baris, umum) {
  var f, jaga = 0;
  while ((f = el.findText(POLA_ISIAN)) && jaga++ < 3000) {
    var t = f.getElement().asText(), a = f.getStartOffset(), z = f.getEndOffsetInclusive(), m = t.getText().substring(a, z + 1), k = m.slice(2, -2).split('|')[0].trim();
    if (k === 'QR' || k === 'LOGO') { t.deleteText(a, z); var g = gambar_(k, umum); if (g) { var im = t.getParent().asParagraph().appendInlineImage(g.blob), w = im.getWidth(), h = im.getHeight(); im.setWidth(g.lebar); im.setHeight(Math.round(h * g.lebar / w)); } continue; }
    var v = nilaiIsian_(m, baris, umum); if (v) t.insertText(z + 1, v); t.deleteText(a, z);             // sisip setelah penanda → gaya tulisan ikut penanda
  }
}
function isiSheets_(id, o) {
  var ss = SpreadsheetApp.openById(id);
  ss.getSheets().forEach(function (sh) {
    var lc = Math.max(1, sh.getLastColumn()), r, v = sh.getDataRange().getValues();
    for (r = v.length; r >= 1; r--) { var m = v[r - 1].join(' ').match(/\{\{\s*#\s*([A-Z0-9_]+)\s*\}\}/); if (!m) continue; var d = o.tabel[m[1]] || [], asal = v[r - 1]; if (!d.length) d = [barisKosong_()]; if (d.length > 1) { sh.insertRowsAfter(r, d.length - 1); for (var i = 1; i < d.length; i++) sh.getRange(r, 1, 1, lc).copyTo(sh.getRange(r + i, 1, 1, lc)); } sh.getRange(r, 1, d.length, lc).setValues(d.map(function (x) { return asal.map(function (c) { return selSheets_(c, x, o.peta); }); })); }
    v = sh.getDataRange().getValues(); v.forEach(function (row, y) { row.forEach(function (c, x) { if (typeof c !== 'string' || c.indexOf('{{') < 0) return; var g = c.match(/\{\{\s*(QR|LOGO)\s*\}\}/); if (g) { var im = gambar_(g[1], o.peta); sh.getRange(y + 1, x + 1).setValue(''); if (im) { var pic = sh.insertImage(im.blob, x + 1, y + 1), w = pic.getWidth(), h = pic.getHeight(); pic.setWidth(im.lebar); pic.setHeight(Math.round(h * im.lebar / w)); } return; } sh.getRange(y + 1, x + 1).setValue(selSheets_(c, null, o.peta)); }); });
  }); SpreadsheetApp.flush();
}
function selSheets_(c, baris, umum) { if (typeof c !== 'string' || c.indexOf('{{') < 0) return c; c = c.replace(/\{\{\s*[#\/?]\s*[A-Z0-9_]+\s*\}\}/g, ''); var m = c.match(/^\s*\{\{\s*([A-Z0-9_]+)\s*(\|\s*(rupiah|ribuan)\s*)?\}\}\s*$/); if (m && m[1] !== 'QR' && m[1] !== 'LOGO') { var v = baris && baris[m[1]] !== undefined ? baris[m[1]] : umum[m[1]]; if (typeof v === 'number' && !m[2]) return v; } return c.replace(/\{\{[^{}]+\}\}/g, function (t) { return /\{\{\s*(QR|LOGO)\s*\}\}/.test(t) ? t : nilaiIsian_(t, baris, umum); }); }

/* Arsip PDF otomatis setelah laporan disetujui: Laporan/2026/12 (tanpa QR). */
function arsipPdfLaporan_(id) {
  var t = templateAktif_('laporan'); if (!t || typeof DocumentApp === 'undefined') return; var l = DB.ambil('LAPORAN_HARIAN', id); if (!l || l.status !== STATUS.SETUJU) return; var o = isiDok_('laporan', id), p = o.peta; p.NOMOR = '(arsip internal)'; p.TANGGAL = HT.tgl(hariIni_(), 'panjang'); p.PENANDATANGAN = p.PENYETUJU; p.JABATAN_PENANDATANGAN = ''; p.KODE_VERIFIKASI = ''; p.URL_VERIFIKASI = '';
  render_(t, o, o.nama, folder_('Laporan/' + l.tanggal.slice(0, 4) + '/' + l.tanggal.slice(5, 7)));
}

/* Template bawaan: dibuat sekali di Drive, lalu bebas didesain ulang oleh Owner di Google Docs. */
function buatTemplateBawaan_(jenis) {
  var d = DocumentApp.create('Template ' + JENIS_DOK[jenis].nama), b = d.getBody(), H = DocumentApp.HorizontalAlignment, navy = '#021C57', redup = '#5B6678'; b.setMarginTop(42).setMarginBottom(42).setMarginLeft(48).setMarginRight(48);
  var par = function (t, u, o) { o = o || {}; var p = b.appendParagraph(t); p.setSpacingBefore(o.atas || 0).setSpacingAfter(o.bawah === undefined ? 4 : o.bawah); if (o.rata) p.setAlignment(o.rata); var x = p.editAsText(); x.setFontFamily('Arial').setFontSize(u || 10).setBold(!!o.tebal).setForegroundColor(o.warna || '#17213A'); return p; };
  var tabel = function (kepala, isi, lebar) { var t = b.appendTable([kepala].concat(isi)); t.setBorderColor('#D5DCE9').setBorderWidth(0.5); for (var r = 0; r < t.getNumRows(); r++) for (var c = 0; c < t.getRow(r).getNumCells(); c++) { var s = t.getCell(r, c), kn = c > 0 && /\|(rupiah|ribuan)/.test(isi[0][c]); s.setPaddingTop(4).setPaddingBottom(4).setPaddingLeft(6).setPaddingRight(6); if (lebar) s.setWidth(lebar[c]); s.editAsText().setFontFamily('Arial').setFontSize(9).setBold(r === 0 || /TOTAL|SALDO_BERSIH|LABA_BERSIH/.test(isi[r - 1][isi[0].length - 1]) && r > 1).setForegroundColor(r === 0 ? navy : '#17213A'); if (r === 0) s.setBackgroundColor('#EEF3FB'); s.getChild(0).asParagraph().setAlignment(kn ? H.RIGHT : H.LEFT); } par('', 4, { bawah: 4 }); return t; };
  par('{{LOGO}}', 10); par('{{USAHA_NAMA}}', 15, { tebal: true, warna: navy, bawah: 0 }); par('{{USAHA_ALAMAT}}  {{USAHA_WA}}', 9, { warna: redup, bawah: 10 }); b.appendHorizontalRule();
  if (jenis === 'laporan') {
    par('LAPORAN KAS HARIAN', 13, { tebal: true, warna: navy, atas: 10, bawah: 0 }); par('{{TANGGAL_LAPORAN}}   ·   Nomor {{NOMOR}}', 9, { warna: redup, bawah: 10 });
    tabel(['Saldo', 'Jumlah'], [['Sisa kas', '{{SISA_KAS|rupiah}}'], ['Penyesuaian {{ALASAN_PENYESUAIAN}}', '{{PENYESUAIAN|rupiah}}'], ['Dana tambahan', '{{DANA_TAMBAHAN|rupiah}}'], ['Saldo awal', '{{SALDO_AWAL|rupiah}}']], [330, 170]);
    par('Belanja cash', 11, { tebal: true, warna: navy }); tabel(['No', 'Nama', 'Nominal'], [['{{#CASH}}{{NO}}', '{{NAMA}}', '{{NOMINAL|rupiah}}{{/CASH}}'], ['', 'Total belanja cash', '{{TOTAL_CASH|rupiah}}']], [30, 300, 170]); par('Operasional', 11, { tebal: true, warna: navy }); tabel(['No', 'Nama biaya', 'Nominal'], [['{{#OPERASIONAL}}{{NO}}', '{{NAMA}}', '{{NOMINAL|rupiah}}{{/OPERASIONAL}}'], ['', 'Total operasional', '{{TOTAL_OPERASIONAL|rupiah}}'], ['', 'Saldo akhir bersih', '{{SALDO_BERSIH|rupiah}}']], [30, 300, 170]);
    par('Belanja tempo', 11, { tebal: true, warna: navy }); tabel(['No', 'Nama', 'Jatuh tempo', 'Nominal'], [['{{#TEMPO}}{{NO}}', '{{NAMA}}', '{{JATUH_TEMPO}}', '{{NOMINAL|rupiah}}{{/TEMPO}}'], ['', 'Total tempo', '', '{{TOTAL_TEMPO|rupiah}}']], [30, 210, 100, 160]); par('Pencairan dapur ({{JENIS_PENCAIRAN}})', 11, { tebal: true, warna: navy }); tabel(['Dapur', 'Estimasi', 'Potongan', 'Diterima'], [['{{#PENCAIRAN}}{{NAMA}}', '{{ESTIMASI|rupiah}}', '{{POTONGAN|rupiah}}', '{{DITERIMA|rupiah|bawaan:belum cair}}{{/PENCAIRAN}}'], ['Total pencairan', '', '', '{{TOTAL_PENCAIRAN|rupiah}}']], [170, 110, 110, 110]);
    tabel(['Hasil', 'Jumlah'], [['Total pengeluaran (cash + tempo)', '{{TOTAL_PENGELUARAN|rupiah}}'], ['Laba kotor', '{{LABA_KOTOR|rupiah}}'], ['Laba bersih', '{{LABA_BERSIH|rupiah}}']], [330, 170]); par('{{?CATATAN}}Catatan: {{CATATAN}}{{/CATATAN}}', 9, { warna: redup });
  } else if (jenis === 'rekap') {
    par('REKAP KEUANGAN {{JENIS_REKAP|kapital}}', 13, { tebal: true, warna: navy, atas: 10, bawah: 0 }); par('Periode {{PERIODE}}   ·   {{JUMLAH_HARI}} laporan   ·   Nomor {{NOMOR}}', 9, { warna: redup, bawah: 10 });
    tabel(['Ringkasan', 'Jumlah'], [['Saldo awal periode', '{{SALDO_AWAL|rupiah}}'], ['Saldo akhir periode', '{{SALDO_AKHIR|rupiah}}'], ['Belanja cash', '{{TOTAL_CASH|rupiah}}'], ['Belanja tempo', '{{TOTAL_TEMPO|rupiah}}'], ['Operasional', '{{TOTAL_OPERASIONAL|rupiah}}'], ['Pencairan dapur', '{{TOTAL_PENCAIRAN|rupiah}}'], ['Laba kotor', '{{LABA_KOTOR|rupiah}}'], ['Laba bersih', '{{LABA_BERSIH|rupiah}}']], [330, 170]);
    par('Rincian harian', 11, { tebal: true, warna: navy }); tabel(['Tanggal', 'Cash', 'Operasional', 'Tempo', 'Pencairan', 'Laba bersih'], [['{{#HARIAN}}{{TANGGAL_BARIS}}', '{{CASH|ribuan}}', '{{OPERASIONAL|ribuan}}', '{{TEMPO|ribuan}}', '{{PENCAIRAN|ribuan}}', '{{LABA_BERSIH|ribuan}}{{/HARIAN}}']], [110, 78, 78, 78, 78, 78]); par('Belanja per nama', 11, { tebal: true, warna: navy }); tabel(['Nama', 'Cash', 'Tempo'], [['{{#NAMA}}{{NAMA}}', '{{CASH|rupiah}}', '{{TEMPO|rupiah}}{{/NAMA}}']], [240, 130, 130]); par('Pencairan per dapur', 11, { tebal: true, warna: navy }); tabel(['Dapur', 'Estimasi', 'Potongan', 'Diterima'], [['{{#DAPUR}}{{NAMA}}', '{{ESTIMASI|rupiah}}', '{{POTONGAN|rupiah}}', '{{DITERIMA|rupiah}}{{/DAPUR}}']], [170, 110, 110, 110]);
  } else if (jenis === 'kuitansi') {
    par('KUITANSI PEMBAYARAN', 13, { tebal: true, warna: navy, atas: 10, bawah: 0 }); par('Nomor {{NOMOR}}', 9, { warna: redup, bawah: 10 }); par('Dibayarkan kepada: {{PENERIMA}}', 11); par('Tanggal bayar: {{TANGGAL_BAYAR}}', 11); par('Untuk: {{UNTUK}}', 11, { bawah: 10 });
    tabel(['Tanggal belanja', 'Tagihan', 'Dibayar', 'Sisa'], [['{{#RINCIAN}}{{TANGGAL_BELANJA}}', '{{TAGIHAN|rupiah}}', '{{DIBAYAR|rupiah}}', '{{SISA|rupiah}}{{/RINCIAN}}']], [170, 110, 110, 110]); par('Jumlah dibayar: {{JUMLAH|rupiah}}', 13, { tebal: true, warna: navy, bawah: 0 }); par('({{JUMLAH|terbilang:rupiah}})', 10, { warna: redup, bawah: 12 });
  } else {
    par('NOTA TAGIHAN', 13, { tebal: true, warna: navy, atas: 10, bawah: 0 }); par('Nomor {{NOMOR}}   ·   {{TANGGAL_NOTA}}', 9, { warna: redup, bawah: 10 }); par('Kepada: {{DAPUR}}', 11, { tebal: true, bawah: 0 }); par('{{ALAMAT_DAPUR}}  {{PIC_DAPUR}}', 10, { warna: redup, bawah: 10 });
    tabel(['No', 'Uraian', 'Jumlah'], [['{{#RINCIAN}}{{NO}}', '{{URAIAN}}', '{{JUMLAH|rupiah}}{{/RINCIAN}}'], ['', 'Total tagihan', '{{TOTAL|rupiah}}']], [30, 300, 170]); par('Terbilang: {{TOTAL|terbilang:rupiah}}', 10, { warna: redup, bawah: 12 });
  }
  par('{{TANGGAL}}', 10, { atas: 8, bawah: 2 }); par('Ditandatangani secara elektronik oleh', 9, { warna: redup, bawah: 2 }); par('{{QR}}', 10, { bawah: 2 }); par('{{PENANDATANGAN}}', 11, { tebal: true, bawah: 0 }); par('{{JABATAN_PENANDATANGAN}}', 9, { warna: redup, bawah: 6 }); par('Cek keaslian: {{URL_VERIFIKASI}}', 8, { warna: redup }); par('Kode: {{KODE_VERIFIKASI}}', 8, { warna: redup });
  d.saveAndClose(); try { DriveApp.getFileById(d.getId()).moveTo(folder_('Template')); } catch (e) { } return d.getId();
}

/* ===== Migrasi.gs ===== */
/* =====================================================================
 * Migrasi.gs — Pemasangan pertama, penyelarasan skema, impor dari spreadsheet
 * lama, cadangan, dan pemicu berkala.
 *
 *  JALANKAN DARI EDITOR:
 *   setupAplikasi     sekali saat pemasangan (aman diulang, tidak menimpa apa pun)
 *   migrasiSkema      setelah memperbarui kode ke versi baru
 *   resetSandiOwner   bila password Owner hilang dan email tidak bisa diakses
 *   bersihkanCache    setelah mengubah data langsung di Google Sheets
 * ===================================================================== */
var A = typeof A === 'undefined' ? {} : A;                                  // daftar aksi API, dibagi semua berkas (urutan berkas bebas)
function setupAplikasi() {
  Logger.log('Memulai pemasangan ' + APP_NAMA + ' ' + APP_VERSI);
  if (!prop_('FOLDER_ROOT')) setProp_('FOLDER_ROOT', DriveApp.createFolder(APP_NAMA).getId());
  if (!prop_('SPREADSHEET_ID')) { var ss = SpreadsheetApp.create('Database ' + APP_NAMA); ss.setSpreadsheetTimeZone(Session.getScriptTimeZone()); setProp_('SPREADSHEET_ID', ss.getId()); try { DriveApp.getFileById(ss.getId()).moveTo(DriveApp.getFolderById(prop_('FOLDER_ROOT'))); } catch (e) { } }
  rahasia_(); migrasiSkema(); ['Laporan', 'Dokumen', 'Template', 'Cadangan'].forEach(folder_);
  var baru = kunci_(function () {
    if (ownerAktif_().length) return null; var email = ''; try { email = Session.getEffectiveUser().getEmail(); } catch (e) { }
    var s = sandiAcak_(), u = { id_user: idBaru_('U'), username: 'owner', nama: 'Owner', email: email, jabatan: 'Pemilik', id_peran: 'OWNER', aktif: 1, dibuat: kini_() }; DB.tambah('USERS', [u]); setSandi_(u.id_user, s, true); catat_(null, 'Buat akun Owner pertama', u.id_user); return s;
  });
  if (typeof DocumentApp !== 'undefined') Object.keys(JENIS_DOK).forEach(function (j) { try { kunci_(function () { if (!templateAktif_(j)) pasangTemplate_({ user: null }, j, buatTemplateBawaan_(j), 'docs'); }); } catch (e) { Logger.log('Template ' + j + ' dilewati: ' + e.message); } });
  pasangPemicu();
  Logger.log('Folder Drive : ' + DriveApp.getFolderById(prop_('FOLDER_ROOT')).getUrl()); Logger.log('Database     : ' + ss_().getUrl());
  if (baru) { Logger.log(''); Logger.log('AKUN OWNER PERTAMA (hanya tampil sekali, catat sekarang)'); Logger.log('   Username : owner'); Logger.log('   Password : ' + baru); Logger.log('   Password wajib diganti saat pertama masuk.'); }
  Logger.log(''); Logger.log('Pemasangan selesai');
}
/* Membuat tab & kolom yang belum ada. Tidak pernah menghapus kolom, tab, atau data. */
function migrasiSkema() {
  var ss = ss_(), n = 0;
  Object.keys(SKEMA).forEach(function (t) {
    var sh = ss.getSheetByName(t), kol = SKEMA[t].split(' '); if (!sh) { sh = ss.insertSheet(t); n++; }
    var lc = sh.getLastColumn(), ada = lc ? sh.getRange(1, 1, 1, lc).getValues()[0].map(String) : [], tambah = kol.filter(function (k) { return ada.indexOf(k.replace('#', '')) < 0; }); if (!tambah.length) return;
    var perlu = ada.length + tambah.length; if (perlu > sh.getMaxColumns()) sh.insertColumnsAfter(sh.getMaxColumns(), perlu - sh.getMaxColumns());
    tambah.forEach(function (k, i) { if (k.slice(-1) !== '#') sh.getRange(2, ada.length + 1 + i, Math.max(1, sh.getMaxRows() - 1), 1).setNumberFormat('@'); });
    sh.getRange(1, ada.length + 1, 1, tambah.length).setValues([tambah.map(function (k) { return k.replace('#', ''); })]).setFontWeight('bold').setBackground('#021C57').setFontColor('#FFFFFF'); sh.setFrozenRows(1); n += tambah.length;
  });
  var s1 = ss.getSheetByName('Sheet1') || ss.getSheetByName('Lembar1'); if (s1 && s1.getLastRow() === 0) ss.deleteSheet(s1); bersihkanCache();
  kunci_(function () { PERAN_BAWAAN.forEach(function (p) { if (!DB.ambil('PERAN', p.id_peran)) DB.tambah('PERAN', [{ id_peran: p.id_peran, nama_peran: p.nama_peran, izin: JSON.stringify(p.izin), bawaan: 1, aktif: 1 }]); }); });
  setProp_('SKEMA_VERSI', APP_VERSI); Logger.log('Skema selaras. ' + n + ' tab/kolom ditambahkan.'); return n;
}
function resetSandiOwner() { var s = sandiAcak_(), u = kunci_(function () { var o = ownerAktif_()[0]; if (!o) throw new Error('Tidak ada akun Owner aktif.'); setSandi_(o.id_user, s, true); catat_(null, 'Reset password Owner dari editor', o.id_user); return o; }); Logger.log('Username : ' + u.username); Logger.log('Password baru : ' + s); }

/* ---------- Drive ---------- */
function folder_(jalur) {
  var kk = 'F_' + jalur.replace(/\W/g, '_'), id = prop_(kk); if (id) try { return DriveApp.getFolderById(id); } catch (e) { }
  var b = jalur.split('/'), nama = b.pop(), induk = b.length ? folder_(b.join('/')) : DriveApp.getFolderById(prop_('FOLDER_ROOT')), f = induk.createFolder(nama); setProp_(kk, f.getId()); return f;
}
function infoDrive_() { var o = { cadangan_terakhir: prop_('CADANGAN_TERAKHIR'), contoh: prop_('DATA_CONTOH') === '1' }; try { o.folder = DriveApp.getFolderById(prop_('FOLDER_ROOT')).getUrl(); o.cadangan = folder_('Cadangan').getUrl(); } catch (e) { o.folder = ''; } return o; }
function cadangkan_() { var n = 'Cadangan ' + APP_NAMA + ' ' + kini_().replace('T', ' ').replace(/:/g, '.'), f = DriveApp.getFileById(prop_('SPREADSHEET_ID')).makeCopy(n, folder_('Cadangan')); setProp_('CADANGAN_TERAKHIR', kini_()); naikkanVersi_(['data']); return { nama: n, url: f.getUrl(), waktu: kini_() }; }
A['data.cadangkan'] = { owner: true, fn: function (ctx) { var c = cadangkan_(); catat_(ctx, 'Cadangkan data', '', '', c.nama); return c; } };

/* ---------- pemicu ---------- */
function pasangPemicu() {
  var ada = {}; ScriptApp.getProjectTriggers().forEach(function (t) { ada[t.getHandlerFunction()] = 1; });
  if (!ada.pemicuBerkala) ScriptApp.newTrigger('pemicuBerkala').timeBased().everyMinutes(5).create(); if (!ada.pemicuHarian) ScriptApp.newTrigger('pemicuHarian').timeBased().atHour(2).everyDays(1).create();
}
function pemicuBerkala() { if (!prop_('SPREADSHEET_ID')) return; prosesAntrean_('', 6); hangatkan_('pemicu'); }
function pemicuHarian() { if (Number(aturan_('cadangan_otomatis')) && HT.hariKe(hariIni_()) === 0) { cadangkan_(); kunci_(function () { catat_(null, 'Cadangan otomatis mingguan', ''); }); } }

/* ---------- impor dari spreadsheet DDP Kas Harian lain (versi lama / pemasangan lama) ----------
 * Sumber hanya DIBACA. Dicocokkan menurut nama kolom, aman diulang, dan bisa dipindai dulu tanpa menulis. */
var IMPOR = [
  { t: 'DAPUR' }, { t: 'NAMA_BELANJA' }, { t: 'USERS', kunci: function (r) { return String(r.username || '').trim().toLowerCase(); }, lewati: function (r) { return r.id_peran === 'OWNER' ? 'Akun Owner lama tidak diimpor.' : ''; }, tetap: true }, { t: 'PERAN', tetap: true },
  { t: 'LAPORAN_HARIAN', baru: 'diubah' }, { t: 'BELANJA', induk: 1 }, { t: 'OPERASIONAL', induk: 1 }, { t: 'PENCAIRAN', induk: 1 }, { t: 'PEMBAYARAN' }, { t: 'DE_DOKUMEN' }, { t: 'DE_NOMOR', maks: 'urut' }, { t: 'LOG_AKTIVITAS', opsi: 'log' }
];
A['data.impor'] = { owner: true, tulis: true, fn: function (ctx, p) {
  var m = String(p.sumber || '').match(/\/d\/([A-Za-z0-9_-]{15,})/), id = m ? m[1] : teks_(p.sumber, 100), kering = !p.jalankan, lapor = [], ingat = [], ss, pilih = {}; if (!id) tolak_('Tempel tautan spreadsheet lama.', { sumber: 'Wajib diisi.' }); if (id === prop_('SPREADSHEET_ID')) tolak_('Itu database aplikasi ini sendiri. Tempel spreadsheet yang LAMA.', { sumber: 'Database yang sama.' });
  try { ss = SpreadsheetApp.openById(id); } catch (e) { tolak_('Spreadsheet tidak bisa dibuka. Pastikan tautannya benar dan milik akun Google yang sama.', { sumber: 'Tidak bisa dibuka.' }); } if (!ss.getSheetByName('LAPORAN_HARIAN')) tolak_('Spreadsheet ini bukan database DDP Kas Harian (tab LAPORAN_HARIAN tidak ada).', { sumber: 'Bukan database yang cocok.' });
  IMPOR.forEach(function (r) {
    if (r.opsi && !p[r.opsi]) return; var sh = ss.getSheetByName(r.t); if (!sh || sh.getLastRow() < 2) return; var v = sh.getDataRange().getValues(), h = v[0].map(String), kol = kolom_(r.t), kf = r.kunci || function (x) { return String(x[kol[0]] || ''); }, hasil = { tabel: r.t, sumber: 0, tambah: 0, ubah: 0, lewati: 0 }, ada = {}, lihat = {}, tambah = [];
    DB.semua(r.t).forEach(function (x) { ada[kf(x)] = x; });
    var tgl = {}; if (r.t === 'LAPORAN_HARIAN') laporanAktif_().forEach(function (l) { tgl[l.tanggal] = l.id_laporan; });
    v.slice(1).forEach(function (b) {
      var o = {}; h.forEach(function (k, i) { if (kol.indexOf(k) > -1) o[k] = keTeks_(b[i]); }); if (!Object.keys(o).some(function (k) { return o[k] !== ''; })) return; hasil.sumber++; var k = kf(o), al = r.lewati ? r.lewati(o) : ''; if (al && ingat.indexOf(al) < 0) ingat.push(al);
      if (!k || lihat[k] || al) { hasil.lewati++; return; } lihat[k] = 1; if (r.t === 'LAPORAN_HARIAN' && !Number(o.arsip) && tgl[o.tanggal] && tgl[o.tanggal] !== k) { hasil.lewati++; ingat.push('Laporan ' + HT.tgl(o.tanggal) + ' sudah ada di aplikasi ini, versi lama dilewati.'); pilih[k] = 0; return; } if (r.induk && pilih[o.id_laporan] === 0) { hasil.lewati++; return; }
      var x = ada[k]; if (!x) { hasil.tambah++; tambah.push(o); return; } if (r.tetap || r.t === 'LOG_AKTIVITAS') { hasil.lewati++; return; }
      if (r.baru && String(o[r.baru]) <= String(x[r.baru])) { hasil.lewati++; pilih[k] = 0; return; } if (r.maks) { o[r.maks] = Math.max(Number(o[r.maks]) || 0, Number(x[r.maks]) || 0); }
      var beda = {}; Object.keys(o).forEach(function (c) { if (c !== kol[0] && String(o[c]) !== String(x[c])) beda[c] = o[c]; }); if (!Object.keys(beda).length) { hasil.lewati++; return; } hasil.ubah++; if (!kering) DB.ubah(r.t, k, beda);
    }); if (!kering && tambah.length) DB.tambah(r.t, tambah); lapor.push(hasil);
  });
  if (!kering) { var a = laporanAktif_()[0]; if (a) rambatkan_(a.tanggal); catat_(ctx, 'Impor data', id, '', lapor.map(function (l) { return l.tabel + ' +' + l.tambah; }).join(', ')); } return { nama: ss.getName(), kering: kering, hasil: lapor, ingat: ingat.slice(0, 20) };
} };

/* ===== Contoh.gs ===== */
/* =====================================================================
 * Contoh.gs — Data contoh untuk demo ke calon pembeli. Semua nama fiktif.
 * Riwayat dibuat lewat aksi yang sama dengan aplikasi (simpan, setujui, penyelesaian),
 * jadi angkanya selalu sah. Angka 15 & 16 Desember 2026 = uji wajib di PRD.
 * Diisi/dihapus lewat menu Pengaturan → Data. Tidak pernah menimpa data asli.
 * ===================================================================== */
var A = typeof A === 'undefined' ? {} : A;                                  // daftar aksi API, dibagi semua berkas (urutan berkas bebas)
var CONTOH_TETAP = {
  '2026-12-15': { dana: 10000000, alasan: 'Sesuai uang yang diterima di kas', bm: 7390600, cash: [['Minyak Goreng', 2430000], ['Beras', 4511200], ['Kacang Tanah', 1053000]], ops: [['Admin Bank', 10000]], tempo: [['Bu Nani Sayur', 860250], ['Bella Bumbu', 98000], ['Haji Mursid Daging', 31600000], ['Buncis', 385000], ['Bi Enci Buah', 690000], ['Yayuk Telur', 240000], ['Tempe Pak Ujang', 960000]], cair: [['Dapur Melati', 10271000], ['Dapur Kenanga', 18927500], ['Dapur Cempaka', 14290000], ['Dapur Dahlia', 1679500]] },
  '2026-12-16': { dana: 10334750, alasan: 'Sisa pencairan 15 Desember', bm: 9120400, cash: [['Minyak Goreng', 2916000], ['Beras', 5640000], ['Gula Pasir', 1340000]], ops: [['BBM', 50000], ['Plastik Kemasan', 37500], ['Parkir', 25000]], tempo: [['Bu Nani Sayur', 910500], ['Bella Bumbu', 1260000], ['Haji Mursid Daging', 27243500], ['Buncis', 410000], ['Bi Enci Buah', 520000], ['Yayuk Telur', 250000], ['Tempe Pak Ujang', 480000]], cair: [['Dapur Melati', 10420000], ['Dapur Kenanga', 17310000], ['Dapur Cempaka', 13707000], ['Dapur Dahlia', 1660000]] }
};
function isiContoh_(opsi) {
  opsi = opsi || {}; if (laporanAktif_().length) tolak_('Data contoh hanya bisa diisi saat belum ada laporan.');
  var b = 20261215, acak = function () { b = (b * 1103515245 + 12345) % 2147483648; return b / 2147483648; }, antara = function (a, z, k) { return Math.round((a + acak() * (z - a)) / k) * k; }, h = hariIni_(), sandi = {};
  var akun = function (nama, un, peran, jb, email) { var u = cariUser_(un); if (!u) { u = { id_user: idBaru_('U'), username: un, nama: nama, email: email, jabatan: jb, id_peran: peran, aktif: 1, dibuat: kini_() }; DB.tambah('USERS', [u]); } var s = (opsi.sandi && opsi.sandi[un]) || sandiAcak_(); setSandi_(u.id_user, s, !opsi.sandi); sandi[un] = s; return { user: DB.ambil('USERS', u.id_user) }; };
  var cO = { user: ownerAktif_()[0] }, cG = akun('Rina Wijaya', 'gudang', 'GUDANG', 'KA Gudang & Akuntan', 'gudang@contoh.id'), cM = akun('Budi Santoso', 'manajer', 'MANAJER', 'Manajer Operasional', 'manajer@contoh.id');
  var nm = {}, dp = {}; [['Beras', 'barang', 1], ['Minyak Goreng', 'barang', 1], ['Gula Pasir', 'barang', 0], ['Kacang Tanah', 'barang', 0], ['Tepung Terigu', 'barang', 0], ['Bawang Merah', 'barang', 0], ['Susu Kotak', 'barang', 0], ['Bu Nani Sayur', 'orang', 0], ['Bella Bumbu', 'toko', 0], ['Haji Mursid Daging', 'orang', 0], ['Buncis', 'barang', 0], ['Bi Enci Buah', 'orang', 0], ['Yayuk Telur', 'orang', 0], ['Tempe Pak Ujang', 'orang', 0]].forEach(function (x) { nm[x[0]] = A['master.simpan'].fn(cO, { nama: x[0], jenis: x[1], pantau: x[2] }).id; });
  [['Dapur Melati', 'Jl. Melati No. 12', 'Ibu Sari'], ['Dapur Kenanga', 'Jl. Kenanga No. 4', 'Pak Dedi'], ['Dapur Cempaka', 'Jl. Cempaka No. 27', 'Ibu Wulan'], ['Dapur Dahlia', 'Jl. Dahlia No. 9', 'Pak Yusuf']].forEach(function (x) { dp[x[0]] = A['master.simpan'].fn(cO, { tabel: 'dapur', nama: x[0], alamat: x[1], pic: x[2], wa: '' }).id; });
  if (!aturan_('usaha_alamat')) { simpanAturan_(cO, 'usaha_alamat', 'Jl. Raya Contoh No. 88'); }
  var hari = []; for (var i = opsi.hari || 72; i >= 1; i--) { var t = HT.tambahHari(h, -i); if (HT.hariKerja(t, aturan_('hari_awal_minggu'), aturan_('hari_akhir_minggu'))) hari.push(t); } var nH = hari.length, sebelum = null;
  hari.forEach(function (t, n) {
    var tetap = CONTOH_TETAP[t], sisaHari = nH - 1 - n, d = {};
    _PALSU = t + 'T09:1' + antara(0, 9, 1) + ':00';
    if (sebelum) {                                       // penyelesaian H+1: dana cair & bayar tempo hari sebelumnya
      var lb = paket_(DB.ambil('LAPORAN_HARIAN', sebelum.id)), ts = CONTOH_TETAP[lb.tanggal], tunda = !ts && sisaHari < 9 && sisaHari % 4 === 1;
      A['h1.simpan'].fn(cG, { tanggal: HT.tambahHari(lb.tanggal, 1), cair: lb.cair.map(function (c, q) { var pt = ts ? (ts.cair[q][2] || 0) : acak() < 0.07 ? antara(15000, 90000, 5000) : 0; return { id: c.id, nilai: c.estimasi, potongan: pt, alasan: pt ? (ts ? ts.cair[q][3] : ['Selisih timbangan', 'Barang diretur', 'Kurang kirim'][antara(0, 2, 1)]) : '' }; }),
        bayar: lb.belanja.filter(function (x) { return x.metode === 'tempo'; }).map(function (x, q) { return { id: x.id, nominal: tunda && x.nama === 'Bella Bumbu' ? 0 : tunda && /Mursid/.test(x.nama) ? Math.round(x.nominal * 0.8 / 50000) * 50000 : x.nominal }; }) });
    }
    var dasar = dasarKas_(t), punyaSaldo = !!sebelum, belanja = [], ops, cair;
    if (tetap) { d.dana = tetap.dana; d.alasan_dana = tetap.alasan; d.cair_bm = tetap.bm; belanja = tetap.cash.map(function (x) { return { id_nama: nm[x[0]], metode: 'cash', nominal: x[1] }; }).concat(tetap.tempo.map(function (x) { return { id_nama: nm[x[0]], metode: 'tempo', nominal: x[1] }; })); ops = tetap.ops; cair = tetap.cair; }
    else {
      d.dana = punyaSaldo ? dasar.dana : 10000000; if (!punyaSaldo) d.alasan_dana = 'Modal awal kas'; else if (dasar.dana > 0 && dasar.sisa + dasar.dana > ([3, 6].indexOf(HT.hariKe(t)) > -1 ? 12500000 : 15500000)) { d.dana = Math.max(0, Math.round((dasar.dana - Math.min(dasar.dana, dasar.sisa + dasar.dana - antara(10800000, 12200000, 50000))) / 50000) * 50000); d.alasan_dana = 'Sebagian dana disetor ke rekening usaha'; }
      ops = [['BBM', antara(30000, 80000, 5000)]]; if (acak() < 0.6) ops.push(['Parkir', antara(10000, 25000, 5000)]); if (acak() < 0.35) ops.push(['Admin Bank', 10000]); if (acak() < 0.3) ops.push(['Plastik Kemasan', antara(20000, 60000, 2500)]); if (acak() < 0.25) ops.push(['Ongkos Bongkar', antara(40000, 90000, 5000)]); var jo = ops.reduce(function (s, x) { return s + x[1]; }, 0), saldo = dasar.sisa + d.dana - jo, target = HT.tambahHari(t, 1) === '2026-12-15' ? saldo - 1052700 : Math.min(saldo * antara(62, 82, 1) / 100, antara(8200000, 11500000, 100)); if (HT.tambahHari(t, 1) !== '2026-12-15') target = Math.max(1200000, Math.round(target / 100) * 100);
      var my = antara(1900000, 2900000, 6000), ls = [['Gula Pasir', antara(400000, 1300000, 5000)], ['Kacang Tanah', antara(500000, 1100000, 5000)], ['Tepung Terigu', antara(300000, 800000, 5000)], ['Bawang Merah', antara(300000, 900000, 5000)], ['Susu Kotak', antara(500000, 1200000, 5000)]].filter(function () { return acak() < 0.42; }), jl = ls.reduce(function (s, x) { return s + x[1]; }, 0), br = target - my - jl; if (br < 900000) { ls = []; br = target - my; if (br < 500000) { my = Math.round(target * 0.3 / 1000) * 1000; br = target - my; } }
      belanja = [['Minyak Goreng', my], ['Beras', br]].concat(ls).map(function (x) { return { id_nama: nm[x[0]], metode: 'cash', nominal: x[1] }; });
      var tp = [['Bu Nani Sayur', antara(700000, 1400000, 250)], ['Bella Bumbu', antara(90000, 900000, 500)], ['Haji Mursid Daging', antara(21000000, 31500000, 50000)], ['Buncis', antara(250000, 520000, 5000)], ['Bi Enci Buah', antara(400000, 900000, 5000)], ['Yayuk Telur', antara(220000, 760000, 5000)], ['Tempe Pak Ujang', antara(400000, 980000, 10000)]].filter(function (x, q) { return q === 2 || acak() < 0.86; }); belanja = belanja.concat(tp.map(function (x) { return { id_nama: nm[x[0]], metode: 'tempo', nominal: x[1] }; }));
      var kel = belanja.reduce(function (s, x) { return s + x.nominal; }, 0), tot = Math.round(kel * (1 + antara(38, 72, 1) / 1000) / 500) * 500, bg = [0.23, 0.41, 0.32], c1 = Math.round(tot * bg[0] / 500) * 500, c2 = Math.round(tot * bg[1] / 500) * 500, c3 = Math.round(tot * bg[2] / 500) * 500; cair = [['Dapur Melati', c1], ['Dapur Kenanga', c2], ['Dapur Cempaka', c3], ['Dapur Dahlia', tot - c1 - c2 - c3]]; d.cair_bm = Math.round((my + br) * (1 + antara(40, 85, 1) / 1000) / 100) * 100;
    }
    _PALSU = t + 'T17:' + antara(10, 49, 1) + ':00';
    var isi = { tanggal: t, dana: d.dana, alasan_dana: d.alasan_dana, cair_bm: d.cair_bm, kirim: true, belanja: belanja, ops: ops.map(function (x) { return { nama: x[0], nominal: x[1] }; }), cair: cair.map(function (x) { return { id_dapur: dp[x[0]], estimasi: x[1] }; }), kosong: {} };
    var l = A['laporan.simpan'].fn(cG, isi); sebelum = l; _PALSU = t + 'T19:' + antara(10, 49, 1) + ':00';
    if (sisaHari === 0) return; if (sisaHari === 3 && !tetap) { A['laporan.revisi'].fn(cM, { id: l.id, catatan: 'Nominal Bella Bumbu belum cocok dengan nota. Tolong cek lagi.' }); return; }
    A['laporan.setujui'].fn(sisaHari % 5 === 0 ? cO : cM, { id: l.id });
  });
  _PALSU = '';
  DB.semua('ANTREAN').forEach(function (q) { DB.ubah('ANTREAN', q.id_antrean, { status: 'Selesai', isi: '' }); }); _NQ = 0;
  var baru = namaCepat_(cG, 'Cabai Rawit', 'cash'); if (baru) DB.ubah('NAMA_BELANJA', baru.id_nama, { baru: 1 });
  var terbit = function (ctx, jenis, acuan) { try { var x = buatDok_(cG, { jenis: jenis, acuan: acuan }); if (!ctx) return; DB.ubah('DE_DOKUMEN', x.id_dokumen, siapTerbit_(ctx, x)); DB.ubah('DE_DOKUMEN', x.id_dokumen, { status: 'TERBIT' }); catat_(ctx, 'Terbitkan dokumen', x.id_dokumen, '', DB.ambil('DE_DOKUMEN', x.id_dokumen).nomor); } catch (e) { if (!e.code) throw e; } };
  if (opsi.dokumen !== false) { var st = laporanAktif_().filter(function (l) { return l.status === STATUS.SETUJU; }), l5 = lapTanggal_('2026-12-15') || st[st.length - 4], ak = paket_(l5), by = ak.belanja.filter(function (x) { return x.metode === 'tempo' && x.dibayar; })[0]; terbit(cM, 'laporan', l5.id_laporan); if (by) terbit(cO, 'kuitansi', by.id_nama + '|' + bayar_(by.id)[0].tanggal); if (ak.cair[1]) terbit(cO, 'tagihan', ak.cair[1].id); terbit(cO, 'rekap', 'bulan|' + HT.tambahBulan(h, -1)); terbit(null, 'laporan', st[st.length - 1].id_laporan); }
  setProp_('DATA_CONTOH', '1'); return sandi;
}
A['data.contoh'] = { owner: true, tulis: true, fn: function (ctx) { var s = isiContoh_({ hari: 45 }); catat_(ctx, 'Isi data contoh', ''); return { akun: Object.keys(s).map(function (u) { return { username: u, sandi: s[u] }; }) }; } };
/* Mengosongkan seluruh data transaksi & master, HANYA bila data itu berasal dari data contoh. Selalu dicadangkan dulu. */
A['data.hapusContoh'] = { owner: true, tulis: true, fn: function (ctx, p) {
  if (prop_('DATA_CONTOH') !== '1') throw galat_('FORBIDDEN', 'Aplikasi ini tidak berisi data contoh.'); if (p.ketik !== 'HAPUS CONTOH') tolak_('Ketik HAPUS CONTOH untuk melanjutkan.', { ketik: 'Belum sesuai.' }); cadangkan_();
  ['LAPORAN_HARIAN', 'BELANJA', 'OPERASIONAL', 'PENCAIRAN', 'PEMBAYARAN', 'NAMA_BELANJA', 'DAPUR', 'DE_DOKUMEN', 'DE_NOMOR', 'ANTREAN'].forEach(function (t) { var sh = sheet_(t), n = sh.getLastRow(); if (n > 1) sh.getRange(2, 1, n - 1, sh.getLastColumn()).clearContent(); });
  bersihkanCache(); _MEMO = {}; ['gudang', 'manajer'].forEach(function (u) { var x = cariUser_(u); if (x && /@contoh\.id$/.test(x.email)) DB.ubah('USERS', x.id_user, { aktif: 0, sesi_sejak: Date.now() }); }); delProp_('DATA_CONTOH'); catat_(ctx, 'Hapus data contoh', ''); return true;
} };

  return { doPost: typeof doPost === 'function' ? doPost : null, doGet: typeof doGet === 'function' ? doGet : null, setupAplikasi: typeof setupAplikasi === 'function' ? setupAplikasi : null, isiContoh_: typeof isiContoh_ === 'function' ? isiContoh_ : null, kunci_: typeof kunci_ === 'function' ? kunci_ : null, pemicuBerkala: typeof pemicuBerkala === 'function' ? pemicuBerkala : null,
    reset: function () { _PROP = null; _VERS = null; _SS = null; _DB = {}; _PEND = {}; _NQ = 0; _MEMO = {}; _UBAH = 0; _UBT = {}; _KUNCI = false; _PALSU = ''; } };
};
