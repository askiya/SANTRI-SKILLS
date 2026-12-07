// extension/qr.js — Pembuat kode QR kecil (mode byte, koreksi M, versi 1–10) untuk membuka aplikasi di HP.
'use strict';

const QR_EC_PER_BLOCK = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
const QR_BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
const QR_TOTAL = [0, 26, 44, 70, 100, 134, 172, 196, 242, 292, 346];
const QR_ALIGN = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

const QR_EXP = [];
const QR_LOG = [];
for (let i = 0, x = 1; i < 255; i++) {
  QR_EXP[i] = x;
  QR_LOG[x] = i;
  x = (x << 1) ^ (x & 128 ? 0x11d : 0);
}
const qrMul = (a, b) => (a && b ? QR_EXP[(QR_LOG[a] + QR_LOG[b]) % 255] : 0);

function qrEcc(data, degree) {
  let gen = [1];
  for (let i = 0; i < degree; i++) {
    const next = Array(gen.length + 1).fill(0);
    gen.forEach((c, j) => { next[j] ^= c; next[j + 1] ^= qrMul(c, QR_EXP[i]); });
    gen = next;
  }
  const rem = Array(degree).fill(0);
  for (const b of data) {
    const f = b ^ rem.shift();
    rem.push(0);
    for (let i = 0; i < degree; i++) rem[i] ^= qrMul(gen[i + 1], f);
  }
  return rem;
}

function qrCodewords(bytes, ver) {
  const ec = QR_EC_PER_BLOCK[ver];
  const n = QR_BLOCKS[ver];
  const capacity = QR_TOTAL[ver] - ec * n;
  const bits = [];
  const put = (v, len) => { for (let i = len - 1; i >= 0; i--) bits.push((v >> i) & 1); };
  put(4, 4);
  put(bytes.length, ver < 10 ? 8 : 16);
  bytes.forEach(b => put(b, 8));
  put(0, Math.min(4, capacity * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let pad = 0xec; data.length < capacity; pad ^= 0xec ^ 0x11) data.push(pad);

  const short = n - (capacity % n);
  const size = Math.floor(capacity / n);
  const blocks = [];
  for (let i = 0, at = 0; i < n; i++) {
    const len = size + (i < short ? 0 : 1);
    blocks.push(data.slice(at, at + len));
    at += len;
  }
  const eccs = blocks.map(b => qrEcc(b, ec));
  const out = [];
  for (let i = 0; i <= size; i++) blocks.forEach(b => { if (i < b.length) out.push(b[i]); });
  for (let i = 0; i < ec; i++) eccs.forEach(e => out.push(e[i]));
  return out;
}

const QR_MASKS = [
  (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, x => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

function qrPenalty(m) {
  const n = m.length;
  let score = 0;
  for (const line of [...m, ...m.map((_, x) => m.map(r => r[x]))]) {
    const s = line.map(Number).join('');
    for (const run of s.match(/0{5,}|1{5,}/g) || []) score += run.length - 2;
    for (let i = 0; i + 11 <= n; i++) if (/^(10111010000|00001011101)$/.test(s.slice(i, i + 11))) score += 40;
  }
  for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) if (m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) score += 3;
  const dark = m.flat().filter(Boolean).length;
  return score + Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5) * 10;
}

/** Matriks boolean (true = gelap), atau null bila teks terlalu panjang. */
function qrMatrix(text) {
  const bytes = [...new TextEncoder().encode(text)];
  let ver = 1;
  while (ver <= 10 && bytes.length + (ver < 10 ? 2 : 3) > QR_TOTAL[ver] - QR_EC_PER_BLOCK[ver] * QR_BLOCKS[ver]) ver++;
  if (ver > 10) return null;
  const n = ver * 4 + 17;
  const base = Array.from({ length: n }, () => Array(n).fill(null));
  const set = (x, y, v) => { if (x >= 0 && y >= 0 && x < n && y < n) base[y][x] = v; };
  for (let i = 0; i < n; i++) { set(i, 6, i % 2 === 0); set(6, i, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)); set(cx + dx, cy + dy, d !== 2 && d !== 4); }
  }
  const al = QR_ALIGN[ver];
  al.forEach((cy, i) => al.forEach((cx, j) => {
    const last = al.length - 1;
    if ((i === 0 && (j === 0 || j === last)) || (i === last && j === 0)) return;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }));
  const format = (m, mask) => {
    let rem = mask; // tingkat M = 00
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537);
    const bits = ((mask << 10) | rem) ^ 0x5412;
    const bit = i => ((bits >> i) & 1) === 1;
    for (let i = 0; i < 6; i++) m[i][8] = bit(i);
    m[7][8] = bit(6); m[8][8] = bit(7); m[8][7] = bit(8);
    for (let i = 9; i < 15; i++) m[8][14 - i] = bit(i);
    for (let i = 0; i < 8; i++) m[8][n - 1 - i] = bit(i);
    for (let i = 8; i < 15; i++) m[n - 15 + i][8] = bit(i);
    m[n - 8][8] = true;
  };
  format(base, 0);
  if (ver >= 7) {
    let rem = ver;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >> 11) * 0x1f25);
    const bits = (ver << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const v = ((bits >> i) & 1) === 1;
      const a = n - 11 + (i % 3);
      const b = Math.floor(i / 3);
      set(a, b, v); set(b, a, v);
    }
  }
  const words = qrCodewords(bytes, ver);
  const cells = [];
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let v = 0; v < n; v++) for (let j = 0; j < 2; j++) {
      const x = right - j;
      const y = ((right + 1) & 2) === 0 ? n - 1 - v : v;
      if (base[y][x] === null) cells.push([x, y]);
    }
  }
  let best = null;
  QR_MASKS.forEach((fn, mask) => {
    const m = base.map(r => [...r]);
    cells.forEach(([x, y], i) => { m[y][x] = (((words[i >> 3] || 0) >> (7 - (i & 7))) & 1) === 1 !== fn(x, y); });
    format(m, mask);
    const score = qrPenalty(m);
    if (!best || score < best.score) best = { m, score };
  });
  return best.m;
}

function qrSvg(text) {
  const m = qrMatrix(text);
  if (!m) return '';
  const n = m.length;
  const d = m.map((r, y) => r.map((v, x) => (v ? `M${x + 4} ${y + 4}h1v1h-1z` : '')).join('')).join('');
  return `<svg class="scene-qr" viewBox="0 0 ${n + 8} ${n + 8}" role="img" aria-label="Kode QR alamat aplikasi" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n + 8}v${n + 8}H0z"/><path fill="#000" d="${d}"/></svg>`;
}

if (typeof module !== 'undefined') module.exports = { qrMatrix, qrSvg };
