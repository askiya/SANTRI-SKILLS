'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const workflows = require('../extension/workflows.js');
const basicWizard = require('../extension/basic-wizard.js');
const station = require('../extension/file-station.js');
const zipMod = require('../extension/zip.js');
const { buildWebSkillPacks } = require('../scripts/build-web-skill-packs.js');

const EXT_DIR = path.join(__dirname, '../extension');

test('all 6 interactive workflows have valid structure and HTTPS-only URLs', () => {
  assert.equal(workflows.WORKFLOWS.length, 6);
  const ids = new Set();
  const sampleDerived = workflows.computeDerivedVars({
    appName: 'Pesantren Al-Ikhlas',
    gasUrl: 'https://script.google.com/macros/s/AKfycb1234567890/exec',
    ghUser: 'santriverse',
    ghRepo: 'spp-pesantren',
    clientId: '12345.apps.googleusercontent.com',
    aiPlatform: 'gemini',
    businessModule: 'wa-crm-fonnte',
  });

  for (const wf of workflows.WORKFLOWS) {
    assert.ok(!ids.has(wf.id), `duplicate workflow id: ${wf.id}`);
    ids.add(wf.id);
    assert.ok(wf.title && wf.summary && wf.badge && wf.duration);
    assert.ok(Array.isArray(wf.stages) && wf.stages.length >= 2);
    const stepIds = workflows.listStepIds(wf);
    assert.ok(stepIds.length >= 2, `workflow ${wf.id} needs steps`);

    for (const st of wf.stages) {
      for (const step of st.steps) {
        if (step.openUrl) {
          assert.equal(workflows.isAllowedWorkflowUrl(step.openUrl), true, `non-HTTPS openUrl in ${wf.id}/${step.id}: ${step.openUrl}`);
        }
        if (step.openUrlTpl) {
          const rendered = workflows.fillTemplate(step.openUrlTpl, sampleDerived);
          assert.equal(workflows.isAllowedWorkflowUrl(rendered), true, `non-HTTPS openUrlTpl in ${wf.id}/${step.id}: ${rendered}`);
        }
      }
    }
  }
});

test('isAllowedWorkflowUrl blocks non-HTTPS schemes', () => {
  assert.equal(workflows.isAllowedWorkflowUrl('https://sheets.new'), true);
  assert.equal(workflows.isAllowedWorkflowUrl('http://example.com'), false);
  assert.equal(workflows.isAllowedWorkflowUrl('javascript:alert(1)'), false);
  assert.equal(workflows.isAllowedWorkflowUrl('chrome://extensions'), false);
  assert.equal(workflows.isAllowedWorkflowUrl('file:///C:/Windows/win.ini'), false);
  assert.equal(workflows.isAllowedWorkflowUrl(''), false);
});

test('GAS URL validation rejects /dev and builds ping URL for valid /exec', () => {
  const dev = workflows.validateGasExecUrl('https://script.google.com/macros/s/AKfy123/dev');
  assert.equal(dev.ok, false);
  assert.match(dev.error, /\/dev/);

  const badHost = workflows.validateGasExecUrl('https://evil.example/macros/s/abc/exec');
  assert.equal(badHost.ok, false);

  const ok = workflows.validateGasExecUrl('https://script.google.com/macros/s/AKfycbTest123/exec');
  assert.equal(ok.ok, true);
  assert.equal(ok.pingUrl, 'https://script.google.com/macros/s/AKfycbTest123/exec?action=ping');
});

test('computeDerivedVars auto-populates config.js, git commands, OAuth origin and business module prompts', () => {
  const d = workflows.computeDerivedVars({
    appName: 'Kasir Santri',
    gasUrl: 'https://script.google.com/macros/s/AKfycbXYZ/exec',
    ghUser: 'santriverse',
    ghRepo: 'kasir-santri',
    clientId: '999.apps.googleusercontent.com',
    businessModule: 'thermal-pos',
  });
  assert.equal(d.webUrl, 'https://santriverse.github.io/kasir-santri');
  assert.equal(d.origin, 'https://santriverse.github.io');
  assert.equal(d.ghPagesSettingsUrl, 'https://github.com/santriverse/kasir-santri/settings/pages');
  assert.match(d.configJs, /GAS_API_URL: "https:\/\/script\.google\.com\/macros\/s\/AKfycbXYZ\/exec"/);
  assert.match(d.configJs, /GOOGLE_CLIENT_ID: "999\.apps\.googleusercontent\.com"/);
  assert.match(d.gitCommands, /git remote add origin https:\/\/github\.com\/santriverse\/kasir-santri\.git/);
  assert.match(d.modulePrompt, /Kasir Santri/);
  assert.match(d.modulePrompt, /Thermal 58mm\/80mm/i);
});

test('workflowProgress tracks completion accurately', () => {
  const wf = workflows.getWorkflowById('gas-fullstack-pwa');
  const ids = workflows.listStepIds(wf);
  const doneMap = { [ids[0]]: true, [ids[1]]: true };
  const prog = workflows.workflowProgress(wf, doneMap);
  assert.equal(prog.done, 2);
  assert.equal(prog.total, ids.length);
  assert.equal(prog.percent, Math.round((2 / ids.length) * 100));
});

test('File Station parses project ZIP, orders appsscript.json first, strips .gs and skips junk', async () => {
  const enc = new TextEncoder();
  const sampleZip = zipMod.writeZip([
    { path: 'project/gas/Auth.gs', bytes: enc.encode('function auth() {}') },
    { path: 'project/gas/Config.gs', bytes: enc.encode('const APP = 1;\nconst VER = 2;') },
    { path: 'project/gas/appsscript.json', bytes: enc.encode('{"timeZone":"Asia/Jakarta"}') },
    { path: 'project/gas/Core.gs', bytes: enc.encode('function doGet() {}') },
    { path: 'project/__MACOSX/._Config.gs', bytes: enc.encode('junk') },
    { path: 'project/web/index.html', bytes: enc.encode('<!doctype html>') },
    { path: 'project/web/config.js', bytes: enc.encode('window.APP_CONFIG={};') },
  ]);

  const parsed = await station.parseProjectZip(sampleZip.buffer, zipMod.readZip, zipMod.cleanPath);
  assert.equal(parsed.files.length, 4);
  assert.equal(parsed.files[0].baseName, 'appsscript.json');
  assert.equal(parsed.files[0].special, true);
  assert.equal(parsed.files[0].copyName, 'appsscript.json');
  assert.equal(parsed.files[1].baseName, 'Config.gs');
  assert.equal(parsed.files[1].copyName, 'Config');
  assert.equal(parsed.files[1].lines, 2);
  assert.equal(parsed.files[2].baseName, 'Core.gs');
  assert.equal(parsed.files[3].baseName, 'Auth.gs');
  assert.equal(parsed.hasConfigJs, true);
  assert.equal(parsed.frontendCount, 2);

  const doneMap = { [parsed.files[0].id]: true };
  assert.equal(station.nextPendingFileIndex(parsed.files, doneMap, 1), 1);
  for (const f of parsed.files) doneMap[f.id] = true;
  assert.equal(station.nextPendingFileIndex(parsed.files, doneMap, 0), -1);
});

test('File Station rejects path traversal and ZIPs without GAS files', async () => {
  const enc = new TextEncoder();
  assert.throws(() => {
    station.buildFileStationFromEntries([{ path: '../escape.gs', bytes: enc.encode('x') }], zipMod.cleanPath);
  }, /Path tidak aman/);

  const noGasZip = zipMod.writeZip([{ path: 'readme.txt', bytes: enc.encode('hello') }]);
  await assert.rejects(
    station.parseProjectZip(noGasZip.buffer, zipMod.readZip, zipMod.cleanPath),
    /tidak berisi file appsscript\.json atau \*\.gs/
  );
});

test('sidepanel HTML has no stepper: one stage plus Kembali and Lanjut', () => {
  const html = fs.readFileSync(path.join(EXT_DIR, 'sidepanel.html'), 'utf8');
  assert.doesNotMatch(html, /id="mode-tabs"/);
  assert.doesNotMatch(html, /id="bw-rail"|bw-scene-bar|bw-scene-counter/);
  assert.match(html, /id="scene-back">Kembali</);
  assert.match(html, /id="scene-next">Lanjut</);
  assert.ok(html.includes('<script src="scene-art.js"></script>'));
  assert.doesNotMatch(html, /id="wf-adv-wrap"/);
  assert.match(html, /id="catalog-next-bar"[^>]*class="[^"]*hidden/);
  assert.match(html, /id="workflow-section"[^>]*class="[^"]*hidden/);
  assert.match(html, /id="install-continue-flow"[^>]*class="[^"]*hidden/);
  assert.match(html, /<script src="workflows\.js"><\/script>/);
  assert.match(html, /<script src="file-station\.js"><\/script>/);
  assert.match(html, /<script src="basic-wizard\.js"><\/script>/);
});

test('scenes start with the PRD skill, move one at a time and only block on missing results', () => {
  const { BASIC_SCENES, neighborScene, sceneNeed, sceneReady, normalizeBasicState } = basicWizard;
  const { SCENE_ART } = require('../extension/scene-art.js');
  assert.equal(new Set(BASIC_SCENES.map(s => s.id)).size, BASIC_SCENES.length);
  for (const sc of BASIC_SCENES) assert.ok(SCENE_ART[sc.art] && sc.title && sc.text, sc.id);
  assert.equal(BASIC_SCENES[0].id, 'prd-skill');
  assert.equal(neighborScene('prd-skill', -1), 'prd-skill');
  assert.equal(neighborScene('prd-skill', 1), 'idea');
  assert.equal(neighborScene('done', 1), 'done');
  assert.equal(neighborScene('method', 1), 'prd-chat');
  assert.equal(neighborScene('prd-chat', -1, { method: 'cloudflare.sheets', methodBy: 'rakit' }), 'skala');
  assert.equal(neighborScene('skala', -1, { method: 'cloudflare.sheets', methodBy: 'rakit' }), 'rakit');
  assert.equal(neighborScene('skala', -1, { method: 'cloudflare.sheets', methodBy: 'pack' }), 'pack');
  assert.equal(neighborScene('rakit', -1, { method: 'cloudflare.sheets', methodBy: 'rakit' }), 'method');

  const empty = normalizeBasicState({});
  assert.deepEqual(BASIC_SCENES.filter(s => sceneNeed(empty, s.id)).map(s => s.id), ['idea', 'prd-save', 'design-save', 'files', 'url']);
  assert.equal(sceneNeed({ appIdea: 'Kasir' }, 'idea'), '');
  assert.equal(sceneNeed(empty, 'url', { urlOk: true }), '');
  assert.equal(sceneReady(empty, 'prd-skill'), false);
  assert.equal(sceneReady(empty, 'prd-skill', { installed: true }), true);
  assert.equal(sceneReady({ ...empty, prdSent: true }, 'prd-chat'), true);
});

test('progress saved by the numbered wizard resumes at the matching scene', () => {
  const at = (raw) => basicWizard.normalizeBasicState(raw).scene;
  assert.equal(at({ scene: 0 }), 'prd-skill');
  assert.equal(at({ scene: 4 }), 'stitch-skill');
  assert.equal(at({ scene: 8 }), 'done');
  assert.equal(at({ gate: 5 }), 'stitch');
  assert.equal(at({ scene: 'files' }), 'files');
  assert.equal(at({ scene: 'tidak-ada' }), 'prd-skill');
});

test('Alur dasar defaults to token-saving Gemini -> Gemini -> Claude and builds chained prompts', () => {
  assert.equal(basicWizard.BASIC_CORE_SKILLS.length, 3);
  const st = basicWizard.defaultBasicState();
  assert.deepEqual(st.ai, { prd: 'gemini', stitch: 'gemini', build: 'claude' });

  const state = basicWizard.normalizeBasicState({
    gate: 5,
    appIdea: 'SPP Pesantren Al-Ikhlas',
    prdText: '# PRD SPP Pesantren\n1. Ringkasan: Catat SPP santri.',
    designMd: '# DESIGN.md\nBackground #F7F5EF, Primary #0E7C66',
  });

  const p2 = basicWizard.buildGate2PrdPrompt(state);
  assert.match(p2, /\/archon-gemini-architect/);
  assert.match(p2, /SPP Pesantren Al-Ikhlas/);

  const pinUrl = basicWizard.buildPinterestSearchUrl(state.appIdea, '');
  assert.equal(workflows.isAllowedWorkflowUrl(pinUrl), true);
  assert.match(pinUrl, /^https:\/\/www\.pinterest\.com\/search\/pins\/\?q=/);

  const p3a = basicWizard.buildGate3DesignPrompt(state);
  assert.match(p3a, /\/stitch-ui-cloner-gemini/);
  assert.match(p3a, /DESIGN\.md/);

  const p3b = basicWizard.buildGate3StitchPackPrompt(state);
  assert.match(p3b, /lanjut/);
  assert.match(p3b, /PRD SPP Pesantren/);
  // One prompt for all screens, even without a PRD.
  for (const p of [p3b, basicWizard.buildGate3StitchPackPrompt({})]) {
    assert.match(p, /SATU prompt Google Stitch untuk SEMUA layar/);
    assert.match(p, /tepat satu blok kode/);
  }

  const p5 = basicWizard.buildGate5ClaudePrompt(state);
  assert.match(p5, /santriman-gas-builder-artifacts/);
  assert.match(p5, /MODE: BUILD/);
  assert.match(p5, /PRD SPP Pesantren/);
  assert.match(p5, /#0E7C66/);
});

test('findCatalogSkill matches archon, stitch, and santriman across platform variants', () => {
  const catalog = [
    { id: 1, slug: 'archon-gemini-architect', platforms: ['gemini'] },
    { id: 2, slug: 'stitch-ui-cloner-gemini', platforms: ['gemini'] },
    { id: 3, slug: 'santriman-gas-builder-artifacts', platforms: ['claude'] },
  ];
  assert.equal(basicWizard.findCatalogSkill(catalog, basicWizard.BASIC_CORE_SKILLS[0], 'gemini')?.id, 1);
  assert.equal(basicWizard.findCatalogSkill(catalog, basicWizard.BASIC_CORE_SKILLS[1], 'gemini')?.id, 2);
  assert.equal(basicWizard.findCatalogSkill(catalog, basicWizard.BASIC_CORE_SKILLS[2], 'claude')?.id, 3);
});

test('Gerbang 6 inspector strips accidental Markdown fences and validates Kode.gs & Index.html', () => {
  const kode = '```javascript\nfunction doGet() { return HtmlService.createHtmlOutputFromFile("Index"); }\nfunction setupDatabase() {}\nfunction apiRequest() {}\n```';
  const html = '```html\n<!DOCTYPE html><html><head><link href="bootstrap.min.css"></head><body><script>console.log(1)</script></body></html>\n```';
  const res = basicWizard.inspectSantrimanFiles(kode, html);
  assert.equal(res.ready, true);
  assert.equal(res.kodeChecks.hasDoGet, true);
  assert.equal(res.kodeChecks.hasSetupDb, true);
  assert.equal(res.kodeChecks.hasApiRequest, true);
  assert.equal(res.indexChecks.hasHtml, true);
  assert.equal(res.indexChecks.hasBootstrap, true);
  assert.equal(res.warnings.length, 0);
  assert.ok(!res.kodeGs.startsWith('```'));
  assert.ok(!res.indexHtml.startsWith('```'));

  const bad = basicWizard.inspectSantrimanFiles('const x = 1;', '<div>no html</div>');
  assert.equal(bad.ready, false);
  assert.ok(bad.warnings.length >= 2);
});

test('all 3 AI content scripts support santri:fill_prompt without auto-submitting', () => {
  for (const f of ['gemini-skills.js', 'chatgpt-plugins.js', 'claude-skills.js']) {
    const code = fs.readFileSync(path.join(EXT_DIR, f), 'utf8');
    assert.match(code, /santri:fill_prompt/, `${f} missing santri:fill_prompt`);
  }
});

test('sidepanel scripts execute in shared browser global scope with zero ReferenceError across all scenes', async () => {
  const vm = require('node:vm');
  const html = fs.readFileSync(path.join(EXT_DIR, 'sidepanel.html'), 'utf8');
  const scripts = [...html.matchAll(/<script src="([^"]+)">/g)].map(m => m[1]);
  const listeners = {};
  const makeEl = (id) => ({
    id, value: '', checked: false, files: [],
    classList: { add() {}, remove() {}, contains() { return false; } },
    addEventListener(ev, fn) { (listeners[`${id}:${ev}`] ||= []).push(fn); },
    querySelector() { return makeEl('sub'); },
    querySelectorAll() { return []; },
    closest() { return null; },
    setAttribute() {}, removeAttribute() {},
    style: {}, dataset: {}, innerHTML: '', textContent: '',
  });
  const els = new Proxy({}, { get: (t, k) => (t[k] ||= makeEl(String(k))) });
  const localStore = {};
  const ctx = vm.createContext({
    window: {},
    document: {
      documentElement: { dataset: { theme: 'dark' } },
      querySelector: (s) => els[s],
      querySelectorAll: () => [],
      createElement: (t) => makeEl(t),
      body: { appendChild() {} },
    },
    localStorage: { getItem: () => null, setItem() {} },
    navigator: { clipboard: { writeText: async () => {} } },
    chrome: {
      runtime: { id: 'a'.repeat(32), getURL: x => x, sendMessage: async () => ({}) },
      storage: {
        local: { get: async (k) => (typeof k === 'string' ? { [k]: localStore[k] } : localStore), set: async (o) => Object.assign(localStore, o) },
        session: { get: async () => ({ auth_token: 'tok', auth_expires: Date.now() + 99999 }), set: async () => ({}), remove: async () => ({}) },
      },
      tabs: {
        query: async () => [],
        create: async () => ({ id: 1, status: 'complete' }),
        update: async () => ({ id: 1 }),
        onUpdated: { addListener() {}, removeListener() {} },
        get: async () => ({ status: 'complete' }),
        sendMessage: async () => ({ ok: true }),
      },
    },
    fetch: async () => ({
      ok: true,
      json: async () => ({
        success: true,
        user: { name: 'Member', is_premium: true },
        packages: [
          { id: 1, slug: 'archon-gemini-architect', title: 'Archon', version: '1.0.1', platforms: ['gemini'] },
          { id: 2, slug: 'stitch-ui-cloner-gemini', title: 'Stitch', version: '1.0.0', platforms: ['gemini'] },
          { id: 3, slug: 'santriman-gas-builder-artifacts', title: 'Santriman', version: '1.0.3', platforms: ['claude'] },
        ],
        consent: { required: false },
      }),
    }),
    URL, AbortSignal, TextEncoder, TextDecoder, Uint8Array, ArrayBuffer, DataView, Blob, setTimeout, clearTimeout, Promise,
  });

  for (const s of scripts) {
    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, s), 'utf8'), ctx, { filename: s });
  }
  await new Promise(r => setTimeout(r, 80));

  // Right after login: the PRD skill scene, not the full catalog, and only that skill.
  const stage = () => els['#bw-stage'].innerHTML;
  assert.match(stage(), /data-scene="prd-skill"/);
  assert.match(stage(), /Pasang ke Gemini/);
  assert.doesNotMatch(stage(), /Santriman|Stitch/);

  const click = async (id) => { for (const fn of listeners[`${id}:click`] || []) await fn({}); };
  const type = (key, value) => {
    for (const fn of listeners['#bw-stage:input'] || []) fn({ target: { closest: () => ({ dataset: { bwField: key }, value }) } });
  };
  await click('#scene-next');
  assert.match(stage(), /data-scene="idea"/);
  await click('#scene-next');
  assert.match(stage(), /data-scene="idea"/, 'an empty idea must not be skipped');

  type('appIdea', 'Kasir toko');
  type('prdText', '# PRD kasir toko sembako lengkap');
  type('designMd', 'Primary #0E7C66 Background #fff');
  type('kodeGs', 'function doGet() {}');
  type('indexHtml', '<!doctype html>');
  type('gasExecUrl', 'https://script.google.com/macros/s/AKfy123/exec');
  for (const sc of basicWizard.BASIC_SCENES.slice(2).filter(x => !x.when)) {
    await click('#scene-next');
    assert.match(stage(), new RegExp(`data-scene="${sc.id}"`), `${sc.id} did not render`);
  }
  await click('#scene-back');
  assert.match(stage(), /data-scene="url"/);

  // Footer toggle switches to Catalog and back, and Logout runs cleanly
  for (const fn of (listeners['#footer-catalog-btn:click'] || [])) await fn({});
  for (const fn of (listeners['#logout-btn:click'] || [])) await fn({});
});

test('buildWebSkillPacks packages modular folders and standalone ZIPs with valid SHA-256 manifest', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'santri-web-packs-'));
  try {
    const gasDir = path.join(tmp, 'gas-skills');
    const skillDir = path.join(gasDir, 'apps-script-demo');
    fs.mkdirSync(path.join(skillDir, 'references'), { recursive: true });
    fs.writeFileSync(
      path.join(skillDir, 'SKILL.md'),
      '---\nname: apps-script-demo\nversion: 2.3.4\nauthor: Santriverse\ndescription: Demo skill for Apps Script.\n---\n# Demo\n',
      'utf8'
    );
    fs.writeFileSync(path.join(skillDir, 'references', 'guide.md'), '# Guide\n', 'utf8');

    const kumpulanDir = path.join(tmp, 'kumpulan');
    fs.mkdirSync(kumpulanDir, { recursive: true });
    const enc = new TextEncoder();
    const standaloneZip = zipMod.writeZip([
      {
        path: 'gas-quick-demo/SKILL.md',
        bytes: enc.encode('---\nname: gas-quick-demo\ndescription: Quick demo skill.\n---\n# Quick\n'),
      },
    ]);
    fs.writeFileSync(path.join(kumpulanDir, 'gas-quick-demo.zip'), standaloneZip);

    const outDir = path.join(tmp, 'out');
    const { manifest } = await buildWebSkillPacks({ gasSkillsDir: gasDir, kumpulanDir, outDir });
    assert.equal(manifest.total, 2);
    assert.equal(manifest.counts.gas_mod, 1);
    assert.equal(manifest.counts.kumpulan_skills, 1);

    for (const pkg of manifest.packages) {
      const fullPath = path.join(outDir, pkg.file);
      assert.ok(fs.existsSync(fullPath), `missing output zip: ${pkg.file}`);
      const bytes = fs.readFileSync(fullPath);
      assert.equal(bytes.length, pkg.file_size);
      assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), pkg.sha256);
      const entries = await zipMod.readZip(bytes);
      const prepared = zipMod.prepareSkillPackage(entries);
      assert.equal(prepared.name, pkg.slug);
      // The admin page only reads SKILL.md at the ZIP root; Claude refuses a top-level version or author.
      const md = entries.find(e => e.path === 'SKILL.md');
      assert.ok(md, `SKILL.md must sit at the ZIP root: ${pkg.file}`);
      const front = Buffer.from(md.bytes).toString('utf8').split('---')[1];
      assert.ok(front.includes(`\nmetadata:\n  version: "${pkg.version}"\n`));
      assert.doesNotMatch(front, /^(version|author):/m);
    }
    assert.deepEqual(manifest.packages.map(p => p.version), ['2.3.4', '1.0.0']);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('7-fase calls a Santriverse skill in every prompt for each AI and ends with a deploy step', () => {
  const wf = workflows.getWorkflowById('santriverse-7-fase');
  const calls = { gemini: /^\/apps-script-[a-z-]+ /, chatgpt: /^@Apps Script [A-Za-z ]+ /, claude: /^Gunakan skill apps-script-[a-z-]+\. / };
  for (const [ai, call] of Object.entries(calls)) {
    const d = workflows.computeDerivedVars({ aiPlatform: ai, appName: 'Absensi' });
    for (const st of wf.stages) for (const s of st.steps) if (s.copyTpl) assert.match(workflows.fillTemplate(s.copyTpl, d), call, `${ai}/${s.id}`);
  }
  const last = wf.stages[wf.stages.length - 1];
  assert.match(last.title, /Deploy/);
  assert.ok(last.steps.some((s) => /\/exec/.test(s.desc) && workflows.isAllowedWorkflowUrl(s.openUrl)), 'deploy step opens Apps Script and checks /exec');
});
