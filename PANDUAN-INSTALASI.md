# Panduan Pasang DDP Kas Harian 1.0.4

Perlu waktu sekitar 40 sampai 60 menit, dikerjakan di laptop. Yang disiapkan: akun Google pemilik aplikasi, akun GitHub, dan `ddp-kas-harian-lengkap.zip`.

Ekstrak ZIP itu dulu. Isi folder `ddp-kas-harian`:

| Isi | Kegunaan |
|---|---|
| `backend/` | Sepuluh berkas server, ditempel ke Google Apps Script |
| `frontend/` | Tampilan aplikasi, dikirim ke GitHub |
| `demo/` | Demo satu berkas, cukup klik dua kali |
| `PANDUAN-PASANG.html` | Panduan ini dengan tombol salin, buka di Chrome |

## A. Server (Google Apps Script)

**1. Buat proyek.** Buka https://script.google.com/home/projects/create dengan akun Google yang akan menjadi pemilik data. Beri nama `DDP Kas Harian Backend`.

**2. Tampilkan `appsscript.json`.** Klik ikon roda gigi (Setelan proyek), centang *Tampilkan file manifes "appsscript.json" di editor*, lalu kembali ke Editor.

**3. Tempel sepuluh berkas.** Berkasnya ada di folder `backend`, buka dengan Notepad. Untuk setiap berkas: salin isinya, tempel menggantikan seluruh isi berkas di Apps Script, lalu Ctrl+S.

| Urutan | Berkas | Catatan |
|---|---|---|
| 1 | `appsscript.json` | Sudah ada, cukup ganti isinya |
| 2 | `Config` | Ganti nama `Kode.gs` bawaan menjadi `Config` |
| 3 sampai 10 | `Hitung`, `Inti`, `Akun`, `Laporan`, `Qr`, `Dokumen`, `Migrasi`, `Contoh` | Buat lewat tombol + di samping Berkas, pilih Skrip |

Nama ditulis tanpa `.gs` karena Apps Script menambahkannya sendiri.

**4. Jalankan `setupAplikasi`.** Buka `Migrasi.gs`, pilih fungsi `setupAplikasi` di toolbar, klik Jalankan. Google meminta izin. Pilih akun Anda, klik *Lanjutan*, *Buka DDP Kas Harian Backend (tidak aman)*, lalu *Izinkan*. Peringatan itu wajar karena aplikasinya milik Anda sendiri dan belum diverifikasi Google.

Tunggu sampai log menulis `Pemasangan selesai`.

**5. Catat password Owner.** Log menampilkan username `owner` dan password acak. Password ini hanya tampil sekali. Bila terlewat, jalankan fungsi `resetSandiOwner`.

**6. Terbitkan.** Klik Deploy, *Deployment baru*, pilih jenis *Aplikasi web*.

- Jalankan sebagai: **Saya**
- Yang memiliki akses: **Siapa saja**

Klik Deploy, lalu salin URL yang berakhiran `/exec`.

**7. Uji.** Buka URL itu di browser. Berhasil bila muncul tulisan yang diawali `{"ok":true`.

## B. Tampilan (GitHub Pages)

**1. Buka folder `ddp-kas-harian`, lalu `frontend`.** Di dalamnya ada `index.html`, `css`, `js`, dan `img`. Hanya folder ini yang dikirim ke GitHub.

**2. Isi `js/config.js`.** Buka dengan Notepad, ganti seluruh isinya:

```js
window.CONFIG = {
  GAS_API_URL: 'TEMPEL_URL_EXEC_ANDA_DI_SINI',
  MODE_DEMO: false,
  VERSI: '1.0.4'
};
```

**3. Siapkan Git** (sekali saja per komputer). Pasang dari https://git-scm.com/download/win, buka PowerShell, lalu:

```bash
git config --global user.name "Nama Anda"
git config --global user.email "email-akun-github@contoh.com"
```

**4. Buat repository** di https://github.com/new. Nama `ddp-kas-harian`, pilih **Public**, dan jangan centang README.

**5. Kirim berkas.** Buka folder `frontend` di File Explorer, klik kolom alamat, ketik `powershell`, lalu Enter. Ketik `dir` dan pastikan `index.html` terlihat. Bila yang terlihat malah folder `backend` dan `frontend`, masuk dulu ke folder `frontend`. Lalu jalankan satu per satu:

```bash
git init
git add .
git commit -m "DDP Kas Harian 1.0.4"
git branch -M main
git remote add origin https://github.com/USERNAME/ddp-kas-harian.git
git push -u origin main
```

GitHub tidak menerima password akun untuk `git push`. Pilih *Sign in with your browser*, atau buat Personal Access Token di https://github.com/settings/tokens dengan centang **repo**, lalu tempel token itu sebagai password. Layar memang tidak menampilkan apa pun saat token ditempel.

**6. Nyalakan Pages.** Di repository, buka Settings, Pages. Source: *Deploy from a branch*. Branch: `main` dan `/ (root)`. Klik Save, tunggu 1 sampai 2 menit, dan pastikan *Enforce HTTPS* tercentang. Alamat situs muncul di halaman yang sama.

## C. Setelan pertama

1. Buka alamat situs, masuk sebagai `owner`, lalu buat password baru.
2. **Pengaturan, Akun saya.** Isi nama, jabatan, dan email aktif. Buat PIN tanda tangan 6 angka. Email dipakai untuk kode lupa password.
3. **Pengaturan, Profil usaha.** Ganti logo, nama usaha, alamat, dan nomor WA. Isi **Alamat aplikasi** dengan alamat situs Anda sebelum menerbitkan dokumen, karena kode QR mengarah ke sana.
4. **Pengaturan, Aturan laporan.** Hitung uang kas yang benar-benar ada, lalu isi sebagai saldo awal pertama. Jangan menyalin angka dari laporan WA lama. Periksa juga hari awal minggu dan batas mengisi mundur.
5. **Pengguna.** Buat minimal satu akun pengisi (KA Gudang & Akuntan) dan satu akun penyetuju (Manajer Operasional). Pembuat laporan tidak bisa menyetujui laporannya sendiri.
6. Ingin berlatih dulu? **Pengaturan, Data dan cadangan, Isi data contoh.** Tekan **Hapus data contoh** sebelum mengisi laporan sungguhan. Tombol hapus mengosongkan semua laporan, termasuk yang Anda tambahkan sendiri selama latihan.

## D. Memindahkan data dari pemasangan lama

Bila Anda sudah punya DDP Kas Harian di spreadsheet lain, buka **Pengaturan, Data dan cadangan, Impor dari versi lama**.

1. Tempel tautan spreadsheet lama. Pemiliknya harus akun Google yang sama, atau spreadsheet itu dibagikan ke akun ini.
2. Tekan **Pindai dulu**. Belum ada yang ditulis, hanya jumlah data yang akan ditambah, diperbarui, dan dilewati.
3. Tekan **Jalankan impor**. Impor boleh diulang tanpa membuat data ganda, dan spreadsheet lama tidak diubah.

## E. Pasang di HP

- **Android:** buka situs di Chrome, menu titik tiga, *Instal aplikasi* atau *Tambahkan ke layar utama*.
- **iPhone:** buka situs di Safari, tombol Bagikan, *Tambahkan ke Layar Utama*.

## Yang tersimpan otomatis dan yang Anda isi

| Nilai | Diisi oleh | Tempat |
|---|---|---|
| Kunci sesi login, ID spreadsheet, ID folder | `setupAplikasi` | Script Properties |
| Password pengguna dan PIN | Pengguna lewat aplikasi | Google Sheets, dalam bentuk teracak satu arah |
| Alamat server | Anda | `js/config.js` |
| Nama usaha, logo, aturan | Owner lewat Pengaturan | Google Sheets |

Bila curiga ada yang menyalahgunakan sesi, jalankan fungsi `rotasiRahasiaSesi`. Semua orang akan diminta masuk ulang.

## Aturan pencatatan yang perlu diketahui tim

- **Biaya transfer, admin bank, dan parkir** dicatat di Operasional. Kolom Potongan hanya untuk uang yang dipotong dapur. Jangan mengurangi Dana tambahan untuk biaya yang sama, supaya uang kas tidak terpotong dua kali.
- **Sisa kas dan dana tambahan** terisi otomatis dari laporan sebelumnya. Bila dana tambahan diubah, aplikasi meminta alasannya.
- **Laporan pertama** belum punya sisa kas. Isi uang yang ada di satu tempat saja: Saldo awal pertama di Pengaturan, atau Dana tambahan di laporan pertama. Jangan keduanya.
- **Satu minggu** dihitung dari Minggu sampai Kamis. Jumat dan Sabtu libur. Sisa kas Kamis menjadi sisa kas hari Minggu berikutnya. Harinya bisa diganti di Pengaturan, Aturan laporan.
- **Laba beras dan minyak** tampil bersama laba bersih dan sudah termasuk di dalamnya. Angkanya muncul bila Pencairan beras dan minyak diisi di laporan. Laba ini hanya dikurangi pembelian cash dari nama yang saklar Pantau margin-nya menyala. Nama baru yang diawali kata Beras atau Minyak menyala sendiri.
- **Jatuh tempo** selalu satu hari setelah belanja, termasuk Minggu dan tanggal merah. Tanggalnya bisa diganti per baris.

## Memperbarui aplikasi

**Dari versi sebelumnya ke 1.0.4:** di server ganti `Config`, `Hitung`, `Akun`, `Laporan`, `Dokumen`, dan `Contoh`. Di tampilan ganti semua berkas kecuali `js/config.js`. Bila dari 1.0.0, nyalakan juga Pantau margin untuk beras dan minyak di Data Master.

**Server:** ganti isi berkas `.gs`, jalankan `migrasiSkema`, lalu Deploy, *Kelola deployment*, ikon pensil, *Versi baru*, Deploy. Alamat `/exec` tidak berubah.

**Tampilan:** ganti berkasnya tanpa menimpa `js/config.js`, lalu `git add .`, `git commit -m "perbarui"`, `git push`.

## Bila ada masalah

| Yang terlihat | Penyebab dan solusinya |
|---|---|
| Aplikasi masih berisi data demo | `js/config.js` masih berisi alamat contoh. Isi, lalu kirim ulang ke GitHub |
| Tidak bisa terhubung ke server | URL harus berakhiran `/exec` dan akses deployment harus **Siapa saja** |
| Database belum dibuat | `setupAplikasi` belum selesai. Jalankan lagi, data yang ada tidak tertimpa |
| Situs menampilkan 404 | Yang terkirim bukan folder `frontend`. Ulangi langkah B5 dari folder `frontend`, dan pada perintah terakhir pakai `git push -u origin main --force` untuk menimpa isi yang salah |
| Error "… is not defined" saat menjalankan fungsi | Ada berkas `.gs` yang belum ditempel atau belum disimpan |
| Data diubah langsung di Sheets tetapi aplikasi tidak berubah | Jalankan `bersihkanCache` |
| Password Owner hilang dan email tidak bisa dibuka | Jalankan `resetSandiOwner` |
| Tampilan masih versi lama | Ctrl+Shift+R, atau tutup aplikasi di HP lalu buka lagi |
