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
};
