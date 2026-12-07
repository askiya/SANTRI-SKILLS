// extension/stack-kit.js — Rakitan aplikasi: Frontend, Backend, Database, File, dan seberapa kuat gabungannya.
// Id rakitan: `frontend.database`, ditambah `.live` bila layarnya berubah langsung. `dasar` = semuanya di Google.
'use strict';

// Angka kuota: dokumentasi resmi tiap layanan, dicek 7 Desember 2026. Tautannya di docs/superpowers/specs/2026-12-07-rakit-stack-design.md.
const FRONTS = {
  cloudflare: {
    name: 'Cloudflare Pages', short: 'Cloudflare', tag: 'Cocok untuk usaha', good: true, home: 'https://dash.cloudflare.com/?to=/:account/workers-and-pages',
    visits: 'Tampilannya tanpa batas kuota. Permintaan datanya sampai 100.000 per hari.',
    update: 'Cloudflare: buka proyeknya, klik Create a new deployment, lalu tarik ZIP-nya.',
  },
  vercel: {
    name: 'Vercel', short: 'Vercel', tag: 'Pribadi atau belajar', home: 'https://vercel.com/drop', dash: 'https://vercel.com/dashboard',
    visits: 'Kuota kirim data 100 GB per bulan. Paket gratisnya tidak boleh untuk usaha.',
    update: 'Vercel: ekstrak ZIP-nya, buka proyeknya, lalu tarik foldernya ke halaman itu.',
  },
  netlify: {
    name: 'Netlify', short: 'Netlify', tag: 'Kuota kecil', home: 'https://app.netlify.com/drop', dash: 'https://app.netlify.com',
    visits: '300 kredit per bulan, dan sekali unggah memakai 15. Situsnya mati bila kredit habis.',
    update: 'Netlify: ekstrak ZIP-nya, buka Deploys di proyeknya, lalu tarik foldernya ke kotak paling bawah.',
  },
  github: {
    name: 'GitHub Pages', short: 'GitHub', tag: 'Pribadi atau belajar',
    visits: 'Kuota kirim data sekitar 100 GB per bulan. Tidak boleh untuk toko online atau mengirim password.',
    update: 'GitHub: ekstrak ZIP-nya, klik Add file, Upload files, tarik semua file, lalu Commit changes.',
  },
};

const DBS = {
  sheets: { name: 'Google Sheets', tag: 'Paling mudah' },
  supabase: { name: 'Supabase', tag: 'Data besar' },
};

const PACKS = [
  { id: 'cloudflare.sheets', title: 'Usaha di HP', fit: 'Kasir, absensi, dan booking' },
  { id: 'cloudflare.supabase', title: 'Usaha dengan data besar', fit: 'Transaksi yang terus bertambah' },
  { id: 'cloudflare.sheets.live', title: 'Layar antrean', fit: 'Antrean dan pesanan dapur' },
  { id: 'cloudflare.supabase.live', title: 'Paket lengkap', fit: 'Data besar dan layar langsung' },
  { id: 'vercel.supabase', title: 'Vercel dan Supabase', fit: 'Portofolio dan latihan' },
  { id: 'github.sheets', title: 'Belajar di GitHub', fit: 'Katalog atau latihan tanpa login' },
];

// Id metode versi 0.7.
const OLD_METHODS = { hp: 'github.sheets', sb: 'github.supabase', live: 'github.sheets.live', ramai: 'cloudflare.sheets', lengkap: 'cloudflare.supabase.live' };

/** { front, db, live } atau null bila Dasar atau tidak dikenal. */
function parseStack(id) {
  const key = String(id || '');
  const [front, db, live, more] = (Object.hasOwn(OLD_METHODS, key) ? OLD_METHODS[key] : key).split('.');
  if (!Object.hasOwn(FRONTS, front) || !Object.hasOwn(DBS, db) || (live !== undefined && live !== 'live') || more !== undefined) return null;
  return { front, db, live: live === 'live' };
}

const stackId = ({ front, db, live }) => `${front}.${db}${live ? '.live' : ''}`;

/** Gerbang yang sudah terpasang sejak awal pada rakitan ini. */
function methodParts(method) {
  const s = parseStack(method);
  return s ? ['hp', s.front === 'cloudflare' && 'ramai', s.db === 'supabase' && 'sb', s.live && 'live'].filter(Boolean) : [];
}

/** Label yang dilihat member. `front` kosong berarti tampilannya masih di Apps Script. */
function stackRows({ front, db, live }) {
  return [
    ['Frontend', FRONTS[front]?.name || 'Apps Script'],
    ['Backend', 'Apps Script'],
    ['Database', DBS[db].name],
    ['File', 'Google Drive'],
    ...(live ? [['Layar langsung', 'Firebase']] : []),
  ];
}

const stackLine = ({ front, db, live }) => [FRONTS[front]?.short, 'Apps Script', db === 'supabase' ? 'Supabase' : 'Sheets', live && 'Firebase'].filter(Boolean).join(' + ');

/** Seberapa kuat satu rakitan. Yang diberi "perkiraan" atau "kira-kira" adalah hitungan kami, sisanya kuota resmi paket gratis. */
function scaleOf({ front, db, live }) {
  const sb = db === 'supabase';
  const users = sb && !live ? 50 : 20;
  return {
    users,
    rows: [
      ['Cocok untuk', `Sekitar ${users} orang yang memakainya bersamaan (perkiraan).`],
      ['Data', sb ? '500 MB gratis, kira-kira ratusan ribu baris.' : 'Nyaman sampai kira-kira 20.000 baris per sheet.'],
      ['Serentak', 'Apps Script mengerjakan paling banyak 30 permintaan bersamaan. Selebihnya gagal dan perlu diulang.'],
      ...(front ? [['Pengunjung', FRONTS[front].visits]] : []),
      ...(live ? [['Layar langsung', 'Firebase menerima 100 layar. Nyamannya kira-kira 20, karena setiap perubahan membuat semua layar mengambil data lagi.']] : []),
      ['Penuh duluan', sb
        ? `Jatah Apps Script memanggil layanan luar: 20.000 kali per hari di akun Gmail. Itu kira-kira ${live ? '1.000 perubahan data per hari dengan 10 layar terbuka' : '5.000 aksi per hari'}.`
        : 'Google Sheets. Daftar dan laporan mulai lambat di puluhan ribu baris.'],
      ['Naik kelas', [
        sb ? 'Pakai akun Google Workspace, jatahnya jadi 100.000 kali per hari. Data di atas 500 MB butuh Supabase berbayar. Lebih besar lagi, aplikasinya perlu server sendiri.'
          : 'Pindahkan datanya lewat Gerbang Supabase. Tampilannya tetap sama.',
        front && front !== 'cloudflare' && 'Untuk usaha, pindahkan tampilannya ke Cloudflare.',
      ].filter(Boolean).join(' ')],
    ],
  };
}

if (typeof module !== 'undefined') {
  module.exports = { FRONTS, DBS, PACKS, parseStack, stackId, methodParts, stackRows, stackLine, scaleOf };
  Object.assign(globalThis, module.exports);
}
