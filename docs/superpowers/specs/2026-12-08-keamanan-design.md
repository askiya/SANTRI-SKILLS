# Cek keamanan, "Ada masalah?", dan memasang kode baru

Permintaan pemilik (8 Des 2026): penjelasan keamanan Apps Script yang sederhana (hash, salt, token sesi, dan sejenisnya) di dalam ekstensi, plus bantuan saat ada error.

## Alur

- Alur dasar: `files` → `aman` → `sheet` (Dasar) atau jalur pemasangan hybrid.
- Koleksi: `up-choose` → `up-aman`, `pb-files` (Pasang kode baru), atau `masalah`.
- `masalah` di luar urutan. Tempat kembalinya tersimpan di `troubleFrom`. Tombol "Bingung?" digabung ke sini.

## Keputusan

1. **Dicek dengan pola teks di komputer member.** Kode tidak dijalankan. Hasilnya "Ada", "Belum ketemu", "Perbaiki", "Cek lagi", atau "Tidak perlu", dan tidak menahan Lanjut karena pola bisa meleset.
2. **Fungsi terkunci.** Fungsi server tingkat atas tanpa akhiran `_` bisa dipanggil lewat `google.script.run` dari halaman `/exec` ([dokumentasi](https://developers.google.com/apps-script/guides/html/communication)). Skill Santriman mewajibkan minimal 14 fungsi operator seperti itu tanpa penjaga. Prompt build sekarang meminta `hanyaPemilik_()`: email pengguna aktif harus terisi dan sama dengan pengguna efektif ([Session](https://developers.google.com/apps-script/reference/base/session)).
3. **Akun lama tidak boleh terkunci.** Prompt perbaikan mewajibkan password lama diubah saat login berhasil.
4. **`siapkanAplikasi` untuk aplikasi yang pindah ke Supabase hanya ditambahkan setelah pindah resmi,** karena fungsi itu menandai Supabase sebagai data resmi.
5. **`pb-run` sebelum `pb-deploy`:** izin baru harus disetujui pemilik sebelum pengunjung memakai versi baru.

Dikalibrasi dengan 17 aplikasi Apps Script milik pemilik. Belum diuji: hasil perbaikan dari AI dan pemasangannya di Apps Script asli.
