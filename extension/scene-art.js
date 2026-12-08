// extension/scene-art.js — Animasi kecil di tengah tiap scene (SVG murni, gerakannya di sidepanel.css).
// Kelas `is-done` pada pembungkusnya memunculkan centang hijau sebelum scene bergeser.
'use strict';

const ART_WINDOW = '<rect class="a-face" x="50" y="22" width="140" height="112" rx="12"/><path class="a-line" d="M50 44h140"/><circle class="a-dim" cx="63" cy="33" r="3"/><circle class="a-dim" cx="73" cy="33" r="3"/>';
const artLine = (x, y, w, i, cls = 'a-dim') => `<rect class="${cls} a-grow" style="--i:${i}" x="${x}" y="${y}" width="${w}" height="6" rx="3"/>`;

const SCENE_ART = {
  // Paket skill turun ke wadah AI tujuan.
  skill: (label) => `
    <path class="a-face" d="M58 96v34a12 12 0 0 0 12 12h100a12 12 0 0 0 12-12V96"/>
    <text class="a-text" x="120" y="132" text-anchor="middle">${label}</text>
    <g class="a-parcel"><rect class="a-card" x="91" y="14" width="58" height="58" rx="15"/><image href="icons/icon-128.png" x="99" y="22" width="42" height="42"/></g>
    <path class="a-front" d="M50 96h52l7 10h22l7-10h52"/>`,
  idea: () => `${ART_WINDOW}
    <rect class="a-accent a-pop" style="--i:1" x="62" y="54" width="54" height="34" rx="7"/>
    <rect class="a-blue a-pop" style="--i:2" x="124" y="54" width="54" height="34" rx="7"/>
    ${artLine(62, 98, 116, 3)}${artLine(62, 112, 78, 4)}`,
  chat: () => `
    <g class="a-pop" style="--i:0"><path class="a-accent" d="M96 24h86a12 12 0 0 1 12 12v30a12 12 0 0 1-12 12H96a12 12 0 0 1-12-12V36a12 12 0 0 1 12-12z"/></g>
    ${artLine(98, 40, 80, 2, 'a-white')}${artLine(98, 55, 52, 3, 'a-white')}
    <g class="a-pop" style="--i:5"><rect class="a-face" x="46" y="94" width="76" height="38" rx="12"/><circle class="a-dot" style="--i:0" cx="70" cy="113" r="4"/><circle class="a-dot" style="--i:1" cx="84" cy="113" r="4"/><circle class="a-dot" style="--i:2" cx="98" cy="113" r="4"/></g>`,
  paste: () => `
    <rect class="a-slot" x="66" y="18" width="108" height="124" rx="13"/>
    <g class="a-drop"><rect class="a-card" x="76" y="28" width="88" height="104" rx="9"/>
    ${artLine(88, 44, 44, 3, 'a-accent')}${artLine(88, 60, 64, 4)}${artLine(88, 74, 58, 5)}${artLine(88, 88, 64, 6)}${artLine(88, 102, 38, 7)}</g>`,
  pins: () => `
    <rect class="a-face a-pop" style="--i:0" x="46" y="20" width="44" height="52" rx="9"/><rect class="a-face a-pop" style="--i:1" x="46" y="80" width="44" height="60" rx="9"/>
    <rect class="a-face a-pop" style="--i:3" x="150" y="20" width="44" height="70" rx="9"/><rect class="a-face a-pop" style="--i:4" x="150" y="98" width="44" height="42" rx="9"/>
    <rect class="a-face a-pop" style="--i:2" x="98" y="106" width="44" height="34" rx="9"/>
    <g class="a-pick"><rect class="a-blue" x="98" y="20" width="44" height="78" rx="9"/><rect class="a-white" x="106" y="30" width="28" height="20" rx="5"/><rect class="a-white" x="106" y="58" width="28" height="5" rx="2.5"/><rect class="a-white" x="106" y="70" width="18" height="5" rx="2.5"/></g>`,
  design: () => `
    <rect class="a-card" x="48" y="24" width="144" height="112" rx="13"/>
    <circle class="a-accent a-pop" style="--i:1" cx="78" cy="56" r="14"/><circle class="a-blue a-pop" style="--i:2" cx="112" cy="56" r="14"/><circle class="a-good a-pop" style="--i:3" cx="146" cy="56" r="14"/>
    ${artLine(64, 88, 112, 4)}${artLine(64, 102, 86, 5)}${artLine(64, 116, 100, 6)}`,
  screens: () => ['-1', '1', '0'].map((s, i) => `<g class="a-fan" style="--s:${s}"><rect class="a-card" x="88" y="18" width="64" height="122" rx="12"/><rect class="${['a-blue', 'a-good', 'a-accent'][i]}" x="97" y="30" width="46" height="34" rx="6"/><rect class="a-dim" x="97" y="73" width="46" height="6" rx="3"/><rect class="a-dim" x="97" y="86" width="30" height="6" rx="3"/><rect class="a-dim" x="97" y="114" width="46" height="13" rx="6"/></g>`).join(''),
  code: () => `${ART_WINDOW}
    ${artLine(64, 56, 46, 1, 'a-accent')}${artLine(116, 56, 34, 2)}${artLine(76, 71, 60, 3, 'a-blue')}${artLine(76, 86, 82, 4)}${artLine(76, 101, 48, 5, 'a-good')}${artLine(64, 116, 24, 6, 'a-accent')}`,
  files: () => `
    <path class="a-face" d="M48 92v36a12 12 0 0 0 12 12h120a12 12 0 0 0 12-12V92"/>
    <g class="a-drop"><rect class="a-card" x="56" y="30" width="60" height="76" rx="10"/><text class="a-text" x="86" y="74" text-anchor="middle">Kode.gs</text></g>
    <g class="a-drop" style="--i:3"><rect class="a-card" x="124" y="30" width="60" height="76" rx="10"/><text class="a-text" x="154" y="74" text-anchor="middle">Index</text></g>
    <path class="a-front" d="M40 92h160"/>`,
  sheet: () => `
    <rect class="a-card" x="46" y="22" width="148" height="116" rx="12"/><path class="a-line" d="M46 51h148M46 80h148M46 109h148M95 22v116M144 22v116"/>
    ${[[54, 32], [103, 32], [152, 32], [54, 61], [103, 61], [54, 90], [152, 90]].map(([x, y], i) => artLine(x, y, 34, i + 1, i < 3 ? 'a-good' : 'a-dim')).join('')}`,
  live: () => `${ART_WINDOW}
    <rect class="a-track" x="88" y="70" width="64" height="36" rx="18"/><circle class="a-knob" cx="106" cy="88" r="13"/>`,
  shield: () => `
    <path class="a-face" d="M120 14l50 18v40c0 34-22 58-50 70-28-12-50-36-50-70V32z"/><path class="a-accent a-glow" d="M120 28l37 13v31c0 26-16 44-37 54-21-10-37-28-37-54V41z"/>
    <g class="a-pop" style="--i:3"><rect class="a-card" x="99" y="70" width="42" height="34" rx="8"/><path style="fill:none;stroke:#fff;stroke-width:4" d="M108 70V60a12 12 0 0 1 24 0v10"/><circle class="a-good" cx="120" cy="87" r="5"/></g>`,
  // Gerbang lanjutan.
  // Tiga lapis rakitan: frontend, backend, database.
  stack: () => ['a-blue', 'a-accent', 'a-good'].map((c, i) => `<g class="a-drop" style="--i:${4 - i * 2}"><rect class="a-card" x="62" y="${22 + i * 40}" width="116" height="32" rx="10"/><rect class="${c}" x="72" y="${31 + i * 40}" width="14" height="14" rx="4"/></g>${artLine(96, 35 + i * 40, 62 - i * 10, 5 + i)}`).join(''),
  door: () => `
    <path class="a-front" d="M62 142h116"/><path class="a-face" d="M78 142V66a42 42 0 0 1 84 0v76z"/>
    <path class="a-accent a-glow" d="M88 142V68a32 32 0 0 1 64 0v74z"/>
    <g class="a-door"><path class="a-card" d="M88 142V68a32 32 0 0 1 64 0v74z"/><circle class="a-accent" cx="142" cy="100" r="4"/></g>`,
  scan: () => `
    <rect class="a-card" x="66" y="18" width="108" height="124" rx="13"/>
    ${artLine(82, 38, 54, 1, 'a-accent')}${artLine(82, 56, 76, 2)}${artLine(82, 74, 62, 3, 'a-blue')}${artLine(82, 92, 76, 4)}${artLine(82, 110, 44, 5, 'a-good')}
    <rect class="a-scan a-good" x="54" y="24" width="132" height="4" rx="2"/>`,
  gates: () => ['a-good', 'a-accent', 'a-blue'].map((c, i) => `<g class="a-pop" style="--i:${i * 2}"><path class="a-face" d="M${44 + i * 54} 138V70a22 22 0 0 1 44 0v68z"/><path class="${c}" d="M${53 + i * 54} 138V72a13 13 0 0 1 26 0v66z"/></g>`).join('') + '<path class="a-front" d="M36 138h168"/>',
  'gas-add': () => `${ART_WINDOW}<path class="a-line" d="M102 44v90"/>
    ${artLine(60, 56, 32, 1)}<g class="a-pop" style="--i:3"><rect class="a-accent" x="58" y="72" width="36" height="14" rx="5"/></g>
    <g class="a-pop" style="--i:1"><circle class="a-good" cx="82" cy="114" r="11"/><path class="a-mark" d="M82 108v12M76 114h12"/></g>
    ${artLine(114, 58, 60, 5, 'a-blue')}${artLine(114, 73, 46, 6)}${artLine(114, 88, 56, 7)}${artLine(114, 103, 32, 8)}`,
  'gas-deploy': () => `${ART_WINDOW}
    <rect class="a-accent a-pop" style="--i:1" x="132" y="27" width="50" height="13" rx="6"/>
    ${artLine(64, 60, 40, 2)}<g class="a-pop" style="--i:4"><rect class="a-card" x="64" y="76" width="112" height="20" rx="7"/><text class="a-text" x="120" y="90" text-anchor="middle">Versi baru</text></g>
    <rect class="a-good a-pop" style="--i:6" x="130" y="108" width="46" height="14" rx="7"/>`,
  'gas-run': () => `${ART_WINDOW}
    <g class="a-pop" style="--i:1"><circle class="a-good" cx="72" cy="62" r="11"/><path class="a-white" d="M69 56l9 6-9 6z"/></g>
    ${artLine(92, 59, 70, 2)}${artLine(62, 88, 100, 5, 'a-good')}${artLine(62, 102, 84, 8, 'a-good')}${artLine(62, 116, 110, 11, 'a-good')}`,
  upload: () => `
    <path class="a-face" d="M60 98v32a12 12 0 0 0 12 12h96a12 12 0 0 0 12-12V98"/><path class="a-front" d="M52 98h24M164 98h24"/>
    ${[0, 1, 2, 3, 4].map(i => `<g class="a-drop" style="--i:${i}"><rect class="a-card" x="${62 + i * 24}" y="${[70, 50, 36, 50, 70][i]}" width="20" height="26" rx="5"/><rect class="${['a-accent', 'a-blue', 'a-good'][i % 3]}" x="${66 + i * 24}" y="${[77, 57, 43, 57, 77][i]}" width="12" height="4" rx="2"/></g>`).join('')}`,
  phone: () => `
    <rect class="a-card" x="84" y="14" width="72" height="130" rx="15"/>
    ${[0, 1, 2, 3, 4, 5].map(i => `<rect class="${i === 4 ? 'a-accent a-pop' : 'a-dim'}" style="--i:4" x="${94 + (i % 3) * 19}" y="${34 + Math.floor(i / 3) * 24}" width="14" height="14" rx="4"/>`).join('')}`,
  db: () => `
    <path class="a-face" d="M74 40v84c0 10 20 18 46 18s46-8 46-18V40"/><ellipse class="a-face" cx="120" cy="40" rx="46" ry="18"/>
    <path class="a-line" d="M74 68c0 10 20 18 46 18s46-8 46-18M74 96c0 10 20 18 46 18s46-8 46-18"/>
    ${[0, 1, 2].map(i => `<circle class="a-good a-pop" style="--i:${i * 2 + 1}" cx="150" cy="${72 + i * 27}" r="4.5"/>`).join('')}`,
  done: () => `${ART_WINDOW}
    <rect class="a-accent" x="62" y="54" width="54" height="34" rx="7"/><rect class="a-blue" x="124" y="54" width="54" height="34" rx="7"/><rect class="a-dim" x="62" y="98" width="116" height="6" rx="3"/><rect class="a-dim" x="62" y="112" width="78" height="6" rx="3"/>
    ${Array.from({ length: 14 }, (_, i) => `<rect class="a-confetti ${['a-accent', 'a-blue', 'a-good'][i % 3]}" style="--x:${Math.round(Math.cos(i * 0.449) * (80 + (i % 4) * 9))}px;--y:${Math.round(Math.sin(i * 0.449) * 62 + (i % 3) * 7)}px;--r:${i * 47}deg" x="117" y="75" width="6" height="9" rx="2"/>`).join('')}`,
};

/** `label` must already be escaped. */
function sceneArt(name, label = '') {
  const draw = SCENE_ART[name] || SCENE_ART.idea;
  return `<svg class="scene-svg art-${name}" viewBox="30 8 180 146" aria-hidden="true" focusable="false">${draw(label)}
    <g class="a-check"><circle cx="186" cy="132" r="17"/><path d="M178 132l6 6 11-12"/></g></svg>`;
}

if (typeof module !== 'undefined') module.exports = { SCENE_ART, sceneArt };
