# Gerbang Lanjutan: migrasi aplikasi dari ekstensi Santri Skills

Status: menunggu persetujuan. Tanggal: 7 Desember 2026.

## Tujuan

Setelah metode dasar selesai, member melanjutkan ke scene petualangan baru yang meng-upgrade aplikasinya. Yang diminta pemilik produk:

- Member memasukkan URL `/exec`, `Kode.gs`, dan `Index.html` hasil metode dasar. Member yang sudah punya aplikasi GAS sendiri boleh langsung masuk (keputusan A).
- Sistem cerdas menampilkan pilihan: mau dimigrasikan ke mana.
- Ekstensi menuntun per scene, sangat mudah untuk orang awam.
- Nuansanya hidden game: pintu rahasia dan gerbang, dengan scene yang bergeser seperti sekarang.
- Skill migrasi yang sudah ada menjadi acuan.

**Gagal bila:** member harus membuka terminal, menyunting kode dengan tangan, atau kehilangan aplikasi/data lama.

## Fakta dari aplikasi Kasir asli (hasil metode dasar, 7 Desember)

- `Kode.gs` 160 KB (3.058 baris), `Index.html` 259 KB. Terlalu besar untuk ditulis ulang AI atau ditempel ke kotak chat.
- `Index.html` memanggil server di satu tempat: `google.script.run...apiRequest(action, payload, token)`. Tanpa `window.google`, aplikasi masuk mode preview (data palsu).
- Akses tabel lewat `getTable_`, `appendRows_`, `updateRow_`, `rewriteDataRows_`. Nama ini bisa berbeda di aplikasi lain.
- `getTable_` membaca seluruh tabel lalu menyaring di Apps Script. Kalau pola ini dipindah mentah ke Supabase, aplikasi tidak menjadi lebih cepat.
- Aplikasi lama (`Code.gs` 5 Desember) memanggil banyak fungsi dengan nama dinamis: `api('namaFungsi', ...)`.

## Alur

1. **Pintu rahasia.** Muncul di scene `done`, dan sebagai tautan "Sudah punya aplikasi?" di scene pertama.
2. **Masukkan aplikasi.** Nama, URL `/exec`, `Kode.gs`, `Index.html`. Terisi otomatis bila datang dari metode dasar.
3. **Aplikasimu terbaca.** Ringkasan bahasa awam: jumlah tabel, siap atau tidaknya jalur HP, dan masalah yang harus dibereskan.
4. **Apa yang ingin kamu perbaiki?** Pilihan berdasarkan masalah, nama teknologi ditulis kecil:
   - Dipasang di HP seperti aplikasi → GitHub Pages (PWA)
   - Data makin banyak dan mulai lambat → Supabase
   - Semua layar berubah langsung → Firebase
   - Pengunjung makin ramai → Cloudflare
   - Belum tahu → tiga pertanyaan ya/tidak, lalu satu saran beserta alasannya. Bila tidak ada masalah, sistem berkata Google Sheets masih cukup dan menyarankan jalur HP.
5. **Gerbang terpilih.** Scene per scene, lalu centang dan kembali ke pilihan.

Tahap 1 membangun jalur HP dan Supabase. Firebase dan Cloudflare tampil terkunci sebagai "Segera".

## Pendekatan

| | Cara | Kelebihan | Kekurangan |
|---|---|---|---|
| 1 | AI menulis ulang semua kode | Paling fleksibel | File terlalu besar, mudah terpotong, hasil tidak konsisten |
| 2 | Ekstensi mengubah semuanya sendiri | Konsisten, tanpa limit AI | Nama lapisan data tiap aplikasi berbeda |
| 3 (dipilih) | Ekstensi mengerjakan yang pasti; AI hanya menulis file tambahan kecil | Stabil dan tetap fleksibel | Jalur Supabase tetap bergantung pada mutu hasil AI |

Pendekatan 3 adalah usulan perancang; pemilik produk menyerahkan cara teknisnya.

## Jalur HP (tanpa AI)

Ekstensi menghasilkan:

- **`Jembatan.gs`**: `doPost` yang hanya menjalankan fungsi dalam daftar izin. Daftar izin = fungsi publik di `Kode.gs` (tanpa akhiran `_`) yang namanya muncul di `Index.html`, dikurangi `doGet`/`doPost`. Ada perintah `ping` yang hanya menjawab `ok`.
- **ZIP berisi lima file**: `index.html`, `manifest.json`, `sw.js`, `icon-192.png`, `icon-512.png`. `index.html` adalah file asli ditambah tiruan kecil `google.script.run` di awal `<head>` yang mengirim `fetch` POST `text/plain` ke `/exec`. Ikon digambar dari inisial nama aplikasi.
- `sw.js` mengambil versi terbaru dulu dan memakai simpanan hanya saat offline. Panggilan ke Apps Script tidak pernah disimpan. Transaksi tetap butuh internet.

Scene:

1. Tempel `Jembatan.gs` (salin nama, salin isi).
2. Perbarui deployment: Kelola deployment → pensil → Versi baru. URL tidak berubah.
3. Cek jembatan otomatis dari ekstensi.
4. Buat repo GitHub (nama sudah terisi, Public), lalu tempel alamat repo.
5. Unduh ZIP, ekstrak, tarik kelima file ke halaman upload repo.
6. Nyalakan Pages.
7. Cek situs otomatis, lalu pindai QR untuk membuka dan memasangnya di HP.

Ditolak dengan penjelasan (tidak dikerjakan diam-diam): `doPost` sudah ada, scriptlet `<? ?>`, `google.script.host/url/history`, atau `Index.html` tanpa `google.script.run`.

## Jalur Supabase (AI menulis dua file)

Keamanan:

- Browser tidak pernah menyentuh Supabase. Aplikasi memakai login PIN sendiri, sehingga aturan Supabase tidak bisa mengenali penggunanya.
- RLS menyala di semua tabel tanpa policy publik. Contoh lama `USING (true)` tidak dipakai.
- Kunci hanya di Properti Skrip. Ekstensi tidak punya kotak untuk kunci dan menolak hasil AI yang berisi kunci.

AI menerima `Kode.gs` sebagai lampiran dan menghasilkan:

- **`SETUP.sql`**: tabel dengan nama dan kolom yang sama, aman dijalankan ulang, RLS menyala.
- **`Database.gs`**: pengganti fungsi akses data dengan nama sama, versi daftar/laporan yang menyaring di database, pembacaan per halaman 1.000 baris, `cekSupabase()`, `pindahkanData()` (bisa diulang dan dilanjutkan), dan `cocokkanData()` (jumlah baris per tabel).

Ekstensi menandai fungsi lama di `Kode.gs` dengan akhiran `_LAMA_` supaya tidak bentrok. Tidak ada kode yang dihapus.

Scene:

1. Buat salinan Spreadsheet. Skripnya ikut tersalin dan aplikasi lama tetap jalan.
2. Pasang skill migrasi.
3. Buat proyek Supabase (Singapore).
4. Unduh `Kode.gs`, buka AI dengan prompt siap kirim, lampirkan file.
5. Masukkan `SETUP.sql` dan `Database.gs`; ekstensi mengeceknya.
6. Jalankan SQL.
7. Tempel `Kode.gs` dan `Database.gs` di skrip salinan.
8. Isi Properti Skrip, jalankan `cekSupabase`.
9. Jalankan `pindahkanData`, lalu `cocokkanData`.
10. Deploy salinan dan coba di alamat baru.
11. Pindah resmi: hentikan input di aplikasi lama, jalankan `pindahkanData` sekali lagi, lalu bagikan alamat baru.

`pindahkanData` membaca Spreadsheet asli dan tidak pernah menulis ke sana. Setelah pindah resmi, fungsi ini menolak berjalan supaya data baru tidak tertimpa.

Bila jalur HP sudah selesai lebih dulu, scene terakhir membuat ulang ZIP dengan alamat baru.

## Ramah awam

- Satu tindakan per scene, dengan gambar kecil letak tombolnya.
- Tombol "Bingung?" di tiap scene: menyiapkan prompt berisi langkah dan pesan error, tanpa kode dan tanpa kunci.
- Ekstensi mengecek sendiri bila bisa; selain itu member menekan "Sudah".
- Bisa ditutup kapan saja dan dilanjutkan dari scene terakhir.

## Penyimpanan

Koleksi Aplikasi di `chrome.storage.local`, kunci baru `apps_v1`: nama, URL, dua file, progres tiap gerbang. "Bikin aplikasi lagi" menyimpan aplikasi ke koleksi sebelum mengosongkan alur dasar. Bila penyimpanan gagal, alur dasar tidak dikosongkan.

## Perubahan skill

`migrasi-to-supabase` mendapat mode "dua file" seperti di atas. `migrasi-to-firebase` harus diperbaiki sebelum jalur Firebase dibuka: contoh aturannya membuat semua koleksi terbaca publik, termasuk hash PIN.

## Uji

- Tes otomatis untuk pembaca aplikasi, daftar izin, jembatan, ZIP, dan penandaan `_LAMA_`, memakai contoh kecil kedua pola aplikasi.
- Tiruan Chrome menjalankan semua scene; file asli Kasir diuji lokal dan tidak masuk repo.
- Uji akhir oleh pemilik produk dengan akun GitHub dan Supabase asli. Supabase baru dirilis ke member setelah uji ini lolos.

## Belum termasuk

Firebase, Cloudflare, modul bisnis, Next.js/monorepo, mode offline penuh, dan push notification.

## Diserahkan ke pembuat

Gambar gerbang, susunan kode, kata-kata akhir di layar, dan cara menggambar QR tanpa dependensi.
