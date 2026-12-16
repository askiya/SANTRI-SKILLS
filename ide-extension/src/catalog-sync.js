'use strict';
// Live catalog synchronizer for Santri Code.
// Fetches the latest skill & bundle lists directly from the two official Santriverse repos:
//   1. https://github.com/askiya/GOOGLE-APPSCRIPT-SKILLS (index.json)
//   2. https://github.com/askiya/MONOREPO-SKILLS (skills/ directory)
// Falls back cleanly to local SantriHub cache (~/.santri-skills/cache/) or bundled defaults when offline.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { BUNDLES } = require('./skills-hub');

const SAFE_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const REPOS = {
  appscript: {
    repo: 'askiya/GOOGLE-APPSCRIPT-SKILLS',
    indexUrl: 'https://raw.githubusercontent.com/askiya/GOOGLE-APPSCRIPT-SKILLS/main/index.json',
    htmlUrl: 'https://github.com/askiya/GOOGLE-APPSCRIPT-SKILLS',
  },
  monorepo: {
    repo: 'askiya/MONOREPO-SKILLS',
    apiUrl: 'https://api.github.com/repos/askiya/MONOREPO-SKILLS/contents/skills?ref=main',
    htmlUrl: 'https://github.com/askiya/MONOREPO-SKILLS',
  },
};

const cleanStr = (v, max = 240) => (typeof v === 'string' ? v.replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, max) : '');
const cleanIds = (arr, max = 60) => [...new Set(
  (Array.isArray(arr) ? arr : []).map((x) => String(x || '').trim().toLowerCase()).filter((x) => SAFE_ID.test(x)),
)].slice(0, max);

const BUNDLE_TITLE_OVERRIDES = {
  starter: { title: 'Starter Inti', badge: 'Wajib', required: true, tier: 'free' },
  'pesantren-sekolah': { title: 'Pesantren & Sekolah', tier: 'premium' },
  'kasir-umkm': { title: 'Kasir & UMKM', tier: 'premium' },
  'hybrid-scale': { title: 'Hybrid Stack & Scale ($0)', tier: 'premium' },
  'ui-craft': { title: 'UI/UX Craft & Animasi', tier: 'premium' },
  'audit-ops': { title: 'Audit Keamanan & Ops', tier: 'premium' },
};

/** Builds live bundle array from parsed GOOGLE-APPSCRIPT-SKILLS index.json + MONOREPO-SKILLS skill IDs. */
function buildBundlesFromLive({ appscriptIndex = null, monorepoSkills = null, fallback = BUNDLES } = {}) {
  const out = [];
  const allAppscriptIds = new Set();
  const coveredAppscriptIds = new Set();

  if (appscriptIndex && typeof appscriptIndex === 'object' && appscriptIndex.bundles && typeof appscriptIndex.bundles === 'object') {
    for (const s of Array.isArray(appscriptIndex.skills) ? appscriptIndex.skills : []) {
      const id = String(s?.id || s?.name || '').trim().toLowerCase();
      if (SAFE_ID.test(id)) allAppscriptIds.add(id);
    }
    for (const [rawId, b] of Object.entries(appscriptIndex.bundles)) {
      const id = String(rawId || '').trim().toLowerCase();
      if (!SAFE_ID.test(id) || !b || typeof b !== 'object') continue;
      const skills = cleanIds(b.skills, 40);
      if (!skills.length) continue;
      skills.forEach((sid) => { coveredAppscriptIds.add(sid); allAppscriptIds.add(sid); });
      const over = BUNDLE_TITLE_OVERRIDES[id] || {};
      out.push({
        id,
        group: 'appscript',
        groupLabel: 'Google Apps Script (GAS & Hybrid)',
        title: over.title || cleanStr(b.title, 80) || id,
        ...(over.badge ? { badge: over.badge } : {}),
        ...(over.required ? { required: true } : {}),
        tier: over.tier || 'premium',
        description: cleanStr(b.description, 220),
        skills,
      });
    }
    // Surface any new Apps Script skills not yet grouped in a bundle so nothing from GitHub is ever hidden.
    const extras = [...allAppscriptIds].filter((id) => !coveredAppscriptIds.has(id)).sort();
    if (extras.length) {
      out.push({
        id: 'appscript-extra',
        group: 'appscript',
        groupLabel: 'Google Apps Script (GAS & Hybrid)',
        title: 'Skill Apps Script Lainnya',
        tier: 'premium',
        description: `${extras.length} skill tambahan langsung dari repo GOOGLE-APPSCRIPT-SKILLS (AI, integrasi, otomasi, SaaS, notifikasi, dll).`,
        skills: extras,
      });
    }
  } else {
    for (const b of fallback.filter((x) => x.group === 'appscript')) {
      out.push(b);
      for (const s of b.skills || []) allAppscriptIds.add(s);
    }
  }

  const fallbackMono = fallback.find((b) => b.id === 'monorepo-core') || {
    id: 'monorepo-core',
    group: 'monorepo',
    groupLabel: 'Aplikasi Modern (Monorepo Next.js)',
    title: 'Monorepo Builder & UI',
    tier: 'premium',
    description: 'Alur Next.js + Tailwind v4 + shadcn/ui, animasi Motion/GSAP, keamanan, vibe coding & pre-deploy gate.',
    skills: [],
  };
  const monoSkills = monorepoSkills && monorepoSkills.length ? cleanIds(monorepoSkills, 50) : cleanIds(fallbackMono.skills, 50);
  out.push({
    ...fallbackMono,
    skills: monoSkills,
  });

  return {
    bundles: out,
    appscriptCount: allAppscriptIds.size,
    monorepoCount: monoSkills.length,
    appscriptVersion: cleanStr(appscriptIndex?.version, 24) || null,
  };
}

function readLocalCache({ env = process.env, home = os.homedir() } = {}) {
  const cacheRoot = env.SANTRI_SKILLS_CACHE || path.join(home, '.santri-skills', 'cache');
  let appscriptIndex = null;
  let monorepoSkills = null;
  try {
    const idxFile = path.join(cacheRoot, 'appscript', 'index.json');
    if (fs.existsSync(idxFile)) appscriptIndex = JSON.parse(fs.readFileSync(idxFile, 'utf8'));
  } catch { /* ignore */ }
  try {
    const monoDir = path.join(cacheRoot, 'monorepo', 'skills');
    if (fs.existsSync(monoDir)) {
      monorepoSkills = fs.readdirSync(monoDir, { withFileTypes: true })
        .filter((d) => d.isDirectory() && SAFE_ID.test(d.name) && fs.existsSync(path.join(monoDir, d.name, 'SKILL.md')))
        .map((d) => d.name)
        .sort();
    }
  } catch { /* ignore */ }
  return { appscriptIndex, monorepoSkills };
}

async function fetchJson(url, fetchImpl, timeoutMs = 10000) {
  const res = await fetchImpl(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'santri-code-extension' },
    signal: AbortSignal.timeout(timeoutMs),
    redirect: 'error',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/**
 * Syncs live skill/bundle catalog from both official GitHub repos, falling back to local cache then bundled defaults.
 */
async function syncCatalogFromGithub({ fetchImpl = globalThis.fetch, env = process.env, home = os.homedir(), timeoutMs = 10000 } = {}) {
  const local = readLocalCache({ env, home });
  let appscriptIndex = null;
  let monorepoSkills = null;
  const syncedRepos = [];

  if (typeof fetchImpl === 'function') {
    const [asRes, monoRes] = await Promise.allSettled([
      fetchJson(REPOS.appscript.indexUrl, fetchImpl, timeoutMs),
      fetchJson(REPOS.monorepo.apiUrl, fetchImpl, timeoutMs),
    ]);
    if (asRes.status === 'fulfilled' && asRes.value && typeof asRes.value === 'object') {
      appscriptIndex = asRes.value;
      syncedRepos.push(REPOS.appscript.repo);
    }
    if (monoRes.status === 'fulfilled' && Array.isArray(monoRes.value)) {
      const dirs = monoRes.value
        .filter((item) => item && item.type === 'dir' && SAFE_ID.test(String(item.name || '').toLowerCase()))
        .map((item) => String(item.name).toLowerCase())
        .sort();
      if (dirs.length) {
        monorepoSkills = dirs;
        syncedRepos.push(REPOS.monorepo.repo);
      }
    }
  }

  const usedGithub = syncedRepos.length > 0;
  const finalAppscript = appscriptIndex || local.appscriptIndex;
  const finalMonorepo = (monorepoSkills && monorepoSkills.length ? monorepoSkills : null) || local.monorepoSkills;
  const source = usedGithub ? 'github' : (finalAppscript || finalMonorepo ? 'cache' : 'bundled');
  const built = buildBundlesFromLive({ appscriptIndex: finalAppscript, monorepoSkills: finalMonorepo });

  return {
    bundles: built.bundles,
    meta: {
      source,
      syncedAt: new Date().toISOString(),
      syncedRepos,
      appscriptVersion: built.appscriptVersion,
      appscriptCount: built.appscriptCount,
      monorepoCount: built.monorepoCount,
      totalSkills: built.appscriptCount + built.monorepoCount,
    },
  };
}

module.exports = {
  REPOS,
  buildBundlesFromLive,
  readLocalCache,
  syncCatalogFromGithub,
};
