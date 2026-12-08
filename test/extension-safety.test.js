'use strict';
// Cek keamanan, arti pesan error, dan jalur memasang kode baru.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const safe = require('../extension/safety-kit.js');
const hy = require('../extension/hybrid-kit.js');
const up = require('../extension/app-upgrade.js');
const wizard = require('../extension/basic-wizard.js');

const HTML = `<input type="password"><script>const esc = s => s.replace(/</g, '&lt;'); el.innerHTML = esc(x); google.script.run.apiRequest('login', {});</script>`;
const GOOD = `function doGet() { return HtmlService.createHtmlOutputFromFile('Index'); }
function hanyaPemilik_() { if (!Session.getActiveUser().getEmail() || Session.getActiveUser().getEmail() !== Session.getEffectiveUser().getEmail()) throw new Error('x'); }
function setupDatabase() { hanyaPemilik_(); }
function apiRequest(a, p, token) { return login_(p); }
function hashPassword_(password, salt) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + password); }
function login_(p) {
  if (loginFails >= 5) throw new Error('Tunggu');
  const token = Utilities.getUuid() + Utilities.getUuid();
  const row = { passwordHash: '', passwordSalt: Utilities.getUuid(), expiresAt: 1 };
  if (user.role !== 'admin') throw new Error('x');
  LockService.getScriptLock(); sheet.appendRow([/^[=+\\-@]/.test(p.nama) ? "'" + p.nama : p.nama]);
}`;
const states = (kode, html = HTML) => Object.fromEntries(safe.checkSafety(kode, html).map(r => [r.id, r.state]));

test('aplikasi yang lengkap lolos, aplikasi yang polos ditandai', () => {
  assert.deepEqual(safe.safetyGaps(safe.checkSafety(GOOD, HTML)).map(r => r.id), []);
  const weak = states(`function doGet() { HtmlService.createHtmlOutput(''); }
function hapusSemuaData() { sheet.clearContents(); }
function login(u, password) { sheet.appendRow(['admin', 'admin123']); return password === row[1]; }`, '<input type="password"><script>el.innerHTML = x; google.script.run.login(1, 2)</script>');
  for (const id of ['hash', 'salt', 'sesi', 'batas', 'isian', 'antre']) assert.equal(weak[id], 'kurang', id);
  assert.equal(weak.pintu, 'bahaya');
  assert.equal(weak.awal, 'cek');
});

test('yang tidak dipakai aplikasi tidak dianggap kurang', () => {
  const read = states("function doGet() { HtmlService.createHtmlOutput(''); }\nfunction katalog() { return sheet.getValues(); }", '<script>google.script.run.katalog()</script>');
  for (const id of ['login', 'hash', 'salt', 'sesi', 'batas', 'akses', 'antre']) assert.equal(read[id], 'tidak', id);
  const form = states('function kirim(d) { sheet.appendRow(d); }', '');
  assert.equal(form.login, 'kurang', 'tanpa login tetapi bisa mengubah data');
  assert.equal(states('function data() { return Session.getActiveUser().getEmail(); }', '').hash, 'tidak', 'login akun Google');
});

test('hash lemah, salt bersama, dan token tebakan ketahuan', () => {
  assert.equal(states(GOOD.replace('SHA_256', 'MD5')).hash, 'bahaya');
  assert.equal(states(GOOD.replace('passwordSalt: Utilities.getUuid(), ', '').replace('function doGet', "const SALT = 'toko';\nfunction doGet")).salt, 'kurang');
  assert.equal(states(GOOD.replace('Utilities.getUuid() + Utilities.getUuid()', 'Math.random().toString(36)')).sesi, 'bahaya');
});

test('fungsi yang bisa dipanggil pengunjung: yang dijaga, dipakai tampilan, atau trigger tidak ikut', () => {
  const open = (extra) => safe.openFunctions(`${GOOD}\n${extra}`, HTML);
  assert.deepEqual(open('function resetData() { x(); }'), ['resetData']);
  assert.deepEqual(open('function resetData() { hanyaPemilik_(); x(); }'), []);
  assert.deepEqual(open('function resetMenu() {\n  var ui = SpreadsheetApp.getUi(); }'), []);
  assert.deepEqual(open("function backupHarian() {}\nfunction pasang_() { ScriptApp.newTrigger('backupHarian'); }"), []);
  assert.deepEqual(safe.openFunctions('function resetData() {}\nfunction doGet() { ContentService.createTextOutput(1); }', ''), [], '/exec bukan halaman');
});

const jwt = (role) => `${Buffer.from('{"alg":"HS256"}').toString('base64url')}.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.abcdefghijklmnop`;
const AIZA = `AIza${'a1B2c'.repeat(7)}`;

test('kunci rahasia ditemukan dan disamarkan, kunci untuk umum tidak', () => {
  for (const s of [AIZA, jwt('service_role'), `sk-proj-${'x1'.repeat(12)}`]) assert.deepEqual(safe.findSecrets(`var a = '${s}';`), [s]);
  assert.deepEqual(safe.findSecrets("var FONNTE_TOKEN = 'aB3dE5fG7hI9jK1';"), ['aB3dE5fG7hI9jK1']);
  for (const s of ["apiKey: 'ISI_API_KEY_DISINI'", "API_KEY: 'FONNTE_API_KEY'", "var k = 'sb_publishable_abcdefghijklmnop'", `var k = '${jwt('anon')}'`, "accessToken: 'session-token-name'"]) assert.deepEqual(safe.findSecrets(s), [], s);
  assert.deepEqual(safe.findSecrets(AIZA, false), [], 'kunci web Firebase di Index.html memang untuk umum');
  assert.equal(safe.maskSecrets(`x('${AIZA}')`), "x('DISAMARKAN')");
  assert.equal(states(`${GOOD}\nvar k = '${AIZA}';`).rahasia, 'bahaya');
});

test('prompt perbaikan hanya berisi yang kurang dan menjaga akun lama', () => {
  const gaps = safe.safetyGaps(safe.checkSafety(GOOD.replace(/LockService.getScriptLock\(\);/, ''), HTML));
  assert.deepEqual(gaps.map(g => g.id), ['antre']);
  const p = safe.safetyPrompt('Kasir', gaps);
  assert.match(p, /LockService/);
  assert.match(p, /Akun lama harus tetap bisa masuk/);
  assert.doesNotMatch(p, /getUuid|Database\.gs|doPost/);
  for (const method of ['dasar', 'vercel.supabase']) assert.match(wizard.buildGate5ClaudePrompt({ ...wizard.defaultBasicState(), method }), /hanyaPemilik_/);
});

test('pesan error umum punya arti yang tepat', () => {
  const cases = {
    "TypeError: Cannot read properties of null (reading 'getSheetByName')": /menempel ke Spreadsheet/,
    "TypeError: Cannot read properties of null (reading 'getDataRange')": /Sheet yang dicari/,
    "TypeError: Cannot read properties of undefined (reading 'parameter')": /bukan untuk dijalankan/,
    'Exception: No HTML file named index was found.': /Nama file/,
    "SyntaxError: Identifier 'APP' has already been declared": /dua kali/,
    'SyntaxError: Unexpected end of input (line 900, file "Kode.gs")': /terpotong/,
    "SyntaxError: Unexpected token '<', \"<!DOCTYPE \"... is not valid JSON": /menghubungi Apps Script/,
    'Script function not found: doGet': /belum lengkap/,
    'Exception: You do not have permission to call UrlFetchApp.fetch': /izin/,
    'Exception: Service invoked too many times for one day: email.': /Jatah harian/,
    'Maaf, saat ini tidak dapat membuka file.': /beberapa akun/,
    'ReferenceError: hitung_ is not defined': /kode yang salah/,
  };
  for (const [text, re] of Object.entries(cases)) assert.match(safe.explainError(text)?.title || '-', re, text);
  for (const t of safe.COMMON_TROUBLES) assert.ok(safe.explainError(t), t);
  assert.equal(safe.explainError('halo'), null);
});

test('pertanyaan ke AI membawa baris yang error tanpa kunci rahasia', () => {
  const kode = [...Array(30)].map((_, i) => `baris${i + 1}();`).join('\n').replace('baris20();', `kirim('${AIZA}');`);
  for (const where of ['(line 20, file "Kode")', '(baris 20, file "Kode")', 'at hitung (Kode:20:5)', 'Kode.gs:20']) assert.match(safe.errorLines(`Error ${where}`, kode), /^12: .*[\s\S]*20: kirim\('DISAMARKAN'\)/, where);
  assert.equal(safe.errorLines('Error (line 999, file "Kode")', kode), '');
  const p = safe.errorPrompt({ name: 'Kasir', text: `gagal ${AIZA}`, kode, attached: true });
  assert.ok(!p.includes(AIZA) && p.includes('kirim file itu utuh'));
});

test('jalur kode baru mengikuti gerbang yang sudah dilewati', () => {
  const KODE = 'function doGet() {}\nfunction setupDatabase() { SpreadsheetApp.flush(); }\nfunction apiRequest(a) {}\nfunction getTable_() {}';
  const app = (data) => up.newApp({ name: 'K', execUrl: 'x', kodeGs: KODE, indexHtml: '<script>google.script.run.apiRequest(1)</script>', data });
  assert.deepEqual(up.pathOf(app(), 'pb'), ['pb-files', 'pb-kode', 'pb-index', 'pb-run', 'pb-deploy', 'pb-done']);
  assert.deepEqual(up.pathOf(app({ hpDone: true }), 'pb'), ['pb-files', 'pb-kode', 'pb-bridge', 'pb-index', 'pb-run', 'pb-deploy', 'pb-upload', 'pb-done']);
  const native = app({ method: 'vercel.sheets', baruDone: true, hpDone: true, front: 'vercel', sites: { vercel: true } });
  assert.deepEqual(up.pathOf(native, 'pb'), ['pb-files', 'pb-kode', 'pb-run', 'pb-deploy', 'pb-upload', 'pb-done']);
  assert.deepEqual([up.setupFn(app()), up.setupFn(native), up.setupFn(app({ sbDone: true }))], ['setupDatabase', 'siapkanAplikasi', 'siapkanAplikasi']);
  assert.deepEqual(['up-aman', 'pb-files'].map(id => up.upgradeNeighbor(id, -1, true, app())), ['up-choose', 'up-choose']);
  assert.equal(up.upgradeNeighbor('up-skala', 1, true, app()), 'up-choose');

  // Fungsi penambah kolom hanya ada setelah pindah resmi.
  const db = 'var TABEL_SUPABASE = [];\nfunction getTable_() {}\n// SELESAI DATABASE.GS';
  const sb = { databaseGs: db, sbProject: 'https://supabase.com/dashboard/project/abcdefghijklmnopqrst', sbKey: 'sb_publishable_abc1234567' };
  const done = hy.composeKode(app({ ...sb, sbDone: true }));
  new vm.Script(done);
  assert.match(done, /function siapkanAplikasi\(\)/);
  assert.doesNotMatch(hy.composeKode(app({ ...sb, sbKode: true }), { sb: true }), /function siapkanAplikasi\(/);
  assert.deepEqual(hy.updateProblems(app({ ...sb, sbDone: true })), []);
  assert.match(hy.updateProblems(app({ ...sb, databaseGs: db.replace('getTable_', 'lain_'), sbDone: true })).join(), /digantikan/);
});

test('scene masalah di luar urutan, dan tempat kembalinya tersimpan', () => {
  assert.equal(wizard.neighborScene('files', 1), 'aman');
  assert.equal(wizard.neighborScene('aman', 1), 'sheet');
  assert.equal(wizard.neighborScene('done', 1), 'done');
  const st = wizard.normalizeBasicState({ scene: 'masalah', troubleFrom: { basic: 'deploy', up: 'sb-move' } });
  assert.deepEqual([st.scene, st.troubleFrom], ['masalah', { basic: 'deploy', up: 'sb-move' }]);
});
