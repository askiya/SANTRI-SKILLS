#!/usr/bin/env node
'use strict';

const readline = require('node:readline/promises');
const process = require('node:process');
const pkg = require('../package.json');
const { banner, c } = require('../src/banner');
const { REGISTRY, loadCatalog } = require('../src/sources');
const {
  skillTargets,
  mcpConfigPath,
  installSkills,
  uninstallSkills,
  addMcpServer,
  removeMcpServer,
} = require('../src/install');

// Flags that take a value also accept the space form: --port 5181 as well as --port=5181.
const VALUE_FLAGS = new Set(['port']);

function parse(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) positional.push(arg);
    else {
      const [key, ...rest] = arg.slice(2).split('=');
      if (rest.length) flags[key] = rest.join('=');
      else if (VALUE_FLAGS.has(key) && argv[i + 1] !== undefined && !argv[i + 1].startsWith('--')) flags[key] = argv[++i];
      else flags[key] = true;
    }
  }
  return { command: positional[0] || 'install', flags };
}

const help = () => `
Penggunaan:
  npx santriverse-skills               Install semua skill (sama dengan install)
  npx santriverse-skills install       Install Agent Skills ke Antigravity
  npx santriverse-skills update        Download dan pasang versi terbaru
  npx santriverse-skills list          Daftar skill dari semua repo
  npx santriverse-skills mcp-install   Daftarkan MCP server ke Antigravity
  npx santriverse-skills mcp-serve     Jalankan MCP stdio server
  npx santriverse-skills mcp-gateway   Jalankan SantriHub MCP Gateway (MCP pilihan di SantriHub)
  npx santriverse-skills uninstall     Hapus instalasi milik Santri Skills
  npx santriverse-skills dashboard     Buka dashboard localhost (pilih skill/MCP via browser)
  npx santriverse-skills app           Buka SantriHub (Windows: jendela aplikasi; macOS/Linux: browser)

Opsi:
  --scope=project|global               Target instalasi (default: tanya)
  --sources=appscript,monorepo         Pilih sumber (default: semua)
  --jalur=appscript|monorepo|lewati    Alat komputer yang dicek & dipasang (default: tebak dari folder, lalu tanya)
  --yes                                Non-interaktif; default project
  --force                              Timpa folder skill yang sudah ada
  --help, --version
`;

async function chooseScope(flags) {
  if (flags.scope) {
    if (!['project', 'global'].includes(flags.scope)) throw new Error('--scope harus project atau global');
    return flags.scope;
  }
  if (flags.yes) return 'project';
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = (await rl.question('  Target instalasi? [1] project  [2] global  (default 1): ')).trim();
  rl.close();
  return answer === '2' || answer.toLowerCase() === 'global' ? 'global' : 'project';
}

function sourceIds(flags) {
  return flags.sources ? String(flags.sources).split(',').map((x) => x.trim()).filter(Boolean) : undefined;
}

async function showList(flags) {
  console.log(c.dim('  Mengambil katalog terbaru...'));
  const groups = await loadCatalog(sourceIds(flags), { refresh: Boolean(flags.refresh) });
  let count = 0;
  for (const group of groups) {
    console.log(`\n  ${c.bold(group.source.label)} ${c.dim(`(${group.source.repo})`)}`);
    for (const skill of group.skills) {
      count++;
      console.log(`  ${c.gold('◆')} ${skill.id}${skill.description ? c.dim(` — ${skill.description.slice(0, 100)}`) : ''}`);
    }
  }
  console.log(`\n  ${c.green('✓')} ${count} skill ditemukan.\n`);
  return groups;
}

async function runInstall(flags, update = false) {
  const scope = await chooseScope(flags);
  const jalur = update ? 'lewati' : await chooseJalur(flags);
  console.log(c.dim(`  Download ${update ? 'update' : 'skills'} dari GitHub...`));
  const groups = await loadCatalog(sourceIds(flags), { refresh: true });
  const skills = groups.flatMap((g) => g.skills);
  const targets = skillTargets(scope);
  const result = installSkills(skills, targets, { force: Boolean(flags.force) });
  console.log(`\n  ${c.green('✓')} ${result.installed.length} salinan skill terpasang (${skills.length} skill × ${targets.length} target).`);
  for (const target of targets) console.log(`    ${c.dim(target)}`);
  for (const item of result.skipped) console.log(`  ${c.orange('!')} Lewati ${item.id}: ${item.reason}`);
  console.log(`\n  ${c.bold('Reload Antigravity, lalu buka Skills untuk memverifikasi.')}\n`);
  await runPrereqs(jalur);
}

// Jalur from --jalur, else the project folder's signals, else ask. null = only what every jalur needs.
async function chooseJalur(flags) {
  const { JALUR } = require('../src/prereqs');
  if (flags.jalur === 'lewati') return 'lewati';
  if (flags.jalur !== undefined) {
    if (!JALUR.includes(flags.jalur)) throw new Error('--jalur harus appscript, monorepo, atau lewati');
    return flags.jalur;
  }
  const guess = require('../src/hub').detectProject(process.cwd()).paket[0];
  if (guess || flags.yes) return guess || null;
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = (await rl.question('  Jalur proyek? [1] Apps Script  [2] Monorepo  [3] lewati cek alat  (default 1): ')).trim();
  rl.close();
  return answer === '3' ? 'lewati' : answer === '2' ? 'monorepo' : 'appscript';
}

async function runPrereqs(jalur) {
  if (jalur === 'lewati') return;
  const { detect, install, installable } = require('../src/prereqs');
  console.log(c.bold(`  Kebutuhan komputer${jalur ? ` (jalur ${jalur})` : ''}:`));
  const status = detect(jalur);
  for (const t of status) console.log(`  ${t.ok ? c.green('✓') : t.optional ? c.dim('○') : c.red('✗')} ${t.name}`);
  for (const t of installable(status)) {
    console.log(c.dim(`  Memasang ${t.name}…`));
    const r = await install(t.id);
    console.log(r.ok ? `  ${c.green('✓')} ${t.name} terpasang.` : `  ${c.orange('!')} ${t.name}: ${r.error || `pasang manual: ${r.manual}`}`);
  }
  for (const t of status.filter((x) => !x.ok && (x.how === 'manual' || x.optional))) console.log(`  ${c.orange('→')} ${t.name}${t.optional ? ' (opsional)' : ''}: ${t.hint}`);
  console.log(`\n  ${c.dim('Alat baru terbaca setelah terminal & AI agent dibuka ulang.')}\n`);
}

async function runMcpInstall(flags) {
  const scope = await chooseScope(flags);
  // Prime cache so the MCP server works immediately/offline.
  await loadCatalog(sourceIds(flags), { refresh: true });
  const file = mcpConfigPath(scope);
  addMcpServer(file);
  console.log(`  ${c.green('✓')} MCP server '${c.bold('santri-skills')}' terdaftar.`);
  console.log(`    ${c.dim(file)}`);
  console.log(`  ${c.bold('Reload Antigravity, lalu cek MCP Servers.')}\n`);
}

async function runUninstall(flags) {
  const scope = await chooseScope(flags);
  const targets = skillTargets(scope);
  const removed = uninstallSkills(targets);
  const config = mcpConfigPath(scope);
  const mcpRemoved = removeMcpServer(config);
  console.log(`  ${c.green('✓')} ${removed.length} folder skill dihapus${mcpRemoved ? ', konfigurasi MCP dihapus' : ''}.`);
  console.log(`  Backup konfigurasi MCP (jika diubah): ${c.dim(`${config}.bak`)}\n`);
}

async function main() {
  const { command, flags } = parse(process.argv.slice(2));
  if (flags.version || command === 'version') return console.log(pkg.version);
  if (command === 'mcp-serve') return require('../src/mcp-server').serve(); // stdout must stay JSON-only
  if (command === 'mcp-gateway') return require('../src/mcp-gateway').serve(); // ditto
  if (command === 'app') {
    // Windows: app window (Edge/Chrome/Brave). macOS/Linux: dashboard in the default browser.
    if (process.platform === 'win32') return require('../src/desktop-host').startDesktop({ version: pkg.version });
    return require('../src/browser-app').startBrowserApp({ version: pkg.version });
  }

  console.log(banner(pkg.version));
  if (flags.help || command === 'help') return console.log(help());
  if (command === 'list') return showList(flags);
  if (command === 'install') return runInstall(flags, false);
  if (command === 'update') return runInstall(flags, true);
  if (command === 'mcp-install') return runMcpInstall(flags);
  if (command === 'uninstall') return runUninstall(flags);
  if (command === 'dashboard') {
    const { createDashboardServer } = require('../src/dashboard');
    const server = createDashboardServer({ cwd: process.cwd() });
    const port = flags.port === undefined ? 4173 : Number(flags.port);
    if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('--port harus angka 1024-65535, mis. --port 5181.');
    server.listen(port, '127.0.0.1', () => {
      console.log(`  ${c.green('✓')} Dashboard aktif: ${c.bold(`http://127.0.0.1:${port}`)}`);
      console.log(`  ${c.dim('Tekan Ctrl+C untuk berhenti.')}\n`);
    });
    return;
  }
  throw new Error(`Perintah tidak dikenal: ${command}\n${help()}`);
}

main().catch((err) => {
  console.error(`\n  ${c.red('✗')} ${err.message}\n`);
  // The installed Windows app has no visible console: say it in a message box too.
  if (process.platform === 'win32' && process.argv[2] === 'app') require('../src/desktop-host').alertStartupFailure(err);
  process.exitCode = 1;
});
