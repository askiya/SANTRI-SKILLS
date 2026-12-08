// extension/hybrid-kit.js — Firebase (sinyal layar langsung), Cloudflare (server kecil + cache), dan aplikasi yang
// hybrid sejak awal: kontrak untuk AI, pemeriksa hasilnya, dan satu Kode.gs siap tempel.
'use strict';

if (typeof module !== 'undefined') Object.assign(globalThis, require('./basic-wizard.js'), require('./app-upgrade.js'), require('./supabase-kit.js'));

// ── Firebase: satu nomor versi sebagai bel ───────────────────────────────────
/** Alamat Realtime Database tanpa garis miring, atau ''. */
function liveDbUrl(raw) {
  const m = /^https:\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)?\.(?:firebaseio\.com|firebasedatabase\.app))(?:[/?#].*)?$/.exec(String(raw || '').trim());
  return m ? `https://${m[1]}` : '';
}

/** Versi baru hanya diterima bila `kunci` di perintah yang sama = rahasia + versi itu. `kunci` tidak bisa dibaca. */
function liveRules(secret) {
  return JSON.stringify({
    rules: {
      '.read': false,
      '.write': false,
      live: { '.read': true, '.write': `newData.isString() && newData.val().length < 30 && newData.parent().child('kunci').val() === '${secret}' + newData.val()` },
      kunci: { '.write': `newData.isString() && newData.val() === '${secret}' + newData.parent().child('live').val()` },
    },
  }, null, 2);
}

const LIVE_END = '// SELESAI LIVE.JS';

/** Daftar nama di `nama: [...]` atau `nama = [...]`; null bila tidak ada atau bukan daftar teks. */
function nameList(text, name) {
  const m = new RegExp(`\\b${name}["']?\\s*[:=]\\s*(\\[[^\\]]*\\])`).exec(String(text || ''));
  if (!m) return null;
  try {
    const list = JSON.parse(m[1].replace(/\/\/[^\n]*/g, '').replace(/'/g, '"').replace(/,\s*\]/, ']'));
    return Array.isArray(list) && list.every(x => typeof x === 'string' && /^[\w.:/-]{1,80}$/.test(x)) ? [...new Set(list)] : null;
  } catch {
    return null;
  }
}

const liveList = (text) => nameList(String(text || '').slice(Math.max(0, String(text || '').search(/SANTRI_LIVE\s*=/))), 'ubah');
const unknownNames = (list, kode) => list.filter(n => !String(kode).includes(n));

function checkLiveJs(text, kode, { end = true } = {}) {
  const code = String(text || '').trim();
  const problems = [];
  if (!code) return { ok: false, problems: ['Live.js belum dimasukkan.'], ubah: [] };
  const ubah = liveList(code);
  if (!/SANTRI_LIVE\s*=/.test(code)) problems.push('window.SANTRI_LIVE belum ada.');
  if (!ubah?.length) problems.push('Daftar ubah belum ada atau formatnya salah.');
  else if (unknownNames(ubah, kode).length) problems.push(`Nama ini tidak ada di Kode.gs: ${unknownNames(ubah, kode).join(', ')}.`);
  if (!/\bsegarkan\b\s*(?:[:=(])/.test(code)) problems.push('Fungsi segarkan belum ada.');
  if (end) {
    if (!code.includes(LIVE_END)) problems.push('Kodenya terpotong: baris penutup belum ada.');
    if (/<\/?script|<!--|\beval\s*\(|new\s+Function|document\.write|https?:\/\//i.test(code)) problems.push('Live.js hanya boleh memanggil kode yang sudah ada di Index.html.');
  }
  return { ok: !problems.length, problems, ubah: ubah || [] };
}

const LIVE_SPEC = `window.SANTRI_LIVE = {
  ubah: ["pos.checkout", "produk.simpan"],
  segarkan: function () { /* muat ulang data halaman yang sedang terbuka */ }
};
- ubah: nama aksi (argumen pertama apiRequest) atau nama fungsi server yang MENGUBAH data. Jangan memasukkan login, logout, atau aksi baca.
- segarkan: ambil lagi data halaman yang sedang tampil memakai fungsi yang sudah ada, tanpa memuat ulang halaman, pindah menu, menutup formulir, atau menampilkan pesan. Jangan melakukan apa pun bila pengguna belum login.`;

function livePrompt(name) {
  return [
    `Aplikasi "${name || 'saya'}" (Kode.gs dan Index.html terlampir) akan mendapat layar yang menyegarkan diri saat datanya berubah. Sambungan sinyalnya sudah ada. Tulis tepat satu file kecil bernama Live.js. Jangan menulis ulang Kode.gs atau Index.html.`,
    `ISI LIVE.JS\n${LIVE_SPEC}`,
    `ATURAN\n- Live.js dimuat setelah semua skrip di Index.html. Kalau fungsi halaman ada di dalam pembungkus (IIFE) dan tidak bisa dipanggil dari luar, klik menu yang sedang aktif lewat document.querySelector atau kirim ulang event hashchange, mana yang benar-benar memuat ulang data di aplikasi ini.\n- JavaScript biasa tanpa tag script, tanpa import, tanpa alamat internet.\n- Baris terakhir persis: ${LIVE_END}`,
    'Tulis Live.js sebagai file yang bisa diunduh, atau satu blok kode utuh.',
  ].join('\n\n');
}

const fixPrompt = (file, problems, tail = '') => `${file} tadi belum bisa dipakai:\n- ${problems.join('\n- ')}\n\nPerbaiki, lalu kirim ulang ${file} utuh.${tail}`;

function liveOf(app) {
  const url = liveDbUrl(app?.data?.liveUrl);
  const ubah = liveList(app?.data?.liveJs || app?.indexHtml);
  return url && app.data.liveKey && ubah?.length ? { url, key: app.data.liveKey, ubah, js: app.data.liveJs || '' } : null;
}

// ── Cloudflare: server kecil di antara pengunjung dan Apps Script ────────────
const WRITE_NAME = /login|logout|auth|session|sesi|simpan|save|create|add|tambah|insert|update|ubah|edit|delete|remove|hapus|checkout|void|batal|bayar|pay|upload|unggah|submit|kirim|send|reset|setup|seed/i;

/** Aksi baca untuk umum yang boleh disimpan sebentar. */
function checkCacheList(text, kode) {
  const raw = String(text || '');
  const list = nameList(raw, 'SANTRI_SIMPAN') || nameList(raw, 'simpan') || nameList(`x=${/\[[^\]]*\]/.exec(raw)?.[0] || ''}`, 'x');
  if (!list) return { ok: false, problems: ['Daftarnya belum terbaca. Salin baris yang berisi tanda [ ].'], list: [] };
  const problems = [];
  if (unknownNames(list, kode).length) problems.push(`Nama ini tidak ada di Kode.gs: ${unknownNames(list, kode).join(', ')}.`);
  if (list.some(n => WRITE_NAME.test(n))) problems.push(`Ini bukan aksi baca: ${list.filter(n => WRITE_NAME.test(n)).join(', ')}.`);
  return { ok: !problems.length, problems, list };
}

function cachePrompt(name) {
  return [
    `Aplikasi "${name || 'saya'}" (Kode.gs terlampir) akan dibuka lewat Cloudflare. Jawaban untuk pengunjung umum boleh disimpan 60 detik supaya Apps Script tidak kewalahan.`,
    'Cari aksi (argumen pertama apiRequest) atau fungsi server yang memenuhi SEMUA syarat ini: hanya membaca data, boleh dilihat siapa saja tanpa login, dan tidak memuat data pribadi. Contoh: daftar katalog, jadwal, pengumuman.',
    'Jawab dengan tepat satu baris kode, tanpa penjelasan. Kalau tidak ada yang cocok, isi daftarnya kosong.\nSANTRI_SIMPAN = ["katalog.list", "jadwal.list"]',
  ].join('\n\n');
}

const cacheListOf = (app) => (app?.data?.cacheText ? checkCacheList(app.data.cacheText, app.kodeGs) : checkCacheList(nameList(app?.indexHtml, 'SANTRI_SIMPAN') ? app.indexHtml : '[]', app?.kodeGs));

/** Alamat situs Cloudflare; alamat pratinjau (abc12345.nama.pages.dev) diubah ke alamat utamanya. */
function cfSite(raw) {
  const m = /^(?:https:\/\/)?([a-z0-9-]+(?:\.[a-z0-9-]+)+)(?:[/?#].*)?$/i.exec(String(raw || '').trim());
  if (!m || /(^|\.)(cloudflare|google|github|supabase|vercel|netlify)\.(com|io)$/i.test(m[1])) return '';
  return `https://${m[1].toLowerCase().replace(/^[0-9a-f]{8}\.(?=[^.]+\.pages\.dev$)/, '')}/`;
}

function buildCfWorker(execUrl, list) {
  return `// Dibuat Santri Skills. Meneruskan permintaan ke Apps Script dan menyimpan jawaban baca untuk umum.
const EXEC = ${JSON.stringify(execUrl)};
const SIMPAN = ${JSON.stringify(list)};
const SEGAR = 60; // detik
const CADANGAN = 3600; // dipakai hanya bila Apps Script gagal menjawab

const jawab = (isi, status = 200, tambahan = {}) => new Response(isi, { status, headers: { 'Content-Type': 'application/json;charset=utf-8', 'Cache-Control': 'no-store', ...tambahan } });
const gagal = (pesan, status = 200) => jawab(JSON.stringify({ ok: false, error: pesan }), status);

async function tanya(isi) {
  const res = await fetch(EXEC, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: isi });
  const teks = await res.text();
  return { teks, data: JSON.parse(teks) };
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.pathname !== '/api') return env.ASSETS.fetch(req);
    if (req.method === 'GET') {
      try { return jawab((await tanya('{"fn":"${BRIDGE_PING}"}')).teks, 200, { 'Access-Control-Allow-Origin': '*' }); } catch { return jawab('{"ok":false}', 200, { 'Access-Control-Allow-Origin': '*' }); }
    }
    const asal = req.headers.get('Origin');
    if (req.method !== 'POST' || (asal && asal !== url.origin)) return gagal('Tidak diizinkan.', 403);

    const isi = await req.text();
    let minta;
    try { minta = JSON.parse(isi); } catch { return gagal('Permintaan tidak terbaca.', 400); }
    const aksi = Array.isArray(minta?.args) ? minta.args[0] : '';
    if (!SIMPAN.includes(minta?.fn) && !SIMPAN.includes(aksi)) {
      try { return jawab((await tanya(isi)).teks); } catch { return gagal('Server sedang ramai. Coba lagi sebentar.'); }
    }

    // Kuncinya seluruh isi permintaan termasuk token, jadi jawaban satu orang tidak pernah sampai ke orang lain.
    const sidik = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(isi)))].map(b => b.toString(16).padStart(2, '0')).join('');
    const kunci = new Request(url.origin + '/api-simpan/' + sidik);
    const lama = await caches.default.match(kunci);
    if (lama && Date.now() - Number(lama.headers.get('X-Waktu')) < SEGAR * 1000) return jawab(await lama.text(), 200, { 'X-Santri': 'simpanan' });
    try {
      const { teks, data } = await tanya(isi);
      const d = data.data;
      if (data.ok && !(d && (d.ok === false || d.success === false))) {
        ctx.waitUntil(caches.default.put(kunci, new Response(teks, { headers: { 'Cache-Control': 'max-age=' + CADANGAN, 'X-Waktu': String(Date.now()) } })));
      }
      return jawab(teks);
    } catch {
      return lama ? jawab(await lama.text(), 200, { 'X-Santri': 'cadangan' }) : gagal('Server sedang ramai. Coba lagi sebentar.');
    }
  },
};
`;
}

/** Alamat situs di satu tempat (kunci FRONTS), atau ''. */
function siteUrl(app, host) {
  const d = app?.data || {};
  return host === 'github' ? parseRepo(d.repo)?.pages || '' : cfSite(d[host === 'cloudflare' ? 'cfUrl' : `${host}Url`]);
}

/** File situs untuk satu tempat tampilan (kunci FRONTS). */
function buildSiteFiles(app, host, icons) {
  const enc = (s) => new TextEncoder().encode(s);
  const cf = host === 'cloudflare';
  const live = liveOf(app);
  const files = buildPwaFiles({ ...app, live: live && { ...live, simpan: cf && cacheListOf(app).list.length > 0 }, execUrl: cf ? '/api' : app.execUrl }, icons);
  // Supaya tombol Cek alamat bisa membaca manifest.json.
  if (host === 'netlify') return [...files, { path: '_headers', bytes: enc('/manifest.json\n  Access-Control-Allow-Origin: *\n') }];
  if (!cf) return files;
  return [...files, { path: '_worker.js', bytes: enc(buildCfWorker(app.execUrl, cacheListOf(app).list)) }, { path: '_routes.json', bytes: enc('{"version":1,"include":["/api"],"exclude":[]}') }];
}

// ── Satu Kode.gs siap tempel ─────────────────────────────────────────────────
/** `sb`: sertakan alat Supabase. Aplikasi hybrid sejak awal (data.method) juga membawa jembatannya di Kode.gs. */
function composeKode(app, { sb = gateDone(app, 'sb') || methodParts(app.data.method).includes('sb') } = {}) {
  const d = app.data;
  const native = Boolean(d.method);
  let kode = stripSupabaseBlock(app.kodeGs);
  if (sb) kode = mergeSupabase(kode, d.databaseGs || '', { ref: supabaseRef(d.sbProject), key: d.sbKey, spreadsheetId: sheetIdOf(d.sheetUrl) }).trimEnd();
  // Aplikasi yang sudah pindah resmi: kolom baru dibuat lewat fungsi ini. Selama masa percobaan fungsinya tidak boleh ada.
  if (!native) return gateDone(app, 'sb') ? `${kode}\n\n${BRIDGE_START}\n// Jalankan sekali setelah kode diperbarui. Aman diulang.\nfunction siapkanAplikasi() {\n  siapkanSupabase_();\n  console.log('APLIKASI SIAP. Kembali ke Santri Skills.');\n}\n` : `${kode}\n`;
  const siap = [methodParts(d.method).includes('sb') && '  siapkanSupabase_();', /^function\s+setupDatabase\s*\(/m.test(app.kodeGs) && '  setupDatabase();', liveOf(app) && '  santriSinyal_();'].filter(Boolean).join('\n');
  return `${kode}\n\n${BRIDGE_START}\n${buildBridgeGs(readGasApp(app).fns, liveOf(app))}
// Jalankan sekali dari editor. Aman diulang.
function siapkanAplikasi() {
${siap}
  console.log('APLIKASI SIAP. Kembali ke Santri Skills.');
}
`;
}

// ── Hybrid sejak awal: kontrak untuk AI ──────────────────────────────────────
function methodBrief(method) {
  const parts = methodParts(method);
  const has = (p) => parts.includes(p);
  const host = FRONTS[parseStack(method)?.front]?.name || 'Apps Script';
  const store = has('sb') ? 'Supabase (PostgreSQL)' : 'Google Sheets';
  const stack = `frontend di ${host}, backend di Google Apps Script, database di ${store}, file di Google Drive${has('live') ? ', sinyal layar langsung lewat Firebase' : ''}`;
  return {
    prd: [
      `Arsitekturnya hybrid sejak awal: ${stack}. Penghubung antar layanan sudah disediakan Santri Skills, jadi jangan menanyakan atau merancang cara menghubungkannya.`,
      'Aplikasi dipakai terutama di HP dan bisa dipasang seperti aplikasi biasa.',
      has('sb') && 'Di PRD, tulis tabel data dengan kolom unik, relasi, dan perkiraan jumlah barisnya.',
      has('live') && 'Di PRD, tandai layar yang harus berubah sendiri saat data berubah.',
      has('ramai') && 'Di PRD, pisahkan halaman untuk umum (tanpa login) dan halaman yang wajib login.',
    ].filter(Boolean).join('\n'),
    design: `Aplikasi ini dipasang di HP. Utamakan layar selebar 390px: navigasi bawah, tombol minimal 44px, dan tanpa tabel lebar.${has('live') ? ' Layar yang berubah sendiri diberi tanda status sambungan kecil.' : ''}`,
    build: [
      `KONTRAK HYBRID (menang atas aturan skill bila berbeda). ${stack[0].toUpperCase()}${stack.slice(1)}. Jembatan doPost, login layanan, PWA, dan ikon ditambahkan otomatis oleh Santri Skills. Jangan menulisnya.`,
      `INDEX.HTML
- Satu file utuh yang dibuka dari ${host}, bukan dari HtmlService. google.script.run sudah disediakan di sana.
- Semua permintaan lewat satu pembungkus yang memanggil google.script.run.withSuccessHandler(...).withFailureHandler(...).apiRequest(aksi, data, token).
- Jangan memakai template <?= ?>, google.script.url, google.script.history, atau google.script.host. Data contoh hanya dipakai bila google.script tidak ada.
- Simpan token login di localStorage supaya aplikasi di HP tidak minta login terus.`,
      `KODE.GS
- function apiRequest(aksi, data, token) menjadi satu-satunya pintu. Server memeriksa token dan hak akses di setiap aksi, kecuali login dan halaman umum.
- Hasilnya JSON biasa, tanggal berupa teks ISO. doGet cukup membalas teks status lewat ContentService. Jangan menulis doPost.
- function setupDatabase() menyiapkan data awal dan aman dijalankan ulang tanpa menimpa data yang ada.
- Bila ada unggahan foto atau file: kecilkan foto di browser, kirim sebagai base64 lewat apiRequest, simpan di Google Drive dengan DriveApp, lalu catat ID file-nya di database. Hanya bagikan file yang memang boleh dilihat umum.`,
      has('sb') && `DATA DI SUPABASE
- Jangan memakai SpreadsheetApp. Di awal Kode.gs, tulis daftar semua tabel:
${SB_TABLE_SPEC}
- Tabel dibuat otomatis sebelum setupDatabase dijalankan.
- Alat berikut sudah tersedia, jangan ditulis ulang:
${SB_TOOLS}
- Saring data di database, bukan setelah membaca seluruh tabel. Perubahan yang harus berhasil bersama (misalnya transaksi dan stok) memakai sbSekaligus_ di dalam LockService.`,
      has('live') && `LAYAR LANGSUNG\nDi skrip terakhir Index.html, tulis:\n${LIVE_SPEC}`,
      has('ramai') && 'PENGUNJUNG RAMAI\nDi Index.html, tulis daftar aksi yang hanya membaca, untuk umum tanpa login, dan tanpa data pribadi. Boleh kosong. Parameter aksi ini tidak boleh memuat waktu atau angka acak.\nwindow.SANTRI_SIMPAN = ["katalog.list"];',
    ].filter(Boolean).join('\n\n'),
  };
}

/** Masalah yang membuat Kode.gs dan Index.html tidak bisa dipakai di metode ini. */
function methodProblems(method, kode, index) {
  const parts = methodParts(method);
  if (!parts.length || !kode || !index) return [];
  const code = stripComments(stripSupabaseBlock(kode));
  const app = newApp({ kodeGs: stripSupabaseBlock(kode), indexHtml: index });
  const problems = [readGasApp(app).problems.hp];
  if (!/^function\s+setupDatabase\s*\(/m.test(code)) problems.push('Fungsi setupDatabase belum ada di Kode.gs.');
  if (parts.includes('sb')) {
    if (!/^(?:var|const|let)\s+TABEL_SUPABASE\s*=/m.test(code)) problems.push('Daftar TABEL_SUPABASE belum ada di Kode.gs.');
    if (/\bSpreadsheetApp\b/.test(code)) problems.push('Kode.gs masih menyimpan data di Google Sheets (SpreadsheetApp).');
    const own = topNames(SUPABASE_RUNTIME, 'function').filter(f => new RegExp(`^function\\s+${f}\\s*\\(`, 'm').test(code));
    if (own.length) problems.push(`Fungsi ini sudah disediakan, hapus dari Kode.gs: ${own.join(', ')}.`);
  }
  if (parts.includes('live')) problems.push(...checkLiveJs(index, kode, { end: false }).problems);
  if (parts.includes('ramai') && /SANTRI_SIMPAN/.test(index)) problems.push(...checkCacheList(index, kode).problems);
  return problems.filter(Boolean);
}

/** Masalah bila kode baru dipasang ke aplikasi yang sudah melewati beberapa gerbang. */
function updateProblems(app) {
  const d = app.data;
  if (!app.kodeGs || !app.indexHtml) return [];
  if (d.method) return methodProblems(d.method, app.kodeGs, app.indexHtml);
  return [
    d.hpDone && readGasApp(app).problems.hp,
    ...(gateDone(app, 'sb') ? checkDatabaseGs(d.databaseGs, app.kodeGs).problems : []),
    ...(gateDone(app, 'live') ? checkLiveJs(d.liveJs, app.kodeGs).problems : []),
  ].filter(Boolean);
}

if (typeof module !== 'undefined') {
  module.exports = { updateProblems, liveDbUrl, liveRules, LIVE_END, nameList, checkLiveJs, livePrompt, fixPrompt, siteUrl, liveOf, checkCacheList, cachePrompt, cacheListOf, cfSite, buildCfWorker, buildSiteFiles, composeKode, methodBrief, methodProblems };
  Object.assign(globalThis, module.exports);
}
