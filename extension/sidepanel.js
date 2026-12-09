// sidepanel.js — Side panel controller: auth, premium gate, catalog, assisted Gemini install
'use strict';
(function () {
  const $ = (s) => document.querySelector(s);
  const show = (el) => el.classList.remove('hidden');
  const hide = (el) => el.classList.add('hidden');

  // ── Theme ─────────────────────────────────────────────────────────────────
  const toggle = $('#theme-toggle');
  const saved = localStorage.getItem('theme');
  if (saved) document.documentElement.dataset.theme = saved;
  toggle.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('theme', next);
    toggle.textContent = next === 'dark' ? '☼' : '☽';
  });

  // ── Sections ──────────────────────────────────────────────────────────────
  const loginSection = $('#login-section');
  const consentSection = $('#consent-section');
  const premiumSection = $('#premium-section');
  const catalogSection = $('#catalog-section');
  const workflowSection = $('#workflow-section');
  const tutorialSection = $('#tutorial');
  const installSection = $('#install');
  const footerCatalogBtn = $('#footer-catalog-btn');
  const notice = $('#notice');
  const sceneNav = $('#scene-nav');
  const PANELS = [loginSection, consentSection, premiumSection, catalogSection, workflowSection, tutorialSection, installSection];
  const only = (el) => {
    PANELS.forEach(p => (p === el ? show(p) : hide(p)));
    const inScene = el === workflowSection || (el === installSection && Boolean(flowScene));
    inScene ? show(sceneNav) : hide(sceneNav);
    inScene ? syncSceneNav() : hide($('#bw-reset'));
    if (footerCatalogBtn) {
      if (currentSession?.token && (el === workflowSection || el === catalogSection)) {
        footerCatalogBtn.textContent = el === workflowSection ? 'Semua Skills' : 'Bangun aplikasi';
        show(footerCatalogBtn);
      } else {
        hide(footerCatalogBtn);
      }
    }
  };
  let flowScene = null; // scene yang sedang memasang skill; null bila pasang dari katalog
  let resumeScene = null; // scene asal saat member menengok pemasangan skill lain
  let stationState = null;

  function showNotice(msg, level) {
    notice.textContent = msg;
    notice.style.borderColor = level === 'error' ? 'var(--danger)' : level === 'warn' ? 'var(--warn)' : 'var(--good)';
    show(notice);
    clearTimeout(showNotice._t);
    if (level !== 'error') showNotice._t = setTimeout(() => hide(notice), 8000);
  }

  let currentSession = null;

  // ── Premium gate (server-verified) ───────────────────────────────────────
  function showPremiumGate(message) {
    currentSession = null;
    catalogItems = [];
    stationState = null;
    hide($('#logout-btn'));
    $('#premium-text').textContent = message || 'Akun ini belum Premium. Upgrade untuk memasang Skills Santriverse ke Gemini, ChatGPT, dan Claude.';
    only(premiumSection);
  }
  function handleAuthError(error, fallback) {
    if (error?.code === 'premium_required') { showPremiumGate(); return; }
    if (error?.status === 401) {
      currentSession = null;
      stationState = null;
      hide($('#logout-btn'));
      only(loginSection);
      showNotice('Sesi berakhir. Hubungkan ulang akun Santriverse.', 'warn');
      return;
    }
    showNotice(error?.message || fallback, 'error');
  }
  $('#upgrade-btn').addEventListener('click', () => chrome.tabs.create({ url: typeof UPGRADE_URL === 'string' ? UPGRADE_URL : 'https://santriverse.my.id/checkout' }));
  $('#premium-recheck').addEventListener('click', () => $('#login-btn').click());

  // ── Login ─────────────────────────────────────────────────────────────────
  $('#login-btn').addEventListener('click', async () => {
    const button = $('#login-btn');
    if (button.disabled) return;
    button.disabled = true;
    button.textContent = 'Menunggu persetujuan…';
    button.setAttribute('aria-busy', 'true');
    showNotice('Login di situs resmi, lalu pilih Izinkan koneksi.', 'info');
    try {
      const user = await login();
      currentSession = await getSession();
      onAuthenticated(user);
    } catch (err) {
      handleAuthError(err, 'Login gagal.');
    } finally {
      button.disabled = false;
      button.textContent = 'Hubungkan akun Santriverse';
      button.removeAttribute('aria-busy');
    }
  });

  // Try session restore on load
  (async () => {
    try {
      const user = await restoreSession();
      if (user) {
        currentSession = await getSession();
        onAuthenticated(user);
      }
    } catch (error) { handleAuthError(error, 'Gagal memeriksa sesi.'); }
  })();

  function onAuthenticated(user) {
    if (!user?.premium) { showPremiumGate(); return; }
    hide(loginSection);
    show($('#logout-btn'));
    showNotice(`Selamat datang, ${user?.name || 'Member'}! Akses Premium terverifikasi.`, 'good');
    loadCatalog();
  }

  // ── Install status (local, non-sensitive) ─────────────────────────────────
  // What each target showed after the last assisted install:
  // install_status (Gemini) / chatgpt_status (ChatGPT) / claude_status (Claude, member-reported):
  // { [packageId]: { name, version, status, reported? } }.
  const STATUS_KEYS = { gemini: 'install_status', chatgpt: 'chatgpt_status', claude: 'claude_status' };
  async function readStatuses(target = 'gemini') {
    const key = STATUS_KEYS[target];
    try { return (await chrome.storage.local.get(key))[key] || {}; } catch { return {}; }
  }
  async function writeStatus(id, value, target = 'gemini') {
    const all = await readStatuses(target);
    all[id] = value;
    await chrome.storage.local.set({ [STATUS_KEYS[target]]: all });
  }
  function statusFor(item, stored) {
    const s = stored[item.id];
    if (!s || s.status !== 'detected') return 'not_installed';
    return s.version === item.version ? 'detected' : 'update_available';
  }

  // ── Catalog (packages from server, not sources) ───────────────────────────
  let catalogItems = [];
  let catalogConsent = null;

  // ── Platform tabs ─────────────────────────────────────────────────────────
  let activePlatform = (() => { try { return localStorage.getItem('platform'); } catch { return null; } })();
  if (!PLATFORM_IDS.includes(activePlatform)) activePlatform = 'gemini';
  const PLATFORM_HOSTS = { 'gemini.google.com': 'gemini', 'chatgpt.com': 'chatgpt', 'claude.ai': 'claude' };
  /** Follow the page the member is on (URLs are visible only for our host permissions). */
  async function platformFromActiveTab() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      return PLATFORM_HOSTS[new URL(tab?.url || '').hostname] || null;
    } catch { return null; }
  }
  function selectPlatform(platform) {
    if (!PLATFORM_IDS.includes(platform)) return;
    activePlatform = platform;
    try { localStorage.setItem('platform', platform); } catch { /* storage blocked */ }
    renderCatalog();
  }
  $('#platform-tabs').addEventListener('click', (e) => {
    const tab = e.target.closest('[data-platform]');
    if (tab) selectPlatform(tab.dataset.platform);
  });
  $('#platform-tabs').addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const at = PLATFORM_IDS.indexOf(activePlatform);
    selectPlatform(PLATFORM_IDS[(at + (e.key === 'ArrowRight' ? 1 : PLATFORM_IDS.length - 1)) % PLATFORM_IDS.length]);
    $(`#platform-tabs [data-platform="${activePlatform}"]`)?.focus();
  });

  async function loadCatalog({ stayInCatalog = false } = {}) {
    const grid = $('#catalog-grid');
    const empty = $('#empty-state');
    grid.innerHTML = '<p style="color:var(--muted)">Memuat katalog…</p>';
    try {
      if (!currentSession?.token) {
        grid.innerHTML = '';
        show(empty);
        return;
      }
      const data = await callAPI('/skills/catalog', { token: currentSession.token });
      catalogItems = data?.packages || [];
      catalogConsent = typeof setConsent === 'function' ? setConsent(data?.consent) : data?.consent;
      if (catalogConsent?.required) {
        only(consentSection);
        return;
      }
      const fromTab = await platformFromActiveTab();
      if (fromTab) activePlatform = fromTab;
      await renderCatalog();
      if (stayInCatalog) {
        only(catalogSection);
      } else {
        await loadBasicWizardState();
        await goScene(sceneNow().id);
      }
      refreshDetection();
    } catch (err) {
      grid.innerHTML = '';
      show(empty);
      handleAuthError(err, 'Gagal memuat katalog.');
    }
  }

  async function renderCatalog() {
    const platform = activePlatform;
    const stored = await readStatuses(platform);
    const counts = Object.fromEntries(PLATFORM_IDS.map(id => [id, catalogItems.filter(i => platformsOf(i).includes(id)).length]));
    $('#platform-tabs').innerHTML = renderTabs(platform, counts);
    const items = catalogItems.filter(i => platformsOf(i).includes(platform));
    $('#catalog-grid').innerHTML = items
      .map(item => renderCard({ ...item, status: statusFor(item, stored), reported: Boolean(stored[item.id]?.reported) }, platform))
      .join('');
    const empty = $('#empty-state');
    await updateCatalogUnlockBar();
    if (items.length) { hide(empty); return; }
    $('#empty-title').textContent = catalogItems.length ? `Belum ada skill untuk ${PLATFORMS[platform].label}` : 'Belum ada item';
    $('#empty-text').textContent = catalogItems.length ? 'Coba tab platform lain.' : 'Katalog premium belum tersedia.';
    show(empty);
  }

  /** If a Gemini or Claude Skills tab is already open, mark skills that page lists. */
  async function refreshDetection() {
    const detectors = { gemini: typeof detectListed === 'function' && detectListed, claude: typeof detectClaudeListed === 'function' && detectClaudeListed };
    let changed = false;
    for (const [target, detect] of Object.entries(detectors)) {
      if (!detect) continue;
      const stored = await readStatuses(target);
      const skills = catalogItems.filter(i => (i.kind || i.type) !== 'gem' && platformsOf(i).includes(target));
      const nameOf = (i) => stored[i.id]?.name || i.slug;
      const listed = await detect(skills.map(nameOf).filter(Boolean)).catch(() => null);
      if (!listed) continue;
      for (const item of skills) {
        if (listed.includes(nameOf(item)) && (!stored[item.id] || stored[item.id].reported)) {
          await writeStatus(item.id, { name: nameOf(item), version: stored[item.id]?.version || item.version, status: 'detected' }, target);
          changed = true;
        }
      }
    }
    if (changed) {
      await renderCatalog();
      if (!workflowSection.classList.contains('hidden') && sceneNow().skill) await renderScene();
    }
  }

  // ── Consent (server-versioned) ──────────────────────────────────────────
  const consentCheck = $('#consent-check');
  const consentBtn = $('#consent-btn');
  consentCheck.addEventListener('change', () => { consentBtn.disabled = !consentCheck.checked; });
  consentBtn.addEventListener('click', async () => {
    if (!currentSession?.token) return;
    try {
      if (typeof acceptConsent === 'function') {
        await acceptConsent(currentSession.token);
      }
      only(catalogSection);
      loadCatalog();
    } catch (err) {
      handleAuthError(err, 'Gagal menerima persetujuan.');
    }
  });

  $('#refresh-btn').addEventListener('click', () => loadCatalog({ stayInCatalog: true }));

  // ── ChatGPT plugin packaging ───────────────────────────────────────────────
  async function extensionLogo() {
    try { return new Uint8Array(await (await fetch(chrome.runtime.getURL('icons/icon-128.png'))).arrayBuffer()); } catch { return null; }
  }
  async function chatGptPluginFrom(blob, item) {
    const skill = prepareSkillPackage(await readZip(await blob.arrayBuffer()));
    return { skill, plugin: buildChatGptPlugin(skill, item, await extensionLogo()) };
  }
  function saveBytes(bytes, fileName, type = 'application/zip') {
    const url = URL.createObjectURL(new Blob([bytes], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ── Download (manual fallback) ─────────────────────────────────────────────
  async function downloadItem(item, btn, target = 'gemini') {
    if (!item || !currentSession?.token) {
      showNotice('Sesi atau paket tidak tersedia.', 'warn');
      return;
    }
    if (!item.file_size || !item.sha256) {
      showNotice(item.gem_url ? 'Gem ini menggunakan URL langsung, tidak perlu download.' : 'Paket belum tersedia untuk download.', item.gem_url ? 'info' : 'warn');
      return;
    }
    const label = btn?.textContent;
    if (btn) { btn.disabled = true; btn.textContent = 'Mengunduh…'; }
    try {
      const blob = await downloadPackage(item, currentSession.token);
      if (target === 'chatgpt') {
        const { plugin } = await chatGptPluginFrom(blob, item);
        saveBytes(plugin.zip, plugin.fileName);
        showNotice('Plugin ChatGPT terunduh. Upload di chatgpt.com/plugins → Add → Upload plugin archive → Add plugin.', 'good');
      } else if (target === 'claude') {
        const pkg = buildClaudeZip(prepareSkillPackage(await readZip(await blob.arrayBuffer())), item);
        saveBytes(pkg.zip, pkg.fileName);
        showNotice(`ZIP Claude terunduh. Upload di claude.ai → Customize → Skills → + → Upload a skill.${pkg.warnings.length ? ' ' + pkg.warnings.join(' ') : ''}`, pkg.warnings.length ? 'warn' : 'good');
      } else {
        saveBytes(new Uint8Array(await blob.arrayBuffer()), `${item.slug}-${item.version}.zip`);
        showNotice('ZIP terunduh dan terverifikasi. Upload langsung ke Gemini, tidak perlu diekstrak.', 'good');
      }
    } catch (err) {
      handleAuthError(err, 'Gagal mengunduh paket.');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = label; }
    }
  }

  // ── Assisted install (Gemini Skills or ChatGPT Plugins) ─────────────────────
  const TARGETS = {
    gemini: {
      eyebrow: 'PASANG KE GEMINI',
      steps: ['Cek akses Premium', 'Unduh & verifikasi paket', 'Siapkan file skill', 'Buka Gemini Skills', 'Isi form upload Gemini', 'Klik Buat di tab Gemini'],
      failReasons: {
        navigate: 'Halaman Gemini Customize → Skills tidak terbuka.',
        busy: 'Tab Gemini masih menampilkan Review skill lain. Selesaikan atau batalkan dulu, lalu coba lagi.',
        create_menu: 'Tombol Create (Buat) di Gemini Skills tidak ditemukan (tampilan Gemini mungkin berubah, atau akun belum mendapat fitur Skills).',
        upload_item: 'Menu Upload (Unggah) di bawah Create tidak muncul.',
        upload_dialog: 'Dialog "Upload keahlian" Gemini tidak terbuka.',
        drop: 'Gemini menolak file yang dikirim.',
        review_timeout: 'Gemini belum menampilkan halaman Review.',
      },
      waitTitle: 'Tinggal satu klik',
      waitHint: 'Review isi skill di tab Gemini, lalu klik "Create" (Buat) di bagian atas. Panel ini mendeteksi otomatis begitu skill muncul.',
      pendingHint: 'Belum terdeteksi. Kalau sudah klik "Create", buka Gemini → Customize → Skills lalu tekan ↻ di katalog.',
      doneTitle: 'Terpasang di Gemini ✓',
      doneHint: (name) => `Pakai di chat Gemini dengan mengetik / lalu pilih "${name}".`,
    },
    chatgpt: {
      eyebrow: 'PASANG KE CHATGPT',
      steps: ['Cek akses Premium', 'Unduh & verifikasi paket', 'Bungkus jadi plugin ChatGPT', 'Buka ChatGPT Plugins', 'Isi form upload ChatGPT', 'Klik Add plugin & Install di ChatGPT'],
      failReasons: {
        navigate: 'Halaman ChatGPT Plugins tidak terbuka.',
        add_button: 'Tombol "Add" di halaman Plugins tidak ditemukan. Pastikan sudah login di chatgpt.com.',
        upload_menu: 'Menu "Upload plugin archive" tidak muncul (akun mungkin belum mendapat fitur upload plugin).',
        upload_dialog: 'Dialog unggah plugin tidak terbuka.',
        import_failed: 'ChatGPT menolak plugin.',
        import_timeout: 'Tombol "Add plugin" ChatGPT belum aktif setelah file dimasukkan.',
      },
      waitTitle: 'Tinggal satu klik',
      waitHint: 'ZIP sudah masuk ke form ChatGPT. Klik "Add plugin" di tab ChatGPT, buka plugin-nya, lalu klik "Install plugin" bila ditawarkan. Panel ini mendeteksi otomatis.',
      importedHint: 'Plugin sudah diimpor. Klik "Install plugin" di tab ChatGPT — panel ini mendeteksi otomatis.',
      pendingHint: 'Belum terdeteksi terpasang. Kalau sudah klik "Add plugin" dan "Install plugin", buka halaman plugin-nya di ChatGPT lalu tekan ↻ di katalog.',
      doneTitle: 'Terpasang di ChatGPT ✓',
      doneHint: (_name, title) => `Pakai di chat ChatGPT dengan mengetik @ lalu pilih "${title}".`,
    },
    // Newer catalog version of a plugin already in ChatGPT: upload over it, never add a duplicate.
    chatgptUpdate: {
      eyebrow: 'UPDATE DI CHATGPT',
      steps: ['Cek akses Premium', 'Unduh & verifikasi paket', 'Bungkus jadi plugin ChatGPT', 'Buka halaman plugin di ChatGPT', 'Upload versi baru', 'Konfirmasi versi di ChatGPT'],
      failReasons: {
        navigate: 'Halaman plugin ChatGPT tidak terbuka.',
        not_found: 'Plugin lama tidak ditemukan di ChatGPT (mungkin sudah dihapus). Tutup panel ini lalu klik "Pasang ke ChatGPT" lagi.',
        more_actions: 'Tombol ⋯ (More actions) di halaman plugin tidak ditemukan. Pastikan sudah login di chatgpt.com.',
        upload_menu: 'Menu "Upload new version" tidak muncul.',
        upload_dialog: 'Dialog "Upload new version" tidak terbuka.',
        import_failed: 'ChatGPT menolak versi baru.',
        import_timeout: 'ChatGPT belum menyelesaikan unggahan versi baru.',
      },
      waitTitle: 'Mengunggah versi baru',
      waitHint: 'ZIP versi baru sudah dimasukkan ke dialog "Upload new version" di tab ChatGPT. Bila ChatGPT meminta konfirmasi, klik di sana. Panel ini mendeteksi otomatis begitu versinya berganti.',
      pendingHint: 'Versi baru belum terlihat. Buka halaman plugin di ChatGPT, cek "Version" di bagian Information, lalu tekan ↻ di katalog.',
      doneTitle: 'Diperbarui di ChatGPT ✓',
      doneHint: (_name, title) => `Versi baru aktif. Pakai di chat ChatGPT dengan mengetik @ lalu pilih "${title}".`,
    },
    claude: {
      eyebrow: 'PASANG KE CLAUDE',
      steps: ['Cek akses Premium', 'Unduh & verifikasi paket', 'Siapkan ZIP Claude', 'Buka Upload skill Claude', 'Isi form upload Claude', 'Klik Upload di tab Claude'],
      failReasons: {
        navigate: 'Halaman "Upload a skill" Claude tidak terbuka.',
        upload_page: 'Form Upload skill tidak muncul. Pastikan sudah login di claude.ai.',
        upload_button: 'Tombol Upload Claude belum aktif setelah file dimasukkan.',
        rejected: 'Claude menolak file. Bila skill dengan nama sama sudah ada, hapus dulu di Customize → Skills → Yours (… → Delete), lalu pasang lagi.',
      },
      waitTitle: 'Tinggal satu klik',
      waitHint: 'ZIP sudah masuk ke form Claude. Klik "Upload" di tab Claude (Claude menjalankan security scan). Panel ini mendeteksi otomatis begitu skill muncul.',
      pendingHint: 'Belum terdeteksi. Kalau sudah klik "Upload", buka claude.ai → Customize → Skills → Yours lalu tekan ↻ di katalog.',
      doneTitle: 'Terpasang di Claude ✓',
      doneHint: () => 'Pastikan toggle skill menyala dan "Code execution" aktif (Settings → Capabilities). Claude memakainya otomatis saat relevan.',
    },
  };
  let activeRun = null; // pemasangan yang belum selesai: { item, target, opts, flow, tabId, stepLabel }
  let lastRun = null;
  let currentSteps = TARGETS.gemini.steps;

  function renderSteps(states) {
    const icon = { done: '✓', active: '•', fail: '!', wait: '' };
    $('#install-steps').innerHTML = currentSteps.map((label, i) => {
      const st = states[i] || 'wait';
      return `<li class="step step-${st}"><span class="step-icon" aria-hidden="true">${icon[st]}</span><span>${esc(label)}</span></li>`;
    }).join('');
  }
  function setHint(text, level) {
    const hint = $('#install-hint');
    hint.textContent = text;
    hint.dataset.level = level || 'info';
    text ? show(hint) : hide(hint);
  }

  /** `updateOf`: pluginId of the older version already in ChatGPT (upload a new version over it). */
  async function installItem(item, target = 'gemini', { updateOf = null } = {}) {
    const flow = flowScene;
    const run = { item, target, opts: { updateOf }, flow, tabId: null, stepLabel: '' };
    activeRun = lastRun = run;
    const live = () => activeRun === run; // false setelah diabaikan atau diulang: jangan sentuh layar lagi
    const update = target === 'chatgpt' && updateOf;
    const cfg = update ? TARGETS.chatgptUpdate : TARGETS[target];
    currentSteps = cfg.steps;
    const states = [];
    const step = (i, state) => {
      states[i] = state;
      if (state === 'active') run.stepLabel = cfg.steps[i];
      renderSteps(states);
    };
    const fail = (i, message) => {
      step(i, 'fail');
      $('#install-title').textContent = 'Belum berhasil otomatis';
      setHint(message, 'error');
      show($('#install-manual'));
      show($('#install-retry'));
    };
    installSection.dataset.itemId = item.id;
    installSection.dataset.target = target;
    flow ? installSection.classList.add('in-scene') : installSection.classList.remove('in-scene');
    $('#install-art').innerHTML = flow ? sceneArt('skill', esc(PLATFORMS[target].label)) : '';
    installSection.classList.remove('is-done', 'is-leaving');
    $('#install-eyebrow').textContent = cfg.eyebrow;
    $('#install-title').textContent = item.title || item.name || 'Skill';
    hide($('#install-manual'));
    hide($('#install-retry'));
    hide($('#install-continue-flow'));
    setHint('');
    only(installSection);

    try {
      step(0, 'active');
      try {
        currentSession = await verifyPremium();
      } catch (err) {
        if (!live()) return;
        activeRun = null;
        handleAuthError(err, 'Gagal memverifikasi akses Premium.');
        return;
      }
      if (!live()) return;
      step(0, 'done');

      step(1, 'active');
      let blob;
      try { blob = await downloadPackage(item, currentSession.token); } catch (err) {
        if (!live()) return;
        if (err?.code === 'premium_required' || err?.status === 401) { activeRun = null; handleAuthError(err); return; }
        return fail(1, err.message || 'Paket gagal diunduh.');
      }
      if (!live()) return;
      step(1, 'done');

      step(2, 'active');
      let skill;
      let plugin = null;
      let claudePkg = null;
      try {
        if (target === 'chatgpt') ({ skill, plugin } = await chatGptPluginFrom(blob, item));
        else skill = prepareSkillPackage(await readZip(await blob.arrayBuffer()));
        if (target === 'claude') claudePkg = buildClaudeZip(skill, item);
      } catch (err) {
        if (!live()) return;
        return fail(2, err.message || 'Paket tidak sesuai format skill.');
      }
      if (!live()) return;
      step(2, 'done');

      step(3, 'active');
      let result;
      try {
        result = update ? await assistChatGptUpdate(plugin, updateOf, item.version)
          : target === 'chatgpt' ? await assistChatGptInstall(plugin)
            : target === 'claude' ? await assistClaudeInstall(claudePkg)
              : await assistInstall(skill);
      } catch (err) {
        if (!live()) return;
        return fail(3, err.message || 'Halaman tujuan tidak bisa dibuka.');
      }
      if (!live()) return;
      run.tabId = result?.tabId ?? null;
      const pluginTitle = plugin?.manifest?.extensions?.['com.openai']?.interface?.displayName || item.title;
      if (!result?.ok) {
        // A deleted plugin: forget it so the next click adds it afresh.
        if (update && result?.stage === 'not_found') await writeStatus(item.id, null, 'chatgpt');
        const at = result?.stage === 'navigate' || result?.stage === 'not_found' ? 3 : 4;
        if (at === 4) step(3, 'done');
        const detail = result?.detail ? ` (${result.detail})` : '';
        return fail(at, `${cfg.failReasons[result?.stage] || 'Pengisian otomatis gagal.'}${detail} Gunakan cara manual.`);
      }
      step(3, 'done');
      step(4, 'done');
      if (update && result.stage === 'already') {
        // ChatGPT already has this version (e.g. uploaded by hand): just sync the panel.
        step(5, 'done');
        await writeStatus(item.id, { name: skill.name, version: item.version, status: 'detected', pluginId: updateOf }, target);
        $('#install-title').textContent = cfg.doneTitle;
        setHint(`ChatGPT sudah memakai versi ${item.version}; status di panel disinkronkan. ${cfg.doneHint(skill.name, pluginTitle)}`, 'good');
        onInstallSucceeded(item, target, flow);
        renderCatalog();
        return;
      }
      const skippedNote = (result.skipped?.length ? ` File dilewati (tidak didukung ${PLATFORMS[target].label}): ${result.skipped.join(', ')}.` : '')
        + (claudePkg?.warnings?.length ? ` ${claudePkg.warnings.join(' ')}` : '');

      step(5, 'active');
      $('#install-title').textContent = cfg.waitTitle;
      setHint((result.stage === 'imported' && cfg.importedHint || cfg.waitHint) + skippedNote, 'info');
      show($('#install-retry'));
      const stopped = () => !live();
      const installed = update ? (await waitUntilChatGptVersion(result.tabId, updateOf, item.version, { stopped }) && updateOf)
        : target === 'chatgpt' ? await waitUntilChatGptInstalled(result.tabId, result.pluginId || null, { title: pluginTitle, stopped })
        : target === 'claude' ? await waitUntilClaudeInstalled(result.tabId, skill.name, { stopped })
          : await waitUntilListed(result.tabId, skill.name, { stopped });
      if (!live()) return;
      if (!installed) {
        step(5, 'wait');
        $('#install-title').textContent = 'Menunggu konfirmasi';
        setHint(cfg.pendingHint, 'warn');
        return;
      }
      step(5, 'done');
      await writeStatus(item.id, { name: skill.name, version: item.version, status: 'detected', pluginId: target === 'chatgpt' ? installed : null }, target);
      $('#install-title').textContent = cfg.doneTitle;
      setHint(cfg.doneHint(skill.name, pluginTitle), 'good');
      onInstallSucceeded(item, target, flow);
      renderCatalog();
    } finally {
      if (live()) {
        activeRun = null;
        const dialog = $('#pending-install');
        if (dialog.open) {
          dialog.close();
          showNotice(`Pemasangan ${skillTitle(item)} sudah berakhir. Silakan lanjut memasang.`, 'info');
        }
      }
    }
  }

  const skillTitle = (item) => item.title || item.name || 'Skill';

  /** Pintu masuk semua tombol Pasang. Bila skill lain belum selesai, member memilih: tuntaskan atau abaikan. */
  async function requestInstall(item, target, opts = {}, scene = null) {
    if (activeRun) {
      const same = String(activeRun.item.id) === String(item.id) && activeRun.target === target;
      const choice = same ? 'resume' : await askPendingInstall(activeRun, item);
      if (choice === 'resume') return resumeInstall();
      if (choice !== 'ignore') return;
      activeRun = null;
    }
    flowScene = scene;
    resumeScene = null;
    return installItem(item, target, opts);
  }

  /** Resolves 'resume', 'ignore', atau '' (ditutup). */
  function askPendingInstall(run, nextItem) {
    const dialog = $('#pending-install');
    const name = skillTitle(run.item);
    const ai = PLATFORMS[run.target].label;
    $('#pending-title').textContent = `${name} belum selesai dipasang`;
    $('#pending-text').textContent = `Yang belum: ${run.stepLabel || `pemasangan di ${ai}`}. Kalau diabaikan, skill ini bisa dipasang lagi nanti.`;
    $('#pending-resume').textContent = `Selesaikan di ${ai}`;
    $('#pending-ignore').textContent = `Abaikan, pasang ${skillTitle(nextItem)}`;
    dialog.returnValue = '';
    dialog.showModal();
    return new Promise(resolve => dialog.addEventListener('close', () => resolve(dialog.returnValue), { once: true }));
  }

  const INSTALL_PAGES = {
    gemini: /^https:\/\/gemini\.google\.com\/(u\/\d+\/)?(customize\/)?skills/,
    chatgpt: /^https:\/\/chatgpt\.com\/plugins/,
    claude: /^https:\/\/claude\.ai\/customize\/skills/,
  };

  /** Tampilkan lagi proses yang belum selesai dan buka tab AI-nya; mulai ulang bila tab itu sudah ditutup atau berpindah. */
  async function resumeInstall() {
    const run = activeRun;
    if (!run) return;
    const here = workflowSection.classList.contains('hidden') ? null : sceneNow().id;
    clearTimeout(advanceTimer);
    flowScene = run.flow;
    resumeScene = here !== run.flow ? here : null;
    if (run.flow) setScene(run.flow);
    only(installSection);
    if (run.tabId === null) return; // formulirnya masih disiapkan
    try {
      const tab = await chrome.tabs.get(run.tabId);
      if (!INSTALL_PAGES[run.target].test(tab.url || '')) throw new Error('moved');
      await chrome.tabs.update(run.tabId, { active: true });
      if (tab.windowId) await chrome.windows.update(tab.windowId, { focused: true });
    } catch {
      if (activeRun === run) installItem(run.item, run.target, run.opts);
    }
  }

  $('#install-retry').addEventListener('click', () => {
    if (lastRun) installItem(lastRun.item, lastRun.target, lastRun.opts);
  });

  async function onInstallSucceeded(item, target, flow) {
    if (flow) {
      const watching = () => flowScene === flow && !installSection.classList.contains('hidden');
      if (sceneNow().id === flow) sceneInstalled = true;
      if (!watching()) { // member sudah menekan Kembali: cukup segarkan scene-nya
        if (sceneNow().id === flow && !workflowSection.classList.contains('hidden')) renderScene();
        return;
      }
      syncSceneNav();
      hide($('#install-retry'));
      installSection.classList.add('is-done');
      await wait(1600);
      if (!watching()) return;
      installSection.classList.add('is-leaving');
      await wait(LEAVE_MS / 2);
      if (watching()) await goScene(resumeScene || besideScene(flow, 1), 1);
      installSection.classList.remove('is-leaving');
      return;
    }
    hide($('#install-retry'));
    const contBtn = $('#install-continue-flow');
    const slug = String(item?.slug || item?.name || '').toLowerCase();
    if (contBtn && slug.includes('archon')) {
      bwState.ai.prd = target;
      saveBasicWizardState();
      show(contBtn);
    }
  }

  $('#install-continue-flow')?.addEventListener('click', () => goScene('idea', 1));

  $('#install-close').addEventListener('click', () => {
    if (resumeScene) return goScene(resumeScene, -1);
    only(catalogSection);
    renderCatalog();
  });
  $('#install-manual').addEventListener('click', () => showTutorial('skill', installSection.dataset.itemId, installSection.dataset.target || 'gemini'));

  // ── Card actions (event delegation) ───────────────────────────────────────
  $('#catalog-grid').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const id = btn.dataset.id;
    const card = btn.closest('.skill-card');
    const type = card?.dataset.type || 'skill';
    const item = catalogItems.find(p => String(p.id) === String(id));

    if (action === 'install' || action === 'install-chatgpt' || action === 'install-claude') {
      if (!item) return showNotice('Paket tidak tersedia.', 'warn');
      if (!item.file_size || !item.sha256) return showNotice('Paket belum tersedia untuk dipasang.', 'warn');
      if (action === 'install-chatgpt') {
        // Never add a duplicate plugin: same version → open it; newer version →
        // "Upload new version" on the existing plugin's page.
        const known = (await readStatuses('chatgpt'))[item.id];
        if (known?.status === 'detected' && known.pluginId) {
          if (known.version === item.version) {
            chrome.tabs.create({ url: `https://chatgpt.com/plugins/${encodeURIComponent(known.pluginId)}` });
            return showNotice('Plugin sudah terpasang di ChatGPT — membuka halamannya.', 'good');
          }
          return requestInstall(item, 'chatgpt', { updateOf: known.pluginId });
        }
      }
      requestInstall(item, { install: 'gemini', 'install-chatgpt': 'chatgpt', 'install-claude': 'claude' }[action]);
    }
    if (action === 'open') {
      if (type === 'gem' && item?.gem_url) {
        chrome.tabs.create({ url: item.gem_url });
        return;
      }
      showTutorial(type, id);
    }
    if (action === 'download') downloadItem(item, btn, btn.dataset.target || 'gemini');
    if (action === 'copy-guide' && item) {
      copyToClipboard(promptFor(item, card?.dataset.platform || 'gemini', Number(btn.dataset.index) || 0), 'Contoh perintah');
    }
  });

  // ── Tutorial (manual fallback) ────────────────────────────────────────────
  const TUTORIALS = {
    gemini: {
      title: 'Pasang di Gemini', download: 'Download ZIP', open: 'Buka Gemini Skills',
      honesty: 'Gemini menerima file ZIP langsung. Konfirmasi akhir (klik Create/Buat) selalu dilakukan member di Gemini.',
    },
    chatgpt: {
      title: 'Pasang di ChatGPT', download: 'Download ZIP ChatGPT', open: 'Buka ChatGPT Plugins',
      honesty: 'ChatGPT menerima ZIP plugin langsung. Konfirmasi akhir (klik Add plugin dan Install plugin) selalu dilakukan member di ChatGPT.',
    },
    claude: {
      title: 'Pasang di Claude', download: 'Download ZIP Claude', open: 'Buka Claude Skills',
      honesty: 'Claude menerima ZIP berisi folder skill. Konfirmasi akhir (klik Upload, lalu Claude menjalankan security scan) selalu dilakukan member di Claude. Skill butuh "Code execution" aktif.',
    },
  };

  function showTutorial(type, itemId, target = 'gemini') {
    if (type === 'gem' || !TUTORIALS[target]) target = 'gemini';
    const steps = target === 'chatgpt' && typeof getChatGptManualSteps === 'function' ? getChatGptManualSteps()
      : target === 'claude' && typeof getClaudeManualSteps === 'function' ? getClaudeManualSteps()
        : typeof getManualSteps === 'function' ? getManualSteps(type) : ['Buka Gemini, lalu pasang secara manual.'];
    const copy = TUTORIALS[target];
    $('#tutorial-steps').innerHTML = steps.map(s => `<li>${esc(s)}</li>`).join('');
    tutorialSection.dataset.itemId = itemId;
    tutorialSection.dataset.itemType = type;
    tutorialSection.dataset.target = target;
    $('#tutorial-title').textContent = copy.title;
    $('#tutorial-download').textContent = copy.download;
    $('#tutorial-open').textContent = copy.open;
    $('#tutorial-honesty').textContent = copy.honesty;
    type === 'gem' ? hide($('#tutorial-download')) : show($('#tutorial-download'));
    only(tutorialSection);
  }

  $('#tutorial-close').addEventListener('click', () => (flowScene ? goScene(resumeScene || flowScene, -1) : only(catalogSection)));
  $('#tutorial-download').addEventListener('click', (e) => {
    const item = catalogItems.find(p => String(p.id) === String(tutorialSection.dataset.itemId));
    downloadItem(item, e.currentTarget, tutorialSection.dataset.target || 'gemini');
  });
  $('#tutorial-open').addEventListener('click', () => {
    const type = tutorialSection.dataset.itemType || 'skill';
    if (tutorialSection.dataset.target === 'chatgpt' && typeof openChatGptPluginsPage === 'function') return openChatGptPluginsPage();
    if (tutorialSection.dataset.target === 'claude' && typeof openClaudeSkillsPage === 'function') return openClaudeSkillsPage();
    if (typeof openGeminiPage === 'function') openGeminiPage(type);
    else chrome.tabs.create({ url: 'https://gemini.google.com/customize/skills' });
  });

  $('#member-confirm').addEventListener('click', async () => {
    // Claude has no page detection yet, so the member's report is what marks it installed
    // (and lets a newer catalog version show "Update tersedia").
    const item = catalogItems.find(p => String(p.id) === String(tutorialSection.dataset.itemId));
    if (item && tutorialSection.dataset.target === 'claude') {
      await writeStatus(item.id, { name: item.slug, version: item.version, status: 'detected', reported: true }, 'claude');
    }
    showNotice('Status dicatat sebagai laporan member. Bukan verifikasi otomatis.', 'info');
    if (flowScene) {
      const sc = anyScene(flowScene);
      bwState[sc.bypass] = true;
      return goScene(resumeScene || besideScene(sc.id, 1), 1);
    }
    only(catalogSection);
    renderCatalog();
  });

  // ── Alur bangun aplikasi (Gemini -> Stitch -> Claude -> Apps Script) ──
  const BW_STORAGE_KEY = 'basic_wizard_v1';
  let bwState = defaultBasicState();
  let bwLoaded = false;

  async function loadBasicWizardState() {
    await upgrade.load();
    if (bwLoaded) return bwState;
    try {
      const res = await chrome.storage.local.get(BW_STORAGE_KEY);
      if (res?.[BW_STORAGE_KEY] && typeof normalizeBasicState === 'function') {
        bwState = normalizeBasicState(res[BW_STORAGE_KEY]);
      }
    } catch { /* ignore */ }
    bwLoaded = true;
    return bwState;
  }

  async function saveBasicWizardState() {
    try { await chrome.storage.local.set({ [BW_STORAGE_KEY]: bwState }); } catch { /* ignore */ }
  }

  function waitForTabReady(tabId, timeoutMs = 12000) {
    return new Promise((resolve) => {
      if (!chrome.tabs?.onUpdated) return resolve();
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        chrome.tabs.onUpdated.removeListener(onUpd);
        clearTimeout(timer);
        resolve();
      };
      const onUpd = (id, info) => {
        if (id === tabId && info.status === 'complete') done();
      };
      const timer = setTimeout(done, timeoutMs);
      chrome.tabs.onUpdated.addListener(onUpd);
      chrome.tabs.get?.(tabId).then(t => { if (t?.status === 'complete') done(); }).catch(() => {});
    });
  }

  async function sendPromptToAiTab(aiId, promptText, label) {
    const target = typeof BASIC_AI_TARGETS !== 'undefined' ? BASIC_AI_TARGETS[aiId] || BASIC_AI_TARGETS.gemini : null;
    if (!target) return copyToClipboard(promptText, label || 'Prompt');
    let tab = null;
    try {
      if (typeof chrome.tabs?.query === 'function') {
        const tabs = await chrome.tabs.query({ url: `https://${target.host}/*` });
        const chatTabs = (tabs || []).filter(t => !/\/(customize\/skills|plugins)(\/|$)/i.test(t.url || ''));
        tab = chatTabs.find(t => t.active) || chatTabs[0] || null;
      }
      if (tab?.id) {
        await chrome.tabs.update(tab.id, { active: true });
      } else {
        tab = await chrome.tabs.create({ url: target.url, active: true });
        if (tab?.id) await waitForTabReady(tab.id, 12000);
      }
    } catch {
      tab = null;
    }

    if (tab?.id && typeof chrome.tabs?.sendMessage === 'function') {
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const res = await chrome.tabs.sendMessage(tab.id, { type: 'santri:fill_prompt', text: promptText });
          if (res?.ok) {
            showNotice(`Prompt otomatis diisi di ${target.label}! Periksa lalu klik Kirim.`, 'good');
            return true;
          }
        } catch { /* content script may still be mounting */ }
        await new Promise(r => setTimeout(r, 450));
      }
    }
    await copyToClipboard(promptText, label || 'Prompt');
    showNotice(`Tab ${target.label} dibuka & prompt disalin — tekan Ctrl+V di kotak chat.`, 'info');
    return false;
  }

  async function skillInstallStatusFor(coreSkill, aiId) {
    const item = typeof findCatalogSkill === 'function' ? findCatalogSkill(catalogItems, coreSkill, aiId) : null;
    if (!item) return { item: null, installed: false };
    const stored = await readStatuses(aiId);
    const st = statusFor(item, stored);
    return { item, installed: st === 'detected' };
  }

  // ── Scene: satu tugas di tengah panel, bergeser ke scene berikutnya ───────
  const DONE_HOLD_MS = 900; // centang sempat terlihat sebelum scene bergeser
  const LEAVE_MS = 520; // sama dengan durasi geser scene di sidepanel.css
  let sceneSeq = 0;
  let sceneInstalled = false;
  let advanceTimer = null;

  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  const urlCheck = () => (typeof validateGasExecUrl === 'function' ? validateGasExecUrl(bwState.gasExecUrl) : { ok: false, clean: '' });
  const coreSkillBy = (key) => [...BASIC_CORE_SKILLS, HYBRID_SKILL].find(s => s.key === key);

  // Scene yang tampil bisa milik alur dasar (bwState) atau gerbang lanjutan (upgrade).
  const anyScene = (id) => upgradeSceneById(id) || sceneById(id);
  const sceneNow = () => anyScene(upgrade.sceneId() || bwState.scene);
  /** Kembali ke scene tempat tombol "Ada masalah?" diklik. */
  function leaveTrouble() {
    const from = bwState.troubleFrom || { basic: BASIC_SCENES[0].id, up: '' };
    bwState.scene = from.basic;
    return upgradeSceneById(from.up) ? from.up : from.basic;
  }
  async function openTrouble() {
    bwState.troubleFrom = { basic: bwState.scene, up: upgrade.sceneId() };
    bwState.trouble = '';
    await goScene('masalah', 1);
  }
  /** Aplikasi dan kode yang sedang dibahas di scene "Ada masalah?". */
  function troubleApp() {
    const up = upgradeSceneById(bwState.troubleFrom?.up);
    const a = up ? upgrade.app() : null;
    return { scene: up || sceneById(bwState.troubleFrom?.basic), name: a ? a.name : bwState.appIdea, kodeGs: a ? a.kodeGs : up ? '' : cleanCodeFence(bwState.kodeGs), indexHtml: a ? a.indexHtml : up ? '' : cleanCodeFence(bwState.indexHtml) };
  }
  function troubleAnswer() {
    const text = bwState.trouble.trim();
    const hit = explainError(text);
    const t = troubleApp();
    const attach = Boolean(text.length > 3 && (!hit || hit.kode) && t.kodeGs && t.indexHtml);
    return { hit, attach, ...t, text };
  }
  function troubleView() {
    const { hit, attach, text } = troubleAnswer();
    return `${hit ? `<div class="fix-card"><strong>${esc(hit.title)}</strong><ol>${hit.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol></div>` : text.length > 3 ? '<p class="scene-note">Pesan ini belum ada di daftar. Tanya AI supaya dicek bersama kodenya.</p>' : ''}
      ${attach ? '<p class="scene-note">Kode.gs dan Index.html ikut terunduh saat bertanya. Lampirkan di chat-nya.</p>' : ''}`;
  }

  const NEW_HYBRID = 'mulai-hybrid'; // dari scene keamanan ke jalur pemasangan sesuai metode
  const besideScene = (id, dir) => (id === 'masalah' ? leaveTrouble() : id === 'aman' && dir > 0 && bwState.method !== 'dasar' ? NEW_HYBRID : upgradeSceneById(id) ? upgrade.neighbor(id, dir) || bwState.scene : neighborScene(id, dir, bwState));
  function setScene(id) {
    if (!upgrade.setScene(id)) bwState.scene = sceneById(id).id;
  }
  const aiLabelOf = (id) => BASIC_AI_TARGETS[id]?.label || id;

  /** Pindah scene. `dir`: 1 maju, -1 mundur. */
  async function goScene(id, dir = 1) {
    if (!currentSession?.token) return;
    clearTimeout(advanceTimer);
    await loadBasicWizardState();
    if (id === NEW_HYBRID) id = await upgrade.startNew();
    if (!id) return;
    // Datang dari layar lain: scene lama tidak terlihat, jadi tidak perlu ikut bergeser keluar.
    if (workflowSection.classList.contains('hidden')) $('#bw-stage').innerHTML = '';
    flowScene = null;
    resumeScene = null;
    setScene(id);
    saveBasicWizardState();
    only(workflowSection);
    hide($('#wf-runner'));
    show($('#wf-picker'));
    await renderScene(dir);
  }

  /** Tugas selesai: centang muncul di animasi, lalu scene bergeser sendiri. */
  function completeScene() {
    const from = sceneNow().id;
    $('#bw-stage .scene')?.classList.add('is-done');
    const msg = $('#scene-need');
    if (msg) msg.textContent = '';
    syncSceneNav();
    clearTimeout(advanceTimer);
    advanceTimer = setTimeout(() => {
      if (sceneNow().id === from && !workflowSection.classList.contains('hidden')) goScene(besideScene(from, 1), 1);
    }, DONE_HOLD_MS);
  }

  function syncSceneNav() {
    const back = $('#scene-back');
    const next = $('#scene-next');
    const reset = $('#bw-reset');
    const sc = sceneNow();
    const first = sc.id === BASIC_SCENES[0].id;
    back.style.visibility = first && !flowScene ? 'hidden' : 'visible';
    sc.id === 'done' || sc.nav === false ? hide(next) : show(next);
    first || flowScene || sc.track || sc.id === 'masalah' ? hide(reset) : show(reset);
    const urlOk = urlCheck().ok;
    let ready = sc.skill && sc.track ? sceneInstalled || bwState[sc.bypass] : sc.track ? upgrade.ready(sc) : sceneReady(bwState, sc.id, { installed: sceneInstalled, urlOk });
    if ((sc.id === 'files' && hybridProblems().length) || (sc.id === 'aman' && basicGaps().length)) ready = false;
    next.textContent = sc.skill && !ready ? 'Sudah terpasang' : sc.next || 'Lanjut';
    ready ? next.classList.add('is-ready') : next.classList.remove('is-ready');
  }

  $('#scene-back')?.addEventListener('click', () => {
    if (flowScene) return goScene(resumeScene || flowScene, -1); // keluar dari layar proses pasang
    return goScene(besideScene(sceneNow().id, -1), -1);
  });

  async function nextScene() {
    const sc = sceneNow();
    const need = sc.track ? upgrade.need(sc.id) : sceneNeed(bwState, sc.id, { urlOk: urlCheck().ok }) || (sc.id === 'files' && hybridProblems().length ? 'Perbaiki dulu catatan di atas.' : '');
    if (need) {
      const msg = $('#scene-need');
      if (msg) {
        msg.textContent = need;
        msg.classList.remove('nudge');
        void msg.offsetWidth; // ulangi animasi
        msg.classList.add('nudge');
      }
      $('#bw-stage .scene:not(.is-leaving) :is([data-bw-field],[data-up-field])')?.focus?.();
      return;
    }
    if (sc.skill && !sceneInstalled) bwState[sc.bypass] = true;
    await goScene(resumeScene || besideScene(sc.id, 1), 1);
  }
  $('#scene-next')?.addEventListener('click', nextScene);

  async function updateCatalogUnlockBar() {
    const bar = $('#catalog-next-bar');
    const manual = $('#catalog-manual-start');
    if (bar) hide(bar);
    if (manual) hide(manual);
  }

  footerCatalogBtn?.addEventListener('click', async () => {
    if (!currentSession?.token) return;
    if (workflowSection.classList.contains('hidden')) {
      await goScene(sceneNow().id);
    } else {
      clearTimeout(advanceTimer);
      only(catalogSection);
      await renderCatalog();
    }
  });

  $('#catalog-back-scene')?.addEventListener('click', () => goScene(sceneNow().id, -1));
  $('#bw-start-manual')?.addEventListener('click', () => goScene(sceneNow().id, -1));

  const mainBtn = (attr, label) => `<button type="button" class="bw-btn-main" ${attr}>${label}</button>`;
  const quietBtn = (attr, label) => `<button type="button" class="scene-quiet" ${attr}>${label}</button>`;
  const pairs = (rows) => rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  const scaleTable = (stack) => `<dl class="stack-parts">${pairs(stackRows(stack))}</dl><dl class="stack-scale">${pairs(scaleOf(stack).rows)}</dl>`;
  /** `sent`: yang muncul setelah prompt perbaikan dikirim. */
  function safetyView(rows, { fix, sent }) {
    const needed = rows.filter(r => r.state !== 'tidak').length;
    const have = rows.filter(r => r.state === 'ada').length;
    const bad = safetyGaps(rows).length;
    return `<p class="${bad ? 'safe-sum' : 'scene-ok'}">${have} dari ${needed} pengaman ditemukan</p>${bad ? fix + sent : ''}
      <div class="safe-list">${rows.map(r => `<details class="is-${r.state}"><summary><b>${r.title}</b><em>${SAFE_TAGS[r.state]}</em></summary><p>${r.tell}</p>${r.note ? `<p class="safe-note">${esc(r.note)}</p>` : ''}</details>`).join('')}</div>
      <p class="scene-note">Dicek dari pola kodenya, jadi bukan jaminan 100% aman.</p>`;
  }
  /** Unduh kode untuk dilampirkan (kunci rahasianya disamarkan), lalu isi prompt di AI. */
  async function sendCode(prompt, files) {
    const names = { kodeGs: 'Kode.gs.txt', indexHtml: 'Index.html.txt', databaseGs: 'Database.gs.txt' };
    for (const [key, text] of Object.entries(files)) {
      saveBytes(new TextEncoder().encode(maskSecrets(key === 'kodeGs' ? stripSupabaseBlock(cleanCodeFence(text)) : text, key !== 'indexHtml')), names[key], 'text/plain');
    }
    await sendPromptToAiTab(bwState.ai.build, prompt, 'Prompt');
  }
  const upgrade = createUpgradePanel({
    $, esc, mainBtn, quietBtn, showNotice, saveBytes, scaleTable, safetyView, sendCode,
    trouble: openTrouble,
    basic: () => bwState,
    go: goScene,
    next: nextScene,
    complete: completeScene,
    render: () => renderScene(),
    syncNav: syncSceneNav,
    copy: copyToClipboard,
    send: sendPromptToAiTab,
    // Tab baru, supaya tab Apps Script atau GitHub milik member tidak tertimpa.
    openTab: (url) => url && chrome.tabs.create({ url, active: true }),
  });
  const troubleLink = () => quietBtn('data-bw-trouble="1"', 'Ada masalah?');
  const codeDrop = () => `
        <div id="bw-g6-drop" class="wf-dropzone" tabindex="0" role="button" aria-label="Pilih atau tarik file Kode.gs, Index.html, atau ZIP">
          <input id="bw-g6-file" type="file" accept=".gs,.js,.html,.htm,.zip,.txt" multiple class="hidden">
          <strong>Tarik file ke sini</strong><span>atau klik untuk memilih</span>
        </div>`;
  const pasteBox = (key, label, placeholder, upload) => `
    <textarea class="bw-textarea" data-bw-field="${key}" aria-label="${label}" placeholder="${placeholder}">${esc(bwState[key])}</textarea>
    ${upload ? quietBtn(`data-bw-upload="${key}"`, 'Pilih file .md atau .txt') : ''}`;

  function skillSceneBody(sc, item, installed) {
    const aiId = bwState.ai[sc.stage];
    const label = esc(aiLabelOf(aiId));
    const picker = `<div class="scene-ai" role="group" aria-label="Pasang di AI mana">${Object.values(BASIC_AI_TARGETS)
      .map(a => `<button type="button" data-bw-ai="${esc(sc.stage)}" data-bw-ai-id="${esc(a.id)}" aria-pressed="${a.id === aiId}">${esc(a.label)}</button>`).join('')}</div>`;
    if (!item) return `<p class="scene-note">Skill ini belum ada di katalog untuk ${label}. Pilih AI lain, atau lanjut dulu.</p>${picker}`;
    const attrs = `data-bw-install="${esc(sc.skill)}" data-bw-platform="${esc(aiId)}"`;
    const zip = item.file_size ? quietBtn(`data-bw-download="${esc(sc.skill)}" data-bw-platform="${esc(aiId)}"`, 'Download ZIP') : '';
    return `${installed
      ? `<p class="scene-ok">Sudah terpasang di ${label}</p>`
      : mainBtn(attrs, `Pasang ke ${label}`)}
      ${picker}
      <div class="scene-links">${installed ? quietBtn(attrs, 'Pasang ulang') : ''}${zip}</div>
      ${sc.id === BASIC_SCENES[0].id ? quietBtn('data-up="enter"', 'Sudah punya aplikasi? Naikkan levelnya') : ''}`;
  }

  function sceneBody(sc, ai) {
    switch (sc.id) {
      case 'idea': return `
        <input type="text" class="scene-input" data-bw-field="appIdea" aria-label="Ide aplikasi" value="${esc(bwState.appIdea)}" placeholder="Contoh: kasir toko sembako" autocomplete="off">
        <div class="bw-chips">${IDEA_PRESETS.map(p => `<button type="button" class="bw-chip" data-bw-idea-preset="${esc(p)}">${esc(p)}</button>`).join('')}</div>`;
      case 'method': {
        const way = (attr, title, sub, now, tag = '') => `<button type="button" class="up-gate${tag ? ' is-open' : ''}" ${attr}${now ? ' aria-current="true"' : ''}><span><strong>${title}</strong><small>${sub}</small></span>${tag ? `<em>${tag}</em>` : ''}</button>`;
        return `<div class="up-gates">${way('data-bw-method="dasar"', 'Dasar', 'Apps Script dan Google Sheets. Cukup akun Google.', false, 'Disarankan')}
          ${way('data-bw-by="pack"', 'Paket siap pakai', 'Gabungan hybrid yang sudah dipilihkan.', bwState.methodBy === 'pack')}
          ${way('data-bw-by="rakit"', 'Rakit sendiri', 'Pilih frontend dan database-nya sendiri.', bwState.methodBy === 'rakit')}</div>`;
      }
      case 'pack': return `<div class="up-gates">${PACKS.map(p => {
        const s = parseStack(p.id);
        const f = FRONTS[s.front];
        return `<button type="button" class="up-gate stack-card${f.good ? ' is-open' : ''}" data-bw-method="${p.id}"${bwState.method === p.id ? ' aria-current="true"' : ''}>
          <span class="stack-top"><strong>${p.title}</strong><em>${f.tag}</em></span><small>${p.fit}. Sekitar ${scaleOf(s).users} pengguna bersamaan.</small>
          <span class="stack-parts">${stackRows(s).filter(([k]) => k !== 'File').map(([k, v]) => `<span><small>${k}</small><b>${v}</b></span>`).join('')}</span></button>`;
      }).join('')}</div>`;
      case 'rakit': {
        const s = parseStack(bwState.method) || parseStack(PACKS[0].id);
        const row = (label, inner) => `<div class="stack-row" role="group" aria-label="${label}"><strong>${label}</strong><div>${inner}</div></div>`;
        const pick = (part, label, options) => row(label, options
          .map(([value, name, tag, on]) => `<button type="button" data-bw-part="${part}" data-bw-value="${value}" aria-pressed="${on}"><b>${name}</b><small>${tag}</small></button>`).join(''));
        const fixed = (label, name, note) => row(label, `<p><b>${name}</b><small>${note}</small></p>`);
        return pick('front', 'Frontend', Object.entries(FRONTS).map(([id, f]) => [id, f.short, f.tag, s.front === id]))
          + fixed('Backend', 'Apps Script', 'Dipakai semua rakitan')
          + pick('db', 'Database', Object.entries(DBS).map(([id, x]) => [id, x.name, x.tag, s.db === id]))
          + fixed('File', 'Google Drive', 'Foto dan dokumen')
          + pick('live', 'Layar langsung', [['tidak', 'Tidak', 'Muat ulang biasa', !s.live], ['ya', 'Firebase', 'Berubah sendiri', s.live]]);
      }
      case 'skala': return scaleTable(parseStack(bwState.method) || { db: 'sheets' });
      case 'prd-chat': return mainBtn('data-bw-send="prd-init"', `Buka ${ai}`) + quietBtn('data-bw-copy="prd-init"', 'Salin prompt saja');
      case 'prd-save': return pasteBox('prdText', 'PRD dari ARCHON', 'Tempel PRD di sini', true)
        + quietBtn('data-bw-send="prd-rec"', 'Bingung menjawab? Isi “pakai rekomendasi”');
      case 'pin': return `${mainBtn('data-bw-pin="1"', 'Buka Pinterest')}
        <input type="text" class="scene-input" data-bw-field="pinterestQuery" aria-label="Kata kunci Pinterest" value="${esc(bwState.pinterestQuery)}" placeholder="Kata kunci lain (opsional)" autocomplete="off">`;
      case 'design': return mainBtn('data-bw-send="stitch-1"', `Buka ${ai}`) + quietBtn('data-bw-copy="stitch-1"', 'Salin prompt saja');
      case 'design-save': return pasteBox('designMd', 'Isi DESIGN.md', 'Tempel DESIGN.md di sini', true);
      case 'prompt': return mainBtn('data-bw-send="stitch-2"', `Buka ${ai}`) + quietBtn('data-bw-copy="stitch-2"', 'Salin prompt saja');
      case 'prompt-save': return pasteBox('stitchMasterPrompt', 'Prompt Google Stitch', 'Tempel prompt bahasa Inggris di sini', false);
      case 'stitch': return `${mainBtn('data-bw-stitch-open="https://stitch.withgoogle.com"', 'Buka Google Stitch')}
        <div class="bw-actions-2">
          <button type="button" class="bw-btn-sub" data-bw-copy="raw-design"${bwState.designMd.trim() ? '' : ' disabled'}>Salin DESIGN.md</button>
          <button type="button" class="bw-btn-sub" data-bw-copy="raw-stitch"${bwState.stitchMasterPrompt.trim() ? '' : ' disabled'}>Salin prompt</button>
        </div>
        ${quietBtn('data-bw-copy="stitch-continue"', 'Ada layar yang kurang? Salin prompt lanjutan')}`;
      case 'build': return `${mainBtn('data-bw-send="build-init"', `Buka ${ai}`)}${quietBtn('data-bw-copy="build-init"', 'Salin prompt saja')}
        ${bwState.ai.build === 'claude' ? '<p class="scene-note">Di Claude, pastikan Code execution aktif di Settings, Capabilities.</p>' : ''}`;
      case 'acc-kode': return mainBtn('data-bw-acc="acc-kode"', 'Setujui Kode.gs') + quietBtn('data-bw-acc="lanjut-kode"', 'Kodenya terpotong, minta lanjutkan');
      case 'acc-index': return mainBtn('data-bw-acc="acc-index"', 'Setujui tampilan') + quietBtn('data-bw-acc="fix-index"', 'Belum cocok, minta revisi');
      case 'files': {
        const check = inspectSantrimanFiles(bwState.kodeGs, bwState.indexHtml);
        const wrong = hybridProblems();
        const badge = (ok, name) => `<span class="${ok ? 'bw-badge-ok' : 'bw-badge-warn'}">${ok ? `✓ ${name}` : `${name} belum ada`}</span>`;
        return `${codeDrop()}
        <div class="bw-checks">${badge(check.kodeChecks.present, 'Kode.gs')}${badge(check.indexChecks.present, 'Index.html')}</div>
        ${check.kodeChecks.present && check.indexChecks.present && check.warnings.length ? `<p class="scene-note is-warn">${esc(check.warnings.join(' '))}</p>` : ''}
        ${wrong.length ? `<p class="scene-note is-warn">${esc(wrong.join(' '))}</p>${mainBtn('data-bw-send="fix-hybrid"', `Minta ${esc(aiLabelOf(bwState.ai.build))} memperbaiki`)}` : ''}
        <details class="scene-more"><summary>Tempel manual</summary>
          ${pasteBox('kodeGs', 'Isi Kode.gs', 'Isi Kode.gs', false)}${pasteBox('indexHtml', 'Isi Index.html', 'Isi Index.html', false)}
        </details>`;
      }
      case 'aman': return safetyView(checkSafety(cleanCodeFence(bwState.kodeGs), cleanCodeFence(bwState.indexHtml)), {
        fix: mainBtn('data-bw-safe="1"', `Minta ${ai} memperbaiki`),
        sent: bwState.safeSent ? `<p class="scene-note">Lampirkan dua file yang baru terunduh di ${ai}, lalu klik Kirim. Setelah selesai, masukkan hasilnya di sini.</p>${codeDrop()}` : '',
      });
      case 'masalah': {
        const t = troubleApp();
        return `<div class="bw-chips">${COMMON_TROUBLES.map(x => `<button type="button" class="bw-chip" data-bw-trouble-pick="${x}">${x}</button>`).join('')}</div>
        <textarea class="bw-textarea" data-bw-field="trouble" aria-label="Pesan error atau masalahmu" placeholder="Contoh: TypeError: Cannot read properties of null">${esc(bwState.trouble)}</textarea>
        <div id="trouble-answer" aria-live="polite">${troubleView()}</div>
        ${mainBtn('data-bw-ask="1"', `Tanya ${ai}`)}${t.kodeGs && t.indexHtml ? quietBtn('data-bw-newcode="1"', 'Sudah dapat kode baru? Pasang di sini') : ''}`;
      }
      case 'deploy': return troubleLink();
      case 'sheet': return mainBtn('data-bw-sheets-open="https://sheets.new"', 'Buat Spreadsheet baru');
      case 'paste-kode': return mainBtn('data-bw-copy="g6-kode"', 'Salin Kode.gs') + troubleLink();
      case 'paste-index': return mainBtn('data-bw-copy="g6-index"', 'Salin Index.html') + quietBtn('data-bw-copy="g6-index-name"', 'Salin nama “Index”') + troubleLink();
      case 'url': return `<input type="url" class="scene-input" data-bw-field="gasExecUrl" aria-label="URL aplikasi" value="${esc(bwState.gasExecUrl)}" placeholder="https://script.google.com/macros/s/.../exec">${troubleLink()}`;
      case 'done': {
        const url = urlCheck();
        return `<p class="scene-ok">${esc(bwState.appIdea || 'Web app Santriverse')}</p>
        ${url.ok ? mainBtn(`data-bw-open-url="${esc(url.clean)}"`, 'Buka aplikasimu') : ''}
        <div class="scene-links">${url.ok ? quietBtn('data-up="door"', 'Ada pintu rahasia di sini') : ''}${quietBtn('data-bw-new-quest="1"', 'Bikin aplikasi lagi')}${troubleLink()}${quietBtn('data-bw-open-catalog="1"', 'Lihat semua skill')}</div>`;
      }
      default: return '';
    }
  }

  /** `dir` 1/-1 menggeser scene lama keluar; 0 hanya menyegarkan isi scene yang sama. */
  async function renderScene(dir = 0) {
    const wrap = $('#bw-stage');
    if (!wrap || typeof BASIC_SCENES === 'undefined') return;
    const seq = ++sceneSeq;
    const sc = sceneNow();
    const ai = sc.stage ? esc(aiLabelOf(bwState.ai[sc.stage])) : '';
    const { item, installed } = sc.skill ? await skillInstallStatusFor(coreSkillBy(sc.skill), bwState.ai[sc.stage]) : { item: null, installed: false };
    if (seq !== sceneSeq) return; // sudah ada render yang lebih baru
    sceneInstalled = installed;
    const body = sc.skill ? skillSceneBody(sc, item, installed) : sc.track ? upgrade.body(sc, ai) : sceneBody(sc, ai);
    const fill = (t) => esc(t).replaceAll('{ai}', ai);
    const ready = sc.skill && (installed || bwState[sc.bypass]);
    const old = dir && typeof wrap.insertAdjacentHTML === 'function' ? wrap.querySelector('.scene:not(.is-leaving)') : null;

    const html = `<div class="scene${dir ? ' is-entering' : ''}${ready ? ' is-done' : ''}" data-scene="${sc.id}" style="--dir:${dir || 1}">
      <div class="scene-art">${upgrade.art(sc) || sceneArt(sc.art, ai)}</div>
      <h2 class="scene-title" tabindex="-1">${fill(sc.title)}</h2>
      <p class="scene-text">${fill(sc.text)}</p>
      <div class="scene-body">${body}</div>
      <p id="scene-need" class="scene-need" role="status"></p>
    </div>`;
    if (old) {
      wrap.querySelectorAll('.is-leaving').forEach(el => el.remove());
      old.classList.remove('is-entering');
      old.classList.add('is-leaving');
      old.style.setProperty('--dir', dir);
      old.inert = true;
      wrap.insertAdjacentHTML('afterbegin', html);
      setTimeout(() => old.remove(), LEAVE_MS);
    } else {
      wrap.innerHTML = html;
    }
    syncSceneNav();
    if (dir && document.hasFocus?.()) wrap.querySelector('.scene-title')?.focus?.({ preventScroll: true });
    if (dir && typeof window.scrollTo === 'function') window.scrollTo(0, 0);
  }

  const hybridProblems = () => methodProblems(bwState.method, cleanCodeFence(bwState.kodeGs), cleanCodeFence(bwState.indexHtml));

  const basicGaps = () => safetyGaps(checkSafety(cleanCodeFence(bwState.kodeGs), cleanCodeFence(bwState.indexHtml)));

  function promptForBasicAction(key) {
    if (key === 'fix-hybrid') return { ai: bwState.ai.build, text: fixPrompt('Kode.gs dan Index.html', hybridProblems(), ' Ikuti KONTRAK HYBRID di awal chat.'), label: 'Prompt perbaikan' };
    if (key === 'prd-init') return { ai: bwState.ai.prd, text: buildGate2PrdPrompt(bwState), label: 'Prompt ARCHON' };
    if (key === 'prd-rec') return { ai: bwState.ai.prd, text: 'pakai rekomendasi', label: 'Jawaban rekomendasi' };
    if (key === 'stitch-1') return { ai: bwState.ai.stitch, text: buildGate3DesignPrompt(bwState), label: 'Prompt Stitch 1/2' };
    if (key === 'stitch-2') return { ai: bwState.ai.stitch, text: buildGate3StitchPackPrompt(bwState), label: 'Prompt Stitch 2/2 + PRD' };
    if (key === 'build-init') return { ai: bwState.ai.build, text: buildGate5ClaudePrompt(bwState), label: 'Prompt BUILD Santriman' };
    if (key === 'raw-design') return { ai: null, text: bwState.designMd.trim(), label: 'DESIGN.md' };
    if (key === 'raw-stitch') return { ai: null, text: bwState.stitchMasterPrompt.trim(), label: 'Prompt Stitch' };
    if (key === 'stitch-continue') return { ai: null, text: STITCH_CONTINUE_PROMPT, label: 'Prompt lanjutan' };
    if (key === 'g6-kode') return { ai: null, text: cleanCodeFence(bwState.kodeGs), label: 'Kode.gs' };
    if (key === 'g6-index-name') return { ai: null, text: 'Index', label: 'Nama "Index"' };
    if (key === 'g6-index') return { ai: null, text: cleanCodeFence(bwState.indexHtml), label: 'Index.html' };
    return null;
  }

  async function handleGate6Files(fileList) {
    let loaded = 0;
    for (const file of Array.from(fileList || [])) {
      const lower = file.name.toLowerCase().replace(/(\.(?:gs|js|html?))\.txt$/, '$1');
      if (lower.endsWith('.zip')) {
        try {
          const entries = await readZip(await file.arrayBuffer());
          const dec = new TextDecoder('utf-8');
          for (const e of entries) {
            const p = e.path.toLowerCase();
            if (p.endsWith('.gs') && !p.includes('__macosx')) { bwState.kodeGs = cleanCodeFence(dec.decode(e.bytes)); loaded++; }
            else if ((p.endsWith('index.html') || p.endsWith('.html')) && !p.includes('__macosx')) { bwState.indexHtml = cleanCodeFence(dec.decode(e.bytes)); loaded++; }
          }
        } catch (err) {
          showNotice(err?.message || 'Gagal membaca ZIP.', 'error');
        }
      } else {
        const text = cleanCodeFence(await file.text());
        if (lower.endsWith('.gs') || lower.endsWith('.js')) { bwState.kodeGs = text; loaded++; }
        else if (lower.endsWith('.html') || lower.endsWith('.htm')) { bwState.indexHtml = text; loaded++; }
      }
    }
    if (loaded) {
      saveBasicWizardState();
      const bad = !inspectSantrimanFiles(bwState.kodeGs, bwState.indexHtml).ready || hybridProblems().length;
      if (sceneNow().id === 'aman') {
        if (bad) return goScene('files', -1); // catatannya ditampilkan di sana
        await renderScene();
        if (!basicGaps().length) completeScene();
        return;
      }
      bwState.safeSent = false;
      await renderScene();
      // Ada peringatan? Biarkan terbaca dulu; member menekan Lanjut sendiri.
      const check = inspectSantrimanFiles(bwState.kodeGs, bwState.indexHtml);
      if (check.ready && !check.warnings.length && !hybridProblems().length) completeScene();
    } else {
      showNotice('Pilih file Kode.gs (.gs), Index.html (.html), atau .zip.', 'warn');
    }
  }

  let resetTimer = null;
  function disarmReset() {
    clearTimeout(resetTimer);
    const btn = $('#bw-reset');
    delete btn.dataset.armed;
    btn.textContent = 'Mulai ulang';
  }
  $('#bw-reset')?.addEventListener('click', async () => {
    const btn = $('#bw-reset');
    if (!btn.dataset.armed) { // PRD dan kode yang sudah ditempel ikut terhapus: minta klik kedua
      btn.dataset.armed = '1';
      btn.textContent = 'Hapus progres?';
      resetTimer = setTimeout(disarmReset, 3500);
      return;
    }
    disarmReset();
    bwState = defaultBasicState();
    await goScene(bwState.scene, -1);
  });

  const SENT_FLAGS = { 'prd-init': 'prdSent', 'stitch-1': 'stitch1Sent', 'stitch-2': 'stitch2Sent', 'build-init': 'buildSent' };
  const ACC_FLAGS = { 'acc-kode': 'kodeAccDone', 'acc-index': 'indexAccDone' };

  $('#bw-stage')?.addEventListener('click', async (e) => {
    const presetBtn = e.target.closest('[data-bw-idea-preset]');
    if (presetBtn) {
      bwState.appIdea = presetBtn.dataset.bwIdeaPreset;
      saveBasicWizardState();
      const inp = $('#bw-stage [data-bw-field="appIdea"]');
      if (inp) inp.value = bwState.appIdea;
      completeScene();
      return;
    }
    if (e.target.closest('[data-bw-trouble]')) return openTrouble();
    const pickBtn = e.target.closest('[data-bw-trouble-pick]');
    if (pickBtn) {
      bwState.trouble = pickBtn.dataset.bwTroublePick;
      saveBasicWizardState();
      await renderScene();
      $(`#bw-stage [data-bw-trouble-pick="${bwState.trouble}"]`)?.focus?.();
      return;
    }
    if (e.target.closest('[data-bw-ask]')) {
      const t = troubleAnswer();
      const prompt = errorPrompt({ name: t.name, text: t.text, scene: t.scene, ai: aiLabelOf(bwState.ai.build), kode: t.kodeGs, attached: t.attach });
      await (t.attach ? sendCode(prompt, { kodeGs: t.kodeGs, indexHtml: t.indexHtml }) : sendPromptToAiTab(bwState.ai.build, prompt, 'Pertanyaan'));
      return;
    }
    if (e.target.closest('[data-bw-newcode]')) {
      const to = leaveTrouble();
      // Sudah online: pasang lewat jalur pembaruan. Belum: masukkan lagi filenya di alur dasar.
      if (upgradeSceneById(to)) { setScene(to); return upgrade.updateNow(true); }
      return urlCheck().ok ? upgrade.updateNow() : goScene('files', -1);
    }
    if (e.target.closest('[data-bw-safe]')) {
      await sendCode(safetyPrompt(bwState.appIdea, basicGaps(), { hybrid: bwState.method !== 'dasar' }), { kodeGs: bwState.kodeGs, indexHtml: cleanCodeFence(bwState.indexHtml) });
      bwState.safeSent = true;
      saveBasicWizardState();
      if (sceneNow().id === 'aman') await renderScene();
      return;
    }
    const methodBtn = e.target.closest('[data-bw-method]');
    if (methodBtn) {
      bwState.method = methodBtn.dataset.bwMethod;
      if (bwState.method === 'dasar') bwState.methodBy = '';
      await goScene(bwState.method === 'dasar' ? 'prd-chat' : 'skala', 1);
      return;
    }
    const byBtn = e.target.closest('[data-bw-by]');
    if (byBtn) {
      bwState.methodBy = byBtn.dataset.bwBy;
      if (bwState.methodBy === 'rakit' && bwState.method === 'dasar') bwState.method = PACKS[0].id;
      await goScene(bwState.methodBy, 1);
      return;
    }
    const partBtn = e.target.closest('[data-bw-part]');
    if (partBtn) {
      const { bwPart: part, bwValue: value } = partBtn.dataset;
      bwState.method = stackId({ ...parseStack(bwState.method), [part]: part === 'live' ? value === 'ya' : value });
      saveBasicWizardState();
      await renderScene();
      $(`#bw-stage [data-bw-part="${part}"][data-bw-value="${value}"]`)?.focus?.();
      return;
    }
    const aiBtn = e.target.closest('[data-bw-ai]');
    if (aiBtn) {
      bwState.ai[aiBtn.dataset.bwAi] = aiBtn.dataset.bwAiId;
      bwState[sceneNow().bypass] = false; // "Sudah terpasang" hanya berlaku untuk AI sebelumnya
      saveBasicWizardState();
      await renderScene();
      $(`#bw-stage [data-bw-ai-id="${bwState.ai[aiBtn.dataset.bwAi]}"]`)?.focus?.();
      return;
    }
    if (e.target.closest('[data-bw-new-quest]')) {
      if (!await upgrade.keep()) return; // aplikasi yang selesai masuk koleksi dulu
      const { ai, archonBypassInstall, stitchBypassInstall, buildBypassInstall, hybridBypassInstall } = bwState;
      bwState = { ...defaultBasicState(), ai, archonBypassInstall, stitchBypassInstall, buildBypassInstall, hybridBypassInstall };
      await goScene('idea', 1);
      return;
    }
    if (e.target.closest('[data-bw-open-catalog]')) {
      only(catalogSection);
      await renderCatalog();
      return;
    }
    const instBtn = e.target.closest('[data-bw-install]');
    if (instBtn) {
      const sk = coreSkillBy(instBtn.dataset.bwInstall);
      const plat = instBtn.dataset.bwPlatform || sk?.defaultAi || 'gemini';
      const item = findCatalogSkill(catalogItems, sk, plat);
      if (!item) return showNotice('Skill tidak ditemukan di katalog.', 'warn');
      requestInstall(item, plat, {}, sceneNow().id);
      return;
    }
    const dlBtn = e.target.closest('[data-bw-download]');
    if (dlBtn) {
      const sk = coreSkillBy(dlBtn.dataset.bwDownload);
      const plat = dlBtn.dataset.bwPlatform || sk?.defaultAi || 'gemini';
      const item = findCatalogSkill(catalogItems, sk, plat);
      if (item) downloadItem(item, dlBtn, plat);
      return;
    }
    // Tombol yang membuka situs: catat, buka, lalu scene bergeser atau menunggu konfirmasi member.
    const pinBtn = e.target.closest('[data-bw-pin]');
    const stitchOpenBtn = e.target.closest('[data-bw-stitch-open]');
    if (pinBtn || stitchOpenBtn) {
      bwState[pinBtn ? 'pinOpened' : 'stitchOpened'] = true;
      saveBasicWizardState();
      syncSceneNav();
      navigateBrowser(pinBtn ? buildPinterestSearchUrl(bwState.appIdea, bwState.pinterestQuery) : stitchOpenBtn.dataset.bwStitchOpen);
      return;
    }
    const sheetsOpenBtn = e.target.closest('[data-bw-sheets-open]');
    if (sheetsOpenBtn) {
      bwState.sheetsOpened = true;
      saveBasicWizardState();
      navigateBrowser(sheetsOpenBtn.dataset.bwSheetsOpen);
      completeScene();
      return;
    }
    const openUrlBtn = e.target.closest('[data-bw-open-url]');
    if (openUrlBtn) {
      navigateBrowser(openUrlBtn.dataset.bwOpenUrl);
      return;
    }
    const sendBtn = e.target.closest('[data-bw-send]');
    const copyBtn = e.target.closest('[data-bw-copy]');
    if (sendBtn || (copyBtn && !copyBtn.disabled)) {
      const act = sendBtn ? sendBtn.dataset.bwSend : copyBtn.dataset.bwCopy;
      const from = sceneNow().id;
      const p = promptForBasicAction(act);
      if (!p?.text) return;
      if (sendBtn) await sendPromptToAiTab(p.ai, p.text, p.label);
      else await copyToClipboard(p.text, p.label);
      if (SENT_FLAGS[act]) {
        bwState[SENT_FLAGS[act]] = true;
        saveBasicWizardState();
        if (sceneNow().id === from) completeScene();
      }
      return;
    }
    const accBtn = e.target.closest('[data-bw-acc]');
    if (accBtn) {
      const id = accBtn.dataset.bwAcc;
      const from = sceneNow().id;
      const cmd = SANTRIMAN_ACC_COMMANDS.find(c => c.id === id);
      if (cmd) await sendPromptToAiTab(bwState.ai.build, cmd.text, cmd.label);
      if (ACC_FLAGS[id]) {
        bwState[ACC_FLAGS[id]] = true;
        saveBasicWizardState();
        if (sceneNow().id === from) completeScene();
      }
      return;
    }
    const upBtn = e.target.closest('[data-bw-upload]');
    if (upBtn) {
      const field = upBtn.dataset.bwUpload;
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = '.md,.txt,text/markdown,text/plain';
      inp.onchange = async () => {
        const f = inp.files?.[0];
        if (!f) return;
        bwState[field] = await f.text();
        saveBasicWizardState();
        await renderScene();
        showNotice(`${f.name} dimuat.`, 'good');
      };
      inp.click();
      return;
    }
    const drop = e.target.closest('#bw-g6-drop');
    if (drop && e.target.id !== 'bw-g6-file') {
      $('#bw-g6-file')?.click();
    }
  });

  $('#bw-stage')?.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    if (e.target.id === 'bw-g6-drop') { e.preventDefault(); $('#bw-g6-file')?.click(); return; }
    if (e.key === 'Enter' && e.target.matches?.('.scene-input') && sceneNow().id !== 'pin') { e.preventDefault(); nextScene(); }
  });

  $('#bw-stage')?.addEventListener('change', (e) => {
    const fileInp = e.target.closest('#bw-g6-file');
    if (!fileInp?.files?.length) return;
    handleGate6Files([...fileInp.files]);
    fileInp.value = '';
  });

  $('#bw-stage')?.addEventListener('input', (e) => {
    const fld = e.target.closest('[data-bw-field]');
    if (!fld) return;
    bwState[fld.dataset.bwField] = fld.value;
    saveBasicWizardState();
    if (fld.dataset.bwField === 'trouble') $('#trouble-answer').innerHTML = troubleView();
    const msg = $('#scene-need');
    if (msg) msg.textContent = fld.dataset.bwField === 'gasExecUrl' && fld.value ? urlCheck().error || '' : '';
    syncSceneNav();
  });

  $('#bw-stage')?.addEventListener('dragover', (e) => {
    const drop = e.target.closest('#bw-g6-drop');
    if (drop) { e.preventDefault(); drop.classList.add('drag-over'); }
  });
  $('#bw-stage')?.addEventListener('dragleave', (e) => {
    const drop = e.target.closest('#bw-g6-drop');
    if (drop) drop.classList.remove('drag-over');
  });
  $('#bw-stage')?.addEventListener('drop', (e) => {
    const drop = e.target.closest('#bw-g6-drop');
    if (!drop) return;
    e.preventDefault();
    drop.classList.remove('drag-over');
    if (e.dataTransfer?.files?.length) handleGate6Files(e.dataTransfer.files);
  });

  // ── Workflow Autopilot & Drop ZIP File Station (Premium-only) ─────────────
  const WF_STORAGE_KEY = 'workflow_state_v1';
  let wfState = { activeId: null, vars: {}, done: {} };
  let wfLoaded = false;
  let managedNavTabId = null;

  async function loadWorkflowState() {
    if (wfLoaded) return wfState;
    try {
      const res = await chrome.storage.local.get(WF_STORAGE_KEY);
      const savedState = res?.[WF_STORAGE_KEY];
      if (savedState && typeof savedState === 'object') {
        wfState = {
          activeId: typeof savedState.activeId === 'string' ? savedState.activeId : null,
          vars: savedState.vars && typeof savedState.vars === 'object' ? savedState.vars : {},
          done: savedState.done && typeof savedState.done === 'object' ? savedState.done : {},
        };
      }
    } catch { /* ignore storage errors */ }
    wfLoaded = true;
    return wfState;
  }

  async function saveWorkflowState() {
    try { await chrome.storage.local.set({ [WF_STORAGE_KEY]: wfState }); } catch { /* ignore */ }
  }

  async function navigateBrowser(url) {
    if (typeof isAllowedWorkflowUrl === 'function' && !isAllowedWorkflowUrl(url)) {
      showNotice('URL langkah tidak valid (wajib HTTPS).', 'warn');
      return;
    }
    try {
      if (managedNavTabId !== null && typeof chrome.tabs?.update === 'function') {
        try {
          const updated = await chrome.tabs.update(managedNavTabId, { url, active: true });
          if (updated?.id) {
            managedNavTabId = updated.id;
            return;
          }
        } catch {
          managedNavTabId = null;
        }
      }
      const created = await chrome.tabs.create({ url, active: true });
      if (created?.id) managedNavTabId = created.id;
    } catch {
      showNotice('Gagal membuka halaman di browser.', 'error');
    }
  }

  async function copyToClipboard(text, label) {
    try {
      await navigator.clipboard.writeText(text);
      showNotice(`${label || 'Teks'} disalin ke clipboard.`, 'good');
      return true;
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        showNotice(`${label || 'Teks'} disalin ke clipboard.`, 'good');
        return true;
      } catch {
        showNotice('Gagal menyalin otomatis. Salin manual dari kotak kode.', 'warn');
        return false;
      }
    }
  }

  function renderWorkflowPicker() {
    if (typeof WORKFLOWS === 'undefined') return;
    hide($('#wf-runner'));
    show($('#wf-picker'));
    $('#wf-list').innerHTML = WORKFLOWS.map(wf => {
      const prog = workflowProgress(wf, wfState.done[wf.id] || {});
      const progText = prog.done ? `${prog.done}/${prog.total} selesai (${prog.percent}%)` : `${prog.total} langkah`;
      return `<button type="button" class="wf-pick-card" data-wf-id="${esc(wf.id)}">
        <div class="wf-header-row">
          <span class="wf-badge">${esc(wf.badge)}</span>
          <span class="wf-duration">${esc(wf.duration)}</span>
        </div>
        <div class="wf-pick-title">${esc(wf.title)}</div>
        <p class="wf-pick-desc">${esc(wf.summary)}</p>
        <div class="wf-pick-foot">
          <span class="${prog.done ? 'wf-pick-prog' : ''}">${esc(progText)}</span>
          <span>Mulai →</span>
        </div>
      </button>`;
    }).join('');
  }

  function renderStationUI() {
    const box = $('#wf-station-box');
    const dropzone = $('#wf-dropzone');
    const activeWrap = $('#wf-station-active');
    const clearBtn = $('#wf-zip-clear');
    const wf = getWorkflowById(wfState.activeId);
    if (!wf?.hasFileStation) {
      hide(box);
      return;
    }
    show(box);
    if (!stationState) {
      show(dropzone);
      hide(activeWrap);
      hide(clearBtn);
      return;
    }
    hide(dropzone);
    show(activeWrap);
    show(clearBtn);
    const { files, doneMap, activeIndex, fileName } = stationState;
    const doneCount = files.filter(f => doneMap[f.id]).length;
    const allDone = doneCount === files.length;
    const current = files[activeIndex] || files[0];

    const topCard = allDone
      ? `<div class="fs-current all-done">
          <div class="fs-meta"><span>${esc(fileName)}</span><strong>${doneCount}/${files.length} selesai</strong></div>
          <p class="fs-name">Semua file backend sudah ditempel ✓</p>
          <p class="fs-note">Lanjut ke langkah berikutnya: isi Properti Skrip &amp; jalankan fungsi setup awal.</p>
        </div>`
      : `<div class="fs-current">
          <div class="fs-meta"><span>Berkas ${activeIndex + 1} dari ${files.length}</span><strong>${doneCount}/${files.length} selesai</strong></div>
          <p class="fs-name">${esc(current.baseName)}</p>
          <p class="fs-note">${esc(current.note)} (${current.lines} baris)</p>
          <div class="fs-actions">
            <button type="button" class="wf-btn-act wf-btn-copy" data-fs-action="copy-name">① Salin nama</button>
            <button type="button" class="wf-btn-act wf-btn-open" data-fs-action="copy-content">② Salin isi</button>
            <button type="button" class="wf-btn-act btn-step-done" data-fs-action="mark-done">③ Sudah ditempel, lanjut →</button>
          </div>
        </div>`;

    const listHtml = files.map((f, idx) => {
      const done = Boolean(doneMap[f.id]);
      const cls = `fs-item${idx === activeIndex && !allDone ? ' is-active' : ''}${done ? ' is-done' : ''}`;
      return `<button type="button" class="${cls}" data-fs-select="${idx}">
        <span class="fs-item-name">${done ? '✓ ' : `${idx + 1}. `}${esc(f.baseName)}</span>
        <span>${f.lines} brs</span>
      </button>`;
    }).join('');

    activeWrap.innerHTML = `${topCard}<div class="fs-list">${listHtml}</div>`;
  }

  function renderWorkflowStages(wf) {
    const rawVars = wfState.vars[wf.id] || {};
    const derived = computeDerivedVars(rawVars);
    const doneMap = wfState.done[wf.id] || {};
    const prog = workflowProgress(wf, doneMap);

    $('#wf-prog-text').textContent = `${prog.done} dari ${prog.total} langkah selesai`;
    $('#wf-prog-pct').textContent = `${prog.percent}%`;
    $('#wf-prog-fill').style.width = `${prog.percent}%`;

    // Inline field validation hints (without rebuilding inputs so focus stays intact)
    const gasMsg = $('#wf-msg-gasUrl');
    if (gasMsg) {
      if (!rawVars.gasUrl) {
        gasMsg.textContent = '';
        gasMsg.className = 'wf-field-msg';
      } else if (derived.gasUrlValid) {
        gasMsg.textContent = '✓ Format URL /exec valid.';
        gasMsg.className = 'wf-field-msg ok';
      } else {
        gasMsg.textContent = derived.gasUrlError;
        gasMsg.className = 'wf-field-msg err';
      }
    }
    const cidMsg = $('#wf-msg-clientId');
    if (cidMsg) {
      cidMsg.textContent = derived.clientIdWarning || '';
      cidMsg.className = derived.clientIdWarning ? 'wf-field-msg err' : 'wf-field-msg';
    }

    $('#wf-stages').innerHTML = wf.stages.map(stage => {
      const stepsHtml = stage.steps.map(step => {
        const checked = Boolean(doneMap[step.id]);
        const title = fillTemplate(step.title, derived);
        const desc = fillTemplate(step.desc, derived);
        const tip = step.tip ? fillTemplate(step.tip, derived) : '';
        const openUrl = step.openUrlTpl ? fillTemplate(step.openUrlTpl, derived) : (step.openUrl || '');
        const openLabel = step.openLabel ? fillTemplate(step.openLabel, derived) : 'Buka di Browser ↗';
        const copyText = step.copyTpl ? fillTemplate(step.copyTpl, derived) : '';
        const copyLabel = step.copyLabel ? fillTemplate(step.copyLabel, derived) : 'Salin';
        const disableOpen = Boolean(step.requiresValidGas && !derived.gasUrlValid) || (openUrl && !isAllowedWorkflowUrl(openUrl));

        const bulletsHtml = Array.isArray(step.bullets) && step.bullets.length
          ? `<ul class="wf-bullets">${step.bullets.map(b => `<li>${esc(fillTemplate(b, derived))}</li>`).join('')}</ul>`
          : '';
        const codeHtml = copyText ? `<pre class="wf-code">${esc(copyText)}</pre>` : '';
        const actions = [];
        if (openUrl || step.requiresValidGas) {
          actions.push(`<button type="button" class="wf-btn-act wf-btn-open" data-wf-open="${esc(openUrl)}"${disableOpen ? ' disabled title="Isi URL /exec valid di Data Proyek dulu"' : ''}>${esc(openLabel)}</button>`);
        }
        if (copyText) {
          actions.push(`<button type="button" class="wf-btn-act wf-btn-copy" data-wf-copy-step="${esc(step.id)}" data-wf-copy-label="${esc(copyLabel)}">${esc(copyLabel)}</button>`);
        }

        return `<article class="wf-step${checked ? ' is-done' : ''}" data-step-id="${esc(step.id)}">
          <div class="wf-step-top">
            <input type="checkbox" class="wf-step-check" id="chk-${esc(step.id)}" data-wf-check="${esc(step.id)}"${checked ? ' checked' : ''}>
            <div class="wf-step-body">
              <label class="wf-step-title" for="chk-${esc(step.id)}">${esc(title)}</label>
              <p class="wf-step-desc">${esc(desc)}</p>
              ${bulletsHtml}
              ${codeHtml}
              ${actions.length ? `<div class="wf-step-actions">${actions.join('')}</div>` : ''}
              ${tip ? `<p class="wf-tip">${esc(tip)}</p>` : ''}
            </div>
          </div>
        </article>`;
      }).join('');

      return `<div class="wf-stage">
        <div class="wf-stage-head"><span class="wf-stage-code">${esc(stage.code)}</span><span>${esc(stage.title)}</span></div>
        ${stepsHtml}
      </div>`;
    }).join('');
  }

  function renderWorkflowRunner(wfId) {
    const wf = getWorkflowById(wfId);
    if (!wf) {
      wfState.activeId = null;
      renderWorkflowPicker();
      return;
    }
    wfState.activeId = wf.id;
    hide($('#wf-picker'));
    show($('#wf-runner'));
    $('#wf-badge').textContent = wf.badge;
    $('#wf-duration').textContent = wf.duration;
    $('#wf-title').textContent = wf.title;
    $('#wf-summary').textContent = wf.summary;

    const rawVars = wfState.vars[wf.id] || {};
    $('#wf-fields').innerHTML = (wf.fields || []).map(f => {
      const val = rawVars[f.key] ?? (f.options?.[0]?.value || '');
      if (f.type === 'select') {
        const opts = (f.options || []).map(o => `<option value="${esc(o.value)}"${String(val) === String(o.value) ? ' selected' : ''}>${esc(o.label)}</option>`).join('');
        return `<div class="wf-field">
          <label for="wff-${esc(f.key)}">${esc(f.label)}</label>
          <select id="wff-${esc(f.key)}" data-wf-field="${esc(f.key)}">${opts}</select>
        </div>`;
      }
      return `<div class="wf-field">
        <label for="wff-${esc(f.key)}">${esc(f.label)}</label>
        <input id="wff-${esc(f.key)}" type="${esc(f.type || 'text')}" data-wf-field="${esc(f.key)}" value="${esc(val)}" placeholder="${esc(f.placeholder || '')}" autocomplete="off">
        ${f.key === 'gasUrl' || f.key === 'clientId' ? `<p id="wf-msg-${esc(f.key)}" class="wf-field-msg"></p>` : ''}
      </div>`;
    }).join('');

    renderStationUI();
    renderWorkflowStages(wf);
  }

  async function openWorkflowMode() {
    if (!currentSession?.token) return;
    await Promise.all([loadBasicWizardState(), loadWorkflowState()]);
    only(workflowSection);
    if (wfState.activeId && getWorkflowById(wfState.activeId)) {
      renderWorkflowRunner(wfState.activeId);
    } else {
      renderWorkflowPicker();
      await renderScene();
    }
  }

  $('#wf-list')?.addEventListener('click', (e) => {
    const card = e.target.closest('[data-wf-id]');
    if (!card) return;
    wfState.activeId = card.dataset.wfId;
    saveWorkflowState();
    renderWorkflowRunner(wfState.activeId);
  });

  $('#wf-back')?.addEventListener('click', () => {
    wfState.activeId = null;
    saveWorkflowState();
    renderWorkflowPicker();
    renderScene();
  });

  $('#wf-reset')?.addEventListener('click', () => {
    const wf = getWorkflowById(wfState.activeId);
    if (!wf) return;
    wfState.done[wf.id] = {};
    saveWorkflowState();
    renderWorkflowStages(wf);
    showNotice('Progres centang workflow direset.', 'info');
  });

  const onFieldChange = (e) => {
    const input = e.target.closest('[data-wf-field]');
    const wf = getWorkflowById(wfState.activeId);
    if (!input || !wf) return;
    wfState.vars[wf.id] = wfState.vars[wf.id] || {};
    wfState.vars[wf.id][input.dataset.wfField] = input.value;
    saveWorkflowState();
    renderWorkflowStages(wf);
  };
  $('#wf-fields')?.addEventListener('input', onFieldChange);
  $('#wf-fields')?.addEventListener('change', onFieldChange);

  $('#wf-stages')?.addEventListener('change', (e) => {
    const chk = e.target.closest('[data-wf-check]');
    const wf = getWorkflowById(wfState.activeId);
    if (!chk || !wf) return;
    wfState.done[wf.id] = wfState.done[wf.id] || {};
    wfState.done[wf.id][chk.dataset.wfCheck] = chk.checked;
    saveWorkflowState();
    renderWorkflowStages(wf);
  });

  $('#wf-stages')?.addEventListener('click', (e) => {
    const openBtn = e.target.closest('[data-wf-open]');
    if (openBtn && !openBtn.disabled) {
      navigateBrowser(openBtn.dataset.wfOpen);
      return;
    }
    const copyBtn = e.target.closest('[data-wf-copy-step]');
    if (copyBtn) {
      const wf = getWorkflowById(wfState.activeId);
      if (!wf) return;
      const stepId = copyBtn.dataset.wfCopyStep;
      let targetStep = null;
      for (const st of wf.stages) {
        const found = st.steps.find(s => s.id === stepId);
        if (found) { targetStep = found; break; }
      }
      if (!targetStep?.copyTpl) return;
      const derived = computeDerivedVars(wfState.vars[wf.id] || {});
      copyToClipboard(fillTemplate(targetStep.copyTpl, derived), copyBtn.dataset.wfCopyLabel || 'Kode');
    }
  });

  // Drop ZIP File Station handlers
  async function handleZipFile(file) {
    if (!file) return;
    try {
      const parsed = await parseProjectZip(await file.arrayBuffer());
      stationState = {
        fileName: file.name,
        files: parsed.files,
        doneMap: {},
        activeIndex: 0,
        frontendCount: parsed.frontendCount,
        hasConfigJs: parsed.hasConfigJs,
      };
      renderStationUI();
      showNotice(`File Station siap: ${parsed.files.length} file backend dimuat dari ${file.name}.`, 'good');
    } catch (err) {
      showNotice(err?.message || 'Gagal membaca file ZIP proyek.', 'error');
    }
  }

  const dropzone = $('#wf-dropzone');
  const zipInput = $('#wf-zip-input');
  if (dropzone && zipInput) {
    dropzone.addEventListener('click', () => zipInput.click());
    dropzone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); zipInput.click(); }
    });
    zipInput.addEventListener('change', () => {
      if (zipInput.files?.[0]) handleZipFile(zipInput.files[0]);
      zipInput.value = '';
    });
    dropzone.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('drag-over'); });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('drag-over'));
    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('drag-over');
      const file = e.dataTransfer?.files?.[0];
      if (file) handleZipFile(file);
    });
  }

  $('#wf-zip-clear')?.addEventListener('click', () => {
    stationState = null;
    renderStationUI();
  });

  $('#wf-station-active')?.addEventListener('click', (e) => {
    if (!stationState) return;
    const sel = e.target.closest('[data-fs-select]');
    if (sel) {
      stationState.activeIndex = Number(sel.dataset.fsSelect) || 0;
      renderStationUI();
      return;
    }
    const act = e.target.closest('[data-fs-action]');
    if (!act) return;
    const cur = stationState.files[stationState.activeIndex];
    if (!cur) return;
    if (act.dataset.fsAction === 'copy-name') {
      copyToClipboard(cur.copyName, `Nama "${cur.copyName}"`);
    } else if (act.dataset.fsAction === 'copy-content') {
      copyToClipboard(cur.content, `Isi ${cur.baseName}`);
    } else if (act.dataset.fsAction === 'mark-done') {
      stationState.doneMap[cur.id] = true;
      const nextIdx = nextPendingFileIndex(stationState.files, stationState.doneMap, stationState.activeIndex + 1);
      if (nextIdx >= 0) stationState.activeIndex = nextIdx;
      renderStationUI();
    }
  });

  // ── Logout ────────────────────────────────────────────────────────────────
  $('#logout-btn').addEventListener('click', async () => {
    try { await revokeSession(); } catch { /* best effort */ }
    currentSession = null;
    catalogItems = [];
    stationState = null;
    activeRun = null;
    hide($('#logout-btn'));
    only(loginSection);
    showNotice('Sesi berakhir.', 'info');
  });
})();
