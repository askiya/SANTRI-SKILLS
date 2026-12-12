'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { detect, installable, install } = require('../src/prereqs');

test('detect: per jalur, from PATH and home files; installable keeps node before npm tools and skips manual/optional', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'prereqs-'));
  try {
    const bin = path.join(root, 'bin'), home = path.join(root, 'home');
    fs.mkdirSync(bin); fs.mkdirSync(home);
    const ext = process.platform === 'win32' ? '.cmd' : '';
    for (const n of ['git', 'winget']) fs.writeFileSync(path.join(bin, n + ext), '', { mode: 0o755 });
    fs.writeFileSync(path.join(home, '.gitconfig'), '[user]\n\tname = Santri\n');
    const s = detect('monorepo', { home, PATH: bin });
    const by = Object.fromEntries(s.map((t) => [t.id, t]));
    assert.deepEqual(s.map((t) => t.id), ['git', 'node', 'git-identity', 'pnpm', 'gh', 'vercel', 'docker']);
    assert.equal(by.git.ok, true); assert.equal(by['git-identity'].ok, true); assert.equal(by.node.ok, false);
    assert.equal(by.docker.optional, true);
    const todo = installable(s).map((t) => t.id);
    assert.ok(todo.indexOf('node') < todo.indexOf('pnpm'), 'node first');
    assert.ok(!todo.includes('docker') && !todo.includes('git'));
    assert.deepEqual(detect(null, { home, PATH: bin }).map((t) => t.id), ['git', 'node', 'git-identity'], 'no jalur: only what every jalur needs');
    assert.throws(() => detect('windows', { home, PATH: bin }), /Jalur tidak dikenal/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('install refuses ids outside the fixed list', async () => {
  await assert.rejects(install('calc.exe'), /Alat tidak dikenal/);
});
