# Changelog

## 0.2.1

- **Plugin Berlogo Resmi Santriverse di Antigravity IDE:** pemasangan 1-klik otomatis membuat plugin `~/.gemini/config/plugins/santriverse/` lengkap dengan logo Santriverse (`assets/logo.png`) dan 3 slash command utama berlogo: `/santrihub`, `/santri-gas-cepat` (Mode Cepat auto-deploy `clasp`), dan `/santri-pro` (Mode Pro 7 Fase).
- **Mode Cepat Turnkey (`/santri-gas-cepat`):** otomatis membangun 5 file lengkap (`appsscript.json`, `Code.gs`, `Index.html`, `Stylesheet.html`, `JavaScript.html`), cek syntax & keamanan senyap, buat Google Sheets + deploy `clasp` sampai langsung menerima Live Web App URL, serta revisi tanpa mengubah link.
- **Gate Kebutuhan Instalasi & Live Sync 2 Repo GitHub:** deteksi Node.js 18+/npx/SantriHub Desktop + sinkronisasi live dari `GOOGLE-APPSCRIPT-SKILLS` & `MONOREPO-SKILLS`.

## 0.2.0

- **Skills & Mode Studio** langsung di sidebar Santri Code (3 Tab: **Studio PRD** · **Skills & Mode** · **Perangkat**).
- **Saklar Visual Mode Cepat vs Mode Pro:**
  - **Mode Cepat (Awam / Non-IT):** AI bertanya 3–4 pilihan singkat lalu langsung bangun, cek keamanan dasar, dan bantu online via `clasp` sampai link web app jadi.
  - **Mode Pro (7 Fase Produksi):** Alur bergerbang dari PRD, riset UI/UX, arsitektur, build bertahap, audit security, tes, sampai deploy.
- **Checklist Paket Skills Bercentang:** aktifkan/nonaktifkan paket Apps Script (Starter Inti, Pesantren & Sekolah, Kasir & UMKM, Hybrid Stack $0, UI Craft, Audit Ops) maupun Monorepo Next.js, lengkap dengan detail skill satuan.
- **Auto-Installer 1-Klik ke IDE:** otomatis memasang stub router skill `santrihub`, mendaftarkan MCP `santrihub` tanpa menimpa config lain, dan menyinkronkan preferensi lewat `~/.santrihub/profile-active.json` (sinkron dengan Aplikasi SantriHub Desktop).
- **Panel Perangkat & Lisensi:** lihat status jatah komputer, integrasi MCP/IDE, muat ulang jendela, serta perintah **Keluar dan Lepas Komputer Ini**.

## 0.1.7

- Hapus percakapan: buka Riwayat, klik ikon tempat sampah di baris percakapan, lalu konfirmasi. Percakapan juga hilang dari AI Flow Studio di website; file yang sudah tersimpan di project tetap ada.
- Bila AI masih menjawab di percakapan itu, prosesnya dihentikan dulu dan kreditnya dikembalikan.

## 0.1.6

- Perbaikan: di Windows (file baru ber-EOL CRLF) pengetikan live di editor tidak lagi berhenti setelah baris pertama. File yang diketik dipindah ke LF, dan perbandingan isi mengabaikan perbedaan CRLF/LF sehingga revisi berikutnya tetap memperbarui file yang sama.

## 0.1.5

- Perbaikan: balasan `ACC` (dan "lanjut", "ok", …) kini terkirim apa adanya walau "Konteks project" aktif, sehingga AI Flow Studio langsung menulis dokumen fase 3 per bagian. Sebelumnya konteks yang ikut menempel membuat ACC tidak dikenali dan jawaban bisa macet.
- Konteks project dilampirkan sekali di awal percakapan, tidak di setiap pesan.

## 0.1.4

- Progres chat sama dengan AI Flow Studio di website: ✦ "Permintaan dalam antrean…" dengan timer, langkah "Permintaan diterima server", "Menunggu giliran worker", "Menulis bagian 2/6 · …", lalu "Jawaban selesai".
- Dokumen diketik langsung di editor secara realtime: file (mis. ARCHITECTURE.md) dibuat begitu AI mulai menulis dan isinya mengikuti setiap bagian; kartu dokumen di chat ikut mengetik. Bila run gagal atau dihentikan, file dikembalikan seperti semula.
- Setting baru `santriCode.typingAnimation`.

## 0.1.3

- Dokumen final langsung tersimpan ke project (mis. setelah ACC fase 3): PRD.md, ARCHITECTURE.md, SDLC.md, DESIGN.md muncul di Explorer dan terbuka di editor, tanpa klik Simpan.
- File yang sudah kamu ubah tidak pernah ditimpa; versi baru disimpan sebagai NAMA-2.md. Matikan lewat setting `santriCode.autoSaveDocuments`.

## 0.1.2

- Cara cepat membuka panel yang tertutup: ikon ✨ di toolbar atas editor, shortcut `Ctrl+Shift+Alt+S` (Mac `Ctrl+Cmd+S`), dan klik status bar "Santri".

## 0.1.1

- Panel Santri Code kini berada di sidebar kanan (Secondary Side Bar), berdampingan dengan editor. Editor lama yang belum mendukung sidebar kanan menampilkannya di Explorer.

## 0.1.0

- Rilis pertama: chat AI Flow Studio Santriverse di VS Code dan Antigravity.
- Login lewat browser (PKCE) dengan sesi khusus Santri Code.
- Kartu dokumen PRD / ARCHITECTURE / SDLC / DESIGN dengan progres per bagian, lalu simpan ke workspace.
- Opsi lampiran konteks project (struktur folder, manifest, README).
- Riwayat chat, pemilih model dengan logo, sisa kredit di panel dan status bar.
