// extension/app-upgrade.js — Gerbang lanjutan: membaca aplikasi GAS yang sudah jadi, memilih tujuan, dan
// membuat file jalur HP (PWA) tanpa AI. Urutan scene ada di UPGRADE_SCENES; tampilannya di upgrade-panel.js.
'use strict';

if (typeof module !== 'undefined') require('./stack-kit.js');

const GATES = {
  hp: { title: 'Dipasang di HP', tech: 'Cloudflare, Vercel, Netlify, atau GitHub', name: 'Gerbang HP' },
  sb: { title: 'Data banyak, mulai lambat', tech: 'Supabase', name: 'Gerbang Supabase' },
  live: { title: 'Semua layar berubah langsung', tech: 'Firebase', name: 'Gerbang Firebase' },
  ramai: { title: 'Pengunjung makin ramai', tech: 'Cloudflare', name: 'Gerbang Cloudflare' },
};

const UPDATE_DEPLOY = 'Klik Terapkan, Kelola deployment, lalu ikon pensil. Di Versi pilih Versi baru, lalu klik Terapkan.';

// Urutan dalam satu jalur = urutan di sini. `done`: tugas selesai bila data[done] terisi. `confirm`: hanya member yang tahu hasilnya,
// jadi Lanjut tidak pernah hijau lebih dulu. `nav: false`: pilihan di scene menggantikan Lanjut.
const UPGRADE_SCENES = [
  { id: 'up-apps', track: 'koleksi', art: 'door', nav: false, title: 'Aplikasi mana yang mau naik level?', text: 'Semua aplikasimu tersimpan di sini beserta progres gerbangnya.' },

  { id: 'up-app', track: 'masuk', art: 'door', title: 'Bawa aplikasimu masuk', text: 'Tulis nama aplikasinya, lalu tempel alamat yang berakhiran /exec.' },
  { id: 'up-files', track: 'masuk', art: 'files', title: 'Masukkan Kode.gs dan Index.html', text: 'Pakai versi terakhir yang sekarang ada di Apps Script.' },
  { id: 'up-read', track: 'masuk', art: 'scan', next: 'Pilih gerbang', title: 'Aplikasimu sudah terbaca', text: 'Ini yang ditemukan di dalamnya.' },
  { id: 'up-choose', track: 'masuk', art: 'gates', nav: false, title: 'Apa yang ingin kamu perbaiki?', text: 'Pilih satu. Gerbang lain bisa dimasuki nanti.' },

  { id: 'up-skala', track: 'info', art: 'stack', next: 'Pilih gerbang', title: 'Seberapa kuat aplikasimu?', text: 'Angka ini untuk paket gratis. Kuotanya bisa berubah sewaktu-waktu.' },

  { id: 'up-aman', track: 'aman', art: 'shield', stage: 'build', next: 'Pilih gerbang', title: 'Aplikasimu sudah aman?', text: 'Kodenya dicek di komputermu sendiri. Klik satu baris untuk melihat artinya.' },

  // Memasang kode baru ke aplikasi yang sudah online. Scene yang tidak perlu dilewati oleh pathOf.
  { id: 'pb-files', track: 'pb', art: 'files', stage: 'build', done: 'pbNew', title: 'Masukkan kode barunya', text: 'Pakai Kode.gs dan Index.html terbaru dari {ai}. Aplikasi yang sekarang tetap jalan.' },
  { id: 'pb-kode', track: 'pb', art: 'code', done: 'pbKode', next: 'Sudah disimpan', title: 'Ganti isi Kode.gs', text: 'Di Apps Script, buka Kode.gs, hapus semua isinya, tempel yang baru, lalu tekan Ctrl+S.' },
  { id: 'pb-bridge', track: 'pb', art: 'gas-add', done: 'pbBridge', next: 'Sudah disimpan', title: 'Ganti isi Jembatan', text: 'Buka file Jembatan, hapus semua isinya, tempel yang baru, lalu tekan Ctrl+S.' },
  { id: 'pb-index', track: 'pb', art: 'code', done: 'pbIndex', next: 'Sudah disimpan', title: 'Ganti isi Index.html', text: 'Buka Index.html, hapus semua isinya, tempel yang baru, lalu tekan Ctrl+S.' },
  { id: 'pb-run', track: 'pb', art: 'gas-run', confirm: true, next: 'Sudah dijalankan', title: 'Siapkan perubahannya', text: 'Pilih fungsi di bawah ini, klik Jalankan, dan beri izin bila diminta. Jangan dilewati, supaya pengunjung tidak melihat error izin.' },
  { id: 'pb-deploy', track: 'pb', art: 'gas-deploy', confirm: true, next: 'Sudah diterapkan', title: 'Perbarui aplikasinya', text: `${UPDATE_DEPLOY} Alamatnya tetap sama.` },
  { id: 'pb-upload', track: 'pb', art: 'upload', done: 'pbZip', next: 'Sudah diunggah', title: 'Unggah tampilan barunya', text: 'Unduh paketnya, lalu unggah ke tempat yang sama. File lama akan diganti.' },
  { id: 'pb-done', track: 'pb', art: 'done', next: 'Selesai', title: 'Aplikasimu sudah diperbarui', text: 'Coba login dan simpan satu data untuk memastikan semuanya lancar.' },

  { id: 'up-q1', track: 'tanya', art: 'sheet', nav: false, title: 'Apakah datanya sudah puluhan ribu baris?', text: 'Lihat sheet yang paling panjang di Google Spreadsheet-mu.' },
  { id: 'up-q2', track: 'tanya', art: 'screens', nav: false, title: 'Perlu layar yang berubah sendiri?', text: 'Contohnya papan antrean atau pesanan dapur yang muncul tanpa dimuat ulang.' },
  { id: 'up-q3', track: 'tanya', art: 'live', nav: false, title: 'Pengunjungnya lebih dari 1.000 orang sehari?', text: 'Biasanya hanya terjadi di katalog atau halaman untuk umum.' },
  { id: 'up-saran', track: 'tanya', art: 'gates', nav: false, title: 'Saran untuk aplikasimu', text: '' },

  { id: 'hp-file', track: 'hp', art: 'gas-add', done: 'hpFile', next: 'Sudah ditempel', title: 'Tambahkan file Jembatan', text: 'Di Apps Script, klik tanda +, pilih Skrip, dan beri nama Jembatan. Hapus isinya, tempel yang baru, lalu tekan Ctrl+S.' },
  { id: 'hp-deploy', track: 'hp', art: 'gas-deploy', title: 'Perbarui aplikasinya', text: `${UPDATE_DEPLOY} Alamatnya tetap sama.` },
  { id: 'hp-host', track: 'hp', art: 'stack', nav: false, title: 'Tampilannya ditaruh di mana?', text: 'Untuk usaha, pilih Cloudflare. Data dan Kode.gs tetap di Google.' },
  { id: 'hp-repo', track: 'hp', art: 'paste', title: 'Buat tempatnya di GitHub', text: 'Klik Create repository di halaman yang terbuka, lalu salin alamat halamannya ke sini.' },
  { id: 'hp-upload', track: 'hp', art: 'upload', done: 'hpZip', next: 'Sudah diunggah', title: 'Unggah lima file ini', text: 'Unduh lalu ekstrak paketnya. Di GitHub, klik uploading an existing file, tarik kelima file, lalu klik Commit changes.' },
  { id: 'hp-pages', track: 'hp', art: 'live', title: 'Nyalakan alamatnya', text: 'Di bagian Branch, pilih main, lalu klik Save. Alamatnya siap dalam 1–3 menit dan dicek otomatis.' },
  { id: 'vc-upload', track: 'hp', art: 'upload', done: 'vcZip', next: 'Sudah Deploy', title: 'Tarik paketnya ke Vercel', text: 'Masuk ke akun Vercel dulu supaya situsnya tidak kedaluwarsa. Tarik ZIP-nya tanpa diekstrak, isi nama proyek, lalu klik Deploy.' },
  { id: 'vc-url', track: 'hp', art: 'live', title: 'Tempel alamat barunya', text: 'Vercel menampilkan alamat berakhiran .vercel.app. Salin ke sini, lalu cek alamatnya.' },
  { id: 'nl-upload', track: 'hp', art: 'upload', done: 'nlZip', next: 'Sudah tayang', title: 'Tarik foldernya ke Netlify', text: 'Masuk ke akun Netlify dulu. Ekstrak paketnya, lalu tarik foldernya ke halaman yang terbuka.' },
  { id: 'nl-url', track: 'hp', art: 'live', title: 'Tempel alamat barunya', text: 'Netlify menampilkan alamat berakhiran .netlify.app. Salin ke sini, lalu cek alamatnya.' },
  { id: 'hp-done', track: 'hp', art: 'phone', next: 'Pilih gerbang lain', title: 'Buka di HP-mu', text: 'Pindai dengan kamera HP. Di menu browser, pilih Instal aplikasi atau Tambahkan ke layar utama.' },

  { id: 'sb-backup', track: 'sb', art: 'sheet', done: 'sbCopy', next: 'Salinan sudah ada', title: 'Simpan cadangan dulu', text: 'Tempel alamat Spreadsheet aplikasimu, lalu buat salinannya. Aplikasi yang sekarang tetap jalan.' },
  { id: 'sb-project', track: 'sb', art: 'db', title: 'Buat proyek Supabase', text: 'Pilih region Southeast Asia (Singapore). Setelah jadi, salin alamat halaman proyeknya ke sini.' },
  { id: 'sb-key', track: 'sb', art: 'paste', title: 'Salin Publishable key', text: 'Di halaman API Keys, salin yang diawali sb_publishable_. Kunci ini memang boleh dibagikan.' },
  { id: 'sb-sql', track: 'sb', art: 'db', done: 'sbSql', next: 'Sudah Success', title: 'Siapkan databasenya', text: 'Klik tombol di bawah. Di halaman yang terbuka, tekan Ctrl+V, klik Run, lalu tunggu tulisan Success.' },
  { id: 'sb-skill', track: 'sb', art: 'skill', stage: 'build', skill: 'hybrid', bypass: 'hybridBypassInstall', title: 'Pasang skill Hybrid Stack', text: 'Skill Apps Script Santriverse ini menghubungkan aplikasimu ke Supabase.' },
  { id: 'sb-ai', track: 'sb', art: 'chat', stage: 'build', done: 'sbSent', title: 'Minta {ai} membuat penghubungnya', text: 'Kode.gs ikut terunduh. Lampirkan file itu di {ai}, lalu klik Kirim.' },
  { id: 'sb-file', track: 'sb', art: 'db', stage: 'build', title: 'Masukkan Database.gs', text: 'Unduh Database.gs dari {ai}, lalu masukkan ke sini. Isinya dicek dulu sebelum dipakai.' },
  { id: 'sb-kode', track: 'sb', art: 'code', done: 'sbKode', next: 'Sudah disimpan', title: 'Ganti isi Kode.gs', text: 'Di Apps Script, buka Kode.gs, hapus semua isinya, tempel yang baru, lalu tekan Ctrl+S. Pelanggan masih memakai versi lama.' },
  { id: 'sb-move', track: 'sb', art: 'gas-run', confirm: true, next: 'Semua data cocok', title: 'Pindahkan datanya', text: 'Di Apps Script, pilih fungsi pindahkanData, klik Jalankan, dan beri izin. Tunggu tulisan SEMUA DATA COCOK.' },
  { id: 'sb-test', track: 'sb', art: 'screens', confirm: true, next: 'Sudah lancar', title: 'Coba versi barunya', text: 'Klik Terapkan, Uji deployment, lalu buka alamat /dev. Coba login dan simpan data. Data percobaan akan dibuang.' },
  { id: 'sb-final', track: 'sb', art: 'gas-run', confirm: true, next: 'Sudah selesai', title: 'Pindah resmi', text: 'Minta semua orang berhenti memakai aplikasi sebentar. Jalankan fungsi pindahResmi, lalu tunggu tulisan PINDAH RESMI SELESAI.' },
  { id: 'sb-deploy', track: 'sb', art: 'gas-deploy', confirm: true, next: 'Sudah diterapkan', title: 'Nyalakan versi barunya', text: `${UPDATE_DEPLOY} Setelah ini aplikasi boleh dipakai lagi.` },
  { id: 'sb-done', track: 'sb', art: 'done', next: 'Pilih gerbang lain', title: 'Datamu sudah di Supabase', text: 'Alamat aplikasinya tetap sama. Cadangan tersimpan di Google Drive setiap Minggu.' },

  { id: 'cf-ai', track: 'ramai', art: 'chat', stage: 'build', done: 'cfSent', title: 'Cari bagian untuk umum', text: 'Kode.gs ikut terunduh. Lampirkan di {ai}, lalu klik Kirim. {ai} membalas satu baris kode.' },
  { id: 'cf-list', track: 'ramai', art: 'paste', stage: 'build', title: 'Tempel jawabannya', text: 'Salin satu baris dari {ai} ke sini. Daftar kosong juga tidak apa-apa.' },
  { id: 'cf-upload', track: 'ramai', art: 'upload', done: 'cfZip', next: 'Sudah Deploy', title: 'Tarik paketnya ke Cloudflare', text: 'Klik Create application, Get started, lalu Drag and drop your files. Isi nama, tarik ZIP-nya tanpa diekstrak, lalu klik Deploy site.' },
  { id: 'cf-url', track: 'ramai', art: 'live', title: 'Tempel alamat barunya', text: 'Cloudflare menampilkan alamat berakhiran .pages.dev. Salin ke sini, lalu cek sambungannya.' },
  { id: 'cf-done', track: 'ramai', art: 'phone', next: 'Pilih gerbang lain', title: 'Siap untuk pengunjung ramai', text: 'Bagikan alamat ini. Bisa juga dipasang di HP lewat menu browser, Instal aplikasi.' },

  { id: 'lv-db', track: 'live', art: 'db', title: 'Buat Realtime Database', text: 'Buat proyek Firebase, klik Create database, pilih Singapore dan locked mode. Lalu salin alamat https-nya ke sini.' },
  { id: 'lv-rules', track: 'live', art: 'paste', done: 'lvRules', next: 'Sudah Publish', title: 'Pasang pengamannya', text: 'Buka tab Rules di Realtime Database. Hapus isinya, tempel yang baru, lalu klik Publish.' },
  { id: 'lv-ai', track: 'live', art: 'chat', stage: 'build', done: 'lvSent', title: 'Minta {ai} membuat Live.js', text: 'Kode.gs dan Index.html ikut terunduh. Lampirkan keduanya di {ai}, lalu klik Kirim.' },
  { id: 'lv-file', track: 'live', art: 'code', stage: 'build', title: 'Masukkan Live.js', text: 'Unduh Live.js dari {ai}, lalu masukkan ke sini. Isinya dicek dulu sebelum dipakai.' },
  { id: 'lv-bridge', track: 'live', art: 'gas-add', done: 'lvBridge', next: 'Sudah disimpan', title: 'Perbarui kode di Apps Script', text: 'Buka file yang disebut di bawah, hapus semua isinya, tempel yang baru, lalu tekan Ctrl+S.' },
  { id: 'lv-run', track: 'live', art: 'gas-run', confirm: true, next: 'Live aktif', title: 'Coba sinyalnya', text: 'Di Apps Script, pilih fungsi nyalakanLive, klik Jalankan, dan beri izin. Tunggu tulisan LIVE AKTIF.' },
  { id: 'lv-deploy', track: 'live', art: 'gas-deploy', confirm: true, next: 'Sudah diterapkan', title: 'Perbarui aplikasinya', text: `${UPDATE_DEPLOY} Alamatnya tetap sama.` },
  { id: 'lv-upload', track: 'live', art: 'upload', done: 'lvZip', next: 'Sudah diunggah', title: 'Unggah tampilan barunya', text: 'Unduh paketnya, lalu unggah ke tempat yang sama. File lama akan diganti.' },
  { id: 'lv-done', track: 'live', art: 'screens', next: 'Pilih gerbang lain', title: 'Layarnya berubah sendiri', text: 'Buka aplikasi di HP dan komputer. Ubah data di salah satunya, lalu lihat yang lain ikut berubah.' },

  // Aplikasi yang hybrid sejak awal.
  { id: 'nw-sheet', track: 'baru', art: 'sheet', done: 'nwOpen', title: 'Buat Google Spreadsheet', text: 'Spreadsheet ini menjadi tempat data. Setelah terbuka, klik Ekstensi, lalu Apps Script.' },
  { id: 'nw-script', track: 'baru', art: 'code', done: 'nwOpen', title: 'Buat proyek Apps Script', text: 'Proyek kosong terbuka di tab baru. Di sinilah server aplikasimu berjalan.' },
  { id: 'nw-kode', track: 'baru', art: 'code', done: 'nwKode', next: 'Sudah disimpan', title: 'Tempel Kode.gs', text: 'Hapus isi Kode.gs, tempel yang baru, lalu tekan Ctrl+S. Semua penghubung sudah ada di dalamnya.' },
  { id: 'nw-run', track: 'baru', art: 'gas-run', confirm: true, next: 'Aplikasi siap', title: 'Siapkan aplikasinya', text: 'Pilih fungsi siapkanAplikasi, klik Jalankan, dan beri izin. Tunggu tulisan APLIKASI SIAP.' },
  { id: 'nw-deploy', track: 'baru', art: 'live', confirm: true, next: 'Sudah diterapkan', title: 'Nyalakan servernya', text: 'Klik Terapkan, Deployment baru, ikon roda gigi, lalu Aplikasi web. Pilih akses Siapa saja, klik Terapkan, dan salin URL-nya.' },
  { id: 'nw-url', track: 'baru', art: 'paste', title: 'Tempel alamat servernya', text: 'Alamatnya berakhiran /exec. Sambungannya dicek sebelum lanjut.' },
];

const LAST_SCENE = { hp: 'hp-done', sb: 'sb-done', live: 'lv-done', ramai: 'cf-done' };

const SITE_STEPS = { cloudflare: ['cf-upload', 'cf-url'], vercel: ['vc-upload', 'vc-url'], netlify: ['nl-upload', 'nl-url'], github: ['hp-repo', 'hp-upload', 'hp-pages'] };

/** Tempat tampilan (kunci FRONTS) yang dituju jalur ini. */
function frontOf(app, track) {
  const d = app?.data || {};
  if (track === 'ramai') return 'cloudflare';
  return (track === 'baru' ? d.front || parseStack(d.method)?.front : d.hpFront) || 'cloudflare';
}

/** Dipanggil saat scene terakhir sebuah jalur terbuka. */
function finishTrack(app, track) {
  const d = app.data;
  if (track === 'hp' || track === 'baru' || (track === 'ramai' && !d.ramaiDone)) {
    d.front = d.hpFront = frontOf(app, track);
    d.sites = { ...d.sites, [d.front]: true };
    d.hpDone = true;
  }
  for (const t of [track, ...(track === 'baru' ? methodParts(d.method) : [])]) d[`${t}Done`] = true;
}

/** Rakitan aplikasi saat ini, untuk label dan skalabilitas. */
const appStack = (app) => ({ front: app?.data?.front || '', db: gateDone(app, 'sb') || parseStack(app?.data?.method)?.db === 'supabase' ? 'supabase' : 'sheets', live: gateDone(app, 'live') });

/** Urutan scene satu jalur untuk aplikasi ini. `baru` disusun dari rakitan yang dipilih. */
function pathOf(app, track) {
  const d = app?.data || {};
  const ids = (t) => UPGRADE_SCENES.filter(s => s.track === t).map(s => s.id);
  const bridge = d.method || d.hpDone ? [] : ['hp-file', 'hp-deploy'];
  const site = SITE_STEPS[frontOf(app, track)];
  if (track === 'hp') return [...bridge, 'hp-host', ...site, 'hp-done'];
  if (track === 'pb') {
    const skip = { 'pb-bridge': d.method || !d.hpDone, 'pb-index': d.method, 'pb-upload': !Object.values(d.sites || {}).some(Boolean) };
    return ids('pb').filter(id => !skip[id]);
  }
  if (track === 'ramai') return [...bridge, ...ids('ramai')];
  if (track !== 'baru') return ids(track);
  const parts = methodParts(d.method);
  const sb = parts.includes('sb');
  return [
    ...(sb ? ['sb-project', 'sb-key', 'sb-sql'] : []),
    ...(parts.includes('live') ? ['lv-db', 'lv-rules'] : []),
    sb ? 'nw-script' : 'nw-sheet', 'nw-kode', 'nw-run', 'nw-deploy', 'nw-url',
    ...site, 'hp-done',
  ];
}

/** Jalur yang sedang ditempuh untuk scene ini; scene yang sama bisa dipakai beberapa jalur. */
function trackAt(app, id) {
  const now = app?.data?.track;
  return now && pathOf(app, now).includes(id) ? now : upgradeSceneById(id)?.track || '';
}

/** Fungsi yang dijalankan sekali dari editor setelah kode diperbarui. */
function setupFn(app) {
  if (app.data.method || gateDone(app, 'sb')) return 'siapkanAplikasi';
  const names = [...app.kodeGs.matchAll(/^function\s+([A-Za-z$][\w$]*)\s*\(/gm)].map(m => m[1]).filter(n => !n.endsWith('_'));
  return names.find(n => n === 'setupDatabase') || names.find(n => /^(?:setup|siapkan|init)/i.test(n)) || 'doGet';
}

const upgradeSceneById = (id) => UPGRADE_SCENES.find(s => s.id === id) || null;

/** Scene tetangga; null berarti kembali ke alur bangun aplikasi. */
function upgradeNeighbor(id, dir, hasApps = false, app = null) {
  const track = trackAt(app, id);
  const line = pathOf(app, track);
  const to = line[line.indexOf(id) + dir];
  if (to) return to;
  if (track === 'koleksi') return dir > 0 ? 'up-app' : null;
  if (track === 'baru' && dir < 0) return null;
  if (track === 'masuk') return dir > 0 ? id : hasApps ? 'up-apps' : null;
  return 'up-choose';
}

// ── Koleksi aplikasi ─────────────────────────────────────────────────────────
const APP_TEXT = ['name', 'execUrl', 'kodeGs', 'indexHtml'];

function newApp(from = {}) {
  const app = { id: String(from.id || `app-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`) };
  for (const k of APP_TEXT) app[k] = String(from[k] || '');
  app.gsCount = Number(from.gsCount) || (app.kodeGs ? 1 : 0);
  const d = app.data = from.data && typeof from.data === 'object' ? { ...from.data } : {};
  if (d.method) d.method = parseStack(d.method) ? stackId(parseStack(d.method)) : '';
  // Versi 0.7: Gerbang HP selalu GitHub Pages.
  if (!d.sites && (d.hpDone || d.ramaiDone)) {
    d.sites = { ...(d.hpDone && { github: true }), ...(d.ramaiDone && { cloudflare: true }) };
    d.front = d.hpFront = d.ramaiDone ? 'cloudflare' : 'github';
    d.hpDone = true;
  }
  return app;
}

function normalizeUpgrade(raw) {
  const apps = Array.isArray(raw?.apps) ? raw.apps.filter(a => a && typeof a === 'object').map(newApp) : [];
  const active = apps.find(a => a.id === raw?.activeId);
  const scene = upgradeSceneById(raw?.scene);
  return { apps, activeId: active ? active.id : '', scene: scene && (active || scene.id === 'up-apps') ? scene.id : '' };
}

/** Memasukkan aplikasi hasil alur dasar. Aplikasi dengan alamat yang sama diperbarui, progres gerbangnya tetap. */
function upsertApp(apps, from) {
  const url = String(from.execUrl || '').trim();
  const old = apps.find(a => (from.id ? a.id === from.id : a.execUrl === url));
  if (!old) {
    const app = newApp({ ...from, execUrl: url });
    apps.push(app);
    return app;
  }
  // Isi alur dasar tidak berubah sejak terakhir masuk: jangan timpa Kode.gs yang lebih baru di koleksi.
  if (old.data.basicSum !== from.data?.basicSum) {
    for (const k of APP_TEXT) if (from[k]) old[k] = k === 'execUrl' ? url : String(from[k]);
    old.gsCount = 1;
    Object.assign(old.data, from.data);
  }
  return old;
}

/** Sidik jari teks, hanya untuk tahu apakah isinya berubah. */
const textSum = (s) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return `${s.length}:${h}`;
};

const gateDone = (app, gate) => Boolean(app?.data?.[`${gate}Done`]);

// ── Membaca aplikasi ─────────────────────────────────────────────────────────
const escRe = (s) => s.replace(/[$]/g, '\\$&');

/** Fungsi server yang dipanggil tampilan: hanya ini yang boleh dipanggil lewat jembatan. */
function calledServerFunctions(kode, index) {
  const names = [...new Set([...String(kode).matchAll(/^(?:async\s+)?function\s+([A-Za-z$][\w$]*)\s*\(/gm)].map(m => m[1]))]
    .filter(n => !n.endsWith('_') && !['doGet', 'doPost', 'onOpen', 'onEdit', 'onInstall'].includes(n));
  const html = String(index);
  const at = html.indexOf('google.script.run');
  if (at < 0) return [];
  const dynamic = /google\.script\.run\b[\s\S]{0,1500}?\[\s*[A-Za-z_$][\w$.]*\s*\]\s*(?:\(|\.apply|\.call)/.test(html) || /=\s*google\.script\.run\b/.test(html);
  return names.filter(n => new RegExp(`\\.\\s*${escRe(n)}\\s*\\(`).test(html) || (dynamic && new RegExp(`['"\`]${escRe(n)}['"\`]`).test(html)));
}

function readGasApp(app) {
  const kode = String(app?.kodeGs || '');
  const index = String(app?.indexHtml || '');
  const fns = calledServerFunctions(kode, index);

  let hp = '';
  if (!/google\.script\.run/.test(index)) hp = 'Index.html ini tidak memanggil server dengan google.script.run.';
  else if (/<\?(?:!?=|\s)/.test(index)) hp = 'Index.html ini memakai template <?= ?> yang hanya jalan di Apps Script.';
  else if (/google\.script\.(?:url|history)/.test(index)) hp = 'Index.html ini memakai navigasi khusus Apps Script.';
  else if (/^\s*function\s+doPost\s*\(/m.test(kode)) hp = 'Kode.gs sudah punya doPost, jadi jembatan otomatis akan bentrok.';
  else if (!fns.length) hp = 'Fungsi server yang dipakai Index.html tidak ditemukan di Kode.gs.';

  const trial = app.data?.sbKode && !gateDone(app, 'sb') ? 'Selesaikan dulu Gerbang Supabase. Versi percobaannya belum boleh diterapkan.' : '';
  hp ||= trial;
  const live = trial || (gateDone(app, 'hp') ? '' : 'Selesaikan dulu Gerbang HP atau Cloudflare.');
  const ramai = hp;

  let sb = '';
  if (!/SpreadsheetApp/.test(kode)) sb = 'Kode.gs ini tidak menyimpan data di Google Sheets.';
  else if (app.gsCount > 1) sb = 'Aplikasi ini punya beberapa file .gs. Untuk sekarang jalur ini baru mendukung satu file Kode.gs.';
  return { fns, problems: { hp, sb, live, ramai } };
}

/** Saran mengikuti urutan pertanyaan di skill apps-script-hybrid-stack. */
function suggestGate({ q1, q2, q3 } = {}, app = null) {
  if (q1) return { gate: 'sb', why: 'Google Sheets mulai berat di puluhan ribu baris. Supabase menyaring data sebelum dikirim ke aplikasi.' };
  if (q2 && !gateDone(app, 'hp')) return { gate: 'hp', why: 'Layar yang berubah sendiri ada di Gerbang Firebase. Masuk Gerbang HP dulu, karena sinyalnya dipasang di alamat baru itu.' };
  if (q2) return { gate: 'live', why: 'Firebase memberi tahu semua layar saat ada data baru. Datanya tetap di tempat sekarang.' };
  if (q3) return { gate: 'ramai', why: 'Cloudflare menyimpan halaman umum sebentar, jadi Apps Script tidak kewalahan saat banyak yang membuka.' };
  return { gate: 'hp', why: 'Google Sheets masih cukup untuk datamu, jadi databasenya belum perlu pindah. Yang paling terasa sekarang adalah membuatnya bisa dipasang di HP.' };
}

// ── Jalur HP ─────────────────────────────────────────────────────────────────
const BRIDGE_PING = 'santri-jembatan';

/** `live`: { url, key, ubah } bila perubahan data harus memberi sinyal ke layar lain. */
function buildBridgeGs(fns, live = null) {
  const list = fns.map(n => `    ${n}: function (a) { return ${n}.apply(null, a); }`).join(',\n');
  return `// Jembatan.gs: dibuat Santri Skills supaya tampilannya bisa dibuka dari alamat baru.
// Hanya fungsi di daftar ini yang bisa dipanggil. Login dan hak akses tetap diperiksa Kode.gs.
function doPost(e) {
  var boleh = {
${list}
  };
  var hasil;
  try {
    var minta = JSON.parse(e.postData.contents);
    if (minta.fn === '${BRIDGE_PING}') hasil = { ok: true, data: '${BRIDGE_PING}' };
    else if (!Object.prototype.hasOwnProperty.call(boleh, minta.fn)) hasil = { ok: false, error: 'Fungsi tidak diizinkan.' };
    else {
      var data = boleh[minta.fn](Array.isArray(minta.args) ? minta.args : []);
      hasil = { ok: true, data: data === undefined ? null : data };
${live ? `      if (LIVE_ATUR.ubah.indexOf(minta.fn) >= 0 || LIVE_ATUR.ubah.indexOf((minta.args || [])[0]) >= 0) {
        try { santriSinyal_(); } catch (err) { console.warn(err.message); }
      }
` : ''}    }
  } catch (err) {
    hasil = { ok: false, error: String((err && err.message) || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(hasil)).setMimeType(ContentService.MimeType.JSON);
}
${live ? `
// Sinyal layar langsung: hanya nomor versi yang dikirim ke Firebase, bukan data aplikasi.
var LIVE_ATUR = ${JSON.stringify({ url: live.url, kunci: live.key, ubah: live.ubah })};
function santriSinyal_() {
  var versi = String(Date.now());
  var res = UrlFetchApp.fetch(LIVE_ATUR.url + '/.json', { method: 'patch', contentType: 'application/json', payload: JSON.stringify({ live: versi, kunci: LIVE_ATUR.kunci + versi }), muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('Firebase menolak sinyal. Pastikan Rules dari Santri Skills sudah di-Publish.');
}
function nyalakanLive() {
  santriSinyal_();
  console.log('LIVE AKTIF. Kembali ke Santri Skills.');
}
` : ''}`;
}

// Meniru google.script.run lewat fetch. Tanpa percobaan ulang: transaksi tidak boleh terkirim dua kali.
const GAS_SHIM = `(function () {
  function jalan(ok, gagal, obj) {
    return new Proxy({}, { get: function (_, nama) {
      if (nama === 'withSuccessHandler') return function (f) { return jalan(f, gagal, obj); };
      if (nama === 'withFailureHandler') return function (f) { return jalan(ok, f, obj); };
      if (nama === 'withUserObject') return function (o) { return jalan(ok, gagal, o); };
      if (typeof nama !== 'string' || nama === 'then') return undefined;
      return function () {
        fetch(ALAMAT, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ fn: nama, args: Array.prototype.slice.call(arguments), v: window.SANTRI_VERSI }) })
          .then(function (r) { return r.json(); })
          .then(function (r) { if (!r.ok) throw new Error(r.error); return r.data; })
          .then(function (d) { if (ok) ok(d, obj); }, function (err) { if (gagal) gagal(err, obj); else console.error(err); });
      };
    } });
  }
  window.google = window.google || {};
  window.google.script = window.google.script || {};
  window.google.script.run = jalan();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(function () {});
})();`;

// Versinya ikut di setiap permintaan, jadi simpanan Cloudflare dari versi lama tidak terpakai.
// Mendengarkan nomor versi di Firebase. Tab yang tidak terlihat memutus sambungan, lalu menyusul saat dibuka lagi.
const LIVE_CLIENT = `(function () {
  var sumber, versi, tunggu;
  function sibuk() {
    var e = document.activeElement;
    return (e && /^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) && e.type !== 'search') || document.querySelector('dialog[open], .modal.show, .offcanvas.show');
  }
  function segarkan() {
    clearTimeout(tunggu);
    if (document.hidden) return;
    if (sibuk()) { tunggu = setTimeout(segarkan, 2000); return; }
    try { window.SANTRI_LIVE.segarkan(); } catch (err) { console.warn('Layar langsung:', err); }
  }
  function dengar() {
    if (sumber || document.hidden) return;
    sumber = new EventSource(ALAMAT + '/live.json');
    sumber.addEventListener('put', function (e) {
      var baru = JSON.parse(e.data).data;
      window.SANTRI_VERSI = baru;
      if (baru !== versi && (versi !== undefined || SIMPANAN)) { clearTimeout(tunggu); tunggu = setTimeout(segarkan, 400 + Math.random() * 800); }
      versi = baru;
    });
  }
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) return dengar();
    if (sumber) sumber.close();
    sumber = null;
  });
  dengar();
})();`;

const htmlEsc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function appColor(index) {
  const html = String(index);
  const m = /<meta[^>]+name=["']theme-color["'][^>]+content=["'](#[0-9a-f]{6})["']/i.exec(html)
    || /--[\w-]*(?:primary|brand)[\w-]*\s*:\s*(#[0-9a-f]{6})\b/i.exec(html);
  return m ? m[1] : '#2563eb';
}

function buildPwaIndex({ name, execUrl, indexHtml, live = null }) {
  const js = (v) => JSON.stringify(v).replace(/</g, '\\u003c');
  let html = String(indexHtml).replace(/<link[^>]+rel=["']manifest["'][^>]*>/gi, '');
  if (live) {
    const tail = `<script>\n${live.js}\n</script>\n<script>\n${LIVE_CLIENT.replace('ALAMAT', () => js(live.url)).replace('SIMPANAN', () => String(Boolean(live.simpan)))}\n</script>\n`;
    const at = html.toLowerCase().lastIndexOf('</body>');
    html = at < 0 ? `${html}\n${tail}` : html.slice(0, at) + tail + html.slice(at);
  }
  const has = (re) => re.test(html);
  const head = [
    has(/<meta[^>]+charset/i) ? '' : '<meta charset="utf-8">',
    has(/<meta[^>]+name=["']viewport/i) ? '' : '<meta name="viewport" content="width=device-width, initial-scale=1">',
    has(/<title[\s>]/i) ? '' : `<title>${htmlEsc(name)}</title>`,
    '<link rel="manifest" href="./manifest.json">',
    '<link rel="apple-touch-icon" href="./icon-192.png">',
    '<link rel="icon" href="./icon-192.png">',
    has(/<meta[^>]+name=["']theme-color/i) ? '' : `<meta name="theme-color" content="${appColor(html)}">`,
    `<script>\n${GAS_SHIM.replace('ALAMAT', () => js(execUrl))}\n</script>`,
  ].filter(Boolean).join('\n');
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, m => `${m}\n${head}`) : `<!DOCTYPE html>\n${head}\n${html}`;
}

const PWA_SW = `// Tidak menyimpan aplikasi atau data. Hanya menampilkan pesan saat internet mati.
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function (e) {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(function () {
    return new Response('<!DOCTYPE html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Tidak ada internet</title><body style="font:16px system-ui;display:grid;place-content:center;min-height:90vh;text-align:center;padding:24px"><h1 style="font-size:22px">Tidak ada internet</h1><p>Sambungkan HP ke internet, lalu coba lagi.</p><button onclick="location.reload()" style="font:inherit;padding:12px 20px">Coba lagi</button>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }));
});
`;

/** Lima file tanpa folder, dipakai semua tempat tampilan. `icons`: { 192, 512 } berupa Uint8Array PNG. */
function buildPwaFiles(app, icons) {
  const enc = (s) => new TextEncoder().encode(s);
  const name = app.name.trim() || 'Aplikasi';
  const manifest = {
    name, short_name: name.length > 12 ? name.split(/\s+/)[0].slice(0, 12) : name, lang: 'id', start_url: './', scope: './', display: 'standalone',
    background_color: '#ffffff', theme_color: appColor(app.indexHtml),
    icons: [192, 512].map(s => ({ src: `./icon-${s}.png`, sizes: `${s}x${s}`, type: 'image/png', purpose: 'any maskable' })),
  };
  return [
    { path: 'index.html', bytes: enc(buildPwaIndex(app)) },
    { path: 'manifest.json', bytes: enc(JSON.stringify(manifest, null, 2)) },
    { path: 'sw.js', bytes: enc(PWA_SW) },
    { path: 'icon-192.png', bytes: icons[192] },
    { path: 'icon-512.png', bytes: icons[512] },
  ];
}

const repoSlug = (name) => String(name || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'aplikasi-saya';

/** { user, repo, url, pages } dari alamat repo GitHub, atau null. */
function parseRepo(raw) {
  const m = /^(?:https:\/\/)?(?:www\.)?github\.com\/([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]+?)(?:\.git)?(?:[/?#].*)?$/.exec(String(raw || '').trim());
  if (!m || ['settings', 'orgs', 'topics', 'features', 'login', 'new'].includes(m[1].toLowerCase())) return null;
  const [, user, repo] = m;
  const host = `${user.toLowerCase()}.github.io`;
  return { user, repo, url: `https://github.com/${user}/${repo}`, pages: repo.toLowerCase() === host ? `https://${host}/` : `https://${host}/${repo}/` };
}

const sheetIdOf = (raw) => /^https:\/\/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/([\w-]{20,})/.exec(String(raw || '').trim())?.[1] || '';

// ── Syarat lanjut ────────────────────────────────────────────────────────────
/** Pesan bila scene belum boleh dilewati, '' bila boleh. */
function upgradeNeed(app, id, { execOk = false, databaseOk = false, kit = globalThis } = {}) {
  const d = app?.data || {};
  switch (id) {
    case 'up-app':
      if ((app?.name || '').trim().length < 2) return 'Tulis dulu nama aplikasinya.';
      return execOk ? '' : 'Tempel dulu alamat yang berakhiran /exec.';
    case 'up-files': return app?.kodeGs && app?.indexHtml ? '' : 'Masukkan dulu Kode.gs dan Index.html.';
    case 'pb-files': return !app?.kodeGs || !app?.indexHtml ? 'Masukkan dulu Kode.gs dan Index.html.' : kit.updateProblems(app).length ? 'Perbaiki dulu catatan di atas.' : '';
    case 'hp-deploy': return d.bridgeOk || d.bridgeSkip ? '' : 'Klik Cek sambungan dulu.';
    case 'hp-repo': return parseRepo(d.repo) ? '' : 'Tempel dulu alamat repo GitHub-mu.';
    case 'hp-pages': return d.siteOk || d.siteSkip ? '' : 'Tunggu sampai alamatnya aktif.';
    case 'sb-backup': return sheetIdOf(d.sheetUrl) ? '' : 'Tempel dulu alamat Spreadsheet aplikasimu.';
    case 'sb-project': return kit.supabaseRef(d.sbProject) ? '' : 'Tempel dulu alamat proyek Supabase-mu.';
    case 'sb-key': return kit.publishableKeyProblem(d.sbKey);
    case 'nw-url':
      if (!execOk) return 'Tempel dulu alamat yang berakhiran /exec.';
      return d.bridgeOk || d.bridgeSkip ? '' : 'Klik Cek sambungan dulu.';
    case 'cf-list': return kit.checkCacheList(d.cacheText, app?.kodeGs).problems.join(' ');
    case 'vc-url': case 'nl-url': {
      const host = id === 'vc-url' ? 'vercel' : 'netlify';
      if (!kit.cfSite(d[`${host}Url`])) return `Tempel dulu alamat dari ${FRONTS[host].name}.`;
      return d[`${host}Ok`] || d[`${host}Skip`] ? '' : 'Klik Cek alamat dulu.';
    }
    case 'cf-url':
      if (!kit.cfSite(d.cfUrl)) return 'Tempel dulu alamat dari Cloudflare.';
      return d.cfOk || d.cfSkip ? '' : 'Klik Cek sambungan dulu.';
    case 'lv-db': return kit.liveDbUrl(d.liveUrl) ? '' : 'Tempel dulu alamat Realtime Database-mu.';
    case 'lv-file': return kit.checkLiveJs(d.liveJs, app?.kodeGs).ok ? '' : 'Masukkan dulu Live.js yang lolos pengecekan.';
    case 'sb-file': return databaseOk ? '' : 'Masukkan dulu Database.gs yang lolos pengecekan.';
    default: return '';
  }
}

if (typeof module !== 'undefined') {
  module.exports = { finishTrack, frontOf, appStack, pathOf, trackAt, GATES, UPGRADE_SCENES, LAST_SCENE, BRIDGE_PING, upgradeSceneById, upgradeNeighbor, newApp, normalizeUpgrade, upsertApp, textSum, gateDone, calledServerFunctions, readGasApp, suggestGate, buildBridgeGs, buildPwaIndex, buildPwaFiles, appColor, repoSlug, parseRepo, sheetIdOf, upgradeNeed, setupFn };
}
