'use strict';
// Shared Santriverse workflow state between Santri Code (IDE extension), SantriHub (Desktop/CLI),
// and the santrihub MCP server (~/.santrihub/profile-active.json).
// Holds the active mode ("fast" = Mode Cepat Non-IT, "pro" = Mode Pro 7 Fase), checked bundles,
// and optional individual skill overrides. Never stores secrets or tokens.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const SAFE_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const MODES = new Set(['fast', 'pro']);
const DOC_NAMES = ['PRD.md', 'ARCHITECTURE.md', 'DESIGN.md', 'SDLC.md', 'TASKS.md'];

// Canonical bundle catalogue shared by Santri Code checklist, SantriHub Dashboard, and hub_cari.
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

const workflowFile = (dir) => path.join(dir, 'profile-active.json');

const cleanIds = (list, max = 80) => [...new Set(
  (Array.isArray(list) ? list : [])
    .map((x) => String(x || '').trim().toLowerCase())
    .filter((x) => SAFE_ID.test(x)),
)].slice(0, max);

function normalizeWorkflowState(raw, { configured = false } = {}) {
  const mode = raw && MODES.has(raw.mode) ? raw.mode : 'pro';
  const enabledBundles = raw && Array.isArray(raw.enabledBundles) ? cleanIds(raw.enabledBundles, 30) : [...DEFAULT_BUNDLES];
  if (!enabledBundles.includes('starter') && enabledBundles.some((id) => BUNDLES.some((b) => b.id === id && b.group === 'appscript'))) {
    enabledBundles.unshift('starter');
  }
  const enabledSkills = cleanIds(raw && raw.enabledSkills, 100);
  const updatedFrom = raw && typeof raw.updatedFrom === 'string' && /^[a-z0-9_-]{1,32}$/i.test(raw.updatedFrom)
    ? raw.updatedFrom
    : 'default';
  const updatedAt = raw && typeof raw.updatedAt === 'string' ? raw.updatedAt.slice(0, 40) : null;
  return { version: 1, mode, configured: Boolean(configured), enabledBundles, enabledSkills, updatedFrom, updatedAt };
}

function readWorkflowState(dir) {
  const file = workflowFile(dir);
  try {
    if (!fs.existsSync(file)) return normalizeWorkflowState(null, { configured: false });
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return normalizeWorkflowState(null, { configured: false });
    return normalizeWorkflowState(raw, { configured: true });
  } catch {
    return normalizeWorkflowState(null, { configured: false });
  }
}

function writeWorkflowState(dir, patch = {}) {
  const prev = readWorkflowState(dir);
  const next = normalizeWorkflowState({
    ...prev,
    ...patch,
    mode: patch.mode !== undefined ? patch.mode : prev.mode,
    enabledBundles: patch.enabledBundles !== undefined ? patch.enabledBundles : prev.enabledBundles,
    enabledSkills: patch.enabledSkills !== undefined ? patch.enabledSkills : prev.enabledSkills,
    updatedFrom: patch.updatedFrom || prev.updatedFrom || 'santrihub',
    updatedAt: new Date().toISOString(),
  }, { configured: true });

  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = workflowFile(dir);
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

/** Expands enabledBundles + enabledSkills into a Set of preferred skill IDs. */
function activeSkillSet(state, bundles = BUNDLES) {
  const out = new Set(cleanIds(state && state.enabledSkills, 100));
  const picked = new Set(cleanIds(state && state.enabledBundles, 30));
  for (const b of bundles) {
    if (picked.has(b.id)) for (const id of b.skills) out.add(id);
  }
  return out;
}

/** Detects Santriverse planning docs already generated in a project workspace (e.g. via Santri Code). */
function detectWorkspaceDocs(dir) {
  if (!dir || typeof dir !== 'string' || !path.isAbsolute(dir)) return [];
  const resolved = path.resolve(dir);
  if (resolved === path.parse(resolved).root || resolved === path.resolve(os.homedir())) return [];
  const found = [];
  for (const name of DOC_NAMES) {
    for (const candidate of [path.join(resolved, name), path.join(resolved, 'docs', name)]) {
      try {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          found.push(path.relative(resolved, candidate).split(path.sep).join('/'));
          break;
        }
      } catch { /* ignore unreadable path */ }
    }
  }
  return found;
}

/**
 * Installs (or removes) the official branded Santriverse plugin in Antigravity (`~/.gemini/config/plugins/santriverse/`)
 * so /santrihub, /santri-gas-cepat, and /santri-pro appear with the Santriverse logo in slash command menus.
 */
function syncAntigravityPlugin({ agBase, enable = true, version = '0.3.13', logoSrc = path.resolve(__dirname, '..', 'ide-extension', 'media', 'icon.png') } = {}) {
  const pluginDir = path.join(agBase, 'plugins', 'santriverse');
  const markerFile = path.join(pluginDir, '.santri-skills.json');
  const isOwned = () => {
    try {
      const m = JSON.parse(fs.readFileSync(markerFile, 'utf8'));
      return Boolean(m && (m.managedBy === 'santriverse-skills' || m.managedBy === 'santri-code'));
    } catch { return false; }
  };

  if (!enable) {
    if (fs.existsSync(pluginDir) && isOwned()) {
      fs.rmSync(pluginDir, { recursive: true, force: true });
      return { removed: true, dir: pluginDir };
    }
    return { removed: false, dir: pluginDir };
  }

  if (fs.existsSync(pluginDir) && !isOwned()) {
    return { skipped: true, reason: 'foreign plugin exists', dir: pluginDir };
  }

  const stubHub = fs.readFileSync(path.join(__dirname, 'santrihub-skill', 'SKILL.md'), 'utf8');
  const gasCepatMd = `---
name: santri-gas-cepat
description: Mode Cepat Santriverse (Awam / Non-IT): bikin web app Google Apps Script (Code.gs, Index.html, Stylesheet.html, JavaScript.html, appsscript.json) + Google Sheets secara otomatis lewat clasp — wawancara 3-4 pilihan singkat, buat spreadsheet, tulis kode, cek otomatis, lalu deploy sampai langsung terima Live URL web app.
---

# Santriverse Mode Cepat (/santri-gas-cepat)

Jalur super praktis & serba otomatis untuk membuat atau merevisi web app **Google Apps Script + Google Sheets** sampai online dan menerima link web app-nya.

1. Muat panduan lengkap lewat MCP \`santrihub\`: \`hub_skill id="apps-script-builder" path="references/mode-cepat.md"\`.
2. Tanya maksimal 4 pilihan singkat (A/B/C), lalu tulis 5 file rapi di \`src/\` (\`appsscript.json\`, \`Code.gs\`, \`Index.html\`, \`Stylesheet.html\`, \`JavaScript.html\`).
3. Jalankan cek syntax & keamanan otomatis di balik layar, lalu bantu \`clasp login\` → \`clasp create --type sheets --rootDir src\` → \`clasp push\` → \`clasp deploy\` sampai kirim Live Web App URL + Link Google Sheets!
`;
  const proMd = `---
name: santri-pro
description: Mode Pro Santriverse (7 Fase Produksi): bangun aplikasi Google Apps Script, Hybrid Stack $0 (Cloudflare/Supabase/Firebase), atau Monorepo Next.js secara bertahap dengan gerbang persetujuan dari PRD, riset UI/UX, arsitektur, build per tugas, audit security, performa & tes, hingga deploy terkontrol.
---

# Santriverse Mode Pro (/santri-pro)

Panggil \`hub_mulai_proyek\` dari MCP \`santrihub\` dengan \`mode="pro"\`, lalu kerjakan 7 fase bergerbang Santriverse secara berurutan (PRD → UI/UX → Arsitektur → Build → Security → Tes → Deploy).
`;

  fs.mkdirSync(path.join(pluginDir, 'assets'), { recursive: true });
  let logoRel;
  const fallbackLogo = path.resolve(__dirname, '..', 'assets', 'santriverse-logo.webp');
  if (logoSrc && fs.existsSync(logoSrc)) {
    fs.copyFileSync(logoSrc, path.join(pluginDir, 'assets', 'logo.png'));
    logoRel = 'assets/logo.png';
  } else if (fs.existsSync(fallbackLogo)) {
    fs.copyFileSync(fallbackLogo, path.join(pluginDir, 'assets', 'logo.webp'));
    logoRel = 'assets/logo.webp';
  }

  const manifest = {
    name: 'santriverse',
    displayName: 'Santriverse',
    description: 'Ekosistem Santriverse (SantriHub, Santri Skills & Santri Code): bikin web app Google Apps Script Mode Cepat (auto-deploy clasp sampai link live) atau Mode Pro 7 Fase & Monorepo Next.js.',
    version: String(version || '0.3.13'),
    ...(logoRel ? { logo: logoRel } : {}),
    author: { name: 'Santriverse', url: 'https://santriverse.my.id' },
    homepage: 'https://santriverse.my.id',
    repository: 'https://github.com/askiya/SANTRI-SKILLS',
    suggestedPrompts: [
      'Buatkan web app absensi santri Google Sheets dengan Mode Cepat sampai dapat link online',
      'Buatkan web app kasir UMKM + cetak struk thermal dengan Mode Cepat',
      'Mulai proyek aplikasi baru dengan Mode Pro 7 Fase Santriverse',
    ],
  };
  fs.writeFileSync(path.join(pluginDir, 'plugin.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  fs.writeFileSync(markerFile, JSON.stringify({ managedBy: 'santriverse-skills', source: 'santrihub', version, updatedAt: new Date().toISOString() }, null, 2) + '\n', 'utf8');

  for (const [id, content] of [['santrihub', stubHub], ['santri-gas-cepat', gasCepatMd], ['santri-pro', proMd]]) {
    const sDir = path.join(pluginDir, 'skills', id);
    fs.mkdirSync(sDir, { recursive: true });
    fs.writeFileSync(path.join(sDir, 'SKILL.md'), content, 'utf8');
  }

  return { installed: true, dir: pluginDir, hasLogo: Boolean(logoRel) };
}

module.exports = {
  BUNDLES,
  DEFAULT_BUNDLES,
  MODES,
  DOC_NAMES,
  workflowFile,
  normalizeWorkflowState,
  readWorkflowState,
  writeWorkflowState,
  activeSkillSet,
  detectWorkspaceDocs,
  syncAntigravityPlugin,
};
