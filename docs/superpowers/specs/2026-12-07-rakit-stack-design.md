# Rakit: pilih Frontend dan Database sendiri, lengkap dengan skalabilitasnya

Permintaan pemilik (7 Des 2026): banyak kombinasi hybrid dengan label Frontend, Backend, dan Database (contoh: Vercel + Apps Script + Supabase), dan skalabilitasnya dijelaskan di dalam ekstensi. Menggantikan daftar metode di `2026-12-07-metode-hybrid-design.md`.

## Alur

`method` (Dasar, Paket siap pakai, Rakit sendiri) → `pack` atau `rakit` → `skala` → `prd-chat`. Dasar langsung ke `prd-chat`. Aplikasi di koleksi punya `up-skala`.

| Lapisan | Pilihan |
|---|---|
| Frontend | Cloudflare Pages (cocok untuk usaha), Vercel, Netlify, GitHub Pages |
| Backend | Apps Script |
| Database | Google Sheets, Supabase |
| File | Google Drive |
| Layar langsung | Tidak, Firebase (sinyal saja) |

Id rakitan: `frontend.database[.live]`, 16 kombinasi. Semua data pilihan ada di `extension/stack-kit.js`. Id metode 0.7 (`hp`, `sb`, `live`, `ramai`, `lengkap`) tetap terbaca.

## Keputusan

1. **Cloudflare jadi pilihan utama Gerbang HP.** GitHub Pages melarang usaha online dan pengiriman password. Vercel Hobby hanya untuk pemakaian pribadi.
2. **`data.front` = tempat tampilan sekarang, `data.sites` = semua tempat yang pernah dipasang.** Pindah tempat baru berlaku saat jalurnya selesai (`finishTrack`).
3. **Nomor versi Firebase ikut di setiap permintaan.** Tanpa itu, simpanan 60 detik di Cloudflare membuat papan antrean umum menampilkan data lama tepat setelah sinyal datang.
4. **Ditunda:** Neon, Cloudflare D1, Cloudinary, Supabase Storage, R2. **Ditolak:** Firestore sebagai database, Surge.

## Sumber angka (dicek 7 Des 2026)

- [Apps Script](https://developers.google.com/apps-script/guides/services/quotas): 30 eksekusi bersamaan per pengguna, URL Fetch 20.000 per hari (Workspace 100.000). Web app berjalan sebagai pemilik, jadi semua pengunjung berbagi angka 30 itu.
- [Supabase](https://supabase.com/pricing): database 500 MB di paket gratis.
- [Firebase Realtime Database](https://firebase.google.com/docs/database/usage/limits): 100 sambungan bersamaan di Spark.
- [Cloudflare Pages Functions](https://developers.cloudflare.com/pages/functions/pricing/): 100.000 permintaan per hari, file statis tanpa batas.
- Vercel Hobby: [100 GB transfer](https://vercel.com/docs/plans/hobby), [non-komersial](https://vercel.com/legal/terms), [Vercel Drop](https://vercel.com/docs/drop).
- [Netlify](https://netlify.com/pricing): 300 kredit per bulan, 15 per deploy produksi, situs dijeda saat habis. Aturan usahanya belum dikonfirmasi.
- [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits): 100 GB per bulan (batas lunak).

Perkiraan sendiri, belum diuji beban: 20 atau 50 pengguna bersamaan, 20.000 baris per sheet, ratusan ribu baris di 500 MB, 5.000 aksi per hari (4 panggilan per aksi), 1.000 perubahan per hari dengan 10 layar, dan 20 layar langsung.
