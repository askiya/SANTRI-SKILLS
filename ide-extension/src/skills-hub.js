'use strict';
// Santri Code <-> SantriHub shared skills profile, IDE auto-installer (stub skill + MCP santrihub),
// and visual bundle checklist metadata. Zero external dependencies & no vscode import so it is unit-testable.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const SAFE_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const MODES = new Set(['fast', 'pro']);
const DOC_NAMES = ['PRD.md', 'ARCHITECTURE.md', 'DESIGN.md', 'SDLC.md', 'TASKS.md'];
const MARKER_FILE = '.santri-skills.json';
const MCP_SERVER_NAME = 'santrihub';
const PLUGIN_DIR_NAME = 'santriverse';
const DEFAULT_LOGO_SRC = path.resolve(__dirname, '..', 'media', 'icon.png');

const BUNDLES = [
  {
    id: 'starter',
    group: 'appscript',
    groupLabel: 'Google Apps Script (GAS & Hybrid)',
    title: 'Starter Inti',
    badge: 'Wajib',
    required: true,
    tier: 'free',
    description: '6 skill inti membangun web app Apps Script + Sheets sampai deploy clasp.',
    skills: [
      'apps-script-builder',
      'apps-script-prd',
      'apps-script-architect',
      'apps-script-web-app',
      'apps-script-sheets-data-layer',
      'apps-script-clasp-deployment',
    ],
  },
  {
    id: 'pesantren-sekolah',
    group: 'appscript',
    groupLabel: 'Google Apps Script (GAS & Hybrid)',
    title: 'Pesantren & Sekolah',
    tier: 'premium',
    description: 'SPP & tagihan, absensi QR/GPS, rapor/surat PDF, CRM WA wali, Drive privat, UI Arab/RTL.',
    skills: [
      'apps-script-builder',
      'apps-script-prd',
      'apps-script-ui-ux',
      'apps-script-auth',
      'apps-script-payments-billing',
      'apps-script-qr-barcode-attendance',
      'apps-script-file-uploads-drive',
      'apps-script-documents',
      'apps-script-crm-broadcast',
    ],
  },
  {
    id: 'kasir-umkm',
    group: 'appscript',
    groupLabel: 'Google Apps Script (GAS & Hybrid)',
    title: 'Kasir & UMKM',
    tier: 'premium',
    description: 'POS toko/kantin, cetak struk thermal 58/80mm, grafik laporan omzet, upload foto produk.',
    skills: [
      'apps-script-builder',
      'apps-script-prd',
      'apps-script-ui-ux',
      'apps-script-web-app',
      'apps-script-sheets-data-layer',
      'apps-script-thermal-printing',
      'apps-script-analytics-reporting',
      'apps-script-file-uploads-drive',
    ],
  },
  {
    id: 'hybrid-scale',
    group: 'appscript',
    groupLabel: 'Google Apps Script (GAS & Hybrid)',
    title: 'Hybrid Stack & Scale ($0)',
    tier: 'premium',
    description: 'Arsitektur 3 lapis (Cloudflare/GH Pages/Next.js + GAS + Supabase/Firebase/Turso/Neon), PWA, Scale Turbo.',
    skills: [
      'apps-script-builder',
      'apps-script-hybrid-stack',
      'apps-script-web-app',
      'apps-script-pwa',
      'apps-script-performance',
      'apps-script-security',
      'apps-script-data-migration-backup',
    ],
  },
  {
    id: 'ui-craft',
    group: 'appscript',
    groupLabel: 'Google Apps Script (GAS & Hybrid)',
    title: 'UI/UX Craft & Animasi',
    tier: 'premium',
    description: 'Riset visual DESIGN.md, UI anti-slop + 8 preset Indonesia + Arab/RTL, Motion/GSAP, PWA.',
    skills: [
      'apps-script-design-research',
      'apps-script-ui-ux',
      'apps-script-motion',
      'apps-script-pwa',
    ],
  },
  {
    id: 'audit-ops',
    group: 'appscript',
    groupLabel: 'Google Apps Script (GAS & Hybrid)',
    title: 'Audit Keamanan & Ops',
    tier: 'premium',
    description: 'Audit security adversarial (audit-gs.mjs), keandalan trafik ramai, performa, testing TDD, debugging.',
    skills: [
      'apps-script-security',
      'apps-script-security-reliability',
      'apps-script-performance',
      'apps-script-testing',
      'apps-script-debugging-migration',
      'apps-script-clasp-deployment',
    ],
  },
  {
    id: 'monorepo-core',
    group: 'monorepo',
    groupLabel: 'Aplikasi Modern (Monorepo Next.js)',
    title: 'Monorepo Builder & UI',
    tier: 'premium',
    description: 'Alur Next.js + Tailwind v4 + shadcn/ui, animasi Motion/GSAP, vibe coding bertahap & pre-deploy gate.',
    skills: [
      'santriverse-builder',
      'santriverse-ui-ux',
      'santriverse-motion',
      'santriverse-vibe-coding',
      'santriverse-security-reliability',
      'pre-deploy-gate',
    ],
  },
];

const DEFAULT_BUNDLES = ['starter', 'ui-craft'];

const santrihubDir = ({ env = process.env, home = os.homedir() } = {}) =>
  (env.SANTRIHUB_HOME ? path.resolve(env.SANTRIHUB_HOME) : path.join(home, '.santrihub'));

const profileFile = (opts) => path.join(santrihubDir(opts), 'profile-active.json');

const cleanIds = (list, max = 80) => [...new Set(
  (Array.isArray(list) ? list : [])
    .map((x) => String(x || '').trim().toLowerCase())
    .filter((x) => SAFE_ID.test(x)),
)].slice(0, max);

function normalizeProfile(raw, { configured = false } = {}) {
  const mode = raw && MODES.has(raw.mode) ? raw.mode : 'fast';
  const enabledBundles = raw && Array.isArray(raw.enabledBundles) ? cleanIds(raw.enabledBundles, 30) : [...DEFAULT_BUNDLES];
  if (!enabledBundles.includes('starter') && enabledBundles.some((id) => BUNDLES.some((b) => b.id === id && b.group === 'appscript'))) {
    enabledBundles.unshift('starter');
  }
  const enabledSkills = cleanIds(raw && raw.enabledSkills, 100);
  const updatedFrom = raw && typeof raw.updatedFrom === 'string' && /^[a-z0-9_-]{1,32}$/i.test(raw.updatedFrom)
    ? raw.updatedFrom
    : 'santri-code';
  const updatedAt = raw && typeof raw.updatedAt === 'string' ? raw.updatedAt.slice(0, 40) : null;
  return { version: 1, mode, configured: Boolean(configured), enabledBundles, enabledSkills, updatedFrom, updatedAt };
}

function readActiveProfile(opts = {}) {
  const file = profileFile(opts);
  try {
    if (!fs.existsSync(file)) return normalizeProfile(null, { configured: false });
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return normalizeProfile(null, { configured: false });
    return normalizeProfile(raw, { configured: true });
  } catch {
    return normalizeProfile(null, { configured: false });
  }
}

function writeActiveProfile(patch = {}, opts = {}) {
  const dir = santrihubDir(opts);
  const prev = readActiveProfile(opts);
  const next = normalizeProfile({
    ...prev,
    ...patch,
    mode: patch.mode !== undefined ? patch.mode : prev.mode,
    enabledBundles: patch.enabledBundles !== undefined ? patch.enabledBundles : prev.enabledBundles,
    enabledSkills: patch.enabledSkills !== undefined ? patch.enabledSkills : prev.enabledSkills,
    updatedFrom: patch.updatedFrom || 'santri-code',
    updatedAt: new Date().toISOString(),
  }, { configured: true });
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = profileFile(opts);
  const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  const payload = {
    version: 1,
    mode: next.mode,
    enabledBundles: next.enabledBundles,
    enabledSkills: next.enabledSkills,
    updatedFrom: next.updatedFrom,
    updatedAt: next.updatedAt,
  };
  try {
    fs.writeFileSync(tmp, JSON.stringify(payload, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    fs.renameSync(tmp, file);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
  return next;
}

function countActiveSkills(profile, bundles = BUNDLES) {
  const set = new Set(cleanIds(profile && profile.enabledSkills, 100));
  const picked = new Set(cleanIds(profile && profile.enabledBundles, 30));
  for (const b of bundles) {
    if (picked.has(b.id)) for (const s of b.skills) set.add(s);
  }
  return set.size;
}

function detectWorkspaceDocs(workspaceDir) {
  if (!workspaceDir || typeof workspaceDir !== 'string' || !path.isAbsolute(workspaceDir)) return [];
  const resolved = path.resolve(workspaceDir);
  const found = [];
  for (const name of DOC_NAMES) {
    for (const candidate of [path.join(resolved, name), path.join(resolved, 'docs', name)]) {
      try {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          found.push(path.relative(resolved, candidate).split(path.sep).join('/'));
          break;
        }
      } catch { /* ignore */ }
    }
  }
  return found;
}

function vscodeUserDir(home, env, platform) {
  if (platform === 'win32') return path.join(env.APPDATA || path.join(home, 'AppData', 'Roaming'), 'Code', 'User');
  if (platform === 'darwin') return path.join(home, 'Library', 'Application Support', 'Code', 'User');
  return path.join(env.XDG_CONFIG_HOME || path.join(home, '.config'), 'Code', 'User');
}

/** Detects which IDE harness the extension is running inside. */
function detectIdeTarget({ appName = '', home = os.homedir(), env = process.env, platform = process.platform } = {}) {
  const lower = String(appName || '').toLowerCase();
  const agBase = env.SANTRI_SKILLS_AG_HOME || env.ANTIGRAVITY_HOME
    ? path.resolve(env.SANTRI_SKILLS_AG_HOME || env.ANTIGRAVITY_HOME)
    : path.join(home, '.gemini', 'config');

  if (lower.includes('antigravity') || fs.existsSync(agBase)) {
    return {
      id: 'antigravity',
      name: 'Google Antigravity',
      skillsDir: path.join(agBase, 'skills'),
      pluginsDir: path.join(agBase, 'plugins'),
      mcpFile: path.join(agBase, 'mcp_config.json'),
      mcpKey: 'mcpServers',
      stdioType: false,
    };
  }
  if (lower.includes('cursor')) {
    return {
      id: 'cursor',
      name: 'Cursor',
      skillsDir: path.join(home, '.cursor', 'skills'),
      mcpFile: path.join(home, '.cursor', 'mcp.json'),
      mcpKey: 'mcpServers',
      stdioType: true,
    };
  }
  if (lower.includes('windsurf')) {
    return {
      id: 'windsurf',
      name: 'Windsurf',
      skillsDir: path.join(home, '.codeium', 'windsurf', 'skills'),
      mcpFile: path.join(home, '.codeium', 'windsurf', 'mcp_config.json'),
      mcpKey: 'mcpServers',
      stdioType: false,
    };
  }
  const vsDir = vscodeUserDir(home, env, platform);
  return {
    id: 'vscode',
    name: 'VS Code (Copilot)',
    skillsDir: path.join(home, '.copilot', 'skills'),
    mcpFile: path.join(vsDir, 'mcp.json'),
    mcpKey: 'servers',
    stdioType: true,
  };
}

/** Resolves the best local command to launch `santrihub` MCP (SantriHub app runtime > npx fallback). */
function resolveMcpCommand({ env = process.env, platform = process.platform, home = os.homedir() } = {}) {
  if (platform === 'win32') {
    const localApp = env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
    const winNode = path.join(localApp, 'Programs', 'SantriHub', 'runtime', 'node.exe');
    const winCli = path.join(localApp, 'Programs', 'SantriHub', 'app', 'bin', 'cli.js');
    if (fs.existsSync(winNode) && fs.existsSync(winCli)) {
      return { command: winNode, args: [winCli, 'mcp-gateway'], source: 'santrihub-app' };
    }
  }
  return { command: 'npx', args: ['-y', 'santriverse-skills@latest', 'mcp-gateway'], source: 'npx' };
}

/** Tiny router SKILL.md written to IDE skillsDir — never dumps proprietary recipe files to disk. */
function buildStubSkillMd(profile) {
  const modeLabel = profile.mode === 'fast'
    ? 'Mode Cepat (Awam / Non-IT: 3-4 pertanyaan pilihan singkat -> bangun end-to-end -> cek keamanan senyap -> bantu online clasp sampai terima link web app)'
    : 'Mode Pro (7 Fase Produksi: PRD -> Desain UI/UX -> Arsitektur -> Build per tugas -> Security Audit -> Performa & Tes -> Deploy)';
  const bundles = (profile.enabledBundles || []).join(', ') || 'starter';
  return `---
name: santrihub
description: Pakai di awal setiap tugas membuat, memperbaiki, mereview, atau mendeploy aplikasi (Google Apps Script, Google Sheets, Hybrid Stack, Monorepo Next.js, UI/UX, database, API). Cari dan muat skill Santriverse lewat MCP santrihub sesuai mode aktif pengguna (Mode Cepat atau Mode Pro).
---

# SantriHub (Terhubung lewat Santri Code)

- **Mode aktif saat ini:** ${modeLabel}
- **Paket tercentang:** ${bundles}

## Cara pakai

1. Di awal tugas, panggil \`hub_status\` (atau \`hub_mulai_proyek\` untuk proyek baru) dari MCP \`santrihub\` untuk membaca mode terbaru, daftar paket aktif, serta dokumen perencanaan (\`PRD.md\`, \`DESIGN.md\`, \`ARCHITECTURE.md\`) yang sudah ada di folder proyek.
2. Panggil \`hub_cari\` dengan ringkasan tugas dan \`project_path\` bila tersedia.
3. Muat hanya 1–3 skill paling relevan dengan \`hub_skill\`, lalu ikuti instruksinya.
4. Untuk mencari referensi gaya UI/UX gunakan \`hub_referensi\`; untuk pedoman/template gunakan \`hub_docs\`.

## Aturan

- Jangan memuat semua skill sekaligus; pakai MCP \`santrihub\` agar context window tetap ramping.
- Hormati mode pilihan pengguna (\`fast\` = Mode Cepat Non-IT, \`pro\` = Mode Pro 7 Fase).
- Jika MCP \`santrihub\` belum terhubung, arahkan pengguna membuka tab **Santri Code -> Skills & Mode** lalu klik **Terapkan ke IDE** dan **Muat Ulang Jendela**.
`;
}

/** Slash command /santri-gas-cepat: Turnkey Mode Cepat Apps Script + Sheets + Auto-Deploy clasp. */
function buildGasCepatSkillMd() {
  return `---
name: santri-gas-cepat
description: Mode Cepat Santriverse (Awam / Non-IT): bikin web app Google Apps Script (Code.gs, Index.html, Stylesheet.html, JavaScript.html, appsscript.json) + Google Sheets secara otomatis lewat clasp — wawancara 3-4 pilihan singkat, buat spreadsheet, tulis kode, cek otomatis, lalu deploy sampai langsung terima Live URL web app.
---

# Santriverse Mode Cepat (/santri-gas-cepat)

Jalur super praktis & serba otomatis untuk membuat atau merevisi web app **Google Apps Script + Google Sheets** sampai online dan menerima link web app-nya.

## Alur Wajib (Otomatis & Ramah Non-IT)

1. **Muat panduan lengkap Mode Cepat** dari MCP \`santrihub\`:
   - Panggil \`hub_skill\` dengan \`id="apps-script-builder"\` dan \`path="references/mode-cepat.md"\`.
   - Jika folder proyek sudah berisi \`.clasp.json\`, perlakukan sebagai **revisi aplikasi yang ada** (jangan buat proyek baru; nanti deploy pakai \`clasp deploy -i <DEPLOYMENT_ID>\` agar link web app tidak berubah!).
2. **Wawancara 1 pesan (maks 4 pertanyaan pilihan A/B/C):** jenis app, akses/login, 3–5 fitur utama, dan tema tampilan Indonesia (lewati yang sudah dijawab atau sudah ada di \`PRD.md\`/\`DESIGN.md\`).
3. **Bangun lengkap 5 file rapi di \`src/\`:**
   - \`src/appsscript.json\` (Asia/Jakarta, V8, blok \`webapp\`)
   - \`src/Code.gs\` (\`doGet\`, \`include()\`, \`setupDatabase()\` otomatis + contoh data awal, batch Sheets + \`LockService\` + sanitasi formula injection)
   - \`src/Index.html\` (mobile-first responsif, 4 state data: loading/kosong/error/sukses)
   - \`src/Stylesheet.html\` (tema preset Indonesia, kontras tinggi, animasi halus)
   - \`src/JavaScript.html\` (\`callServer()\` berbasis Promise, \`escHtml()\` anti-XSS, toast notifikasi)
4. **Cek otomatis senyap di balik layar:** validasi syntax JS (\`node --check\`), pastikan seluruh fungsi client-server cocok, nol secret hardcoded.
5. **Auto-Deploy via Google \`clasp\` (setelah 1 konfirmasi singkat "Ya"):**
   - Cek \`~/.clasprc.json\` → jika belum login, jalankan \`npx -y @google/clasp login\` & pandu aktifkan Apps Script API.
   - Buat Spreadsheet & script terhubung: \`npx -y @google/clasp create --type sheets --title "<Nama App>" --rootDir src\`.
   - Push & deploy: \`npx -y @google/clasp push --force\` → \`npx -y @google/clasp deploy --description "v1.0 Santriverse Mode Cepat"\`.
   - Simpan \`deploymentId\` ke \`.santriverse-deploy.json\` dan kirim **Live Web App URL** (\`https://script.google.com/macros/s/<ID>/exec\`) + **Link Google Sheets**!
`;
}

/** Slash command /santri-pro: Mode Pro 7 Fase Produksi (Apps Script, Hybrid Stack $0, Monorepo Next.js). */
function buildProSkillMd() {
  return `---
name: santri-pro
description: Mode Pro Santriverse (7 Fase Produksi): bangun aplikasi Google Apps Script, Hybrid Stack $0 (Cloudflare/Supabase/Firebase), atau Monorepo Next.js secara bertahap dengan gerbang persetujuan dari PRD, riset UI/UX, arsitektur, build per tugas, audit security, performa & tes, hingga deploy terkontrol.
---

# Santriverse Mode Pro (/santri-pro)

Jalur engineering produksi penuh untuk aplikasi skala besar, multi-peran, Hybrid Stack \$0, atau Monorepo Next.js.

## Cara Pakai

1. Panggil \`hub_mulai_proyek\` dari MCP \`santrihub\` dengan \`mode="pro"\`, ringkasan ide, dan \`project_path\`.
2. Jika di workspace sudah ada \`PRD.md\`, \`DESIGN.md\`, atau \`ARCHITECTURE.md\` hasil **Santri Code — Tab Studio PRD**, baca dan langsung lanjutkan ke fase berikutnya tanpa mengulang wawancara.
3. Kerjakan berurutan 7 fase bergerbang: **1. PRD → 2. Desain UI/UX (\`hub_referensi\`) → 3. Arsitektur & Daftar Tugas → 4. Build per Tugas → 5. Security Audit → 6. Performa & Tes → 7. Deploy** dengan suara Santriverse di setiap rekomendasi dan gerbang.
`;
}

/** Official Antigravity plugin.json manifest so /santrihub, /santri-gas-cepat, and /santri-pro show the Santriverse logo. */
function buildPluginManifest(version = '0.2.1', logoFile = 'assets/logo.png') {
  return {
    name: PLUGIN_DIR_NAME,
    displayName: 'Santriverse',
    description: 'Ekosistem Santriverse (SantriHub, Santri Skills & Santri Code): bikin web app Google Apps Script Mode Cepat (auto-deploy clasp sampai link live) atau Mode Pro 7 Fase & Monorepo Next.js.',
    version: String(version || '0.2.1'),
    logo: logoFile,
    author: {
      name: 'Santriverse',
      url: 'https://santriverse.my.id',
    },
    homepage: 'https://santriverse.my.id',
    repository: 'https://github.com/askiya/SANTRI-SKILLS',
    suggestedPrompts: [
      'Buatkan web app absensi santri Google Sheets dengan Mode Cepat sampai dapat link online',
      'Buatkan web app kasir UMKM + cetak struk thermal dengan Mode Cepat',
      'Mulai proyek aplikasi baru dengan Mode Pro 7 Fase Santriverse',
    ],
  };
}

function isOwnedMarker(dir) {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(dir, MARKER_FILE), 'utf8'));
    return Boolean(raw && (raw.managedBy === 'santriverse-skills' || raw.managedBy === 'santri-code'));
  } catch {
    return false;
  }
}

function readJsonSafe(file) {
  try {
    if (!fs.existsSync(file)) return { exists: false, raw: null, data: {} };
    const raw = fs.readFileSync(file, 'utf8');
    const data = JSON.parse(raw || '{}');
    if (!data || typeof data !== 'object' || Array.isArray(data)) return { exists: true, raw, data: null, corrupt: true };
    return { exists: true, raw, data };
  } catch {
    return { exists: true, raw: null, data: null, corrupt: true };
  }
}

/** Read-only status of the IDE integration (branded plugin / stub skills + santrihub MCP config). */
function inspectIdeSync(opts = {}) {
  const target = detectIdeTarget(opts);
  const pluginDir = target.pluginsDir ? path.join(target.pluginsDir, PLUGIN_DIR_NAME) : null;
  const pluginManifest = pluginDir ? path.join(pluginDir, 'plugin.json') : null;
  const pluginSkillFile = pluginDir ? path.join(pluginDir, 'skills', MCP_SERVER_NAME, 'SKILL.md') : null;
  const pluginLogoFile = pluginDir ? path.join(pluginDir, 'assets', 'logo.png') : null;
  const pluginInstalled = Boolean(pluginManifest && fs.existsSync(pluginManifest) && pluginSkillFile && fs.existsSync(pluginSkillFile));
  const pluginLogoInstalled = Boolean(pluginInstalled && pluginLogoFile && fs.existsSync(pluginLogoFile));

  const skillDir = path.join(target.skillsDir, MCP_SERVER_NAME);
  const skillFile = path.join(skillDir, 'SKILL.md');
  const standaloneInstalled = fs.existsSync(skillFile);
  const skillInstalled = pluginInstalled || standaloneInstalled;
  const skillManaged = (pluginInstalled && isOwnedMarker(pluginDir)) || (standaloneInstalled && isOwnedMarker(skillDir));

  const cfg = readJsonSafe(target.mcpFile);
  const servers = cfg.data && typeof cfg.data[target.mcpKey] === 'object' ? cfg.data[target.mcpKey] : {};
  const mcpInstalled = Boolean(servers[MCP_SERVER_NAME] || servers['santri-skills']);

  return {
    targetId: target.id,
    targetName: target.name,
    skillsDir: target.skillsDir,
    pluginsDir: target.pluginsDir || null,
    mcpFile: target.mcpFile,
    skillInstalled,
    skillManaged,
    pluginInstalled,
    pluginLogoInstalled,
    mcpInstalled,
    ready: skillInstalled && mcpInstalled,
  };
}

function writeManagedSkillDir(baseDir, id, content, markerPayload) {
  const dir = path.join(baseDir, id);
  if (fs.existsSync(dir) && !isOwnedMarker(dir)) {
    throw new Error(`Folder skill '${id}' di ${baseDir} sudah ada dan bukan milik SantriHub; tidak ditimpa.`);
  }
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'SKILL.md'), content, 'utf8');
  fs.writeFileSync(path.join(dir, MARKER_FILE), JSON.stringify(markerPayload, null, 2) + '\n', 'utf8');
}

/**
 * Installs/updates the branded Santriverse plugin (with official logo on Antigravity) or
 * managed skills (/santrihub, /santri-gas-cepat, /santri-pro), registers MCP `santrihub`,
 * and writes `~/.santrihub/profile-active.json` atomically without clobbering foreign data.
 */
function installToIde({ profile, version = '0.2.1', mcpCommand = null, logoPath = DEFAULT_LOGO_SRC, ...opts } = {}) {
  const saved = writeActiveProfile(profile || {}, opts);
  const target = detectIdeTarget(opts);
  const markerPayload = {
    managedBy: 'santri-code',
    source: 'santrihub',
    version,
    mode: saved.mode,
    updatedAt: saved.updatedAt,
  };
  const skillsBundle = [
    ['santrihub', buildStubSkillMd(saved)],
    ['santri-gas-cepat', buildGasCepatSkillMd()],
    ['santri-pro', buildProSkillMd()],
  ];

  let freshInstall = false;
  if (target.pluginsDir) {
    // Google Antigravity: install as a branded plugin so /santrihub, /santri-gas-cepat, and /santri-pro show the Santriverse logo!
    const pluginDir = path.join(target.pluginsDir, PLUGIN_DIR_NAME);
    const exists = fs.existsSync(pluginDir);
    if (exists && !isOwnedMarker(pluginDir)) {
      throw new Error(`Folder plugin '${PLUGIN_DIR_NAME}' di ${target.pluginsDir} sudah ada dan bukan milik Santriverse; tidak ditimpa.`);
    }
    freshInstall = !exists;
    fs.mkdirSync(path.join(pluginDir, 'assets'), { recursive: true });
    let hasLogo = false;
    if (logoPath && fs.existsSync(logoPath)) {
      fs.copyFileSync(logoPath, path.join(pluginDir, 'assets', 'logo.png'));
      hasLogo = true;
    }
    const manifest = buildPluginManifest(version, hasLogo ? 'assets/logo.png' : undefined);
    if (!hasLogo) delete manifest.logo;
    fs.writeFileSync(path.join(pluginDir, 'plugin.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
    fs.writeFileSync(path.join(pluginDir, MARKER_FILE), JSON.stringify(markerPayload, null, 2) + '\n', 'utf8');
    const pluginSkillsRoot = path.join(pluginDir, 'skills');
    for (const [id, content] of skillsBundle) {
      const sDir = path.join(pluginSkillsRoot, id);
      fs.mkdirSync(sDir, { recursive: true });
      fs.writeFileSync(path.join(sDir, 'SKILL.md'), content, 'utf8');
    }
    // Remove old managed standalone skills/santrihub duplicate so the branded plugin version shows cleanly.
    const legacyDir = path.join(target.skillsDir, MCP_SERVER_NAME);
    if (fs.existsSync(legacyDir) && isOwnedMarker(legacyDir)) {
      fs.rmSync(legacyDir, { recursive: true, force: true });
    }
  } else {
    const firstDir = path.join(target.skillsDir, MCP_SERVER_NAME);
    freshInstall = !fs.existsSync(firstDir);
    for (const [id, content] of skillsBundle) {
      writeManagedSkillDir(target.skillsDir, id, content, markerPayload);
    }
  }

  // 2. Register santrihub MCP entry atomically with backup (never overwriting foreign entries).
  const cfg = readJsonSafe(target.mcpFile);
  if (cfg.corrupt) {
    throw new Error(`File config MCP tidak valid JSON: ${target.mcpFile}`);
  }
  const nextData = { ...(cfg.data || {}) };
  const servers = { ...(nextData[target.mcpKey] && typeof nextData[target.mcpKey] === 'object' ? nextData[target.mcpKey] : {}) };
  let mcpChanged = false;
  if (!servers[MCP_SERVER_NAME]) {
    const cmd = mcpCommand || resolveMcpCommand(opts);
    const entry = { command: cmd.command, args: [...cmd.args] };
    servers[MCP_SERVER_NAME] = target.stdioType ? { type: 'stdio', ...entry } : entry;
    nextData[target.mcpKey] = servers;
    mcpChanged = true;

    fs.mkdirSync(path.dirname(target.mcpFile), { recursive: true });
    if (cfg.exists && cfg.raw !== null) {
      const backup = `${target.mcpFile}.bak-${crypto.randomBytes(4).toString('hex')}`;
      fs.writeFileSync(backup, cfg.raw, { flag: 'wx', mode: 0o600 });
    }
    const tmp = `${target.mcpFile}.tmp-${crypto.randomBytes(4).toString('hex')}`;
    try {
      fs.writeFileSync(tmp, JSON.stringify(nextData, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
      fs.renameSync(tmp, target.mcpFile);
    } finally {
      fs.rmSync(tmp, { force: true });
    }
  }

  return {
    profile: saved,
    sync: inspectIdeSync(opts),
    mcpChanged,
    needsReload: mcpChanged || freshInstall,
  };
}

function buildStarterPrompt({ profile, workspaceDocs = [], task = '' } = {}) {
  const mode = profile?.mode === 'fast' ? 'fast' : 'pro';
  const modeText = mode === 'fast'
    ? '⚡ Mode Cepat (Awam / Non-IT): tanyakan maksimal 3-4 pilihan singkat lalu langsung bangun & bantu online sampai link web app jadi'
    : '🏗️ Mode Pro (7 Fase Penuh): ikuti alur bergerbang Santriverse dari PRD sampai Deploy';
  const bundles = (profile?.enabledBundles || DEFAULT_BUNDLES).join(', ');
  const docsNote = workspaceDocs.length
    ? `\nDokumen yang sudah ada di proyek ini: ${workspaceDocs.join(', ')} (baca dan lanjutkan tanpa mengulang fase yang sudah selesai).`
    : '';
  const idea = task.trim() || '[tulis ide aplikasimu di sini, mis. web app absensi santri / kasir toko]';
  return `Gunakan MCP santrihub (Santriverse) dengan ${modeText}.\nPaket aktif: ${bundles}.${docsNote}\n\nIde aplikasi: ${idea}`;
}

module.exports = {
  BUNDLES,
  DEFAULT_BUNDLES,
  MODES,
  DOC_NAMES,
  santrihubDir,
  profileFile,
  normalizeProfile,
  readActiveProfile,
  writeActiveProfile,
  countActiveSkills,
  detectWorkspaceDocs,
  detectIdeTarget,
  resolveMcpCommand,
  buildStubSkillMd,
  buildGasCepatSkillMd,
  buildProSkillMd,
  buildPluginManifest,
  inspectIdeSync,
  installToIde,
  buildStarterPrompt,
};
