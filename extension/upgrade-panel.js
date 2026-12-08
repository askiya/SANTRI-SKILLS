// extension/upgrade-panel.js — Tampilan gerbang lanjutan. Menumpang mesin scene di sidepanel.js lewat `ctx`.
'use strict';

const UPGRADE_KEY = 'apps_v1';
const SITE_POLL_MS = 8000;
const SITE_POLL_MAX = 40;
const ZIP_FLAG = { cloudflare: 'cfZip', vercel: 'vcZip', netlify: 'nlZip', github: 'hpZip' };

const HYBRID_SKILL = {
  key: 'hybrid',
  defaultAi: 'claude',
  title: 'Apps Script Hybrid Stack',
  aliases: ['apps-script-hybrid-stack'],
  keywords: ['hybrid-stack', 'hybrid stack'],
  commandByAi: { gemini: '/apps-script-hybrid-stack', chatgpt: '@Apps Script Hybrid Stack', claude: 'Gunakan skill apps-script-hybrid-stack' },
};

function createUpgradePanel(ctx) {
  const { $, esc, mainBtn, quietBtn } = ctx;
  let state = normalizeUpgrade(null);
  let loaded = false;
  let poll = 0; // naik setiap pengecekan situs dimulai atau dibatalkan
  let deleting = '';
  let status = null; // { scene, text, bad }

  const app = () => state.apps.find(a => a.id === state.activeId) || null;
  const data = () => app()?.data || {};
  const execOk = () => validateGasExecUrl(app()?.execUrl).ok;

  async function load() {
    if (loaded) return;
    try { state = normalizeUpgrade((await chrome.storage.local.get(UPGRADE_KEY))?.[UPGRADE_KEY]); } catch { /* mulai kosong */ }
    loaded = true;
  }

  async function save() {
    try {
      await chrome.storage.local.set({ [UPGRADE_KEY]: state });
      return true;
    } catch {
      ctx.showNotice('Progres gagal disimpan. Hapus aplikasi lama dari koleksi, lalu coba lagi.', 'error');
      return false;
    }
  }

  /** true bila `id` adalah scene gerbang; selain itu panel kembali ke alur dasar. */
  function setScene(id) {
    const sc = upgradeSceneById(id);
    poll++;
    status = null;
    deleting = '';
    if (!sc || sc.id === 'up-apps') state.apps = state.apps.filter(a => a.name.trim() || a.execUrl.trim() || a.kodeGs || a.indexHtml);
    state.scene = sc ? sc.id : '';
    const track = sc && trackAt(app(), sc.id);
    if (LAST_SCENE[track] || track === 'baru') {
      data()[`${track}At`] = sc.id;
      if (pathOf(app(), track).at(-1) === sc.id) finishTrack(app(), track);
    }
    if (loaded) save();
    return Boolean(sc);
  }

  function databaseCheck() {
    return checkDatabaseGs(data().databaseGs, app()?.kodeGs);
  }

  const need = (id) => upgradeNeed(app(), id, { execOk: execOk(), databaseOk: id === 'sb-file' && databaseCheck().ok });
  const ready = (sc) => !sc.confirm && !need(sc.id) && (sc.id !== 'up-aman' || !gaps().length) && (!sc.done || Boolean(data()[sc.done]));
  const gaps = () => safetyGaps(checkSafety(app()?.kodeGs, app()?.indexHtml));
  // Versi percobaan Supabase belum boleh diterapkan, jadi kode baru menunggu sampai gerbangnya selesai.
  const trial = () => Boolean(data().sbKode && !data().sbDone);
  const canUpdate = () => !trial() && (!data().method || data().baruDone);
  const neighbor = (id, dir) => upgradeNeighbor(id, dir, state.apps.some(a => a.name.trim()), app());

  /** Simpan aplikasi dari alur dasar ke koleksi. false hanya bila penyimpanan gagal. */
  async function keep() {
    await load();
    const bw = ctx.basic();
    if (!bw.kodeGs || !bw.indexHtml || !validateGasExecUrl(bw.gasExecUrl).ok) return true;
    const kodeGs = cleanCodeFence(bw.kodeGs);
    const indexHtml = cleanCodeFence(bw.indexHtml);
    const from = { name: bw.appIdea || 'Aplikasi saya', execUrl: validateGasExecUrl(bw.gasExecUrl).clean, kodeGs, indexHtml, data: { basicSum: textSum(kodeGs + indexHtml) } };
    state.activeId = upsertApp(state.apps, from).id;
    return save();
  }

  /** Aplikasi hybrid sejak awal: simpan ke koleksi, lalu masuk ke jalur pemasangannya. */
  async function startNew() {
    await load();
    const bw = ctx.basic();
    const kodeGs = stripSupabaseBlock(cleanCodeFence(bw.kodeGs));
    const indexHtml = cleanCodeFence(bw.indexHtml);
    const id = state.apps.some(a => a.id === bw.appId) ? bw.appId : newApp().id;
    const before = state.apps.find(x => x.id === id);
    const oldSum = before && textSum(before.kodeGs + before.indexHtml);
    const a = upsertApp(state.apps, { id, name: bw.appIdea || 'Aplikasi saya', kodeGs, indexHtml, data: { basicSum: textSum(kodeGs + indexHtml) } });
    // Ganti metode setelah pernah masuk: jalurnya disusun ulang.
    if (a.data.method !== bw.method) Object.assign(a.data, { method: bw.method, baruAt: '', baruDone: false, front: '' });
    const update = a.data.baruDone && oldSum !== textSum(a.kodeGs + a.indexHtml);
    if (update) startUpdate(a);
    a.data.track = 'baru';
    a.data.liveKey ||= newSecret();
    state.activeId = bw.appId = a.id;
    if (!await save()) return '';
    if (update) return 'pb-kode'; // sudah terpasang, cukup ganti kodenya
    return pathOf(a, 'baru').includes(a.data.baruAt) ? a.data.baruAt : pathOf(a, 'baru')[0];
  }

  const startUpdate = (a) => Object.assign(a.data, { pbNew: false, pbKode: false, pbBridge: false, pbIndex: false, pbZip: false, pbMany: a.gsCount > 1 });

  // ── Isi scene ──────────────────────────────────────────────────────────────
  const field = (key, label, placeholder, type = 'url', value = data()[key]) =>
    `<input type="${type}" class="scene-input" data-up-field="${key}" aria-label="${label}" value="${esc(value || '')}" placeholder="${placeholder}" autocomplete="off">`;
  const dropZone = (hint) => `
    <div id="up-drop" class="wf-dropzone" tabindex="0" role="button" aria-label="${hint}">
      <input id="up-file" type="file" accept=".gs,.js,.html,.htm,.zip,.txt" multiple class="hidden">
      <strong>Tarik file ke sini</strong><span>atau klik untuk memilih</span>
    </div>`;
  const area = (key, label, value) => `<textarea class="bw-textarea" data-up-field="${key}" aria-label="${label}" placeholder="${label}">${esc(value || '')}</textarea>`;
  const notYet = '<p class="scene-note is-warn">Jangan terapkan Versi baru dulu. Data baru dari pelanggan bisa hilang saat pindah resmi.</p>';
  const help = () => quietBtn('data-up="help"', 'Ada masalah?');
  const siteHosts = () => Object.keys(FRONTS).filter(h => data().sites?.[h]);
  const again = (host) => (data().sites?.[host] ? `<p class="scene-note">Sudah punya proyeknya? ${FRONTS[host].update}</p>` : '');
  const links = (...items) => `<div class="scene-links">${items.join('')}</div>`;
  const statusLine = (ok) => {
    if (ok) return `<p class="scene-ok" role="status">${ok}</p>`;
    return status?.scene === state.scene ? `<p class="scene-note${status.bad ? ' is-warn' : ''}" role="status">${esc(status.text)}</p>` : '';
  };
  const skipBtn = (key) => (status?.scene === state.scene && status.bad ? quietBtn(`data-up="skip" data-key="${key}"`, 'Lanjut tanpa cek') : '');

  function gateList() {
    const { problems } = readGasApp(app());
    return `<div class="up-gates">${Object.entries(GATES).map(([id, g]) => {
      const done = gateDone(app(), id);
      const problem = done ? '' : problems[id];
      // Sudah terpasang sejak awal: tidak ada langkah pindahan yang perlu dibuka.
      const builtIn = done && ['sb', 'live'].includes(id) && methodParts(data().method).includes(id);
      const tag = done ? 'Selesai' : problem ? (id === 'live' ? 'Terkunci' : 'Belum cocok') : data()[`${id}At`] ? 'Lanjutkan' : '';
      return `<button type="button" class="up-gate${done ? ' is-open' : ''}" data-up="gate" data-gate="${id}"${problem || builtIn ? ' disabled' : ''}>
        <span><strong>${g.title}</strong><small>${esc(problem || g.tech)}</small></span>${tag ? `<em>${tag}</em>` : ''}</button>`;
    }).join('')}</div>`;
  }

  function body(sc, ai) {
    const a = app();
    const d = data();
    const repo = parseRepo(d.repo);
    switch (sc.id) {
      case 'up-apps': return `<div class="up-gates">${state.apps.map(x => {
        return `<div class="up-app"><button type="button" class="up-gate" data-up="open" data-id="${esc(x.id)}"><span><strong>${esc(x.name || 'Tanpa nama')}</strong><small>${stackLine(appStack(x))}</small></span></button>
          <button type="button" class="scene-quiet" data-up="delete" data-id="${esc(x.id)}" aria-label="Hapus ${esc(x.name)} dari koleksi">${deleting === x.id ? 'Yakin?' : 'Hapus'}</button></div>`;
      }).join('')}</div>${mainBtn('data-up="add"', 'Tambah aplikasi')}${ctx.basic().scene === 'done' || ctx.basic().appId ? quietBtn('data-bw-new-quest="1"', 'Bikin aplikasi baru dari ide') : ''}`;
      case 'up-app': return field('name', 'Nama aplikasi', 'Contoh: Kasir Toko Berkah', 'text', a?.name) + field('execUrl', 'Alamat aplikasi', 'https://script.google.com/macros/s/.../exec', 'url', a?.execUrl);
      case 'up-files': {
        const badge = (ok, name) => `<span class="${ok ? 'bw-badge-ok' : 'bw-badge-warn'}">${ok ? `✓ ${name}` : `${name} belum ada`}</span>`;
        return `${dropZone('Pilih atau tarik Kode.gs dan Index.html')}
          <div class="bw-checks">${badge(a?.kodeGs, a?.gsCount > 1 ? `${a.gsCount} file .gs` : 'Kode.gs')}${badge(a?.indexHtml, 'Index.html')}</div>
          <details class="scene-more"><summary>Tempel manual</summary>${area('kodeGs', 'Isi Kode.gs', a?.kodeGs)}${area('indexHtml', 'Isi Index.html', a?.indexHtml)}</details>`;
      }
      case 'up-read': {
        const r = readGasApp(a);
        const row = (ok, good, bad) => `<li class="${ok ? 'is-ok' : 'is-bad'}">${ok ? good : esc(bad)}</li>`;
        return `<p class="scene-ok">${esc(a?.name)}</p><ul class="up-facts">
          ${row(!r.problems.hp, 'Bisa dipasang di HP, tanpa AI', r.problems.hp)}
          ${row(!r.problems.sb, 'Datanya bisa dipindah ke Supabase', r.problems.sb)}</ul>`;
      }
      case 'up-skala': return ctx.scaleTable(appStack(a));
      case 'up-choose': return gateList() + quietBtn('data-up="quiz"', 'Belum tahu? Pilihkan untukku') + `<div class="up-tools">
        <button type="button" class="bw-btn-sub" data-up="safe">Sudah aman?</button><button type="button" class="bw-btn-sub" data-up="scale">Seberapa kuat?</button>
        ${d.method && !d.baruDone ? '<button type="button" class="bw-btn-sub" data-up="refresh">Lanjutkan pemasangan</button>' : `<button type="button" class="bw-btn-sub" data-up="update"${trial() ? ' disabled title="Selesaikan dulu Gerbang Supabase."' : ''}>Pasang kode baru</button>`}<button type="button" class="bw-btn-sub" data-up="help">Ada masalah?</button></div>`;
      case 'up-aman': return ctx.safetyView(checkSafety(a?.kodeGs, a?.indexHtml), {
        fix: mainBtn('data-up="askSafe"', `Minta ${ai} memperbaiki`),
        sent: d.safeSent ? `<p class="scene-note">Lampirkan file yang baru terunduh di ${ai}, lalu klik Kirim.</p>${canUpdate() ? `<button type="button" class="bw-btn-sub" data-up="update">Pasang kode barunya</button>` : `<p class="scene-note is-warn">${trial() ? 'Selesaikan dulu Gerbang Supabase sebelum memasang kode baru.' : 'Selesaikan dulu pemasangan aplikasinya.'}</p>`}` : '',
      });

      case 'pb-files': {
        const wrong = updateProblems(a);
        return `${dropZone('Pilih atau tarik Kode.gs dan Index.html terbaru')}
          ${d.sbDone && !d.method ? '<p class="scene-note">Kalau AI juga memberi Database.gs, masukkan sekalian.</p>' : ''}
          ${wrong.length ? `<p class="scene-note is-warn">${esc(wrong.join(' '))}</p>${mainBtn('data-up="fixUpdate"', `Minta ${ai} memperbaiki`)}` : ''}
          <details class="scene-more"><summary>Tempel manual</summary>${area('kodeGs', 'Isi Kode.gs', a?.kodeGs)}${area('indexHtml', 'Isi Index.html', a?.indexHtml)}</details>${help()}`;
      }
      case 'pb-kode': return mainBtn('data-up="copy" data-key="native" data-flag="pbKode"', 'Salin Kode.gs') + (d.pbMany ? '<p class="scene-note is-warn">Hapus file .gs lain selain Kode dan Jembatan, karena isinya sudah digabung di sini.</p>' : '') + links(quietBtn('data-up="tab" data-key="script"', 'Buka Apps Script'), help());
      case 'pb-bridge': return mainBtn('data-up="copy" data-key="bridge" data-flag="pbBridge"', 'Salin isi Jembatan') + help();
      case 'pb-index': return mainBtn('data-up="copy" data-key="index" data-flag="pbIndex"', 'Salin Index.html') + help();
      case 'pb-run': return `<p class="scene-ok">Fungsi: ${esc(setupFn(a))}</p>${quietBtn('data-up="copy" data-key="fnSetup"', 'Salin nama fungsinya')}${help()}`;
      case 'pb-deploy': return '<p class="scene-note">Kalau versi barunya bermasalah, pilih lagi versi lama di tempat yang sama.</p>' + help();
      case 'pb-done': return `${mainBtn(`data-up="tab" data-key="${d.front ? 'site' : 'app'}"`, 'Buka aplikasimu')}${links(quietBtn('data-up="safe"', 'Cek keamanannya lagi'), help())}`;
      case 'up-q1': case 'up-q2': case 'up-q3': return `<div class="bw-actions-2">
        <button type="button" class="bw-btn-sub" data-up="answer" data-yes="1">Ya</button><button type="button" class="bw-btn-sub" data-up="answer">Tidak</button></div>`;
      case 'up-saran': {
        const s = suggestGate(d.quiz, a);
        const problem = readGasApp(a).problems[s.gate];
        return `<p class="scene-ok">${GATES[s.gate].name}</p><p class="up-why">${esc(s.why)}</p>
          ${problem ? `<p class="scene-note is-warn">${esc(problem)}</p>` : mainBtn(`data-up="gate" data-gate="${s.gate}"`, `Masuk ${GATES[s.gate].name}`)}
          ${quietBtn('data-up="choose"', 'Pilih sendiri')}`;
      }

      case 'hp-file': return mainBtn('data-up="copy" data-key="bridge"', 'Salin isi Jembatan')
        + links(quietBtn('data-up="copy" data-key="bridgeName"', 'Salin nama “Jembatan”'), quietBtn('data-up="tab" data-key="script"', 'Buka Apps Script'), help());
      case 'hp-deploy': return (d.bridgeOk ? statusLine('Jembatan tersambung') : mainBtn('data-up="ping"', 'Cek sambungan') + statusLine()) + links(skipBtn('bridgeSkip'), help());
      case 'hp-host': return `<div class="up-gates">${Object.entries(FRONTS).map(([id, f]) => `<button type="button" class="up-gate stack-card${f.good ? ' is-open' : ''}" data-up="host" data-key="${id}"><span class="stack-top"><strong>${f.name}</strong><em>${f.tag}</em></span><small>${f.visits}</small></button>`).join('')}</div>`;
      case 'hp-repo': return `${mainBtn('data-up="tab" data-key="newRepo"', 'Buka GitHub')}${field('repo', 'Alamat repo GitHub', 'https://github.com/namamu/nama-repo')}
        <p class="scene-note">Biarkan Public supaya gratis. Yang diunggah hanya tampilannya. Data dan Kode.gs tetap di Google.</p>${help()}`;
      case 'hp-upload': return mainBtn('data-up="zip" data-key="github"', 'Unduh paket') + again('github') + links(quietBtn('data-up="tab" data-key="repo"', 'Buka repo'), help());
      case 'hp-pages': return (d.siteOk ? statusLine('Alamatnya sudah aktif') : mainBtn('data-up="pages"', 'Buka pengaturan Pages') + statusLine())
        + links(d.siteOk ? '' : quietBtn('data-up="site"', 'Cek sekarang'), skipBtn('siteSkip'), help());
      case 'vc-upload': return mainBtn('data-up="zip" data-key="vercel"', 'Unduh paket dan buka Vercel') + again('vercel') + help();
      case 'nl-upload': return mainBtn('data-up="zip" data-key="netlify"', 'Unduh paket dan buka Netlify') + again('netlify') + help();
      case 'vc-url': case 'nl-url': {
        const host = sc.id === 'vc-url' ? 'vercel' : 'netlify';
        return field(`${host}Url`, `Alamat ${FRONTS[host].name}`, `https://namaaplikasi.${host}.app`) + (d[`${host}Ok`] ? statusLine('Alamatnya sudah aktif') : mainBtn(`data-up="dropPing" data-key="${host}"`, 'Cek alamat') + statusLine()) + links(skipBtn(`${host}Skip`), help());
      }
      case 'hp-done': return `<p class="scene-ok">${esc(stackLine(appStack(a)))}</p>${mainBtn('data-up="tab" data-key="site"', 'Buka di komputer')}${links(quietBtn('data-up="copy" data-key="site"', 'Salin alamatnya'), quietBtn('data-up="move"', 'Pindah tempat'))}
        ${d.front && d.front !== 'cloudflare' ? `<p class="scene-note is-warn">${FRONTS[d.front].visits}</p>` : ''}
        <p class="scene-note">Simpan transaksi tetap butuh internet.</p>`;

      case 'cf-ai': return `${mainBtn('data-up="askCache"', `Buka ${ai}`)}${links(quietBtn('data-up="skipCache"', 'Semua halaman wajib login? Lewati'), help())}`;
      case 'cf-list': return `${area('cacheText', 'SANTRI_SIMPAN = [...]', d.cacheText)}${help()}`;
      case 'cf-upload': return mainBtn('data-up="zip" data-key="cloudflare"', 'Unduh paket dan buka Cloudflare') + again('cloudflare') + help();
      case 'cf-url': return field('cfUrl', 'Alamat Cloudflare', 'https://namaaplikasi.pages.dev') + (d.cfOk ? statusLine('Sudah tersambung') : mainBtn('data-up="cfPing"', 'Cek sambungan') + statusLine()) + links(skipBtn('cfSkip'), help());
      case 'cf-done': return `${mainBtn('data-up="tab" data-key="cfSite"', 'Buka di komputer')}${quietBtn('data-up="copy" data-key="cfSite"', 'Salin alamatnya')}
        <p class="scene-note">Perubahan di halaman umum terlihat paling lama 1 menit kemudian.</p>`;

      case 'lv-db': return `${mainBtn('data-up="tab" data-key="firebase"', 'Buka Firebase')}${field('liveUrl', 'Alamat Realtime Database', 'https://...firebasedatabase.app')}
        <p class="scene-note">Pakai proyek Firebase khusus. Data aplikasimu tidak dikirim ke sini, hanya sinyalnya.</p>${help()}`;
      case 'lv-rules': return mainBtn('data-up="rules"', 'Salin Rules dan buka Firebase') + help();
      case 'lv-ai': return mainBtn('data-up="askLive"', `Buka ${ai}`) + links(quietBtn('data-up="files"', 'Perbarui Kode.gs dan Index.html'), help());
      case 'lv-file': {
        const c = checkLiveJs(d.liveJs, a?.kodeGs);
        return `${dropZone('Pilih atau tarik Live.js')}
          ${c.ok ? `<p class="scene-ok">Lolos: ${c.ubah.length} aksi memberi sinyal</p>` : ''}
          ${d.liveJs && !c.ok ? `<p class="scene-note is-warn">${esc(c.problems.join(' '))}</p>${mainBtn('data-up="fixLive"', `Minta ${ai} memperbaiki`)}` : ''}
          <details class="scene-more"><summary>Tempel manual</summary>${area('liveJs', 'Isi Live.js', d.liveJs)}</details>${help()}`;
      }
      case 'lv-bridge': return `<p class="scene-ok">File: ${d.method ? 'Kode.gs' : 'Jembatan.gs'}</p>${mainBtn(`data-up="copy" data-key="${d.method ? 'native' : 'bridge'}" data-flag="lvBridge"`, 'Salin isi barunya')}${links(quietBtn('data-up="tab" data-key="script"', 'Buka Apps Script'), help())}`;
      case 'lv-run': return quietBtn('data-up="copy" data-key="fnLive"', 'Salin nama fungsinya') + help();
      case 'lv-deploy': return help();
      case 'lv-upload': case 'pb-upload': return siteHosts().map(h => mainBtn(`data-up="zip" data-key="${h}" data-open="1"`, `Unduh untuk ${FRONTS[h].short}`)).join('')
        + `<p class="scene-note">${siteHosts().map(h => FRONTS[h].update).join(' ')}</p>` + help();
      case 'lv-done': return '<p class="scene-note">Nyaman untuk kira-kira 20 layar yang terbuka bersamaan. Semua orang harus memakai alamat baru, bukan alamat /exec.</p>';

      case 'nw-sheet': return mainBtn('data-up="newScript" data-key="sheetNew"', 'Buat Spreadsheet baru') + help();
      case 'nw-script': return mainBtn('data-up="newScript" data-key="scriptNew"', 'Buat proyek baru') + help();
      case 'nw-kode': return mainBtn('data-up="copy" data-key="native" data-flag="nwKode"', 'Salin Kode.gs') + links(quietBtn('data-up="tab" data-key="script"', 'Buka Apps Script'), help());
      case 'nw-run': return quietBtn('data-up="copy" data-key="fnReady"', 'Salin nama fungsinya') + help();
      case 'nw-deploy': return (d.baruDone ? `<p class="scene-note is-warn">Memperbarui aplikasi? ${UPDATE_DEPLOY}</p>` : '') + help();
      case 'nw-url': return field('execUrl', 'Alamat server', 'https://script.google.com/macros/s/.../exec', 'url', a?.execUrl) + (d.bridgeOk ? statusLine('Server tersambung') : mainBtn('data-up="ping"', 'Cek sambungan') + statusLine()) + links(skipBtn('bridgeSkip'), help());

      case 'sb-backup': return `${field('sheetUrl', 'Alamat Spreadsheet', 'https://docs.google.com/spreadsheets/d/...')}${mainBtn('data-up="sheetCopy"', 'Buat salinan')}${help()}`;
      case 'sb-project': return `${mainBtn('data-up="tab" data-key="newProject"', 'Buka Supabase')}${field('sbProject', 'Alamat proyek Supabase', 'https://supabase.com/dashboard/project/...')}
        <p class="scene-note">Pakai satu proyek khusus untuk aplikasi ini.</p>${help()}`;
      case 'sb-key': return `${mainBtn('data-up="tab" data-key="keys"', 'Buka halaman API Keys')}${field('sbKey', 'Publishable key', 'sb_publishable_...', 'text')}
        <p class="scene-note">Jangan salin Secret key. Aplikasi ini tidak membutuhkannya.</p>${help()}`;
      case 'sb-sql': return mainBtn('data-up="sql"', 'Salin SQL dan buka Supabase') + help();
      case 'sb-ai': return `${mainBtn('data-up="askDatabase"', `Buka ${ai}`)}
        <p class="scene-note">Pernah mengubah Kode.gs sejak dimasukkan ke sini? Masukkan dulu versi terbarunya.</p>${links(quietBtn('data-up="files"', 'Perbarui Kode.gs'), help())}`;
      case 'sb-file': {
        const c = databaseCheck();
        const bad = d.databaseGs && !c.ok;
        return `${dropZone('Pilih atau tarik Database.gs')}
          ${c.ok ? `<p class="scene-ok">Lolos: ${c.replaced.length} fungsi terhubung ke Supabase</p>` : ''}
          ${bad ? `<p class="scene-note is-warn">${esc(c.problems.join(' '))}</p>${mainBtn('data-up="fixDatabase"', `Minta ${ai} memperbaiki`)}` : ''}
          <details class="scene-more"><summary>Tempel manual</summary>${area('databaseGs', 'Isi Database.gs', d.databaseGs)}</details>
          ${links(quietBtn('data-up="continueAi"', 'Kodenya terpotong, minta lanjutkan'), help())}`;
      }
      case 'sb-kode': return mainBtn('data-up="copy" data-key="merged"', 'Salin Kode.gs baru') + notYet + links(quietBtn('data-up="tab" data-key="script"', 'Buka Apps Script'), help());
      case 'sb-move': case 'sb-final': return `${quietBtn(`data-up="copy" data-key="${sc.id === 'sb-move' ? 'fnMove' : 'fnFinal'}"`, 'Salin nama fungsinya')}${help()}`;
      case 'sb-test': return `${notYet}<p class="scene-note">Pesan WhatsApp atau email dari percobaan tetap terkirim sungguhan.</p>${help()}`;
      case 'sb-deploy': return help();
      case 'sb-done': return `<p class="scene-ok">${esc(a?.name)}</p>${mainBtn('data-up="tab" data-key="app"', 'Buka aplikasimu')}
        <p class="scene-note">Kalau ada masalah besar, versi lama masih bisa dipilih di Kelola deployment. Data baru setelah pindah hanya ada di Supabase.</p>`;
      default: return '';
    }
  }

  const art = (sc) => (sc.id === 'hp-done' ? qrSvg(siteUrl(app(), data().front)) : sc.id === 'cf-done' ? qrSvg(cfSite(data().cfUrl)) : '');

  // ── Aksi ───────────────────────────────────────────────────────────────────
  const aiId = () => ctx.basic().ai.build;

  function copyText(key) {
    const a = app();
    switch (key) {
      case 'bridge': return [buildBridgeGs(readGasApp(a).fns, liveOf(a)), 'Isi Jembatan', 'hpFile'];
      case 'bridgeName': return ['Jembatan', 'Nama “Jembatan”'];
      case 'site': return [siteUrl(a, data().front), 'Alamat aplikasi'];
      case 'merged': return [composeKode(a, { sb: true }), 'Kode.gs baru', 'sbKode'];
      case 'native': return [composeKode(a), 'Kode.gs'];
      case 'cfSite': return [cfSite(data().cfUrl), 'Alamat aplikasi'];
      case 'index': return [a.indexHtml, 'Index.html'];
      case 'fnSetup': return [setupFn(a), 'Nama fungsi'];
      case 'fnLive': return ['nyalakanLive', 'Nama fungsi'];
      case 'fnReady': return ['siapkanAplikasi', 'Nama fungsi'];
      case 'fnMove': return ['pindahkanData', 'Nama fungsi'];
      case 'fnFinal': return ['pindahResmi', 'Nama fungsi'];
      default: return ['', ''];
    }
  }

  function tabUrl(key) {
    const repo = parseRepo(data().repo);
    const project = `https://supabase.com/dashboard/project/${supabaseRef(data().sbProject)}`;
    return {
      script: 'https://script.google.com/home', sheetNew: 'https://sheets.new', scriptNew: 'https://script.new',
      firebase: 'https://console.firebase.google.com/project/_/database/', cfSite: cfSite(data().cfUrl),
      newRepo: `https://github.com/new?name=${repoSlug(app()?.name)}&visibility=public`,
      repo: repo?.url, pages: repo && `${repo.url}/settings/pages`, site: siteUrl(app(), data().front),
      newProject: 'https://supabase.com/dashboard/new', keys: `${project}/settings/api-keys`, sql: `${project}/sql/new`,
      copy: `https://docs.google.com/spreadsheets/d/${sheetIdOf(data().sheetUrl)}/copy`, app: app()?.execUrl,
    }[key];
  }

  async function mark(key, value = true) {
    data()[key] = value;
    await save();
    ctx.syncNav();
  }

  async function report(text, bad = false) {
    status = { scene: state.scene, text, bad };
    await ctx.render();
  }

  async function iconPng(size) {
    const color = appColor(app().indexHtml);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const c = canvas.getContext('2d');
    c.fillStyle = color;
    c.fillRect(0, 0, size, size);
    const [r, g, b] = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
    c.fillStyle = r * 0.299 + g * 0.587 + b * 0.114 > 160 ? '#171a22' : '#ffffff';
    c.font = `700 ${size * 0.38}px system-ui, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(app().name.trim().split(/\s+/).slice(0, 2).map(w => [...w][0]).join('').toUpperCase() || 'A', size / 2, size * 0.53);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    return new Uint8Array(await blob.arrayBuffer());
  }

  async function pingBridge() {
    const from = state.scene;
    if (!execOk()) return report('Tempel dulu alamat yang berakhiran /exec.', true);
    await report('Mengecek sambungan…');
    let ok = false;
    try {
      const res = await fetch(app().execUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ fn: BRIDGE_PING }), credentials: 'omit', signal: AbortSignal.timeout(25000) });
      ok = (await res.json())?.data === BRIDGE_PING;
    } catch { /* doPost belum aktif atau aksesnya dibatasi */ }
    if (state.scene !== from) return;
    if (!ok) return report('Belum tersambung. Pastikan Versi baru sudah dipilih dan aksesnya Siapa saja, lalu cek lagi.', true);
    await mark('bridgeOk');
    await ctx.render();
    ctx.complete();
  }

  async function pingCloudflare() {
    const from = state.scene;
    if (!cfSite(data().cfUrl)) return report('Tempel dulu alamat dari Cloudflare.', true);
    await report('Mengecek sambungan…');
    let ok = false;
    try { ok = (await (await fetch(`${cfSite(data().cfUrl)}api?t=${Date.now()}`, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(30000) })).json())?.data === BRIDGE_PING; } catch { /* situs belum aktif */ }
    if (state.scene !== from) return;
    if (!ok) return report('Belum tersambung. Tunggu satu menit, pastikan ZIP-nya ditarik utuh, lalu cek lagi.', true);
    await mark('cfOk');
    await ctx.render();
    ctx.complete();
  }

  async function siteLive(site = siteUrl(app(), 'github')) {
    try {
      const res = await fetch(`${site}manifest.json?t=${Date.now()}`, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(10000) });
      return res.ok && Boolean((await res.json())?.start_url);
    } catch {
      return false;
    }
  }

  /** Vercel dan Netlify: cukup pastikan paketnya sudah tayang. */
  async function pingDrop(el) {
    const from = state.scene;
    const host = el.dataset.key;
    const site = siteUrl(app(), host);
    if (!site) return report(`Tempel dulu alamat dari ${FRONTS[host].name}.`, true);
    await report('Mengecek alamatnya…');
    const ok = await siteLive(site);
    if (state.scene !== from || siteUrl(app(), host) !== site) return;
    if (!ok) return report('Belum terbaca. Pastikan unggahannya selesai, tunggu satu menit, lalu cek lagi.', true);
    await mark(`${host}Ok`);
    await ctx.render();
    ctx.complete();
  }

  async function watchSite(tries) {
    const run = ++poll;
    await report('Menunggu alamatnya aktif…');
    for (let i = 0; i < tries; i++) {
      const ok = await siteLive();
      if (run !== poll) return;
      if (ok) {
        await mark('siteOk');
        await ctx.render();
        return ctx.complete();
      }
      if (i < tries - 1) await new Promise(r => setTimeout(r, SITE_POLL_MS));
      if (run !== poll) return;
    }
    await report('Alamatnya belum aktif. Pastikan Branch-nya main dan kelima file ada di halaman depan repo.', true);
  }

  const newSecret = () => [...crypto.getRandomValues(new Uint8Array(24))].map(b => b.toString(16).padStart(2, '0')).join('');

  /** Unduh file yang harus dilampirkan, lalu isi prompt di AI. */
  async function askAi(flag, prompt, files) {
    const from = state.scene;
    await ctx.sendCode(prompt, { ...Object.fromEntries(files.map(f => [f, app()[f]])) });
    await mark(flag);
    if (state.scene === from && from !== 'up-aman') ctx.complete();
  }

  const ACTIONS = {
    async door() {
      if (await keep()) await ctx.go(state.activeId ? 'up-read' : 'up-app', 1);
    },
    async enter() {
      await load();
      if (state.apps.some(a => a.name.trim())) return ctx.go('up-apps', 1);
      return ACTIONS.add();
    },
    async add() {
      const a = newApp();
      state.apps.push(a);
      state.activeId = a.id;
      await ctx.go('up-app', 1);
    },
    async open(el) {
      state.activeId = el.dataset.id;
      const a = app();
      if (a.data.method && !a.data.baruDone) return ACTIONS.refresh();
      await ctx.go(!execOk() ? 'up-app' : a.kodeGs && a.indexHtml ? 'up-choose' : 'up-files', 1);
    },
    async delete(el) {
      if (deleting !== el.dataset.id) {
        deleting = el.dataset.id;
        return ctx.render();
      }
      deleting = '';
      state.apps = state.apps.filter(a => a.id !== el.dataset.id);
      if (!app()) state.activeId = '';
      await save();
      return ctx.render();
    },
    async gate(el) {
      const id = el.dataset.gate;
      data().track = id;
      if (id === 'live') data().liveKey ||= newSecret();
      if (id === 'hp' && data().hpDone) data().hpFront = data().front; // pindah tempat yang belum selesai dibatalkan
      const path = pathOf(app(), id);
      if (id === 'ramai' && !data().ramaiAt) data().cfZip = false; // paketnya harus diunggah lagi bersama daftar simpanan
      const at = data()[`${id}At`];
      await ctx.go(gateDone(app(), id) ? LAST_SCENE[id] : path.includes(at) ? at : path[0], 1);
    },
    /** Aplikasi hybrid sejak awal: lanjutkan pemasangan. */
    async refresh() {
      const path = pathOf(app(), 'baru');
      data().track = 'baru';
      await ctx.go(path.includes(data().baruAt) ? data().baruAt : path[0], 1);
    },
    scale: () => ctx.go('up-skala', 1),
    safe: () => { data().safeSent = false; return ctx.go('up-aman', 1); },
    async askSafe() {
      const d = data();
      const database = Boolean(d.sbDone && !d.method);
      await ctx.sendCode(safetyPrompt(app().name, gaps(), { database, hybrid: Boolean(d.method || d.hpDone) }), { kodeGs: app().kodeGs, indexHtml: app().indexHtml, ...(database && { databaseGs: d.databaseGs }) });
      await mark('safeSent');
      await ctx.render();
    },
    async update() {
      if (!canUpdate()) return;
      startUpdate(app());
      await ctx.go('pb-files', 1);
    },
    fixUpdate: () => ctx.send(aiId(), fixPrompt('Kode.gs dan Index.html', updateProblems(app())), 'Prompt perbaikan'),
    async host(el) {
      data().hpFront = el.dataset.key;
      data()[ZIP_FLAG[el.dataset.key]] = false;
      await ctx.go(upgradeNeighbor('hp-host', 1, true, app()), 1);
    },
    async move() {
      data().track = 'hp';
      await ctx.go('hp-host', 1);
    },
    async quiz() { data().quiz = {}; await ctx.go('up-q1', 1); },
    async answer(el) {
      const q = state.scene.slice(3);
      data().quiz = { ...data().quiz, [q]: Boolean(el.dataset.yes) };
      await ctx.go(el.dataset.yes ? 'up-saran' : upgradeNeighbor(state.scene, 1), 1);
    },
    choose: () => ctx.go('up-choose', -1),
    files: () => ctx.go('up-files', -1),
    async copy(el) {
      const [text, label, flag] = copyText(el.dataset.key);
      const key = el.dataset.flag || flag;
      if (text && await ctx.copy(text, label) && key) await mark(key);
    },
    tab: (el) => ctx.openTab(tabUrl(el.dataset.key)),
    ping: pingBridge,
    cfPing: pingCloudflare,
    dropPing: pingDrop,
    async skip(el) { await mark(el.dataset.key); await ctx.next(); },
    async zip(el) {
      const host = el.dataset.key;
      const icons = { 192: await iconPng(192), 512: await iconPng(512) };
      ctx.saveBytes(writeZip(buildSiteFiles(app(), host, icons)), `${repoSlug(app().name)}-untuk-${host}.zip`);
      if (host !== 'github') await ctx.openTab((data().sites?.[host] && FRONTS[host].dash) || FRONTS[host].home);
      else if (el.dataset.open) await ctx.openTab(tabUrl('repo'));
      await mark({ 'lv-upload': 'lvZip', 'pb-upload': 'pbZip' }[state.scene] || ZIP_FLAG[host]);
    },
    async pages() { await ctx.openTab(tabUrl('pages')); await watchSite(SITE_POLL_MAX); },
    site: () => watchSite(1),
    async sheetCopy() {
      if (need('sb-backup')) return ctx.next();
      await ctx.openTab(tabUrl('copy'));
      await mark('sbCopy');
    },
    async newScript(el) {
      await ctx.openTab(tabUrl(el.dataset.key));
      await mark('nwOpen');
      ctx.complete();
    },
    async rules() {
      if (!await ctx.copy(liveRules(data().liveKey), 'Rules')) return;
      await ctx.openTab(tabUrl('firebase'));
      await mark('lvRules');
    },
    askCache: () => askAi('cfSent', cachePrompt(app().name), ['kodeGs']),
    askLive: () => askAi('lvSent', livePrompt(app().name), ['kodeGs', 'indexHtml']),
    fixLive: () => ctx.send(aiId(), fixPrompt('Live.js', checkLiveJs(data().liveJs, app().kodeGs).problems, ` Baris terakhir harus persis: ${LIVE_END}`), 'Prompt perbaikan'),
    async skipCache() {
      await mark('cacheText', 'SANTRI_SIMPAN = []');
      await ctx.go('cf-upload', 1);
    },
    async sql() {
      if (!await ctx.copy(SUPABASE_SQL, 'SQL')) return;
      await ctx.openTab(tabUrl('sql'));
      await mark('sbSql');
    },
    askDatabase: () => askAi('sbSent', databasePrompt({ call: HYBRID_SKILL.commandByAi[aiId()], name: app().name }), ['kodeGs']),
    fixDatabase: () => ctx.send(aiId(), databaseFixPrompt(databaseCheck().problems), 'Prompt perbaikan'),
    continueAi: () => ctx.send(aiId(), 'lanjut', 'Perintah lanjut'),
    help: () => ctx.trouble(),
  };

  async function takeFiles(list) {
    const found = [];
    for (const file of list) {
      try {
        if (/\.zip$/i.test(file.name)) {
          for (const e of await readZip(await file.arrayBuffer())) if (!/__macosx/i.test(e.path)) found.push([e.path.split('/').pop(), new TextDecoder().decode(e.bytes)]);
        } else found.push([file.name, await file.text()]);
      } catch (err) {
        ctx.showNotice(err?.message || `${file.name} tidak bisa dibaca.`, 'error');
      }
    }
    const a = app();
    if (state.scene === 'lv-file') {
      const js = found.find(([n]) => /live/i.test(n)) || found.find(([n]) => /\.(js|txt)$/i.test(n));
      if (!js) return ctx.showNotice('Pilih file Live.js.', 'warn');
      data().liveJs = cleanCodeFence(js[1]);
    } else if (state.scene === 'sb-file') {
      const gs = found.find(([n]) => /database/i.test(n)) || found.find(([n]) => /\.(gs|js|txt)$/i.test(n));
      if (!gs) return ctx.showNotice('Pilih file Database.gs.', 'warn');
      data().databaseGs = cleanCodeFence(gs[1]);
    } else {
      const gs = found.filter(([n]) => /\.(gs|js)(\.txt)?$/i.test(n) && !/^(jembatan|database|live)\b/i.test(n));
      const db = state.scene === 'pb-files' && data().sbDone && !data().method && found.find(([n]) => /^database\b/i.test(n));
      if (db) data().databaseGs = cleanCodeFence(db[1]);
      const pages = found.filter(([n]) => /\.html?(\.txt)?$/i.test(n));
      const html = pages.find(([n]) => /^index/i.test(n)) || pages[0];
      if (!gs.length && !html && !db) return ctx.showNotice('Pilih Kode.gs dan Index.html.', 'warn');
      if (gs.length) {
        a.kodeGs = stripSupabaseBlock(gs.map(([, t]) => cleanCodeFence(t)).join('\n\n'));
        a.gsCount = gs.length;
      }
      if (html) a.indexHtml = cleanCodeFence(html[1]);
      data().pbNew = true;
    }
    if (!await save()) return;
    await ctx.render();
    if (!need(state.scene)) ctx.complete();
  }

  // ── Kejadian ───────────────────────────────────────────────────────────────
  const stage = $('#bw-stage');
  let busy = false;
  stage?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-up]');
    if (btn && !btn.disabled && !busy) {
      busy = !['ping', 'cfPing', 'dropPing', 'pages', 'site'].includes(btn.dataset.up);
      try { await ACTIONS[btn.dataset.up]?.(btn); } finally { busy = false; }
      return;
    }
    if (e.target.closest('#up-drop') && e.target.id !== 'up-file') $('#up-file')?.click();
  });
  stage?.addEventListener('keydown', (e) => {
    if (e.target.id === 'up-drop' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); $('#up-file')?.click(); }
  });
  stage?.addEventListener('change', async (e) => {
    if (e.target.id !== 'up-file' || !e.target.files?.length) return;
    const list = [...e.target.files];
    e.target.value = '';
    await takeFiles(list);
  });
  stage?.addEventListener('dragover', (e) => { if (e.target.closest('#up-drop')) { e.preventDefault(); e.target.closest('#up-drop').classList.add('drag-over'); } });
  stage?.addEventListener('dragleave', (e) => e.target.closest?.('#up-drop')?.classList.remove('drag-over'));
  stage?.addEventListener('drop', async (e) => {
    if (!e.target.closest('#up-drop')) return;
    e.preventDefault();
    await takeFiles([...(e.dataTransfer?.files || [])]);
  });
  stage?.addEventListener('input', (e) => {
    const key = e.target.dataset?.upField;
    const a = app();
    if (!key || !a) return;
    const value = e.target.value;
    if (key in a) a[key] = key === 'kodeGs' ? stripSupabaseBlock(cleanCodeFence(value)) : key === 'indexHtml' ? cleanCodeFence(value) : key === 'execUrl' ? value.trim() : value;
    else a.data[key] = key === 'databaseGs' || key === 'liveJs' ? cleanCodeFence(value) : value.trim();
    if (key === 'kodeGs') a.gsCount = a.kodeGs ? 1 : 0;
    if (key === 'kodeGs' || key === 'indexHtml') a.data.pbNew = true;
    // Alamat berubah: hasil cek lama tidak berlaku lagi.
    if (key === 'execUrl') a.data.bridgeOk = a.data.bridgeSkip = false;
    if (key === 'repo') a.data.siteOk = a.data.siteSkip = false;
    if (key === 'cfUrl') a.data.cfOk = a.data.cfSkip = false;
    if (key === 'vercelUrl' || key === 'netlifyUrl') a.data[key.replace('Url', 'Ok')] = a.data[key.replace('Url', 'Skip')] = false;
    // Kunci rahasia tidak pernah disimpan.
    if (key === 'sbKey' && value.trim() && publishableKeyProblem(value)) a.data.sbKey = '';
    save();
    const msg = $('#scene-need');
    if (msg) msg.textContent = !value ? '' : key === 'sbKey' ? publishableKeyProblem(value) : key === 'execUrl' ? validateGasExecUrl(value).error || '' : '';
    ctx.syncNav();
  });

  /** Dipanggil dari scene "Ada masalah?" di alur dasar. */
  async function updateNow(here = false) {
    if ((!here && !await keep()) || !app()) return;
    if (!canUpdate()) return ctx.showNotice('Selesaikan dulu gerbang yang sedang berjalan.', 'warn');
    await ACTIONS.update();
  }

  return { app, updateNow, startNew, load, setScene, sceneId: () => state.scene, need, ready, neighbor, body, art, keep };
}

if (typeof module !== 'undefined') module.exports = { HYBRID_SKILL, createUpgradePanel };
