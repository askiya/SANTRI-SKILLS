'use strict';
const { test, describe, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const Module = require('node:module');

const IDE = path.join(__dirname, '../ide-extension');
const { createPkce, connectUrl, safeEqual } = require('../ide-extension/src/pkce');
const { startLoopback } = require('../ide-extension/src/loopback');
const { createClient, ApiError, isAllowedBaseUrl } = require('../ide-extension/src/api');
const { followRun, progressLabel } = require('../ide-extension/src/chat-run');
const { parseDocuments, fileNameFor, draftDocument } = require('../ide-extension/src/documents');
const { createLogoResolver } = require('../ide-extension/src/logos');
const { formatContext, composeMessage, splitMessage, visibleEntry, MAX_MESSAGE } = require('../ide-extension/src/context');
const markdown = require('../ide-extension/media/markdown.js');
const { pendingThoughtSteps, thoughtView } = require('../ide-extension/src/progress');
const { Typewriter, nextSlice, commonPrefix } = require('../ide-extension/src/typewriter');
const { buildIdeExtension } = require('../scripts/build-ide-extension');

const realFetch = globalThis.fetch;
const STATE = 'a'.repeat(64);
const TICKET = 'T'.repeat(64);

function jsonResponse(status, body) {
  return new Response(body === undefined ? '' : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('pkce', () => {
  test('verifier, S256 challenge and 64-hex state', () => {
    const p = createPkce();
    assert.match(p.verifier, /^[A-Za-z0-9_-]{43}$/);
    const expected = crypto.createHash('sha256').update(p.verifier).digest('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    assert.equal(p.challenge, expected);
    assert.match(p.state, /^[0-9a-f]{64}$/);
    assert.notEqual(createPkce().state, p.state);
  });

  test('connect URL asks for client=code with a canonical loopback callback', () => {
    const url = new URL(connectUrl('https://santriverse.my.id', { port: 51234, state: STATE, challenge: 'c'.repeat(43) }));
    assert.equal(url.origin + url.pathname, 'https://santriverse.my.id/skills/connect');
    assert.equal(url.searchParams.get('callback'), 'http://127.0.0.1:51234/auth/callback');
    assert.equal(url.searchParams.get('client'), 'code');
    assert.equal(url.searchParams.get('state'), STATE);
    assert.equal(url.searchParams.get('code_challenge'), 'c'.repeat(43));
  });

  test('safeEqual compares exactly', () => {
    assert.equal(safeEqual('abc', 'abc'), true);
    assert.equal(safeEqual('abc', 'abd'), false);
    assert.equal(safeEqual('abc', 'abcd'), false);
    assert.equal(safeEqual(undefined, ''), true);
  });
});

describe('loopback login receiver', () => {
  const post = (port, body, headers = {}) => realFetch(`http://127.0.0.1:${port}/auth/complete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: `http://127.0.0.1:${port}`, ...headers },
    body: JSON.stringify(body),
  });

  test('serves a CSP-locked callback page and exchanges a matching ticket once', async () => {
    const seen = [];
    const flow = await startLoopback({ state: STATE, appName: 'VS Code', returnUrl: 'vscode://santriverse.santri-code/connected', exchange: async (t) => { seen.push(t); return { token: 'tok', user: { name: 'Santri' } }; } });
    const page = await realFetch(`http://127.0.0.1:${flow.port}/auth/callback`);
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.match(html, /Content-Security-Policy" content="default-src 'none'/);
    assert.match(html, /vscode:\/\/santriverse\.santri-code\/connected/);
    assert.equal(page.headers.get('cache-control'), 'no-store');

    assert.equal((await post(flow.port, { state: STATE, ticket: TICKET }, { Origin: 'https://evil.example' })).status, 403);
    assert.equal((await post(flow.port, { state: 'b'.repeat(64), ticket: TICKET })).status, 400);
    assert.equal((await post(flow.port, { state: STATE, ticket: 'short' })).status, 400);
    const ok = await post(flow.port, { state: STATE, ticket: TICKET });
    assert.deepEqual(await ok.json(), { ok: true });
    assert.deepEqual(await flow.result, { token: 'tok', user: { name: 'Santri' } });
    assert.deepEqual(seen, [TICKET]);
  });

  test('rejects foreign Host headers (DNS rebinding)', async () => {
    const flow = await startLoopback({ state: STATE, exchange: async () => ({}) });
    const http = require('node:http');
    const status = await new Promise((resolve) => {
      http.get({ host: '127.0.0.1', port: flow.port, path: '/auth/callback', headers: { Host: 'evil.example' } }, (res) => { res.resume(); resolve(res.statusCode); });
    });
    assert.equal(status, 421);
    flow.close();
    await assert.rejects(flow.result, { code: 'login_cancelled' });
  });

  test('exchange failure is reported to the page and the caller', async () => {
    const flow = await startLoopback({ state: STATE, exchange: async () => { throw new ApiError('Santri Code khusus member Premium Santriverse.', { status: 403, code: 'premium_required' }); } });
    const res = await post(flow.port, { state: STATE, ticket: TICKET });
    assert.deepEqual(await res.json(), { ok: false, message: 'Santri Code khusus member Premium Santriverse.' });
    await assert.rejects(flow.result, { code: 'premium_required' });
  });

  test('times out when the member never approves', async () => {
    const flow = await startLoopback({ state: STATE, exchange: async () => ({}), timeoutMs: 30 });
    await assert.rejects(flow.result, { code: 'login_timeout' });
  });
});

describe('api client', () => {
  test('only https (or local http) base URLs are accepted', () => {
    assert.equal(isAllowedBaseUrl('https://api.santriverse.my.id/api'), true);
    assert.equal(isAllowedBaseUrl('http://localhost:8000/api'), true);
    assert.equal(isAllowedBaseUrl('http://evil.example/api'), false);
    assert.equal(isAllowedBaseUrl('https://user:pw@evil.example'), false);
    assert.throws(() => createClient({ baseUrl: 'http://evil.example/api', getToken: async () => 't' }), /https/);
  });

  test('sends bearer + idempotency key; exchange is unauthenticated', async () => {
    const calls = [];
    const fetchImpl = async (url, init) => { calls.push({ url, init }); return jsonResponse(200, { ok: 1 }); };
    const api = createClient({ baseUrl: 'https://api.santriverse.my.id/api/', getToken: async () => 'secret-token', fetchImpl, version: '0.1.0' });
    await api.send('c/1', 'ide-key', { message: 'hai', model_config_id: 'm' });
    await api.exchange(TICKET, 'v'.repeat(43));
    assert.equal(calls[0].url, 'https://api.santriverse.my.id/api/code/chats/c%2F1/send');
    assert.equal(calls[0].init.headers.Authorization, 'Bearer secret-token');
    assert.equal(calls[0].init.headers['Idempotency-Key'], 'ide-key');
    assert.equal(calls[0].init.headers['X-Santri-Client'], 'santri-code/0.1.0');
    assert.equal(calls[0].init.redirect, 'error');
    assert.equal(calls[1].url, 'https://api.santriverse.my.id/api/code/session');
    assert.equal(calls[1].init.headers.Authorization, undefined);
    assert.deepEqual(JSON.parse(calls[1].init.body), { ticket: TICKET, code_verifier: 'v'.repeat(43) });
  });

  test('maps server errors to member-friendly messages', async () => {
    const reply = (status, body) => createClient({ baseUrl: 'https://api.example/api', getToken: async () => 't', fetchImpl: async () => jsonResponse(status, body) });
    await assert.rejects(reply(403, { code: 'premium_required' }).bootstrap(), { status: 403, code: 'premium_required', message: /Premium/ });
    await assert.rejects(reply(401, { message: 'Unauthorized' }).bootstrap(), { status: 401, message: /Login ulang/ });
    await assert.rejects(reply(429, { code: 'FLOW_DAILY_CREDIT_LIMIT', message: 'Batas kredit AI Flow Studio hari ini sudah tercapai.' }).usage(), { message: /Batas kredit/ });
    await assert.rejects(reply(422, { errors: { message: ['Pesan terlalu panjang.'] } }).usage(), { message: 'Pesan terlalu panjang.' });
    await assert.rejects(reply(500, { message: 'Server Error' }).usage(), { message: /sedang bermasalah \(500\)/ });
    const offline = createClient({ baseUrl: 'https://api.example/api', getToken: async () => 't', fetchImpl: async () => { throw new TypeError('fetch failed'); } });
    await assert.rejects(offline.usage(), { code: 'network', status: 0 });
    const signedOut = createClient({ baseUrl: 'https://api.example/api', getToken: async () => null, fetchImpl: async () => jsonResponse(200, {}) });
    await assert.rejects(signedOut.usage(), { status: 401, code: 'signed_out' });
  });
});

describe('chat run polling', () => {
  const noSleep = async () => {};

  test('posts once, then polls until completed', async () => {
    const replies = [{ run: { status: 'running' } }, { run: { status: 'completed' }, assistant_message: { content: 'ok' } }];
    let sends = 0;
    const client = { send: async () => { sends++; return { run: { status: 'queued' } }; }, run: async () => replies.shift() };
    const updates = [];
    const data = await followRun({ client, chatId: 'c', key: 'k', body: {}, sleep: noSleep, onUpdate: (d) => updates.push(d.run.status) });
    assert.equal(data.assistant_message.content, 'ok');
    assert.equal(sends, 1);
    assert.deepEqual(updates, ['queued', 'running', 'completed']);
  });

  test('accepted runs never re-send; network blips and 5xx keep polling', async () => {
    const replies = [
      { run: { status: 'running' } },
      new ApiError('offline', { status: 0, code: 'network' }),
      new ApiError('boom', { status: 502 }),
      { run: { status: 'completed' } },
    ];
    const client = {
      send: async () => assert.fail('must not send'),
      run: async () => { const next = replies.shift(); if (next instanceof Error) throw next; return next; },
    };
    const data = await followRun({ client, chatId: 'c', key: 'k', accepted: true, sleep: noSleep });
    assert.equal(data.run.status, 'completed');
    assert.equal(replies.length, 0);

    const forbidden = { send: async () => ({ run: { status: 'queued' } }), run: async () => { throw new ApiError('nope', { status: 403 }); } };
    await assert.rejects(followRun({ client: forbidden, chatId: 'c', key: 'k', body: {}, sleep: noSleep }), { status: 403 });
  });

  test('terminal failure throws with the server code; transient failure with retry_after keeps waiting', async () => {
    const failing = { send: async () => ({ run: { status: 'failed' }, code: 'CHAT_AI_PROVIDER_FAILED', message: 'Provider gagal.' }), run: async () => assert.fail() };
    await assert.rejects(followRun({ client: failing, chatId: 'c', key: 'k', body: {}, sleep: noSleep }), { code: 'CHAT_AI_PROVIDER_FAILED', message: 'Provider gagal.' });

    const waits = [];
    const retrying = {
      send: async () => ({ run: { status: 'failed', retry_after: '2026-10-08T05:00:00Z' }, code: 'CHAT_AI_RATE_LIMITED' }),
      run: async () => ({ run: { status: 'completed' } }),
    };
    await followRun({ client: retrying, chatId: 'c', key: 'k', body: {}, sleep: async (ms) => waits.push(ms) });
    assert.deepEqual(waits, [1500]);

    const cancelled = { send: async () => ({ run: { status: 'cancelled' } }), run: async () => assert.fail() };
    await assert.rejects(followRun({ client: cancelled, chatId: 'c', key: 'k', body: {}, sleep: noSleep }), { code: 'CHAT_RUN_CANCELLED' });
  });

  test('streams fast while a document section is being written', async () => {
    const waits = [];
    const replies = [{ run: { status: 'running' }, document_draft: { sections: [{ status: 'writing', content: 'x' }] } }, { run: { status: 'completed' } }];
    const client = { send: async () => ({ run: { status: 'queued' } }), run: async () => replies.shift() };
    await followRun({ client, chatId: 'c', key: 'k', body: {}, sleep: async (ms) => waits.push(ms) });
    assert.deepEqual(waits, [1000, 600]);
  });

  test('progress labels follow the run stage', () => {
    assert.equal(progressLabel({ run: { status: 'queued' } }), 'Mengantre…');
    assert.equal(progressLabel({ run: { status: 'running', stage: 'planning' } }), 'Menyusun kerangka dokumen…');
    assert.equal(progressLabel({ run: { status: 'running', stage: 'writing', sections_total: 5, sections_completed: 1, current_section_title: 'Scope' } }), 'Menulis “Scope” (2/5)…');
    assert.match(progressLabel({ run: { status: 'running', stage: 'retrying', retry_attempt: 1, retry_max: 3 } }), /mencoba lagi \(1\/3\)/);
    assert.equal(progressLabel({ run: { status: 'running' } }), 'Santri sedang berpikir…');
  });
});

describe('progress (website parity)', () => {
  test('queue milestones match the website', () => {
    assert.deepEqual(pendingThoughtSteps(undefined, false), [{ text: 'Mengirim permintaan ke server', done: false }]);
    assert.deepEqual(pendingThoughtSteps('queued', false, 'Buat PRD'), [
      { text: 'Permintaan diterima server', done: true },
      { text: 'Menunggu giliran worker', done: false },
    ]);
    assert.deepEqual(pendingThoughtSteps('running', false, 'Buatkan arsitektur'), [
      { text: 'Permintaan diterima server', done: true },
      { text: 'Worker mengambil permintaan', done: true },
      { text: 'Menunggu hasil arsitektur', done: false },
    ]);
  });

  test('staged document runs report plan, saved sections and the section being written', () => {
    const steps = pendingThoughtSteps('running', false, '', { stage: 'writing', sections_total: 6, sections_completed: 2, current_section_title: 'Scope MVP' });
    assert.deepEqual(steps.map((s) => s.text), ['Permintaan diterima server', 'Rencana dokumen dibuat · 6 bagian', 'Bagian 1–2 tersimpan', 'Menulis bagian 3/6 · Scope MVP']);
    assert.equal(pendingThoughtSteps('running', false, '', { stage: 'planning' }).at(-1).text, 'Menyusun rencana dokumen');
    assert.equal(pendingThoughtSteps('running', false, '', { stage: 'assembling', sections_total: 6, sections_completed: 6 }).at(-1).text, 'Menyusun dokumen final · 6 bagian');
    const retry = pendingThoughtSteps('running', false, '', { stage: 'retrying', sections_total: 6, sections_completed: 2, retry_attempt: 1, retry_max: 3, retry_after: '2026-10-08T10:00:10Z' }, Date.parse('2026-10-08T10:00:00Z'));
    assert.match(retry.at(-1).text, /mencoba kembali otomatis · Bagian 3\/6 · Percobaan 1\/3 · lanjut dalam 10s/);
  });

  test('labels follow the run status', () => {
    assert.equal(thoughtView(null).label, 'Mengirim permintaan…');
    assert.equal(thoughtView({ run: { status: 'queued' } }).label, 'Permintaan dalam antrean…');
    assert.equal(thoughtView({ run: { status: 'running' } }).label, 'Model sedang memproses…');
    assert.equal(thoughtView({ run: { status: 'running', stage: 'retrying' } }).label, 'Menunggu sebentar');
  });
});

describe('typewriter', () => {
  test('slices adapt to the backlog and never split a surrogate pair', () => {
    assert.equal(nextSlice('abc'), 'abc');
    assert.equal(nextSlice('x'.repeat(300)).length, 20);
    assert.equal(nextSlice('abcde😀z', { min: 6 }), 'abcde😀');
    assert.equal(commonPrefix('# A\nlama', '# A\nbaru'), 4);
    assert.equal(commonPrefix('a😀', 'a😃'), 1);
  });

  test('types appended text, truncates a rewritten tail, and finishes exactly', async () => {
    let doc = '# Judul\nlama';
    const ops = [];
    const tw = new Typewriter({ initial: doc, tickMs: 1, write: async (op) => {
      ops.push(op.type);
      doc = op.type === 'append' ? doc + op.text : doc.slice(0, op.offset);
    } });
    tw.setTarget('# Judul\nbaru dan panjang sekali '.repeat(3));
    assert.equal(await tw.finish('# Judul\nbaru final'), true);
    assert.equal(doc, '# Judul\nbaru final');
    assert.ok(ops.includes('truncate') && ops.filter((o) => o === 'append').length > 1);
  });

  test('stops for good when the writer reports the member edited the file', async () => {
    let calls = 0;
    const tw = new Typewriter({ tickMs: 1, write: async () => (++calls < 3 ? true : false) });
    assert.equal(await tw.finish('x'.repeat(500)), false);
    assert.equal(calls, 3);
    assert.equal(await tw.finish('lagi'), false);
  });
});

describe('documents', () => {
  const answer = [
    'Berikut PRD-nya:',
    ':::document {"title":"PRD Aplikasi Kasir","kind":"prd","version":"1.0"}',
    '# PRD Aplikasi Kasir',
    '```md',
    ':::enddocument (inside a fence stays content)',
    '```',
    '## Scope',
    ':::enddocument',
    'Mau lanjut ke arsitektur?',
  ].join('\n');

  test('splits text and fenced-safe document blocks like the website', () => {
    const parsed = parseDocuments(answer);
    assert.equal(parsed.malformed, false);
    assert.deepEqual(parsed.segments.map((s) => s.type), ['text', 'document', 'text']);
    const doc = parsed.documents[0];
    assert.deepEqual(doc.metadata, { title: 'PRD Aplikasi Kasir', kind: 'prd', version: '1.0' });
    assert.match(doc.content, /inside a fence stays content/);
    assert.match(doc.content, /## Scope/);
  });

  test('malformed or unknown blocks stay visible as literal text', () => {
    const bad = parseDocuments(':::document {"title":"X","kind":"virus","version":"1"}\nisi\n:::enddocument');
    assert.equal(bad.malformed, true);
    assert.equal(bad.documents.length, 0);
    assert.equal(bad.segments[0].literal, true);
    assert.equal(parseDocuments('halo').segments[0].content, 'halo');
  });

  test('file names: agent-friendly names per kind, Windows-safe slug otherwise', () => {
    assert.equal(fileNameFor({ kind: 'prd', title: 'x' }), 'PRD.md');
    assert.equal(fileNameFor({ kind: 'architecture', title: 'x' }), 'ARCHITECTURE.md');
    assert.equal(fileNameFor({ kind: 'sdlc', title: 'x' }), 'SDLC.md');
    assert.equal(fileNameFor({ kind: 'design', title: 'x' }), 'DESIGN.md');
    assert.equal(fileNameFor({ kind: 'document', title: 'Rencana Rilis: Ãpp/v2?' }), 'rencana-rilis-app-v2.md');
    assert.equal(fileNameFor({ kind: 'document', title: 'CON' }), 'document-con.md');
    assert.equal(fileNameFor({ kind: 'document', title: '***' }), 'document.md');
  });

  test('draft preview shows only written sections', () => {
    const d = draftDocument({ title: 'PRD', kind: 'prd', version: '1', sections: [
      { title: 'A', status: 'completed', content: '## A\nisi' }, { title: 'B', status: 'pending', content: null },
    ] });
    assert.equal(d.content, '# PRD\n\n## A\nisi');
    assert.deepEqual(d.sections, [{ title: 'A', status: 'completed' }, { title: 'B', status: 'pending' }]);
  });
});

describe('markdown renderer', () => {
  test('escapes HTML and never links non-http URLs', () => {
    const html = markdown.render('<script>alert(1)</script> <img src=x onerror=alert(1)> [x](javascript:alert(1)) **b**');
    assert.doesNotMatch(html, /<script|<img|href="javascript/i);
    assert.match(html, /&lt;script&gt;/);
    assert.match(html, /<strong>b<\/strong>/);
    assert.doesNotMatch(markdown.render('[a](https://x.example/" onmouseover="alert(1))'), /onmouseover="/);
  });

  test('renders headings, code, tables, nested and task lists', () => {
    const html = markdown.render([
      '# Judul', '', 'Teks `kode <b>` dan [Santri](https://santriverse.my.id).', '',
      '```js', 'const a = "<x>";', '```', '',
      '| Kolom | Nilai |', '|:--|--:|', '| a | 1 |', '', 'a | b', '---', '',
      '- satu', '  - dua', '- [x] selesai', '', '1. pertama', '2. kedua',
    ].join('\n'));
    assert.match(html, /<h1>Judul<\/h1>/);
    assert.match(html, /<code>kode &lt;b&gt;<\/code>/);
    assert.match(html, /<a href="https:\/\/santriverse\.my\.id" data-external>Santri<\/a>/);
    assert.match(html, /<pre><code>const a = &quot;&lt;x&gt;&quot;;<\/code><\/pre>/);
    assert.match(html, /<th style="text-align:left">Kolom<\/th>/);
    assert.match(html, /<td style="text-align:right">1<\/td>/);
    assert.match(html, /<p>a \| b<\/p><hr>/, 'cell count mismatch is not a table');
    assert.match(html, /<ul><li>satu<ul><li>dua<\/li><\/ul><\/li><li class="task"><input type="checkbox" disabled checked> selesai<\/li><\/ul>/);
    assert.match(html, /<ol><li>pertama<\/li><li>kedua<\/li><\/ol>/);
  });

  test('handles unterminated fences and huge input without hanging', () => {
    assert.match(markdown.render('```\nkode tanpa penutup'), /kode tanpa penutup/);
    const big = Array.from({ length: 3000 }, (_, i) => `- item ${i} **x** _y_`).join('\n');
    const t = Date.now();
    markdown.render(big);
    assert.ok(Date.now() - t < 2000);
  });
});

describe('logos', () => {
  const resolve = createLogoResolver({
    siteUrl: 'https://santriverse.my.id', apiBaseUrl: 'https://api.santriverse.my.id/api',
    assets: [{ key: 'deepseek', file: 'deepseek-color.svg' }, { key: 'zhipu', file: 'zhipu.svg' }, { key: '../x', file: 'evil.svg' }],
  });
  test('resolves like the website', () => {
    assert.equal(resolve({ logo_key: 'deepseek' }), 'https://santriverse.my.id/ai-logos/deepseek-color.svg');
    assert.equal(resolve({ logo_key: 'flow-logos/santriman.webp' }), 'https://api.santriverse.my.id/storage/flow-logos/santriman.webp');
    assert.equal(resolve({ provider_model_id: 'glm-5.2' }), 'https://santriverse.my.id/ai-logos/zhipu.svg');
    assert.equal(resolve({ provider_model_id: 'amanai/deepseek-v4.1-flash' }), 'https://santriverse.my.id/ai-logos/deepseek-color.svg');
    assert.equal(resolve({ logo_key: 'zhipuai' }), 'https://santriverse.my.id/ai-logos/zhipu.svg');
    assert.equal(resolve({ logo_key: 'https://cdn.example/logo.png' }), 'https://cdn.example/logo.png');
    assert.equal(resolve({ logo_key: 'http://insecure.example/logo.png' }), null);
    assert.equal(resolve({ logo_key: '../x' }), null);
    assert.equal(resolve({ provider_model_id: 'unknown-model' }), null);
  });
});

describe('project context', () => {
  test('never lists secrets or heavy folders', () => {
    for (const name of ['.env', '.env.local', 'server.key', 'cert.pem', 'id_rsa', 'node_modules', '.git', 'vendor', 'dist']) assert.equal(visibleEntry(name), false, name);
    for (const name of ['src', 'package.json', 'README.md', '.github']) assert.equal(visibleEntry(name), true, name);
  });

  test('formats a bounded summary and composes within the server limit', () => {
    const ctx = formatContext({
      name: 'kasir', tree: ['src/', 'src/app.js'], activeFile: 'src/app.js',
      manifests: { 'package.json': JSON.stringify({ name: 'kasir', scripts: { dev: 'vite' }, dependencies: { react: '1' } }) },
      readme: 'x'.repeat(10000),
    });
    assert.match(ctx, /^\[Konteks project dari editor\]/);
    assert.match(ctx, /dependencies: react/);
    assert.ok(ctx.length <= 6000);
    const message = composeMessage('Buat PRD', ctx);
    assert.ok(message.length <= MAX_MESSAGE);
    assert.deepEqual(splitMessage(message), { text: 'Buat PRD', hasContext: true });
    assert.deepEqual(splitMessage('biasa'), { text: 'biasa', hasContext: false });
    assert.equal(composeMessage('y'.repeat(25000), ctx).length, MAX_MESSAGE);
  });
});

describe('VSIX package', () => {
  const unzip = (buf) => {
    const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    let p = buf.readUInt32LE(end + 16);
    const files = new Map();
    for (let i = 0; i < buf.readUInt16LE(end + 10); i++) {
      const nameLen = buf.readUInt16LE(p + 28);
      const local = buf.readUInt32LE(p + 42);
      const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      files.set(name, zlib.inflateRawSync(buf.subarray(start, start + buf.readUInt32LE(p + 20))));
      p += 46 + nameLen + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
    }
    return files;
  };
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'santri-vsix-'));
  after(() => fs.rmSync(outDir, { recursive: true, force: true }));

  test('has the VSIX layout, manifest identity and every contributed file', () => {
    const r = buildIdeExtension({ outDir });
    const files = unzip(fs.readFileSync(r.out));
    const pkg = JSON.parse(files.get('extension/package.json'));
    assert.equal(path.basename(r.out), `santri-code-${pkg.version}.vsix`);
    assert.ok(files.has('[Content_Types].xml'));
    const manifest = files.get('extension.vsixmanifest').toString();
    assert.match(manifest, new RegExp(`<Identity Language="en-US" Id="santri-code" Version="${pkg.version.replace(/\./g, '\\.')}" Publisher="santriverse" />`));
    for (const f of ['extension/extension.js', 'extension/media/main.js', 'extension/media/markdown.js', 'extension/media/main.css', 'extension/media/icon.png', 'extension/media/activity.svg', 'extension/README.md', 'extension/CHANGELOG.md', 'extension/LICENSE.txt']) assert.ok(files.has(f), f);
    for (const name of files.keys()) assert.doesNotMatch(name, /\.test\.js$|node_modules|\.vsix$/);
    for (const name of fs.readdirSync(path.join(IDE, 'src'))) assert.ok(files.has(`extension/src/${name}`), name);
  });

  test('every contributed command is registered and no remote code is loaded', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(IDE, 'package.json'), 'utf8'));
    const source = fs.readFileSync(path.join(IDE, 'extension.js'), 'utf8');
    for (const { command } of pkg.contributes.commands) assert.ok(source.includes(`registerCommand('${command}'`), command);
    for (const file of ['extension.js', 'media/main.js', 'media/markdown.js', ...fs.readdirSync(path.join(IDE, 'src')).map((f) => `src/${f}`)]) {
      const text = fs.readFileSync(path.join(IDE, file), 'utf8');
      assert.doesNotMatch(text, /\beval\s*\(|new Function\s*\(|<script[^>]+src="https?:/, file);
    }
    assert.equal(pkg.contributes.configuration.properties['santriCode.apiBaseUrl'].scope, 'application', 'workspace settings must not redirect the token');
    assert.deepEqual(Object.keys(pkg.contributes.viewsContainers), ['secondarySidebar'], 'chat lives in the right sidebar');
    assert.equal(pkg.contributes.views.santriCode[0].id, 'santriCode.chat');
    assert.deepEqual(pkg.contributes.menus['editor/title'], [{ command: 'santriCode.focus', group: 'navigation@100' }], 'quick-open icon in the editor toolbar');
    assert.equal(pkg.contributes.commands.find((c) => c.command === 'santriCode.focus').icon, '$(sparkle)');
    assert.equal(pkg.contributes.keybindings[0].command, 'santriCode.focus');
    assert.equal(pkg.contributes.configuration.properties['santriCode.siteUrl'].scope, 'application');
  });
});

// ── extension host, end to end with a fake `vscode` ─────────────────────────
describe('extension host (fake vscode)', () => {
  function makeUri(fsPath) {
    const norm = path.resolve(fsPath);
    return { scheme: 'file', fsPath: norm, path: norm.replace(/\\/g, '/'), toString: () => `file://${norm.replace(/\\/g, '/')}` };
  }

  function fakeVscode(workspaceDir, log) {
    const docs = new Map(); // uri string → in-memory text document
    log.docs = docs;
    log.edits = [];
    const openDoc = (uri) => {
      const key = uri.toString();
      const cached = docs.get(key);
      if (cached) {
        // Like VS Code: one document object per file; a clean one follows the disk.
        if (!cached.isDirty && fs.existsSync(uri.fsPath)) cached.text = fs.readFileSync(uri.fsPath, 'utf8');
        return cached;
      }
      const doc = {
        uri, isClosed: false, isDirty: false, eol: log.crlf ? 2 : 1,
        text: fs.existsSync(uri.fsPath) ? fs.readFileSync(uri.fsPath, 'utf8') : '',
        getText() { return this.text; },
        positionAt: (offset) => ({ offset }),
        async save() { fs.writeFileSync(uri.fsPath, this.text); this.isDirty = false; return true; },
      };
      docs.set(key, doc);
      return doc;
    };
    class WorkspaceEdit {
      constructor() { this.ops = []; }
      insert(uri, pos, text) { this.ops.push({ uri, start: pos.offset, end: pos.offset, text }); }
      delete(uri, range) { this.ops.push({ uri, start: range.start.offset, end: range.end.offset, text: '' }); }
      replace(uri, range, text) { this.ops.push({ uri, start: range.start.offset, end: range.end.offset, text }); }
    }
    const secrets = new Map();
    const global = new Map();
    const local = new Map();
    const handlers = { view: null, commands: new Map() };
    const vscode = {
      _secrets: secrets,
      _handlers: handlers,
      StatusBarAlignment: { Right: 2 },
      ViewColumn: { Beside: -2 },
      FileType: { File: 1, Directory: 2 },
      TextEditorRevealType: { Default: 0 },
      EndOfLine: { LF: 1, CRLF: 2 },
      WorkspaceEdit,
      Range: class { constructor(start, end) { this.start = start; this.end = end; } },
      Uri: {
        file: makeUri,
        joinPath: (base, ...parts) => makeUri(path.join(base.fsPath, ...parts)),
        parse: (s) => ({ toString: () => s }),
      },
      env: {
        appName: 'Visual Studio Code', uriScheme: 'vscode',
        openExternal: async (uri) => { log.opened.push(uri.toString()); return true; },
        clipboard: { writeText: async (t) => { log.clipboard.push(t); } },
      },
      window: {
        createStatusBarItem: () => ({ show() {}, dispose() {}, text: '', tooltip: '' }),
        registerWebviewViewProvider: (id, provider) => { handlers.view = provider; return { dispose() {} }; },
        createWebviewPanel: () => assert.fail('not used'),
        showInformationMessage: async (m) => { log.info.push(m); },
        showWarningMessage: async (m, _o, ...choices) => { log.warn.push(m); return log.warnChoice ?? choices[0]; },
        setStatusBarMessage: (m) => { log.status.push(m); return { dispose() {} }; },
        showTextDocument: async (doc) => {
          log.shown.push(doc.fsPath || doc.uri?.fsPath || doc.content);
          return {
            document: doc,
            edit: async (cb) => {
              cb({ setEndOfLine: (eol) => { doc.eol = eol; doc.text = eol === 1 ? doc.text.replace(/\r\n/g, '\n') : doc.text; doc.isDirty = true; } });
              return true;
            },
          };
        },
        visibleTextEditors: [],
        showSaveDialog: async () => undefined,
        showWorkspaceFolderPick: async () => undefined,
        registerUriHandler: () => ({ dispose() {} }),
        activeTextEditor: undefined,
      },
      workspace: {
        workspaceFolders: [{ uri: makeUri(workspaceDir), name: 'kasir', index: 0 }],
        getConfiguration: () => ({
          get: (k, d) => {
            const v = { siteUrl: 'https://santriverse.my.id', apiBaseUrl: 'https://api.santriverse.my.id/api', documentsFolder: log.documentsFolder || '', autoSaveDocuments: log.autoSave, typingAnimation: log.typing }[k];
            return v === undefined ? d : v;
          },
        }),
        get textDocuments() { return [...(log.textDocuments || []), ...docs.values()]; },
        applyEdit: async (edit) => {
          for (const op of edit.ops) {
            const doc = openDoc(op.uri);
            // Like VS Code: inserted line breaks follow the document's EOL.
            const text = doc.eol === 2 ? op.text.replace(/\r?\n/g, '\r\n') : op.text;
            doc.text = doc.text.slice(0, op.start) + text + doc.text.slice(op.end);
            doc.isDirty = true;
            log.edits.push({ file: path.basename(op.uri.fsPath), length: doc.text.length });
          }
          return true;
        },
        asRelativePath: (uri) => path.relative(workspaceDir, uri.fsPath).replace(/\\/g, '/'),
        getWorkspaceFolder: () => undefined,
        openTextDocument: async (opts) => (opts?.fsPath ? openDoc(opts) : opts),
        onDidChangeConfiguration: () => ({ dispose() {} }),
        fs: {
          readFile: async (uri) => fs.readFileSync(uri.fsPath),
          writeFile: async (uri, data) => fs.writeFileSync(uri.fsPath, data),
          createDirectory: async (uri) => fs.mkdirSync(uri.fsPath, { recursive: true }),
          stat: async (uri) => fs.statSync(uri.fsPath),
          delete: async (uri) => fs.rmSync(uri.fsPath, { force: true }),
          readDirectory: async (uri) => fs.readdirSync(uri.fsPath, { withFileTypes: true }).map((d) => [d.name, d.isDirectory() ? 2 : 1]),
        },
      },
      commands: {
        registerCommand: (id, fn) => { handlers.commands.set(id, fn); return { dispose() {} }; },
        executeCommand: async () => {},
      },
    };
    const context = {
      subscriptions: [],
      extensionUri: makeUri(IDE),
      extension: { id: 'santriverse.santri-code', packageJSON: { version: '0.1.0' } },
      secrets: { get: async (k) => secrets.get(k), store: async (k, v) => { secrets.set(k, v); }, delete: async (k) => { secrets.delete(k); } },
      globalState: { get: (k, d) => (global.has(k) ? global.get(k) : d), update: async (k, v) => { global.set(k, v); } },
      workspaceState: { get: (k, d) => (local.has(k) ? local.get(k) : d), update: async (k, v) => { local.set(k, v); } },
    };
    return { vscode, context };
  }

  function fakeApi(log) {
    const prd = () => [':::document {"title":"PRD Kasir","kind":"prd","version":"1.0"}', '# PRD Kasir', '## Tujuan', log.prdBody || 'Kasir cepat.', ':::enddocument'].join('\n');
    return async (url, init = {}) => {
      if (String(url).startsWith('http://127.0.0.1')) return realFetch(url, init);
      const u = new URL(url);
      const method = init.method || 'GET';
      log.api.push(`${method} ${u.pathname}`);
      if (u.pathname === '/ai-logos/lobehub-manifest.json') return jsonResponse(200, { assets: [{ key: 'deepseek', file: 'deepseek-color.svg' }] });
      if (u.pathname === '/api/code/session' && method === 'POST') {
        const body = JSON.parse(init.body);
        assert.equal(body.ticket, TICKET);
        assert.match(body.code_verifier, /^[A-Za-z0-9_-]{43}$/);
        return jsonResponse(200, { success: true, token: 'code-token', user: { name: 'Santri Uji', email: 's@example.test' } });
      }
      if (log.unauthorized) return jsonResponse(401, { message: 'Unauthorized' });
      assert.equal(init.headers.Authorization, 'Bearer code-token');
      if (u.pathname === '/api/code/bootstrap') {
        return jsonResponse(200, {
          models: [{ id: 'm1', display_name: 'deepseek-v4.1-flash', provider_model_id: 'amanai/deepseek-v4.1-flash', provider: 'amanai', provider_display_name: 'Amanai', credits_per_run: 1, is_default: true, logo_key: null }],
          usage: { credits_used: 0, credits_limit: 20, credits_remaining: 20 },
          profile: { name: 'Santri Uji' },
        });
      }
      if (u.pathname === '/api/code/chats' && method === 'GET') return jsonResponse(200, { conversations: [{ id: 'c1', title: 'PRD kasir', updated_at: '2026-10-08' }] });
      if (u.pathname === '/api/code/chats' && method === 'POST') return jsonResponse(201, { conversation: { id: 'c1', title: JSON.parse(init.body).title, messages: [] } });
      if (u.pathname === '/api/code/chats/c1/send') {
        log.sent = { key: init.headers['Idempotency-Key'], body: JSON.parse(init.body) };
        log.runs = (log.runs || 0) + 1;
        return jsonResponse(202, { run: { status: 'queued', idempotency_key: log.sent.key } });
      }
      if (u.pathname.startsWith('/api/code/chats/c1/runs/') && u.pathname.endsWith('/cancel')) return jsonResponse(200, { run: { status: 'cancelled' } });
      if (u.pathname.startsWith('/api/code/chats/c1/runs/') && log.drafts?.length) {
        const draft = log.drafts.shift();
        if (draft === 'fail') return jsonResponse(200, { run: { status: 'failed' }, code: 'CHAT_AI_PROVIDER_FAILED', message: 'Provider gagal.', terminal: true });
        return jsonResponse(200, { run: { status: 'running', stage: 'writing', sections_total: 2, sections_completed: draft.done, current_section_title: draft.title }, document_draft: draft.draft });
      }
      if (u.pathname.startsWith('/api/code/chats/c1/runs/')) {
        return jsonResponse(200, {
          run: { status: 'completed' },
          user_message: { id: `u${log.runs}`, role: 'user', content: log.sent.body.message },
          assistant_message: { id: `a${log.runs}`, role: 'assistant', content: `Ini PRD-nya.\n${prd()}`, model: 'amanai/deepseek-v4.1-flash' },
          usage: { credits_charged: 1 },
        });
      }
      if (u.pathname === '/api/code/chats/c1' && log.gone) return jsonResponse(404, { message: 'not found' });
      if (u.pathname === '/api/code/chats/c1' && method === 'GET') {
        return jsonResponse(200, { conversation: { id: 'c1', title: 'PRD kasir', messages: [] }, ...(log.pendingRun ? { pending_run: log.pendingRun } : {}) });
      }
      if (u.pathname === '/api/code/chats/c1' && method === 'DELETE') return log.deleteFails ? jsonResponse(500, { message: 'Server Error' }) : new Response(null, { status: 204 });
      if (u.pathname === '/api/code/usage') return jsonResponse(200, { usage: { credits_used: 1, credits_limit: 20, credits_remaining: 19 } });
      if (u.pathname === '/api/code/session' && method === 'DELETE') return jsonResponse(200, { success: true });
      return jsonResponse(404, { message: 'not found' });
    };
  }

  async function boot(log, { token } = {}) {
    const workspaceDir = fs.mkdtempSync(path.join(os.tmpdir(), 'santri-ws-'));
    fs.writeFileSync(path.join(workspaceDir, 'package.json'), JSON.stringify({ name: 'kasir', dependencies: { react: '1' } }));
    fs.writeFileSync(path.join(workspaceDir, '.env'), 'APP_KEY=rahasia-jangan-dikirim');
    fs.mkdirSync(path.join(workspaceDir, 'src'));
    const { vscode, context } = fakeVscode(workspaceDir, log);
    if (token) vscode._secrets.set('santriCode.token', token);
    const originalLoad = Module._load;
    Module._load = function load(request, ...rest) { return request === 'vscode' ? vscode : originalLoad.call(this, request, ...rest); };
    delete require.cache[require.resolve('../ide-extension/extension.js')];
    let ext;
    try { ext = require('../ide-extension/extension.js'); } finally { Module._load = originalLoad; }
    globalThis.fetch = fakeApi(log);
    const app = ext.activate(context);
    const states = [];
    let listener;
    const webview = {
      options: {}, html: '', cspSource: 'vscode-resource:',
      asWebviewUri: (u) => `vscode-resource:${u.path}`,
      postMessage: async (m) => { if (m.type === 'state') states.push(JSON.parse(JSON.stringify(m.state))); return true; },
      onDidReceiveMessage: (fn) => { listener = fn; return { dispose() {} }; },
    };
    vscode._handlers.view.resolveWebviewView({ webview, onDidDispose: () => {} });
    const send = (msg) => listener(msg);
    const until = async (pred, label) => {
      for (let i = 0; i < 400; i++) {
        if (pred(app.state)) return app.state;
        await new Promise((r) => setTimeout(r, 10));
      }
      assert.fail(`timeout waiting for ${label}: ${JSON.stringify({ phase: app.state.phase, error: app.state.error })}`);
    };
    return { app, vscode, webview, states, send, until, workspaceDir };
  }

  after(() => { globalThis.fetch = realFetch; });
  const newLog = () => ({ api: [], opened: [], info: [], warn: [], shown: [], clipboard: [], status: [] });

  test('webview HTML is CSP-locked to nonce scripts and Santriverse image origins', async () => {
    const log = newLog();
    const { webview, send, until } = await boot(log);
    await send({ type: 'ready' });
    await until((s) => s.phase === 'signedOut', 'signedOut');
    assert.match(webview.html, /default-src 'none'/);
    assert.match(webview.html, /script-src 'nonce-[A-Za-z0-9+/=]+'/);
    assert.match(webview.html, /img-src vscode-resource: https:\/\/santriverse\.my\.id https:\/\/api\.santriverse\.my\.id https:\/\/cdn\.simpleicons\.org data:/);
    assert.equal(webview.options.enableScripts, true);
  });

  test('browser login → loopback → code session → ready with models and credits', async () => {
    const log = newLog();
    const { vscode, send, until } = await boot(log);
    await send({ type: 'ready' });
    await until((s) => s.phase === 'signedOut', 'signedOut');
    const login = send({ type: 'login' });
    await until((s) => s.phase === 'waitingLogin', 'waitingLogin');
    const connect = new URL(log.opened[0]);
    assert.equal(connect.searchParams.get('client'), 'code');
    const callback = new URL(connect.searchParams.get('callback'));
    const res = await realFetch(new URL('/auth/complete', callback), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: callback.origin },
      body: JSON.stringify({ state: connect.searchParams.get('state'), ticket: TICKET }),
    });
    assert.deepEqual(await res.json(), { ok: true });
    await login;
    const state = await until((s) => s.phase === 'ready', 'ready');
    assert.equal(vscode._secrets.get('santriCode.token'), 'code-token');
    assert.equal(state.models[0].name, 'deepseek-v4.1-flash');
    assert.equal(state.models[0].logo, 'https://santriverse.my.id/ai-logos/deepseek-color.svg');
    assert.equal(state.modelId, 'm1');
    assert.deepEqual(state.usage, { used: 0, limit: 20, remaining: 20, unlimited: false, resetsAt: null });
    assert.equal(state.chats[0].id, 'c1');
    assert.match(log.info[0], /Santri Uji/);
  });

  test('send with project context → document card → save as PRD.md', async () => {
    const log = newLog();
    const { app, send, until, workspaceDir } = await boot(log, { token: 'code-token' });
    await send({ type: 'ready' });
    await until((s) => s.phase === 'ready', 'ready');
    await send({ type: 'toggleContext' });
    assert.equal(app.state.includeContext, true);

    await send({ type: 'send', text: 'Buat PRD aplikasi kasir' });
    const state = await until((s) => !s.pending && s.messages.length === 2, 'answer');
    assert.equal(log.sent.body.model_config_id, 'm1');
    assert.match(log.sent.key, /^ide-[0-9a-f-]{36}$/);
    assert.match(log.sent.body.message, /^Buat PRD aplikasi kasir\n\n---\n\[Konteks project dari editor\]/);
    assert.match(log.sent.body.message, /dependencies: react/);
    assert.doesNotMatch(log.sent.body.message, /\.env|rahasia-jangan-dikirim/);
    assert.deepEqual(state.messages[0], { id: 'u1', role: 'user', text: 'Buat PRD aplikasi kasir', hasContext: true });
    const doc = state.messages[1].segments.find((s) => s.type === 'document');
    assert.equal(doc.fileName, 'PRD.md');
    await until((s) => s.usage?.remaining === 19, 'usage refresh');
    assert.equal(app.state.saved['a1:0'], 'PRD.md', 'auto-saved on completion');

    // Same chat: no context again, and an approval goes out exactly as typed.
    await send({ type: 'send', text: 'Tambahkan fitur retur' });
    await until((s) => !s.pending && s.messages.length === 4, 'second answer');
    assert.equal(log.sent.body.message, 'Tambahkan fitur retur');
    await send({ type: 'send', text: 'ACC' });
    await until((s) => !s.pending && s.messages.length === 6, 'approval answer');
    assert.equal(log.sent.body.message, 'ACC');

    await send({ type: 'saveDoc', ref: 'a1:0' });
    const saved = fs.readFileSync(path.join(workspaceDir, 'PRD.md'), 'utf8');
    assert.equal(saved, '# PRD Kasir\n## Tujuan\nKasir cepat.\n');
    assert.match(log.info.at(-1), /Tersimpan: PRD\.md/);

    log.warnChoice = 'Simpan sebagai file baru';
    await send({ type: 'saveDoc', ref: 'a1:0' });
    assert.ok(fs.existsSync(path.join(workspaceDir, 'PRD-2.md')));

    log.documentsFolder = '../luar';
    log.warnChoice = 'Timpa';
    await send({ type: 'saveDoc', ref: 'a1:0' });
    assert.match(log.warn.at(-2), /harus folder relatif/);
    assert.equal(fs.existsSync(path.join(workspaceDir, '..', 'luar')), false);

    await send({ type: 'copyDoc', ref: 'a1:0' });
    assert.match(log.clipboard.at(-1), /# PRD Kasir/);
    await send({ type: 'saveDoc', ref: 'nope:9' });
  });

  test('an approval never carries project context, even as the first message', async () => {
    const log = newLog();
    const { send, until } = await boot(log, { token: 'code-token' });
    await send({ type: 'ready' });
    await until((s) => s.phase === 'ready', 'ready');
    await send({ type: 'toggleContext' });
    await send({ type: 'send', text: ' acc! ' });
    await until((s) => !s.pending && s.messages.length === 2, 'answer');
    assert.equal(log.sent.body.message, 'acc!');
  });

  test('finished documents land in the project automatically and never clobber edits', async () => {
    const log = newLog();
    const { app, send, until, workspaceDir } = await boot(log, { token: 'code-token' });
    const file = (name) => path.join(workspaceDir, name);
    await send({ type: 'ready' });
    await until((s) => s.phase === 'ready', 'ready');

    await send({ type: 'send', text: 'ACC' });
    await until((s) => s.saved['a1:0'], 'auto-save 1');
    assert.equal(fs.readFileSync(file('PRD.md'), 'utf8'), '# PRD Kasir\n## Tujuan\nKasir cepat.\n');
    assert.ok(log.shown.includes(path.resolve(file('PRD.md'))), 'opened in the editor');
    assert.match(log.status.at(-1), /menyimpan PRD\.md/);

    log.prdBody = 'Kasir lebih cepat.';
    await send({ type: 'send', text: 'Revisi tujuan' });
    await until((s) => s.saved['a2:0'], 'auto-save 2');
    assert.equal(fs.readFileSync(file('PRD.md'), 'utf8'), '# PRD Kasir\n## Tujuan\nKasir lebih cepat.\n', 'untouched file of ours is updated in place');
    assert.equal(fs.existsSync(file('PRD-2.md')), false);

    fs.appendFileSync(file('PRD.md'), 'Catatan saya.\n');
    log.prdBody = 'Kasir offline.';
    await send({ type: 'send', text: 'Revisi lagi' });
    await until((s) => s.saved['a3:0'], 'auto-save 3');
    assert.match(fs.readFileSync(file('PRD.md'), 'utf8'), /Catatan saya/, 'member edits are never overwritten');
    assert.equal(fs.readFileSync(file('PRD-2.md'), 'utf8'), '# PRD Kasir\n## Tujuan\nKasir offline.\n');
    assert.equal(app.state.saved['a3:0'], 'PRD-2.md');
    assert.match(log.info.at(-1), /sudah kamu ubah.*PRD-2\.md/);

    log.textDocuments = [{ uri: { toString: () => `file://${path.resolve(file('PRD-2.md')).replace(/\\/g, '/')}` }, isDirty: true }];
    log.prdBody = 'Kasir multi cabang.';
    await send({ type: 'send', text: 'Tambah cabang' });
    await until((s) => s.saved['a4:0'], 'auto-save 4');
    assert.equal(app.state.saved['a4:0'], 'PRD-3.md', 'unsaved editor changes are respected too');
    log.textDocuments = [];

    log.autoSave = false;
    log.prdBody = 'Tidak disimpan otomatis.';
    await send({ type: 'send', text: 'Tanpa auto-save' });
    await until((s) => !s.pending && s.messages.length === 10, 'answer 5');
    assert.equal(app.state.saved['a5:0'], undefined);
    assert.equal(fs.readdirSync(workspaceDir).filter((f) => f.startsWith('PRD')).length, 3);

    await send({ type: 'openSaved', ref: 'a1:0' });
    assert.equal(log.shown.at(-1), path.resolve(file('PRD.md')));
  });

  test('a streamed document is typed live into its file, with website-style progress', async () => {
    const log = newLog();
    const { app, send, until, workspaceDir } = await boot(log, { token: 'code-token' });
    await send({ type: 'ready' });
    await until((s) => s.phase === 'ready', 'ready');
    const section = (status, content) => ({ title: 'Tujuan', status, content });
    log.drafts = [
      { done: 0, title: 'Tujuan', draft: { title: 'PRD Kasir', kind: 'prd', version: '1.0', sections: [section('writing', '## Tujuan\nKasir'), { title: 'Scope', status: 'pending', content: null }] } },
      { done: 1, title: 'Scope', draft: { title: 'PRD Kasir', kind: 'prd', version: '1.0', sections: [section('completed', '## Tujuan\nKasir cepat.'), { title: 'Scope', status: 'writing', content: '## Scope' }] } },
    ];
    const steps = [];
    const sending = send({ type: 'send', text: 'ACC' });
    await until((s) => { if (s.pending?.steps) steps.push(s.pending.steps.map((x) => x.text).join(' | ')); return s.saved['a1:0']; }, 'live save');
    await sending;
    const file = path.join(workspaceDir, 'PRD.md');
    assert.equal(fs.readFileSync(file, 'utf8'), '# PRD Kasir\n## Tujuan\nKasir cepat.\n', 'final document saved');
    const typed = log.edits.filter((e) => e.file === 'PRD.md');
    assert.ok(typed.length > 3, `typed in several edits (${typed.length})`);
    assert.ok(typed.some((e) => e.length < 20), 'file was written while the AI was still writing');
    assert.ok(steps.some((s) => s.includes('Menulis bagian 1/2 · Tujuan')), steps.join('\n'));
    assert.ok(steps.some((s) => s.includes('Bagian 1–1 tersimpan')));
    assert.equal(log.docs.get(`file://${path.resolve(file).replace(/\\/g, '/')}`).isDirty, false);
  });

  test('CRLF editors (Windows) are typed to the end and saved as LF', async () => {
    const log = { ...newLog(), crlf: true };
    const { app, send, until, workspaceDir } = await boot(log, { token: 'code-token' });
    await send({ type: 'ready' });
    await until((s) => s.phase === 'ready', 'ready');
    log.drafts = [
      { done: 0, title: 'Tujuan', draft: { title: 'PRD Kasir', kind: 'prd', version: '1.0', sections: [{ title: 'Tujuan', status: 'writing', content: '## Tujuan\nKasir' }] } },
    ];
    await send({ type: 'send', text: 'ACC' });
    await until((s) => s.saved['a1:0'], 'saved');
    const file = path.join(workspaceDir, 'PRD.md');
    assert.equal(app.state.saved['a1:0'], 'PRD.md', 'not mistaken for a member edit');
    assert.equal(fs.readFileSync(file, 'utf8'), '# PRD Kasir\n## Tujuan\nKasir cepat.\n');

    // A CRLF copy of our own file is still ours: the next revision updates it in place.
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/\n/g, '\r\n'));
    log.prdBody = 'Kasir revisi.';
    await send({ type: 'send', text: 'Revisi' });
    await until((s) => s.saved['a2:0'], 'saved 2');
    assert.equal(app.state.saved['a2:0'], 'PRD.md');
    assert.equal(fs.existsSync(path.join(workspaceDir, 'PRD-2.md')), false);
  });

  test('a failed run puts the live file back (new file removed)', async () => {
    const log = newLog();
    const { send, until, workspaceDir } = await boot(log, { token: 'code-token' });
    await send({ type: 'ready' });
    await until((s) => s.phase === 'ready', 'ready');
    log.drafts = [
      { done: 0, title: 'Tujuan', draft: { title: 'Arsitektur', kind: 'architecture', version: '1.0', sections: [{ title: 'Tujuan', status: 'writing', content: '## Tujuan\nSetengah jalan' }] } },
      'fail',
    ];
    await send({ type: 'send', text: 'ACC' });
    await until((s) => !s.pending && s.error, 'failure');
    assert.ok(log.edits.some((e) => e.file === 'ARCHITECTURE.md'), 'was typing live');
    assert.equal(fs.existsSync(path.join(workspaceDir, 'ARCHITECTURE.md')), false);
  });

  test('typing animation off writes the file in one go', async () => {
    const log = { ...newLog(), typing: false };
    const { send, until, workspaceDir } = await boot(log, { token: 'code-token' });
    await send({ type: 'ready' });
    await until((s) => s.phase === 'ready', 'ready');
    await send({ type: 'send', text: 'ACC' });
    await until((s) => s.saved['a1:0'], 'saved');
    assert.equal(log.edits.length, 0);
    assert.equal(fs.readFileSync(path.join(workspaceDir, 'PRD.md'), 'utf8'), '# PRD Kasir\n## Tujuan\nKasir cepat.\n');
  });

  test('a 401 signs out and forgets the token', async () => {
    const log = { ...newLog(), unauthorized: true };
    const { vscode, send, until } = await boot(log, { token: 'code-token' });
    await send({ type: 'ready' });
    const state = await until((s) => s.phase === 'signedOut' && s.notice, 'signed out');
    assert.match(state.notice, /Login ulang/);
    assert.equal(vscode._secrets.has('santriCode.token'), false);
  });

  const DELETE_CHAT = 'DELETE /api/code/chats/c1';

  test('deleting a chat asks first, then removes it and closes it when open', async () => {
    const log = newLog();
    const { app, send, until } = await boot(log, { token: 'code-token' });
    await until((s) => s.phase === 'ready' && s.chats.length, 'ready');
    await send({ type: 'openChat', id: 'c1' });
    log.warnChoice = false; // dialog dismissed
    await send({ type: 'deleteChat', id: 'c1' });
    assert.match(log.warn[0], /PRD kasir/);
    assert.ok(!log.api.includes(DELETE_CHAT));
    assert.equal(app.state.chats.length, 1);

    log.warnChoice = 'Hapus';
    await send({ type: 'deleteChat', id: 'c1' });
    assert.ok(log.api.includes(DELETE_CHAT));
    assert.deepEqual(app.state.chats, []);
    assert.equal(app.state.chatId, null);
    assert.equal(app.state.error, null);
  });

  test('deleting a chat the AI is still answering cancels the run first (credits refunded)', async () => {
    const log = { ...newLog(), pendingRun: { status: 'running', idempotency_key: 'k1' } };
    const { send, until } = await boot(log, { token: 'code-token' });
    await until((s) => s.phase === 'ready' && s.chats.length, 'ready');
    await send({ type: 'deleteChat', id: 'c1' });
    const cancel = log.api.indexOf('POST /api/code/chats/c1/runs/k1/cancel');
    assert.ok(cancel >= 0 && cancel < log.api.indexOf(DELETE_CHAT), log.api.join(' | '));
  });

  test('a chat already deleted on the website just disappears; a failed delete keeps it', async () => {
    const log = { ...newLog(), deleteFails: true };
    const { app, send, until } = await boot(log, { token: 'code-token' });
    await until((s) => s.phase === 'ready' && s.chats.length, 'ready');
    await send({ type: 'deleteChat', id: 'c1' });
    assert.equal(app.state.chats.length, 1);
    assert.match(app.state.error, /bermasalah/);

    log.gone = true;
    await send({ type: 'deleteChat', id: 'c1' });
    assert.deepEqual(app.state.chats, []);
    assert.equal(app.state.error, null);
  });

  test('external links: only http(s) reach the browser', async () => {
    const log = newLog();
    const { send } = await boot(log);
    await send({ type: 'openExternal', url: 'javascript:alert(1)' });
    await send({ type: 'openExternal', url: 'file:///C:/Windows' });
    await send({ type: 'openExternal', url: 'https://santriverse.my.id/docs' });
    assert.deepEqual(log.opened, ['https://santriverse.my.id/docs']);
  });

  test('documentsFolder only accepts relative folders inside the workspace', () => {
    const originalLoad = Module._load;
    Module._load = function load(request, ...rest) { return request === 'vscode' ? {} : originalLoad.call(this, request, ...rest); };
    let documentSegments;
    try { ({ documentSegments } = require('../ide-extension/extension.js')); } finally { Module._load = originalLoad; }
    assert.deepEqual(documentSegments(''), []);
    assert.deepEqual(documentSegments(' docs\\plan/ '), ['docs', 'plan']);
    assert.equal(documentSegments('../x'), null);
    assert.equal(documentSegments('C:/x'), null);
    assert.equal(documentSegments('docs/./x'), null);
  });

  test('skills-hub: shared profile, atomic IDE auto-installer, foreign safety, and starter prompt', () => {
    const hubMod = require('../ide-extension/src/skills-hub');
    const devMod = require('../ide-extension/src/device');
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'santri-code-hub-'));
    try {
      const env = { SANTRIHUB_HOME: path.join(root, '.santrihub'), SANTRI_SKILLS_AG_HOME: path.join(root, 'ag') };
      const ws = path.join(root, 'proj');
      fs.mkdirSync(path.join(ws, 'docs'), { recursive: true });
      fs.writeFileSync(path.join(ws, 'PRD.md'), '# PRD\n');
      fs.writeFileSync(path.join(ws, 'docs', 'DESIGN.md'), '# DESIGN\n');

      // Existing foreign MCP server must be preserved and backed up.
      fs.mkdirSync(path.join(root, 'ag'), { recursive: true });
      fs.writeFileSync(path.join(root, 'ag', 'mcp_config.json'), JSON.stringify({ mcpServers: { foreign: { command: 'echo', args: ['hi'] } } }, null, 2));

      const installed = hubMod.installToIde({
        appName: 'Google Antigravity',
        home: root,
        env,
        profile: { mode: 'fast', enabledBundles: ['pesantren-sekolah'] },
        mcpCommand: { command: 'node', args: ['cli.js', 'mcp-gateway'] },
      });
      assert.equal(installed.profile.mode, 'fast');
      assert.ok(installed.profile.enabledBundles.includes('starter'), 'starter is auto-included for appscript');
      assert.ok(installed.profile.enabledBundles.includes('pesantren-sekolah'));
      assert.equal(installed.sync.ready, true);
      assert.equal(installed.sync.pluginInstalled, true);
      assert.equal(installed.sync.pluginLogoInstalled, true);
      assert.equal(installed.mcpChanged, true);
      const pManifest = JSON.parse(fs.readFileSync(path.join(root, 'ag', 'plugins', 'santriverse', 'plugin.json'), 'utf8'));
      assert.equal(pManifest.logo, 'assets/logo.png');
      assert.equal(fs.existsSync(path.join(root, 'ag', 'plugins', 'santriverse', 'assets', 'logo.png')), true);
      assert.equal(fs.existsSync(path.join(root, 'ag', 'plugins', 'santriverse', 'skills', 'santri-gas-cepat', 'SKILL.md')), true);
      assert.equal(fs.existsSync(path.join(root, 'ag', 'plugins', 'santriverse', 'skills', 'santri-pro', 'SKILL.md')), true);

      const mcpCfg = JSON.parse(fs.readFileSync(path.join(root, 'ag', 'mcp_config.json'), 'utf8'));
      assert.ok(mcpCfg.mcpServers.foreign, 'foreign MCP server preserved');
      assert.deepEqual(mcpCfg.mcpServers.santrihub, { command: 'node', args: ['cli.js', 'mcp-gateway'] });
      assert.ok(fs.readdirSync(path.join(root, 'ag')).some((f) => f.startsWith('mcp_config.json.bak-')), 'backup created');

      const docs = hubMod.detectWorkspaceDocs(ws);
      assert.deepEqual(docs, ['PRD.md', 'docs/DESIGN.md']);
      const prompt = hubMod.buildStarterPrompt({ profile: installed.profile, workspaceDocs: docs });
      assert.match(prompt, /Mode Cepat/);
      assert.match(prompt, /PRD\.md/);

      // Foreign non-Santriverse plugin directory must never be overwritten.
      const foreignRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'santri-code-foreign-'));
      try {
        const fEnv = { SANTRIHUB_HOME: path.join(foreignRoot, '.santrihub'), SANTRI_SKILLS_AG_HOME: path.join(foreignRoot, 'ag') };
        fs.mkdirSync(path.join(foreignRoot, 'ag', 'plugins', 'santriverse'), { recursive: true });
        fs.writeFileSync(path.join(foreignRoot, 'ag', 'plugins', 'santriverse', 'plugin.json'), '{"name":"custom"}');
        assert.throws(() => hubMod.installToIde({ appName: 'Antigravity', home: foreignRoot, env: fEnv, profile: { mode: 'pro' } }), /bukan milik Santriverse/);
      } finally { fs.rmSync(foreignRoot, { recursive: true, force: true }); }

      // Device identity & quota normalization.
      const d1 = devMod.getDeviceInfo({ hostname: 'laptop-santri', platform: 'win32', arch: 'x64', home: root });
      const d2 = devMod.getDeviceInfo({ hostname: 'laptop-santri', platform: 'win32', arch: 'x64', home: root });
      assert.equal(d1.id, d2.id);
      const qFallback = devMod.normalizeDeviceQuota(null, d1);
      assert.equal(qFallback.used, 1);
      assert.equal(qFallback.limit, 2);
      const qServer = devMod.normalizeDeviceQuota({ used: 1, limit: 3, devices: [{ id: d1.id, name: d1.name, os: d1.os }] }, d1);
      assert.equal(qServer.limit, 3);
      assert.equal(qServer.synced, true);
      assert.equal(qServer.currentRegistered, true);
    } finally { fs.rmSync(root, { recursive: true, force: true }); }
  });

  test('prereqs gate: blocks install when Node.js/SantriHub missing; unlocks once either is ready', () => {
    const { detectPrereqs } = require('../ide-extension/src/prereqs');

    const missing = detectPrereqs({
      platform: 'win32',
      run: (bin) => (bin === 'winget' ? 'v1.9.0' : null),
      exists: () => false,
    });
    assert.equal(missing.runtimeReady, false);
    assert.equal(missing.runtimeMode, 'missing');
    assert.match(missing.items.find((i) => i.id === 'nodejs').installCmd, /winget install --id OpenJS\.NodeJS\.LTS/);

    const oldNode = detectPrereqs({
      platform: 'win32',
      run: (bin) => (bin === 'node' ? 'v16.20.0' : bin === 'npx' ? '8.19.0' : null),
      exists: () => false,
    });
    assert.equal(oldNode.runtimeReady, false);

    const nodeReady = detectPrereqs({
      platform: 'win32',
      run: (bin) => (bin === 'node' ? 'v22.12.0' : bin === 'npx' ? '10.9.0' : bin === 'git' ? 'git version 2.47.0' : null),
      exists: () => false,
    });
    assert.equal(nodeReady.runtimeReady, true);
    assert.equal(nodeReady.runtimeMode, 'npx');
    assert.equal(nodeReady.items.find((i) => i.id === 'git').ok, true);

    const appReady = detectPrereqs({
      platform: 'win32',
      run: () => null,
      exists: () => true,
    });
    assert.equal(appReady.runtimeReady, true);
    assert.equal(appReady.runtimeMode, 'santrihub-app');
  });

  test('catalog-sync: live fetches both official GitHub repos and surfaces new skills automatically', async () => {
    const { syncCatalogFromGithub, REPOS } = require('../ide-extension/src/catalog-sync');
    const seenUrls = [];
    const fakeFetch = async (url) => {
      seenUrls.push(url);
      if (url === REPOS.appscript.indexUrl) {
        return jsonResponse(200, {
          version: '1.5.0',
          bundles: {
            starter: { title: 'Starter Core', description: 'Inti', skills: ['apps-script-builder', 'apps-script-prd'] },
            'pesantren-sekolah': { title: 'Pesantren', description: 'SPP', skills: ['apps-script-payments-billing'] },
          },
          skills: [
            { id: 'apps-script-builder' },
            { id: 'apps-script-prd' },
            { id: 'apps-script-payments-billing' },
            { id: 'apps-script-new-skill-31' },
          ],
        });
      }
      if (url === REPOS.monorepo.apiUrl) {
        return jsonResponse(200, [
          { name: 'santriverse-builder', type: 'dir' },
          { name: 'santriverse-ui-ux', type: 'dir' },
          { name: 'santriverse-security-reliability', type: 'dir' },
          { name: 'santriverse-new-skill-7', type: 'dir' },
          { name: 'README.md', type: 'file' },
        ]);
      }
      return jsonResponse(404, {});
    };

    const live = await syncCatalogFromGithub({ fetchImpl: fakeFetch, env: { SANTRI_SKILLS_CACHE: path.join(os.tmpdir(), 'nonexistent-sv-cache') } });
    assert.equal(live.meta.source, 'github');
    assert.equal(live.meta.appscriptVersion, '1.5.0');
    assert.equal(live.meta.appscriptCount, 4);
    assert.equal(live.meta.monorepoCount, 4);
    assert.ok(live.bundles.some((b) => b.id === 'appscript-extra' && b.skills.includes('apps-script-new-skill-31')));
    assert.ok(live.bundles.some((b) => b.id === 'monorepo-core' && b.skills.includes('santriverse-new-skill-7')));
    assert.equal(seenUrls.length, 2);

    // Offline gracefully falls back to bundled defaults without throwing.
    const offline = await syncCatalogFromGithub({
      fetchImpl: async () => { throw new Error('offline'); },
      env: { SANTRI_SKILLS_CACHE: path.join(os.tmpdir(), 'nonexistent-sv-cache') },
    });
    assert.equal(offline.meta.source, 'bundled');
    assert.ok(offline.bundles.length >= 7);
  });
});
