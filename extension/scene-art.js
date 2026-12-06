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
