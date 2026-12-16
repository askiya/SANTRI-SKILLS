'use strict';
// Detects local installation prerequisites required before activating `npx santriverse-skills mcp-gateway`
// (or SantriHub bundled runtime) from Santri Code. Zero shell injection, no vscode import.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const OFFICIAL_URLS = {
  nodejs: 'https://nodejs.org/en/download',
  santrihub: 'https://github.com/askiya/SANTRI-SKILLS/releases/latest/download/SantriHub-Setup.exe',
  git: 'https://git-scm.com/downloads',
};

const SAFE_INSTALL_COMMANDS = {
  win32: {
    nodejs: 'winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements',
    git: 'winget install --id Git.Git -e --accept-source-agreements --accept-package-agreements',
  },
  darwin: {
    nodejs: 'brew install node',
    git: 'brew install git',
  },
};

function defaultRun(bin, args, platform) {
  try {
    const cmd = platform === 'win32' && bin === 'npx' ? 'npx.cmd' : bin;
    const out = execFileSync(cmd, args, {
      encoding: 'utf8',
      timeout: 3500,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return String(out || '').trim();
  } catch {
    return null;
  }
}

function parseNodeMajor(raw) {
  const m = /v?(\d+)\.(\d+)/.exec(String(raw || ''));
  return m ? { major: Number(m[1]), version: `v${m[1]}.${m[2]}` } : null;
}

function parseGitVersion(raw) {
  const m = /git version\s+([0-9.]+)/i.exec(String(raw || ''));
  return m ? `v${m[1]}` : (raw ? raw.slice(0, 24) : null);
}

/**
 * Checks whether the machine can run MCP `santrihub` (via SantriHub bundled runtime OR Node.js >= 18 + npx)
 * plus optional tools (Git) and returns structured status & safe install actions.
 */
function detectPrereqs({
  platform = process.platform,
  env = process.env,
  home = os.homedir(),
  run = (bin, args) => defaultRun(bin, args, platform),
  exists = (p) => fs.existsSync(p),
} = {}) {
  const localApp = env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
  const shNode = path.join(localApp, 'Programs', 'SantriHub', 'runtime', 'node.exe');
  const shCli = path.join(localApp, 'Programs', 'SantriHub', 'app', 'bin', 'cli.js');
  const hasSantriHubApp = platform === 'win32' && exists(shNode) && exists(shCli);

  const nodeRaw = run('node', ['--version']);
  const nodeParsed = parseNodeMajor(nodeRaw);
  const nodeOk = Boolean(nodeParsed && nodeParsed.major >= 18);

  const npxRaw = nodeOk ? run('npx', ['--version']) : null;
  const npxOk = Boolean(npxRaw && /^\d+\.\d+/.test(npxRaw.trim()));

  const gitRaw = run('git', ['--version']);
  const gitOk = Boolean(gitRaw);

  const canAutoInstall = platform === 'win32'
    ? Boolean(run('winget', ['--version']))
    : platform === 'darwin'
      ? Boolean(run('brew', ['--version']))
      : false;

  const runtimeReady = hasSantriHubApp || (nodeOk && npxOk);
  const runtimeMode = hasSantriHubApp ? 'santrihub-app' : (nodeOk && npxOk ? 'npx' : 'missing');

  const items = [
    {
      id: 'nodejs',
      name: 'Node.js 18+ & npx',
      required: !hasSantriHubApp,
      ok: nodeOk && npxOk,
      version: nodeParsed ? `${nodeParsed.version}${npxOk ? ` · npx ${npxRaw.trim().slice(0, 12)}` : ' (npx tidak ditemukan)'}` : null,
      detail: nodeOk && npxOk
        ? 'Siap menjalankan npx santriverse-skills untuk MCP & auto-sync GitHub.'
        : hasSantriHubApp
          ? 'Opsional karena runtime bawaan SantriHub sudah terpasang.'
          : nodeParsed && nodeParsed.major < 18
            ? `Versi ${nodeParsed.version} terlalu lama; butuh Node.js 18 LTS atau lebih baru.`
            : 'Wajib agar tombol Pasang Skill & MCP (npx santriverse-skills) bisa aktif.',
      installCmd: canAutoInstall ? (SAFE_INSTALL_COMMANDS[platform]?.nodejs || null) : null,
      downloadUrl: OFFICIAL_URLS.nodejs,
    },
    {
      id: 'santrihub',
      name: 'Runtime SantriHub Desktop',
      required: false,
      ok: hasSantriHubApp,
      version: hasSantriHubApp ? 'Terpasang (Node bawaan)' : null,
      detail: hasSantriHubApp
        ? 'Terdeteksi! MCP santrihub langsung memakai Node.js resmi milik SantriHub.'
        : 'Alternatif untuk pemula Windows: unduh SantriHub-Setup.exe (tanpa install Node.js manual).',
      installCmd: null,
      downloadUrl: OFFICIAL_URLS.santrihub,
    },
    {
      id: 'git',
      name: 'Git (Opsional)',
      required: false,
      ok: gitOk,
      version: gitOk ? parseGitVersion(gitRaw) : null,
      detail: gitOk
        ? 'Siap untuk proyek Monorepo & version control.'
        : 'Opsional untuk Apps Script; disarankan bila membangun proyek Monorepo.',
      installCmd: canAutoInstall ? (SAFE_INSTALL_COMMANDS[platform]?.git || null) : null,
      downloadUrl: OFFICIAL_URLS.git,
    },
  ];

  return {
    checkedAt: new Date().toISOString(),
    platform,
    runtimeReady,
    runtimeMode,
    canAutoInstall,
    items,
  };
}

function getSafeInstallCommand(id, platform = process.platform) {
  return SAFE_INSTALL_COMMANDS[platform]?.[id] || null;
}

module.exports = {
  OFFICIAL_URLS,
  SAFE_INSTALL_COMMANDS,
  detectPrereqs,
  getSafeInstallCommand,
  parseNodeMajor,
};
