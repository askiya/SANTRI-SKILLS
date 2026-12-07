# Metode hybrid: gerbang Firebase + Cloudflare, dan hybrid sejak awal

Permintaan pemilik (7 Des 2026): buka semua gerbang yang masih "Segera", tambah pilihan membangun hybrid sejak PRD, desain, Kode.gs, dan Index.html (contoh: Panduan Pasang TutorTrack), sediakan banyak metode, dan sarankan metode Dasar untuk pemula.

> Daftar metode di bawah diganti oleh `2026-12-07-rakit-stack-design.md` (0.8.0).

## Metode (dipilih setelah menulis ide)

| id | Tampilan | Server | Data | Bagian |
|---|---|---|---|---|
| `dasar` (disarankan) | Apps Script | Apps Script | Sheets | - |
| `hp` | GitHub Pages | Apps Script | Sheets | hp |
| `sb` | GitHub Pages | Apps Script | Supabase | hp, sb |
| `live` | GitHub Pages | Apps Script | Sheets + sinyal Firebase | hp, live |
| `ramai` | Cloudflare Pages | Apps Script | Sheets | ramai |
| `lengkap` | Cloudflare Pages | Apps Script | Supabase + sinyal Firebase | ramai, sb, live |

Metode masuk ke prompt PRD, Stitch, dan build. AI tetap menulis dua file. Ekstensi menambahkan jembatan, alat Supabase, dan sinyal ke satu Kode.gs, jadi member menempel sekali (TutorTrack: 14 file).

## Keputusan

1. **Firebase = sinyal, bukan database.** Realtime Database hanya menyimpan satu nomor versi. Layar yang terbuka mendengarkan lewat EventSource, lalu mengambil data dari Apps Script dengan login masing-masing. Tanpa SDK, tanpa service account. Firestore sebagai database ditolak: jatah baca gratisnya cepat habis untuk aplikasi yang membaca seluruh tabel, dan rules yang salah membuka data ke publik.
2. **Rules sinyal.** Tulisan ke `live` hanya sah bila pada saat yang sama `kunci` = rahasia + versi. `kunci` tidak bisa dibaca siapa pun. Rahasia dibuat ekstensi dan hanya ada di Apps Script dan di Rules.
3. **Cloudflare Pages, bukan Workers.** Cache API berfungsi di `*.pages.dev`, dan ZIP berisi `_worker.js` bisa ditarik dari dashboard.
4. **Cache tidak bocor antar pengguna.** Kuncinya adalah seluruh isi permintaan, termasuk token. Hanya aksi baca yang terdaftar yang disimpan (60 detik). Bila Apps Script gagal, jawaban lama sampai 1 jam dipakai.
5. **Alur lewat `pathOf(app, track)`.** Scene dipakai bersama oleh gerbang dan jalur `baru`.

## Batas

- Firebase Spark: 100 layar tersambung bersamaan. Sambungan ditutup saat tab tidak terlihat.
- Cloudflare gratis: 100.000 permintaan data per hari. File tampilan tidak dihitung.
- Sinyal hanya dikirim untuk perubahan lewat alamat baru, bukan lewat `/exec` lama.
