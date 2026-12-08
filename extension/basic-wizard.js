// extension/basic-wizard.js — Alur bangun aplikasi, satu tugas per scene.
// Urutan scene = urutan BASIC_SCENES. Default AI hemat limit: Gemini -> Gemini -> Claude.
'use strict';

if (typeof module !== 'undefined') { require('./stack-kit.js'); require('./safety-kit.js'); }

const BASIC_AI_TARGETS = {
  gemini: { id: 'gemini', label: 'Gemini', url: 'https://gemini.google.com/app', host: 'gemini.google.com', hint: 'Hemat limit & Canvas' },
  chatgpt: { id: 'chatgpt', label: 'ChatGPT', url: 'https://chatgpt.com/', host: 'chatgpt.com', hint: 'Plugins @Skill' },
  claude: { id: 'claude', label: 'Claude', url: 'https://claude.ai/new', host: 'claude.ai', hint: 'Artifacts preview langsung' },
};

const BASIC_CORE_SKILLS = [
  {
    key: 'archon',
    role: 'Bekal 1 · Arsitek PRD',
    defaultAi: 'gemini',
    title: 'ARCHON Architect (PRD)',
    aliases: ['archon-gemini-architect', 'archon-architect-artifacts', 'archon-system-architect'],
    keywords: ['archon'],
    commandByAi: { gemini: '/archon-gemini-architect', chatgpt: '@Archon', claude: 'Gunakan skill archon' },
  },
  {
    key: 'stitch',
    role: 'Bekal 2 · Peniru Gaya UI & Prompt Stitch',
    defaultAi: 'gemini',
    title: 'Stitch UI Cloner',
    aliases: ['stitch-ui-cloner-gemini', 'stitch-ui-cloner-artifacts', 'stitch-ui-cloner-chatgpt'],
    keywords: ['stitch'],
    commandByAi: { gemini: '/stitch-ui-cloner-gemini', chatgpt: '@Stitch UI Cloner', claude: 'Gunakan skill stitch-ui-cloner' },
  },
  {
    key: 'santriman',
    role: 'Bekal 3 · Pembangun Kode 3 File',
    defaultAi: 'claude',
    title: 'Santriman GAS Builder',
    aliases: ['santriman-gas-builder-artifacts', 'santriman-gas-webapp-builder', 'santriman-gas-builder-chatgpt'],
    keywords: ['santriman'],
    commandByAi: { gemini: '/santriman-gas-webapp-builder', chatgpt: '@Santriman', claude: 'Gunakan skill santriman-gas-builder-artifacts' },
  },
];

const IDEA_PRESETS = [
  'Aplikasi SPP & Absensi Pesantren',
  'Kasir & Stok Toko UMKM',
  'Absensi & Laporan Tahfidz',
];

// {ai} diganti nama AI yang dipilih untuk tahap itu (`stage`: prd | stitch | build).
const BASIC_SCENES = [
  { id: 'prd-skill', art: 'skill', stage: 'prd', skill: 'archon', bypass: 'archonBypassInstall', title: 'Pasang skill PRD dulu', text: 'ARCHON menyusun rencana fitur (PRD) aplikasimu, supaya AI tidak mengarang saat menulis kode.' },
  { id: 'idea', art: 'idea', title: 'Mau bikin aplikasi apa?', text: 'Tulis singkat saja. Nanti ARCHON yang menanyakan detailnya.' },
  { id: 'method', art: 'gates', nav: false, title: 'Mau dibangun dengan cara apa?', text: 'Baru pertama kali? Pilih Dasar. Nanti tetap bisa naik level.' },
  { id: 'pack', art: 'gates', nav: false, when: (st) => st.methodBy === 'pack', title: 'Pilih paketnya', text: 'Semuanya bisa dimulai dengan paket gratis.' },
  { id: 'rakit', art: 'stack', when: (st) => st.methodBy === 'rakit', title: 'Rakit aplikasimu', text: 'Frontend itu tampilannya, backend itu otaknya, database itu tempat datanya.' },
  { id: 'skala', art: 'stack', when: (st) => st.method !== 'dasar', next: 'Pakai ini', title: 'Seberapa kuat?', text: 'Angka ini untuk paket gratis. Kuotanya bisa berubah sewaktu-waktu.' },
  { id: 'prd-chat', art: 'chat', stage: 'prd', done: 'prdSent', title: 'Panggil ARCHON di {ai}', text: 'Prompt dari idemu ditulis otomatis. Kamu tinggal klik Kirim.' },
  { id: 'prd-save', art: 'paste', stage: 'prd', title: 'Tempel PRD-nya di sini', text: 'Jawab pertanyaan ARCHON di {ai} sampai PRD jadi, lalu salin hasilnya ke kotak ini.' },
  { id: 'pin', art: 'pins', done: 'pinOpened', next: 'Gambar sudah disimpan', title: 'Cari contoh tampilan', text: 'Simpan 1–3 gambar desain yang kamu suka dari Pinterest ke komputer.' },
  { id: 'stitch-skill', art: 'skill', stage: 'stitch', skill: 'stitch', bypass: 'stitchBypassInstall', title: 'Pasang skill peniru desain', text: 'Stitch UI Cloner mengubah gambar Pinterest tadi menjadi panduan desain.' },
  { id: 'design', art: 'design', stage: 'stitch', done: 'stitch1Sent', title: 'Ubah gambar jadi panduan desain', text: 'Setelah {ai} terbuka, lampirkan gambar Pinterest, lalu klik Kirim.' },
  { id: 'design-save', art: 'paste', stage: 'stitch', title: 'Tempel DESIGN.md di sini', text: 'Pastikan gambar Pinterest ikut terkirim. Setelah {ai} selesai, salin DESIGN.md ke kotak ini.' },
  { id: 'prompt', art: 'chat', stage: 'stitch', done: 'stitch2Sent', title: 'Minta prompt untuk Google Stitch', text: 'PRD kamu ikut disisipkan otomatis. Kamu tinggal klik Kirim di {ai}.' },
  { id: 'prompt-save', art: 'paste', stage: 'stitch', title: 'Tempel prompt Stitch di sini', text: 'Klik ikon salin di kotak prompt dari {ai}, lalu tempel di sini. Satu prompt ini berisi semua layar.' },
  { id: 'stitch', art: 'screens', done: 'stitchOpened', next: 'Frame sudah diunduh', title: 'Buat desainnya di Google Stitch', text: 'Buat proyek baru, lampirkan gambar Pinterest, tempel dua teks ini, klik Generate, lalu unduh Frame-nya.' },
  { id: 'build-skill', art: 'skill', stage: 'build', skill: 'santriman', bypass: 'buildBypassInstall', title: 'Pasang skill pembuat kode', text: 'Santriman menulis Kode.gs dan Index.html untuk aplikasimu.' },
  { id: 'build', art: 'code', stage: 'build', done: 'buildSent', title: 'Mulai bangun aplikasinya', text: 'PRD dan desainmu sudah disusun jadi satu prompt. Lampirkan Frame Stitch di {ai}, lalu klik Kirim.' },
  { id: 'acc-kode', art: 'code', stage: 'build', done: 'kodeAccDone', title: 'Tunggu Kode.gs selesai', text: 'Pastikan Frame Stitch ikut terkirim. Setelah {ai} selesai menulis Kode.gs, setujui supaya lanjut ke tampilan.' },
  { id: 'acc-index', art: 'screens', stage: 'build', done: 'indexAccDone', title: 'Cek tampilan aplikasinya', text: 'Lihat preview di {ai}. Kalau sudah cocok, setujui, lalu unduh Kode.gs dan Index.html.' },
  { id: 'files', art: 'files', title: 'Masukkan dua file hasilnya', text: 'Kode.gs dan Index.html akan dibersihkan dan dicek kelengkapannya.' },
  { id: 'aman', art: 'shield', stage: 'build', title: 'Aplikasimu sudah aman?', text: 'Kodenya dicek di komputermu sendiri. Klik satu baris untuk melihat artinya.' },
  { id: 'sheet', art: 'sheet', done: 'sheetsOpened', title: 'Buat Google Spreadsheet', text: 'Spreadsheet ini menjadi tempat data aplikasimu.' },
  { id: 'paste-kode', art: 'code', title: 'Tempel Kode.gs', text: 'Di Spreadsheet, buka Ekstensi, lalu Apps Script. Hapus isi Kode.gs, tempel yang baru, lalu tekan Ctrl+S.' },
  { id: 'paste-index', art: 'code', title: 'Tempel Index.html', text: 'Klik tanda +, pilih HTML, dan beri nama Index. Hapus isinya, tempel yang baru, lalu tekan Ctrl+S.' },
  { id: 'deploy', art: 'live', title: 'Nyalakan aplikasinya', text: 'Jalankan fungsi setupDatabase dan beri izin. Lalu klik Terapkan, Deployment baru, Aplikasi web, dan pilih akses Siapa saja.' },
  { id: 'url', art: 'paste', title: 'Tempel alamat aplikasinya', text: 'Salin URL berakhiran /exec dari jendela deployment.' },
  { id: 'done', art: 'done', title: 'Aplikasimu sudah online', text: 'Dari ide sampai bisa dibuka siapa saja. Selamat!' },
  // Di luar urutan: dibuka dari tombol "Ada masalah?", lalu kembali ke `troubleFrom`.
  { id: 'masalah', art: 'chat', stage: 'build', nav: false, when: () => false, title: 'Ada masalah apa?', text: 'Tempel pesan error-nya, atau pilih yang paling mirip.' },
];

// Progres versi lama disimpan sebagai angka scene 0–8.
const LEGACY_SCENES = ['prd-skill', 'prd-skill', 'prd-chat', 'pin', 'stitch-skill', 'stitch', 'build-skill', 'files', 'done'];

function sceneById(id) {
  return BASIC_SCENES.find(s => s.id === id) || BASIC_SCENES[0];
}

/** Scene sebelum (-1) / sesudah (1); berhenti di ujung. Scene dengan `when` hanya dilalui bila cocok dengan `state`. */
function neighborScene(id, dir, state = defaultBasicState()) {
  const here = sceneById(id);
  const line = BASIC_SCENES.filter(s => s === here || !s.when || s.when(state));
  return line[Math.max(0, Math.min(line.length - 1, line.indexOf(here) + dir))].id;
}

/** Pesan bila scene belum boleh dilewati, '' bila boleh. Hanya hasil yang dipakai scene lain yang wajib. */
function sceneNeed(state, id, { urlOk = false } = {}) {
  const len = (k) => String(state?.[k] || '').trim().length;
  if (id === 'idea' && len('appIdea') < 3) return 'Tulis dulu ide aplikasimu.';
  if (id === 'prd-save' && len('prdText') < 20) return 'Tempel dulu PRD dari ARCHON.';
  if (id === 'design-save' && len('designMd') < 15) return 'Tempel dulu isi DESIGN.md.';
  if (id === 'files' && !(len('kodeGs') && len('indexHtml'))) return 'Masukkan dulu Kode.gs dan Index.html.';
  if (id === 'url' && !urlOk) return 'Tempel dulu URL yang berakhiran /exec.';
  return '';
}

/** Tugas scene sudah selesai? Menentukan kapan tombol Lanjut menyala. */
function sceneReady(state, id, { installed = false, urlOk = false } = {}) {
  const sc = sceneById(id);
  if (sc.skill) return Boolean(installed || state[sc.bypass]);
  if (sc.done) return Boolean(state[sc.done]);
  if (id === 'prompt-save') return state.stitchMasterPrompt.trim().length >= 15;
  return !sceneNeed(state, id, { urlOk });
}

const SANTRIMAN_ACC_COMMANDS = [
  { id: 'lanjut-kode', label: 'LANJUT KODE.GS', text: 'LANJUT KODE.GS', desc: 'Lanjut bila Kode.gs terpotong' },
  { id: 'acc-kode', label: 'ACC KODE.GS', text: 'ACC KODE.GS', desc: 'Setujui backend → lanjut Index.html' },
  { id: 'fix-index', label: 'PERBAIKI INDEX.HTML DI ARTIFACT', text: 'PERBAIKI INDEX.HTML DI ARTIFACT\nTolong perbaiki bagian ini:\n- ', desc: 'Revisi tampilan preview Artifact' },
  { id: 'acc-index', label: 'ACC INDEX.HTML', text: 'ACC INDEX.HTML', desc: 'Setujui UI → buat GUIDE.md' },
];

function defaultBasicState() {
  return {
    scene: 'prd-skill',
    appIdea: '',
    method: 'dasar',
    methodBy: '', // 'pack' atau 'rakit': cara memilihnya
    appId: '',
    pinterestQuery: '',
    ai: { prd: 'gemini', stitch: 'gemini', build: 'claude' },
    archonBypassInstall: false,
    prdSent: false,
    prdText: '',
    pinOpened: false,
    stitchBypassInstall: false,
    stitch1Sent: false,
    designMd: '',
    stitch2Sent: false,
    stitchMasterPrompt: '',
    stitchOpened: false,
    buildBypassInstall: false,
    hybridBypassInstall: false,
    buildSent: false,
    kodeAccDone: false,
    indexAccDone: false,
    kodeGs: '',
    indexHtml: '',
    safeSent: false,
    trouble: '',
    troubleFrom: null, // { basic, up }: scene alur dasar dan scene gerbang saat tombolnya diklik
    sheetsOpened: false,
    gasExecUrl: '',
  };
}

function normalizeBasicState(raw) {
  const base = defaultBasicState();
  if (!raw || typeof raw !== 'object') return base;
  const legacy = raw.scene === undefined ? raw.gate : raw.scene;
  const scene = typeof raw.scene === 'string' ? sceneById(raw.scene).id : LEGACY_SCENES[Number(legacy)] || base.scene;
  const aiRaw = raw.ai && typeof raw.ai === 'object' ? raw.ai : {};
  const pickAi = (v, fb) => (BASIC_AI_TARGETS[v] ? v : fb);
  return {
    scene,
    appIdea: String(raw.appIdea || ''),
    method: parseStack(raw.method) ? stackId(parseStack(raw.method)) : 'dasar',
    methodBy: ['pack', 'rakit'].includes(raw.methodBy) ? raw.methodBy : '',
    appId: String(raw.appId || ''),
    pinterestQuery: String(raw.pinterestQuery || ''),
    ai: {
      prd: pickAi(aiRaw.prd, 'gemini'),
      stitch: pickAi(aiRaw.stitch, 'gemini'),
      build: pickAi(aiRaw.build, 'claude'),
    },
    archonBypassInstall: Boolean(raw.archonBypassInstall),
    prdSent: Boolean(raw.prdSent),
    prdText: String(raw.prdText || ''),
    pinOpened: Boolean(raw.pinOpened),
    stitchBypassInstall: Boolean(raw.stitchBypassInstall),
    stitch1Sent: Boolean(raw.stitch1Sent),
    designMd: String(raw.designMd || ''),
    stitch2Sent: Boolean(raw.stitch2Sent),
    stitchMasterPrompt: String(raw.stitchMasterPrompt || ''),
    stitchOpened: Boolean(raw.stitchOpened),
    buildBypassInstall: Boolean(raw.buildBypassInstall),
    hybridBypassInstall: Boolean(raw.hybridBypassInstall),
    buildSent: Boolean(raw.buildSent),
    kodeAccDone: Boolean(raw.kodeAccDone),
    indexAccDone: Boolean(raw.indexAccDone),
    kodeGs: String(raw.kodeGs || ''),
    indexHtml: String(raw.indexHtml || ''),
    safeSent: Boolean(raw.safeSent),
    trouble: String(raw.trouble || ''),
    troubleFrom: raw.troubleFrom && typeof raw.troubleFrom === 'object' ? { basic: sceneById(raw.troubleFrom.basic).id, up: String(raw.troubleFrom.up || '') } : null,
    sheetsOpened: Boolean(raw.sheetsOpened),
    gasExecUrl: String(raw.gasExecUrl || ''),
  };
}

function findCatalogSkill(catalogItems, coreSkill, platform) {
  if (!Array.isArray(catalogItems) || !coreSkill) return null;
  const matchesPlatform = (item) => {
    if (!Array.isArray(item.platforms) || !item.platforms.length) return platform !== 'claude';
    return item.platforms.includes(platform);
  };
  const bySlug = (list) => {
    for (const alias of coreSkill.aliases) {
      const hit = list.find(i => String(i.slug || '').toLowerCase() === alias);
      if (hit) return hit;
    }
    return list.find(i => {
      const hay = `${i.slug || ''} ${i.title || ''} ${i.name || ''}`.toLowerCase();
      return coreSkill.keywords.some(k => hay.includes(k));
    }) || null;
  };
  const onPlatform = catalogItems.filter(matchesPlatform);
  return bySlug(onPlatform) || bySlug(catalogItems);
}

function buildPinterestSearchUrl(appIdea, customQuery) {
  const raw = String(customQuery || '').trim();
  const idea = String(appIdea || '').trim();
  const query = raw || (idea ? `${idea} web dashboard mobile app UI design` : 'modern web dashboard mobile app UI design');
  return `https://www.pinterest.com/search/pins/?q=${encodeURIComponent(query)}`;
}

function trimBlock(text, maxChars) {
  const s = String(text || '').trim();
  if (!s) return '';
  if (s.length <= maxChars) return s;
  return `${s.slice(0, maxChars)}\n\n[... dipotong otomatis agar muat di kotak chat ...]`;
}

function aiSkillCallPrefix(skillKey, aiId) {
  const skill = BASIC_CORE_SKILLS.find(s => s.key === skillKey);
  if (!skill) return '';
  return skill.commandByAi[aiId] || skill.commandByAi[skill.defaultAi] || '';
}

function buildGate2PrdPrompt(state) {
  const st = normalizeBasicState(state);
  const idea = st.appIdea.trim() || '[tulis ide aplikasi kamu di Scene 0]';
  const call = aiSkillCallPrefix('archon', st.ai.prd);
  return [
    call,
    st.method === 'dasar' ? `Saya ingin membuat aplikasi Google Apps Script + Google Sheets: "${idea}".` : `Saya ingin membuat aplikasi: "${idea}".\n${methodBrief(st.method).prd}`,
    'Mulai Fase 1 (Pilih Scope) dengan 5–7 pertanyaan pilihan ganda A–D plus rekomendasi terbaik.',
    'Target akhirnya web app GAS 3 file (Kode.gs, Index.html, GUIDE.md) yang sederhana dan siap dipakai.',
  ].filter(Boolean).join('\n');
}

function buildGate3DesignPrompt(state) {
  const st = normalizeBasicState(state);
  const idea = st.appIdea.trim() || 'Aplikasi Santriverse';
  const call = aiSkillCallPrefix('stitch', st.ai.stitch);
  return [
    call,
    `Ini gambar referensi UI dari Pinterest untuk aplikasi "${idea}".`,
    'Jalankan Balasan 1/2: analisis visual dari gambar ini dan buatkan DESIGN.md lengkap (token warna hex, font, radius, bayangan, komponen, dan Style DNA).',
    'Setelah DESIGN.md selesai, saya akan ketik "lanjut" sambil menyertakan PRD ARCHON untuk membuat satu Prompt Stitch berisi semua layar.',
  ].filter(Boolean).join('\n');
}

// Ditulis lengkap supaya skill versi lama (prompt per layar) pun menghasilkan satu prompt.
const ONE_STITCH_PROMPT = [
  'Buatkan Balasan 2/2 sebagai SATU prompt Google Stitch untuk SEMUA layar, supaya saya cukup salin sekali dan tempel sekali.',
  '- Tulis di chat dalam tepat satu blok kode. Jangan buat blok atau prompt per layar, master prompt terpisah, tabel peta layar, atau tutorial.',
  '- Isi blok: gaya dari DESIGN.md (sekali saja), lalu daftar layar bernomor, lalu aturan. Buka dengan perintah agar Stitch membuat semua layar itu sekaligus sebagai layar terpisah di proyek yang sama.',
  '- Target 4–6 layar, maksimal 8. Modal, form, dan kwitansi masuk ke layar induknya. Semua fitur MVP harus punya tempat.',
  '- Total maksimal sekitar 5.000 karakter. Instruksi bahasa Inggris, teks UI Bahasa Indonesia.',
].join('\n');

// Stitch kadang melewatkan layar bila daftarnya panjang.
const STITCH_CONTINUE_PROMPT = 'Generate the remaining screens from my list that are not in this project yet, in the same style as the existing screens.';

function buildGate3StitchPackPrompt(state) {
  const st = normalizeBasicState(state);
  const prd = trimBlock(st.prdText, 9000);
  const extra = st.method === 'dasar' ? '' : methodBrief(st.method).design;
  if (!prd) return ['lanjut', ONE_STITCH_PROMPT, extra].filter(Boolean).join('\n\n');
  return [
    'lanjut',
    'Berikut PRD ARCHON sebagai sumber kebenaran fitur, menu, dan flow aplikasi.',
    '--- MULAI PRD ARCHON ---',
    prd,
    '--- AKHIR PRD ARCHON ---',
    ONE_STITCH_PROMPT,
    extra,
  ].filter(Boolean).join('\n\n');
}

function buildGate5ClaudePrompt(state) {
  const st = normalizeBasicState(state);
  const idea = st.appIdea.trim() || 'Aplikasi Google Apps Script';
  const call = aiSkillCallPrefix('santriman', st.ai.build);
  const prd = trimBlock(st.prdText, 8000);
  const design = trimBlock(st.designMd, 4500);
  const parts = [
    call,
    `MODE: BUILD — Bangun ${st.method === 'dasar' ? 'web app Google Apps Script + Google Sheets' : 'aplikasi hybrid'} untuk "${idea}" dalam tepat 3 file (Kode.gs → tunggu ACC KODE.GS → Index.html → tunggu ACC INDEX.HTML → GUIDE.md).`,
    'Saya juga melampirkan hasil download frame/screenshot dari Google Stitch di chat ini sebagai acuan visual tampilan.',
  ];
  if (design) {
    parts.push(
      'Pakai DESIGN.md berikut sebagai gaya UI utama (menggantikan preset gaya acak) dan petakan tokennya ke CSS Bootstrap 5.3.0:',
      '--- MULAI DESIGN.md ---',
      design,
      '--- AKHIR DESIGN.md ---'
    );
  }
  if (prd) {
    parts.push(
      'Ikuti PRD ARCHON berikut sebagai peta fitur, role, flow, menu, dan data inti:',
      '--- MULAI PRD ARCHON ---',
      prd,
      '--- AKHIR PRD ARCHON ---'
    );
  }
  if (st.method !== 'dasar') parts.push(methodBrief(st.method).build);
  parts.push(SAFE_BUILD);
  parts.push('Mulai dari file pertama: Kode.gs utuh, lalu berhenti di gerbang ACC KODE.GS.');
  return parts.join('\n\n');
}

function cleanCodeFence(raw) {
  let s = String(raw || '').replace(/^\uFEFF/, '').trim();
  const m = /^```[a-zA-Z0-9_-]*\r?\n([\s\S]*?)\r?\n```\s*$/.exec(s);
  if (m) s = m[1].trim();
  return s;
}

function inspectSantrimanFiles(kodeGsRaw, indexHtmlRaw) {
  const kodeGs = cleanCodeFence(kodeGsRaw);
  const indexHtml = cleanCodeFence(indexHtmlRaw);

  const kodeLines = kodeGs ? kodeGs.split(/\r?\n/).length : 0;
  const indexLines = indexHtml ? indexHtml.split(/\r?\n/).length : 0;

  const kodeChecks = {
    present: kodeGs.length > 0,
    hasDoGet: /\bfunction\s+doGet\s*\(/.test(kodeGs),
    hasSetupDb: /\bfunction\s+setupDatabase\s*\(/.test(kodeGs),
    hasApiRequest: /\bfunction\s+apiRequest\s*\(/.test(kodeGs),
    noMarkdownFence: !/^```/m.test(kodeGs),
  };

  const indexChecks = {
    present: indexHtml.length > 0,
    hasHtml: /<!doctype\s+html|<html[\s>]/i.test(indexHtml),
    hasScript: /<script[\s>]/i.test(indexHtml),
    hasBootstrap: /bootstrap/i.test(indexHtml),
    noMarkdownFence: !/^```/m.test(indexHtml),
  };

  const warnings = [];
  if (kodeChecks.present && !kodeChecks.hasDoGet) warnings.push('Kode.gs belum memiliki fungsi doGet().');
  if (kodeChecks.present && !kodeChecks.hasSetupDb) warnings.push('Kode.gs belum memiliki fungsi setupDatabase().');
  if (indexChecks.present && !indexChecks.hasHtml) warnings.push('Index.html tidak diawali <!DOCTYPE html> / <html>.');
  if (kodeChecks.present && !kodeChecks.noMarkdownFence) warnings.push('Kode.gs masih mengandung pagar ``` di tengah kode.');
  if (indexChecks.present && !indexChecks.noMarkdownFence) warnings.push('Index.html masih mengandung pagar ``` di tengah kode.');

  const ready = kodeChecks.present && indexChecks.present && kodeChecks.hasDoGet && indexChecks.hasHtml;

  return {
    kodeGs,
    indexHtml,
    kodeLines,
    indexLines,
    kodeChecks,
    indexChecks,
    warnings,
    ready,
  };
}

if (typeof module !== 'undefined') {
  module.exports = {
    BASIC_AI_TARGETS,
    BASIC_CORE_SKILLS,
    BASIC_SCENES,
    IDEA_PRESETS,
    SANTRIMAN_ACC_COMMANDS,
    defaultBasicState,
    normalizeBasicState,
    sceneById,
    neighborScene,
    sceneNeed,
    sceneReady,
    findCatalogSkill,
    buildPinterestSearchUrl,
    buildGate2PrdPrompt,
    buildGate3DesignPrompt,
    buildGate3StitchPackPrompt,
    STITCH_CONTINUE_PROMPT,
    buildGate5ClaudePrompt,
    cleanCodeFence,
    inspectSantrimanFiles,
  };
}
