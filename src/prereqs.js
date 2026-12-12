'use strict';
// Kebutuhan komputer untuk vibe coding, per jalur proyek: detect what is missing and install it.
// Shared by `npx santriverse-skills` (bin/cli.js) and SantriHub (/api/prereqs).
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { resolveCommand } = require('./runtime-status');

const JALUR = ['appscript', 'monorepo'];
// cmd: executable looked up on PATH. winget/npm: how to install it. check: a non-PATH test. manual: what the member does.
const TOOLS = [
  { id: 'git', name: 'Git', jalur: 'semua', cmd: 'git', winget: 'Git.Git', url: 'https://git-scm.com/downloads' },
  { id: 'node', name: 'Node.js LTS (npm, npx)', jalur: 'semua', cmd: 'node', winget: 'OpenJS.NodeJS.LTS', url: 'https://nodejs.org/' },
  { id: 'git-identity', name: 'Nama & email Git', jalur: 'semua', needs: 'git', check: (home) => /\[user\][^[]*\bname\s*=/.test(read(path.join(home, '.gitconfig'))), manual: 'git config --global user.name "Nama Anda" lalu git config --global user.email "email@anda"' },
  { id: 'clasp', name: 'clasp (Apps Script CLI)', jalur: 'appscript', cmd: 'clasp', needs: 'node', npm: '@google/clasp', url: 'https://github.com/google/clasp' },
  { id: 'clasp-login', name: 'Login clasp ke akun Google', jalur: 'appscript', needs: 'clasp', check: (home) => fs.existsSync(path.join(home, '.clasprc.json')), manual: 'clasp login, lalu nyalakan Apps Script API di https://script.google.com/home/usersettings' },
  { id: 'pnpm', name: 'pnpm', jalur: 'monorepo', cmd: 'pnpm', needs: 'node', npm: 'pnpm', url: 'https://pnpm.io/installation' },
  { id: 'gh', name: 'GitHub CLI', jalur: 'monorepo', cmd: 'gh', winget: 'GitHub.cli', url: 'https://cli.github.com/' },
  { id: 'vercel', name: 'Vercel CLI', jalur: 'monorepo', cmd: 'vercel', needs: 'node', npm: 'vercel', url: 'https://vercel.com/docs/cli' },
  // Docker is a 2 GB+ download that needs admin, WSL2 and a restart: detected, never auto-installed.
  { id: 'docker', name: 'Docker Desktop (Supabase lokal)', jalur: 'monorepo', cmd: 'docker', optional: true, url: 'https://www.docker.com/products/docker-desktop/' },
];

// winget (and other Store apps) are app execution aliases: stat() fails on them, lstat() sees the link.
const onPath = (cmd, PATH) => Boolean(resolveCommand(cmd, { PATH }) || (process.platform === 'win32'
  && PATH.split(';').some((d) => { try { return path.isAbsolute(d) && fs.lstatSync(path.join(d, cmd + '.exe')).isSymbolicLink(); } catch { return false; } })));

function read(file) { try { return fs.readFileSync(file, 'utf8'); } catch { return ''; } }

// A process keeps the PATH it started with; read the registry so tools installed a moment ago are seen.
function freshPath(env = process.env) {
  const key = Object.keys(env).find((k) => k.toLowerCase() === 'path') || 'PATH';
  if (process.platform !== 'win32') return env[key] || '';
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
    "[Environment]::GetEnvironmentVariable('Path','Machine')+';'+[Environment]::GetEnvironmentVariable('Path','User')"], { encoding: 'utf8', windowsHide: true, timeout: 15000 });
  return [r.status === 0 ? r.stdout.trim() : '', env[key] || ''].filter(Boolean).join(';');
}

const forJalur = (jalur) => TOOLS.filter((t) => t.jalur === 'semua' || t.jalur === jalur);

/** Status of every tool a jalur needs: [{id, name, ok, optional, how}] where how is winget|npm|manual. */
function detect(jalur, { home = os.homedir(), env = process.env, PATH = freshPath(env) } = {}) {
  if (jalur != null && !JALUR.includes(jalur)) throw new Error(`Jalur tidak dikenal: ${jalur}`);
  const ok = new Map();
  return forJalur(jalur).map((t) => {
    const found = t.check ? t.check(home) : onPath(t.cmd, PATH);
    ok.set(t.id, found);
    const how = t.optional || t.manual ? 'manual' : t.npm ? 'npm' : process.platform === 'win32' && onPath('winget', PATH) ? 'winget' : 'manual';
    return { id: t.id, name: t.name, jalur: t.jalur, ok: found, optional: Boolean(t.optional), needs: t.needs || null, how, hint: t.manual || t.url };
  });
}

function run(cmd, args, PATH) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { env: { ...process.env, PATH, Path: PATH }, shell: process.platform === 'win32', windowsHide: true });
    let out = '';
    child.stdout?.on('data', (d) => { out = (out + d).slice(-2000); });
    child.stderr?.on('data', (d) => { out = (out + d).slice(-2000); });
    child.on('error', (e) => resolve({ ok: false, out: e.message }));
    child.on('close', (code) => resolve({ ok: code === 0, out }));
  });
}

/** Install one tool by id. Only ids from TOOLS are accepted; the commands are fixed here, never built from input. */
async function install(id, { env = process.env } = {}) {
  const t = TOOLS.find((x) => x.id === id);
  if (!t) throw new Error(`Alat tidak dikenal: ${id}`);
  const PATH = freshPath(env);
  if (t.optional || t.manual) return { id, ok: false, manual: t.manual || t.url };
  if (t.npm) {
    if (!resolveCommand('npm', { PATH })) return { id, ok: false, error: 'Node.js belum terpasang. Pasang Node.js dulu.' };
    const r = await run('npm', ['install', '-g', t.npm], PATH);
    return { id, ok: r.ok, error: r.ok ? undefined : r.out.trim().split('\n').pop() };
  }
  if (process.platform !== 'win32' || !onPath('winget', PATH)) return { id, ok: false, manual: t.url };
  const r = await run('winget', ['install', '--id', t.winget, '-e', '--silent', '--disable-interactivity', '--accept-package-agreements', '--accept-source-agreements'], PATH);
  // winget exits non-zero when the package is already there; trust the PATH instead.
  const ok = r.ok || onPath(t.cmd, freshPath(env));
  return { id, ok, error: ok ? undefined : r.out.trim().split('\n').pop() };
}

/** Missing tools that install without the member. TOOLS lists each tool after the one it needs (node before clasp). */
const installable = (status) => status.filter((s) => !s.ok && s.how !== 'manual' && !s.optional);

module.exports = { JALUR, TOOLS, detect, install, installable, freshPath };
