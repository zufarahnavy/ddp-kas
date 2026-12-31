/* =====================================================================
 * js/inti.js — Mesin tampilan: utilitas, API, cache data (tampil dulu, segarkan
 * di latar), router instan, lapisan modal/laci, dan umpan balik.
 * Halaman hanya memakai Q (baca) dan T (tulis), tidak pernah fetch langsung.
 * ===================================================================== */
(function (W, D) {
  'use strict';
  var CFG = W.CONFIG || {}, HT = W.HT;
  function qs(s, el) { return (el || D).querySelector(s); }
  function qsa(s, el) { return Array.prototype.slice.call((el || D).querySelectorAll(s)); }
  function jeda(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  var U = {
    e: function (s) { return s == null ? '' : String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); },
    ik: function (n, k) { return '<svg class="ik' + (k ? ' ' + k : '') + '" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; },
    rp: function (n) { return '<span class="n">' + HT.rupiah(n) + '</span>'; },
    rb: function (n) { return '<span class="n">' + HT.ribuan(n) + '</span>'; },
    labaBm: function (j) { return j.n_bm ? '<div class="bm"><span>Laba beras &amp; minyak</span><b>' + HT.rupiah(j.laba_bm) + '</b></div>' : ''; },
    besar: function (n) { var t = HT.rupiah(n); return '<div class="angka" style="--p:' + t.length + '"><b class="' + (n < 0 ? 'neg' : '') + '">' + t + '</b></div>'; },
    gambar: function (u) { u = String(u || ''); return !u || /^(https?:|data:|blob:)/.test(u) ? u : u + '?v=' + (CFG.VERSI || '1'); },
    debounce: function (fn, ms) { var t; return function () { var a = arguments, s = this; clearTimeout(t); t = setTimeout(function () { fn.apply(s, a); }, ms); }; },
    inisial: function (n) { return String(n || '?').split(/\s+/).slice(0, 2).map(function (x) { return x.charAt(0); }).join('').toUpperCase(); },
    waktu: function (w) { return w ? HT.tgl(w.slice(0, 10)) + ', ' + w.slice(11, 16) : '-'; },
    hariIni: function () { var z = Sesi.boot && Sesi.boot.zona; try { return new Intl.DateTimeFormat('en-CA', { timeZone: z || undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); } catch (e) { var d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); } },
    uid: function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); },
    unduh: function (nama, isi, mime) { var b = isi instanceof Blob ? isi : new Blob([isi], { type: mime || 'application/octet-stream' }), a = D.createElement('a'); a.href = URL.createObjectURL(b); a.download = nama.replace(/[\\\/:*?"<>|]/g, '-'); D.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000); },
    salin: function (t) { var cad = function () { var x = D.createElement('textarea'); x.value = t; x.style.cssText = 'position:fixed;opacity:0'; D.body.appendChild(x); x.select(); var ok = false; try { ok = D.execCommand('copy'); } catch (e) { } x.remove(); return ok ? Promise.resolve() : Promise.reject(new Error('Tidak bisa menyalin otomatis. Blok teksnya lalu salin manual.')); }; try { return navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(t).catch(cad) : cad(); } catch (e) { return cad(); } },
    csv: function (kepala, baris) { return '\ufeff' + [kepala].concat(baris).map(function (r) { return r.map(function (c) { c = c == null ? '' : String(c); if (/^[=+\-@]/.test(c) && !/^-?\d/.test(c)) c = "'" + c; return /[";\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(';'); }).join('\r\n'); }
  };
  var STATUS = { 'Draft': '', 'Menunggu approval': 'tunggu', 'Disetujui': 'ok', 'Perlu revisi': 'merah' };
  U.st = function (s, pendek) { return '<span class="st ' + (STATUS[s] || '') + '">' + (pendek && s === 'Menunggu approval' ? 'Menunggu' : s) + '</span>'; };
  var PACU = '<span class="pacu" aria-hidden="true"><i></i><i></i><i></i><i></i></span>';

  /* preferensi & penyimpanan (selalu dibungkus agar aman di mode privat) */
  var Simpan = {
    ambil: function (k, sesi) { try { return JSON.parse((sesi ? sessionStorage : localStorage).getItem('ddp_' + k)); } catch (e) { return null; } },
    taruh: function (k, v, sesi) { try { (sesi ? sessionStorage : localStorage).setItem('ddp_' + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    hapus: function (k, sesi) { try { (sesi ? sessionStorage : localStorage).removeItem('ddp_' + k); } catch (e) { } }
  };

  /* ---------- progres atas ---------- */
  var Muat = {
    n: 0, p: 0, t: null, _s: function (p) { this.p = p; var e = qs('#progres'); if (e) e.style.transform = 'translate3d(' + (p - 100) + '%,0,0)'; },
    mulai: function () { if (++this.n > 1) return; var e = qs('#progres'), s = this; if (!e) return; clearTimeout(this.t); e.style.transition = 'none'; this._s(0); void e.offsetWidth; e.style.transition = ''; e.classList.add('jalan'); this._s(18); (function maju() { s.t = setTimeout(function () { if (!s.n) return; s._s(Math.min(92, s.p + (92 - s.p) * .18)); maju(); }, 260); })(); },
    selesai: function () { this.n = Math.max(0, this.n - 1); if (this.n) return; var e = qs('#progres'), s = this; if (!e) return; clearTimeout(this.t); this._s(100); this.t = setTimeout(function () { e.classList.remove('jalan'); }, 220); }
  };

  /* ---------- API ---------- */
  var BACA = {}; 'app.info auth.boot laporan.list laporan.siap master.data tempo.data dash.data rekap.data log.list pengguna.data aturan.data dok.list dok.pratinjau dok.unduh dok.cek batch'.split(' ').forEach(function (a) { BACA[a] = 1; });
  function Galat(o) { this.code = (o && o.code) || 'SERVER'; this.message = (o && o.message) || 'Terjadi kesalahan.'; this.fields = (o && o.fields) || null; } Galat.prototype = Object.create(Error.prototype);
  var API = {
    token: '', demo: false,
    panggil: function (action, payload, o) {
      o = o || {}; var s = this, req = { action: action, token: this.token, payload: Object.assign({}, payload) }; if (o.sesudah) req.payload._sesudah = o.sesudah; if (!o.diam) Muat.mulai();
      return this._kirim(req, 0).then(function (r) {
        if (!o.diam) Muat.selesai(); if (r.tokenBaru) Sesi.token(r.tokenBaru); if (r.nq > 0) kuras();
        if (!r.ok) { var g = new Galat(r.error); if (g.code === 'AUTH_REQUIRED' && s.token) Sesi.berakhir(g.message); if (g.code === 'WAJIB_GANTI') Router.ke('ganti-sandi', true); throw g; }
        if (!BACA[action]) Data.setelahTulis(o.sesudah, r.sesudah); return o.lengkap ? r : r.data;
      }, function (e) { if (!o.diam) Muat.selesai(); throw e; });
    },
    _kirim: function (req, coba) {
      if (this.demo && W.DemoServer) return W.DemoServer.kirim(JSON.parse(JSON.stringify(req)));
      var s = this, c = W.AbortController ? new AbortController() : null, t = setTimeout(function () { if (c) c.abort(); }, 60000), ulang = BACA[req.action];
      return fetch(CFG.GAS_API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(req), redirect: 'follow', signal: c ? c.signal : undefined })
        .then(function (r) { clearTimeout(t); if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); }).then(function (x) { try { return JSON.parse(x); } catch (e) { throw new Error('bukan JSON'); } })
        .then(function (r) { if (!r.ok && r.error && r.error.code === 'SERVER_BUSY' && coba < 3) return jeda(700 * (coba + 1)).then(function () { return s._kirim(req, coba + 1); }); return r; }, function (e) {
          clearTimeout(t); if (ulang && coba < 2) return jeda(600 * (coba + 1)).then(function () { return s._kirim(req, coba + 1); });
          throw new Galat({ code: 'JARINGAN', message: e && e.name === 'AbortError' ? 'Server terlalu lama menjawab. Periksa koneksi, lalu coba lagi.' : 'Tidak bisa terhubung ke server. Periksa koneksi internet Anda.' });
        });
    },
    bangunkan: function () { if (this.demo || !urlSiap()) return; try { fetch(CFG.GAS_API_URL + '?w=1', { mode: 'no-cors' }).catch(function () { }); } catch (e) { } }
  };
  var kuras = U.debounce(function () { API.panggil('antrean.kuras', {}, { diam: true }).catch(function () { }); }, 600);
  function urlSiap() { return CFG.GAS_API_URL && !/GANTI|XXXX/.test(CFG.GAS_API_URL); }
  function modeDemo() { return /[?&]demo=1/.test(location.search) || CFG.MODE_DEMO === true || (CFG.MODE_DEMO !== false && !urlSiap()); }
  var _skrip = {}; function muatSkrip(src) { return _skrip[src] = _skrip[src] || new Promise(function (ok, gagal) { if (W.__SKRIP && W.__SKRIP[src]) { W.__SKRIP[src](); return ok(); } var s = D.createElement('script'); s.src = src + '?v=' + (CFG.VERSI || '1'); s.onload = ok; s.onerror = function () { delete _skrip[src]; gagal(new Galat({ message: 'Berkas ' + src + ' gagal dimuat. Periksa koneksi.' })); }; D.head.appendChild(s); }); }
  function siapDemo() { if (!modeDemo()) return Promise.resolve(false); API.demo = true; return muatSkrip('demo/gas-sim.js').then(function () { return muatSkrip('demo/backend.js'); }).then(function () { return muatSkrip('js/demo.js'); }).then(function () { return W.DemoServer.siap(); }).then(function () { return true; }); }

  /* ---------- data: cache seketika, segarkan di latar, gabung per tik ---------- */
  function sidik(d) { var s = JSON.stringify(d), h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return h + ':' + s.length; }
  var Data = {
    c: {}, jalan: {}, epoch: 0, pakai: {}, antre: null, SEGAR: 30000,
    kunci: function (a, p) { return a + '|' + JSON.stringify(p || {}); },
    ada: function (a, p) { var e = this.c[this.kunci(a, p)]; return e && !e.tulis ? e.d : null; },
    ambil: function (a, p, o) { o = o || {}; var k = this.kunci(a, p), e = this.c[k]; this.pakai[k] = Router.seq; if (e && !o.paksa && !e.tulis) { if (e.basi || Date.now() - e.t > this.SEGAR) this._jaringan(a, p, k, true); return Promise.resolve(e.d); } return this._jaringan(a, p, k, false, o.paksa); },
    _jaringan: function (a, p, k, latar, segar) {
      var s = this, ep = this.epoch; if (this.jalan[k] && this.jalan[k].ep === ep) return this.jalan[k].p;
      var pr = this._antre(a, segar ? Object.assign({ _fresh: true }, p) : p, latar).then(function (d) {
        if (s.jalan[k] && s.jalan[k].p === pr) delete s.jalan[k]; if (ep !== s.epoch) return d; var l = s.c[k], h = sidik(d); s.c[k] = { d: d, t: Date.now(), h: h }; s.simpanSesi(); if (latar && l && l.h !== h && s.pakai[k] === Router.seq) Router.segarkanDiam(); return d;
      }, function (e) { if (s.jalan[k] && s.jalan[k].p === pr) delete s.jalan[k]; if (latar) return null; throw e; }); this.jalan[k] = { p: pr, ep: ep }; return pr;
    },
    _antre: function (a, p, diam) { var s = this; return new Promise(function (ok, gagal) { if (!s.antre) { s.antre = []; setTimeout(function () { s._lepas(); }, 0); } s.antre.push({ a: a, p: p, ok: ok, gagal: gagal, diam: diam }); }); },
    _lepas: function () {
      var q = this.antre; this.antre = null; while (q && q.length) (function (pk) {
        if (pk.length === 1) { API.panggil(pk[0].a, pk[0].p, { diam: pk[0].diam }).then(pk[0].ok, pk[0].gagal); return; }
        API.panggil('batch', { calls: pk.map(function (j) { return { action: j.a, payload: j.p }; }) }, { diam: pk.every(function (j) { return j.diam; }) }).then(function (h) { pk.forEach(function (j, i) { var r = h[i] || {}; if (r.tokenBaru) Sesi.token(r.tokenBaru); if (r.ok) j.ok(r.data); else { var g = new Galat(r.error); if (g.code === 'AUTH_REQUIRED') Sesi.berakhir(g.message); if (g.code === 'WAJIB_GANTI') Router.ke('ganti-sandi', true); j.gagal(g); } }); }, function (e) { pk.forEach(function (j) { j.gagal(e); }); });
      })(q.splice(0, 10));
    },
    setelahTulis: function (minta, hasil) { this.epoch++; var c = this.c, s = this; Object.keys(c).forEach(function (k) { c[k].tulis = true; }); (hasil || []).forEach(function (r, i) { if (r && r.ok && minta[i]) s.c[s.kunci(minta[i][0], minta[i][1])] = { d: r.data, t: Date.now(), h: sidik(r.data) }; }); this.simpanSesi(); if (minta) minta.forEach(function (m, i) { if (m[0] === 'auth.boot' && hasil && hasil[i] && hasil[i].ok) Sesi.pasangBoot(hasil[i].data); }); },
    hapus: function () { this.c = {}; this.jalan = {}; this.epoch++; },
    siapkan: function (daftar, segera) { var s = this, f = function () { daftar.forEach(function (x) { var k = s.kunci(x[0], x[1]); if ((!s.c[k] || s.c[k].tulis) && !s.jalan[k]) s._jaringan(x[0], x[1] || {}, k, true); }); }; if (segera) f(); else if (W.requestIdleCallback) requestIdleCallback(f, { timeout: 2000 }); else setTimeout(f, 700); },
    simpanSesi: U.debounce(function () { if (!Sesi.boot) return; var o = {}, n = 0; Object.keys(Data.c).filter(function (k) { return !Data.c[k].tulis; }).sort(function (a, b) { return Data.c[b].t - Data.c[a].t; }).forEach(function (k) { if (n++ < 14) o[k] = Data.c[k]; }); Simpan.taruh('swr', { u: Sesi.boot.me.id, d: o }, true); }, 900),
    pulihkan: function (uid) { var o = Simpan.ambil('swr', true); if (o && o.u === uid) Object.keys(o.d).forEach(function (k) { o.d[k].basi = true; Data.c[k] = o.d[k]; }); }
  };
  function Q(a, p, o) { return Data.ambil(a, p, o); }
  function T(a, p, o) { return API.panggil(a, p, o); }

  /* ---------- sesi ---------- */
  var Sesi = {
    boot: null, saatBoot: null,
    token: function (t, ingat) { API.token = t; if (ingat === undefined) ingat = !!Simpan.ambil('token'); if (ingat) { Simpan.taruh('token', t); } else { Simpan.taruh('token', t, true); Simpan.hapus('token'); } },
    baca: function () { API.token = Simpan.ambil('token', true) || Simpan.ambil('token') || ''; return API.token; },
    pasangBoot: function (b) { var l = this.boot; this.boot = b; Simpan.taruh('boot', b, true); if (this.saatBoot) this.saatBoot(b, l); },
    boleh: function (m, a) { var i = this.boot && this.boot.izin; return !!(i && i[m] && i[m][a || 'lihat']); },
    hapus: function () { API.token = ''; this.boot = null; Data.hapus(); Router.lupakan(); ['token', 'boot', 'swr'].forEach(function (k) { Simpan.hapus(k, true); }); Simpan.hapus('token'); },
    berakhir: function (m) { if (!this.boot && !API.token) return; this.hapus(); UI.tutupSemua(); UI.toast(m || 'Sesi berakhir. Silakan masuk lagi.', 'awas'); Router.ke('masuk', true); }
  };

  /* ---------- umpan balik ---------- */
  var lapis = [];
  var UI = {
    toast: function (pesan, jenis, o) {
      o = o || {}; var w = qs('#toast'), dur = o.durasi || (jenis === 'salah' ? 6500 : 3800), t, el = D.createElement('div'); el.className = 'toast ' + (jenis || ''); el.setAttribute('role', jenis === 'salah' ? 'alert' : 'status');
      el.innerHTML = U.ik(jenis === 'ok' ? 'circle-check' : jenis === 'salah' ? 'circle-x' : jenis === 'awas' ? 'triangle-alert' : 'info') + '<div>' + U.e(pesan) + '</div>' + (o.aksi ? '<button type="button">' + U.e(o.aksi) + '</button>' : '') + '<i style="animation-duration:' + dur + 'ms"></i>';
      var pergi = function () { clearTimeout(t); if (el.classList.contains('pergi')) return; el.classList.add('pergi'); setTimeout(function () { el.remove(); }, 230); }; if (o.aksi) el.querySelector('button').onclick = function () { pergi(); o.fn(); };
      el.onmouseenter = function () { clearTimeout(t); el.querySelector('i').style.animationPlayState = 'paused'; }; el.onmouseleave = function () { t = setTimeout(pergi, 1600); }; w.appendChild(el); while (w.children.length > (W.innerWidth < 640 ? 2 : 4)) w.firstChild.remove(); t = setTimeout(pergi, dur); return { tutup: pergi };
    },
    galat: function (e) { if (e && e.sudah) return; UI.toast((e && e.message) || String(e), e && e.code === 'VALIDATION' ? 'awas' : 'salah'); },
    _buka: function (jenis, o) {
      var lp = D.createElement('div'), el = D.createElement('div'); lp.className = 'lapis'; el.className = jenis + (o.ukuran ? ' ' + o.ukuran : ''); el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', o.judul || 'Dialog'); el.tabIndex = -1;
      el.innerHTML = '<div class="ov-k"><div class="tumbuh"><h2>' + U.e(o.judul) + '</h2>' + (o.sub ? '<p>' + o.sub + '</p>' : '') + '</div><button type="button" class="btn ikon kc polos" data-tutup aria-label="Tutup">' + U.ik('x') + '</button></div><div class="ov-i">' + (o.isi || '') + '</div>' + (o.kaki === false ? '' : '<div class="ov-b">' + (o.kaki || '<button type="button" class="btn" data-tutup>Tutup</button>') + '</div>');
      D.body.appendChild(lp); D.body.appendChild(el); var asal = D.activeElement; requestAnimationFrame(function () { void el.offsetWidth; lp.classList.add('buka'); el.classList.add('buka'); });
      var api = { el: el, isi: qs('.ov-i', el), kaki: qs('.ov-b', el), mati: false, tutup: function (v) { if (api.mati) return; if (o.jaga && v === undefined && !o.jaga()) return; api.mati = true; lp.classList.remove('buka'); el.classList.remove('buka'); setTimeout(function () { lp.remove(); el.remove(); }, 300); lapis = lapis.filter(function (x) { return x !== api; }); if (!lapis.length) D.body.style.overflow = ''; if (o.saatTutup) o.saatTutup(v); if (asal && asal.focus && D.contains(asal)) try { asal.focus({ preventScroll: true }); } catch (e) { } },
        aksi: function (m) { el.addEventListener('click', function (e) { var b = e.target.closest('[data-a]'); if (b && m[b.dataset.a]) { e.preventDefault(); m[b.dataset.a](b, e); } }); return api; } };
      lp.onclick = function () { api.tutup(); }; el.addEventListener('click', function (e) { if (e.target.closest('[data-tutup]')) api.tutup(); });
      el.addEventListener('keydown', function (e) { if (e.key !== 'Tab') return; var f = qsa('button,a[href],input,select,textarea,[tabindex="0"]', el).filter(function (x) { return !x.disabled && x.offsetParent; }); if (!f.length) return; if (e.shiftKey && D.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && D.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); } });
      lapis.push(api); D.body.style.overflow = 'hidden'; setTimeout(function () { var f = qs('[autofocus],.ov-i input:not([type=hidden]):not([readonly]):not([type=checkbox]),.ov-i textarea,.ov-i select', el); if (f && W.innerWidth > 860) f.focus(); else el.focus({ preventScroll: true }); }, 70); return api;
    },
    modal: function (o) { return UI._buka('modal', o); }, laci: function (o) { return UI._buka('laci', o); },
    ada: function () { return lapis.length > 0; }, tutupAtas: function () { var a = lapis[lapis.length - 1]; if (a) a.tutup(); return !!a; }, tutupSemua: function () { lapis.slice().forEach(function (a) { a.tutup(null); }); UI.menuTutup(); },
    /* konfirmasi; bila o.alasan diisi, meminta teks alasan → mengembalikan teksnya */
    tanya: function (o) {
      return new Promise(function (ok) {
        var m = UI.modal({ judul: o.judul, ukuran: 'sempit', isi: (o.pesan ? '<p>' + o.pesan + '</p>' : '') + (o.alasan ? '<div class="fld" data-k="alasan" style="margin-top:14px"><label for="t-al">' + U.e(o.alasan) + '</label><textarea class="inp" id="t-al" maxlength="500" placeholder="' + U.e(o.contoh || '') + '"></textarea>' + (o.cepat ? '<div class="baris bungkus">' + o.cepat.map(function (c) { return '<button type="button" class="pil" data-c>' + U.e(c) + '</button>'; }).join('') + '</div>' : '') + '<span class="galat"></span></div>' : ''),
          kaki: '<button type="button" class="btn" data-tutup>' + U.e(o.batal || 'Batal') + '</button><button type="button" class="btn ' + (o.bahaya ? 'merah' : 'utama') + '" data-ok>' + U.e(o.ok || 'Lanjutkan') + '</button>', saatTutup: function (v) { ok(v === undefined || v === null ? false : v); } });
        qsa('[data-c]', m.el).forEach(function (b) { b.onclick = function () { qs('textarea', m.el).value = b.textContent; }; });
        qs('[data-ok]', m.el).onclick = function () { if (!o.alasan) return m.tutup(true); var v = qs('textarea', m.el).value.trim(); if (v.length < 5) return UI.tandai(m.el, { alasan: 'Tulis minimal 5 huruf.' }); m.tutup(v); };
      });
    },
    kerja: function (b, fn, o) {
      o = o || {}; if (b && b.classList.contains('memuat')) return new Promise(function () { }); if (b) { b.classList.add('memuat'); b.insertAdjacentHTML('beforeend', PACU); b.setAttribute('aria-busy', 'true'); }
      var bersih = function () { if (b) { b.classList.remove('memuat'); b.removeAttribute('aria-busy'); qsa('.pacu', b).forEach(function (x) { x.remove(); }); } };
      return Promise.resolve().then(fn).then(function (r) { bersih(); return r; }, function (e) { bersih(); if (o.form && e && e.fields) UI.tandai(o.form, e.fields); if (!o.diam) UI.galat(e); throw e; });
    },
    tandai: function (form, f) { qsa('.salah', form).forEach(function (x) { x.classList.remove('salah'); }); var p = null; Object.keys(f || {}).forEach(function (k) { var x = qs('[data-k="' + k + '"]', form); if (!x || !f[k]) return; x.classList.add('salah'); var g = qs('.galat', x); if (g) g.textContent = f[k]; p = p || x; }); if (p) { var i = qs('input,select,textarea', p); if (i) try { i.focus({ preventScroll: true }); } catch (e) { } p.scrollIntoView({ block: 'center', behavior: 'smooth' }); } },
    kerangka: function (j) {
      var b = function (w, h, s) { return '<div class="kr" style="width:' + w + ';height:' + h + 'px;' + (s || '') + '"></div>'; }, kt = function (i) { return '<div class="kartu isi">' + i + '</div>'; }, brs = [1, 2, 3, 4, 5, 6].map(function (i) { return '<div class="baris" style="padding:13px 0;gap:16px">' + b(14 + i * 5 % 9 + '%', 14) + b(24 + i * 7 % 20 + '%', 14) + '<div class="tumbuh"></div>' + b('110px', 14) + '</div>'; }).join('');
      if (j === 'dash') return '<div class="hal">' + b('100%', 188, 'border-radius:16px') + '<div class="k4">' + [1, 2, 3, 4].map(function () { return kt(b('50%', 13) + b('76%', 26, 'margin:16px 0 12px') + b('40%', 12)); }).join('') + '</div><div class="k32">' + b('100%', 340, 'border-radius:16px') + b('100%', 340, 'border-radius:16px') + '</div></div>';
      return '<div class="hal"><div>' + b('220px', 28) + b('320px', 14, 'margin-top:12px;max-width:80%') + '</div>' + kt(brs) + '</div>';
    },
    kosong: function (ik, judul, sub, aksi) { return '<div class="kosong">' + U.ik(ik) + '<b>' + U.e(judul) + '</b>' + (sub ? '<p>' + U.e(sub) + '</p>' : '') + (aksi || '') + '</div>'; },
    menu: function (b, isi) { UI.menuTutup(); var m = D.createElement('div'); m.className = 'menu-m'; m.innerHTML = isi.map(function (x, i) { return x ? (x.href ? '<a href="' + x.href + '"' : '<button type="button"') + ' data-i="' + i + '" class="' + (x.neg ? 'neg' : '') + '">' + U.ik(x.ik, 'k') + U.e(x.t) + (x.href ? '</a>' : '</button>') : ''; }).join(''); D.body.appendChild(m); var r = b.getBoundingClientRect(), h = m.offsetHeight, w = m.offsetWidth; m.style.left = Math.max(8, Math.min(W.innerWidth - w - 8, r.right - w)) + 'px'; m.style.top = (r.bottom + h + 12 > W.innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6) + 'px'; m.onclick = function (e) { var x = e.target.closest('[data-i]'); if (!x) return; UI.menuTutup(); var y = isi[x.dataset.i]; if (y.fn) y.fn(); }; setTimeout(function () { D.addEventListener('pointerdown', UI._luar = function (e) { if (!e.target.closest('.menu-m')) UI.menuTutup(); }, true); }, 0); var yw = W.scrollY; setTimeout(function () { W.addEventListener('scroll', function g() { if (!m.isConnected) return W.removeEventListener('scroll', g, true); if (Math.abs(W.scrollY - yw) > 24) { W.removeEventListener('scroll', g, true); UI.menuTutup(); } }, true); }, 60); var f = qs('button,a', m); if (f) f.focus({ preventScroll: true }); },
    menuTutup: function () { qsa('.menu-m').forEach(function (m) { m.remove(); }); if (UI._luar) { D.removeEventListener('pointerdown', UI._luar, true); UI._luar = null; } },
    fld: function (k, label, inp, ket) { return '<div class="fld" data-k="' + k + '"><label for="f-' + k + '">' + label + '</label>' + inp.replace(/^<(input|select|textarea)/, '<$1 id="f-' + k + '" name="' + k + '"') + (ket ? '<small>' + ket + '</small>' : '') + '<span class="galat" role="alert"></span></div>'; },
    saklar: function (k, label, ket, on, mati) { return '<label class="saklar-b" data-k="' + k + '"><span class="tumbuh"><b>' + label + '</b>' + (ket ? '<small>' + ket + '</small>' : '') + '</span><span class="saklar"><input type="checkbox" role="switch" name="' + k + '"' + (on ? ' checked' : '') + (mati ? ' disabled' : '') + '><i></i></span></label>'; },
    /* isian nominal: titik ribuan saat mengetik, penjumlahan 1.200.000+52.700 dihitung saat keluar */
    nominal: function (el, saat, minus) {
      el.setAttribute('inputmode', 'numeric'); el.setAttribute('autocomplete', 'off');
      var nilai = function () { return HT.nominal(el.value); };
      el.addEventListener('input', function () { var v = el.value; if (/^\s*-?[\d.\s]*$/.test(v)) { var dari = v.length - (el.selectionEnd || 0), ang = v.replace(/[^\d]/g, '').slice(0, 13), neg = minus && /^\s*-/.test(v); el.value = (neg ? '-' : '') + (ang ? HT.ribuan(ang) : ''); var p = Math.max(0, el.value.length - dari); try { el.setSelectionRange(p, p); } catch (e) { } } var n = nilai(); el.classList.toggle('salah', isNaN(n) || (n < 0 && !minus)); if (saat) saat(n === null || isNaN(n) ? null : n); });
      el.addEventListener('blur', function () { var n = nilai(); if (n !== null && !isNaN(n)) { el.value = HT.ribuan(n); if (saat) saat(n); } }); el.addEventListener('focus', function () { setTimeout(function () { try { el.select(); } catch (e) { } }, 0); });
    }
  };
  ['input', 'change'].forEach(function (ev) { D.addEventListener(ev, function (e) { var f = e.target.closest && e.target.closest('.fld.salah,.garis-b.salah'); if (f) f.classList.remove('salah'); }, true); });

  /* ---------- router instan ---------- */
  var Hal = {}, HST = {};
  var Router = {
    awal: 'dashboard', kini: null, seq: 0, ctx: null, penjaga: null, saatAktif: null, daftar: function (id, d) { Hal[id] = d; },
    ke: function (r, ganti) { var h = '#/' + String(r).replace(/^#?\/?/, ''); if (ganti) { history.replaceState(null, '', h); this.tampil(); } else if (location.hash === h) this.tampil(); else location.hash = h; },
    urai: function () { var h = location.hash.replace(/^#\/?/, ''), p = h.split('?'), s = p[0].split('/').filter(Boolean).map(function (x) { try { return decodeURIComponent(x); } catch (e) { return x; } }), q = {}; new URLSearchParams(p[1] || '').forEach(function (v, k) { q[k] = v; }); return { id: s[0] || '', arg: s.slice(1), q: q }; },
    segarkanDiam: U.debounce(function () { var a = D.activeElement; if (Router.ctx && !UI.ada() && !Router.ctx.tahan && !(a && /INPUT|TEXTAREA|SELECT/.test(a.tagName))) Router.tampil({ diam: true }); }, 120),
    muatUlang: function () { this.tampil({ diam: true, bingkai: true }); }, lupakan: function () { HST = {}; },
    tampil: function (o) {
      o = o || {}; var r = this.urai(), s = this; if (this.ctx && this.ctx.jagaPindah && !o.diam && (r.id !== this.ctx.id) && !this.ctx.jagaPindah()) return; if (this.penjaga && this.penjaga(r)) return; var d = Hal[r.id], isi = qs('#isi'); if (!isi) return;
      if (!d) { isi.innerHTML = '<div class="hal"><div class="kartu">' + UI.kosong('search', 'Halaman tidak ditemukan', 'Alamat ini tidak ada di aplikasi.', '<a class="btn utama" href="#/dashboard">Ke dashboard</a>') + '</div></div>'; return; }
      var pindah = !this.kini || this.kini.id !== r.id || this.kini.arg.join() !== r.arg.join(); this.kini = r; if (this.ctx && this.ctx.lepas && !o.diam) this.ctx.lepas(); if (this.saatAktif) this.saatAktif(r, d); var seq = ++this.seq, w = D.createElement('div'); w.className = 'hal'; if (!o.diam) UI.menuTutup();
      var ctx = this.ctx = { id: r.id, arg: r.arg, q: r.q, st: HST[r.id] = HST[r.id] || {}, el: w, diam: !!o.diam, _n: [], basi: function () { return seq !== s.seq; }, nanti: function (f) { this._n.push(f); }, segar: function () { Router.muatUlang(); }, gambar: function () { Router.tampil({ diam: true }); },
        on: function (ev, sel, fn) { w.addEventListener(ev, function (e) { var t = e.target.closest(sel); if (t && w.contains(t)) fn(t, e); }); }, aksi: function (m) { w.addEventListener('click', function (e) { var t = e.target.closest('[data-a]'); if (!t || !w.contains(t) || !m[t.dataset.a]) return; if (t.tagName !== 'INPUT') e.preventDefault(); m[t.dataset.a](t, e); }); } };
      var ts = null, y = W.scrollY; if (o.bingkai) isi.classList.add('memuat-ulang'); else if (!o.diam) ts = setTimeout(function () { if (seq === s.seq) { isi.innerHTML = '<div class="pudar">' + UI.kerangka(d.kerangka) + '</div>'; W.scrollTo(0, 0); } }, 90);
      var j; try { j = Promise.resolve(d.render(ctx)); } catch (e) { j = Promise.reject(e); }
      j.then(function () { clearTimeout(ts); if (seq !== s.seq) return; isi.classList.remove('memuat-ulang'); if (!o.diam) w.classList.add('masuk'); isi.innerHTML = ''; isi.appendChild(w); W.scrollTo(0, o.diam || !pindah ? y : 0); ctx._n.forEach(function (f) { f(); }); if (!o.diam && pindah) setTimeout(function () { w.classList.remove('masuk'); }, 900); }, function (e) {
        clearTimeout(ts); if (seq !== s.seq) return; isi.classList.remove('memuat-ulang'); if (e && (e.code === 'AUTH_REQUIRED' || e.code === 'WAJIB_GANTI')) return; if (!(e instanceof Galat)) console.error(e); if (o.diam && isi.children.length) { UI.galat(e); return; }
        isi.innerHTML = '<div class="hal"><div class="kartu">' + UI.kosong(e && e.code === 'FORBIDDEN' ? 'lock' : 'triangle-alert', e && e.code === 'FORBIDDEN' ? 'Tidak ada izin' : 'Data gagal dimuat', e instanceof Galat ? e.message : 'Terjadi kesalahan di halaman ini. Coba muat ulang.', '<button type="button" class="btn utama" data-ulang>Coba lagi</button>') + '</div></div>'; qs('[data-ulang]', isi).onclick = function () { Router.tampil(); };
      });
    }
  };
  W.addEventListener('hashchange', function () { UI.tutupSemua(); Router.tampil(); });
  var lebar = W.innerWidth; W.addEventListener('resize', U.debounce(function () { if (Math.abs(W.innerWidth - lebar) < 30) return; lebar = W.innerWidth; if (Router.ctx && Router.ctx.ukur) Router.ctx.ukur(); }, 180));
  D.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (qs('.menu-m')) return UI.menuTutup(); if (UI.tutupAtas()) return; var a = qs('.app'); if (a) a.classList.remove('buka'); } if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName) && !UI.ada()) { var c = qs('#isi [data-cari]'); if (c) { e.preventDefault(); c.focus(); } } });
  /* ambil data lebih dulu saat kursor/jari mendekati menu */
  var niat = {}; ['mouseover', 'touchstart', 'focusin'].forEach(function (ev) { D.addEventListener(ev, function (e) { var a = e.target.closest && e.target.closest('a[href^="#/"]'); if (!a || !Sesi.boot) return; var id = a.getAttribute('href').slice(2).split(/[?\/]/)[0], d = Hal[id]; if (!d || !d.muat || Date.now() - (niat[id] || 0) < 20000) return; niat[id] = Date.now(); Data.siapkan(d.muat({ st: HST[id] || {}, q: {} }), true); }, { passive: true }); });

  W.CC = { U: U, UI: UI, API: API, Data: Data, Sesi: Sesi, Router: Router, Hal: Hal, Simpan: Simpan, Muat: Muat, Q: Q, T: T, qs: qs, qsa: qsa, jeda: jeda, Galat: Galat, modeDemo: modeDemo, siapDemo: siapDemo, muatSkrip: muatSkrip, urlSiap: urlSiap, PACU: PACU, HST: function (id) { return HST[id] = HST[id] || {}; } };
})(window, document);
