#!/usr/bin/env node
// scripts/build-web-skill-packs.js — Package GAS MOD SKILLS APPSCRIPT (29 modular skills)
// and KUMPULAN SKILLS (16 standalone ZIPs) into normalized, SHA-256 verified ZIPs + manifest.json
// ready for upload to santriverse.my.id/admin/skills (compatible with Gemini, ChatGPT & Claude).
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { readZip, prepareSkillPackage, writeZip } = require('../extension/zip.js');

const REPO_ROOT = path.resolve(__dirname, '..');
const WORKSPACE_ROOT = path.resolve(REPO_ROOT, '..');
const DEFAULT_GAS_SKILLS_DIR = path.join(WORKSPACE_ROOT, 'GAS MOD SKILLS APPSCRIPT', 'skills');
const DEFAULT_KUMPULAN_DIR = path.join(WORKSPACE_ROOT, 'KUMPULAN SKILLS');
const DEFAULT_OUT_DIR = path.join(REPO_ROOT, 'dist', 'web-skill-packs');

function sha256Hex(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

function parseFrontmatterField(markdown, field) {
  const front = /^\s*---\r?\n([\s\S]*?)\r?\n---/.exec(markdown);
  if (!front) return '';
  const body = front[1];
  const single = new RegExp(`^${field}:\\s*["']?([^"'\\r\\n]+?)["']?\\s*$`, 'm').exec(body);
  if (single && single[1] !== '>' && single[1] !== '|') return single[1].trim();
  const block = new RegExp(`^${field}:\\s*[>|]-?\\r?\\n((?:[ \\t]+.*\\r?\\n?)+)`, 'm').exec(body);
  if (block) {
    return block[1]
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(Boolean)
      .join(' ')
      .trim();
  }
  return '';
}

function titleFromSlug(slug) {
  return String(slug || '')
    .split('-')
    .map(w => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');
}

function collectFolderEntries(folderDir, baseDir = folderDir, out = []) {
  for (const item of fs.readdirSync(baseDir, { withFileTypes: true })) {
    if (item.name === '.git' || item.name === '__MACOSX' || item.name === 'node_modules' || item.name === '.DS_Store') continue;
    const full = path.join(baseDir, item.name);
    if (item.isDirectory()) {
      collectFolderEntries(folderDir, full, out);
    } else if (item.isFile()) {
      const rel = path.relative(folderDir, full).replace(/\\/g, '/');
      out.push({ path: rel, bytes: new Uint8Array(fs.readFileSync(full)) });
    }
  }
  return out;
}

function buildNormalizedZip(pkg) {
  const wrapped = pkg.files
    .slice()
    .sort((a, b) => a.path.localeCompare(b.path))
    .map(f => ({ path: `${pkg.name}/${f.path}`, bytes: f.bytes }));
  return writeZip(wrapped);
}

function summarizePackage(pkg, zipBytes, meta) {
  const skillMd = pkg.files.find(f => f.path === 'SKILL.md');
  const mdText = skillMd ? Buffer.from(skillMd.bytes).toString('utf8') : '';
  const description = parseFrontmatterField(mdText, 'description') || `Skill Santriverse: ${pkg.name}`;
  const version = parseFrontmatterField(mdText, 'version') || meta.defaultVersion || '1.0.0';
  const warnings = [];
  if (description.length > 1024) warnings.push('description > 1024 chars (Claude limit)');
  if (/claude|anthropic/i.test(pkg.name)) warnings.push('name contains claude/anthropic');

  const platforms = ['gemini', 'chatgpt'];
  if (!warnings.length) platforms.push('claude');

  return {
    slug: pkg.name,
    title: titleFromSlug(pkg.name),
    description,
    source: meta.source,
    version,
    file: meta.relFile,
    file_size: zipBytes.length,
    sha256: sha256Hex(zipBytes),
    file_count: pkg.files.length,
    platforms,
    warnings,
  };
}

async function buildWebSkillPacks({
  gasSkillsDir = DEFAULT_GAS_SKILLS_DIR,
  kumpulanDir = DEFAULT_KUMPULAN_DIR,
  outDir = DEFAULT_OUT_DIR,
} = {}) {
  fs.mkdirSync(outDir, { recursive: true });
  const packages = [];
  let gasModCount = 0;
  let kumpulanCount = 0;

  if (gasSkillsDir && fs.existsSync(gasSkillsDir)) {
    const gasOut = path.join(outDir, 'gas-mod');
    fs.mkdirSync(gasOut, { recursive: true });
    const folders = fs.readdirSync(gasSkillsDir, { withFileTypes: true })
      .filter(d => d.isDirectory())
      .map(d => d.name)
      .sort();

    for (const folder of folders) {
      const folderPath = path.join(gasSkillsDir, folder);
      if (!fs.existsSync(path.join(folderPath, 'SKILL.md'))) continue;
      const entries = collectFolderEntries(folderPath);
      const pkg = prepareSkillPackage(entries);
      const zipBytes = buildNormalizedZip(pkg);
      const relFile = `gas-mod/${pkg.name}.zip`;
      fs.writeFileSync(path.join(outDir, relFile), zipBytes);
      packages.push(summarizePackage(pkg, zipBytes, {
        source: 'gas-mod-skills-appscript',
        defaultVersion: '1.4.0',
        relFile,
      }));
      gasModCount++;
    }
  }

  if (kumpulanDir && fs.existsSync(kumpulanDir)) {
    const kOut = path.join(outDir, 'kumpulan-skills');
    fs.mkdirSync(kOut, { recursive: true });
    const zips = fs.readdirSync(kumpulanDir)
      .filter(f => f.toLowerCase().endsWith('.zip'))
      .sort();

    for (const file of zips) {
      const rawBuf = fs.readFileSync(path.join(kumpulanDir, file));
      const entries = await readZip(rawBuf);
      const pkg = prepareSkillPackage(entries);
      const zipBytes = buildNormalizedZip(pkg);
      const relFile = `kumpulan-skills/${pkg.name}.zip`;
      fs.writeFileSync(path.join(outDir, relFile), zipBytes);
      packages.push(summarizePackage(pkg, zipBytes, {
        source: 'kumpulan-skills',
        defaultVersion: '1.0.0',
        relFile,
      }));
      kumpulanCount++;
    }
  }

  const manifest = {
    generated_at: new Date().toISOString(),
    total: packages.length,
    counts: {
      gas_mod: gasModCount,
      kumpulan_skills: kumpulanCount,
    },
    packages,
  };
  const manifestPath = path.join(outDir, 'manifest.json');
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  return { manifest, manifestPath, outDir };
}

if (require.main === module) {
  buildWebSkillPacks()
    .then(({ manifest, manifestPath }) => {
      console.log(`Built ${manifest.total} web skill packs (gas-mod: ${manifest.counts.gas_mod}, kumpulan-skills: ${manifest.counts.kumpulan_skills})`);
      console.log(`Manifest: ${manifestPath}`);
    })
    .catch(err => {
      console.error('build-web-skill-packs failed:', err.message);
      process.exit(1);
    });
}

module.exports = { buildWebSkillPacks, parseFrontmatterField, titleFromSlug };
