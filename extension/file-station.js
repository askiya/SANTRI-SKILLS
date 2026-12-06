// extension/file-station.js — Drop ZIP File Station for Google Apps Script setup.
// Parses an uploaded project ZIP in memory using readZip() from zip.js, extracts
// appsscript.json and *.gs files in optimal paste order, and provides 1-click copy helpers.
'use strict';

const STATION_MAX_TEXT_BYTES = 2 * 1024 * 1024; // 2 MB per file sanity cap
const STATION_PRIORITY_GS = ['config.gs', 'kode.gs', 'code.gs', 'core.gs'];

function fileBasename(p) {
  const idx = p.lastIndexOf('/');
  return idx >= 0 ? p.slice(idx + 1) : p;
}

function stationSortWeight(entry) {
  const base = entry.baseName.toLowerCase();
  if (base === 'appsscript.json') return 0;
  const prio = STATION_PRIORITY_GS.indexOf(base);
  if (prio >= 0) return 1 + prio;
  if (base.endsWith('.gs')) return 100;
  if (base.endsWith('.html')) return 200;
  return 300;
}

function isLikelyBinary(bytes) {
  const limit = Math.min(bytes.length, 4096);
  for (let i = 0; i < limit; i++) {
    if (bytes[i] === 0) return true;
  }
  return false;
}

/**
 * Strip `.gs` extension for Google Apps Script's "+" -> "Script" name dialog,
 * because Apps Script automatically appends `.gs`!
 */
function appsScriptCopyName(fileName) {
  return String(fileName || '').replace(/\.gs$/i, '');
}

/**
 * Build a File Station state object from raw ZIP entries [{ path, bytes }].
 * Uses cleanPath() to reject path traversal (`..`).
 */
function buildFileStationFromEntries(entries, cleanPathFn) {
  const sanitize = typeof cleanPathFn === 'function'
    ? cleanPathFn
    : (typeof cleanPath === 'function' ? cleanPath : (p => {
        const parts = String(p).replace(/\\/g, '/').replace(/^\.\//, '').split('/');
        if (parts[0] === '' || parts.some(x => x === '..' || x === '.')) throw new Error(`Path tidak aman di ZIP: ${p}`);
        return parts.join('/');
      }));

  const decoder = new TextDecoder('utf-8');
  const gasFiles = [];
  const frontendFiles = [];
  let hasConfigJs = false;
  let skippedBinary = 0;

  for (const raw of entries || []) {
    const safePath = sanitize(raw.path);
    if (/(^|\/)(__MACOSX|\.git|node_modules)(\/|$)|(^|\/)(\.DS_Store|Thumbs\.db)$/i.test(safePath)) continue;
    const baseName = fileBasename(safePath);
    const lower = baseName.toLowerCase();
    const isGasTarget = lower === 'appsscript.json' || lower.endsWith('.gs');
    const isHtmlTarget = lower.endsWith('.html') && /(^|\/)(gas|backend|apps-script|server)\//i.test(safePath);

    if (lower === 'config.js' || lower === 'config.example.js') {
      hasConfigJs = true;
    }

    if (isGasTarget || isHtmlTarget) {
      if (raw.bytes.length > STATION_MAX_TEXT_BYTES || isLikelyBinary(raw.bytes)) {
        skippedBinary++;
        continue;
      }
      const content = decoder.decode(raw.bytes);
      const special = lower === 'appsscript.json';
      gasFiles.push({
        id: safePath,
        path: safePath,
        baseName,
        copyName: special ? 'appsscript.json' : appsScriptCopyName(baseName),
        special,
        note: special
          ? 'Timpa isi appsscript.json yang sudah ada di Apps Script (jangan klik tanda +).'
          : 'Klik tanda + → Skrip → tempel nama file → tempel isi → Ctrl+S.',
        lines: content.split(/\r?\n/).length,
        size: raw.bytes.length,
        content,
      });
    } else if (/\.(html|css|js|json|webmanifest)$/i.test(lower)) {
      frontendFiles.push(safePath);
    }
  }

  gasFiles.sort((a, b) => {
    const wa = stationSortWeight(a);
    const wb = stationSortWeight(b);
    if (wa !== wb) return wa - wb;
    return a.baseName.localeCompare(b.baseName);
  });

  if (!gasFiles.length) {
    throw new Error('ZIP tidak berisi file appsscript.json atau *.gs. Pastikan memilih ZIP proyek Apps Script yang benar.');
  }

  return {
    files: gasFiles,
    frontendCount: frontendFiles.length,
    hasConfigJs,
    skippedBinary,
  };
}

/**
 * Parse a dropped/selected ZIP ArrayBuffer into a ready-to-use File Station payload.
 */
async function parseProjectZip(buffer, readZipFn, cleanPathFn) {
  const reader = typeof readZipFn === 'function'
    ? readZipFn
    : (typeof readZip === 'function' ? readZip : null);
  if (!reader) throw new Error('Pembaca ZIP belum dimuat.');
  const entries = await reader(buffer);
  return buildFileStationFromEntries(entries, cleanPathFn);
}

/**
 * Find next unfinished file index (wraps or returns -1 if all done).
 */
function nextPendingFileIndex(files, doneMap = {}, fromIndex = 0) {
  if (!Array.isArray(files) || !files.length) return -1;
  for (let i = Math.max(0, fromIndex); i < files.length; i++) {
    if (!doneMap[files[i].id]) return i;
  }
  for (let i = 0; i < Math.min(fromIndex, files.length); i++) {
    if (!doneMap[files[i].id]) return i;
  }
  return -1;
}

if (typeof module !== 'undefined') {
  module.exports = {
    appsScriptCopyName,
    buildFileStationFromEntries,
    parseProjectZip,
    nextPendingFileIndex,
  };
}
