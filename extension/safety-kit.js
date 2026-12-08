// extension/safety-kit.js — Cek keamanan Kode.gs dan Index.html, plus arti pesan error yang umum.
// Semuanya dibaca sebagai teks di komputer member. Tidak ada kode yang dijalankan atau dikirim dari sini.
'use strict';

if (typeof module !== 'undefined') Object.assign(globalThis, require('./app-upgrade.js'), require('./supabase-kit.js'));

// ── Kunci rahasia ────────────────────────────────────────────────────────────
const jwtRole = (t) => { try { return JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role || ''; } catch { return ''; } };

// Bentuk yang pasti rahasia, di file mana pun. Kunci web Firebase dan Publishable key Supabase memang untuk umum.
const SECRET_FORMATS = /-----BEGIN [A-Z ]*PRIVATE KEY-----[^'"`]*|\bsb_secret_[\w-]{10,}|\bsk[-_](?:live_|proj-|ant-|or-)?[A-Za-z0-9_-]{20,}|\bgh[pousr]_[A-Za-z0-9]{20,}|\bxnd_(?:production|development)_\w{20,}|\b(?:SB-)?Mid-server-[\w-]{10,}|\b\d{8,10}:AA[\w-]{30,}|\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{10,}/g;
const SECRET_NAMED = /\b\w*(?:api_?key|apikey|server_?key|service_?key|secret_?key|client_?secret|access_?token|auth_?token|bot_?token|fonnte\w*|wa_?token|private_?key|pepper)["']?\s*[:=]\s*(["'`])([^"'`\s]{12,})\1/gi;
const PLACEHOLDER = /^(?:your|isi|ganti|tempel|masukkan|contoh|example|sample|dummy|demo|test|placeholder|xxx|\[|<|https?:)|^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+$|^[a-z]+(?:[_.-][a-z]+)*$/i;

/** Nilai rahasia yang tertulis di kode. `server`: Kode.gs, tempat kunci Google API juga rahasia. */
function findSecrets(text, server = true) {
  const code = String(text || '');
  const found = [...code.matchAll(SECRET_FORMATS)].map(m => m[0]).filter(v => !v.startsWith('eyJ') || jwtRole(v) === 'service_role');
  if (server) {
    found.push(...(code.match(/\bAIza[\w-]{35}/g) || []));
    for (const m of code.matchAll(SECRET_NAMED)) if (!PLACEHOLDER.test(m[2]) && !/^sb_publishable_/.test(m[2])) found.push(m[2]);
  }
  return [...new Set(found)];
}

/** Teks yang akan ditulis ke chat AI, tanpa kunci rahasia. */
function maskSecrets(text, server = true) {
  return findSecrets(text, server).reduce((t, v) => t.replaceAll(v, 'DISAMARKAN'), String(text || ''));
}

// ── Cek keamanan ─────────────────────────────────────────────────────────────
// Dipakai di prompt perbaikan dan di prompt pembuatan kode, supaya aturannya sama.
const SAFETY = {
  login: {
    title: 'Login',
    tell: 'Alamat aplikasi bisa dibuka siapa saja. Tanpa login, siapa pun yang punya alamatnya bisa mengubah data.',
    fix: 'Tambahkan login untuk semua aksi yang melihat data pribadi, menambah, mengubah, atau menghapus data. Halaman untuk umum tetap tanpa login.',
  },
  hash: {
    title: 'Password diacak (hash)',
    tell: 'Password diacak satu arah sebelum disimpan. Orang yang membuka Google Sheets-mu tidak bisa langsung membacanya.',
    fix: 'Simpan password atau PIN sebagai hash SHA-256 berulang (HMAC, minimal 300 putaran) dengan Utilities, bukan teks asli. Bandingkan hash dengan fungsi waktu-konstan.',
  },
  salt: {
    title: 'Bumbu acak (salt)',
    tell: 'Setiap orang punya bumbu acak sendiri sebelum password-nya diacak. Dua orang dengan password sama tetap punya hasil berbeda.',
    fix: 'Buat salt acak berbeda untuk setiap pengguna dengan Utilities.getUuid(), lalu simpan di kolom sendiri.',
  },
  sesi: {
    title: 'Token sesi',
    tell: 'Setelah login, pengguna mendapat tanda masuk seperti gelang tiket. Tanda ini acak dan punya masa berlaku, jadi password tidak dikirim terus.',
    fix: 'Setelah login, buat token sesi acak dari dua Utilities.getUuid(), bukan Math.random(). Simpan hash tokennya di server dengan masa berlaku, dan hapus saat logout.',
  },
  batas: {
    title: 'Batas salah login',
    tell: 'Salah password berkali-kali membuat akun dikunci sebentar. Orang jahat tidak bisa menebak terus.',
    fix: 'Kunci login 15 menit setelah 5 kali salah untuk akun yang sama. Pesannya selalu sama: "Username atau password salah".',
  },
  akses: {
    title: 'Hak akses',
    tell: 'Server memeriksa siapa yang meminta. Kasir tidak bisa memakai menu pemilik walau tombolnya dipaksa muncul.',
    fix: 'Di server, periksa token dan peran pengguna di setiap aksi. Jangan percaya peran, harga, atau total yang dikirim browser.',
  },
  pintu: {
    title: 'Fungsi terkunci',
    tell: 'Di Apps Script, fungsi tanpa garis bawah di akhir namanya bisa dipanggil pengunjung lewat alat browser, walau tidak ada tombolnya.',
    fix: 'Semua fungsi selain doGet, onOpen, fungsi trigger, dan fungsi yang dipanggil Index.html diberi akhiran _. Fungsi yang dijalankan dari editor atau menu (setup, seed, reset, backup, pemasang trigger) tetap tanpa _, tetapi baris pertamanya memanggil hanyaPemilik_(), yang melempar error bila Session.getActiveUser().getEmail() kosong atau berbeda dari Session.getEffectiveUser().getEmail(). Fungsi yang dijalankan trigger tidak memakai hanyaPemilik_() dan harus aman bila terpanggil berulang.',
  },
  rahasia: {
    title: 'Kunci rahasia tersembunyi',
    tell: 'Kunci layanan seperti WhatsApp atau pembayaran disimpan di Properti Skrip, bukan ditulis di kode.',
    fix: 'Baca semua kunci layanan dari PropertiesService.getScriptProperties(). Jangan menulisnya di Kode.gs atau Index.html. Sebutkan nama propertinya supaya saya bisa mengisinya di Setelan Proyek, Properti Skrip.',
  },
  isian: {
    title: 'Isian aman',
    tell: 'Ketikan pengguna selalu dianggap teks. Tidak bisa berubah jadi rumus di Google Sheets atau kode di halaman.',
    fix: 'Sebelum menulis teks pengguna ke Google Sheets, beri awalan \' bila diawali =, +, -, atau @. Di Index.html, tampilkan data dengan textContent atau fungsi escapeHtml.',
  },
  antre: {
    title: 'Anti tabrakan',
    tell: 'Dua orang yang menyimpan bersamaan diproses bergantian, jadi stok atau nomor nota tidak kacau.',
    fix: 'Bungkus semua penulisan data dengan LockService.getScriptLock(), dan lepas kuncinya di finally.',
  },
  awal: {
    title: 'Password bawaan',
    tell: 'Password yang mudah ditebak tertulis di kode. Ganti semua password bawaan sebelum aplikasinya dibagikan.',
    fix: 'Jangan menulis password bawaan di kode. Saat setup pertama, buat password admin acak dengan Utilities.getUuid(), tampilkan sekali di log, dan wajibkan ganti saat login pertama.',
  },
  drive: {
    title: 'File di Google Drive',
    tell: 'Ada file yang dibagikan ke siapa saja yang punya tautannya. Cocok untuk foto produk, berbahaya untuk KTP atau bukti transfer.',
    fix: 'Jangan membagikan file pribadi (KTP, bukti transfer, dokumen) dengan ANYONE_WITH_LINK. Kirim isinya lewat server setelah hak akses diperiksa.',
  },
};

const SAFE_TAGS = { bahaya: 'Perbaiki', kurang: 'Belum ketemu', cek: 'Cek lagi', ada: 'Ada', tidak: 'Tidak perlu' };
const SAFE_ORDER = Object.keys(SAFE_TAGS);

const WEAK_PASSWORD = /(["'`])(?:(?:admin|kasir|guru|user|owner|kepsek|petugas|staff?|siswa|demo|password|rahasia)@?\d{2,6}!?|123456(?:78)?)\1/i;
const RISKY_NAME = /reset|hapus|delete|clear|kosong|wipe|drop|remove|seed|restore|archive|migrat|repair|setup|password|sandi|pin(?![a-z])|admin|user|akun|export|backup|cadang|lockout|getall|semua/i;

/** Fungsi yang bisa dipanggil pengunjung dari halaman /exec, tidak dipakai tampilan, dan tidak dijaga. */
function openFunctions(code, html) {
  if (!/\bHtmlService\b/.test(code)) return []; // /exec bukan halaman, jadi google.script.run tidak tersedia
  const parts = String(code).split(/^(?=(?:async\s+)?function\s+[\w$]+\s*\()/m).map(body => ({ name: /^(?:async\s+)?function\s+([\w$]+)/.exec(body)?.[1], body })).filter(f => f.name);
  // getUi di baris pertama juga menolak pengunjung, karena hanya ada di Spreadsheet.
  const isGuard = (body) => (/getActiveUser\(\)/.test(body) && /getEffectiveUser\(\)/.test(body)) || /^[^{]*\{\s*(?:(?:var|const|let)\s+\w+\s*=\s*)?SpreadsheetApp\.getUi\(\)/.test(body);
  const guards = parts.filter(f => isGuard(f.body)).map(f => f.name);
  const guarded = (body) => isGuard(body) || guards.some(g => new RegExp(`\\b${g.replace(/\$/g, '\\$')}\\s*\\(`).test(body.slice(body.indexOf('{'))));
  const used = new Set([...calledServerFunctions(code, html), 'doGet', 'doPost', 'onOpen', 'onEdit', 'onInstall', 'include']);
  const trigger = (n) => new RegExp(`newTrigger\\(\\s*["'\`]${n.replace(/\$/g, '\\$')}["'\`]`).test(code);
  return parts.filter(f => !f.name.endsWith('_') && !used.has(f.name) && RISKY_NAME.test(f.name) && !trigger(f.name) && !guarded(f.body)).map(f => f.name);
}

/** Membaca pola, jadi "ada" bukan jaminan dan "kurang" bisa berarti tertulis dengan cara lain. */
function checkSafety(kodeGs, indexHtml) {
  const raw = stripSupabaseBlock(kodeGs);
  const code = stripComments(raw);
  const html = String(indexHtml || '');
  const has = (re, t = code) => re.test(t);
  const out = [];
  const add = (id, state, note = '') => out.push({ id, state, note, ...SAFETY[id] });
  const list = (a) => (a.length > 4 ? `${a.slice(0, 4).join(', ')}, dan ${a.length - 4} lainnya` : a.join(', '));

  const writes = has(/\.(?:setValues?|appendRow|deleteRows?|clearContents?)\s*\(|\bsb(?:Tambah|Ubah|Hapus|Sekaligus)_\s*\(/);
  const password = has(/type\s*[=:]+\s*["']password["']/i, html) || (has(/login|masuk/i) && has(/\b(?:\w*passw|sandi|pin(?:Hash|_hash)?\b)/i));
  const google = !password && has(/getActiveUser\(\)/);
  const login = password || google || (has(/login|otp/i) && has(/(?:token|sesi|session)\w*\s*[:=][^;\n]*getUuid/i)); // termasuk kode OTP

  // Login dan password
  if (login) add('login', 'ada');
  else if (writes) add('login', 'kurang');
  else add('login', 'tidak', 'Aplikasi ini hanya menampilkan data.');

  const hashed = has(/computeDigest\s*\(|computeHmacSha256Signature\s*\(/) && has(/(?:pass\w*|sandi|pin|cred\w*|kunci)_?hash|hash\w*(?:pass|sandi|pin|cred|secret|kunci)|hash\w*\s*\([^)\n]*(?:pass|sandi|pin|secret)/i);
  const weakHash = hashed && !has(/SHA_(?:256|384|512)|computeHmacSha256Signature/);
  if (!password) for (const id of ['hash', 'salt', 'batas']) add(id, 'tidak', google ? 'Login memakai akun Google.' : 'Tidak ada password di aplikasi ini.');
  else {
    add('hash', weakHash ? 'bahaya' : hashed ? 'ada' : 'kurang', weakHash ? 'Masih memakai MD5 atau SHA-1 yang sudah mudah ditebak.' : '');
    const perUser = has(/(?:pass\w*|pin|sandi|user|new|random)_?salt|["']salt["']|\bsalt\s*[:=]\s*[^;\n]*(?:uuid|random|salt\w*\()/i);
    add('salt', hashed && perUser ? 'ada' : 'kurang', hashed && !perUser && has(/salt/i) ? 'Salt-nya terlihat sama untuk semua orang.' : '');
    add('batas', has(/(?:login|pin|pass|auth)\w*[-_:.]*(?:fail|gagal|attempt|percobaan)|(?:fail|gagal)\w*[-_:]?(?:login|count|attempt)|\b(?:attempt|percobaan|gagal|fails?)\w*\s*>=?\s*\w|max\w*(?:fail|attempt|gagal|percobaan)|maks\w*gagal|lock(?:ed)?_?(?:until|out)|rate_?limit/i) ? 'ada' : 'kurang');
  }

  if (google) add('sesi', 'tidak', 'Login memakai akun Google.');
  else if (!login) add('sesi', 'tidak', 'Tidak ada login di aplikasi ini.');
  else {
    const guess = has(/(?:token|sesi|session)\w*\s*[:=](?![^;\n]*getUuid)[^;\n]*Math\.random/i);
    const random = has(/token|sesi|session/i) && has(/getUuid\s*\(|random\w*\s*\(/i);
    const ends = has(/expir|kedaluwarsa|kadaluarsa|masa_?berlaku|(?:sess|sesi|token)[^;\n]*\.put\(|\.put\([^;\n]*(?:sess|sesi|token)/i);
    add('sesi', guess ? 'bahaya' : random && ends ? 'ada' : 'kurang', guess ? 'Tokennya dibuat dengan Math.random, jadi bisa ditebak.' : random && !ends ? 'Masa berlakunya belum ketemu.' : '');
  }
  if (!login) add('akses', 'tidak', 'Tidak ada login di aplikasi ini.');
  else add('akses', has(/\.(?:role|peran|level|hak)\b\s*[!=]==?|(?:indexOf|includes)\([^)\n]*(?:role|peran)|(?:require|check|cek|wajib|assert|has|punya|can)_?(?:role|peran|perm|izin|hak|akses|admin|auth|user|session|sesi|login)|PERMISSIONS?\b|\bauth_\s*\(|\bget\([^)\n]*token/i) ? 'ada' : 'kurang');

  // Khusus Apps Script
  const open = openFunctions(code, html);
  add('pintu', open.length ? 'bahaya' : has(/\bHtmlService\b/) ? 'ada' : 'tidak', open.length ? `Bisa dipanggil siapa saja: ${list(open)}.` : '');
  const inKode = findSecrets(code).length;
  const inHtml = findSecrets(html, false).length;
  add('rahasia', inKode || inHtml ? 'bahaya' : 'ada', inHtml ? 'Ada kunci rahasia di Index.html yang bisa dibaca semua pengunjung. Ganti kuncinya di layanan asalnya.' : inKode ? 'Ada kunci rahasia yang tertulis di Kode.gs.' : 'Tidak ada kunci rahasia yang tertulis di kode.');

  const usesSheets = has(/\b(?:setValues?|appendRow)\s*\(/);
  const formula = !usesSheets || has(/\^\s*\\?s?\*?\[[^\]\n]*=[^\]\n]*\]|["'`]=\+-@|\[\s*["']=["']\s*,\s*["']\+["']|setNumberFormats?\(\s*["'`]@|"'"\s*\+|`'\$\{/);
  const rawHtml = has(/innerHTML|insertAdjacentHTML|\.html\(/, html);
  const safeHtml = !rawHtml || has(/&lt;|&#0?39;|DOMPurify|createTextNode/, html + code);
  add('isian', formula && safeHtml ? 'ada' : 'kurang', [!formula && 'Penjaga rumus Google Sheets belum ketemu.', !safeHtml && 'Penjaga tampilan di Index.html belum ketemu.'].filter(Boolean).join(' '));
  add('antre', !writes ? 'tidak' : has(/\bLockService\b/) ? 'ada' : 'kurang', writes ? '' : 'Aplikasi ini hanya menampilkan data.');

  if (password && has(WEAK_PASSWORD)) add('awal', 'cek');
  if (has(/DriveApp\.Access\.ANYONE/)) add('drive', 'cek');
  return out.sort((a, b) => SAFE_ORDER.indexOf(a.state) - SAFE_ORDER.indexOf(b.state));
}

const safetyGaps = (rows) => rows.filter(r => ['bahaya', 'kurang', 'cek'].includes(r.state));

/** Aturan untuk kode baru. */
const SAFE_BUILD = `KEAMANAN (wajib di Kode.gs, kecuali bagian login bila aplikasinya memang tanpa login)\n${['hash', 'salt', 'sesi', 'batas', 'akses', 'pintu', 'rahasia', 'isian', 'antre', 'drive'].map(id => `- ${SAFETY[id].fix}`).join('\n')}`;

/** Hanya bagian yang kurang. `database`: aplikasi yang datanya sudah pindah ke Supabase lewat Database.gs. */
function safetyPrompt(name, gaps, { database = false, hybrid = false } = {}) {
  return [
    `Perkuat keamanan aplikasi Google Apps Script "${name || 'saya'}". Saya lampirkan Kode.gs dan Index.html${database ? ', serta Database.gs yang menghubungkannya ke Supabase' : ''}.`,
    `Periksa bagian ini. Kalau ternyata sudah ada dengan cara lain, biarkan.\n${gaps.map((g, i) => `${i + 1}. ${g.title}: ${g.fix}${g.note ? ` Temuan: ${g.note}` : ''}`).join('\n')}`,
    `ATURAN
- Pertahankan semua fitur, tampilan, nama fungsi yang dipanggil Index.html, dan data yang sudah ada.
- Akun lama harus tetap bisa masuk. Password lama yang belum sesuai diubah ke bentuk baru saat pemiliknya berhasil login.
- setupDatabase() menambah kolom yang kurang tanpa menghapus data, dan aman dijalankan ulang.
- Tulisan DISAMARKAN adalah kunci yang saya sembunyikan. Ganti dengan pembacaan dari Properti Skrip.${hybrid ? '\n- Jangan menulis doPost. Penghubungnya ditambahkan otomatis oleh Santri Skills.' : ''}${database ? '\n- Bila kolom atau fungsi data berubah, kirim juga Database.gs utuh dengan baris penutup yang sama.' : ''}
- Kirim Kode.gs dan Index.html utuh sebagai file unduhan, tanpa bagian yang dipotong. Setelah itu, jelaskan yang berubah dalam maksimal 5 kalimat sederhana.`,
  ].join('\n\n');
}

// ── Arti pesan error ─────────────────────────────────────────────────────────
const NEW_VERSION = 'Klik Terapkan, Kelola deployment, ikon pensil, pilih Versi baru, lalu Terapkan.';

// Yang pertama cocok dipakai. `kode`: perbaikannya ada di kode, jadi AI perlu melihat filenya.
const ERRORS = [
  { re: /belum memverifikasi|hasn.?t verified|isn.?t verified|tidak diverifikasi|peringatan google/i, title: 'Peringatan ini wajar untuk aplikasi buatan sendiri', steps: ['Pastikan akun yang tampil adalah akunmu.', 'Klik Lanjutan (Advanced).', 'Klik Buka nama proyekmu (tidak aman), lalu Izinkan.'] },
  { re: /app is blocked|aplikasi ini diblokir|admin_policy_enforced|not permitted by your admin|disabled.*administrator|domain policy/i, title: 'Akun ini membatasi aplikasi buatan sendiri', steps: ['Biasanya terjadi di akun sekolah, kantor, atau akun dengan Perlindungan Lanjutan.', 'Coba pakai akun Gmail pribadi, atau minta admin mengizinkannya.'] },
  { re: /unable to open the file|tidak dapat membuka file|tidak bisa membuka file/i, title: 'Browser sedang memakai beberapa akun Google', steps: ['Buka alamat aplikasinya di jendela Samaran (Ctrl+Shift+N).', 'Kalau di sana lancar, keluar dari akun Google lain di browser utama.', `Kalau tetap gagal, terapkan ulang. ${NEW_VERSION}`] },
  { re: /script function not found|fungsi skrip tidak ditemukan|doGet.*(?:not found|tidak ditemukan)/i, title: 'Kode.gs belum lengkap di versi yang tayang', steps: ['Buka Apps Script, pastikan isi Kode.gs sudah ditempel semua, lalu tekan Ctrl+S.', NEW_VERSION] },
  { re: /no html file named|tidak ada file html|html file.*not found/i, title: 'Nama file tampilannya belum cocok', steps: ['Di Apps Script, nama filenya harus persis seperti di pesan error, biasanya Index. Jangan tulis .html.', 'Huruf besar dan kecil berpengaruh.', NEW_VERSION] },
  { re: /already been declared|sudah dideklarasikan/i, title: 'Ada kode yang tertempel dua kali', steps: ['Lihat daftar file di kiri Apps Script. Hapus file .gs lama atau salinannya.', 'Buka Kode.gs, hapus semua isinya, tempel sekali, lalu tekan Ctrl+S.'] },
  { re: /getActiveSpreadsheet|null \(reading ['"]getSheet/i, title: 'Skripnya belum menempel ke Spreadsheet', steps: ['Buka Google Spreadsheet aplikasimu, klik Ekstensi, lalu Apps Script.', 'Tempel kodenya di proyek yang terbuka dari sana, bukan dari script.google.com.'] },
  { re: /null \(reading ['"](?:get|append|insert|set|clear|delete)/i, title: 'Sheet yang dicari belum ada', steps: ['Di Apps Script, pilih fungsi setupDatabase, lalu klik Jalankan.', 'Jangan mengganti nama sheet yang dibuat aplikasi.'], kode: true },
  { re: /undefined \(reading ['"](?:parameters?|postData|contextPath|queryString)/i, title: 'Fungsi ini bukan untuk dijalankan dari editor', steps: ['doGet dan doPost jalan sendiri saat alamat aplikasi dibuka.', 'Pilih fungsi setupDatabase kalau ingin menyiapkan aplikasinya.'] },
  { re: /cannot call .*getUi|getUi\(\) from this context|tidak dapat memanggil .*getUi/i, title: 'Fungsi ini hanya jalan dari Spreadsheet', steps: ['Buka Spreadsheet-nya, lalu jalankan dari menu di sana.'], kode: true },
  { re: /too many times|terlalu sering|terlalu banyak kali|quota|kuota/i, title: 'Jatah harian Google sudah habis', steps: ['Tunggu paling lama 24 jam. Jatahnya terisi lagi sendiri.', 'Yang sering habis adalah kirim email dan panggilan ke layanan luar.'] },
  { re: /maximum execution time|waktu eksekusi maksimum|batas waktu eksekusi/i, title: 'Prosesnya lebih lama dari 6 menit', steps: ['Coba dengan data yang lebih sedikit, misalnya satu bulan saja.', 'Kalau datanya memang banyak, minta AI membaginya jadi beberapa tahap.'], kode: true },
  { re: /simultaneous|serentak|lock(?:ing)? (?:timeout|timed out)|timed out.*lock|sedang sibuk/i, title: 'Terlalu banyak yang memakai bersamaan', steps: ['Tunggu beberapa detik, lalu coba lagi.', 'Sering terjadi? Buka "Seberapa kuat aplikasiku sekarang?" untuk melihat batasnya.'] },
  { re: /authorization is required|do not have permission to call|diperlukan otorisasi|otorisasi diperlukan|memerlukan izin|tidak memiliki izin|izin yang diperlukan|specified permissions are not sufficient/i, title: 'Aplikasinya belum diberi izin', steps: ['Di Apps Script, pilih fungsi setupDatabase, klik Jalankan, lalu izinkan semuanya.', NEW_VERSION] },
  { re: /you need access|need permission|memerlukan akses|butuh akses|request access|minta akses|access denied|akses ditolak/i, title: 'Aksesnya belum dibuka untuk semua orang', steps: ['Di Apps Script, klik Terapkan, Kelola deployment, lalu ikon pensil.', 'Jalankan sebagai: Saya. Yang memiliki akses: Siapa saja. Pilih Versi baru, lalu Terapkan.', 'Bagikan alamat yang berakhiran /exec, bukan /dev.'] },
  { re: /google is not defined/i, title: 'Index.html dibuka langsung dari komputer', steps: ['Buka aplikasinya lewat alamat /exec atau alamat situsnya.'] },
  { re: /refused to connect|menolak (?:untuk )?(?:ter)?(?:hubung|sambung)|x-frame-options/i, title: 'Halaman ini tidak boleh ditampilkan di dalam halaman lain', steps: ['Buka alamat aplikasinya langsung di tab baru.', 'Kalau terjadi di dalam aplikasi, coba jendela Samaran (Ctrl+Shift+N).'], kode: true },
  { re: /unexpected token ['"]?<|is not valid json|failed to fetch|networkerror|cors|err_failed/i, title: 'Tampilan tidak bisa menghubungi Apps Script', steps: ['Pastikan internet menyala, lalu muat ulang.', `Pastikan akses deployment-nya Siapa saja. ${NEW_VERSION}`, 'Kalau alamat /exec berubah, unduh dan unggah lagi paket tampilannya.'] },
  { re: /SQL dari Santri Skills belum|PGRST202/i, title: 'Databasenya belum disiapkan', steps: ['Ulangi langkah Siapkan databasenya, klik Run di Supabase, lalu tunggu tulisan Success.'] },
  { re: /Supabase sedang tidak bisa|project.*paused|di-pause/i, title: 'Proyek Supabase sedang tidur', steps: ['Buka dashboard Supabase, pilih proyeknya, lalu klik Restore atau Resume project.', 'Tunggu beberapa menit, lalu coba lagi.'] },
  { re: /Firebase menolak sinyal/i, title: 'Pengaman Firebase belum dipasang', steps: ['Ulangi langkah Pasang pengamannya, lalu klik Publish di tab Rules.'] },
  { re: /syntaxerror|syntax error|kesalahan sintaks|unexpected (?:token|end|identifier)|missing \)|invalid or unexpected/i, title: 'Kodenya terpotong atau salah tempel', steps: ['Hapus semua isi file itu, lalu salin ulang dari Santri Skills dan tempel sekali.', 'Pastikan Kode.gs ditempel di file Skrip dan Index.html di file HTML.', 'Masih muncul? Kodenya mungkin terpotong dari AI. Minta diperbaiki lewat tombol di bawah.'], kode: true },
  { re: /server error|kesalahan server|server not available|error occurred, please try again|terjadi error.*coba lagi/i, title: 'Server Google sedang bermasalah', steps: ['Tunggu beberapa menit, lalu coba lagi.', 'Kalau tetap muncul, buka Eksekusi di kiri Apps Script dan salin pesan error yang lebih lengkap ke sini.'], kode: true },
  { re: /perubahan.*(?:tidak|belum)|(?:tidak|belum) berubah|masih (?:versi|yang) lama/i, title: 'Yang tayang masih versi lama', steps: [NEW_VERSION, 'Muat ulang aplikasinya dengan Ctrl+Shift+R.', 'Kalau tampilannya ada di Cloudflare, Vercel, Netlify, atau GitHub, unggah juga paket barunya.'] },
  { re: /layar (?:putih|kosong|blank)|halaman (?:putih|kosong)|white ?screen|blank/i, title: 'Tampilannya berhenti sebelum selesai dimuat', steps: ['Di halaman aplikasinya, tekan F12 dan buka Console.', 'Salin tulisan merah yang pertama, lalu tempel di sini.'], kode: true },
  { re: /(?:tidak|gak|ga|nggak) bisa (?:login|masuk)|login gagal|password salah/i, title: 'Akun belum ada, atau sedang dikunci', steps: ['Pastikan fungsi setupDatabase sudah dijalankan. Akun awal biasanya tertulis di Log eksekusi.', 'Salah berkali-kali? Tunggu 15 menit, lalu coba lagi.'], kode: true },
  { re: /is not defined|is not a function|cannot read propert|cannot set propert|typeerror|referenceerror|rangeerror|exception:/i, title: 'Ada bagian kode yang salah', steps: ['Ini perlu diperbaiki di kodenya. Klik tombol di bawah supaya AI memperbaikinya.'], kode: true },
];

const COMMON_TROUBLES = ['Layar putih', 'Perubahan tidak muncul', 'Tidak bisa login', 'Peringatan Google'];

const explainError = (text) => ERRORS.find(e => e.re.test(String(text || ''))) || null;

/** Beberapa baris kode di sekitar nomor baris yang disebut pesan error, atau ''. */
function errorLines(text, kode) {
  const m = /(?:kode|code)(?:\.gs)?["']?\s*(?::|,?\s*(?:baris|line)\s*)(\d+)|(?:baris|line)\s*(\d+),?\s*(?:file|berkas)\s*["']?(?:kode|code)/i.exec(String(text || ''));
  const at = Number(m?.[1] || m?.[2]);
  const lines = maskSecrets(stripSupabaseBlock(kode)).split(/\r?\n/);
  if (!at || at > lines.length) return '';
  const from = Math.max(0, at - 9);
  return lines.slice(from, at + 8).map((l, i) => `${from + i + 1}: ${l}`).join('\n');
}

function errorPrompt({ name, text, scene = null, ai = '', kode = '', attached = false }) {
  const fill = (t) => String(t || '').replaceAll('{ai}', ai);
  const near = errorLines(text, kode);
  const hidden = findSecrets(stripSupabaseBlock(kode)).length > 0;
  return [
    `Saya pemula. Ada masalah di aplikasi Google Apps Script "${name || 'saya'}":\n${maskSecrets(String(text || '').trim().slice(0, 3000)) || '(tulis masalahmu atau lampirkan screenshot)'}`,
    scene && `Saya sedang di langkah "${fill(scene.title)}". Petunjuknya: ${fill(scene.text)}`,
    near && `Kode di sekitar baris itu:\n${near}`,
    attached && `Kode.gs dan Index.html saya lampirkan.${hidden ? ' Tulisan DISAMARKAN adalah kunci yang saya sembunyikan, jadi bukan penyebabnya. Kalau Kode.gs kamu ubah, baca kunci itu dari Properti Skrip dan beri tahu saya cara mengisinya.' : ''}`,
    `Jelaskan penyebabnya dalam satu kalimat sederhana, lalu bantu saya satu langkah kecil setiap kali dan sebutkan tombol yang harus diklik. ${attached ? 'Kalau kodenya harus diubah, perbaiki penyebabnya saja dan kirim file itu utuh sebagai file unduhan. ' : ''}Jangan meminta password atau kunci rahasia.`,
  ].filter(Boolean).join('\n\n');
}

if (typeof module !== 'undefined') {
  module.exports = { SAFETY, SAFE_TAGS, SAFE_BUILD, ERRORS, COMMON_TROUBLES, findSecrets, maskSecrets, openFunctions, checkSafety, safetyGaps, safetyPrompt, explainError, errorLines, errorPrompt };
  Object.assign(globalThis, module.exports);
}
