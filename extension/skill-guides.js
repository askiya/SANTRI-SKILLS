// extension/skill-guides.js – Panduan pakai untuk skill Apps Script (GAS MOD SKILLS APPSCRIPT).
// `ringkas` juga dipakai sebagai description SKILL.md di ZIP web (maks 200 karakter untuk Claude).
'use strict';

const KELOMPOK = ['Mulai di sini', 'Tampilan', 'Inti aplikasi', 'Fitur siap pakai', 'Keamanan & mutu', 'Rilis & skala'];

const SKILL_GUIDES = {
  'apps-script-builder': {
    nama: 'Pembangun Aplikasi (mulai dari sini)', kelompok: 'Mulai di sini',
    ringkas: 'Pemandu utama membuat aplikasi Apps Script dari nol: ide, desain, kode, cek keamanan, sampai online. Pakai paling awal saat mau bikin aplikasi baru.',
    kapan: ['Kamu punya ide aplikasi tapi belum tahu mulai dari mana.', 'Kamu mau dibimbing bertahap: rencana, desain, kode, cek keamanan, lalu online.', 'Kamu belum yakin Apps Script cocok untuk aplikasimu.'],
    cocok: ['Aplikasi sekolah atau pesantren', 'Kasir dan stok toko', 'Absensi, pendaftaran, laporan kantor'],
    siapkan: ['Gambaran singkat: siapa yang memakai aplikasinya dan data apa yang dicatat.'],
    contoh: ['Saya mau bikin aplikasi pembayaran SPP untuk pesantren, 300 santri, dipakai admin dan bendahara. Bimbing saya dari awal sampai online.'],
    pasangan: ['apps-script-prd', 'apps-script-ui-ux', 'apps-script-architect', 'apps-script-security'],
    catatan: 'Skill ini memanggil skill lain sesuai tahapnya, jadi hasilnya paling baik kalau skill Apps Script lain juga terpasang.',
  },
  'apps-script-prd': {
    nama: 'Perencana Aplikasi (PRD)', kelompok: 'Mulai di sini',
    ringkas: 'Mengubah ide aplikasi jadi rencana singkat (PRD): siapa penggunanya, fitur wajib, data yang dicatat, dan batasannya. Pakai sebelum menulis kode.',
    kapan: ['Idemu masih kabur dan perlu dirapikan dulu.', 'Kamu bingung fitur mana yang harus jadi duluan.', 'Kamu perlu daftar sheet dan kolom yang dibutuhkan.'],
    cocok: ['Aplikasi baru apa pun', 'Proposal aplikasi untuk atasan atau kepala sekolah'],
    siapkan: ['Cerita singkat masalah yang mau diselesaikan aplikasinya.'],
    contoh: ['Saya mau aplikasi absensi guru pakai HP. Buatkan PRD singkat: peran pengguna, fitur wajib versi pertama, dan sheet yang dibutuhkan.'],
    pasangan: ['apps-script-architect', 'apps-script-builder'],
    catatan: '',
  },
  'apps-script-architect': {
    nama: 'Arsitek Aplikasi', kelompok: 'Mulai di sini',
    ringkas: 'Merancang susunan aplikasi sebelum dibangun: alur data, pembagian file, sheet, batas kuota Google, dan cara agar tetap kuat saat ramai. Pakai setelah PRD jadi.',
    kapan: ['PRD sudah jadi dan kamu mau rancangan teknisnya.', 'Kamu mau menambah fitur besar ke aplikasi yang sudah jalan.', 'Kamu ragu Google Sheets kuat menampung datamu.'],
    cocok: ['Aplikasi dengan banyak peran dan banyak data', 'Aplikasi yang akan dipakai ratusan orang'],
    siapkan: ['PRD atau daftar fitur.', 'Perkiraan jumlah pengguna dan jumlah data per bulan.'],
    contoh: ['Ini PRD aplikasi kasir saya (tempel di bawah). Rancang arsitekturnya: sheet apa saja, alur datanya, dan bagian mana yang perlu dijaga supaya tidak lambat.'],
    pasangan: ['apps-script-prd', 'apps-script-sheets-data-layer', 'apps-script-web-app'],
    catatan: '',
  },
  'apps-script-ui-ux': {
    nama: 'Desain Tampilan (UI/UX)', kelompok: 'Tampilan',
    ringkas: 'Membuat tampilan aplikasi Apps Script rapi dan modern: 24 gaya siap pakai, form, tabel, dashboard, mode gelap, dan nyaman di HP. Pakai saat bikin atau merapikan tampilan.',
    kapan: ['Tampilan aplikasimu terlihat kaku atau berantakan.', 'Kamu mau memilih gaya desain yang cocok untuk aplikasimu.', 'Tampilan tidak rapi saat dibuka di HP.'],
    cocok: ['Dashboard admin', 'Form pendaftaran', 'Aplikasi kasir dan stok'],
    siapkan: ['Index.html yang sekarang (kalau sudah ada), atau jenis aplikasinya.'],
    contoh: ['Buatkan tampilan aplikasi SPP, saya belum punya desain. Tawarkan beberapa gaya yang cocok dulu.', 'Ini Index.html saya (tempel di bawah). Rapikan tampilannya supaya enak dipakai di HP tanpa mengubah fungsinya.'],
    pasangan: ['apps-script-design-research', 'apps-script-motion', 'apps-script-web-app'],
    catatan: 'Di dalam skill ada 24 gaya siap pakai. Kalau bingung, minta AI menawarkan pilihan gaya dulu.',
  },
  'apps-script-design-research': {
    nama: 'Riset Gaya Desain', kelompok: 'Tampilan',
    ringkas: 'Mencarikan arah gaya visual dari 24 gaya siap pakai atau screenshot yang kamu suka, lalu menuliskannya jadi DESIGN.md: warna, font, dan aturan tampilan.',
    kapan: ['Kamu belum tahu mau gaya tampilan seperti apa.', 'Kamu punya screenshot atau gambar Pinterest yang disukai.', 'Kamu mau semua halaman aplikasi tampil seragam.'],
    cocok: ['Aplikasi yang mau terlihat profesional', 'Tampilan yang mengikuti warna lembaga'],
    siapkan: ['Screenshot contoh yang disukai (boleh tidak ada).', 'Jenis aplikasinya.'],
    contoh: ['Ini screenshot aplikasi yang saya suka (lampirkan gambar). Ambil gayanya jadi DESIGN.md untuk aplikasi stok gudang saya, tapi jangan meniru persis.'],
    pasangan: ['apps-script-ui-ux', 'apps-script-builder'],
    catatan: '',
  },
  'apps-script-motion': {
    nama: 'Animasi & Gerak', kelompok: 'Tampilan',
    ringkas: 'Menambah animasi halus yang tetap ringan di HP: transisi halaman, loading, notifikasi yang bisa dibatalkan, dan angka Rupiah yang naik. Pakai saat aplikasi terasa kaku.',
    kapan: ['Aplikasi terasa kaku saat pindah halaman.', 'Kamu mau tampilan loading yang lebih enak dilihat.', 'Kamu mau halaman depan produk terasa lebih hidup.'],
    cocok: ['Dashboard', 'Halaman depan produk', 'Aplikasi kasir'],
    siapkan: ['Index.html yang sekarang.'],
    contoh: ['Ini Index.html saya (tempel di bawah). Tambahkan animasi halus saat pindah menu dan saat data dimuat. Pastikan tetap ringan di HP murah.'],
    pasangan: ['apps-script-ui-ux'],
    catatan: 'Pakai secukupnya. Animasi berlebihan membuat HP lama jadi lambat.',
  },
  'apps-script-web-app': {
    nama: 'Inti Web App', kelompok: 'Inti aplikasi',
    ringkas: 'Membangun dan merapikan inti web app Apps Script: doGet/doPost, halaman HTML, panggilan google.script.run, pesan error, dan API JSON. Pakai saat menulis Kode.gs.',
    kapan: ['Kamu sedang menulis atau merapikan Kode.gs.', 'Tombol di halaman tidak memanggil server dengan benar.', 'Kamu mau membuat API JSON untuk tampilan di hosting lain.'],
    cocok: ['Form dan tabel data', 'Dashboard', 'API untuk aplikasi lain'],
    siapkan: ['Kode.gs dan Index.html.'],
    contoh: ['Ini Kode.gs dan Index.html saya (tempel di bawah). Rapikan alur panggilan server supaya setiap tombol menampilkan loading dan pesan error yang jelas.'],
    pasangan: ['apps-script-sheets-data-layer', 'apps-script-ui-ux', 'apps-script-security'],
    catatan: '',
  },
  'apps-script-sheets-data-layer': {
    nama: 'Data di Google Sheets', kelompok: 'Inti aplikasi',
    ringkas: 'Merancang penyimpanan data di Google Sheets: susunan kolom, ID unik, tambah-ubah-hapus yang cepat, dan kunci agar data tidak bentrok. Pakai saat data mulai banyak.',
    kapan: ['Kamu mau menentukan sheet dan kolom aplikasimu.', 'Data dobel atau tertimpa saat dipakai beberapa orang bersamaan.', 'Aplikasi lambat saat membaca sheet.'],
    cocok: ['Data santri atau siswa', 'Stok barang', 'Catatan transaksi'],
    siapkan: ['Nama sheet dan kolomnya, atau Kode.gs yang sekarang.'],
    contoh: ['Data saya ada di sheet Santri (NIS, Nama, Kelas) dan sheet Pembayaran. Rancang struktur sheet dan fungsi tambah, ubah, hapus yang aman kalau dipakai 5 admin bersamaan.'],
    pasangan: ['apps-script-architect', 'apps-script-performance', 'apps-script-data-migration-backup'],
    catatan: '',
  },
  'apps-script-auth': {
    nama: 'Login & Hak Akses', kelompok: 'Inti aplikasi',
    ringkas: 'Membuat login, sesi, peran (admin, guru, wali), dan hak akses per data, misalnya guru hanya melihat kelasnya sendiri. Pakai saat aplikasi perlu masuk akun.',
    kapan: ['Aplikasimu perlu login.', 'Setiap peran harus melihat menu yang berbeda.', 'Kamu perlu fitur lupa password atau batas salah login.'],
    cocok: ['Aplikasi sekolah dengan banyak peran', 'Toko dengan kasir dan pemilik'],
    siapkan: ['Daftar peran dan apa saja yang boleh dilakukan tiap peran.'],
    contoh: ['Aplikasi saya punya 3 peran: admin, ustadz, dan wali santri. Buatkan login dan aturan supaya ustadz hanya melihat santri di kelasnya.'],
    pasangan: ['apps-script-security', 'apps-script-saas'],
    catatan: 'Password tidak boleh disimpan apa adanya di sheet. Skill ini mengarahkan AI menyimpannya dengan aman.',
  },
  'apps-script-automation': {
    nama: 'Otomatisasi Terjadwal', kelompok: 'Fitur siap pakai',
    ringkas: 'Membuat tugas otomatis yang jalan tiap jam atau hari, saat form dikirim, atau saat sheet diubah. Aman diulang dan bisa lanjut kalau terhenti. Pakai untuk kerja rutin.',
    kapan: ['Ada pekerjaan rutin yang setiap hari dikerjakan manual.', 'Proses ribuan baris sering berhenti karena batas waktu.', 'Trigger sering gagal atau jalan dua kali.'],
    cocok: ['Rekap harian', 'Pengingat otomatis', 'Sinkron data antar sheet'],
    siapkan: ['Penjelasan tugasnya dan kapan harus jalan.'],
    contoh: ['Setiap jam 7 pagi, buatkan rekap absensi kemarin ke sheet Rekap dan kirim ringkasannya ke email kepala sekolah.'],
    pasangan: ['apps-script-notifications', 'apps-script-performance'],
    catatan: '',
  },
  'apps-script-notifications': {
    nama: 'Notifikasi Email, Telegram & WhatsApp', kelompok: 'Fitur siap pakai',
    ringkas: 'Mengirim notifikasi lewat email, bot Telegram, atau WhatsApp gateway: pengingat, bukti bayar, persetujuan, dengan antrean dan coba ulang. Pakai untuk kabar otomatis.',
    kapan: ['Kamu mau mengirim bukti atau pengingat otomatis.', 'Admin perlu diberi tahu saat ada data baru.', 'Kamu mau bot Telegram yang bisa menerima perintah.'],
    cocok: ['Pengingat SPP', 'Notifikasi pesanan', 'Kabar absensi ke wali'],
    siapkan: ['Saluran yang dipakai (email, Telegram, atau WhatsApp).', 'Token atau API key disimpan di Script Properties.'],
    contoh: ['Saat ada pendaftaran baru, kirim notifikasi ke Telegram admin dan email ke pendaftar berisi nomor pendaftarannya.'],
    pasangan: ['apps-script-automation', 'apps-script-crm-broadcast'],
    catatan: 'Jangan menempel token atau API key asli ke chat AI. Simpan di Script Properties.',
  },
  'apps-script-crm-broadcast': {
    nama: 'Kontak & Broadcast WhatsApp', kelompok: 'Fitur siap pakai',
    ringkas: 'Mengelola kontak santri, wali, atau pelanggan dan broadcast WhatsApp (Fonnte) atau email bertahap supaya nomor tidak diblokir, lengkap dengan opsi berhenti.',
    kapan: ['Kamu mau mengirim pesan ke ratusan wali atau pelanggan.', 'Kontakmu dobel karena tersebar di banyak sheet.', 'Kamu takut nomor WhatsApp diblokir saat broadcast.'],
    cocok: ['Info sekolah ke wali', 'Promo toko', 'Pengingat kegiatan'],
    siapkan: ['Sheet kontak.', 'Akun Fonnte, tokennya disimpan di Script Properties.'],
    contoh: ['Saya punya 400 nomor wali santri di sheet Kontak. Buatkan broadcast WhatsApp lewat Fonnte secara bertahap, dengan jeda acak dan daftar orang yang minta berhenti.'],
    pasangan: ['apps-script-notifications', 'apps-script-automation'],
    catatan: 'Kirim broadcast hanya ke orang yang setuju menerima pesan.',
  },
  'apps-script-payments-billing': {
    nama: 'Tagihan & Pembayaran', kelompok: 'Fitur siap pakai',
    ringkas: 'Membuat tagihan SPP, cicilan, beasiswa, kuitansi PDF ber-QR, pengingat jatuh tempo, dan pembayaran online (Midtrans, Xendit, Duitku, Tripay, QRIS).',
    kapan: ['Kamu perlu tagihan bulanan otomatis.', 'Satu transfer dipakai untuk membayar beberapa tagihan.', 'Kamu mau menerima pembayaran online.'],
    cocok: ['SPP sekolah atau pesantren', 'Iuran anggota', 'Biaya kursus'],
    siapkan: ['Jenis tagihan dan nominalnya.', 'Payment gateway yang dipakai (kalau ada).'],
    contoh: ['Buatkan sistem SPP bulanan: tagihan dibuat otomatis tiap bulan, wali upload bukti transfer, bendahara verifikasi satu klik, lalu kuitansi PDF ber-QR terkirim.'],
    pasangan: ['apps-script-documents', 'apps-script-notifications', 'apps-script-thermal-printing'],
    catatan: 'Untuk struk kasir di kertas kecil, pakai skill Cetak Struk Thermal.',
  },
  'apps-script-documents': {
    nama: 'Dokumen & PDF Otomatis', kelompok: 'Fitur siap pakai',
    ringkas: 'Membuat dokumen dan PDF dari template Google Docs, Slides, atau Sheets: rapor, sertifikat, surat, kartu, dan invoice, lengkap dengan QR verifikasi dan pembuatan massal.',
    kapan: ['Kamu perlu membuat rapor atau sertifikat dalam jumlah banyak.', 'Surat perlu tanda persetujuan pejabat.', 'Keaslian dokumen harus bisa dicek orang lain.'],
    cocok: ['Rapor', 'Sertifikat', 'Surat keterangan', 'Kartu pelajar'],
    siapkan: ['Template Google Docs atau Slides dengan tanda seperti {{NAMA}}.'],
    contoh: ['Saya punya template sertifikat di Google Slides dengan {{NAMA}} dan {{KEGIATAN}}. Buatkan pembuat sertifikat PDF massal untuk 200 peserta, disimpan rapi di Drive.'],
    pasangan: ['apps-script-qr-barcode-attendance', 'apps-script-file-uploads-drive'],
    catatan: '',
  },
  'apps-script-file-uploads-drive': {
    nama: 'Upload File & Foto ke Drive', kelompok: 'Fitur siap pakai',
    ringkas: 'Upload foto dan file yang cepat dan aman: foto dikecilkan otomatis, folder Drive rapi, jenis file dicek, dan dokumen pribadi seperti KTP tetap tertutup.',
    kapan: ['Pengguna perlu upload foto, bukti transfer, atau berkas.', 'Foto dari Google Drive tidak tampil di aplikasi.', 'Dokumen pribadi tidak boleh bisa dibuka orang lain.'],
    cocok: ['Pendaftaran dengan berkas', 'Bukti transfer', 'Foto produk'],
    siapkan: ['Jenis file yang diunggah dan siapa yang boleh melihatnya.'],
    contoh: ['Di form pendaftaran saya, calon santri upload foto dan KK. Buatkan upload yang mengecilkan foto otomatis dan menyimpan KK di folder Drive yang tidak publik.'],
    pasangan: ['apps-script-security', 'apps-script-documents'],
    catatan: '',
  },
  'apps-script-qr-barcode-attendance': {
    nama: 'Scan QR, Barcode & Absensi', kelompok: 'Fitur siap pakai',
    ringkas: 'Scan QR dan barcode lewat kamera HP, absensi dengan lokasi GPS anti titip absen, QR dinamis, scan stok barang, dan cetak kartu QR massal.',
    kapan: ['Kamu mau absensi pakai HP.', 'Kamu perlu mencegah titip absen.', 'Kamu mau scan barcode barang untuk stok.'],
    cocok: ['Absensi siswa atau karyawan', 'Cek tiket acara', 'Stok gudang'],
    siapkan: ['Lokasi titik absen (koordinat) dan jarak maksimalnya.'],
    contoh: ['Buatkan absensi guru pakai HP: scan QR di kantor, hanya sah kalau dalam 100 meter dari sekolah, dan tidak bisa absen dua kali sehari.'],
    pasangan: ['apps-script-documents', 'apps-script-thermal-printing'],
    catatan: 'Kamera HP hanya bisa dipakai di alamat HTTPS dan setelah izin kamera diberikan.',
  },
  'apps-script-thermal-printing': {
    nama: 'Cetak Struk Thermal', kelompok: 'Fitur siap pakai',
    ringkas: 'Mencetak struk kasir, resi, tiket laundry, dan nomor antrean ke printer thermal 58 atau 80 mm lewat Bluetooth, RawBT Android, atau dialog cetak browser.',
    kapan: ['Kamu perlu mencetak struk kasir.', 'Kamu perlu mencetak resi pengiriman.', 'Kamu perlu mencetak nomor antrean.'],
    cocok: ['Kasir toko atau warung', 'Laundry', 'Antrean klinik'],
    siapkan: ['Ukuran kertas printer dan cara menyambungkannya (Bluetooth atau USB).'],
    contoh: ['Aplikasi kasir saya perlu cetak struk ke printer Bluetooth 58 mm dari HP Android. Buatkan fitur cetaknya, plus pilihan kirim struk ke WhatsApp.'],
    pasangan: ['apps-script-payments-billing', 'apps-script-qr-barcode-attendance'],
    catatan: '',
  },
  'apps-script-analytics-reporting': {
    nama: 'Dashboard & Laporan', kelompok: 'Fitur siap pakai',
    ringkas: 'Membuat dashboard grafik yang tetap cepat walau datanya ribuan baris, filter tanggal, dan ekspor laporan ke Excel atau PDF siap cetak.',
    kapan: ['Dashboard-mu lambat dibuka.', 'Kamu perlu laporan bulanan otomatis.', 'Laporan harus bisa diunduh sebagai Excel atau PDF.'],
    cocok: ['Laporan keuangan', 'Rekap nilai', 'Laporan stok'],
    siapkan: ['Sheet data dan contoh laporan yang diinginkan.'],
    contoh: ['Buatkan dashboard pemasukan bulanan dengan grafik dan filter tanggal, plus tombol ekspor ke Excel. Data transaksi saya sudah 15.000 baris.'],
    pasangan: ['apps-script-performance', 'apps-script-documents'],
    catatan: '',
  },
  'apps-script-ai-integration': {
    nama: 'Fitur AI (Gemini atau OpenAI)', kelompok: 'Fitur siap pakai',
    ringkas: 'Menambahkan fitur AI ke aplikasi Apps Script, misalnya meringkas teks atau membuat soal, memakai Gemini atau OpenAI dengan kunci aman dan biaya terkendali.',
    kapan: ['Kamu mau tombol AI di aplikasimu.', 'Kamu perlu membatasi biaya pemakaian AI.', 'Jawaban AI harus rapi untuk disimpan ke sheet.'],
    cocok: ['Pembuat soal', 'Ringkasan laporan', 'Penjawab pertanyaan umum'],
    siapkan: ['API key Gemini atau OpenAI, disimpan di Script Properties.'],
    contoh: ['Tambahkan tombol "Buat ringkasan" di aplikasi laporan harian saya memakai Gemini API. Simpan kuncinya dengan aman dan batasi pemakaian per hari.'],
    pasangan: ['apps-script-integrations', 'apps-script-security'],
    catatan: 'AI diminta memeriksa nama model dan harga terbaru di dokumentasi resmi, bukan dari ingatannya.',
  },
  'apps-script-integrations': {
    nama: 'Sambungan ke Layanan Lain', kelompok: 'Fitur siap pakai',
    ringkas: 'Menyambungkan Apps Script ke Gmail, Calendar, Drive, Google API lain, webhook, atau API luar dengan aman: izin OAuth, batas kecepatan, dan coba ulang.',
    kapan: ['Kamu mau menyambungkan aplikasi ke Calendar, Gmail, atau Drive.', 'Kamu perlu mengambil data dari API luar.', 'Aplikasimu harus menerima webhook dari layanan lain.'],
    cocok: ['Jadwal otomatis ke Calendar', 'Cek ongkos kirim', 'Sinkron data toko online'],
    siapkan: ['Dokumentasi API tujuan.', 'Kunci API disimpan di Script Properties.'],
    contoh: ['Setiap ada jadwal ujian baru di sheet, buatkan acara di Google Calendar guru yang bersangkutan, dan jangan sampai dobel.'],
    pasangan: ['apps-script-automation', 'apps-script-security'],
    catatan: '',
  },
  'apps-script-security': {
    nama: 'Cek Keamanan', kelompok: 'Keamanan & mutu',
    ringkas: 'Memeriksa dan mengamankan aplikasi Apps Script: siapa boleh memanggil fungsi apa, rahasia di Script Properties, celah XSS, dan webhook palsu.',
    kapan: ['Sebelum aplikasi dibagikan ke banyak orang.', 'Aplikasimu menyimpan data pribadi atau uang.', 'Kamu mau aplikasimu diaudit.'],
    cocok: ['Aplikasi yang menyimpan data pribadi santri atau pelanggan', 'Aplikasi pembayaran dan keuangan', 'Aplikasi yang dibuka untuk umum'],
    siapkan: ['Kode.gs dan Index.html.'],
    contoh: ['Ini Kode.gs saya (tempel di bawah). Periksa keamanannya: fungsi mana yang bisa dipanggil pengunjung tanpa login, dan rahasia apa yang masih tertulis di kode.'],
    pasangan: ['apps-script-auth', 'apps-script-testing'],
    catatan: 'Jalankan sebelum aplikasi dibuka untuk umum.',
  },
  'apps-script-security-reliability': {
    nama: 'Aman & Kuat Saat Ramai', kelompok: 'Keamanan & mutu',
    ringkas: 'Membuat aplikasi Apps Script tetap aman dan stabil saat dipakai banyak orang: data tidak dobel, tidak saling tabrak, tahan error, dan tidak kena batas kuota.',
    kapan: ['Banyak pengguna membuka aplikasi di jam yang sama.', 'Muncul data dobel, nomor ganda, atau total yang salah.', 'Muncul error Lock timeout, kuota habis, atau waktu habis.'],
    cocok: ['Absensi pagi yang diisi puluhan guru bersamaan', 'Kasir dan pemesanan yang tidak boleh dobel', 'Aplikasi yang memanggil WhatsApp, pembayaran, atau AI'],
    siapkan: ['Kode.gs dan Index.html.', 'Cerita singkat: berapa pengguna dan kapan paling ramai.'],
    contoh: ['Ini Kode.gs saya (tempel di bawah). Aplikasi absensi ini dipakai 40 guru jam 7 pagi dan kadang datanya dobel. Periksa race condition, idempotency, kuota, dan retry, lalu perbaiki yang risikonya tinggi.'],
    pasangan: ['apps-script-security', 'apps-script-performance'],
    catatan: 'Jalankan sebelum aplikasi dipakai banyak orang sekaligus.',
  },
  'apps-script-testing': {
    nama: 'Pengujian', kelompok: 'Keamanan & mutu',
    ringkas: 'Menambahkan tes untuk aplikasi Apps Script agar perubahan baru tidak merusak fitur lama: tes fungsi, data contoh, cek hak akses, dan cek setelah deploy.',
    kapan: ['Kamu takut perubahan baru merusak fitur lama.', 'Aplikasi akan dirilis ke banyak pengguna.', 'Bug yang sama muncul berulang kali.'],
    cocok: ['Aplikasi yang sering diubah', 'Aplikasi yang dipakai banyak orang'],
    siapkan: ['Kode.gs.'],
    contoh: ['Buatkan tes untuk fungsi hitung tagihan di Kode.gs saya (tempel di bawah), termasuk kasus diskon, beasiswa, dan bulan yang sudah lunas.'],
    pasangan: ['apps-script-security', 'apps-script-debugging-migration'],
    catatan: 'Paling terasa di AI yang bisa menjalankan kode, misalnya Claude Code. Di chat biasa, AI menuliskan tesnya untuk kamu jalankan sendiri.',
  },
  'apps-script-debugging-migration': {
    nama: 'Cari & Perbaiki Error', kelompok: 'Keamanan & mutu',
    ringkas: 'Mencari penyebab error Apps Script dari bukti, bukan tebakan: izin, trigger, timeout, kuota, deploy salah versi, sampai memindah kode lama ke V8 dengan aman.',
    kapan: ['Muncul pesan error.', 'Aplikasi tiba-tiba tidak jalan.', 'Kode lama perlu diperbarui tanpa merusak data.'],
    cocok: ['Aplikasi yang tiba-tiba error', 'Kode Apps Script lama yang perlu diperbarui'],
    siapkan: ['Pesan error lengkap.', 'Kode.gs.', 'Langkah yang kamu lakukan sebelum error muncul.'],
    contoh: ['Muncul error "You do not have permission to call SpreadsheetApp.openById" saat orang lain membuka aplikasi saya. Ini Kode.gs (tempel di bawah). Cari penyebabnya dulu sebelum mengubah kode.'],
    pasangan: ['apps-script-performance', 'apps-script-testing'],
    catatan: '',
  },
  'apps-script-performance': {
    nama: 'Bikin Aplikasi Cepat', kelompok: 'Rilis & skala',
    ringkas: 'Mempercepat aplikasi Apps Script yang lambat, sering timeout, atau kena kuota: baca-tulis sheet sekaligus, cache, dan antrean, diukur sebelum dan sesudah.',
    kapan: ['Aplikasimu lambat dibuka.', 'Sering muncul error batas waktu (timeout).', 'Aplikasi akan dipakai ratusan orang sekaligus.'],
    cocok: ['Aplikasi dengan data ribuan baris', 'Aplikasi yang dibuka banyak orang di jam yang sama'],
    siapkan: ['Kode.gs dan bagian mana yang terasa lambat.'],
    contoh: ['Halaman daftar santri saya butuh 12 detik untuk tampil, datanya 3.000 baris. Ini Kode.gs (tempel di bawah). Ukur dulu bagian yang lambat, lalu percepat.'],
    pasangan: ['apps-script-sheets-data-layer', 'apps-script-hybrid-stack'],
    catatan: '',
  },
  'apps-script-pwa': {
    nama: 'Bisa Dipasang di HP (PWA)', kelompok: 'Rilis & skala',
    ringkas: 'Menilai dan merancang agar aplikasi bisa dipasang di layar HP seperti aplikasi asli, termasuk mode offline, dengan memperhitungkan batasan Apps Script.',
    kapan: ['Kamu mau aplikasimu punya ikon di layar HP.', 'Aplikasi harus tetap bisa dipakai saat sinyal hilang.', 'Kamu ragu apakah ini bisa langsung di Apps Script.'],
    cocok: ['Absensi lapangan', 'Kasir', 'Aplikasi member'],
    siapkan: ['Alamat /exec aplikasimu.', 'Fitur yang harus tetap jalan saat offline.'],
    contoh: ['Saya mau aplikasi absensi saya bisa dipasang di HP dan tetap bisa mencatat saat sinyal hilang. Apakah bisa dengan Apps Script? Rancang caranya.'],
    pasangan: ['apps-script-hybrid-stack', 'apps-script-web-app'],
    catatan: 'Apps Script saja tidak bisa jadi PWA penuh. Biasanya tampilan dipindah ke hosting gratis dan Apps Script jadi backend. Gerbang HP di ekstensi ini membantu langkahnya.',
  },
  'apps-script-hybrid-stack': {
    nama: 'Hybrid: Hosting & Database Lain', kelompok: 'Rilis & skala',
    ringkas: 'Memindah aplikasi Apps Script ke susunan 3 lapis gratis: tampilan di Vercel atau Cloudflare, Apps Script sebagai backend, data di Sheets, Supabase, atau Firebase.',
    kapan: ['Datamu sudah puluhan ribu baris dan Sheets mulai lambat.', 'Kamu mau alamat sendiri atau aplikasi yang bisa dipasang di HP.', 'Kamu mau layar ikut berubah saat ada data baru (realtime).'],
    cocok: ['Aplikasi yang mulai ramai', 'Aplikasi untuk umum'],
    siapkan: ['Kode.gs, Index.html, dan alamat /exec.'],
    contoh: ['Data transaksi saya sudah 40.000 baris dan Sheets mulai lambat. Bantu saya pindah database ke Supabase, tapi Apps Script tetap jadi backend.'],
    pasangan: ['apps-script-performance', 'apps-script-pwa', 'apps-script-data-migration-backup'],
    catatan: 'Gerbang lanjutan di ekstensi ini (HP, Supabase, Firebase, Cloudflare) memakai skill ini.',
  },
  'apps-script-data-migration-backup': {
    nama: 'Pindah Data, Backup & Impor', kelompok: 'Rilis & skala',
    ringkas: 'Memindah data ke aplikasi versi baru tanpa hilang, backup otomatis ke Drive yang bisa dipulihkan, dan impor atau ekspor Excel/CSV yang aman.',
    kapan: ['Kamu mau upgrade aplikasi tanpa kehilangan data.', 'Kamu perlu backup otomatis.', 'Kamu mau memasukkan data dari Excel atau CSV.'],
    cocok: ['Aplikasi keuangan dan pembayaran', 'Data santri, siswa, atau pelanggan', 'Upgrade aplikasi ke versi baru'],
    siapkan: ['Spreadsheet lama dan baru, atau jadwal backup yang diinginkan.'],
    contoh: ['Buatkan backup otomatis setiap malam untuk spreadsheet aplikasi saya ke folder Drive pribadi, simpan 30 hari terakhir, dan beri cara memulihkannya.'],
    pasangan: ['apps-script-sheets-data-layer', 'apps-script-automation'],
    catatan: '',
  },
  'apps-script-clasp-deployment': {
    nama: 'Rilis Pakai clasp & Git', kelompok: 'Rilis & skala',
    ringkas: 'Mengatur kode Apps Script di komputer dengan clasp dan Git: susunan folder, appsscript.json, versi, deploy uji, dan cara kembali ke versi lama.',
    kapan: ['Kamu mau kode Apps Script tersimpan di komputer atau GitHub.', 'Beberapa orang mengerjakan proyek yang sama.', 'Kamu perlu rilis bertahap dan cara kembali ke versi lama.'],
    cocok: ['Proyek besar', 'Proyek yang dikerjakan tim'],
    siapkan: ['Node.js dan clasp terpasang di komputer.'],
    contoh: ['Bantu saya memindahkan proyek Apps Script ke komputer dengan clasp dan Git, lalu buat langkah rilis yang aman beserta cara kembali ke versi sebelumnya.'],
    pasangan: ['apps-script-testing', 'apps-script-debugging-migration'],
    catatan: 'Butuh komputer dan terminal. Paling cocok di Claude Code atau AI lain yang bisa menjalankan perintah.',
  },
  'apps-script-saas': {
    nama: 'Satu Aplikasi untuk Banyak Lembaga (SaaS)', kelompok: 'Rilis & skala',
    ringkas: 'Merancang satu aplikasi Apps Script untuk banyak sekolah atau toko sekaligus: data tiap lembaga terpisah, paket langganan, peran, dan catatan aktivitas.',
    kapan: ['Kamu mau menjual aplikasimu ke banyak lembaga.', 'Data antar lembaga tidak boleh tercampur.', 'Kamu perlu paket gratis dan berbayar.'],
    cocok: ['Aplikasi sekolah untuk banyak sekolah', 'Kasir untuk banyak cabang'],
    siapkan: ['Cara jualnya dan perkiraan jumlah lembaga.'],
    contoh: ['Saya mau menjual aplikasi absensi ke 20 sekolah. Rancang supaya data tiap sekolah benar-benar terpisah dan ada paket gratis serta berbayar.'],
    pasangan: ['apps-script-auth', 'apps-script-security', 'apps-script-hybrid-stack'],
    catatan: '',
  },
};

function guideFor(slug) {
  return Object.prototype.hasOwnProperty.call(SKILL_GUIDES, slug) ? SKILL_GUIDES[slug] : null;
}

/** Cara memanggil skill di tiap AI (sama dengan petunjuk setelah memasang). */
function callFor(item, platform) {
  if (platform === 'chatgpt') return `@${item.title || item.slug}`;
  if (platform === 'claude') return `Gunakan skill ${item.slug}.`;
  return `/${item.slug}`;
}

function promptFor(item, platform, index) {
  const g = guideFor(item.slug);
  return g && g.contoh[index] ? `${callFor(item, platform)} ${g.contoh[index]}` : '';
}

/** Isi panduan di kartu katalog; '' kalau skill ini belum punya panduan. */
function renderGuide(item, platform) {
  const g = guideFor(item.slug);
  if (!g) return '';
  const e = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const list = (rows) => `<ul>${rows.map(r => `<li>${e(r)}</li>`).join('')}</ul>`;
  const prompts = g.contoh.map((_, i) => `<div class="guide-prompt"><p>${e(promptFor(item, platform, i))}</p><button type="button" class="btn-mini" data-action="copy-guide" data-id="${e(item.id)}" data-index="${i}">Salin</button></div>`).join('');
  const pairs = g.pasangan.map(s => e(SKILL_GUIDES[s].nama)).join(', ');
  return `<details class="guide">
  <summary>Kapan dipakai &amp; cara pakai</summary>
  <p class="guide-nama"><strong>${e(g.nama)}</strong><span>${e(g.kelompok)}</span></p>
  <h4>Kapan dipakai</h4>${list(g.kapan)}
  <h4>Cocok untuk</h4><p>${e(g.cocok.join(', '))}</p>
  <h4>Siapkan dulu</h4>${list(g.siapkan)}
  <h4>Contoh perintah</h4>${prompts}
  ${pairs ? `<h4>Pasangan yang cocok</h4><p>${pairs}</p>` : ''}
  ${g.catatan ? `<p class="guide-note">${e(g.catatan)}</p>` : ''}
</details>`;
}

if (typeof module !== 'undefined') {
  module.exports = { SKILL_GUIDES, KELOMPOK, guideFor, callFor, promptFor, renderGuide };
}
