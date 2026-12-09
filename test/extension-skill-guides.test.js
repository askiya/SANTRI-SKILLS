'use strict';
// Panduan pakai per skill Apps Script: kapan dipakai, cocok untuk apa, contoh perintah.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const guides = require('../extension/skill-guides.js');
const catalog = require('../extension/catalog.js');
const zipMod = require('../extension/zip.js');
const { buildWebSkillPacks } = require('../scripts/build-web-skill-packs.js');

const GAS_SKILLS = path.join(__dirname, '..', '..', 'GAS MOD SKILLS APPSCRIPT', 'skills');
const EXT = path.join(__dirname, '..', 'extension');

test('every Apps Script skill has a complete guide', { skip: !fs.existsSync(GAS_SKILLS) && 'GAS MOD SKILLS APPSCRIPT not next to this repo' }, () => {
  const folders = fs.readdirSync(GAS_SKILLS).filter(f => fs.existsSync(path.join(GAS_SKILLS, f, 'SKILL.md'))).sort();
  assert.deepEqual(Object.keys(guides.SKILL_GUIDES).sort(), folders);
});

test('guides are complete, short enough for Claude, and link to real skills', () => {
  const slugs = new Set(Object.keys(guides.SKILL_GUIDES));
  for (const [slug, g] of Object.entries(guides.SKILL_GUIDES)) {
    assert.ok(g.nama && g.kelompok, slug);
    assert.ok(g.ringkas.length >= 60 && g.ringkas.length <= 200, `${slug}: ringkas ${g.ringkas.length} karakter`);
    assert.doesNotMatch(g.ringkas, /[<>]/, slug);
    assert.ok(g.kapan.length >= 3, `${slug}: kapan`);
    assert.ok(g.cocok.length >= 2, `${slug}: cocok`);
    assert.ok(g.siapkan.length >= 1, `${slug}: siapkan`);
    assert.ok(g.contoh.length >= 1 && g.contoh.every(c => c.length > 20), `${slug}: contoh`);
    for (const other of g.pasangan) assert.ok(slugs.has(other) && other !== slug, `${slug}: pasangan ${other}`);
    assert.ok(guides.KELOMPOK.includes(g.kelompok), `${slug}: kelompok ${g.kelompok}`);
  }
});

test('example prompts start with the call for each AI', () => {
  const item = { slug: 'apps-script-ui-ux', title: 'Apps Script Ui Ux' };
  assert.equal(guides.callFor(item, 'gemini'), '/apps-script-ui-ux');
  assert.equal(guides.callFor(item, 'chatgpt'), '@Apps Script Ui Ux');
  assert.equal(guides.callFor(item, 'claude'), 'Gunakan skill apps-script-ui-ux.');
  assert.ok(guides.promptFor(item, 'gemini', 0).startsWith('/apps-script-ui-ux '));
});

test('catalog card shows the guide with copyable examples; unknown skills stay as before', () => {
  const item = { id: 9, slug: 'apps-script-ui-ux', title: 'Apps Script Ui Ux', kind: 'skill', version: '1.5.0', description: 'x' };
  const html = catalog.renderCard(item, 'chatgpt');
  const g = guides.SKILL_GUIDES['apps-script-ui-ux'];
  assert.ok(html.includes('<details class="guide"'));
  assert.ok(html.includes(catalog.esc(g.nama)));
  assert.ok(html.includes(catalog.esc(g.kapan[0])));
  assert.ok(html.includes('data-action="copy-guide"') && html.includes('data-index="0"'));
  assert.ok(html.includes(catalog.esc(guides.promptFor(item, 'chatgpt', 0))));
  assert.ok(!catalog.renderCard({ ...item, slug: 'skill-lain' }, 'gemini').includes('class="guide"'));
  assert.ok(!catalog.renderCard({ ...item, kind: 'gem' }, 'gemini').includes('class="guide"'));
});

test('side panel loads the guides before the catalog and copies examples', () => {
  const html = fs.readFileSync(path.join(EXT, 'sidepanel.html'), 'utf8');
  assert.ok(html.indexOf('<script src="skill-guides.js"></script>') > -1);
  assert.ok(html.indexOf('skill-guides.js') < html.indexOf('catalog.js'));
  const js = fs.readFileSync(path.join(EXT, 'sidepanel.js'), 'utf8');
  assert.match(js, /action === 'copy-guide'/);
});

test('web ZIPs use the Indonesian summary as the SKILL.md description', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'guides-'));
  try {
    const dir = path.join(tmp, 'gas', 'apps-script-ui-ux');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'SKILL.md'), '---\nname: apps-script-ui-ux\ndescription: Long English text with <img> tags.\n---\n# UI\n');
    const outDir = path.join(tmp, 'out');
    const { manifest } = await buildWebSkillPacks({ gasSkillsDir: path.join(tmp, 'gas'), kumpulanDir: '', outDir });
    const ringkas = guides.SKILL_GUIDES['apps-script-ui-ux'].ringkas;
    assert.equal(manifest.packages[0].description, ringkas);
    const entries = await zipMod.readZip(fs.readFileSync(path.join(outDir, manifest.packages[0].file)));
    const md = Buffer.from(entries.find(e => e.path === 'SKILL.md').bytes).toString('utf8');
    assert.ok(md.includes(`\ndescription: "${ringkas.replace(/"/g, '\\"')}"\n`));
    assert.ok(!md.includes('<img>'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
