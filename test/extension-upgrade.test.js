'use strict';
// Gerbang lanjutan: membaca aplikasi GAS, file PWA + jembatan, dan penggabungan Database.gs.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const up = require('../extension/app-upgrade.js');
const kit = require('../extension/supabase-kit.js');
const { qrMatrix } = require('../extension/qr.js');
const { SCENE_ART } = require('../extension/scene-art.js');
const basicWizardSceneIds = require('../extension/basic-wizard.js').BASIC_SCENES.map(s => s.id);

const EXEC = 'https://script.google.com/macros/s/AKfycbx/exec';
// Pola 1: satu pintu apiRequest. Pola 2: banyak fungsi, dipanggil lewat nama.
const KODE = `var API = { list: handleList_ };
function doGet() {}
function setupDatabase() { SpreadsheetApp.getActiveSpreadsheet(); }
function apiRequest(action, payload) { return API[action](payload); }
function handleList_(p) { return getTable_('Items').concat(p.tambah); }
function getTable_(name) { return SpreadsheetApp.openById('x').getSheetByName(name); }`;
const INDEX = `<html><head><title>T</title></head><body><script>
google.script.run.withSuccessHandler(ok).withFailureHandler(no).apiRequest('list', {});
</script></body></html>`;
const app = (over) => up.newApp({ name: 'Kasir Toko', execUrl: EXEC, kodeGs: KODE, indexHtml: INDEX, ...over });

test('setiap scene punya gambar, id unik, dan jalur yang tersambung', () => {
  const ids = up.UPGRADE_SCENES.map(s => s.id);
  assert.equal(new Set([...ids, ...basicWizardSceneIds]).size, ids.length + basicWizardSceneIds.length);
  for (const s of up.UPGRADE_SCENES) assert.ok(SCENE_ART[s.art], s.id);
  assert.equal(up.upgradeNeighbor('up-apps', -1), null);
  assert.equal(up.upgradeNeighbor('up-app', -1, false), null);
  assert.equal(up.upgradeNeighbor('up-app', -1, true), 'up-apps');
  for (const id of ['hp-file', 'sb-backup']) assert.equal(up.upgradeNeighbor(id, -1), 'up-choose');
  for (const id of ['hp-done', 'sb-done']) assert.equal(up.upgradeNeighbor(id, 1), 'up-choose');
});

test('hanya fungsi server yang dipakai tampilan masuk ke jembatan', () => {
  assert.deepEqual(up.readGasApp(app()).fns, ['apiRequest']);
  const dynamic = { kodeGs: 'function getA() {}\nfunction hapusSemua() {}\nfunction rahasia_() {}', indexHtml: "<script>const call = (n, a) => google.script.run.withSuccessHandler(x)[n](a); call('getA');</script>" };
  assert.deepEqual(up.calledServerFunctions(dynamic.kodeGs, dynamic.indexHtml), ['getA']);
});

test('aplikasi yang tidak cocok dijelaskan, bukan dipaksakan', () => {
  assert.deepEqual(up.readGasApp(app()).problems, { hp: '', sb: '', live: 'Selesaikan dulu Gerbang HP atau Cloudflare.', ramai: '' });
  assert.equal(up.readGasApp(app({ data: { hpDone: true } })).problems.live, '');
  assert.match(up.readGasApp(app({ kodeGs: `${KODE}\nfunction doPost(e) {}` })).problems.hp, /doPost/);
  assert.match(up.readGasApp(app({ indexHtml: `<?= x ?>${INDEX}` })).problems.hp, /template/);
  assert.match(up.readGasApp(app({ gsCount: 2 })).problems.sb, /beberapa file/);
  // Versi percobaan Supabase tidak boleh ikut diterapkan lewat Gerbang HP.
  assert.match(up.readGasApp(app({ data: { sbKode: true } })).problems.hp, /Supabase/);
  assert.equal(up.readGasApp(app({ data: { sbKode: true, sbDone: true } })).problems.hp, '');
});

test('halaman PWA memanggil jembatan dan menerima hasil atau error', async () => {
  const g = vm.createContext({ ContentService: { MimeType: {}, createTextOutput: (text) => ({ text, setMimeType() { return this; } }) } });
  vm.runInContext("function apiRequest(a, p) { if (a === 'gagal') throw new Error('Stok habis'); return [a, p]; }\nfunction setupDatabase() { throw 1; }", g);
  vm.runInContext(up.buildBridgeGs(['apiRequest']), g);
  const post = (body) => JSON.parse(g.doPost({ postData: { contents: body } }).text);
  assert.equal(post(`{"fn":"${up.BRIDGE_PING}"}`).data, up.BRIDGE_PING);
  for (const fn of ['setupDatabase', 'constructor', '__proto__']) assert.equal(post(JSON.stringify({ fn })).ok, false, fn);

  const html = up.buildPwaIndex(app());
  assert.ok(html.indexOf('window.google.script.run') < html.indexOf("apiRequest('list'"), 'shim dimuat lebih dulu');
  const sent = [];
  const window = {};
  vm.runInNewContext(/<script>\n([\s\S]*?)\n<\/script>/.exec(html)[1], {
    window, navigator: {}, console, Proxy, JSON, Error,
    fetch: async (url, o) => { sent.push([url, o.headers['Content-Type']]); return { json: async () => post(o.body) }; },
  });
  const run = (a) => new Promise((ok, no) => window.google.script.run.withSuccessHandler(ok).withFailureHandler(no).apiRequest(a, { x: 1 }));
  assert.deepEqual(await run('list'), ['list', { x: 1 }]);
  await assert.rejects(run('gagal'), /Stok habis/);
  assert.deepEqual(sent[0], [EXEC, 'text/plain;charset=utf-8'], 'tanpa preflight CORS');
});

test('nama dan alamat aneh tidak merusak halaman PWA', () => {
  const files = up.buildPwaFiles(app({ name: '</title><script>x', execUrl: '</script><b>$&', indexHtml: '<p>hai</p>' }), { 192: new Uint8Array(), 512: new Uint8Array() });
  assert.deepEqual(files.map(f => f.path), ['index.html', 'manifest.json', 'sw.js', 'icon-192.png', 'icon-512.png']);
  const html = new TextDecoder().decode(files[0].bytes);
  assert.equal(html.split('</script>').length, 2);
  assert.ok(html.includes('&lt;/title&gt;'));
});

test('alamat GitHub, Spreadsheet, dan Supabase dibaca dari tautan apa adanya', () => {
  assert.equal(up.parseRepo('https://github.com/Askiya/kasir/tree/main').pages, 'https://askiya.github.io/kasir/');
  assert.equal(up.parseRepo('github.com/askiya/askiya.github.io').pages, 'https://askiya.github.io/');
  assert.equal(up.parseRepo('https://github.com/new?name=x'), null);
  assert.equal(up.parseRepo('https://evil.com/github.com/a/b'), null);
  assert.equal(up.sheetIdOf('https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUv/edit#gid=0'), '1AbCdEfGhIjKlMnOpQrStUv');
  assert.equal(kit.supabaseRef('https://supabase.com/dashboard/project/abcdefghijklmnopqrst/settings'), 'abcdefghijklmnopqrst');
  assert.notEqual(kit.publishableKeyProblem('sb_secret_abcdefghijklmnopqrstuvwxyz'), '');
  assert.equal(kit.publishableKeyProblem('sb_publishable_abcdefghijklmnopqrstuv_wxyz1234'), '');
});

test('koleksi tidak menimpa kode yang lebih baru dengan isi alur dasar yang sama', () => {
  const apps = [];
  const from = { name: 'Kasir', execUrl: EXEC, kodeGs: 'lama', indexHtml: 'x', data: { basicSum: up.textSum('lamax') } };
  const a = up.upsertApp(apps, from);
  a.kodeGs = 'diperbarui member';
  a.data.hpDone = true;
  assert.equal(up.upsertApp(apps, from).kodeGs, 'diperbarui member');
  up.upsertApp(apps, { ...from, kodeGs: 'baru', data: { basicSum: up.textSum('barux') } });
  assert.deepEqual([apps.length, a.kodeGs, a.data.hpDone], [1, 'baru', true]);
});

test('Database.gs dicek dulu, lalu fungsi lama digantikan di satu Kode.gs', () => {
  const good = `var TABEL_SUPABASE = [{ "tabel": "Items", "kunci": "id", "kolom": { "id": "text" } }];\nfunction getTable_(name) { return ['dari supabase ' + name]; }\n${kit.DATABASE_END}`;
  assert.deepEqual(kit.checkDatabaseGs(good, KODE).problems, []);
  const bad = (t) => kit.checkDatabaseGs(t, KODE).problems.join(' ');
  assert.match(bad(good.replace(kit.DATABASE_END, '')), /terpotong/);
  assert.match(bad(good.replace("return ['", "SpreadsheetApp.flush(); return ['")), /SpreadsheetApp/);
  assert.match(bad(`var API = {};\n${good}`), /bentrok/);
  assert.match(bad(`function doPost() {}\n${good}`), /doPost/);

  const opts = { ref: 'abcdefghijklmnopqrst', key: 'sb_publishable_abc', spreadsheetId: 'S' };
  const merged = kit.mergeSupabase(KODE, good, opts);
  assert.equal(kit.mergeSupabase(merged, good, opts), merged, 'digabung ulang tetap sama');
  const g = vm.createContext({});
  vm.runInContext(merged, g);
  // Handler yang dirujuk saat file dimuat tetap memakai lapisan data baru.
  assert.deepEqual([...g.apiRequest('list', { tambah: 1 })], ['dari supabase Items', 1]);
});

test('SQL Supabase tidak memberi akses tabel ke publik', () => {
  assert.doesNotMatch(kit.SUPABASE_SQL, /using\s*\(\s*true\s*\)|grant\s+(select|insert|update|delete|all)[^;]*to\s+(anon|authenticated)/i);
  assert.match(kit.SUPABASE_SQL, /enable row level security/i);
});

test('QR memuat alamat GitHub Pages dan menolak teks yang terlalu panjang', () => {
  assert.equal(qrMatrix('https://askiya.github.io/kasir-toko/').length, 29);
  assert.equal(qrMatrix('x'.repeat(400)), null);
});

test('gerbang yang disarankan tidak pernah yang masih Segera', () => {
  for (const q of [{}, { q1: true }, { q2: true }, { q3: true }]) assert.ok(!up.GATES[up.suggestGate(q).gate].soon);
  assert.equal(up.suggestGate({ q1: true }).gate, 'sb');
});

// ── Metode hybrid ──
const fs = require('node:fs');
const path = require('node:path');
const hy = require('../extension/hybrid-kit.js');
const wizard = require('../extension/basic-wizard.js');
const stack = require('../extension/stack-kit.js');
const fixture = (f) => fs.readFileSync(path.join(__dirname, 'fixtures', 'hybrid', f), 'utf8');
const full = () => up.newApp({ name: 'Antrean', execUrl: EXEC, kodeGs: fixture('Kode.gs'), indexHtml: fixture('Index.html'), data: { method: 'lengkap', track: 'baru', sbProject: 'https://supabase.com/dashboard/project/abcdefghijklmnopqrst', sbKey: 'sb_publishable_abc1234567', liveUrl: 'https://a-default-rtdb.firebaseio.com', liveKey: 'abc' } });

test('metode Dasar tidak berubah, metode hybrid masuk ke semua prompt', () => {
  const st = (method) => ({ ...wizard.defaultBasicState(), appIdea: 'Kasir', prdText: 'PRD '.repeat(10), method });
  const prompts = (s) => [wizard.buildGate2PrdPrompt(s), wizard.buildGate3StitchPackPrompt(s), wizard.buildGate5ClaudePrompt(s)];
  assert.doesNotMatch(prompts(st('dasar')).join(), /hybrid|Supabase|Cloudflare|390px/i);
  const [prd, design, build] = prompts(st('lengkap'));
  assert.match(prd, /Cloudflare Pages.*Supabase.*Firebase/);
  assert.match(design, /390px/);
  for (const re of [/KONTRAK HYBRID/, /TABEL_SUPABASE/, /SANTRI_LIVE/, /SANTRI_SIMPAN/]) assert.match(build, re);
  assert.doesNotMatch(prompts(st('hp'))[2], /TABEL_SUPABASE|SANTRI_LIVE|SANTRI_SIMPAN/);
  assert.equal(wizard.normalizeBasicState({ method: 'constructor' }).method, 'dasar');
});

const STACKS = Object.keys(stack.FRONTS).flatMap(f => ['sheets', 'supabase'].flatMap(db => [`${f}.${db}`, `${f}.${db}.live`]));

test('setiap rakitan punya jalur pemasangan yang utuh dan berakhir di tempat yang dipilih', () => {
  assert.equal(STACKS.length, 16);
  for (const p of stack.PACKS) assert.ok(STACKS.includes(p.id), p.id);
  for (const method of STACKS) {
    const a = up.newApp({ data: { method, track: 'baru' } });
    const line = up.pathOf(a, 'baru');
    for (const id of line) assert.ok(up.upgradeSceneById(id), id);
    assert.equal(new Set(line).size, line.length);
    assert.equal(line.at(-1), 'hp-done');
    line.slice(1).forEach((id, i) => { assert.equal(up.upgradeNeighbor(line[i], 1, true, a), id); assert.equal(up.upgradeNeighbor(id, -1, true, a), line[i]); });
    assert.equal(up.upgradeNeighbor(line[0], -1, true, a), null);
    up.finishTrack(a, 'baru');
    assert.equal(stack.stackId(up.appStack(a)), method);
    assert.deepEqual(a.data.sites, { [method.split('.')[0]]: true });
  }
});

test('id rakitan yang tidak dikenal ditolak, metode versi 0.7 tetap terbaca', () => {
  for (const bad of ['dasar', '', null, 'constructor', 'cloudflare', 'cloudflare.mysql', 'vercel.sheets.live.x', 'vercel.sheets.', 'toString.sheets']) assert.equal(stack.parseStack(bad), null, String(bad));
  assert.equal(wizard.normalizeBasicState({ method: 'lengkap' }).method, 'cloudflare.supabase.live');
  const old = up.newApp({ data: { hpDone: true, ramaiDone: true } });
  assert.deepEqual(old.data.sites, { github: true, cloudflare: true });
  assert.equal(old.data.front, 'cloudflare');
  assert.equal(up.newApp({ data: { hpDone: true } }).data.front, 'github');
});

test('pindah tempat baru berlaku setelah selesai', () => {
  const a = up.newApp({ data: { hpDone: true, track: 'hp' } });
  assert.equal(a.data.front, 'github');
  a.data.hpFront = 'vercel';
  assert.deepEqual(up.pathOf(a, 'hp'), ['hp-host', 'vc-upload', 'vc-url', 'hp-done']);
  assert.equal(up.appStack(a).front, 'github');
  up.finishTrack(a, 'hp');
  assert.equal(up.appStack(a).front, 'vercel');
  assert.deepEqual(a.data.sites, { github: true, vercel: true });
  assert.deepEqual(up.pathOf(up.newApp(), 'hp'), ['hp-file', 'hp-deploy', 'hp-host', 'cf-upload', 'cf-url', 'hp-done']);
});

test('skalabilitas menjelaskan batas pertama dan cara naik kelas untuk semua rakitan', () => {
  for (const s of [{ front: '', db: 'sheets' }, ...STACKS.map(stack.parseStack)]) {
    const rows = Object.fromEntries(stack.scaleOf(s).rows);
    assert.match(rows['Cocok untuk'], /perkiraan/);
    assert.match(rows['Penuh duluan'], s.db === 'supabase' ? /20\.000 kali/ : /Google Sheets/);
    assert.equal(/ke Cloudflare/.test(rows['Naik kelas']), Boolean(s.front) && s.front !== 'cloudflare');
    assert.equal('Layar langsung' in rows, Boolean(s.live));
    assert.doesNotMatch(Object.values(rows).join(), /undefined|null/);
  }
});

test('paket Vercel, Netlify, dan GitHub hanya berisi tampilan', () => {
  for (const host of ['vercel', 'netlify', 'github']) {
    const files = hy.buildSiteFiles(full(), host, { 192: new Uint8Array(), 512: new Uint8Array() }).map(f => f.path);
    assert.ok(!files.includes('_worker.js'));
    assert.equal(files.includes('_headers'), host === 'netlify');
  }
  const a = up.newApp({ data: { vercelUrl: 'kasir.vercel.app/', netlifyUrl: 'https://app.netlify.com/projects/x' } });
  assert.equal(hy.siteUrl(a, 'vercel'), 'https://kasir.vercel.app/');
  assert.equal(hy.siteUrl(a, 'netlify'), '');
});

test('file AI untuk metode hybrid dicek sebelum dipasang', () => {
  assert.deepEqual(hy.methodProblems('lengkap', fixture('Kode.gs'), fixture('Index.html')), []);
  assert.deepEqual(hy.methodProblems('dasar', 'x', 'y'), []);
  const wrong = hy.methodProblems('lengkap', KODE, INDEX).join(' ');
  for (const re of [/TABEL_SUPABASE/, /SpreadsheetApp/, /SANTRI_LIVE/]) assert.match(wrong, re);
});

test('satu Kode.gs memuat semua penghubung dan bisa dibersihkan lagi', () => {
  const a = full();
  const kode = hy.composeKode(a);
  new vm.Script(kode);
  for (const name of ['doPost', 'siapkanAplikasi', 'siapkanSupabase_', 'nyalakanLive', 'apiRequest']) assert.equal(kode.split(`function ${name}(`).length, 2, name);
  assert.equal(kit.stripSupabaseBlock(kode), a.kodeGs.trimEnd());
  const hp = hy.composeKode(app({ data: { method: 'hp' } }));
  new vm.Script(hp);
  assert.doesNotMatch(hp, /SB_ATUR|LIVE_ATUR/);
});

test('paket Cloudflare menyembunyikan /exec dan rahasia sinyal dari browser', () => {
  const files = Object.fromEntries(hy.buildSiteFiles(full(), 'cloudflare', { 192: new Uint8Array(), 512: new Uint8Array() }).map(f => [f.path, new TextDecoder().decode(f.bytes)]));
  assert.deepEqual(JSON.parse(files['_routes.json']).include, ['/api']);
  assert.ok(files['_worker.js'].includes(EXEC) && files['_worker.js'].includes('["layanan.list"]'));
  assert.ok(!files['index.html'].includes(EXEC));
  assert.ok(!files['index.html'].includes('"abc"'));
  // Simpanan 60 detik tidak boleh membuat layar langsung menampilkan data lama.
  assert.match(files['index.html'], /versi !== undefined \|\| true\)/);
  assert.match(files['index.html'], /v: window\.SANTRI_VERSI/);
  assert.equal(hy.cfSite('https://1a2b3c4d.antrean.pages.dev/x'), 'https://antrean.pages.dev/');
  assert.equal(hy.cfSite('https://dash.cloudflare.com/abc'), '');
});

test('daftar cache menolak aksi tulis dan nama karangan', () => {
  const kode = "'katalog.list' 'katalog.simpan'";
  assert.deepEqual(hy.checkCacheList('SANTRI_SIMPAN = ["katalog.list"]', kode).list, ['katalog.list']);
  assert.equal(hy.checkCacheList('[]', kode).ok, true);
  for (const bad of ['["katalog.simpan"]', '["tidak.ada"]', 'tidak ada', '']) assert.equal(hy.checkCacheList(bad, kode).ok, false, bad);
});

test('Live.js dicek, dan Rules tidak membuka apa pun selain nomor versi', () => {
  const good = `window.SANTRI_LIVE = { ubah: ["katalog.simpan"], segarkan: function () {} };\n${hy.LIVE_END}`;
  assert.deepEqual(hy.checkLiveJs(good, "'katalog.simpan'").problems, []);
  assert.equal(hy.checkLiveJs(good.replace(hy.LIVE_END, ''), "'katalog.simpan'").ok, false);
  assert.equal(hy.checkLiveJs(good.replace('{}', "{ fetch('https://x.com') }"), "'katalog.simpan'").ok, false);
  const { rules } = JSON.parse(hy.liveRules('S'));
  assert.deepEqual([rules['.read'], rules['.write'], rules.live['.read'], rules.kunci['.read']], [false, false, true, undefined]);
  assert.equal(hy.liveDbUrl('https://evil.com/?x=.firebaseio.com'), '');
});
