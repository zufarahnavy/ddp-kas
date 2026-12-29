# DDP Kas Harian

Aplikasi web untuk mencatat kas harian, belanja tempo, pencairan dapur, dan rekap. Tampilannya berjalan di GitHub Pages, servernya Google Apps Script, datanya tersimpan di Google Sheets milik Anda sendiri.

Panduan memasang ada di [PANDUAN-INSTALASI.md](PANDUAN-INSTALASI.md).

## Isi folder

| Bagian | Isi |
|---|---|
| `index.html` | Halaman utama, wajib berada di akar repository |
| `js/config.js` | Alamat server. Satu-satunya berkas yang perlu Anda ubah |
| `js/`, `css/` | Kode dan gaya tampilan |
| `img/`, `fonts/` | Logo, foto, dan huruf |
| `pustaka/` | Tabulator (lisensi MIT) untuk Mode Tabel |
| `demo/` | Server tiruan dan data contoh untuk mode demo |
| `manifest.webmanifest`, `sw.js` | Agar bisa dipasang di layar utama HP |

## Mode demo

Selama `js/config.js` masih berisi alamat contoh, aplikasi berjalan sebagai demo. Semua data ada di browser pengunjung dan tidak terkirim ke mana pun.

| Akun | Peran | Password |
|---|---|---|
| `owner` | Owner / Admin | `Demo2026` |
| `manajer` | Manajer Operasional | `Demo2026` |
| `gudang` | KA Gudang & Akuntan | `Demo2026` |

PIN tanda tangan di demo: `482913`. Akun ini tidak ada di aplikasi yang sudah tersambung ke server.

Untuk memasang demo publik, unggah folder ini tanpa mengubah `js/config.js` ke repository terpisah, misalnya `ddp-kas-harian-demo`.

## Menerbitkan perubahan

1. Ubah berkas yang diperlukan.
2. Bila yang berubah adalah berkas `css` atau `js`, naikkan nomor versi yang sama di tiga tempat: `?v=` di `index.html`, `VERSI` di `js/config.js`, dan `VERSI` di `sw.js`.
3. Kirim dengan `git add .`, `git commit -m "keterangan"`, lalu `git push`.

## Keamanan

- Repository ini tidak menyimpan password, token, atau ID spreadsheet. Semuanya ada di Script Properties proyek Apps Script.
- Hak akses diperiksa di server pada setiap permintaan, bukan hanya dengan menyembunyikan tombol.
- Orang yang bisa menyunting proyek Apps Script juga bisa melihat isi Script Properties. Beri akses itu hanya kepada orang yang Anda percaya.
