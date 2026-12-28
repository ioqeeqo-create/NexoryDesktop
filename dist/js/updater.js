// ===== NEXORY AUTO-UPDATER (GitHub Releases · Silent Check · 1-Click Self-Update) =====
(() => {
  'use strict';

  const STYLE_ID = 'nexory-updater-styles';
  const BANNER_ID = 'nexory-update-banner';

  let deps = {
    toast: () => {},
  };

  const state = {
    info: null,
    checking: false,
    installing: false,
    progress: null,
    dismissedVersion: '',
    pollTimer: null,
  };

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function cleanNotesPreview(raw) {
    if (!raw) return 'Улучшения стабильности и новые возможности.';
    const lines = String(raw)
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#') && !l.startsWith('---'))
      .map((l) => l.replace(/^[-*•\d.)]+\s*/, '').replace(/\*\*(.*?)\*\*/g, '$1').replace(/`(.*?)`/g, '$1'));
    return lines.slice(0, 3).join(' · ') || 'Новые функции и исправления.';
  }

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent = `
      .nx-upd-banner {
        position: fixed;
        right: 20px;
        bottom: 80px;
        width: 356px;
        max-width: calc(100vw - 40px);
        z-index: 95;
        border-radius: 18px;
        background: rgba(14, 14, 18, .92);
        border: 1px solid rgba(255, 255, 255, .13);
        backdrop-filter: blur(26px);
        box-shadow: 0 22px 60px rgba(0, 0, 0, .65);
        padding: 16px 18px;
        color: var(--text-primary);
        display: flex;
        flex-direction: column;
        gap: 11px;
        transform: translateY(16px);
        opacity: 0;
        pointer-events: none;
        transition: opacity .24s ease, transform .26s cubic-bezier(.22, 1, .36, 1);
      }
      .nx-upd-banner.open {
        opacity: 1;
        transform: translateY(0);
        pointer-events: auto;
      }
      .nx-upd-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .nx-upd-title-wrap {
        display: flex;
        align-items: center;
        gap: 9px;
        min-width: 0;
      }
      .nx-upd-dot {
        width: 8px;
        height: 8px;
        border-radius: 999px;
        background: #22c55e;
        box-shadow: 0 0 10px rgba(34, 197, 94, .75);
        flex-shrink: 0;
      }
      .nx-upd-title {
        font-size: 14px;
        font-weight: 800;
        letter-spacing: -.01em;
      }
      .nx-upd-ver {
        font-family: var(--font-mono, monospace);
        font-size: 11.5px;
        font-weight: 700;
        padding: 2px 7px;
        border-radius: 999px;
        background: rgba(34, 197, 94, .16);
        color: #4ade80;
      }
      .nx-upd-notes {
        font-size: 12.5px;
        line-height: 1.45;
        color: var(--text-secondary);
        display: -webkit-box;
        -webkit-line-clamp: 3;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      .nx-upd-prog-wrap {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .nx-upd-prog-track {
        width: 100%;
        height: 6px;
        border-radius: 999px;
        background: rgba(255, 255, 255, .12);
        overflow: hidden;
      }
      .nx-upd-prog-fill {
        height: 100%;
        width: 0%;
        border-radius: 999px;
        background: #ffffff;
        transition: width .14s linear;
      }
      .nx-upd-prog-txt {
        font-size: 11.5px;
        color: var(--text-tertiary);
        font-family: var(--font-mono, monospace);
      }
      .nx-upd-acts {
        display: flex;
        align-items: center;
        gap: 8px;
        padding-top: 2px;
      }
      .nx-upd-primary {
        flex: 1;
        height: 36px;
        border-radius: 10px;
        background: #ffffff;
        color: #09090b;
        font-size: 13px;
        font-weight: 700;
        transition: opacity .14s ease;
      }
      .nx-upd-primary:hover { opacity: .9; }
      .nx-upd-primary:disabled { opacity: .55; cursor: default; }
      .nx-upd-later {
        height: 36px;
        padding: 0 13px;
        border-radius: 10px;
        background: rgba(255, 255, 255, .07);
        border: 1px solid rgba(255, 255, 255, .09);
        color: var(--text-secondary);
        font-size: 12.5px;
        font-weight: 600;
      }
      .nx-upd-later:hover { background: rgba(255, 255, 255, .12); color: #fff; }
    `;
    document.head.appendChild(st);
  }

  function getDownloadUrl(info) {
    if (!info) return '';
    if (info.isPortable && info.portableUrl) return info.portableUrl;
    return info.setupUrl || info.portableUrl || '';
  }

  function renderAboutStatus() {
    const statusEl = $('about-update-status');
    const installBtn = $('btn-about-install-update');
    const checkBtn = $('btn-about-check-update');
    if (checkBtn) checkBtn.disabled = state.checking || state.installing;
    if (!statusEl) return;

    if (state.installing) {
      const p = state.progress;
      statusEl.textContent = p?.stage === 'installing'
        ? 'Установка обновления и перезапуск...'
        : `Загрузка обновления: ${p?.pct || 0}%`;
      if (installBtn) installBtn.classList.add('hidden');
      return;
    }

    if (state.checking) {
      statusEl.textContent = 'Проверяем обновления...';
      return;
    }

    if (state.info?.hasUpdate) {
      statusEl.innerHTML = `<span style="color:#4ade80;font-weight:600">Доступна новая версия v${esc(state.info.latestVersion)}</span> (у вас v${esc(state.info.currentVersion)})`;
      if (installBtn) {
        installBtn.textContent = `Обновить до v${state.info.latestVersion}`;
        installBtn.classList.remove('hidden');
      }
    } else if (state.info) {
      statusEl.textContent = `Установлена актуальная версия v${state.info.currentVersion}`;
      if (installBtn) installBtn.classList.add('hidden');
    }
  }

  function renderBanner() {
    injectStyles();
    let el = $(BANNER_ID);
    const info = state.info;
    const shouldShow = Boolean(
      info &&
      info.hasUpdate &&
      (state.installing || state.dismissedVersion !== info.latestVersion)
    );

    if (!shouldShow) {
      if (el) el.classList.remove('open');
      return;
    }

    if (!el) {
      el = document.createElement('div');
      el.id = BANNER_ID;
      el.className = 'nx-upd-banner';
      document.body.appendChild(el);
    }

    const p = state.progress;
    const progTxt = p?.stage === 'installing'
      ? 'Установка и перезапуск Nexory...'
      : (p?.totalMb > 0
          ? `Загрузка ${p.pct}% · ${p.downloadedMb.toFixed(1)} / ${p.totalMb.toFixed(1)} МБ`
          : `Загрузка ${p?.pct || 0}%...`);

    el.innerHTML = `
      <div class="nx-upd-head">
        <div class="nx-upd-title-wrap">
          <span class="nx-upd-dot"></span>
          <span class="nx-upd-title">Обновление Nexory</span>
          <span class="nx-upd-ver">v${esc(info.latestVersion)}</span>
        </div>
        ${state.installing ? '' : `<button class="icon-action" id="nx-upd-close" style="width:24px;height:24px;font-size:12px">✕</button>`}
      </div>
      <div class="nx-upd-notes">${esc(cleanNotesPreview(info.notes))}</div>
      ${state.installing ? `
        <div class="nx-upd-prog-wrap">
          <div class="nx-upd-prog-track"><div class="nx-upd-prog-fill" id="nx-upd-prog-fill" style="width:${p?.pct || 0}%"></div></div>
          <div class="nx-upd-prog-txt" id="nx-upd-prog-txt">${esc(progTxt)}</div>
        </div>
      ` : `
        <div class="nx-upd-acts">
          <button class="nx-upd-primary" id="nx-upd-go">Обновить сейчас</button>
          <button class="nx-upd-later" id="nx-upd-later">Позже</button>
        </div>
      `}
    `;

    requestAnimationFrame(() => el.classList.add('open'));

    if ($('nx-upd-close')) $('nx-upd-close').onclick = dismissBanner;
    if ($('nx-upd-later')) $('nx-upd-later').onclick = dismissBanner;
    if ($('nx-upd-go')) $('nx-upd-go').onclick = startInstall;
  }

  function dismissBanner() {
    if (state.info?.latestVersion) state.dismissedVersion = state.info.latestVersion;
    const el = $(BANNER_ID);
    if (el) el.classList.remove('open');
  }

  async function startInstall() {
    if (state.installing || !state.info?.hasUpdate) return;
    const dlUrl = getDownloadUrl(state.info);
    if (!dlUrl) {
      deps.toast('Файл обновления не найден в релизе');
      return;
    }
    state.installing = true;
    state.progress = { stage: 'downloading', pct: 0, downloadedMb: 0, totalMb: 0 };
    renderBanner();
    renderAboutStatus();
    try {
      await window.NexoryDesktop.installAppUpdate(dlUrl, Boolean(state.info.isPortable));
    } catch (e) {
      state.installing = false;
      state.progress = null;
      renderBanner();
      renderAboutStatus();
      deps.toast(`Ошибка обновления: ${e?.message || e}`);
    }
  }

  async function checkForUpdates(manual = false) {
    if (state.checking || state.installing) return state.info;
    if (typeof window.NexoryDesktop?.checkAppUpdate !== 'function') return null;
    state.checking = true;
    renderAboutStatus();
    try {
      const info = await window.NexoryDesktop.checkAppUpdate();
      state.info = info;
      if (manual) {
        if (info?.hasUpdate) {
          state.dismissedVersion = '';
          deps.toast(`Доступно обновление v${info.latestVersion}`);
        } else {
          deps.toast(`У вас последняя версия v${info?.currentVersion || ''}`);
        }
      }
      renderBanner();
      return info;
    } catch (e) {
      if (manual) deps.toast(`Не удалось проверить обновления: ${e?.message || e}`);
      return null;
    } finally {
      state.checking = false;
      renderAboutStatus();
    }
  }

  function init(newDeps = {}) {
    deps = { ...deps, ...newDeps };
    injectStyles();

    if (typeof window.NexoryDesktop?.onUpdateProgress === 'function') {
      window.NexoryDesktop.onUpdateProgress((ev) => {
        state.progress = ev;
        const fill = $('nx-upd-prog-fill');
        const txt = $('nx-upd-prog-txt');
        if (fill) fill.style.width = `${ev?.pct || 0}%`;
        if (txt) {
          txt.textContent = ev?.stage === 'installing'
            ? 'Установка и перезапуск Nexory...'
            : (ev?.totalMb > 0
                ? `Загрузка ${ev.pct}% · ${ev.downloadedMb.toFixed(1)} / ${ev.totalMb.toFixed(1)} МБ`
                : `Загрузка ${ev?.pct || 0}%...`);
        }
        renderAboutStatus();
      });
    }

    if ($('btn-about-check-update')) {
      $('btn-about-check-update').onclick = () => checkForUpdates(true);
    }
    if ($('btn-about-install-update')) {
      $('btn-about-install-update').onclick = () => startInstall();
    }

    // Silent auto-check 4s after launch + every 30 min while running
    setTimeout(() => checkForUpdates(false), 4000);
    clearInterval(state.pollTimer);
    state.pollTimer = setInterval(() => checkForUpdates(false), 30 * 60 * 1000);
  }

  window.NexoryUpdater = {
    init,
    checkForUpdates,
    startInstall,
  };
})();
