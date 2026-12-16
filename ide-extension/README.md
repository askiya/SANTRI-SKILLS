# Santri Code

**AI Flow Studio + Skills & Mode Studio Santriverse di VS Code, Antigravity, Cursor, dan Windsurf.**

Satu ekstensi untuk dua hal sekaligus:
1. **Tab Studio PRD (AI Flow Studio):** diskusikan ide produk bersama AI Santriverse, lalu susun dokumen perencanaan (`PRD.md`, `ARCHITECTURE.md`, `SDLC.md`, `DESIGN.md`) dan simpan langsung ke project secara realtime.
2. **Tab Skills & Mode:** pilih **Mode Cepat (Awam / Non-IT)** atau **Mode Pro (7 Fase Produksi)**, centang paket skill Santriverse secara visual (Google Apps Script, Pesantren & Sekolah, Kasir & UMKM, Hybrid Stack $0, UI Craft, Audit Ops, Monorepo Next.js), lalu klik **Pasang Skill & MCP ke IDE** — sinkron otomatis dengan aplikasi **SantriHub** melalui `~/.santrihub/profile-active.json`.
3. **Tab Perangkat:** pantau status Premium, jatah komputer, integrasi MCP `santrihub`, tombol **Pasang Ulang**, dan **Keluar & Lepas Komputer Ini**.

| Dokumen | Disimpan sebagai |
| --- | --- |
| PRD & Product Spec | `PRD.md` |
| System Architecture | `ARCHITECTURE.md` |
| SDLC Lifecycle Plan | `SDLC.md` |
| DESIGN.md Token System | `DESIGN.md` |

Dokumen di root project langsung terdeteksi oleh MCP `santrihub` dan bisa langsung dilanjutkan oleh agent coding (Antigravity, Claude Code, Cursor, Windsurf, Copilot) tanpa mengulang wawancara.

> Khusus **Member Premium Santriverse**. Kredit, model, dan batas harian sama dengan AI Flow Studio di website.

## Cara pakai

1. Buka panel **Santri Code** di sidebar kanan: tekan `Ctrl+Shift+Alt+S` (Mac `Ctrl+Cmd+S`), klik ikon ✨ di toolbar atas editor, atau klik **Santri** di status bar. Panel bisa diseret ke sisi lain bila perlu.
2. **Login dengan Santriverse**. Browser membuka santriverse.my.id; setujui koneksi, lalu kembali ke editor. Password tidak pernah diketik di editor.
3. **Mau langsung bangun pakai Skills Santriverse?** Buka tab **Skills & Mode** → pilih **Mode Cepat** (untuk pemula/non-IT) atau **Mode Pro** (7 fase lengkap) → centang paket skill yang dibutuhkan → klik **Pasang Skill & MCP ke IDE** → **Muat Ulang Jendela** sekali.
4. **Mau susun dokumen perencanaan dulu?** Di tab **Studio PRD**, pilih model, klik salah satu starter (`PRD`, `Architecture`, `DESIGN.md`, `SDLC`) atau ketik sendiri. Saat AI menulis, file langsung diketik realtime di project. Setelah tersimpan, klik **Lanjut ke Skills →**.

Tombol **+ Konteks project** melampirkan (sekali di awal percakapan, tidak pada balasan seperti `ACC`) struktur folder, `package.json`/`composer.json`, dan cuplikan README supaya dokumen sesuai project yang sedang dibuka. File `.env`, kunci, dan isi kode sumber tidak pernah dikirim.

## Perintah

`Ctrl+Shift+P` → ketik **Santri Code**:

- Buka Chat · Buka di Tab Editor · Chat Baru
- Buka Skills & Mode · Pasang / Perbarui Skill ke IDE
- Mulai PRD & Product Spec · Mulai System Architecture · Mulai DESIGN.md Token System · Mulai SDLC Lifecycle Plan
- Login Santriverse · Keluar · Keluar dan Lepas Komputer Ini

## Pengaturan

| Setting | Default | Keterangan |
| --- | --- | --- |
| `santriCode.documentsFolder` | *(kosong)* | Folder relatif tempat dokumen disimpan, mis. `docs`. Kosong = root workspace. |
| `santriCode.autoSaveDocuments` | `true` | Simpan dokumen final ke project otomatis. Matikan bila ingin menyimpan manual lewat tombol Simpan. |
| `santriCode.typingAnimation` | `true` | Ketik dokumen realtime di editor saat AI menulis. Matikan untuk menulis file sekaligus di akhir. |

## Privasi

- Sesi disimpan di SecretStorage editor (keychain OS), berlaku 30 hari, dan hanya bisa dipakai untuk chat AI Flow Studio.
- Pesan (dan konteks project bila diaktifkan) dikirim ke API Santriverse lalu ke provider AI yang dipilih admin Santriverse.
- Kebijakan privasi: https://santriverse.my.id/docs/santri-code-privacy
