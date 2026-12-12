// extension/workflows.js — Interactive step-by-step workflows for Santri Skills side panel.
// Zero dependencies, Chrome Web Store compliant (no eval, no remote scripts, HTTPS-only navigation).
'use strict';

const WORKFLOW_AI_URLS = {
  gemini: 'https://gemini.google.com/app',
  chatgpt: 'https://chatgpt.com/',
  claude: 'https://claude.ai/new',
};

// Santriverse Apps Script skills the 7-fase workflow calls, in phase order.
const FASE_SKILLS = ['apps-script-prd', 'apps-script-ui-ux', 'apps-script-web-app', 'apps-script-security',
  'apps-script-security-reliability', 'apps-script-testing', 'apps-script-clasp-deployment'];

const BUSINESS_MODULES = {
  'spp-payment': {
    label: 'Tagihan SPP & Payment Gateway (Midtrans / Xendit)',
    portalUrl: 'https://dashboard.sandbox.midtrans.com/',
    portalLabel: 'Buka Dashboard Midtrans Sandbox',
    scriptProps: ['MIDTRANS_SERVER_KEY', 'MIDTRANS_CLIENT_KEY', 'HMAC_SECRET', 'ADMIN_PIN_HASH'],
    prompt:
      'Tambahkan modul Tagihan SPP & Pembayaran (apps-script-payments-billing / gas-tagihan-pembayaran) untuk "{{appName}}":\n' +
      '1. Bulk billing bulanan (1 baris per siswa per periode) + dukungan potongan/beasiswa & cicilan.\n' +
      '2. Fitur GrupBayar: 1 bukti transfer melunasi beberapa tagihan sekaligus dengan verifikasi atomik 1-klik (LockService + idempotency reqId).\n' +
      '3. Webhook Midtrans/Xendit/Tripay di doPost() dengan verifikasi signature konstan-waktu & simpan semua API Key di PropertiesService.getScriptProperties() (nol secret di kode).\n' +
      '4. Kuitansi PDF client-side jsPDF lengkap dengan QR verifikasi HMAC.',
  },
  'thermal-pos': {
    label: 'Struk Kasir & Resi Thermal 58mm / 80mm',
    portalUrl: 'https://script.google.com/home',
    portalLabel: 'Buka Google Apps Script',
    scriptProps: ['SHOP_NAME', 'SHOP_ADDRESS', 'HMAC_SECRET'],
    prompt:
      'Tambahkan modul Cetak Struk Thermal 58mm/80mm (apps-script-thermal-printing / gas-struk-resi-printer) untuk "{{appName}}":\n' +
      '1. Dukungan cetak langsung Web Bluetooth ESC/POS, fallback RawBT Android SPP, dan dialog @page browser.\n' +
      '2. Editor template direktif pemilik ([C], [LR], [B], [QR], [BAR], {{KEY}}) + preview langsung.\n' +
      '3. Barcode Code128, QR keaslian HMAC, ekspor PNG, dan bagikan teks struk ke WhatsApp.',
  },
  'qr-gps-absen': {
    label: 'Absensi Kamera QR / Barcode + Geofence GPS',
    portalUrl: 'https://script.google.com/home',
    portalLabel: 'Buka Google Apps Script',
    scriptProps: ['OFFICE_LAT', 'OFFICE_LNG', 'GEOFENCE_RADIUS_M', 'QR_HMAC_SECRET'],
    prompt:
      'Tambahkan modul Absensi QR & Geofence GPS (apps-script-qr-barcode-attendance) untuk "{{appName}}":\n' +
      '1. Scanner kamera mobile (html5-qrcode / BarcodeDetector) di host HTTPS (GitHub Pages/Cloudflare Pages, bukan iframe GAS agar izin kamera mulus).\n' +
      '2. QR dinamis bertanda tangan HMAC + validasi jarak Haversine GPS WAJIB di sisi server Apps Script.\n' +
      '3. Antrean offline di IndexedDB/localStorage + anti-duplikat check-in menggunakan CacheService/LockService.',
  },
  'wa-crm-fonnte': {
    label: 'CRM Kontak & Blast WhatsApp Anti-Ban (Fonnte)',
    portalUrl: 'https://md.fonnte.com/',
    portalLabel: 'Buka Dashboard Fonnte',
    scriptProps: ['FONNTE_TOKEN', 'WA_OPT_OUT_KEYWORD', 'WA_BATCH_SIZE'],
    prompt:
      'Tambahkan modul CRM & Broadcast WhatsApp Anti-Ban (apps-script-crm-broadcast / gas-notifikasi-wa-crm) untuk "{{appName}}":\n' +
      '1. Sinkronisasi kontak multi-sumber dengan deduplikasi, tag segmentasi, dan normalisasi nomor Indonesia 3-titik (08 -> 62).\n' +
      '2. Validasi nomor via Fonnte /validate + Outbox queue non-blocking dengan pointer hemat eksekusi.\n' +
      '3. Pengiriman bertahap (batch 10/20/50) dengan jeda acak 3-8 detik, lease-cache anti-tumpuk, toggle event 2-lapis, dan wajib hormati Opt-Out.',
  },
  'doc-engine-qr': {
    label: 'Doc Engine: Rapor, Sertifikat & Surat Resmi + QR',
    portalUrl: 'https://docs.google.com/',
    portalLabel: 'Buka Google Docs (Template)',
    scriptProps: ['TEMPLATE_FOLDER_ID', 'OUTPUT_FOLDER_ID', 'SIGN_HMAC_SECRET', 'APPROVER_PIN_HASH'],
    prompt:
      'Tambahkan modul Doc Engine Dokumen Resmi (apps-script-documents / gas-doc-engine) untuk "{{appName}}":\n' +
      '1. Auto-scan placeholder {{...}} dari template Google Docs/Slides untuk membentuk form input otomatis.\n' +
      '2. Approval multi-slot (Google Auth + PIN) sebelum status terkunci menjadi TERBIT (immutability).\n' +
      '3. Hash SHA-256 PDF + QR verifikasi publik berbasis HMAC, penyimpanan folder Drive rapi (tanpa ANYONE_WITH_LINK untuk dokumen sensitif).',
  },
  'migrasi-backup': {
    label: 'Migrasi Database Sheets Aman + Backup Drive',
    portalUrl: 'https://drive.google.com/',
    portalLabel: 'Buka Google Drive (Folder Backup)',
    scriptProps: ['BACKUP_FOLDER_ID', 'LEGACY_SPREADSHEET_ID', 'BACKUP_RETENTION_DAYS'],
    prompt:
      'Tambahkan modul Migrasi & Backup Otomatis (apps-script-data-migration-backup / gas-migrasi-database) untuk "{{appName}}":\n' +
      '1. Upgrade non-destruktif Spreadsheet-to-Spreadsheet dengan pemetaan berbasis header, upsert idempoten, Dry-Run preview, dan delta-sync.\n' +
      '2. Snapshot terjadwal JSON/CSV ke folder Google Drive privat dengan rotasi retensi otomatis + prosedur uji restore.\n' +
      '3. Impor/ekspor CSV & XLSX aman dari formula injection (escape awalan =, +, -, @).',
  },
};

function isAllowedWorkflowUrl(url) {
  if (typeof url !== 'string' || !url.trim()) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function sanitizeSlug(value, fallback = '') {
  const cleaned = String(value || '')
    .trim()
    .replace(/^https?:\/\/[^/]+\//i, '')
    .replace(/^\/+|\/+$/g, '')
    .replace(/\s+/g, '-');
  return cleaned || fallback;
}

function validateGasExecUrl(raw) {
  const clean = String(raw || '').trim();
  if (!clean) return { ok: false, clean: '', error: 'URL Web App GAS belum diisi.', pingUrl: '' };
  let parsed;
  try {
    parsed = new URL(clean);
  } catch {
    return { ok: false, clean, error: 'Format URL tidak valid. Harus diawali https://script.google.com/macros/s/.../exec', pingUrl: '' };
  }
  if (parsed.protocol !== 'https:' || parsed.hostname !== 'script.google.com') {
    return { ok: false, clean, error: 'URL harus berasal dari https://script.google.com/macros/s/.../exec', pingUrl: '' };
  }
  if (/\/dev(?:[/?#]|$)/.test(parsed.pathname)) {
    return { ok: false, clean, error: 'Ini URL /dev (test deployment). Pakai URL Deployment baru yang berakhiran /exec.', pingUrl: '' };
  }
  if (!/\/macros\/s\/[^/]+\/exec$/.test(parsed.pathname)) {
    return { ok: false, clean, error: 'URL Apps Script harus berakhiran /exec (contoh: https://script.google.com/macros/s/AKfy.../exec).', pingUrl: '' };
  }
  const sep = clean.includes('?') ? '&' : '?';
  return { ok: true, clean, error: '', pingUrl: `${clean}${sep}action=ping` };
}

function validateWebUrl(raw) {
  const clean = String(raw || '').trim().replace(/\/+$/, '');
  if (!clean) return { ok: false, clean: '', origin: '', error: 'URL Web App belum diisi.' };
  let parsed;
  try {
    parsed = new URL(clean);
  } catch {
    return { ok: false, clean, origin: '', error: 'URL Web App harus diawali https:// (contoh: https://username.github.io/app).' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, clean, origin: '', error: 'Web App PWA & Google Login wajib memakai HTTPS.' };
  }
  return { ok: true, clean, origin: parsed.origin, error: '' };
}

function validateGoogleClientId(raw) {
  const clean = String(raw || '').trim();
  if (!clean) return { ok: true, clean: '', warning: '' };
  if (!clean.endsWith('.apps.googleusercontent.com')) {
    return { ok: false, clean, warning: 'Client ID Google biasanya berakhiran .apps.googleusercontent.com' };
  }
  return { ok: true, clean, warning: '' };
}

function originOf(url) {
  try {
    const parsed = new URL(String(url || '').trim());
    return parsed.protocol === 'https:' ? parsed.origin : '';
  } catch {
    return '';
  }
}

function buildConfigJs(vars) {
  const gas = vars.gasUrl || 'https://script.google.com/macros/s/GANTI_DENGAN_ID_DEPLOYMENT/exec';
  const cid = vars.clientId || '';
  const app = vars.appName || 'Santriverse App';
  return [
    `// config.js — Konfigurasi Frontend ${app}`,
    'window.APP_CONFIG = {',
    `  APP_NAME: ${JSON.stringify(app)},`,
    `  GAS_API_URL: ${JSON.stringify(gas)},`,
    `  GOOGLE_CLIENT_ID: ${JSON.stringify(cid)},`,
    '};',
  ].join('\n');
}

function buildGitCommands(vars) {
  const user = vars.ghUser || 'USERNAME_GITHUB';
  const repo = vars.ghRepo || 'nama-repo-app';
  return [
    'git init',
    'git add .',
    'git commit -m "Deploy web app pertama"',
    'git branch -M main',
    `git remote add origin https://github.com/${user}/${repo}.git`,
    'git push -u origin main',
  ].join('\n');
}

function computeDerivedVars(rawVars = {}) {
  const v = { ...rawVars };
  const appName = String(v.appName || '').trim() || 'Aplikasi Santriverse';
  const ghUser = sanitizeSlug(v.ghUser, '');
  const ghRepo = sanitizeSlug(v.ghRepo, '');
  const gasCheck = validateGasExecUrl(v.gasUrl);
  const autoWebUrl = ghUser && ghRepo ? `https://${ghUser}.github.io/${ghRepo}` : '';
  const effectiveWebUrl = String(v.webUrl || '').trim().replace(/\/+$/, '') || autoWebUrl;
  const webCheck = validateWebUrl(effectiveWebUrl);
  const cidCheck = validateGoogleClientId(v.clientId);

  const aiPlatform = WORKFLOW_AI_URLS[v.aiPlatform] ? v.aiPlatform : 'gemini';
  const aiUrl = WORKFLOW_AI_URLS[aiPlatform];
  const domainPreset = String(v.domainPreset || 'Pesantren & Madrasah').trim();
  const densityDial = String(v.densityDial || '8 — Padat (Dashboard / Kasir)').trim();

  const supabaseUrl = String(v.supabaseUrl || '').trim().replace(/\/+$/, '') || 'https://PROJECT_REF.supabase.co';
  const supabaseAnonKey = String(v.supabaseAnonKey || '').trim() || 'PASTE_SUPABASE_ANON_KEY';
  const firebaseProjectId = sanitizeSlug(v.firebaseProjectId, 'nama-proyek-firebase');
  const workerName = sanitizeSlug(v.workerName, 'santri-gas-proxy');
  const kvNamespaceId = String(v.kvNamespaceId || '').trim() || 'PASTE_KV_NAMESPACE_ID';

  const modKey = BUSINESS_MODULES[v.businessModule] ? v.businessModule : 'spp-payment';
  const mod = BUSINESS_MODULES[modKey];

  const ghRepoUrl = ghUser && ghRepo ? `https://github.com/${ghUser}/${ghRepo}` : 'https://github.com/new';
  const ghPagesSettingsUrl = ghUser && ghRepo
    ? `https://github.com/${ghUser}/${ghRepo}/settings/pages`
    : 'https://github.com/';

  // {{s_apps_script_prd}} etc.: how this AI calls each 7-fase skill (same as skill-guides.js callFor; ZIP titles are the title-cased slug).
  const skillCalls = Object.fromEntries(FASE_SKILLS.map((slug) => [`s_${slug.replace(/-/g, '_')}`,
    aiPlatform === 'chatgpt' ? '@' + slug.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ')
      : aiPlatform === 'claude' ? `Gunakan skill ${slug}.` : '/' + slug]));

  const derived = {
    ...v,
    ...skillCalls,
    appName,
    ghUser: ghUser || 'USERNAME_GITHUB',
    ghRepo: ghRepo || 'nama-repo-app',
    gasUrl: gasCheck.clean || 'https://script.google.com/macros/s/GANTI_ID_DEPLOYMENT/exec',
    gasUrlValid: gasCheck.ok,
    gasUrlError: gasCheck.error,
    pingUrl: gasCheck.pingUrl || '',
    webUrl: effectiveWebUrl || 'https://USERNAME_GITHUB.github.io/nama-repo-app',
    webUrlValid: webCheck.ok,
    origin: webCheck.origin || (ghUser ? `https://${ghUser}.github.io` : 'https://USERNAME_GITHUB.github.io'),
    clientId: cidCheck.clean,
    clientIdWarning: cidCheck.warning,
    ghRepoUrl,
    ghPagesSettingsUrl,
    aiPlatform,
    aiUrl,
    domainPreset,
    densityDial,
    supabaseUrl,
    supabaseAnonKey,
    firebaseProjectId,
    workerName,
    kvNamespaceId,
    businessModule: modKey,
    moduleLabel: mod.label,
    modulePortalUrl: mod.portalUrl,
    modulePortalLabel: mod.portalLabel,
    moduleScriptProps: mod.scriptProps.join('\n'),
    modulePrompt: mod.prompt.replace(/\{\{appName\}\}/g, appName),
  };

  derived.configJs = buildConfigJs(derived);
  derived.gitCommands = buildGitCommands({ ...derived, ghUser, ghRepo });
  return derived;
}

function fillTemplate(template, derivedVars) {
  if (typeof template !== 'string') return '';
  return template.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (_, key) => {
    const val = derivedVars[key];
    return val === undefined || val === null ? '' : String(val);
  });
}

const WORKFLOWS = [
  {
    id: 'gas-fullstack-pwa',
    title: 'Pasang App GAS Fullstack + PWA',
    badge: 'Populer',
    duration: '15–20 mnt',
    summary: 'Panduan lengkap seperti TutorTrack: Backend Apps Script + Drop ZIP File Station + GitHub Pages PWA + Google Login.',
    hasFileStation: true,
    fields: [
      { key: 'appName', label: 'Nama Aplikasi', placeholder: 'Contoh: SPP Pesantren Al-Ikhlas', type: 'text' },
      { key: 'gasUrl', label: 'URL Web App GAS (/exec)', placeholder: 'https://script.google.com/macros/s/.../exec', type: 'url', validator: 'gas' },
      { key: 'ghUser', label: 'Username GitHub', placeholder: 'contoh: santriverse', type: 'text' },
      { key: 'ghRepo', label: 'Nama Repository GitHub', placeholder: 'contoh: spp-pesantren', type: 'text' },
      { key: 'webUrl', label: 'URL Web App (opsional, otomatis dari GitHub)', placeholder: 'https://username.github.io/repo', type: 'url' },
      { key: 'clientId', label: 'Google OAuth Client ID (opsional)', placeholder: '12345-xxxx.apps.googleusercontent.com', type: 'text' },
    ],
    stages: [
      {
        id: 'stage-a',
        code: 'A',
        title: 'Backend Google Apps Script',
        steps: [
          {
            id: 'a1',
            title: 'Buat Spreadsheet & buka editor Apps Script',
            desc: 'Spreadsheet menjadi database utama. Klik tombol di bawah untuk langsung membuat Spreadsheet kosong, lalu buka menu Ekstensi → Apps Script.',
            openUrl: 'https://sheets.new',
            openLabel: 'Buat Spreadsheet Baru ↗',
            tip: 'Beri nama Spreadsheet sesuai nama proyek (misal: DB {{appName}}) agar mudah dicari di Google Drive.',
          },
          {
            id: 'a2',
            title: 'Aktifkan file manifes appsscript.json',
            desc: 'Di editor Apps Script, klik ikon gerigi (Setelan Proyek) di menu kiri, lalu centang "Tampilkan file manifes appsscript.json di editor".',
            bullets: [
              'Kembali ke tab Editor (< >) di kiri atas.',
              'Pastikan appsscript.json sekarang terlihat di daftar file.',
            ],
          },
          {
            id: 'a3',
            title: 'Tempel semua file backend lewat Drop ZIP Station',
            desc: 'Tarik file ZIP proyek ke kotak File Station di atas. Ikuti tombol kuning 1-klik: ① Salin nama → ② Salin isi → ③ Sudah, lanjut — sampai 100% file masuk ke Apps Script.',
            bullets: [
              'appsscript.json ditimpa isinya langsung (tidak perlu klik tanda +).',
              'Untuk file .gs lainnya: klik tombol + → Skrip → tempel nama → tempel isi → Ctrl+S.',
            ],
          },
          {
            id: 'a4',
            title: 'Isi Properti Skrip (Rahasia) & jalankan setup awal',
            desc: 'Jangan pernah menaruh API Key / TOKEN_SECRET di kode! Masukkan di Setelan Proyek → Properti Skrip (aturan R1–R13), lalu pilih fungsi inisialisasi (mis. setupAppEnvironment) dan klik Jalankan.',
            bullets: [
              'Jika muncul peringatan Google belum diverifikasi → klik Lanjutan → Buka proyek (tidak aman) → Izinkan.',
              'Pastikan tab sheet database otomatis terbentuk di Spreadsheet.',
            ],
          },
          {
            id: 'a5',
            title: 'Deploy Web App & tes koneksi /exec',
            desc: 'Klik Terapkan → Deployment baru → Jenis: Aplikasi Web → Jalankan sebagai: Saya → Yang memiliki akses: Siapa saja → Terapkan. Salin URL /exec ke form di atas, lalu klik Tes Koneksi.',
            openUrlTpl: '{{pingUrl}}',
            openLabel: 'Tes Koneksi /exec?action=ping ↗',
            requiresValidGas: true,
            tip: 'Jika browser menampilkan JSON { "ok": true } atau respon API valid, backend Apps Script sudah aktif!',
          },
        ],
      },
      {
        id: 'stage-b',
        code: 'B',
        title: 'Frontend PWA di GitHub Pages',
        steps: [
          {
            id: 'b1',
            title: 'Buat repository GitHub baru',
            desc: 'Buka GitHub, isi Repository name sesuai form ({{ghRepo}}), pilih Public (wajib untuk GitHub Pages gratis), lalu klik Create repository.',
            openUrl: 'https://github.com/new',
            openLabel: 'Buat Repo di GitHub ↗',
          },
          {
            id: 'b2',
            title: 'Salin config.js (otomatis terisi dari form)',
            desc: 'Simpan isi di bawah sebagai file config.js di folder frontend kamu agar langsung terhubung ke backend GAS.',
            copyTpl: '{{configJs}}',
            copyLabel: 'Salin config.js',
          },
          {
            id: 'b3',
            title: 'Push file frontend & aktifkan GitHub Pages',
            desc: 'Upload file HTML/CSS/JS/manifest.json/sw.js (atau jalankan perintah git di bawah), lalu buka Settings → Pages dan set Branch: main → /(root) → Save.',
            copyTpl: '{{gitCommands}}',
            copyLabel: 'Salin Perintah Git',
            openUrlTpl: '{{ghPagesSettingsUrl}}',
            openLabel: 'Buka Settings → Pages ↗',
          },
        ],
      },
      {
        id: 'stage-c',
        code: 'C',
        title: 'Google Sign-In OAuth (Opsional)',
        steps: [
          {
            id: 'c1',
            title: 'Buat OAuth Client ID Web di Google Cloud',
            desc: 'Lewati tahap ini bila aplikasi memakai login username/PIN sendiri. Bila pakai Google Sign-In, buka Credentials → Create Credentials → OAuth client ID → Web application.',
            openUrl: 'https://console.cloud.google.com/apis/credentials',
            openLabel: 'Buka Google Cloud Credentials ↗',
          },
          {
            id: 'c2',
            title: 'Tempel Authorized JavaScript origin',
            desc: 'Salin origin HTTPS di bawah (tanpa path belakang!) lalu tempel di bagian Authorized JavaScript origins pada Google Cloud. Setelah Client ID jadi, isi di form atas dan perbarui config.js.',
            copyTpl: '{{origin}}',
            copyLabel: 'Salin Origin HTTPS',
          },
        ],
      },
      {
        id: 'stage-d',
        code: 'D',
        title: 'Uji Live & Pasang PWA di HP',
        steps: [
          {
            id: 'd1',
            title: 'Buka aplikasi live & instal ke layar utama HP',
            desc: 'Tunggu 1–2 menit setelah GitHub Pages aktif, lalu buka URL Web App kamu. Di Chrome Android klik menu ⋮ → Instal aplikasi; di Safari iOS klik Bagikan → Tambah ke Layar Utama.',
            openUrlTpl: '{{webUrl}}',
            openLabel: 'Buka Web App Live ↗',
          },
        ],
      },
    ],
  },

  {
    id: 'santriverse-7-fase',
    title: 'Bangun App 7 Fase Santriverse (AI)',
    badge: '7 Fase',
    duration: '20–40 mnt',
    summary: 'Panduan 1-klik menggerakkan Gemini, ChatGPT, atau Claude melewati 7 fase resmi Santriverse dengan skill Apps Script Santriverse di setiap fase (PRD → UI Anti-Slop → Build → Keamanan & Keandalan → Tes → Deploy).',
    hasFileStation: false,
    fields: [
      { key: 'appName', label: 'Nama / Ide Aplikasi', placeholder: 'Contoh: Absensi Tahfidz & Laporan Wali', type: 'text' },
      {
        key: 'aiPlatform',
        label: 'Platform AI Tujuan',
        type: 'select',
        options: [
          { value: 'gemini', label: 'Google Gemini (Direkomendasikan)' },
          { value: 'chatgpt', label: 'ChatGPT' },
          { value: 'claude', label: 'Claude' },
        ],
      },
      {
        key: 'domainPreset',
        label: 'Domain & Preset Warna',
        type: 'select',
        options: [
          { value: 'Pesantren & Madrasah', label: 'Pesantren & Madrasah (Hijau Zamrud + RTL Arab)' },
          { value: 'Toko & Kasir UMKM', label: 'Toko & Kasir UMKM (Biru Cobalt / Hangat)' },
          { value: 'Koperasi & Keuangan', label: 'Koperasi & Keuangan (Teal Profesional)' },
          { value: 'Sekolah & Tahfidz', label: 'Sekolah & Tahfidz (Sage & Emas)' },
          { value: 'Klinik & Layanan', label: 'Klinik & Layanan (Biru Medis Bersih)' },
        ],
      },
      {
        key: 'densityDial',
        label: 'Kepadatan UI (Design Dial)',
        type: 'select',
        options: [
          { value: '8 — Padat (Dashboard / Kasir)', label: 'Density 8 — Padat (Dashboard / Kasir)' },
          { value: '5 — Seimbang (CRUD Admin)', label: 'Density 5 — Seimbang (CRUD Admin)' },
          { value: '3 — Lega (Portal / Landing)', label: 'Density 3 — Lega (Portal / Landing)' },
        ],
      },
    ],
    stages: [
      {
        id: 'f1',
        code: '1',
        title: 'Fase 1 — PRD & Scope',
        steps: [
          {
            id: 'f1-1',
            title: 'Buka AI & kirim Prompt Fase 1 (PRD)',
            desc: 'Pasang dulu skill Apps Script Santriverse dari tab Katalog: apps-script-prd, apps-script-ui-ux, apps-script-web-app, apps-script-security, apps-script-security-reliability, apps-script-testing, apps-script-clasp-deployment. Lalu buka AI pilihan dan tempel prompt ini.',
            openUrlTpl: '{{aiUrl}}',
            openLabel: 'Buka AI di Browser ↗',
            copyTpl:
              '{{s_apps_script_prd}} Saya ingin membangun aplikasi Google Apps Script: "{{appName}}" (domain: {{domainPreset}}).\n' +
              'Jalankan FASE 1 (PRD) terlebih dahulu:\n' +
              '1. Berikan 4-6 pertanyaan pilihan ganda (A-D dengan rekomendasi) untuk mengunci scope MVP, role user, dan inventaris sheet Google Sheets.\n' +
              '2. Jangan tulis kode dulu sebelum PRD disetujui.',
            copyLabel: 'Salin Prompt Fase 1 (PRD)',
          },
        ],
      },
      {
        id: 'f2',
        code: '2',
        title: 'Fase 2 — UI/UX Anti-Slop & Preview',
        steps: [
          {
            id: 'f2-1',
            title: 'Kunci DESIGN.md, 3 Dial & preview.html',
            desc: 'Setelah PRD disetujui, kirim prompt ini agar tampilan bersih, asli, tidak seperti template AI generik, dan siap dilihat di preview.html.',
            copyTpl:
              '{{s_apps_script_ui_ux}} PRD disetujui. Lanjut FASE 2 (UI/UX & Design System) untuk "{{appName}}":\n' +
              '- Domain preset: {{domainPreset}} | Density Dial: {{densityDial}}.\n' +
              '- Tetapkan 5-Line Direction (Product · Character · World · Moments · Signature) tanpa kata kosong ("modern/clean/sleek").\n' +
              '- Wajib Anti-AI-Slop: nol purple glow, nol emoji sebagai ikon, nol transition-all, nol sapaan "Welcome back", kontras >= 4.5:1.\n' +
              '- Bila ada teks Arab/ayat/kitab, wajib dir="rtl", <bdi>, letter-spacing: 0, dan font Amiri / Noto Naskh Arabic.\n' +
              '- Hasilkan DESIGN.md + 1 file preview.html agar saya bisa cek tampilan sebelum coding penuh.',
            copyLabel: 'Salin Prompt Fase 2 (UI/UX)',
          },
        ],
      },
      {
        id: 'f3',
        code: '3',
        title: 'Fase 3 & 4 — Arsitektur & Bangun Kode',
        steps: [
          {
            id: 'f3-1',
            title: 'Kirim Prompt Build GAS Modular + Aman',
            desc: 'Bangun backend Apps Script + frontend berdasarkan PRD & DESIGN.md dengan standar produksi Santriverse.',
            copyTpl:
              '{{s_apps_script_web_app}} Desain disetujui. Lanjut FASE 3 & 4 (Arsitektur & Implementasi) untuk "{{appName}}":\n' +
              '- Pisahkan backend menjadi file .gs rapi (appsscript.json, Config.gs, Auth.gs, Repo.gs, Api.gs) + frontend responsif (sidebar desktop + bottom-nav HP).\n' +
              '- Wajib batch read/write Sheets (nol getValue/setValue di dalam loop), CacheService/LockService, dan idempotency reqId.\n' +
              '- Semua rahasia wajib di PropertiesService.getScriptProperties() (aturan R1-R13), nol secret di kode.\n' +
              '- Selesaikan bertahap dengan Two-Stage Review (cek kesesuaian PRD lalu cek kualitas kode).',
            copyLabel: 'Salin Prompt Fase 3–4 (Build)',
          },
        ],
      },
      {
        id: 'f5',
        code: '5',
        title: 'Fase 5 — Audit Keamanan & Keandalan',
        steps: [
          {
            id: 'f5-1',
            title: 'Kirim Prompt Audit Keamanan',
            desc: 'Minta AI memverifikasi kode backend & HTML dengan metodologi Coverage Ledger, lalu perbaiki temuan risiko Tinggi.',
            copyTpl:
              '{{s_apps_script_security}} Lakukan FASE 5 (Security Audit) untuk seluruh kode "{{appName}}":\n' +
              '1. Petakan Coverage Ledger: appsscript.json (least-privilege scopes), semua fungsi publik, doGet/doPost, Script Properties, dan Drive sharing (nol ANYONE_WITH_LINK untuk file sensitif).\n' +
              '2. Pastikan nol hardcoded secret, nol eksekusi kode dinamis (eval / Function), nol Reflected XSS, nol e.headers di GAS, dan UrlFetchApp memakai muteHttpExceptions: true.\n' +
              '3. Laporkan temuan bernomor (Tinggi/Sedang/Rendah) lalu perbaiki yang Tinggi.',
            copyLabel: 'Salin Prompt Fase 5 (Keamanan)',
          },
          {
            id: 'f5-2',
            title: 'Kirim Prompt Aman & Kuat Saat Ramai',
            desc: 'Pastikan aplikasi tidak membuat data dobel, tidak saling tabrak, dan tidak kena batas kuota saat banyak pengguna membuka bersamaan.',
            copyTpl:
              '{{s_apps_script_security_reliability}} Lanjut audit keandalan "{{appName}}" untuk dipakai banyak orang sekaligus:\n' +
              '- Cek race condition (LockService), idempotency reqId, N+1 (getValue/fetch di dalam loop), caching, timeout 6 menit, retry exponential backoff, rate limiting, validasi payload, dan health check.\n' +
              '- Tandai topik yang tidak berlaku di Apps Script beserta alasannya.\n' +
              '- Laporkan temuan bernomor (Tinggi/Sedang/Rendah) lalu perbaiki yang Tinggi.',
            copyLabel: 'Salin Prompt Fase 5 (Keandalan)',
          },
        ],
      },
      {
        id: 'f6',
        code: '6',
        title: 'Fase 6 — Performa & Tes',
        steps: [
          {
            id: 'f6-1',
            title: 'Kirim Prompt Tes & Delivery Gate',
            desc: 'Minta AI menyiapkan tes alur utama dan Delivery Gate PASS/FAIL sebelum aplikasi dipasang.',
            copyTpl:
              '{{s_apps_script_testing}} Lakukan FASE 6 (Performa & Tes) untuk "{{appName}}":\n' +
              '1. Buat tes untuk fungsi server utama (validasi input, hak akses per peran, alur simpan data) dan cara menjalankannya.\n' +
              '2. Ukur bagian yang lambat (jumlah panggilan Sheets/UrlFetch) dan rapikan.\n' +
              '3. Susun Delivery Gate PASS/FAIL: login, setiap peran, form utama, data kosong, error, tampilan HP.',
            copyLabel: 'Salin Prompt Fase 6 (Tes)',
          },
        ],
      },
      {
        id: 'f7',
        code: '7',
        title: 'Fase 7 — Deploy Web App',
        steps: [
          {
            id: 'f7-1',
            title: 'Kirim Prompt Checklist Deploy',
            desc: 'Minta AI menyusun checklist rilis dan isi appsscript.json final sebelum kamu menerapkan aplikasi.',
            copyTpl:
              '{{s_apps_script_clasp_deployment}} Siapkan FASE 7 (Deploy) untuk "{{appName}}" tanpa clasp, lewat editor Apps Script di browser:\n' +
              '1. Tampilkan appsscript.json final (scope paling sedikit, webapp executeAs dan access sesuai PRD).\n' +
              '2. Daftar Properti Skrip yang wajib diisi (nama saja, tanpa nilai) dan fungsi setup yang dijalankan sekali.\n' +
              '3. Checklist rilis: Delivery Gate PASS, uji URL /exec di jendela samaran, dan cara rollback ke versi sebelumnya.',
            copyLabel: 'Salin Prompt Fase 7 (Deploy)',
          },
          {
            id: 'f7-2',
            title: 'Terapkan Web App & uji URL /exec',
            desc: 'Di editor Apps Script: Terapkan → Deployment baru → Jenis: Aplikasi Web → Jalankan sebagai: Saya → Yang memiliki akses: sesuai PRD → Terapkan → izinkan akses. Salin URL yang berakhiran /exec, lalu buka di jendela samaran untuk uji alur utama.',
            openUrl: 'https://script.google.com/home',
            openLabel: 'Buka Apps Script ↗',
            tip: 'Update berikutnya: Terapkan → Kelola deployment → ikon pensil → Versi: Versi baru. URL /exec tetap sama, dan versi lama bisa dipilih lagi untuk rollback.',
          },
        ],
      },
    ],
  },

  {
    id: 'hybrid-supabase',
    title: 'Hybrid Combo 2: GAS + Supabase RLS',
    badge: 'Gratis $0',
    duration: '15 mnt',
    summary: 'Frontend baca kilat dari PostgreSQL Supabase (RLS read-only), sementara tulis/validasi lewat Google Apps Script ($0/bln).',
    hasFileStation: false,
    fields: [
      { key: 'appName', label: 'Nama Aplikasi', placeholder: 'Contoh: Katalog Produk & Pesanan', type: 'text' },
      { key: 'supabaseUrl', label: 'Supabase Project URL', placeholder: 'https://xxxx.supabase.co', type: 'url' },
      { key: 'supabaseAnonKey', label: 'Supabase Anon Key (Publik)', placeholder: 'eyJhbGciOiJIUzI1NiIs...', type: 'text' },
      { key: 'gasUrl', label: 'URL Web App GAS (/exec)', placeholder: 'https://script.google.com/macros/s/.../exec', type: 'url', validator: 'gas' },
    ],
    stages: [
      {
        id: 'supa-1',
        code: '1',
        title: 'Buat Proyek & Pasang RLS',
        steps: [
          {
            id: 's1',
            title: 'Buat proyek gratis di Supabase (Region Singapore)',
            desc: 'Buka Supabase Dashboard, buat proyek baru di region ap-southeast-1 (Singapore) agar latensi di Indonesia <60ms. Salin Project URL dan Anon Key ke form atas.',
            openUrl: 'https://supabase.com/dashboard',
            openLabel: 'Buka Supabase Dashboard ↗',
          },
          {
            id: 's2',
            title: 'Aktifkan RLS Read-Only di SQL Editor',
            desc: 'Jalankan pola SQL aman ini di SQL Editor Supabase. Frontend hanya boleh SELECT; semua INSERT/UPDATE/DELETE dilakukan oleh GAS menggunakan service_role key.',
            copyTpl:
              '-- Contoh RLS aman (Read-Only dari browser, Write khusus GAS)\n' +
              'CREATE TABLE IF NOT EXISTS items (\n' +
              '  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),\n' +
              '  title TEXT NOT NULL,\n' +
              '  status TEXT NOT NULL DEFAULT \'active\',\n' +
              '  created_at TIMESTAMPTZ NOT NULL DEFAULT now()\n' +
              ');\n' +
              'ALTER TABLE items ENABLE ROW LEVEL SECURITY;\n' +
              'DROP POLICY IF EXISTS "public_read_items" ON items;\n' +
              'CREATE POLICY "public_read_items" ON items FOR SELECT USING (true);',
            copyLabel: 'Salin SQL + RLS Aman',
          },
        ],
      },
      {
        id: 'supa-2',
        code: '2',
        title: 'Hubungkan GAS & Anti-Sleep',
        steps: [
          {
            id: 's3',
            title: 'Simpan service_role di Properti Skrip GAS',
            desc: 'Di Apps Script → Setelan Proyek → Properti Skrip, simpan SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY. Jangan pernah menaruh service_role di file HTML/JS frontend!',
            openUrl: 'https://script.google.com/home',
            openLabel: 'Buka Apps Script ↗',
            copyTpl:
              'SUPABASE_URL={{supabaseUrl}}\n' +
              'SUPABASE_SERVICE_ROLE_KEY=PASTE_DARI_PROJECT_SETTINGS_API',
            copyLabel: 'Salin Daftar Properti Skrip',
          },
          {
            id: 's4',
            title: 'Pasang Trigger Keep-Alive 6 Hari',
            desc: 'Supabase free tier akan pause jika idle 7 hari. Tempel fungsi ini di GAS lalu buat pemicu waktu (Time-driven) setiap 5–6 hari sekali.',
            copyTpl:
              'function keepAliveSupabase() {\n' +
              '  var props = PropertiesService.getScriptProperties();\n' +
              '  var url = props.getProperty("SUPABASE_URL") + "/rest/v1/items?select=id&limit=1";\n' +
              '  var key = props.getProperty("SUPABASE_SERVICE_ROLE_KEY");\n' +
              '  var res = UrlFetchApp.fetch(url, {\n' +
              '    headers: { apikey: key, Authorization: "Bearer " + key },\n' +
              '    muteHttpExceptions: true\n' +
              '  });\n' +
              '  Logger.log("Supabase ping HTTP " + res.getResponseCode());\n' +
              '}',
            copyLabel: 'Salin Fungsi Keep-Alive',
          },
        ],
      },
    ],
  },

  {
    id: 'hybrid-firebase',
    title: 'Hybrid Combo 3: GAS + Firestore Realtime',
    badge: 'Realtime',
    duration: '15 mnt',
    summary: 'Data live realtime (antrean kasir, presensi, status tagihan) lewat Firestore onSnapshot + kontrol penulisan aman di GAS.',
    hasFileStation: false,
    fields: [
      { key: 'appName', label: 'Nama Aplikasi', placeholder: 'Contoh: Antrean & Status Pesanan Live', type: 'text' },
      { key: 'firebaseProjectId', label: 'Firebase Project ID', placeholder: 'contoh: santri-kasir-live', type: 'text' },
      { key: 'gasUrl', label: 'URL Web App GAS (/exec)', placeholder: 'https://script.google.com/macros/s/.../exec', type: 'url', validator: 'gas' },
    ],
    stages: [
      {
        id: 'fb-1',
        code: '1',
        title: 'Firestore & Security Rules',
        steps: [
          {
            id: 'fb1',
            title: 'Aktifkan Cloud Firestore (Jakarta / Singapore)',
            desc: 'Buka Firebase Console, buat proyek, lalu pilih Build → Firestore Database → Create database (Production mode, lokasi asia-southeast2 Jakarta).',
            openUrl: 'https://console.firebase.google.com/',
            openLabel: 'Buka Firebase Console ↗',
          },
          {
            id: 'fb2',
            title: 'Pasang Firestore Security Rules anti-manipulasi',
            desc: 'Buka tab Rules di Firestore lalu tempel aturan ini agar browser tidak bisa menulis langsung (semua write wajib tervalidasi di GAS).',
            copyTpl:
              'rules_version = \'2\';\n' +
              'service cloud.firestore {\n' +
              '  match /databases/{database}/documents {\n' +
              '    match /public_feed/{docId} {\n' +
              '      allow read: if true;\n' +
              '      allow write: if false;\n' +
              '    }\n' +
              '    match /{document=**} {\n' +
              '      allow read, write: if false;\n' +
              '    }\n' +
              '  }\n' +
              '}',
            copyLabel: 'Salin Firestore Rules Aman',
          },
        ],
      },
      {
        id: 'fb-2',
        code: '2',
        title: 'Service Account di Apps Script',
        steps: [
          {
            id: 'fb3',
            title: 'Simpan Service Account di Properti Skrip',
            desc: 'Di Firebase → Project Settings → Service accounts → Generate new private key. Simpan client_email dan private_key ke Properti Skrip Apps Script (jangan pernah commit file JSON ke Git!).',
            openUrl: 'https://script.google.com/home',
            openLabel: 'Buka Apps Script ↗',
            copyTpl:
              'FIREBASE_PROJECT_ID={{firebaseProjectId}}\n' +
              'FIREBASE_CLIENT_EMAIL=firebase-adminsdk-xxx@{{firebaseProjectId}}.iam.gserviceaccount.com\n' +
              'FIREBASE_PRIVATE_KEY=-----BEGIN PRIVATE KEY-----\\n...\\n-----END PRIVATE KEY-----',
            copyLabel: 'Salin Daftar Properti Skrip',
          },
        ],
      },
    ],
  },

  {
    id: 'hybrid-cloudflare',
    title: 'Hybrid Combo 4: Cloudflare Worker + KV',
    badge: 'Anti-Limit',
    duration: '20 mnt',
    summary: 'Proxy Cloudflare Worker + KV Edge Cache di depan GAS: respon <50ms, bebas limit 30 user serentak, dan rahasia lewat _proxySecret.',
    hasFileStation: false,
    fields: [
      { key: 'workerName', label: 'Nama Cloudflare Worker', placeholder: 'santri-gas-proxy', type: 'text' },
      { key: 'gasUrl', label: 'URL Web App GAS (/exec)', placeholder: 'https://script.google.com/macros/s/.../exec', type: 'url', validator: 'gas' },
      { key: 'kvNamespaceId', label: 'KV Namespace ID (setelah create)', placeholder: 'tempel ID dari wrangler kv', type: 'text' },
    ],
    stages: [
      {
        id: 'cf-1',
        code: '1',
        title: 'Siapkan Worker & KV Namespace',
        steps: [
          {
            id: 'cf1',
            title: 'Login Cloudflare & buat KV Namespace',
            desc: 'Buka Cloudflare Dashboard untuk memastikan akun aktif, lalu jalankan perintah Wrangler di terminal folder Worker kamu.',
            openUrl: 'https://dash.cloudflare.com/',
            openLabel: 'Buka Cloudflare Dashboard ↗',
            copyTpl:
              'npx wrangler login\n' +
              'npx wrangler kv namespace create GAS_CACHE',
            copyLabel: 'Salin Perintah Wrangler',
          },
          {
            id: 'cf2',
            title: 'Salin konfigurasi wrangler.toml',
            desc: 'Tempel KV Namespace ID yang muncul ke form di atas, lalu simpan isi wrangler.toml ini.',
            copyTpl:
              'name = "{{workerName}}"\n' +
              'main = "src/worker.js"\n' +
              'compatibility_date = "2026-01-01"\n\n' +
              '[[kv_namespaces]]\n' +
              'binding = "GAS_CACHE"\n' +
              'id = "{{kvNamespaceId}}"',
            copyLabel: 'Salin wrangler.toml',
          },
        ],
      },
      {
        id: 'cf-2',
        code: '2',
        title: 'Secret _proxySecret & Deploy',
        steps: [
          {
            id: 'cf3',
            title: 'Set Worker Secrets & Properti Skrip GAS',
            desc: 'Ingat batasan GAS: Apps Script tidak bisa membaca HTTP headers (e.headers)! Worker mengirim _proxySecret di body JSON doPost, lalu GAS memverifikasinya dengan PROXY_SECRET di Script Properties.',
            copyTpl:
              'npx wrangler secret put GAS_WEB_APP_URL\n' +
              '# Tempel: {{gasUrl}}\n' +
              'npx wrangler secret put API_SECRET\n' +
              '# Buat string acak 32+ karakter, lalu simpan nilai SAMA PERSIS sebagai PROXY_SECRET di Apps Script!\n' +
              'npx wrangler deploy',
            copyLabel: 'Salin Perintah Secret & Deploy',
          },
        ],
      },
    ],
  },

  {
    id: 'gas-modul-bisnis',
    title: 'Pasang Modul Bisnis GAS (Siap Pakai)',
    badge: '6 Modul',
    duration: '10 mnt',
    summary: 'Pilih modul siap pakai dari KUMPULAN SKILLS & GAS MOD (SPP, Thermal 58/80mm, QR+GPS, WA Fonnte, Doc Engine, Migrasi Sheets).',
    hasFileStation: false,
    fields: [
      { key: 'appName', label: 'Nama Aplikasi Target', placeholder: 'Contoh: Sistem Pesantren Al-Falah', type: 'text' },
      {
        key: 'businessModule',
        label: 'Pilih Modul Bisnis',
        type: 'select',
        options: Object.entries(BUSINESS_MODULES).map(([value, m]) => ({ value, label: m.label })),
      },
    ],
    stages: [
      {
        id: 'mod-1',
        code: '1',
        title: 'Siapkan Portal & Rahasia Modul',
        steps: [
          {
            id: 'm1',
            title: 'Buka portal layanan untuk {{moduleLabel}}',
            desc: 'Siapkan API key / template / folder Drive yang dibutuhkan modul ini terlebih dahulu.',
            openUrlTpl: '{{modulePortalUrl}}',
            openLabel: '{{modulePortalLabel}} ↗',
          },
          {
            id: 'm2',
            title: 'Catat Properti Skrip yang wajib diisi di GAS',
            desc: 'Simpan seluruh kunci di bawah pada Apps Script → Setelan Proyek → Properti Skrip (aturan R1–R13, nol kunci di source code).',
            copyTpl: '{{moduleScriptProps}}',
            copyLabel: 'Salin Daftar Properti Skrip',
          },
        ],
      },
      {
        id: 'mod-2',
        code: '2',
        title: 'Terapkan Modul lewat AI Santriverse',
        steps: [
          {
            id: 'm3',
            title: 'Salin Prompt Modul Siap Tempel ke AI',
            desc: 'Tempel prompt ini di Gemini, ChatGPT, Claude, atau Antigravity untuk menambahkan modul lengkap sesuai standar Santriverse.',
            openUrl: 'https://gemini.google.com/app',
            openLabel: 'Buka Gemini ↗',
            copyTpl: '{{modulePrompt}}',
            copyLabel: 'Salin Prompt Modul',
          },
        ],
      },
    ],
  },
];

function getWorkflowById(id) {
  return WORKFLOWS.find(w => w.id === id) || null;
}

function listStepIds(workflow) {
  if (!workflow || !Array.isArray(workflow.stages)) return [];
  const ids = [];
  for (const st of workflow.stages) {
    for (const step of st.steps || []) ids.push(step.id);
  }
  return ids;
}

function workflowProgress(workflow, completedMap = {}) {
  const ids = listStepIds(workflow);
  const done = ids.filter(id => Boolean(completedMap[id])).length;
  const total = ids.length;
  const percent = total ? Math.round((done / total) * 100) : 0;
  return { done, total, percent };
}

if (typeof module !== 'undefined') {
  module.exports = {
    WORKFLOWS,
    BUSINESS_MODULES,
    WORKFLOW_AI_URLS,
    getWorkflowById,
    listStepIds,
    workflowProgress,
    computeDerivedVars,
    fillTemplate,
    validateGasExecUrl,
    validateWebUrl,
    validateGoogleClientId,
    originOf,
    isAllowedWorkflowUrl,
  };
}
