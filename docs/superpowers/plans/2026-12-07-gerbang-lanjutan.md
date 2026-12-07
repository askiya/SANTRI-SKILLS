# Gerbang Lanjutan Implementation Plan

**Goal:** Member membawa aplikasi GAS yang sudah jadi, memilih tujuan migrasi, lalu dituntun per scene sampai selesai.

**Architecture:** Logika murni di berkas kecil yang bisa dites Node; tampilan menumpang mesin scene yang ada di `sidepanel.js`. Dikerjakan langsung di sesi ini (pemilik produk: "GASKAN BANGUN").

**Tech Stack:** Chrome MV3, JavaScript polos tanpa dependensi, Apps Script V8, PostgreSQL.

**Spec:** `docs/superpowers/specs/2026-12-07-gerbang-lanjutan-design.md`

## Perubahan terhadap spec (ditemukan saat meneliti)

1. **Migrasi Supabase di skrip yang sama, bukan di salinan.** PIN di-hash dengan pepper di Properti Skrip yang tidak ikut tersalin, sehingga semua PIN gagal login di salinan. `/exec` memakai versi yang dibekukan, jadi kode baru bisa diuji lewat `/dev` sementara aplikasi lama tetap jalan. URL tidak berubah dan bisa kembali ke versi lama.
2. **Tanpa kunci rahasia Supabase.** `sb_secret_` ditolak untuk User-Agent mirip browser (Apps Script memakai `Mozilla/5.0 (compatible; Google-Apps-Script...)`), dan `service_role` lama dihentikan awal 2027. Gantinya: publishable key + satu fungsi `santri_db` (SECURITY DEFINER) yang memeriksa rahasia acak buatan Apps Script. Tabel tidak diberi GRANT ke `anon`/`authenticated`.
3. **AI menulis satu file, bukan dua.** SQL-nya tetap dan sama untuk semua aplikasi; tabel dibuat lewat `santri_db`. AI hanya menulis `Database.gs`.
4. **Digabung ke satu `Kode.gs`.** `var API_ACTIONS = { handler: handleX_ }` dibaca saat file dimuat, sehingga fungsi pengganti di file lain belum ada. Dalam satu file, deklarasi terakhir yang dipakai.
5. **`sw.js` hanya menampilkan halaman "tidak ada internet".** Tidak menyimpan aplikasi, jadi member tidak terjebak di versi lama.

## Global Constraints

- Tanpa dependensi, tanpa `eval`/`new Function`, tanpa izin baru di manifest.
- Ekstensi tidak pernah meminta atau menyimpan kunci rahasia; menolak `sb_secret_` dan JWT.
- Tidak menulis ke Spreadsheet sumber.
- Commit hanya bila diminta pemilik produk.

## Review Focus

- Hasil AI terpotong atau masih memakai `SpreadsheetApp` → ditolak dengan alasan, bukan digabung.
- Sel tanggal, nomor telepon berupa angka, dan TRUE/FALSE → tipe yang benar setelah pindah.
- ID ganda atau kolom berisi data yang tidak terdaftar → berhenti sebelum menulis apa pun.
- `pindahkanData` dijalankan lagi setelah pindah resmi → ditolak di Apps Script dan di database.
- Penyimpanan Chrome gagal → "Bikin aplikasi lagi" tidak menghapus aplikasi.

## Tasks

- [ ] 1. `extension/supabase-kit.js`: `SUPABASE_SQL`, `supabaseRuntime({ url, key, spreadsheetId })`, `databasePrompt(app)`, `checkDatabaseGs(database, kode)`, `mergeSupabase(kode, database, config)`. Uji: PGlite (scratchpad) + emulator GAS dengan Kode.gs Kasir asli; tes Node di repo.
- [ ] 2. `extension/app-upgrade.js`: `readGasApp(kode, index)`, `buildBridge(fns)`, `buildPwaFiles(app, icons)`, `parseRepo(url)`, `pagesUrl(repo)`, data scene, saran, penyimpanan `apps_v1`. Uji: Index.html hasil dijalankan terhadap jembatan sungguhan.
- [ ] 3. `extension/qr.js`: `qrMatrix(text)`. Uji: dibaca balik dengan jsQR.
- [ ] 4. `extension/upgrade-panel.js` + kait di `sidepanel.js`, gambar, CSS. Uji: jalan semua scene di Chrome tiruan.
- [ ] 5. Skill: mode "satu file Database.gs" di `apps-script-hybrid-stack` dan `migrasi-to-supabase`; ZIP dibangun ulang.
- [ ] 6. README ekstensi, versi 0.6.0, seluruh tes.
