/* js/demo.js — MODE DEMO: backend .gs yang asli dijalankan di browser di atas simulator Apps Script.
 * Dimuat hanya bila js/config.js belum diisi atau alamatnya memakai ?demo=1. Data tersimpan di browser pengunjung saja. */
(function (W) {
  'use strict';
  var KUNCI = 'ddp_demo_v1', SANDI = 'Demo2026', PIN = '482913', UMUR = 3 * 864e5, env, inst, tunda;
  var AKUN = { owner: { label: 'Owner', sandi: SANDI }, manajer: { label: 'Manajer', sandi: SANDI }, gudang: { label: 'KA Gudang', sandi: SANDI } };
  function tulis() { clearTimeout(tunda); tunda = null; try { localStorage.setItem(KUNCI, JSON.stringify({ t: env.S.dibuatDemo, S: env.S })); } catch (e) { console.warn('Demo: penyimpanan browser penuh, perubahan hanya bertahan selama halaman terbuka.'); } }
  function simpan() { clearTimeout(tunda); tunda = setTimeout(tulis, 150); }
  function pasang(keadaan) { env = W.GasSim.buatLingkungan({ keadaan: keadaan, urlFetch: function () { return { code: 503, body: '{}' }; } }); inst = W.DemoBackend(Object.assign({}, env.G, { Date: W.Date, global: {} })); }
  function jalankan(fn) { inst.reset(); return fn(); }
  function post(req) { inst.reset(); return JSON.parse(inst.doPost({ postData: { contents: JSON.stringify(req) } }).getContent()); }
  function api(a, p, t) { var r = post({ action: a, payload: p || {}, token: t || '' }); if (!r.ok) throw new Error('Demo ' + a + ': ' + r.error.message); return r.data; }
  function benih() {
    jalankan(inst.setupAplikasi); var awal = env.log.join('\n').match(/Password : (\S+)/)[1], t = api('auth.gantiSandi', { baru: SANDI }, api('auth.login', { username: 'owner', sandi: awal }).token).token;
    api('auth.profil', { nama: 'Dimas Prasetyo', email: 'owner@contoh.id', jabatan: 'Pemilik' }, t); api('aturan.simpan', { isi: { usaha_alamat: 'Jl. Pasar Induk No. 8, Bandung', usaha_wa: '0812-0000-1234' } }, t);
    jalankan(function () { inst.kunci_(function () { inst.isiContoh_({ hari: 45, sandi: { gudang: SANDI, manajer: SANDI } }); }); });
    api('auth.login', { username: 'gudang', sandi: SANDI }); ['owner', 'manajer'].forEach(function (u) { api('auth.pin', { sandi: SANDI, pin: PIN }, api('auth.login', { username: u, sandi: SANDI }).token); }); env.log.length = 0; env.email.length = 0; env.S.dibuatDemo = Date.now();
  }
  /* dua tab demo (mis. KA Gudang dan Manajer) memakai data yang sama */
  W.addEventListener('storage', function (e) { if (e.key !== KUNCI || !e.newValue || !env) return; try { var d = JSON.parse(e.newValue); if (d && d.S) { clearTimeout(tunda); tunda = null; pasang(d.S); } } catch (x) { } });
  W.addEventListener('pagehide', function () { if (tunda) tulis(); });
  W.DemoServer = {
    akun: AKUN, PIN: PIN,
    siap: function () {
      return new Promise(function (ok) {
        var d = null; try { d = JSON.parse(localStorage.getItem(KUNCI) || 'null'); } catch (e) { } if (d && (!d.S || Date.now() - d.t > UMUR)) d = null;      // data contoh selalu berakhir di hari-hari ini
        pasang(d ? d.S : undefined); if (!d) { benih(); tulis(); } ok();
      });
    },
    kirim: function (req) { return new Promise(function (ok) { setTimeout(function () { var r; try { r = post(req); } catch (e) { console.error(e); r = { ok: false, error: { code: 'SERVER', message: 'Terjadi kesalahan di demo. Ulang dari awal lewat menu.' } }; } simpan(); ok(r); }, W.JEDA_DEMO || 90 + Math.random() * 60); }); },
    kodeOtp: function () { var e = env.email.filter(function (m) { return /Kode reset/.test(m.subject || ''); }).pop(); return e ? e.subject.split(': ').pop() : '-'; },
    reset: function () { clearTimeout(tunda); tunda = null; try { localStorage.removeItem(KUNCI); Object.keys(localStorage).forEach(function (k) { if (/^ddp_draf_/.test(k)) localStorage.removeItem(k); }); } catch (e) { } location.hash = '#/masuk'; location.reload(); }
  };
})(window);
