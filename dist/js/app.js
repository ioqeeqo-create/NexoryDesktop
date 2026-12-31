(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const qsa = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const FALLBACK_ART = 'assets/images/nexory-icon.png';
  const SEEK_STYLES = [
    { id: 'classic', label: 'Классический' },
    { id: 'thin', label: 'Тонкий' },
    { id: 'smooth', label: 'Плавный' },
    { id: 'wavy', label: 'Волнистый' },
    { id: 'gradient', label: 'Переливы' },
    { id: 'waveform', label: 'Волновой' },
    { id: 'live', label: 'Живая волна' },
  ];
  const FP_MODES = [
    { id: 'standard', label: 'Стандартный' },
    { id: 'large', label: 'Большой' },
    { id: 'vinyl', label: 'Пластинка' },
  ];
  const FP_BG_MODES = [
    { id: 'blur', label: 'Размытие' },
    { id: 'glow', label: 'Пятно' },
    { id: 'dark', label: 'Затемнение' },
    { id: 'animated', label: 'Анимированный' },
  ];
  const MINI_PRESETS = {
    full: { miniPreset: 'full', miniBg: 'default', miniProgressLine: true, miniProgressBg: false, miniProgressRing: false, miniCoverShape: 'default', miniBorderShape: 'default', miniStyle: 'capsule' },
    rounded: { miniPreset: 'rounded', miniBg: 'default', miniProgressLine: false, miniProgressBg: false, miniProgressRing: true, miniCoverShape: 'pill', miniBorderShape: 'pill', miniStyle: 'capsule' },
    hybrid: { miniPreset: 'hybrid', miniBg: 'default', miniProgressLine: false, miniProgressBg: true, miniProgressRing: false, miniCoverShape: 'default', miniBorderShape: 'default', miniStyle: 'capsule' },
    deck: { miniPreset: 'deck', miniBg: 'cover', miniProgressLine: false, miniProgressBg: true, miniProgressRing: false, miniCoverShape: 'default', miniBorderShape: 'default', miniStyle: 'capsule' },
  };
  const I18N = {
    ru: {
      rail: { home: 'Главная', player: 'Плеер', search: 'Поиск', library: 'Медиатека', settings: 'Настройки' },
      searchPh: 'Что включить?',
      libTabs: { all: 'Все', playlists: 'Плейлисты', albums: 'Альбомы', artists: 'Исполнители' },
      groups: { 'sg-app': 'Приложение', 'sg-ui': 'Интерфейс' },
      panes: {
        general: 'Общее', optimization: 'Оптимизация', audio: 'Аудио', storage: 'Хранилище', integrations: 'Интеграции',
        proxy: 'Прокси', keybinds: 'Клавиши', about: 'О приложении', look: 'Вид',
        player: 'Плеер', miniplayer: 'Мини плеер', overlay: 'Оверлей', custom: 'Кастом',
      },
    },
    en: {
      rail: { home: 'Home', player: 'Player', search: 'Search', library: 'Library', settings: 'Settings' },
      searchPh: 'What to play?',
      libTabs: { all: 'All', playlists: 'Playlists', albums: 'Albums', artists: 'Artists' },
      groups: { 'sg-app': 'Application', 'sg-ui': 'Interface' },
      panes: {
        general: 'General', optimization: 'Optimization', audio: 'Audio', storage: 'Storage', integrations: 'Integrations',
        proxy: 'Proxy', keybinds: 'Keybinds', about: 'About', look: 'Appearance',
        player: 'Player', miniplayer: 'Mini Player', overlay: 'Overlay', custom: 'Custom',
      },
    },
  };
  const SETTINGS_TITLES = I18N.ru.panes;

  const deckA = $('audio');
  const deckB = $('audio-b');
  const activeAudio = () => AudioFX.getActiveDeck() || deckA;

  const st = {
    view: 'home',
    searchSource: 'all',
    searchType: 'all', // all | tracks | albums | artists | playlists | lyrics
    searchData: { tracks: [], albums: [], artists: [], playlists: [] },
    libTab: 'all',
    libSort: 'newest',
    libFilterText: '',
    libFilterSrc: 'all',
    detail: null,
    queue: [],
    queueIdx: -1,
    queueContext: 'Очередь воспроизведения',
    isWaveQueue: false,
    repeat: 'off', // off | all | one
    shuffle: false,
    shuffledNextIdx: -1,
    waveTracks: [],
    ymReleases: [],
    ymCharts: [],
    fpOpen: false,
    lyricsOpen: false,
    lyricsCache: new Map(),
    smoothAnchorAudio: 0,
    smoothAnchorPerf: 0,
    lastAnimFrame: 0,
    pendingAddTrack: null, // track or Array<track>
    plModalMode: null,
    plModalTab: 'create',
    plModalCoverPath: '',
    plRenameId: null,
    activeSettingsPane: 'general',
    waveEngine: null,
    seekScrubbing: false,
    seekBarsCache: new Map(),
    toastTimer: null,
    lastVolume: 0.9,

    // Per-deck monotonic crossfade & gapless state machine (SPEC.md §3.2)
    deckSeqCounter: 0,
    autoAdvanceFiredDeckSeq: 0,
    endedFallbackFiredDeckSeq: 0,
    nextInFlight: false,
    nextGen: 0,
    lastSeekAt: 0,
    loadingTrack: false,
    loadSeq: 0,
    standbyPreload: null, // { trackKey, playableUrl, ready }
    preloadInFlightKey: null,

    // Per-track FX baseline & audio device tracking
    baselineFx: null,
    baselineLyricsOffsetMs: null,
    knownOutputDevices: [],
    sessionSaveTimer: null,
    lastSessionSaveAt: 0,
    adaptCoverSeq: 0,
    lastTrackUiKey: '',

    dragQueueIdx: -1,
    lastOverlayPush: 0,
    lastDiscordKey: '',
    winFocused: true,
    sysThemeBound: false,
    lottieDucks: {},
    gpuAccelDisabledBoot: false,
  };

  // ===== UTILITIES =====
  function trackKey(t) { return t ? `${t.source || 'yandex'}:${t.id}` : ''; }
  function currentTrack() { return st.queue[st.queueIdx] || null; }
  function escHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function fmtTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    return `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
  }
  function fmtMs(ms) { return ms && Number.isFinite(ms) ? fmtTime(ms / 1000) : ''; }
  function fmtBytes(b) {
    if (!b) return '0 Б';
    if (b < 1024) return `${b} Б`;
    if (b < 1048576) return `${(b / 1024).toFixed(1)} КБ`;
    if (b < 1073741824) return `${(b / 1048576).toFixed(1)} МБ`;
    return `${(b / 1073741824).toFixed(2)} ГБ`;
  }
  function toast(msg) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(st.toastTimer);
    st.toastTimer = setTimeout(() => el.classList.remove('show'), 2700);
  }
  function isLiked(track) {
    if (!track) return false;
    const k = trackKey(track);
    return (NexoryStore.get().likes || []).some((x) => trackKey(x) === k);
  }
  function isDisliked(track) {
    if (!track) return false;
    const k = trackKey(track);
    return (NexoryStore.get().dislikes || []).some((x) => trackKey(x) === k);
  }
  function isCached(track) {
    if (!track) return false;
    const k = trackKey(track);
    return (NexoryStore.get().cachedTracks || []).some((x) => x.trackKey === k);
  }
  function setSliderFill(inputEl, fillEl) {
    if (!inputEl || !fillEl) return;
    const min = Number(inputEl.min || 0), max = Number(inputEl.max || 100), val = Number(inputEl.value || 0);
    const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
    fillEl.style.width = `${Math.max(0, Math.min(100, pct))}%`;
  }
  function coverHtml(src) {
    if (src) return `<img src="${escHtml(src)}" loading="lazy" alt="" onerror="this.onerror=null;this.src='${FALLBACK_ART}'" />`;
    return `<div class="cover-fallback"><img src="${FALLBACK_ART}" alt="" /></div>`;
  }
  function sourceBadgeLabel(t) {
    if (t.source === 'local') return t.format || 'LOCAL';
    if (t.source === 'vk') return 'VK';
    if (t.source === 'soundcloud') return 'SC';
    if (t.source === 'deezer') return 'DZ';
    if (t.source === 'spotify') return 'SP';
    return 'YM';
  }
  function allKnownTracks() {
    const c = NexoryStore.get();
    const map = new Map();
    const add = (t) => {
      if (!t || !t.id) return;
      const k = trackKey(t);
      if (!map.has(k)) map.set(k, t);
    };
    (c.localTracks || []).forEach(add);
    (c.cachedTracks || []).forEach((ct) => add({
      id: ct.trackKey.split(':').slice(1).join(':') || ct.trackKey,
      source: ct.source || ct.trackKey.split(':')[0] || 'yandex',
      title: ct.title, artist: ct.artist, album: ct.album,
      cover: ct.cover, durationMs: ct.durationMs,
    }));
    (c.likes || []).forEach(add);
    (c.recent || []).forEach(add);
    (c.playlists || []).forEach((p) => (p.tracks || []).forEach(add));
    return Array.from(map.values());
  }

  function recordSeekTime() {
    st.lastSeekAt = Date.now();
  }

  function invalidateStandbyPreload() {
    st.standbyPreload = null;
    st.preloadInFlightKey = null;
    st.shuffledNextIdx = -1;
    AudioFX.resetStandbyDeck();
  }

  function applyZoomScale() {
    if (document.body.classList.contains('mini-mode')) {
      document.body.style.zoom = '';
      return;
    }
    const cfg = NexoryStore.get();
    const isMax = window.innerWidth >= (window.screen.availWidth - 20) && window.innerHeight >= (window.screen.availHeight - 48);
    const fsScale = cfg.scaleFullscreen && cfg.scaleFullscreen !== 'auto' ? Number(cfg.scaleFullscreen) : null;
    const scalePct = (isMax && fsScale) ? fsScale : (Number(cfg.scaleWindowed) || 100);
    document.body.style.zoom = scalePct === 100 ? '' : `${scalePct}%`;
  }

  // ===== STARTUP SESSION PERSISTENCE =====
  function saveLastSession(force = false) {
    const now = Date.now();
    if (!force && now - st.lastSessionSaveAt < 3500) {
      if (!st.sessionSaveTimer) {
        st.sessionSaveTimer = setTimeout(() => {
          st.sessionSaveTimer = null;
          saveLastSession(true);
        }, 3600);
      }
      return;
    }
    st.lastSessionSaveAt = now;
    if (st.sessionSaveTimer) {
      clearTimeout(st.sessionSaveTimer);
      st.sessionSaveTimer = null;
    }
    const a = activeAudio();
    const cur = Number.isFinite(a?.currentTime) ? a.currentTime : 0;
    const session = st.queue.length && st.queueIdx >= 0
      ? {
          queue: st.queue.slice(0, 120),
          queueIdx: st.queueIdx,
          queueContext: st.queueContext,
          isWaveQueue: st.isWaveQueue,
          cur,
          savedAt: now,
        }
      : null;
    NexoryStore.patch({ lastSession: session });
  }

  // ===== APPEARANCE, THEMES, FONTS, TABS, WALLPAPER, CUSTOM CSS =====
  function placeVisualizerCanvases(visPlacement) {
    const npCanvas = $('np-vis-canvas');
    const fpCanvas = $('fp-vis-canvas');
    if (npCanvas) {
      const targetParent = visPlacement === 'cover' ? $('np-cover-box') : document.querySelector('.np-right-col');
      if (targetParent && npCanvas.parentElement !== targetParent) {
        if (visPlacement === 'cover') targetParent.appendChild(npCanvas);
        else {
          const seekWrap = document.querySelector('.np-seek-wrap');
          targetParent.insertBefore(npCanvas, seekWrap || null);
        }
      }
    }
    if (fpCanvas) {
      const targetParent = visPlacement === 'cover' ? $('fp-cover-wrap') : document.querySelector('.fp-col-main');
      if (targetParent && fpCanvas.parentElement !== targetParent) {
        if (visPlacement === 'cover') targetParent.appendChild(fpCanvas);
        else {
          const seekRow = document.querySelector('.fp-seek-row');
          targetParent.insertBefore(fpCanvas, seekRow || null);
        }
      }
    }
  }

  async function applyAdaptCoverForCurrent() {
    const cfg = NexoryStore.get();
    const track = currentTrack();
    const seq = ++st.adaptCoverSeq;
    const resolvedMode = window.NexoryThemes?.resolveThemeMode
      ? window.NexoryThemes.resolveThemeMode(cfg.themeMode || 'dark')
      : (cfg.themeMode === 'light' ? 'light' : 'dark');
    const isLight = resolvedMode === 'light';

    if (!cfg.adaptcover || !track?.cover || !window.NexoryThemes?.extractCoverTheme) {
      window.NexoryThemes?.clearAdaptCoverTheme?.();
      return;
    }
    const res = await window.NexoryThemes.extractCoverTheme(track.cover, isLight).catch(() => null);
    if (seq !== st.adaptCoverSeq) return;
    if (res && NexoryStore.get().adaptcover) {
      window.NexoryThemes.applyAdaptCoverTheme(res, isLight);
    } else {
      window.NexoryThemes.clearAdaptCoverTheme();
    }
  }

  async function applyAppearance() {
    const cfg = NexoryStore.get();
    const mode = cfg.themeMode || 'dark';
    const themeIdOrGroup = cfg.themeGroup || 'amoled';

    if (window.NexoryThemes?.applyTheme) {
      window.NexoryThemes.applyTheme(themeIdOrGroup, mode, cfg.customThemes || []);
    }
    if (cfg.adaptcover && currentTrack()?.cover) {
      applyAdaptCoverForCurrent();
    }

    const root = document.documentElement;
    const tabsPos = cfg.tabsPosition || cfg.tabsPos || 'left';
    const tabsStyle = cfg.tabsStyle === 'round' ? 'circle' : (cfg.tabsStyle === 'compact' ? 'default' : (cfg.tabsStyle || 'default'));
    const visPlacement = cfg.visPlacement || (cfg.fpVisualizer === false ? 'off' : 'strip');
    const visStyle = cfg.visStyle || 'bars';

    root.setAttribute('data-rounding', cfg.rounding || 'medium');
    root.setAttribute('data-tabs-pos', tabsPos);
    root.setAttribute('data-tabs-style', tabsStyle);
    root.setAttribute('data-adaptive-tabs', String(Boolean(cfg.adaptiveTabs)));
    root.setAttribute('data-autohide', String(Boolean(cfg.autohide)));
    root.setAttribute('data-win-buttons', cfg.windowButtons || 'auto');
    root.setAttribute('data-mini-style', cfg.miniStyle || 'capsule');
    root.setAttribute('data-mini-pos', cfg.miniPosition || 'bottom');
    root.setAttribute('data-mini-bg', cfg.miniBg || 'default');
    root.setAttribute('data-mini-prog-line', String(cfg.miniProgressLine !== false));
    root.setAttribute('data-mini-prog-bg', String(Boolean(cfg.miniProgressBg)));
    root.setAttribute('data-mini-prog-ring', String(Boolean(cfg.miniProgressRing)));
    root.setAttribute('data-mini-cover', cfg.miniCoverShape || 'default');
    root.setAttribute('data-mini-border', cfg.miniBorderShape || 'default');
    root.setAttribute('data-show-platforms', String(cfg.showPlatforms !== false));
    root.setAttribute('data-cover-pos', cfg.coverPosition || 'left');
    root.setAttribute('data-cover-in-cover', String(Boolean(cfg.coverInCover)));
    root.setAttribute('data-title-align', cfg.titleAlignment || 'left');
    root.setAttribute('data-show-avatars', String(cfg.showAvatars !== false));
    root.setAttribute('data-show-queue', String(cfg.showQueue !== false));
    root.setAttribute('data-queue-layout', cfg.queueLayout || 'bottom');
    root.setAttribute('data-queue-style', cfg.queueStyle || 'normal');
    root.setAttribute('data-vis-placement', visPlacement);
    root.setAttribute('data-vis-style', visStyle);
    root.setAttribute('data-ly-sync', cfg.lyricsSyncMode || 'words');

    document.body.setAttribute('data-mini-pos', cfg.miniPosition || 'bottom');
    document.body.setAttribute('data-autohide', String(Boolean(cfg.autohide)));

    placeVisualizerCanvases(visPlacement);
    if ($('fp-queue-panel')) {
      $('fp-queue-panel').setAttribute('data-queue-layout', cfg.queueLayout || 'bottom');
    }

    // Custom uploaded font
    if (cfg.customFontPath) {
      const fUrl = await NexoryDesktop.getAssetUrl(cfg.customFontPath).catch(() => '');
      $('custom-font-slot').textContent = fUrl
        ? `@font-face { font-family: 'NexoryCustomFont'; src: url('${fUrl}'); font-display: swap; }`
        : '';
      $('btn-remove-font')?.classList.remove('hidden');
    } else {
      $('custom-font-slot').textContent = '';
      $('btn-remove-font')?.classList.add('hidden');
    }

    const activeFont = cfg.font === 'NexoryCustomFont' && cfg.customFontPath ? 'NexoryCustomFont' : (cfg.font || 'Unbounded + Inter');
    if (activeFont === 'Unbounded + Inter') {
      root.style.setProperty('--font-family', "'Inter'");
      root.style.setProperty('--font-display', "'Unbounded', 'Inter', sans-serif");
    } else if (activeFont === 'Unbounded') {
      root.style.setProperty('--font-family', "'Unbounded'");
      root.style.setProperty('--font-display', "'Unbounded', 'Inter', sans-serif");
    } else {
      root.style.setProperty('--font-family', `'${activeFont}'`);
      root.style.setProperty('--font-display', activeFont === 'YS Text' ? "'YS Display', 'YS Text', var(--font)" : 'var(--font)');
    }
    root.style.setProperty('--font-weight-base', cfg.fontWeight === 'auto' ? '400' : String(cfg.fontWeight || '400'));
    root.style.setProperty('--ui-font-size', `${cfg.fontSize || 15}px`);
    root.style.setProperty('--shell-blur', `${cfg.glassBlur ?? 22}px`);
    root.style.setProperty('--shell-alpha', String((cfg.glassOpacity ?? 82) / 100));

    // UI Scale (exempting body.mini-mode)
    applyZoomScale();

    // Custom Wallpaper & Dimming (supports local files, saved GIFs, and remote https:// URLs)
    const wpLayer = $('wallpaper-layer');
    let hasWp = false;
    if (cfg.wallpaperPath) {
      const wUrl = /^https?:\/\/|^data:image\//i.test(cfg.wallpaperPath)
        ? cfg.wallpaperPath
        : await NexoryDesktop.getAssetUrl(cfg.wallpaperPath).catch(() => '');
      if (wUrl) {
        wpLayer.style.backgroundImage = `url("${wUrl}")`;
        wpLayer.style.setProperty('--wp-blur', `${cfg.wallpaperBlur ?? 12}px`);
        wpLayer.style.setProperty('--wp-opacity', String((cfg.wallpaperOpacity ?? 32) / 100));
        wpLayer.classList.toggle('is-animated-wp', /\.gif(?:$|\?)|^data:image\/gif/i.test(String(cfg.wallpaperPath || '')));
        wpLayer.classList.add('active');
        hasWp = true;
      }
    } else {
      wpLayer.classList.remove('active', 'is-animated-wp');
      wpLayer.style.backgroundImage = '';
    }
    document.body.classList.toggle('has-wallpaper', hasWp);
    root.style.setProperty('--wall-dim', String(Math.max(0, Math.min(90, Number(cfg.wallpaperDim ?? 0))) / 100));

    // Custom CSS
    $('custom-css-slot').textContent = cfg.customCss || '';

    // Full-player modes, background & karaoke appearance
    const fpEl = $('full-player');
    if (fpEl) {
      fpEl.setAttribute('data-fp-mode', cfg.fpMode || 'standard');
      fpEl.setAttribute('data-fp-bg', cfg.fpBgMode || 'animated');
      fpEl.setAttribute('data-fp-view', cfg.fpViewMode || 'both');
      fpEl.setAttribute('data-ly-style', cfg.lyricsTextStyle || 'blur');
      fpEl.setAttribute('data-ly-anim', cfg.lyricsAnimStyle || 'default');
      fpEl.setAttribute('data-ly-size', cfg.lyricsFontSize || 'md');
      fpEl.setAttribute('data-ly-sync', cfg.lyricsSyncMode || 'words');
    }
    const modeObj = FP_MODES.find((m) => m.id === (cfg.fpMode || 'standard')) || FP_MODES[0];
    if ($('btn-fp-mode')) $('btn-fp-mode').textContent = modeObj.label;
    const bgObj = FP_BG_MODES.find((m) => m.id === (cfg.fpBgMode || 'blur')) || FP_BG_MODES[0];
    if ($('btn-fp-bg')) $('btn-fp-bg').textContent = `Фон: ${bgObj.label}`;

    // Window buttons preview inside Settings
    const wfDots = $('wf-win-dots');
    if (wfDots) {
      wfDots.innerHTML = cfg.windowButtons === 'macos'
        ? `<span class="wf-dot" style="background:#ff5f57"></span><span class="wf-dot" style="background:#febc2e"></span><span class="wf-dot" style="background:#28c840"></span>`
        : `<span style="font-size:11px;opacity:.6">—</span><span style="font-size:11px;opacity:.6">□</span><span style="font-size:11px;opacity:.6">×</span>`;
    }

    applyLanguage(cfg.language || 'ru');
    renderSeekStyles();
    syncSettingsControls();
    syncSettingsIntuitiveState();
    updateNextTrackPreview();
    if (st.lyricsOpen && window.NexoryKaraoke) {
      window.NexoryKaraoke.syncTick(getSmoothTime(), 0, cfg);
    }
    if (st.waveEngine) setTimeout(() => { st.waveEngine?.refreshTheme?.(); st.waveEngine?.resize?.(); }, 70);
    applyOptimizationMode();
  }

  function getOptMode(cfg = NexoryStore.get()) {
    const m = String(cfg.optimizationMode || 'normal').toLowerCase();
    return ['none', 'normal', 'gaming'].includes(m) ? m : 'normal';
  }

  function isOverlayAllowed(cfg = NexoryStore.get()) {
    const ov = cfg.overlay || {};
    const ovMode = ov.mode || (ov.enabled ? 'card' : 'disabled');
    if (!ov.enabled || ovMode === 'disabled') return false;
    if (getOptMode(cfg) === 'gaming' && cfg.optGamingHideOverlay !== false) return false;
    return true;
  }

  function isAppRenderPaused(cfg = NexoryStore.get()) {
    if (document.hidden) return true;
    const mode = getOptMode(cfg);
    const pauseUnfocused = cfg.optPauseUnfocused !== false;
    if (mode === 'gaming' && !st.winFocused) return true;
    if (mode === 'normal' && pauseUnfocused && !st.winFocused) return true;
    if (cfg.resourceSaver === 'background' && !st.winFocused) return true;
    return false;
  }

  function syncLottieDucks() {
    const cfg = NexoryStore.get();
    const allow = !isAppRenderPaused(cfg) && getOptMode(cfg) !== 'gaming' && !st.fpOpen;
    const checks = {
      'duck-lib': allow && st.view === 'library' && !$('lib-empty')?.classList.contains('hidden'),
      'duck-search': allow && st.view === 'search' && !$('win-search-empty')?.classList.contains('hidden'),
    };
    for (const [id, anim] of Object.entries(st.lottieDucks || {})) {
      if (!anim) continue;
      try {
        if (checks[id]) anim.play();
        else anim.pause();
      } catch {}
    }
  }

  function syncActiveTimeUI() {
    const a = activeAudio();
    if (!a) return;
    const dur = Number.isFinite(a.duration) ? a.duration : 0;
    const cur = Number.isFinite(a.currentTime) ? a.currentTime : 0;
    const pct = dur > 0 ? Math.min(100, (cur / dur) * 100) : 0;
    updateDockProgressUI(pct, cur, dur);
    if ($('fp-cur-time')) $('fp-cur-time').textContent = fmtTime(cur);
    if ($('fp-dur-time')) $('fp-dur-time').textContent = fmtTime(dur);
    if ($('np-cur-time')) $('np-cur-time').textContent = fmtTime(cur);
    if ($('np-dur-time')) $('np-dur-time').textContent = fmtTime(dur);
  }

  function syncBackgroundIdleState() {
    const paused = isAppRenderPaused();
    document.body.classList.toggle('win-bg-idle', paused);
    syncLottieDucks();
    if (!paused) {
      syncActiveTimeUI();
      wakeAnimLoop();
      st.waveEngine?.wake?.();
    }
  }

  function updateOptimizationUI() {
    const cfg = NexoryStore.get();
    const mode = getOptMode(cfg);
    const wantDisableGpu = Boolean(cfg.optDisableGpuAccel);
    const needsRestart = wantDisableGpu !== Boolean(st.gpuAccelDisabledBoot);

    qsa('#opt-mode-cards .opt-mode-card').forEach((b) => {
      b.classList.toggle('active', b.dataset.opt === mode);
    });
    $('sw-opt-pause-unfocused')?.classList.toggle('on', cfg.optPauseUnfocused !== false);
    $('sw-opt-gaming-audio')?.classList.toggle('on', cfg.optGamingLightAudio !== false);
    $('sw-opt-gaming-overlay')?.classList.toggle('on', cfg.optGamingHideOverlay !== false);
    $('sw-opt-disable-gpu')?.classList.toggle('on', wantDisableGpu);
    $('btn-opt-relaunch')?.classList.toggle('hidden', !needsRestart);

    if ($('opt-tel-wave')) {
      $('opt-tel-wave').textContent = mode === 'gaming'
        ? 'Статика (0 FPS)'
        : (mode === 'normal' ? '30 FPS · автостоп' : '60 FPS (полная)');
    }
    if ($('opt-tel-blur')) {
      if (st.gpuAccelDisabledBoot) {
        $('opt-tel-blur').textContent = 'Софт-рендер (0% GPU)';
      } else if (needsRestart && wantDisableGpu) {
        $('opt-tel-blur').textContent = 'Нужен перезапуск → 0% GPU';
      } else {
        $('opt-tel-blur').textContent = mode === 'gaming'
          ? 'Без блюра · 0% GPU в фоне'
          : (mode === 'normal' ? 'Оптимизирован · автосон' : 'Полный аппаратный');
      }
    }
    if ($('opt-tel-audio')) {
      $('opt-tel-audio').textContent = (mode === 'gaming' && cfg.optGamingLightAudio !== false)
        ? 'Лёгкий DSP (playback)'
        : 'Плавный (playback)';
    }
    if ($('opt-tel-bg')) {
      const pauseUnf = mode === 'gaming' || (mode === 'normal' && cfg.optPauseUnfocused !== false);
      $('opt-tel-bg').textContent = pauseUnf ? '0 FPS (полный сон)' : 'Активный фон';
    }
  }

  function applyOptimizationMode() {
    const cfg = NexoryStore.get();
    const mode = getOptMode(cfg);
    document.documentElement.setAttribute('data-opt-mode', mode);

    // Lightweight audio DSP bypass in Gaming mode (disables heavy ConvolverNode reverb & 8D rAF)
    if (typeof AudioFX?.setLightAudioMode === 'function') {
      AudioFX.setLightAudioMode(mode === 'gaming' && cfg.optGamingLightAudio !== false);
    }

    // Destroy overlay process in Gaming mode if enabled (prevents Windows MPO / CS2 FPS drop & frees GPU/RAM!)
    if (!isOverlayAllowed(cfg)) {
      NexoryDesktop.setOverlay({ enabled: false, mode: 'disabled' }).catch(() => {});
    } else {
      NexoryDesktop.setOverlay(cfg.overlay).catch(() => {});
    }

    syncBackgroundIdleState();
    updateOptimizationUI();
    syncSettingsIntuitiveState();
    st.waveEngine?.wake?.();
    wakeAnimLoop();
  }

  function applyLanguage(lang) {
    const dict = I18N[lang] || I18N.ru;
    document.documentElement.lang = lang === 'en' ? 'en' : 'ru';
    const setRail = (sel, txt) => {
      const btn = document.querySelector(sel);
      if (!btn) return;
      const lbl = btn.querySelector('.rail-label');
      if (lbl) lbl.textContent = txt;
    };
    setRail('.rail-btn[data-view="home"]', dict.rail.home);
    setRail('.rail-btn[data-view="player"]', dict.rail.player);
    setRail('#rail-search-btn', dict.rail.search);
    setRail('.rail-btn[data-view="library"]', dict.rail.library);
    setRail('#rail-settings-btn', dict.rail.settings);
    if ($('top-search-input')) $('top-search-input').placeholder = dict.searchPh;
    if ($('win-search-input')) $('win-search-input').placeholder = dict.searchPh;
    qsa('#lib-inline-tabs .lib-inline-tab').forEach((b) => {
      if (dict.libTabs[b.dataset.ltab]) b.textContent = dict.libTabs[b.dataset.ltab];
    });
    qsa('[data-i18n]').forEach((el) => {
      const k = el.dataset.i18n;
      if (dict.groups[k]) el.textContent = dict.groups[k];
    });
    qsa('#settings-nav .snav-btn').forEach((b) => {
      const sp = b.querySelector('span');
      if (sp && dict.panes[b.dataset.spane]) sp.textContent = dict.panes[b.dataset.spane];
    });
    if ($('settings-pane-title')) {
      $('settings-pane-title').textContent = dict.panes[st.activeSettingsPane] || SETTINGS_TITLES[st.activeSettingsPane] || 'Настройки';
    }
  }

  function renderSeekStyles() {
    const cfg = NexoryStore.get();
    const grid = $('seek-styles-grid');
    if (!grid) return;
    grid.innerHTML = SEEK_STYLES.map((s) => `
      <button class="seek-style-card ${cfg.seekStyle === s.id ? 'active' : ''}" data-seekstyle="${s.id}">
        <div class="seek-preview-box">${seekPreviewSvg(s.id)}</div>
        <div class="seek-style-name">${escHtml(s.label)}</div>
      </button>`).join('');
  }

  function seekPreviewSvg(id) {
    if (id === 'thin') return `<svg width="100%" height="18" viewBox="0 0 160 18"><rect x="0" y="8" width="160" height="2" rx="1" fill="currentColor" opacity="0.22"/><rect x="0" y="8" width="96" height="2" rx="1" fill="currentColor"/></svg>`;
    if (id === 'smooth') return `<svg width="100%" height="18" viewBox="0 0 160 18"><rect x="0" y="5" width="160" height="8" rx="4" fill="currentColor" opacity="0.18"/><rect x="0" y="5" width="98" height="8" rx="4" fill="currentColor"/></svg>`;
    if (id === 'wavy') return `<svg width="100%" height="18" viewBox="0 0 160 18" fill="none"><path d="M2 9 Q10 3 18 9 T34 9 T50 9 T66 9 T82 9 T98 9" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/><line x1="100" y1="9" x2="158" y2="9" stroke="currentColor" stroke-width="2" opacity="0.25" stroke-linecap="round"/></svg>`;
    if (id === 'gradient') return `<svg width="100%" height="18" viewBox="0 0 160 18"><defs><linearGradient id="sg_${id}" x1="0" x2="1"><stop offset="0%" stop-color="#f472b6"/><stop offset="50%" stop-color="#818cf8"/><stop offset="100%" stop-color="#38bdf8"/></linearGradient></defs><rect x="0" y="6" width="160" height="6" rx="3" fill="currentColor" opacity="0.18"/><rect x="0" y="6" width="104" height="6" rx="3" fill="url(#sg_${id})"/></svg>`;
    if (id === 'waveform' || id === 'live') {
      const hs = [4, 9, 14, 7, 12, 16, 10, 6, 13, 15, 8, 5, 11, 14, 9, 6, 12, 8, 5, 10];
      return `<svg width="100%" height="18" viewBox="0 0 160 18">${hs.map((h, i) => `<rect x="${i * 8 + 1}" y="${(18 - h) / 2}" width="3.5" height="${h}" rx="1.75" fill="currentColor" opacity="${i < 12 ? 1 : 0.25}"/>`).join('')}</svg>`;
    }
    return `<svg width="100%" height="18" viewBox="0 0 160 18"><rect x="0" y="7" width="160" height="4" rx="2" fill="currentColor" opacity="0.22"/><rect x="0" y="7" width="94" height="4" rx="2" fill="currentColor"/><circle cx="94" cy="9" r="5" fill="currentColor"/></svg>`;
  }

  function syncSettingsControls() {
    const cfg = NexoryStore.get();
    const fx = AudioFX.getState();
    const curK = trackKey(currentTrack());
    const remSw = $('sw-fx-remember-track');
    if (remSw) remSw.dataset.trackKey = curK;

    if (window.NexorySettingsUI?.syncControls) {
      window.NexorySettingsUI.syncControls({ ...cfg, currentTrackKey: curK }, fx);
    }

    // Lyrics offset slider
    const lyOff = Number(cfg.lyricsOffsetMs) || 0;
    const lyOffEl = $('range-ly-offset');
    if (lyOffEl) {
      lyOffEl.value = lyOff;
      if ($('val-ly-offset')) $('val-ly-offset').textContent = `${lyOff > 0 ? '+' : ''}${lyOff} мс`;
      setSliderFill(lyOffEl, $('fill-ly-offset'));
    }

    // API Mode & Integration badges
    qsa('#api-mode-grid .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.apimode === cfg.apiMode));
    $('sw-discord')?.classList.toggle('on', Boolean(cfg.discordEnabled));

    const setBadge = (id, ok, text) => {
      const el = $(id);
      if (!el) return;
      el.classList.toggle('ok', Boolean(ok));
      el.textContent = text;
    };
    setBadge('ym-status-pill', Boolean(cfg.yandexToken), cfg.yandexToken ? (cfg.yandexUser || 'Подключено') : 'Не подключено');
    setBadge('vk-status-pill', Boolean(cfg.vkToken), cfg.vkToken ? (cfg.vkUser || 'Подключено') : 'Не подключено');
    setBadge('sc-status-pill', true, cfg.scClientId ? 'Подключено' : 'Авто');
    const spOk = NexoryApi.spotify.isConfigured();
    setBadge('sp-status-pill', spOk, spOk ? (cfg.spotifyUser || 'Подключено') : 'Не подключено');
    $('btn-sp-import-lib')?.classList.toggle('hidden', !Boolean(cfg.spotifySpDc || (cfg.spotifyAccessToken && cfg.spotifyProduct && cfg.spotifyProduct !== 'catalog')));
    setBadge('dz-status-pill', Boolean(cfg.deezerArl), cfg.deezerArl ? (cfg.deezerUser || 'Подключено') : 'Публичный доступ');
  }

  // ===== GREETING & WAVE =====
  function updateHeroGreeting() {
    const h = new Date().getHours();
    const cfg = NexoryStore.get();
    const moodId = cfg.waveMood || 'default';
    const mood = (DotifyWaveEngine.MOODS || []).find((m) => m.id === moodId) || { label: 'Мой вкус' };
    let line1 = 'Музыкальный поток', line2 = 'для тебя';
    if (h >= 0 && h < 6) { line1 = 'Тихие песни'; line2 = 'для ночи'; }
    else if (h < 12) { line1 = 'Утренний ритм'; line2 = 'для старта'; }
    else if (h < 18) { line1 = 'Твой саундтрек'; line2 = 'на день'; }
    else { line1 = 'Вечерние треки'; line2 = 'после дел'; }
    $('hero-greeting').innerHTML = `${line1}<br /><span class="muted-word">${line2}</span>`;
    const extras = [];
    if (cfg.waveLanguage === 'russian') extras.push('Русские');
    else if (cfg.waveLanguage === 'not-russian') extras.push('Зарубежные');
    if (cfg.waveDiversity === 'favorite') extras.push('Знакомое');
    else if (cfg.waveDiversity === 'discover') extras.push('Новое');
    $('hero-mood-sub').textContent = `${mood.label}${extras.length ? ` · ${extras.join(', ')}` : ''} ›`;
  }

  function renderMoodModal() {
    const cfg = NexoryStore.get();
    const active = cfg.waveMood || 'default';
    $('wave-mood-grid').innerHTML = DotifyWaveEngine.MOODS.map((m) => `
      <button class="mood-btn ${m.id === active ? 'active' : ''}" data-mood="${m.id}">
        <span class="mood-dot" style="background:${m.tint}"></span>
        <span>${escHtml(m.label)}</span>
      </button>`).join('');
    qsa('#wave-lang-grid .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.wlang === (cfg.waveLanguage || 'any')));
    qsa('#wave-div-grid .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.wdiv === (cfg.waveDiversity || 'default')));
  }

  function filterNonDisliked(tracks) {
    return (tracks || []).filter((t) => !isDisliked(t));
  }

  async function startMyWave(forceNew = false) {
    if (!forceNew && st.isWaveQueue && currentTrack()) { togglePlayPause(); return; }
    if (st.waveEngine) st.waveEngine.setScattered(true);
    $('wave-play-label').textContent = 'Загрузка...';
    try {
      const recentIds = (NexoryStore.get().recent || []).slice(0, 20).map((t) => t.id);
      const excludeIds = [...st.queue.map((t) => t.id), ...recentIds];
      const tracks = filterNonDisliked(await NexoryApi.waveFetch({ continueSession: false, excludeIds }));
      if (!tracks.length) throw new Error('Волна не вернула треки');
      NexoryApi.waveFeedback?.('radioStarted');
      st.waveTracks = tracks;
      st.isWaveQueue = true;
      st.queueContext = `Моя волна · ${(DotifyWaveEngine.MOODS.find((m) => m.id === NexoryStore.get().waveMood) || {}).label || 'Мой вкус'}`;
      playQueue(tracks, 0, true);
      renderHomeSections();
    } catch (e) {
      toast(e.message || 'Ошибка Моей волны');
    } finally {
      if (st.waveEngine) st.waveEngine.setScattered(false);
      syncPlayIcons();
    }
  }

  async function startWaveByTrack(track) {
    if (!track) return;
    toast(`Запускаем волну по треку «${track.title}»...`);
    try {
      const tracks = filterNonDisliked(await NexoryApi.fetchWaveByTrack(track));
      if (!tracks.length) {
        toast('Похожие треки не найдены');
        return;
      }
      st.waveTracks = tracks;
      st.isWaveQueue = true;
      st.queueContext = `Вкус по треку · ${track.title}`;
      playQueue([track, ...tracks], 0, true, st.queueContext);
    } catch (e) {
      toast(e.message || 'Не удалось запустить волну по треку');
    }
  }

  function pickTasteSeeds(cfg) {
    const history = [...(cfg.recent || []), ...(cfg.likes || [])];
    const artistFreq = new Map();
    for (const t of history) {
      const a = String(t?.artist || '').split(',')[0].trim().toLowerCase();
      if (a && a !== '—') artistFreq.set(a, (artistFreq.get(a) || 0) + 1);
    }
    const candidates = history
      .filter((t) => t && t.source === 'yandex' && t.id)
      .sort((a, b) => {
        const fa = artistFreq.get(String(a.artist || '').split(',')[0].trim().toLowerCase()) || 0;
        const fb = artistFreq.get(String(b.artist || '').split(',')[0].trim().toLowerCase()) || 0;
        return fb - fa;
      });

    const seeds = [];
    const seenArtists = new Set();
    for (const t of candidates) {
      const a = String(t.artist || '').split(',')[0].trim().toLowerCase();
      if (a && seenArtists.has(a)) continue;
      if (a) seenArtists.add(a);
      seeds.push(t);
      if (seeds.length >= 3) break;
    }
    return seeds;
  }

  async function prefetchHomeData() {
    const cfg = NexoryStore.get();
    if (!cfg.yandexToken) {
      st.ymReleases = [];
      st.ymCharts = [];
      st.forYouTracks = [];
      st.similarTracks = [];
      st.similarSeeds = [];
      renderHomeSections();
      return;
    }

    const seeds = pickTasteSeeds(cfg);
    st.similarSeeds = seeds.slice(0, 2);

    const [waveRes, relRes, chartRes, seed1Res, seed2Res] = await Promise.allSettled([
      NexoryApi.waveFetch(),
      NexoryApi.fetchYmNewReleases(),
      NexoryApi.fetchYmCharts(),
      seeds[0] ? NexoryApi.fetchWaveByTrack(seeds[0]) : Promise.resolve([]),
      seeds[1] ? NexoryApi.fetchWaveByTrack(seeds[1]) : Promise.resolve([]),
    ]);

    if (waveRes.status === 'fulfilled' && waveRes.value?.length) {
      st.waveTracks = filterNonDisliked(waveRes.value);
    }
    if (relRes.status === 'fulfilled' && Array.isArray(relRes.value)) {
      st.ymReleases = relRes.value;
    }
    if (chartRes.status === 'fulfilled' && Array.isArray(chartRes.value)) {
      st.ymCharts = chartRes.value;
    }

    const recentTopKeys = new Set((cfg.recent || []).slice(0, 12).map((t) => trackKey(t)));
    const s1 = seed1Res.status === 'fulfilled' ? filterNonDisliked(seed1Res.value || []) : [];
    const s2 = seed2Res.status === 'fulfilled' ? filterNonDisliked(seed2Res.value || []) : [];

    // Interleave personalized seed tracks + fresh wave tracks for "Для вас"
    const dedup = (arr, skipRecent = false) => {
      const seen = new Set();
      const out = [];
      for (const t of arr) {
        if (!t?.id) continue;
        const k = trackKey(t);
        if (seen.has(k)) continue;
        if (skipRecent && recentTopKeys.has(k)) continue;
        seen.add(k);
        out.push(t);
      }
      return out;
    };

    const interleavedSeeds = [];
    const maxLen = Math.max(s1.length, s2.length);
    for (let i = 0; i < maxLen; i++) {
      if (s1[i]) interleavedSeeds.push(s1[i]);
      if (s2[i]) interleavedSeeds.push(s2[i]);
    }

    const personalized = dedup([...interleavedSeeds, ...st.waveTracks], true);
    st.forYouTracks = (personalized.length >= 4 ? personalized : dedup([...interleavedSeeds, ...st.waveTracks], false)).slice(0, 16);

    const forYouKeys = new Set(st.forYouTracks.slice(0, 8).map((t) => trackKey(t)));
    const similarRaw = dedup([...s2, ...s1, ...st.waveTracks.slice(4)], true).filter((t) => !forYouKeys.has(trackKey(t)));
    st.similarTracks = (similarRaw.length >= 4 ? similarRaw : dedup([...interleavedSeeds, ...st.waveTracks], false)).slice(0, 14);

    renderHomeSections();
  }

  // ===== VIEWS & NAVIGATION =====
  function syncWinBackButton() {
    const canBack = st.view === 'artist' || (st.view === 'library' && Boolean(st.detail));
    $('btn-win-back')?.classList.toggle('hidden', !canBack);
  }

  function switchView(name) {
    st.view = name;
    document.body.classList.toggle('view-is-player', name === 'player');
    document.body.classList.toggle('view-is-artist', name === 'artist');
    qsa('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${name}`));
    qsa('.rail-btn[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === name));
    $('rail-home-ico').className = name === 'home' ? 'ico ico-home-bold' : 'ico ico-home';
    if (name === 'home') { renderHomeSections(); st.waveEngine?.wake?.(); }
    if (name === 'player') { renderMainPlayerQueue(); wakeAnimLoop(); }
    if (name === 'library') renderLibrary();
    if (name === 'rooms') window.NexoryRooms?.onViewActivated?.();
    if (name === 'search') {
      const hasAny = (st.searchData.tracks?.length || st.searchData.albums?.length || st.searchData.artists?.length || st.searchData.playlists?.length) > 0;
      $('win-search-empty').classList.toggle('hidden', hasAny);
      setTimeout(() => $('win-search-input')?.focus(), 40);
    }
    syncLottieDucks();
    syncWinBackButton();
  }

  // ===== HOME =====
  function renderHomeSections() {
    const cfg = NexoryStore.get();
    const curKey = trackKey(currentTrack());
    const playing = !activeAudio().paused;

    const recent = (cfg.recent || []).slice(0, 20);
    $('sec-recent').classList.toggle('hidden', !recent.length);
    if (recent.length) {
      $('home-recent-grid').innerHTML = recent.map((t, i) => {
        const isCur = trackKey(t) === curKey;
        const right = isCur
          ? `<div class="playing-bars ${playing ? '' : 'paused'}"><span></span><span></span><span></span></div>`
          : `<span class="track-src-badge">${sourceBadgeLabel(t)}</span><span class="recent-dur">${escHtml(fmtMs(t.durationMs))}</span>`;
        return `
          <div class="recent-item ${isCur ? 'playing' : ''}" data-recent-idx="${i}">
            <div class="recent-cover-wrap">${coverHtml(t.cover)}</div>
            <div class="recent-meta">
              <div class="recent-title">${escHtml(t.title)}</div>
              <div class="recent-artist artist-link-click" data-click-artist="${escHtml(t.artist)}" data-click-artist-id="${escHtml(t.artistId || '')}" data-click-artist-src="${escHtml(t.source || '')}">${escHtml(t.artist)}</div>
            </div>
            <div class="recent-right">${right}</div>
          </div>`;
      }).join('');
    }

    const fallbackPool = st.waveTracks.length ? st.waveTracks : (cfg.localTracks.length ? cfg.localTracks : (cfg.likes.length ? cfg.likes : cfg.recent));
    const first = (st.forYouTracks?.length ? st.forYouTracks : fallbackPool).slice(0, 14);
    $('sec-releases').classList.toggle('hidden', !first.length);
    if (first.length) $('home-releases-row').innerHTML = first.map((t, i) => coverCardHtml(t, 'rel', i)).join('');

    const second = (st.similarTracks?.length ? st.similarTracks : (fallbackPool.length > 10 ? fallbackPool.slice(8, 22) : (cfg.likes || []).slice(0, 14))).slice(0, 14);
    $('sec-similar').classList.toggle('hidden', !second.length);
    if (second.length) {
      const artists = [];
      const seedPool = (st.similarSeeds?.length ? st.similarSeeds : (cfg.recent || []).concat(second));
      for (const t of seedPool) {
        const a = (t.artist || '').split(',')[0].trim();
        if (a && a !== '—' && !artists.some((x) => x.name === a)) artists.push({ name: a, cover: t.cover });
        if (artists.length >= 2) break;
      }
      $('similar-artists-label').innerHTML = artists
        .map((a) => `${a.cover ? `<img src="${escHtml(a.cover)}" alt="" />` : ''}<span>${escHtml(a.name)}</span>`)
        .join('<span style="opacity:.4">,</span>');
      $('home-similar-row').innerHTML = second.map((t, i) => coverCardHtml(t, 'sim', i)).join('');
    }

    const hasYm = Boolean(cfg.yandexToken);
    const relSec = $('home-releases-section');
    if (relSec) {
      const showRel = hasYm && st.ymReleases.length > 0;
      relSec.classList.toggle('hidden', !showRel);
      if (showRel && $('home-ym-releases-row')) {
        $('home-ym-releases-row').innerHTML = st.ymReleases.map((t, i) => coverCardHtml(t, 'ymrel', i)).join('');
      }
    }

    const chartSec = $('home-charts-section');
    if (chartSec) {
      const showCharts = hasYm && st.ymCharts.length > 0;
      chartSec.classList.toggle('hidden', !showCharts);
      if (showCharts && $('home-charts-row')) {
        $('home-charts-row').innerHTML = st.ymCharts.map((t, i) => coverCardHtml(t, 'chart', i, t.chartRank || (i + 1))).join('');
      }
    }
  }

  function coverCardHtml(t, group, idx, rankBadge = null) {
    return `
      <div class="cover-card" data-card-group="${group}" data-card-idx="${idx}">
        <div class="cover-art-box">
          ${coverHtml(t.cover)}
          ${rankBadge != null ? `<span class="chart-rank-badge">${rankBadge}</span>` : ''}
          <button class="cover-card-menu-btn" data-card-menu="1" title="Меню">⋮</button>
          <div class="cover-play-badge"><span class="ico ico-sm ico-play"></span></div>
        </div>
        <div class="cover-title">${escHtml(t.title)}</div>
        <div class="cover-artist artist-link-click" data-click-artist="${escHtml(t.artist)}" data-click-artist-id="${escHtml(t.artistId || '')}" data-click-artist-src="${escHtml(t.source || '')}">${escHtml(t.artist)}</div>
      </div>`;
  }

  function getHomeCardTrackList(group) {
    const cfg = NexoryStore.get();
    const fallbackPool = st.waveTracks.length ? st.waveTracks : (cfg.localTracks.length ? cfg.localTracks : (cfg.likes.length ? cfg.likes : cfg.recent));
    if (group === 'rel') return (st.forYouTracks?.length ? st.forYouTracks : fallbackPool).slice(0, 14);
    if (group === 'sim') return (st.similarTracks?.length ? st.similarTracks : (fallbackPool.length > 10 ? fallbackPool.slice(8, 22) : (cfg.likes || []).slice(0, 14))).slice(0, 14);
    if (group === 'ymrel') return st.ymReleases;
    if (group === 'chart') return st.ymCharts;
    return [];
  }

  // ===== 1:1 MAIN PLAYER & DRAGGABLE QUEUE + FULL-PLAYER QUEUE =====
  function renderQueueRowsHtml(playing) {
    return st.queue.map((t, i) => {
      const active = i === st.queueIdx;
      const liked = isLiked(t);
      return `
        <div class="track-row ${active ? 'playing' : ''}" draggable="true" data-q-idx="${i}">
          <div class="track-row-cover">${coverHtml(t.cover)}</div>
          <div class="track-row-info">
            <div class="track-row-title">${escHtml(t.title)}</div>
            <div class="track-row-artist artist-link-click" data-click-artist="${escHtml(t.artist)}" data-click-artist-id="${escHtml(t.artistId || '')}" data-click-artist-src="${escHtml(t.source || '')}">${escHtml(t.artist)}</div>
          </div>
          <span class="track-src-badge">${sourceBadgeLabel(t)}</span>
          <div class="recent-dur" style="min-width:34px;text-align:right">
            ${active ? `<div class="playing-bars ${playing ? '' : 'paused'}"><span></span><span></span><span></span></div>` : escHtml(fmtMs(t.durationMs))}
          </div>
          <div class="track-row-actions">
            <button class="icon-action ${liked ? 'liked' : ''}" data-qact="like" data-q-idx="${i}" title="Нравится"><span class="ico ico-sm ico-heart"></span></button>
            <button class="icon-action" data-qact="menu" data-q-idx="${i}" title="Меню">⋮</button>
            <button class="icon-action" data-qact="del" data-q-idx="${i}" title="Убрать из очереди">✕</button>
          </div>
        </div>`;
    }).join('');
  }

  function renderMainPlayerQueue() {
    if ($('np-context-chip')) $('np-context-chip').textContent = st.queueContext || 'Очередь воспроизведения';
    if ($('np-queue-count')) $('np-queue-count').textContent = String(st.queue.length);
    if ($('fp-queue-count')) $('fp-queue-count').textContent = String(st.queue.length);

    const emptyHtml = `<div style="padding:36px 12px;text-align:center;color:var(--text-tertiary);font-size:13px">Очередь пуста — включи трек, локальный файл или Мою волну</div>`;
    const rowsHtml = st.queue.length ? renderQueueRowsHtml(!activeAudio().paused) : emptyHtml;

    if ($('np-queue-list')) $('np-queue-list').innerHTML = rowsHtml;
    if ($('fp-queue-list')) $('fp-queue-list').innerHTML = rowsHtml;
    updateNextTrackPreview();
  }

  function getNextQueueCandidate() {
    if (!st.queue.length || st.queueIdx < 0) return null;
    if (st.repeat === 'one') return null;
    if (st.shuffle && st.queue.length > 1) {
      if (st.shuffledNextIdx < 0 || st.shuffledNextIdx >= st.queue.length || st.shuffledNextIdx === st.queueIdx) {
        let pick;
        do { pick = Math.floor(Math.random() * st.queue.length); } while (pick === st.queueIdx);
        st.shuffledNextIdx = pick;
      }
      return { idx: st.shuffledNextIdx, track: st.queue[st.shuffledNextIdx] };
    }
    const nextIdx = st.queueIdx + 1;
    if (nextIdx < st.queue.length) return { idx: nextIdx, track: st.queue[nextIdx] };
    if (st.repeat === 'all' && !st.isWaveQueue) return { idx: 0, track: st.queue[0] };
    return null;
  }

  function updateNextTrackPreview() {
    const cfg = NexoryStore.get();
    const show = cfg.showNextTrack !== false;
    const cand = getNextQueueCandidate();
    const nextT = cand?.track || null;
    for (const prefix of ['np', 'fp']) {
      const box = $(`${prefix}-next-preview`);
      if (!box) continue;
      if (!show || !nextT) {
        box.classList.add('hidden');
        continue;
      }
      box.classList.remove('hidden');
      if ($(`${prefix}-next-cover`)) $(`${prefix}-next-cover`).src = nextT.cover || FALLBACK_ART;
      if ($(`${prefix}-next-title`)) $(`${prefix}-next-title`).textContent = nextT.title || '—';
      if ($(`${prefix}-next-artist`)) $(`${prefix}-next-artist`).textContent = nextT.artist || '—';
    }
  }

  // ===== 1:1 FLOATING TOP SEARCH & WINDOW SEARCH (WITH TYPE FILTERS) =====
  function openSearch() {
    if (NexoryStore.get().searchMode === 'window') {
      switchView('search');
      return;
    }
    $('top-search-backdrop').classList.add('open');
    $('top-search-panel').classList.add('open');
    syncSearchSourceButtons();
    syncSearchTypeButtons();
    renderSearchResultsInto($('top-search-results'), $('top-search-input').value.trim());
    setTimeout(() => $('top-search-input').focus(), 30);
  }

  function closeTopSearch() {
    $('top-search-backdrop').classList.remove('open');
    $('top-search-panel').classList.remove('open');
  }

  function syncSearchSourceButtons() {
    qsa('#top-search-sources .src-icon-btn').forEach((b) => b.classList.toggle('active', b.dataset.src === st.searchSource));
    qsa('#win-search-sources .pill-tab').forEach((b) => b.classList.toggle('active', b.dataset.src === st.searchSource));
  }

  function syncSearchTypeButtons() {
    qsa('#top-search-types .pill-tab, #win-search-types .pill-tab').forEach((b) => {
      b.classList.toggle('active', b.dataset.stype === st.searchType);
    });
  }

  async function runSearch(rawQ) {
    const q = String(rawQ || '').trim();
    $('btn-top-search-clear')?.classList.toggle('hidden', !q);
    const target = NexoryStore.get().searchMode === 'window' && st.view === 'search'
      ? $('win-search-results')
      : $('top-search-results');

    if (!q) {
      st.searchData = { tracks: [], albums: [], artists: [], playlists: [] };
      renderSearchResultsInto(target, '');
      return;
    }

    const cfg = NexoryStore.get();
    const hist = [q, ...(cfg.searchHistory || []).filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 10);
    NexoryStore.patch({ searchHistory: hist });

    target.classList.remove('hidden');
    target.innerHTML = `<div style="padding:18px;text-align:center;color:var(--text-tertiary);font-size:13px">Ищем «${escHtml(q)}»...</div>`;
    if (st.view === 'search') $('win-search-empty').classList.add('hidden');

    try {
      const res = st.searchType === 'lyrics'
        ? await NexoryApi.searchByLyrics(q)
        : await NexoryApi.search(q, st.searchSource);
      st.searchData = {
        tracks: res.tracks || [],
        albums: res.albums || [],
        artists: res.artists || [],
        playlists: res.playlists || [],
      };
      renderSearchResultsInto(target, q);
    } catch (e) {
      if (st.searchSource === 'spotify' && !NexoryApi.spotify.isConfigured()) {
        target.innerHTML = `
          <div style="padding:20px 16px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:10px">
            <div style="font-size:13.5px;color:var(--text-secondary)">Чтобы искать в Spotify — подключи аккаунт в 1 клик (или Client ID:Secret)</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center">
              <button type="button" class="btn-spotify-login" style="flex:0 0 auto;padding:0 18px" data-quick-sp-login="1">
                <img src="assets/images/source-spotify.svg" alt="" />
                <span>Войти через Spotify</span>
              </button>
              <button type="button" class="btn-secondary" data-quick-open-int="1">Настройки интеграций</button>
            </div>
          </div>`;
      } else {
        target.innerHTML = `<div style="padding:18px;text-align:center;color:#f87171;font-size:13px">${escHtml(e.message || 'Ошибка поиска')}</div>`;
      }
    }
  }

  function renderSearchResultsInto(container, q) {
    const hist = NexoryStore.get().searchHistory || [];
    if (!q) {
      if (container === $('top-search-results')) {
        if (!hist.length) {
          container.classList.add('hidden');
          return;
        }
        container.classList.remove('hidden');
        container.innerHTML = `
          <div class="search-group-title" style="display:flex;justify-content:space-between">
            <span>Недавние запросы</span>
            <button id="btn-clear-sh" style="color:var(--text-tertiary);font-size:11px">Очистить</button>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;padding:4px 8px">
            ${hist.map((h) => `<button class="pill-tab" data-hq="${escHtml(h)}">${escHtml(h)}</button>`).join('')}
          </div>`;
      } else {
        container.innerHTML = '';
        $('win-search-empty').classList.remove('hidden');
      }
      return;
    }

    container.classList.remove('hidden');
    const { tracks = [], albums = [], artists = [], playlists = [] } = st.searchData;
    const tp = st.searchType || 'all';
    const isLyricsMode = tp === 'lyrics';
    const showArtists = !isLyricsMode && (tp === 'all' || tp === 'artists') && artists.length > 0;
    const showAlbums = !isLyricsMode && (tp === 'all' || tp === 'albums') && albums.length > 0;
    const showPlaylists = !isLyricsMode && (tp === 'all' || tp === 'playlists') && playlists.length > 0;
    const showTracks = (isLyricsMode || tp === 'all' || tp === 'tracks') && tracks.length > 0;

    if (!showArtists && !showAlbums && !showPlaylists && !showTracks) {
      container.innerHTML = `<div style="padding:22px;text-align:center;color:var(--text-tertiary);font-size:13px">Ничего не найдено</div>`;
      return;
    }

    let html = '';
    if (showArtists) {
      if (window.NexoryArtistUI?.renderArtistCardHtml) {
        html += `<div class="search-group-title">Исполнители</div><div class="search-artists-strip">${artists.map((a) => window.NexoryArtistUI.renderArtistCardHtml(a, { compact: true })).join('')}</div>`;
      } else {
        html += `<div class="search-group-title">Исполнители</div><div class="search-mini-cards">${artists.map((a, i) => `
          <button class="search-mini-card artist" data-sartist="${i}">
            ${a.cover ? `<img src="${escHtml(a.cover)}" alt="" />` : `<img src="${FALLBACK_ART}" alt="" />`}
            <div class="smc-t">${escHtml(a.name)}</div>
          </button>`).join('')}</div>`;
      }
    }
    if (showAlbums) {
      html += `<div class="search-group-title">Альбомы</div><div class="search-mini-cards">${albums.map((a, i) => `
        <button class="search-mini-card" data-salbum="${i}">
          ${a.cover ? `<img src="${escHtml(a.cover)}" alt="" />` : `<img src="${FALLBACK_ART}" alt="" />`}
          <div class="smc-t">${escHtml(a.title)}</div>
          <div class="smc-s">${escHtml(a.artist)}</div>
        </button>`).join('')}</div>`;
    }
    if (showPlaylists) {
      html += `<div class="search-group-title">Плейлисты</div><div class="search-mini-cards">${playlists.map((p, i) => `
        <button class="search-mini-card" data-splaylist="${i}">
          ${p.cover ? `<img src="${escHtml(p.cover)}" alt="" />` : `<img src="${FALLBACK_ART}" alt="" />`}
          <div class="smc-t">${escHtml(p.title)}</div>
          <div class="smc-s">${escHtml(p.artist || '')}</div>
        </button>`).join('')}</div>`;
    }
    if (showTracks) {
      html += `<div class="search-group-title">${isLyricsMode ? 'Найдено по строчке из текста' : 'Треки'}</div><div class="track-list">${tracks.map((t, i) => trackRowHtml(t, 'search', i)).join('')}</div>`;
    }
    container.innerHTML = html;
  }

  function trackRowHtml(t, listType, idx, extraDel = false) {
    const isCur = trackKey(t) === trackKey(currentTrack());
    const playing = !activeAudio().paused;
    const liked = isLiked(t);
    const eTag = t.explicit ? `<span class="explicit-badge" title="Explicit (E)">E</span>` : '';
    const cTag = t.censored ? `<span class="censored-badge" title="На площадке есть цензура — включи «Без цензуры» в настройках Аудио">!</span>` : '';
    const snipHtml = t.lyricSnippet ? `<div class="lyric-snippet-line">${escHtml(t.lyricSnippet)}</div>` : '';
    return `
      <div class="track-row ${isCur ? 'playing' : ''}" data-list-type="${listType}" data-idx="${idx}">
        <div class="track-row-cover">${coverHtml(t.cover)}</div>
        <div class="track-row-info">
          <div class="track-row-title">${escHtml(t.title)}${eTag}${cTag}</div>
          <div class="track-row-artist"><span class="artist-link-click" data-click-artist="${escHtml(t.artist)}" data-click-artist-id="${escHtml(t.artistId || '')}" data-click-artist-src="${escHtml(t.source || '')}">${escHtml(t.artist)}</span>${t.album ? ` · ${escHtml(t.album)}` : ''}</div>
          ${snipHtml}
        </div>
        <span class="track-src-badge">${sourceBadgeLabel(t)}</span>
        <div class="recent-dur" style="min-width:34px;text-align:right">
          ${isCur ? `<div class="playing-bars ${playing ? '' : 'paused'}"><span></span><span></span><span></span></div>` : escHtml(fmtMs(t.durationMs))}
        </div>
        <div class="track-row-actions">
          <button class="icon-action" data-act="add" data-list-type="${listType}" data-idx="${idx}" title="В плейлист">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14" stroke-linecap="round"/></svg>
          </button>
          <button class="icon-action ${liked ? 'liked' : ''}" data-act="like" data-list-type="${listType}" data-idx="${idx}" title="Нравится">
            <span class="ico ico-sm ico-heart"></span>
          </button>
          <button class="icon-action" data-act="menu" data-list-type="${listType}" data-idx="${idx}" title="Меню">⋮</button>
          ${extraDel ? `<button class="icon-action" data-act="remove" data-list-type="${listType}" data-idx="${idx}" title="Удалить">✕</button>` : ''}
        </div>
      </div>`;
  }

  // ===== LIBRARY DELEGATION (NexoryLibraryUI) =====
  function buildLibraryStatePayload() {
    return {
      ...NexoryStore.get(),
      libTab: st.libTab,
      libSort: st.libSort,
      libFilterText: st.libFilterText,
      libFilterSrc: st.libFilterSrc,
      currentTrack: currentTrack(),
      isPlaying: !activeAudio().paused,
    };
  }

  function openOfflineTracksList() {
    const c = NexoryStore.get();
    const cachedAsTracks = (c.cachedTracks || []).map((ct) => ({
      id: ct.trackKey.split(':').slice(1).join(':') || ct.trackKey,
      source: ct.source || ct.trackKey.split(':')[0] || 'yandex',
      title: ct.title, artist: ct.artist, album: ct.album,
      cover: ct.cover, durationMs: ct.durationMs,
      _cachedKey: ct.trackKey,
    }));
    return [...(c.localTracks || []), ...cachedAsTracks];
  }

  function renderLibrary() {
    if (!window.NexoryLibraryUI) return;
    const state = buildLibraryStatePayload();
    if (st.detail) window.NexoryLibraryUI.renderDetail(st.detail, state);
    else window.NexoryLibraryUI.renderLibrary(state);
    syncWinBackButton();
  }

  function handleDislikeMutations(prevDislikes, nextDislikes) {
    const cur = currentTrack();
    syncDislikeButtons();
    if (st.isWaveQueue && st.queue.length && st.queueIdx >= 0) {
      const dislikedKeys = new Set((nextDislikes || []).map(trackKey));
      const newAdded = (nextDislikes || []).find((d) => !(prevDislikes || []).some((p) => trackKey(p) === trackKey(d)));
      const dislikedArtist = newAdded ? String(newAdded.artist || '').split(',')[0].trim().toLowerCase() : '';
      const before = st.queue.slice(0, st.queueIdx + 1);
      const after = st.queue.slice(st.queueIdx + 1).filter((t) => {
        if (dislikedKeys.has(trackKey(t))) return false;
        if (dislikedArtist && String(t.artist || '').split(',')[0].trim().toLowerCase() === dislikedArtist) return false;
        return true;
      });
      if (after.length !== st.queue.length - (st.queueIdx + 1)) {
        st.queue = [...before, ...after];
        invalidateStandbyPreload();
        if (st.view === 'player' || $('fp-queue-panel')?.classList.contains('open')) renderMainPlayerQueue();
      }
    }
    if (cur && isDisliked(cur)) {
      nextTrack(false);
    }
  }

  // ===== PER-TRACK AUDIO FX PROFILE APPLICATION =====
  function applyPerTrackAudioSettings(track) {
    const cfg = NexoryStore.get();
    const k = trackKey(track);
    const saved = k && cfg.trackSettings ? cfg.trackSettings[k] : null;
    const fxCur = AudioFX.getState();

    if (saved) {
      if (!st.baselineFx) {
        st.baselineFx = {
          speedMode: fxCur.speedMode,
          customSpeed: fxCur.customSpeed,
          eqPreset: fxCur.eqPreset,
          gains: [...(fxCur.gains || [0, 0, 0, 0, 0, 0])],
          preampDb: Number(fxCur.preampDb || 0),
          spaceMode: fxCur.spaceMode,
          spaceIntensity: Number(fxCur.spaceIntensity ?? 85),
          spaceSpeed: Number(fxCur.spaceSpeed ?? 0.2),
          reverbMode: fxCur.reverbMode || 'off',
          reverb: Number(fxCur.reverb ?? 0),
        };
      }
      if (st.baselineLyricsOffsetMs === null) {
        st.baselineLyricsOffsetMs = Number(cfg.lyricsOffsetMs || 0);
      }

      AudioFX.setSpeed(saved.speedMode || 'default', saved.customSpeed ?? 1);
      if (Array.isArray(saved.gains)) {
        saved.gains.forEach((g, idx) => AudioFX.setBand(idx, g));
      }
      if (saved.eqPreset && saved.eqPreset !== 'custom') {
        AudioFX.setPreset(saved.eqPreset);
      }
      AudioFX.setPreamp(saved.preampGain ?? saved.preampDb ?? 0);
      AudioFX.setSpaceConfig({
        mode: saved.spaceMode || 'normal',
        intensity: saved.spaceIntensity ?? 85,
        speed: saved.spaceSpeed ?? 0.2,
      });
      if (saved.reverbMode && AudioFX.setReverbMode) {
        AudioFX.setReverbMode(saved.reverbMode);
      }
      if (saved.reverb !== undefined) {
        AudioFX.setReverb(saved.reverb);
      }
      if (saved.lyricsOffsetMs !== undefined && Number(cfg.lyricsOffsetMs) !== Number(saved.lyricsOffsetMs)) {
        NexoryStore.patch({ lyricsOffsetMs: Number(saved.lyricsOffsetMs) || 0 });
      }
    } else if (st.baselineFx) {
      const b = st.baselineFx;
      st.baselineFx = null;
      AudioFX.setSpeed(b.speedMode || 'default', b.customSpeed ?? 1);
      if (Array.isArray(b.gains)) {
        b.gains.forEach((g, idx) => AudioFX.setBand(idx, g));
      }
      if (b.eqPreset && b.eqPreset !== 'custom') {
        AudioFX.setPreset(b.eqPreset);
      }
      AudioFX.setPreamp(b.preampDb ?? 0);
      AudioFX.setSpaceConfig({
        mode: b.spaceMode || 'normal',
        intensity: b.spaceIntensity ?? 85,
        speed: b.spaceSpeed ?? 0.2,
      });
      if (b.reverbMode && AudioFX.setReverbMode) {
        AudioFX.setReverbMode(b.reverbMode);
      }
      AudioFX.setReverb(b.reverb ?? 0);
      if (st.baselineLyricsOffsetMs !== null) {
        const prevOff = st.baselineLyricsOffsetMs;
        st.baselineLyricsOffsetMs = null;
        if (Number(cfg.lyricsOffsetMs) !== prevOff) {
          NexoryStore.patch({ lyricsOffsetMs: prevOff });
        }
      }
    }
    syncSettingsControls();
    updateFxSummary();
  }

  // ===== PLAYBACK ENGINE (PER-DECK _deckSeq + GAPLESS STANDBY PRELOAD + ZERO DOUBLE-SKIP) =====
  function playQueue(tracks, index = 0, isWave = false, contextLabel = null) {
    if (!tracks || !tracks.length) return;
    invalidateStandbyPreload();
    st.queue = tracks.map((t) => ({ ...t }));
    st.queueIdx = Math.max(0, Math.min(index, st.queue.length - 1));
    st.isWaveQueue = isWave;
    if (contextLabel) st.queueContext = contextLabel;
    else if (!isWave) st.queueContext = 'Очередь воспроизведения';
    loadCurrentTrack(true, false);
    if (st.view === 'player' || $('fp-queue-panel')?.classList.contains('open')) renderMainPlayerQueue();
  }

  async function maybePreloadNextTrack() {
    const cfg = NexoryStore.get();
    const fx = AudioFX.getState();
    if (st.repeat === 'one') return;
    if (cfg.gapless === false && !fx.crossfade) return;
    if (st.loadingTrack || st.nextInFlight) return;
    const cand = getNextQueueCandidate();
    const nextT = cand?.track;
    if (!nextT) return;
    const k = trackKey(nextT);
    if (!k) return;
    if (st.standbyPreload && st.standbyPreload.trackKey === k) return;
    if (st.preloadInFlightKey === k) return;

    st.preloadInFlightKey = k;
    try {
      const url = await NexoryApi.resolvePlayableUrl(nextT);
      if (st.preloadInFlightKey !== k) return;
      const stillNext = getNextQueueCandidate()?.track;
      if (!stillNext || trackKey(stillNext) !== k) return;
      const ok = AudioFX.preloadStandby(url);
      if (ok) {
        st.standbyPreload = { trackKey: k, playableUrl: url, ready: true };
      }
    } catch {
      // Ignore preload errors; loadCurrentTrack will resolve normally on advance
    } finally {
      if (st.preloadInFlightKey === k) st.preloadInFlightKey = null;
    }
  }

  async function loadCurrentTrack(autoplay = true, useCrossfade = false, initialSeekSec = null) {
    const track = currentTrack();
    if (!track) return;
    const seq = ++st.loadSeq;
    const k = trackKey(track);
    st.loadingTrack = true;
    st.userPausedDuringLoad = false;
    st.shuffledNextIdx = -1;

    applyPerTrackAudioSettings(track);
    updateNowPlayingUI(track);
    updateNextTrackPreview();
    recordRecent(track);
    if (st.isWaveQueue && track.id) {
      NexoryApi.waveFeedback?.('trackStarted', track.id);
      if (st.queue.length - st.queueIdx <= 3 && !st.wavePrefetching) {
        st.wavePrefetching = true;
        const existingIds = new Set(st.queue.map((t) => String(t.id)));
        const recentIds = (NexoryStore.get().recent || []).slice(0, 25).map((t) => t.id);
        NexoryApi.waveFetch({ continueSession: true, excludeIds: [...existingIds, ...recentIds] })
          .then((rawMore) => {
            if (!st.isWaveQueue) return;
            const curIds = new Set(st.queue.map((t) => String(t.id)));
            const fresh = filterNonDisliked(rawMore).filter((t) => !curIds.has(String(t.id)));
            if (fresh.length) {
              st.queue.push(...fresh);
              renderQueue();
              updateNextTrackPreview();
            }
          })
          .catch(() => {})
          .finally(() => { st.wavePrefetching = false; });
      }
    }
    if (st.lyricsOpen || NexoryStore.get().overlay?.enabled) loadLyricsForCurrent();

    try {
      AudioFX.attachDecks(deckA, deckB);
      await AudioFX.resumeIfNeeded();

      const preloadedMatch = Boolean(
        st.standbyPreload &&
        st.standbyPreload.trackKey === k &&
        st.standbyPreload.playableUrl
      );
      const playableUrl = preloadedMatch
        ? st.standbyPreload.playableUrl
        : await NexoryApi.resolvePlayableUrl(track);

      if (seq !== st.loadSeq || trackKey(currentTrack()) !== k) return;

      const wantAutoplay = Boolean(autoplay && !st.userPausedDuringLoad);
      const newEl = await AudioFX.crossfadeTo(playableUrl, wantAutoplay, useCrossfade && wantAutoplay, preloadedMatch);
      if (seq !== st.loadSeq || trackKey(currentTrack()) !== k) {
        try { newEl?.pause?.(); } catch {}
        return;
      }
      if (st.userPausedDuringLoad && newEl && !newEl.paused) {
        try { newEl.pause(); } catch {}
      }

      // Assign monotonic _deckSeq ONLY after crossfadeTo succeeds and newEl is active!
      if (newEl) {
        newEl._deckSeq = ++st.deckSeqCounter;
      }
      st.standbyPreload = null;
      st.preloadInFlightKey = null;

      if (Number.isFinite(initialSeekSec) && initialSeekSec > 0 && newEl) {
        const applyInitSeek = () => {
          if (seq !== st.loadSeq) return;
          if (Number.isFinite(newEl.duration) && newEl.duration > 0) {
            newEl.currentTime = Math.min(newEl.duration - 0.5, Math.max(0, initialSeekSec));
            st.smoothAnchorAudio = newEl.currentTime;
            st.smoothAnchorPerf = performance.now();
            updateDockProgressUI((newEl.currentTime / newEl.duration) * 100);
          }
        };
        if (newEl.readyState >= 1) applyInitSeek();
        else newEl.addEventListener('loadedmetadata', applyInitSeek, { once: true });
      }

      st.smoothAnchorAudio = newEl?.currentTime || 0;
      st.smoothAnchorPerf = performance.now();
      saveLastSession(true);
      syncDiscord(true);
      pushOverlay(true);
      if (NexoryStore.get().autoCacheListened && track.source !== 'local' && !isCached(track)) {
        cacheTrackOffline(track, true);
      }
      // Early standby preload of next track (~1.8s after play starts) so pressing Next is instant!
      clearTimeout(st.earlyPreloadTimer);
      st.earlyPreloadTimer = setTimeout(() => {
        if (seq === st.loadSeq && !st.loadingTrack) maybePreloadNextTrack();
      }, 1800);
    } catch (e) {
      const msg = String(e?.message || e || '');
      const isAbort = e?.name === 'AbortError'
        || /interrupted by a call to pause|interrupted by a new load request|play\(\) request was interrupted/i.test(msg);
      if (!isAbort && seq === st.loadSeq) toast(msg || 'Не удалось воспроизвести трек');
    } finally {
      if (seq === st.loadSeq) {
        st.loadingTrack = false;
        syncPlayIcons();
        refreshActiveHighlights();
      }
    }
  }

  function recordRecent(track) {
    if (!track) return;
    if (typeof NexoryStore.addRecent === 'function') {
      NexoryStore.addRecent(track);
    } else {
      const cfg = NexoryStore.get();
      const k = trackKey(track);
      const next = [{ ...track, playedAt: Date.now() }, ...(cfg.recent || []).filter((x) => trackKey(x) !== k)].slice(0, 60);
      NexoryStore.patch({ recent: next });
    }
  }

  function extractDockCoverColor(coverUrl) {
    const el = $('dock-bg-color');
    if (!el) return;
    if (!coverUrl || coverUrl === FALLBACK_ART) {
      el.style.backgroundImage = '';
      el.style.backgroundColor = 'rgba(255, 255, 255, 0.04)';
      return;
    }
    el.style.backgroundImage = `url("${coverUrl}")`;
  }

  function triggerTitleArtistAnimation() {
    for (const [tId, aId] of [['np-title', 'np-artist'], ['fp-title', 'fp-artist']]) {
      const tEl = $(tId);
      const aEl = $(aId);
      if (tEl) {
        tEl.classList.remove('animate-track-title-in');
        void tEl.offsetWidth;
        tEl.classList.add('animate-track-title-in');
      }
      if (aEl) {
        aEl.classList.remove('animate-track-artist-in');
        void aEl.offsetWidth;
        aEl.classList.add('animate-track-artist-in');
      }
    }
  }

  function updateNowPlayingUI(track) {
    const cover = track?.cover || FALLBACK_ART;
    const title = track?.title || 'Ничего не играет';
    const artist = track?.artist || '—';
    const k = trackKey(track);
    const trackChanged = k !== st.lastTrackUiKey;
    st.lastTrackUiKey = k;

    $('dock-cover-img').src = cover;
    if ($('dock-bg-cover')) $('dock-bg-cover').style.backgroundImage = `url("${cover}")`;
    extractDockCoverColor(cover);
    $('dock-title').textContent = title;
    $('dock-artist').textContent = artist;

    $('np-cover-img').src = cover;
    if ($('np-cover-bg')) $('np-cover-bg').style.backgroundImage = `url("${cover}")`;
    $('np-artist-avatar').src = cover;
    $('np-title').textContent = title;
    $('np-artist').textContent = artist;

    $('fp-cover-img').src = cover;
    if ($('fp-cover-bg')) $('fp-cover-bg').style.backgroundImage = `url("${cover}")`;
    $('fp-artist-avatar').src = cover;
    $('fp-title').textContent = title;
    $('fp-artist').textContent = artist;
    $('fp-ambient-bg').style.backgroundImage = `url("${cover}")`;
    if ($('fp-ambient-bg-2')) $('fp-ambient-bg-2').style.backgroundImage = `url("${cover}")`;
    $('fp-large-bleed').style.backgroundImage = `url("${cover}")`;
    window.NexoryRooms?.onLocalPlaybackChanged?.();

    if (window.NexoryMiniPlayer?.syncTrack) {
      window.NexoryMiniPlayer.syncTrack(track);
    } else {
      $('mini-cover-img').src = cover;
      $('mini-title').textContent = title;
      $('mini-artist').textContent = artist;
    }

    if (trackChanged) {
      triggerTitleArtistAnimation();
      if (NexoryStore.get().adaptcover) applyAdaptCoverForCurrent();
    }

    syncLikeButtons();
    syncDislikeButtons();
    if ('mediaSession' in navigator && track) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title, artist,
          artwork: track.cover ? [{ src: track.cover, sizes: '300x300', type: 'image/jpeg' }] : [],
        });
      } catch {}
    }
  }

  function togglePlayPause() {
    if (!currentTrack()) {
      if (st.waveTracks.length) playQueue(st.waveTracks, 0, true);
      else if (NexoryStore.get().localTracks?.length) playQueue(NexoryStore.get().localTracks, 0, false, 'Локальные файлы');
      else startMyWave(true);
      return;
    }
    AudioFX.attachDecks(deckA, deckB);
    AudioFX.resumeIfNeeded();
    const a = activeAudio();
    if (st.loadingTrack) {
      st.userPausedDuringLoad = !st.userPausedDuringLoad;
      if (st.userPausedDuringLoad) {
        try { a.pause(); } catch {}
      }
      syncPlayIcons();
      return;
    }
    if (a.paused) {
      st.userPausedDuringLoad = false;
      a.play().catch(() => {});
    } else {
      a.pause();
    }
    setTimeout(() => window.NexoryRooms?.onLocalPlaybackChanged?.(), 80);
  }

  async function nextTrack(fromEnded = false, fromCrossfade = false) {
    if (!st.queue.length || st.nextInFlight) return;
    if (fromCrossfade && st.loadingTrack) return;

    st.nextInFlight = true;
    const myGen = ++st.nextGen;

    try {
      if (fromEnded && st.repeat === 'one') {
        const a = activeAudio();
        recordSeekTime();
        a.currentTime = 0;
        a._deckSeq = ++st.deckSeqCounter;
        st.autoAdvanceFiredDeckSeq = 0;
        st.endedFallbackFiredDeckSeq = 0;
        st.smoothAnchorAudio = 0;
        st.smoothAnchorPerf = performance.now();
        a.play().catch(() => {});
        return;
      }

      if (window.NexoryRooms?.handleLocalNext?.(fromEnded)) return;

      const cfg = NexoryStore.get();
      let nextIdx;
      if (st.shuffle && st.queue.length > 1) {
        if (st.shuffledNextIdx >= 0 && st.shuffledNextIdx < st.queue.length && st.shuffledNextIdx !== st.queueIdx) {
          nextIdx = st.shuffledNextIdx;
        } else {
          do { nextIdx = Math.floor(Math.random() * st.queue.length); } while (nextIdx === st.queueIdx);
        }
        st.shuffledNextIdx = -1;
      } else {
        nextIdx = st.queueIdx + 1;
      }

      const prevTr = currentTrack();
      if (st.isWaveQueue && prevTr?.id) {
        const aCur = activeAudio();
        const played = aCur?.currentTime || 0;
        const dur = aCur?.duration || 0;
        const ev = (fromEnded || fromCrossfade || (dur > 0 && played >= dur * 0.75)) ? 'trackFinished' : 'skip';
        NexoryApi.waveFeedback?.(ev, prevTr.id, played);
      }

      if (nextIdx >= st.queue.length) {
        if (st.isWaveQueue) {
          st.loadingTrack = true;
          try {
            const existingIds = new Set(st.queue.map((t) => String(t.id)));
            const recentIds = (NexoryStore.get().recent || []).slice(0, 25).map((t) => t.id);
            const rawMore = filterNonDisliked(await NexoryApi.waveFetch({
              continueSession: true,
              excludeIds: [...existingIds, ...recentIds],
            }));
            const more = rawMore.filter((t) => !existingIds.has(String(t.id)));
            if (st.nextGen !== myGen) return;
            if (more.length > 0) {
              st.queue.push(...more);
              st.queueIdx = nextIdx;
              st.loadingTrack = false;
              loadCurrentTrack(true, fromCrossfade || AudioFX.getState().crossfade);
              return;
            }
          } catch {}
          st.loadingTrack = false;
        } else if (cfg.queueSimilar && st.repeat !== 'all' && currentTrack()) {
          st.loadingTrack = true;
          try {
            const existingIds = new Set(st.queue.map((t) => String(t.id)));
            const rawSim = filterNonDisliked(await NexoryApi.fetchWaveByTrack(currentTrack()));
            const sim = rawSim.filter((t) => !existingIds.has(String(t.id)));
            if (st.nextGen !== myGen) return;
            if (sim.length > 0) {
              st.queue.push(...sim);
              st.queueIdx = nextIdx;
              st.loadingTrack = false;
              loadCurrentTrack(true, fromCrossfade || AudioFX.getState().crossfade);
              return;
            }
          } catch {}
          st.loadingTrack = false;
        }

        if (st.repeat === 'all') nextIdx = 0;
        else return;
      }

      st.queueIdx = nextIdx;
      const allowFade = !fromEnded && (fromCrossfade || AudioFX.getState().crossfade);
      loadCurrentTrack(true, allowFade);
    } finally {
      if (st.nextGen === myGen) st.nextInFlight = false;
    }
  }

  function prevTrack() {
    if (window.NexoryRooms?.handleLocalPrev?.()) return;
    if (!st.queue.length) return;
    const a = activeAudio();
    if (a.currentTime > 3) {
      recordSeekTime();
      a.currentTime = 0;
      st.smoothAnchorAudio = 0;
      st.smoothAnchorPerf = performance.now();
      return;
    }
    invalidateStandbyPreload();
    st.queueIdx = st.queueIdx > 0 ? st.queueIdx - 1 : (st.repeat === 'all' ? st.queue.length - 1 : 0);
    loadCurrentTrack(true, AudioFX.getState().crossfade);
  }

  function toggleLike(track) {
    if (!track) return;
    const cfg = NexoryStore.get();
    const k = trackKey(track);
    const exists = (cfg.likes || []).some((x) => trackKey(x) === k);
    const likes = exists ? cfg.likes.filter((x) => trackKey(x) !== k) : [track, ...(cfg.likes || [])];
    NexoryStore.patch({ likes });
    toast(exists ? 'Убрано из любимых' : 'Добавлено в любимые');
    if (!exists && cfg.autoCacheLiked && track.source !== 'local' && !isCached(track)) {
      cacheTrackOffline(track, true);
    }
    syncLikeButtons();
    refreshActiveHighlights();
  }

  async function cacheTrackOffline(track, silent = false) {
    if (!track || track.source === 'local') { if (!silent) toast('Локальный файл уже на компьютере'); return; }
    if (isCached(track)) { if (!silent) toast('Трек уже в офлайн-кэше'); return; }
    if (silent) {
      const limitGb = Number(NexoryStore.get().cacheMaxGb ?? 2);
      if (limitGb > 0) {
        const stats = await NexoryDesktop.getStorageStats().catch(() => null);
        if (stats && stats.cacheBytes >= limitGb * 1073741824) return;
      }
    } else {
      toast('Сохраняем в офлайн-кэш...');
    }
    try {
      const { url } = await NexoryApi.resolveDirectUrl(track);
      await NexoryDesktop.cacheTrack({
        trackKey: trackKey(track),
        url,
        title: track.title,
        artist: track.artist,
        album: track.album || '',
        cover: track.cover || null,
        durationMs: track.durationMs || 0,
        source: track.source || 'yandex',
      });
      await NexoryStore.refreshLocalData();
      if (!silent) toast('Сохранено в «Скачанные»');
      if (st.view === 'library') renderLibrary();
    } catch (e) {
      if (!silent) toast(`Не удалось сохранить: ${e.message || e}`);
    }
  }

  function syncLikeButtons() {
    const liked = isLiked(currentTrack());
    for (const [btnId, icoId] of [['btn-dock-like', 'dock-like-ico'], ['np-btn-like', 'np-like-ico'], ['fp-btn-like', 'fp-like-ico']]) {
      $(btnId)?.classList.toggle('liked', liked);
      if ($(icoId)) $(icoId).className = `ico ico-sm ${liked ? 'ico-heart-bold' : 'ico-heart'}`;
    }
  }

  function syncDislikeButtons() {
    const disliked = isDisliked(currentTrack());
    for (const btnId of ['np-btn-dislike', 'fp-btn-dislike']) {
      $(btnId)?.classList.toggle('disliked', disliked);
    }
  }

  function syncPlayIcons() {
    const playing = !activeAudio().paused && !!currentTrack();
    const cls = playing ? 'ico-pause' : 'ico-play';
    $('dock-play-ico').className = `ico ${cls}`;
    $('np-play-ico').className = `ico ${cls}`;
    $('fp-play-ico').className = `ico ${cls}`;
    if (window.NexoryMiniPlayer?.syncPlayState) {
      window.NexoryMiniPlayer.syncPlayState(playing);
    } else if ($('mini-play-ico')) {
      $('mini-play-ico').className = `ico ${cls}`;
    }
    $('wave-play-ico').className = `ico ico-sm ${playing && st.isWaveQueue ? 'ico-pause' : 'ico-play'}`;
    $('wave-play-label').textContent = playing && st.isWaveQueue ? 'Пауза' : 'Слушать';
    $('full-player').classList.toggle('paused', !playing);
  }

  function syncModeButtons() {
    const rep = st.repeat !== 'off';
    for (const id of ['btn-repeat', 'np-btn-repeat', 'fp-btn-repeat']) $(id)?.classList.toggle('active', rep);
    for (const id of ['btn-shuffle', 'np-btn-shuffle', 'fp-btn-shuffle']) $(id)?.classList.toggle('active', st.shuffle);
    if (window.NexoryMiniPlayer?.syncModes) {
      window.NexoryMiniPlayer.syncModes(st.repeat, st.shuffle);
    }
    updateNextTrackPreview();
  }

  function refreshActiveHighlights() {
    if (st.view === 'home') renderHomeSections();
    if (st.view === 'player' || $('fp-queue-panel')?.classList.contains('open')) renderMainPlayerQueue();
    if (st.view === 'library') renderLibrary();
    if (st.view === 'artist') window.NexoryArtistUI?.render?.();
  }

  // ===== DISCORD RPC & DESKTOP OVERLAY BROADCAST =====
  async function syncDiscord(force = false) {
    const cfg = NexoryStore.get();
    const t = currentTrack();
    const a = activeAudio();
    const key = `${cfg.discordEnabled}:${cfg.discordClientId}:${trackKey(t)}:${!a.paused}`;
    if (!force && key === st.lastDiscordKey) return;
    st.lastDiscordKey = key;
    const pill = $('discord-status-pill');
    const adminHint = $('discord-admin-hint');
    if (!cfg.discordEnabled) {
      if (pill) { pill.textContent = 'Отключено'; pill.classList.remove('ok'); }
      if (adminHint) adminHint.classList.add('hidden');
      NexoryDesktop.discordUpdate({ enabled: false }).catch(() => {});
      return;
    }
    if (!cfg.discordClientId) {
      if (pill) { pill.textContent = 'Войдите или укажите ID'; pill.classList.remove('ok'); }
      if (adminHint) adminHint.classList.add('hidden');
      return;
    }
    try {
      const res = String(await NexoryDesktop.discordUpdate({
        enabled: true,
        clientId: cfg.discordClientId,
        title: t?.title || '',
        artist: t?.artist || '',
        coverUrl: t?.cover || null,
        playing: !a.paused,
        elapsedSec: a.currentTime || 0,
        durationSec: a.duration || (t?.durationMs ? t.durationMs / 1000 : 0),
      }) || '');
      if (adminHint) adminHint.classList.toggle('hidden', res !== 'admin_required');
      if (pill) {
        if (res === 'connected' || res.startsWith('connected:')) {
          const uname = res.includes(':') ? res.split(':').slice(1).join(':') : '';
          pill.textContent = uname ? `Подключено: ${uname}` : 'Активно в Discord';
          pill.classList.add('ok');
        } else if (res === 'admin_required') {
          pill.textContent = 'Discord от админа';
          pill.classList.remove('ok');
        } else if (res === 'invalid_id') {
          pill.textContent = 'Неверный App ID';
          pill.classList.remove('ok');
        } else if (res === 'not_running') {
          pill.textContent = 'Discord не запущен';
          pill.classList.remove('ok');
        } else {
          pill.textContent = 'Отключено';
          pill.classList.remove('ok');
        }
      }
    } catch {
      if (pill) { pill.textContent = 'Ошибка Discord'; pill.classList.remove('ok'); }
      if (adminHint) adminHint.classList.add('hidden');
    }
  }

  function resolveAccentCssColor() {
    try {
      const raw = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim();
      if (!raw) return '#ffffff';
      if (raw.startsWith('#') || raw.startsWith('rgb')) return raw;
      return `hsl(${raw})`;
    } catch {
      return '#ffffff';
    }
  }

  function pushOverlay(force = false) {
    const cfg = NexoryStore.get();
    if (!isOverlayAllowed(cfg)) return;
    const ov = cfg.overlay || {};
    const ovMode = ov.mode || 'card';
    const now = performance.now();
    if (!force && now - st.lastOverlayPush < 500) return;
    st.lastOverlayPush = now;

    const t = currentTrack();
    const a = activeAudio();
    const dur = Number.isFinite(a.duration) && a.duration > 0 ? a.duration : (t?.durationMs ? t.durationMs / 1000 : 0);
    const cur = Number.isFinite(a.currentTime) ? a.currentTime : 0;
    const pct = dur > 0 ? (cur / dur) * 100 : 0;
    const lyricText = window.NexoryKaraoke?.getActiveLineText?.() || '';

    NexoryDesktop.overlayUpdate({
      enabled: true,
      mode: ovMode,
      position: ov.position || 'bottom-right',
      border: ov.border || 'default',
      opacity: ov.opacity ?? 0.88,
      size: Math.round((ov.size ?? 1) * 100),
      accent: resolveAccentCssColor(),
      font: cfg.font || 'YS Text',
      title: t?.title || 'Nexory',
      artist: t?.artist || '',
      lyric: lyricText,
      cover: t?.cover || FALLBACK_ART,
      playing: !a.paused && Boolean(t),
      loading: Boolean(st.loadingTrack),
      progress: pct,
      cur,
      dur,
      currentTime: cur,
      duration: dur,
      repeat: st.repeat,
      repeatMode: st.repeat === 'off' ? 'none' : st.repeat,
      shuffle: st.shuffle,
      isShuffled: st.shuffle,
      volume: a?.volume ?? st.lastVolume,
    }).catch(() => {});
  }

  // ===== FULL-SCREEN PLAYER & KARAOKE DELEGATION (NexoryKaraoke) =====
  function openFullPlayer(withLyrics = null) {
    st.fpOpen = true;
    document.body.classList.add('fp-open');
    $('full-player').classList.add('open');
    syncLottieDucks();
    wakeAnimLoop();
    const viewMode = NexoryStore.get().fpViewMode || 'both';
    if (withLyrics !== null) {
      st.lyricsOpen = withLyrics;
      $('full-player').classList.toggle('lyrics-on', st.lyricsOpen);
      $('btn-fp-lyrics').classList.toggle('active', st.lyricsOpen);
      if (st.lyricsOpen && viewMode === 'cover') {
        NexoryStore.patch({ fpViewMode: 'both' });
        applyAppearance();
      }
    } else if (viewMode === 'lyrics') {
      st.lyricsOpen = true;
      $('full-player').classList.add('lyrics-on');
      $('btn-fp-lyrics').classList.add('active');
    }
    if (st.lyricsOpen) loadLyricsForCurrent();
  }

  function closeFullPlayer() {
    st.fpOpen = false;
    document.body.classList.remove('fp-open');
    $('full-player').classList.remove('open');
    $('lyrics-ctx-popover')?.classList.remove('open');
    syncLottieDucks();
    if (st.view === 'home') st.waveEngine?.wake?.();
  }

  async function loadLyricsForCurrent() {
    const track = currentTrack();
    if (!track) {
      window.NexoryKaraoke?.reset?.();
      window.NexoryKaraoke?.renderLyrics?.({ synced: [], plain: '' }, NexoryStore.get());
      return;
    }
    const k = trackKey(track);
    if (st.lyricsCache.has(k)) {
      window.NexoryKaraoke?.renderLyrics?.(st.lyricsCache.get(k), NexoryStore.get());
      window.NexoryKaraoke?.syncTick?.(getSmoothTime(), 0, NexoryStore.get());
      return;
    }
    window.NexoryKaraoke?.renderLyrics?.({ loading: true }, NexoryStore.get());
    const res = await NexoryApi.fetchLyrics(track);
    st.lyricsCache.set(k, res);
    if (trackKey(currentTrack()) === k) {
      window.NexoryKaraoke?.renderLyrics?.(res, NexoryStore.get());
      window.NexoryKaraoke?.syncTick?.(getSmoothTime(), 0, NexoryStore.get());
    }
  }

  function getSmoothTime() {
    const a = activeAudio();
    if (!a) return 0;
    if (a.paused || !st.smoothAnchorPerf) return a.currentTime || 0;
    const elapsed = (performance.now() - st.smoothAnchorPerf) / 1000;
    const est = st.smoothAnchorAudio + elapsed * (a.playbackRate || 1);
    const raw = a.currentTime || 0;
    if (Math.abs(est - raw) > 0.35) {
      st.smoothAnchorAudio = raw;
      st.smoothAnchorPerf = performance.now();
      return raw;
    }
    return est;
  }

  // ===== 7 SEEKBAR STYLES + LIVE FFT ANALYSER =====
  function getWaveformSeed(key, count = 48) {
    const ck = `${key}:${count}`;
    if (st.seekBarsCache.has(ck)) return st.seekBarsCache.get(ck);
    let h = 2166136261;
    for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
    const bars = [];
    for (let i = 0; i < count; i++) {
      h = Math.imul(h ^ (h >>> 15), 2246822519);
      const r = ((h >>> 0) % 1000) / 1000;
      const env = Math.sin(((i + 0.5) / count) * Math.PI);
      bars.push(0.22 + (0.28 + 0.5 * env) * r);
    }
    st.seekBarsCache.set(ck, bars);
    return bars;
  }

  function drawSeekCanvas(canvas, now, lightOnDark) {
    if (!canvas) return;
    const cfg = NexoryStore.get();
    const visPlacement = cfg.visPlacement || (cfg.fpVisualizer === false ? 'off' : 'strip');
    if (visPlacement === 'slider' && window.NexoryKaraoke?.drawVisualizer) {
      window.NexoryKaraoke.drawVisualizer(canvas, cfg, activeAudio(), now);
      return;
    }

    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const a = activeAudio();
    const dur = a.duration || 0;
    const pct = dur > 0 ? Math.max(0, Math.min(1, a.currentTime / dur)) : 0;
    const style = cfg.seekStyle || 'classic';
    const mid = h / 2;
    const splitX = w * pct;
    const playing = !a.paused;
    const t = now * 0.003;

    const activeCol = lightOnDark ? '#ffffff' : getComputedStyle(document.documentElement).getPropertyValue('--text-primary') || '#fff';
    const mutedCol = lightOnDark ? 'rgba(255,255,255,0.24)' : 'rgba(128,128,128,0.28)';

    if (style === 'thin') {
      ctx.fillStyle = mutedCol; ctx.fillRect(0, mid - 1, w, 2);
      ctx.fillStyle = activeCol; ctx.fillRect(0, mid - 1, splitX, 2);
    } else if (style === 'smooth') {
      roundRect(ctx, 0, mid - 3.5, w, 7, 3.5, mutedCol);
      if (splitX > 2) roundRect(ctx, 0, mid - 3.5, Math.max(7, splitX), 7, 3.5, activeCol);
    } else if (style === 'gradient') {
      roundRect(ctx, 0, mid - 3, w, 6, 3, mutedCol);
      const g = ctx.createLinearGradient(0, 0, w, 0);
      const shift = (Math.sin(t * 0.5) + 1) * 0.5;
      g.addColorStop(0, '#f472b6'); g.addColorStop(0.35 + shift * 0.3, '#a78bfa'); g.addColorStop(1, '#38bdf8');
      if (splitX > 2) roundRect(ctx, 0, mid - 3, Math.max(6, splitX), 6, 3, g);
    } else if (style === 'wavy') {
      ctx.strokeStyle = mutedCol; ctx.lineWidth = 2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(splitX, mid); ctx.lineTo(w, mid); ctx.stroke();
      ctx.strokeStyle = activeCol; ctx.lineWidth = 2.4;
      ctx.beginPath();
      const phase = playing ? t * 2.2 : 0;
      const amp = playing ? 3.8 : 2.2;
      for (let x = 0; x <= splitX; x += 2) {
        const y = mid + Math.sin(x * 0.16 - phase) * amp;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    } else if (style === 'waveform' || style === 'live') {
      const count = Math.min(96, Math.max(44, Math.round(w / 7.5)));
      const seedBars = getWaveformSeed(trackKey(currentTrack()) || 'nexory', count);
      const liveFft = (style === 'live' && playing && cfg.fpVisualizer !== false) ? AudioFX.getFrequencyBars(seedBars.length) : null;
      const gap = w / seedBars.length;
      const bw = Math.min(3.2, Math.max(2, gap * 0.48));
      for (let i = 0; i < seedBars.length; i++) {
        const x = i * gap + (gap - bw) / 2;
        const amp = liveFft ? Math.max(0.18, liveFft[i] * 0.85 + seedBars[i] * 0.25) : seedBars[i];
        const bh = Math.max(3, amp * (h - 4));
        const played = (i + 0.5) / seedBars.length <= pct;
        roundRect(ctx, x, mid - bh / 2, bw, bh, bw / 2, played ? activeCol : mutedCol);
      }
    } else {
      roundRect(ctx, 0, mid - 2, w, 4, 2, mutedCol);
      if (splitX > 1) roundRect(ctx, 0, mid - 2, splitX, 4, 2, activeCol);
      ctx.fillStyle = activeCol;
      ctx.beginPath(); ctx.arc(Math.max(4, Math.min(w - 4, splitX)), mid, 4.5, 0, Math.PI * 2); ctx.fill();
    }
  }

  function roundRect(ctx, x, y, w, h, r, fill) {
    ctx.fillStyle = fill;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill();
  }

  let animRafId = 0;
  let lastAnimDraw = 0;

  function shouldRunAnimLoop(cfg) {
    if (isAppRenderPaused(cfg)) return false;
    return Boolean(st.fpOpen || st.view === 'player');
  }

  function wakeAnimLoop() {
    if (animRafId) return;
    const cfg = NexoryStore.get();
    if (!shouldRunAnimLoop(cfg)) return;
    st.lastAnimFrame = performance.now();
    animRafId = requestAnimationFrame(animLoop);
  }

  function animLoop(now) {
    animRafId = 0;
    const cfg = NexoryStore.get();
    if (!shouldRunAnimLoop(cfg)) return; // 0% CPU/GPU when hidden, unfocused, or on Home/Library/Rooms!

    const mode = getOptMode(cfg);
    const a = activeAudio();
    const isPlaying = Boolean(a && !a.paused);
    const needSmooth = isPlaying && (st.fpOpen && st.lyricsOpen);
    const targetFps = mode === 'gaming'
      ? (isPlaying ? 10 : 2)
      : (mode === 'normal' ? (needSmooth ? 60 : (isPlaying ? 30 : 4)) : 60);

    const minInterval = 1000 / targetFps;
    if ((now - lastAnimDraw) < (minInterval - 1.5)) {
      animRafId = requestAnimationFrame(animLoop);
      return;
    }
    const dt = st.lastAnimFrame ? Math.min(0.08, (now - st.lastAnimFrame) / 1000) : 0.016;
    st.lastAnimFrame = now;
    lastAnimDraw = now;

    if (st.fpOpen) {
      drawSeekCanvas($('fp-seek-canvas'), now, true);
      if (mode !== 'gaming' && window.NexoryKaraoke?.drawVisualizer) {
        window.NexoryKaraoke.drawVisualizer($('fp-vis-canvas'), cfg, a, now);
      }
      if (st.lyricsOpen) {
        window.NexoryKaraoke?.syncTick?.(getSmoothTime(), dt, cfg);
      }
    }
    if (st.view === 'player') {
      drawSeekCanvas($('np-seek-canvas'), now, false);
      if (mode !== 'gaming' && window.NexoryKaraoke?.drawVisualizer) {
        window.NexoryKaraoke.drawVisualizer($('np-vis-canvas'), cfg, a, now);
      }
    }
    animRafId = requestAnimationFrame(animLoop);
  }

  // ===== CONTEXT MENU =====
  function openTrackContextMenu(ev, track, extra = {}) {
    ev.preventDefault();
    ev.stopPropagation();
    if (!track) return;
    const menu = $('ctx-menu');
    menu.innerHTML = window.NexoryLibraryUI?.buildContextMenuHtml
      ? window.NexoryLibraryUI.buildContextMenuHtml(track, extra)
      : `
        <button class="ctx-item" data-cact="play-next">Играть далее</button>
        <button class="ctx-item" data-cact="add-queue">Добавить в очередь</button>
        <button class="ctx-item" data-cact="add-pl">Добавить в плейлист</button>
        <button class="ctx-item" data-cact="like">${isLiked(track) ? 'Убрать лайк' : 'Мне нравится'}</button>
      `;
    menu.style.left = `${Math.min(window.innerWidth - 230, ev.clientX)}px`;
    menu.style.top = `${Math.min(window.innerHeight - 360, ev.clientY)}px`;
    menu.classList.add('open');

    menu.onclick = (e) => {
      const btn = e.target.closest('[data-cact]');
      if (!btn) return;
      const a = btn.dataset.cact;
      menu.classList.remove('open');
      if (window.NexoryLibraryUI?.handleContextAction?.(a, track, extra)) return;
      if (a === 'play-next') {
        st.queue.splice(st.queueIdx + 1, 0, { ...track });
        invalidateStandbyPreload();
        toast('Поставлено следующим в очередь');
        if (st.view === 'player' || $('fp-queue-panel')?.classList.contains('open')) renderMainPlayerQueue();
        else updateNextTrackPreview();
      } else if (a === 'add-queue') {
        st.queue.push({ ...track });
        invalidateStandbyPreload();
        toast('Добавлено в очередь');
        if (st.view === 'player' || $('fp-queue-panel')?.classList.contains('open')) renderMainPlayerQueue();
        else updateNextTrackPreview();
      } else if (a === 'add-pl') openAddToPlaylistModal(track);
      else if (a === 'like') toggleLike(track);
      else if (a === 'cache') cacheTrackOffline(track);
      else if (a === 'copy') {
        navigator.clipboard?.writeText(`${track.artist} — ${track.title}`).catch(() => {});
        toast('Скопировано');
      }
    };
  }

  // ===== 1:1 3D SETTINGS DRAWER OVERLAY & STORAGE / AUDIO DEVICES / INTEGRATIONS =====
  async function openSettingsOverlay(pane = null) {
    document.body.classList.add('settings-open');
    $('settings-overlay').classList.add('open');
    if (pane) selectSettingsPane(pane);
    loadSettingsInputs();
    refreshStorageUI();
    refreshAudioDevicesUI();
    const auto = await NexoryDesktop.getAutostart().catch(() => false);
    $('sw-autostart')?.classList.toggle('on', Boolean(auto));
  }

  function closeSettingsOverlay() {
    document.body.classList.remove('settings-open');
    $('settings-overlay')?.classList.remove('open');
  }

  const SETTINGS_DESCS = {
    general: 'Язык, поведение окна, автозапуск и экономия ресурсов',
    optimization: 'Снижение нагрузки WebView2 на GPU/CPU, защита FPS в играх и плавный аудиобуфер',
    audio: 'Устройство вывода, качество, кроссфейд, громкость и AudioFX',
    storage: 'Локальные папки с музыкой, офлайн-кэш и очистка данных',
    integrations: 'Подключение Яндекс Музыки, VK, SoundCloud и Discord RPC',
    proxy: 'Свой HTTP или SOCKS5 прокси для всех сетевых запросов',
    keybinds: 'Глобальные медиа-клавиши и горячие клавиши внутри приложения',
    about: 'Версия сборки, экспорт медиатеки и сброс оформления',
    look: 'Темы, шрифты, скругления, стекло, масштаб и расположение вкладок',
    player: 'Обложка, фон, очередь, живой визуализатор, караоке и полоса перемотки',
    miniplayer: 'Внешний вид нижней панели и компактного окна поверх всех окон',
    overlay: 'Плавающий виджет трека и караоке поверх игр и рабочих окон',
    custom: 'Свои обои, пользовательский CSS и сохранение пресетов оформления',
  };

  function syncSettingsIntuitiveState() {
    const cfg = NexoryStore.get();
    const fx = window.AudioFX?.getState ? window.AudioFX.getState() : {};
    const ovOn = Boolean(cfg.overlay?.enabled);
    const cfOn = Boolean(fx.crossfade);
    const depMap = {
      crossfade: cfOn,
      showQueue: cfg.showQueue !== false,
      fpVisualizer: cfg.fpVisualizer !== false,
      overlayEnabled: ovOn,
      discordRpc: Boolean(cfg.discordRpc),
    };
    qsa('[data-dep-of]').forEach((el) => {
      const key = el.getAttribute('data-dep-of');
      if (key in depMap) {
        el.classList.toggle('is-dep-disabled', !depMap[key]);
      }
    });

    // Live sidebar status badges (skip if search query is active so hit counts stay visible)
    const searchVal = ($('settings-search-input')?.value || '').trim();
    if (searchVal) return;

    const setBadge = (pane, text, isOn = false) => {
      const b = document.querySelector(`[data-sbadge="${pane}"]`);
      if (!b) return;
      b.textContent = text || '';
      b.classList.remove('hit');
      b.classList.toggle('on', Boolean(text && isOn));
    };

    const spConnected = NexoryApi.spotify.isConfigured() ? '1' : '';
    const connected = [cfg.yandexToken, cfg.vkToken, cfg.scClientId, cfg.deezerArl, spConnected].filter((v) => String(v || '').trim()).length;
    const optMode = getOptMode(cfg);
    setBadge('optimization', optMode === 'gaming' ? 'Игры' : (optMode === 'normal' ? 'Обычн.' : ''), optMode !== 'none');
    setBadge('integrations', connected > 0 ? `${connected}/5` : '', connected > 0);
    setBadge('audio', cfOn ? `${fx.crossfadeSec || 4}с` : '', cfOn);
    setBadge('overlay', ovOn ? 'Вкл' : '', ovOn);
    setBadge('proxy', String(cfg.proxyUrl || '').trim() ? 'Вкл' : '', Boolean(String(cfg.proxyUrl || '').trim()));
    setBadge('look', cfg.adaptcover ? 'Под трек' : '', Boolean(cfg.adaptcover));
  }

  function selectSettingsPane(pane) {
    st.activeSettingsPane = pane;
    qsa('#settings-nav .snav-btn').forEach((b) => b.classList.toggle('active', b.dataset.spane === pane));
    qsa('#settings-content .spane').forEach((p) => p.classList.toggle('active', p.id === `spane-${pane}`));
    const dict = I18N[NexoryStore.get().language || 'ru'] || I18N.ru;
    $('settings-pane-title').textContent = dict.panes[pane] || SETTINGS_TITLES[pane] || 'Настройки';
    if ($('settings-pane-desc')) {
      $('settings-pane-desc').textContent = SETTINGS_DESCS[pane] || '';
    }
    const sc = $('settings-content');
    if (sc) sc.scrollTop = 0;
    if (pane === 'storage') refreshStorageUI();
    if (pane === 'audio') refreshAudioDevicesUI();
    syncSettingsIntuitiveState();
  }

  function loadSettingsInputs() {
    const cfg = NexoryStore.get();
    $('inp-ym-token').value = cfg.yandexToken || '';
    $('inp-vk-token').value = cfg.vkToken || '';
    $('inp-sc-id').value = cfg.scClientId || '';
    if ($('inp-sp-token')) {
      $('inp-sp-token').value = cfg.spotifyClientId && cfg.spotifyClientSecret
        ? `${cfg.spotifyClientId}:${cfg.spotifyClientSecret}`
        : (cfg.spotifySpDc || '');
    }
    if ($('inp-dz-arl')) $('inp-dz-arl').value = cfg.deezerArl || '';
    $('inp-gw-url').value = cfg.gatewayUrl || '';
    $('inp-gw-secret').value = cfg.gatewaySecret || '';
    $('inp-discord-id').value = cfg.discordClientId || '';
    $('inp-proxy-url').value = cfg.proxyUrl || '';
    $('inp-custom-css').value = cfg.customCss || '';
    syncSettingsControls();
    syncSettingsIntuitiveState();
    updateFxSummary();
  }

  async function refreshAudioDevicesUI() {
    const sel = $('sel-audio-device');
    if (!sel) return;
    const devs = await AudioFX.listOutputDevices();
    st.knownOutputDevices = devs;
    const cur = AudioFX.getState().outputDeviceId || 'default';
    sel.innerHTML = devs.length
      ? devs.map((d) => `<option value="${escHtml(d.deviceId)}" ${d.deviceId === cur ? 'selected' : ''}>${escHtml(d.label)}</option>`).join('')
      : `<option value="default">Системное устройство по умолчанию</option>`;
  }

  async function refreshStorageUI() {
    const stats = await NexoryDesktop.getStorageStats().catch(() => null);
    if (stats && $('storage-stats-text')) {
      $('storage-stats-text').textContent = `Кэш: ${fmtBytes(stats.cacheBytes)} (${stats.cacheCount} тр.) · Обложки: ${fmtBytes(stats.coversBytes)} · Локальные: ${stats.localCount} тр. (${fmtBytes(stats.localBytes)})`;
    }
    const cfg = NexoryStore.get();
    const folders = cfg.localFolders || [];
    if ($('storage-folders-list')) {
      $('storage-folders-list').innerHTML = folders.length
        ? folders.map((f) => `
            <div class="pl-pick-row">
              <span style="font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHtml(f)}</span>
              <button class="btn-secondary btn-danger" style="height:26px;font-size:11.5px;padding:0 10px" data-rm-folder="${escHtml(f)}">Удалить</button>
            </div>`).join('')
        : `<div style="font-size:12.5px;color:var(--text-tertiary)">Папки локальной музыки не добавлены</div>`;
    }

    const cached = cfg.cachedTracks || [];
    if ($('storage-cached-list')) {
      $('storage-cached-list').innerHTML = cached.length
        ? cached.map((c) => `
            <div class="pl-pick-row">
              <span style="font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHtml(c.artist)} — ${escHtml(c.title)} (${fmtBytes(c.sizeBytes)})</span>
              <button class="btn-secondary btn-danger" style="height:26px;font-size:11.5px;padding:0 10px" data-rm-cache="${escHtml(c.trackKey)}">Удалить</button>
            </div>`).join('')
        : `<div style="font-size:12.5px;color:var(--text-tertiary)">Кэшированных треков пока нет</div>`;
    }
  }

  // ===== AUDIO FX MODAL =====
  function renderAudioFxModal() {
    const cfg = NexoryStore.get();
    const s = AudioFX.getState();
    if (window.NexorySettingsUI?.syncControls) {
      window.NexorySettingsUI.syncControls({ ...cfg, currentTrackKey: trackKey(currentTrack()) }, s);
    }
    updateFxSummary();
  }

  function updateFxSummary() {
    const s = AudioFX.getState();
    const p = [];
    if (s.speedMode !== 'default') p.push(`Скорость: ${s.speedMode}`);
    if (s.eqPreset !== 'flat' && s.eqPreset !== 'neutral') p.push(`EQ: ${AudioFX.PRESETS[s.eqPreset]?.label || 'Свой'}`);
    if (s.preampDb) p.push(`Preamp ${s.preampDb > 0 ? '+' : ''}${s.preampDb}дБ`);
    if (s.spaceMode !== 'normal') p.push(s.spaceMode.toUpperCase());
    if (s.reverb > 0) p.push(`Reverb ${s.reverb}%`);
    if (s.crossfade) p.push(`Кроссфейд ${s.crossfadeSec}с`);
    if (s.normalization) p.push('Нормализация');
    if (s.ducking) p.push('Ducking');
    if ($('fx-summary-text')) $('fx-summary-text').textContent = p.length ? p.join(' · ') : '6-полосный EQ, Preamp, 8D / 16D, Reverb, Скорость';
  }

  // ===== MODALS & LOCAL IMPORT HELPERS =====
  function openModal(id) { $(id)?.classList.add('open'); }
  function closeModal(id) { $(id)?.classList.remove('open'); }

  function openAddToPlaylistModal(trackOrList) {
    if (!trackOrList) return;
    const isMulti = Array.isArray(trackOrList);
    if (isMulti && !trackOrList.length) return;
    st.pendingAddTrack = trackOrList;
    $('add-pl-track-name').textContent = isMulti
      ? `Выбрано треков: ${trackOrList.length}`
      : `${trackOrList.title} — ${trackOrList.artist}`;
    const pls = NexoryStore.get().playlists || [];
    $('add-pl-list').innerHTML = pls.length
      ? pls.map((p) => `<button class="pl-pick-row" data-pick-pl="${escHtml(p.id)}"><span style="font-weight:600;font-size:13px">${escHtml(p.name)}</span><span style="font-size:12px;color:var(--text-tertiary)">${(p.tracks || []).length} тр.</span></button>`).join('')
      : `<div style="font-size:12.5px;color:var(--text-tertiary);padding:6px 0">Плейлистов пока нет — создай ниже</div>`;
    $('quick-pl-name').value = '';
    openModal('modal-add-pl');
  }

  async function importLocalFiles(mode) {
    try {
      const added = mode === 'folder' ? await NexoryDesktop.pickMusicFolder() : await NexoryDesktop.pickAudioFiles();
      if (!added || !added.length) return;
      await NexoryStore.refreshLocalData();
      toast(`Добавлено локальных треков: ${added.length}`);
      if (st.view === 'library') renderLibrary();
      refreshStorageUI();
    } catch (e) {
      toast(`Ошибка сканирования: ${e.message || e}`);
    }
  }

  function initLottieDucks() {
    if (!window.lottie) return;
    for (const id of ['duck-lib', 'duck-search']) {
      const box = $(id);
      if (!box) continue;
      try {
        // Start PAUSED (autoplay: false) — only animate when that exact empty state is visible & focused!
        st.lottieDucks[id] = window.lottie.loadAnimation({
          container: box,
          renderer: 'svg',
          loop: true,
          autoplay: false,
          path: 'assets/dotify/duck.json',
        });
      } catch {}
    }
    syncLottieDucks();
  }

  // ===== AUDIO DECK LISTENERS =====
  function updateDockProgressUI(pct, curSec = null, durSec = null) {
    const p = Math.max(0, Math.min(100, pct));
    $('dock-progress-fill').style.width = `${p}%`;
    if ($('dock-bg-prog')) $('dock-bg-prog').style.width = `${p}%`;
    if ($('dock-ring-fill')) $('dock-ring-fill').style.strokeDashoffset = String((138.23 * (1 - p / 100)).toFixed(2));
    if ($('dock-ring-rect-fill')) $('dock-ring-rect-fill').style.strokeDashoffset = String((168 * (1 - p / 100)).toFixed(2));
    if (window.NexoryMiniPlayer?.updateProgress && curSec !== null && durSec !== null) {
      window.NexoryMiniPlayer.updateProgress(curSec, durSec);
    } else if ($('mini-progress-fill')) {
      $('mini-progress-fill').style.width = `${p}%`;
    }
  }

  function bindDeckEvents(el) {
    el.addEventListener('play', () => {
      if (el !== activeAudio()) return;
      st.smoothAnchorAudio = el.currentTime || 0;
      st.smoothAnchorPerf = performance.now();
      syncPlayIcons(); refreshActiveHighlights(); syncDiscord(true); pushOverlay(true);
    });
    el.addEventListener('pause', () => {
      if (el !== activeAudio()) return;
      st.smoothAnchorAudio = el.currentTime || 0;
      st.smoothAnchorPerf = performance.now();
      saveLastSession(true);
      syncPlayIcons(); refreshActiveHighlights(); syncDiscord(true); pushOverlay(true);
    });
    el.addEventListener('seeked', () => {
      if (el !== activeAudio()) return;
      st.smoothAnchorAudio = el.currentTime || 0;
      st.smoothAnchorPerf = performance.now();
      window.NexoryKaraoke?.syncTick?.(el.currentTime || 0, 0, NexoryStore.get());
      pushOverlay(true);
    });
    el.addEventListener('ended', () => {
      if (
        el === activeAudio() &&
        !st.loadingTrack &&
        !st.nextInFlight &&
        el._deckSeq &&
        st.autoAdvanceFiredDeckSeq !== el._deckSeq &&
        st.endedFallbackFiredDeckSeq !== el._deckSeq
      ) {
        st.autoAdvanceFiredDeckSeq = el._deckSeq;
        st.endedFallbackFiredDeckSeq = el._deckSeq;
        nextTrack(true, false);
      }
    });
    el.addEventListener('timeupdate', () => {
      if (el !== activeAudio()) return;
      const dur = el.duration || 0;
      const cur = el.currentTime || 0;
      st.smoothAnchorAudio = cur;
      st.smoothAnchorPerf = performance.now();
      const cfg = NexoryStore.get();
      // Skip all visual DOM/SVG progress repaints while unfocused/minimized (prevents 3D GPU compositing in background!)
      if (!isAppRenderPaused(cfg)) {
        const pct = dur > 0 ? Math.min(100, (cur / dur) * 100) : 0;
        updateDockProgressUI(pct, cur, dur);
        $('fp-cur-time').textContent = fmtTime(cur);
        $('fp-dur-time').textContent = fmtTime(dur);
        $('np-cur-time').textContent = fmtTime(cur);
        $('np-dur-time').textContent = fmtTime(dur);
        if (!st.fpOpen && (st.lyricsOpen || isOverlayAllowed(cfg))) {
          window.NexoryKaraoke?.syncTick?.(cur, 0.016, cfg);
        }
      } else if (isOverlayAllowed(cfg)) {
        window.NexoryKaraoke?.syncTick?.(cur, 0.016, cfg);
      }
      saveLastSession(false);
      pushOverlay(false);

      const fx = AudioFX.getState();
      const fadeSec = Math.max(1, Math.min(12, Number(fx.crossfadeSec) || 4));

      // Gapless standby preload window
      if (
        st.repeat !== 'one' &&
        (cfg.gapless !== false || fx.crossfade) &&
        !st.loadingTrack &&
        !st.nextInFlight &&
        Number.isFinite(dur) && dur > 0 &&
        cur > 1.5 &&
        (dur - cur) <= Math.max(10, fadeSec + 6)
      ) {
        maybePreloadNextTrack();
      }

      // Per-deck monotonic _deckSeq crossfade auto-advance (SPEC.md §3.2)
      if (!el._deckSeq || st.autoAdvanceFiredDeckSeq === el._deckSeq) return;
      if (Date.now() - st.lastSeekAt < 2000) return;
      if (st.loadingTrack || st.nextInFlight) return;
      if (
        fx.crossfade &&
        st.repeat !== 'one' &&
        !el.paused &&
        Number.isFinite(dur) && dur > 0 &&
        cur > 1.5 &&
        dur > fadeSec + 4 &&
        (dur - cur) <= fadeSec
      ) {
        st.autoAdvanceFiredDeckSeq = el._deckSeq;
        nextTrack(false, true);
      }
    });
  }

  // ===== KEYBIND MATCHING & GLOBAL HOTKEYS SYNC =====
  function normalizeComboStr(combo) {
    if (!combo) return '';
    const mapTok = (tok) => {
      const t = tok.trim().toLowerCase();
      if (t === 'control') return 'ctrl';
      if (t === 'meta' || t === 'win') return 'super';
      if (t === ',') return 'comma';
      if (t === '.') return 'period';
      if (t === '/') return 'slash';
      if (t === '-') return 'minus';
      if (t === '=') return 'equal';
      if (t === '[') return 'bracketleft';
      if (t === ']') return 'bracketright';
      if (t.startsWith('key') && t.length === 4) return t.slice(3);
      if (t.startsWith('digit') && t.length === 6) return t.slice(5);
      return t;
    };
    const parts = String(combo).split('+').map(mapTok).filter(Boolean);
    const mods = [];
    const keys = [];
    for (const p of parts) {
      if (['ctrl', 'alt', 'shift', 'super'].includes(p)) {
        if (!mods.includes(p)) mods.push(p);
      } else {
        keys.push(p);
      }
    }
    mods.sort();
    return [...mods, ...keys].join('+');
  }

  function eventToNormalizedCombo(e) {
    const mods = [];
    if (e.ctrlKey) mods.push('ctrl');
    if (e.altKey) mods.push('alt');
    if (e.shiftKey) mods.push('shift');
    if (e.metaKey) mods.push('super');
    mods.sort();
    const code = e.code || '';
    let keyName = '';
    if (code.startsWith('Key') && code.length === 4) keyName = code.slice(3).toLowerCase();
    else if (code.startsWith('Digit') && code.length === 6) keyName = code.slice(5);
    else if (/^F([1-9]|1[0-2])$/.test(code)) keyName = code.toLowerCase();
    else if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Comma', 'Period', 'Slash', 'Minus', 'Equal', 'BracketLeft', 'BracketRight', 'MediaPlayPause', 'MediaTrackNext', 'MediaTrackPrevious'].includes(code)) {
      keyName = code.toLowerCase();
    } else if (e.key && e.key.length === 1) {
      const k = e.key.toLowerCase();
      if (k === ',') keyName = 'comma';
      else if (k === '.') keyName = 'period';
      else if (k === '/') keyName = 'slash';
      else if (k === '-') keyName = 'minus';
      else if (k === '=') keyName = 'equal';
      else if (k === '[') keyName = 'bracketleft';
      else if (k === ']') keyName = 'bracketright';
      else if (/^[a-z0-9]$/.test(k)) keyName = k;
    }
    if (!keyName) return '';
    return [...mods, keyName].join('+');
  }

  function filterGlobalHotkeys(hotkeysObj) {
    const out = {};
    const defs = window.NexorySettingsUI?.KEYBIND_DEFS || [];
    const isGlobal = window.NexorySettingsUI?.isGlobalCombo;
    for (const def of defs) {
      const combo = hotkeysObj?.[def.id];
      if (!combo) continue;
      if (typeof isGlobal === 'function' ? isGlobal(combo) : /(ctrl|alt|shift|super|media)/i.test(combo)) {
        const key = def.id === 'playPause' ? 'toggle' : def.id;
        out[key] = combo;
      }
    }
    if (hotkeysObj?.toggle && !out.toggle) {
      if (typeof isGlobal === 'function' ? isGlobal(hotkeysObj.toggle) : true) {
        out.toggle = hotkeysObj.toggle;
      }
    }
    return out;
  }

  // ===== SHARED ACTION HELPERS =====
  function cycleRepeat() {
    const order = ['off', 'all', 'one'];
    st.repeat = order[(order.indexOf(st.repeat) + 1) % order.length];
    invalidateStandbyPreload();
    syncModeButtons();
    pushOverlay(true);
    toast(st.repeat === 'one' ? 'Повтор трека' : (st.repeat === 'all' ? 'Повтор очереди' : 'Повтор выключен'));
  }

  function toggleShuffle() {
    st.shuffle = !st.shuffle;
    invalidateStandbyPreload();
    syncModeButtons();
    pushOverlay(true);
    toast(st.shuffle ? 'Перемешивание вкл.' : 'Перемешивание выкл.');
  }

  function setVolumeLevel(v) {
    const nv = Math.max(0, Math.min(1, Number(v) || 0));
    AudioFX.setMasterVolume(nv);
    if (nv > 0.001) st.lastVolume = nv;
    const pct = Math.round(nv * 100);
    if ($('vol-slider')) $('vol-slider').value = nv;
    if ($('np-vol-slider')) $('np-vol-slider').value = nv;
    if ($('fp-vol-slider')) $('fp-vol-slider').value = nv;
    if ($('dock-vol-pct')) $('dock-vol-pct').textContent = `${pct}%`;
    if ($('fp-vol-pct')) $('fp-vol-pct').textContent = `${pct}%`;
    if ($('fp-vol-pill-fill')) $('fp-vol-pill-fill').style.width = `${pct}%`;
    if ($('fp-bottom-pill')) $('fp-bottom-pill').setAttribute('aria-valuenow', String(pct));
    const vCls = `ico ico-sm ${nv <= 0.001 ? 'ico-volume-mute' : 'ico-volume'}`;
    if ($('dock-vol-ico')) $('dock-vol-ico').className = vCls;
    if ($('np-vol-ico')) $('np-vol-ico').className = vCls;
    if ($('pop-vol-ico')) $('pop-vol-ico').className = vCls;
    if ($('fp-vol-ico')) $('fp-vol-ico').className = vCls;
    pushOverlay(false);
  }

  function toggleMute() {
    const cur = typeof AudioFX.getMasterVolume === 'function' ? AudioFX.getMasterVolume() : activeAudio().volume;
    setVolumeLevel(cur > 0.001 ? 0 : (st.lastVolume || 0.65));
  }

  function openFxModal() {
    renderAudioFxModal();
    openModal('modal-fx');
  }

  function seekToSeconds(sec) {
    const a = activeAudio();
    if (!a || !Number.isFinite(a.duration) || a.duration <= 0) return;
    recordSeekTime();
    const clamped = Math.max(0, Math.min(a.duration, Number(sec) || 0));
    a.currentTime = clamped;
    st.smoothAnchorAudio = clamped;
    st.smoothAnchorPerf = performance.now();
    updateDockProgressUI((clamped / a.duration) * 100, clamped, a.duration);
    window.NexoryKaraoke?.syncTick?.(clamped, 0, NexoryStore.get());
    pushOverlay(true);
    window.NexoryRooms?.onLocalPlaybackChanged?.();
  }

  function seekRelative(deltaSec) {
    const a = activeAudio();
    if (!a || !Number.isFinite(a.duration) || a.duration <= 0) return;
    seekToSeconds((a.currentTime || 0) + deltaSec);
  }

  async function toggleAlwaysOnTop() {
    const cur = await NexoryDesktop.getAlwaysOnTop().catch(() => false);
    const next = await NexoryDesktop.setAlwaysOnTop(!cur).catch(() => !cur);
    $('win-pin-btn')?.classList.toggle('active', Boolean(next));
    toast(next ? 'Поверх всех окон: вкл' : 'Поверх всех окон: выкл');
  }

  function executeActionById(act) {
    if (act === 'playPause' || act === 'toggle') togglePlayPause();
    else if (act === 'next') nextTrack(false);
    else if (act === 'prev') prevTrack();
    else if (act === 'seekBackShort') seekRelative(-5);
    else if (act === 'seekForwardShort') seekRelative(5);
    else if (act === 'seekBack') seekRelative(-10);
    else if (act === 'seekForward') seekRelative(10);
    else if (act === 'volumeUp') setVolumeLevel((AudioFX.getMasterVolume?.() ?? st.lastVolume) + 0.05);
    else if (act === 'volumeDown') setVolumeLevel((AudioFX.getMasterVolume?.() ?? st.lastVolume) - 0.05);
    else if (act === 'toggleMute') toggleMute();
    else if (act === 'toggleShuffle') toggleShuffle();
    else if (act === 'cycleRepeat') cycleRepeat();
    else if (act === 'like') toggleLike(currentTrack());
    else if (act === 'openSearch') { closeFullPlayer(); closeSettingsOverlay(); openSearch(); }
    else if (act === 'startWave') startMyWave(true);
    else if (act === 'toggleLyrics') {
      if (!st.fpOpen) openFullPlayer(true);
      else $('btn-fp-lyrics')?.click();
    } else if (act === 'toggleQueue') {
      if (st.fpOpen) {
        const panel = $('fp-queue-panel');
        if (panel) {
          const open = !panel.classList.contains('open');
          panel.classList.toggle('open', open);
          $('btn-fp-queue')?.classList.toggle('active', open);
          if (open) renderMainPlayerQueue();
        }
      } else {
        switchView(st.view === 'player' ? 'home' : 'player');
      }
    } else if (act === 'openSettings') {
      if ($('settings-overlay')?.classList.contains('open')) closeSettingsOverlay();
      else openSettingsOverlay();
    } else if (act === 'toggleOverlay') {
      const cfg = NexoryStore.get();
      const curOv = cfg.overlay || { enabled: false, mode: 'disabled', position: 'bottom-right', opacity: 0.88, size: 1.0, border: 'default', follow: false };
      const nextEnabled = !curOv.enabled;
      const nextOv = {
        ...curOv,
        enabled: nextEnabled,
        mode: nextEnabled ? (curOv.mode && curOv.mode !== 'disabled' ? curOv.mode : 'card') : 'disabled',
      };
      NexoryStore.patch({ overlay: nextOv });
      syncSettingsControls();
      NexoryDesktop.setOverlay(nextOv).catch(() => {});
      if (nextEnabled) pushOverlay(true);
      toast(nextEnabled ? 'Оверлей включён' : 'Оверлей выключен');
    } else if (act === 'alwaysOnTop') {
      toggleAlwaysOnTop();
    } else if (act === 'openFx') {
      openFxModal();
    }
  }

  // ===== INITIALIZE EXTRACTED MODULES =====
  function initModules() {
    if (window.NexoryExtras?.init) {
      window.NexoryExtras.init({
        getConfig: () => NexoryStore.get(),
        patchConfig: (p) => NexoryStore.patch(p),
        getCurrentTrack: () => currentTrack(),
        getActiveAudio: () => activeAudio(),
        getLyricsLines: () => {
          const nodes = Array.from(document.querySelectorAll('#fp-lyrics-box .lyric-line'));
          if (nodes.length) {
            return nodes.map((n) => (n.dataset.ltext || n.textContent || '').trim()).filter(Boolean);
          }
          const plain = document.querySelector('#fp-lyrics-box .lyrics-plain')?.textContent || '';
          return plain.split('\n').map((s) => s.trim()).filter(Boolean);
        },
        playQueue: (tracks, idx, isWave, ctx) => playQueue(tracks, idx, isWave, ctx),
        toast,
        applyAppearance,
        refreshAllViews: () => {
          renderHomeRecent();
          renderLibrary();
          loadSettingsInputs();
        },
      });
      if (!st._listenTimerBound) {
        st._listenTimerBound = true;
        setInterval(() => {
          const a = activeAudio();
          if (a && !a.paused && Number.isFinite(a.currentTime) && a.currentTime > 0) {
            const prev = Number(NexoryStore.get().listenSeconds || 0);
            NexoryStore.patch({ listenSeconds: prev + 10 });
          }
        }, 10000);
      }
    }

    if (window.NexoryRooms?.init) {
      window.NexoryRooms.init({
        getConfig: () => NexoryStore.get(),
        patchConfig: (p) => NexoryStore.patch(p),
        getCurrentTrack: () => currentTrack(),
        getActiveAudio: () => activeAudio(),
        getQueue: () => st.queue || [],
        searchTracks: async (q, src) => {
          const res = await NexoryApi.search(q, src || 'yandex');
          return res?.tracks || [];
        },
        playRemoteTrack: async (remoteTrack, seekSec, shouldPlay) => {
          if (!remoteTrack?.id) return;
          st.isWaveQueue = false;
          st.queue = [remoteTrack];
          st.queueIdx = 0;
          st.queueContext = 'Комната';
          await loadCurrentTrack(Boolean(shouldPlay), false, seekSec > 0.5 ? seekSec : null);
        },
        seekToSeconds: (sec) => seekToSeconds(sec),
        setPlaying: (playing) => {
          const a = activeAudio();
          if (!a) return;
          if (playing && a.paused) a.play().catch(() => {});
          else if (!playing && !a.paused) a.pause();
        },
        switchView: (name) => switchView(name),
        toast,
      });
    }

    if (window.NexoryUpdater?.init) {
      window.NexoryUpdater.init({ toast });
    }

    if (window.NexoryDotifyPresets?.init) {
      window.NexoryDotifyPresets.init({
        getConfig: () => NexoryStore.get(),
        patchConfig: (p) => NexoryStore.patch(p),
        applyAppearance: () => applyAppearance(),
        syncSettingsControls: () => {
          syncSettingsControls();
          window.NexorySettingsUI?.syncControls?.(NexoryStore.get(), AudioFX.getState());
        },
        renderLibrary: () => renderLibrary(),
        openPlaylistDetail: (pl) => {
          if (!pl) return;
          closeModal('modal-pl-name');
          st.detail = { type: 'playlist', id: pl.id, title: pl.name, tracks: pl.tracks || [] };
          switchView('library');
        },
        toast,
      });
    }

    if (window.NexoryKaraoke?.init) {
      window.NexoryKaraoke.init({
        onSeekSec: (sec) => {
          seekToSeconds(sec);
          if (activeAudio().paused) activeAudio().play().catch(() => {});
        },
        onPushOverlay: (force) => pushOverlay(force),
        onCopyLine: (text) => {
          navigator.clipboard?.writeText(text).catch(() => {});
          toast('Строка скопирована');
        },
        getFrequencyBars: (n) => AudioFX.getFrequencyBars(n),
      });
    }

    if (window.NexoryMiniPlayer?.init) {
      window.NexoryMiniPlayer.init({
        onPlayPause: togglePlayPause,
        onNext: () => nextTrack(false),
        onPrev: prevTrack,
        onCycleRepeat: cycleRepeat,
        onToggleShuffle: toggleShuffle,
        onSeekPct: (pct) => {
          const a = activeAudio();
          if (!a || !Number.isFinite(a.duration) || a.duration <= 0) return;
          seekToSeconds(pct * a.duration);
        },
        onExpand: () => $('btn-dock-mini')?.click(),
        onSetMiniLayout: (mode) => NexoryDesktop.winAction('set-mini-layout', mode),
      });
      window.NexoryMiniPlayer.bindDockTooltip($('player-dock'), $('dock-progress-hit'), () => activeAudio()?.duration || 0);
    }

    if (window.NexoryArtistUI?.init) {
      window.NexoryArtistUI.init({
        getConfig: () => NexoryStore.get(),
        patchConfig: (p) => NexoryStore.patch(p),
        playQueue: (tracks, idx, isWave, ctx) => playQueue(tracks, idx, Boolean(isWave), ctx),
        addToQueue: (tracks) => {
          const list = Array.isArray(tracks) ? tracks : [tracks];
          if (!list.length) return;
          st.queue.push(...list.map((t) => ({ ...t })));
          invalidateStandbyPreload();
          if (st.view === 'player' || $('fp-queue-panel')?.classList.contains('open')) renderMainPlayerQueue();
          else updateNextTrackPreview();
        },
        openAlbum: async ({ id, source, title, playImmediately = false }) => {
          try {
            toast('Загружаем альбом...');
            let res = null;
            if (source === 'spotify') res = await NexoryApi.spotify.getAlbumTracks(id);
            else if (source === 'deezer') res = await NexoryApi.deezer.getAlbumTracks(id);
            else if (source === 'soundcloud') res = await NexoryApi.soundcloud.getPlaylistTracks(id);
            else res = await NexoryApi.yandex.getAlbumTracks(id);
            if (!res?.tracks?.length) {
              toast('Треки альбома не найдены');
              return;
            }
            if (playImmediately) {
              playQueue(res.tracks, 0, false, res.title || title);
              return;
            }
            st.detail = { type: 'album', title: res.title || title, cover: res.cover, tracks: res.tracks };
            switchView('library');
          } catch (err) {
            toast(err?.message || 'Не удалось загрузить альбом');
          }
        },
        openContextMenu: (e, track) => openTrackContextMenu(e, track),
        toggleLike,
        isLiked,
        openAddToPlaylist: openAddToPlaylistModal,
        currentTrackKey: () => trackKey(currentTrack()),
        isPlaying: () => !activeAudio().paused,
        switchView,
        toast,
      });
    }

    if (window.NexoryLibraryUI?.init) {
      window.NexoryLibraryUI.init({
        onPlayQueue: (tracks, idx, isWave, ctx, shuffleFlag) => {
          if (typeof shuffleFlag === 'boolean') {
            st.shuffle = shuffleFlag;
            syncModeButtons();
          }
          const cfg = NexoryStore.get();
          const finalTracks = (!isWave && cfg.queueFollowing === false && tracks[idx])
            ? [tracks[idx]]
            : tracks;
          const finalIdx = (!isWave && cfg.queueFollowing === false) ? 0 : idx;
          playQueue(finalTracks, finalIdx, Boolean(isWave), ctx);
        },
        onToggleLike: toggleLike,
        onCacheTrack: (track) => cacheTrackOffline(track, false),
        onUncacheTrack: async (track) => {
          const k = track._cachedKey || trackKey(track);
          await NexoryDesktop.deleteCachedTrack(k).catch(() => {});
          await NexoryStore.refreshLocalData();
          toast('Удалено из кеша');
          renderLibrary();
        },
        onPatchConfig: (part) => {
          const prevDislikes = NexoryStore.get().dislikes || [];
          const updated = NexoryStore.patch(part);
          if ('dislikes' in part) {
            handleDislikeMutations(prevDislikes, updated.dislikes || []);
          }
          if ('likes' in part) syncLikeButtons();
          return updated;
        },
        onOpenArtist: (nameOrRef, tracks) => {
          if (window.NexoryArtistUI?.openArtist) {
            const ref = (nameOrRef && typeof nameOrRef === 'object')
              ? nameOrRef
              : { name: String(nameOrRef || ''), source: tracks?.[0]?.source || '' };
            window.NexoryArtistUI.openArtist(ref, { prevView: st.view, pushHistory: st.view === 'artist' });
            return;
          }
          const name = typeof nameOrRef === 'object' ? (nameOrRef.name || '') : String(nameOrRef || '');
          const list = Array.isArray(tracks) && tracks.length
            ? tracks
            : allKnownTracks().filter((t) => (t.artist || '').toLowerCase().includes(name.toLowerCase()));
          st.detail = { type: 'artist', title: name, cover: list.find((t) => t.cover)?.cover || null, tracks: list };
          switchView('library');
        },
        onOpenAlbum: (title, tracks) => {
          const list = Array.isArray(tracks) && tracks.length
            ? tracks
            : allKnownTracks().filter((t) => (t.album || '').trim() === String(title || '').trim());
          st.detail = { type: 'album', title, cover: list.find((t) => t.cover)?.cover || null, tracks: list };
          switchView('library');
        },
        onWaveByTrack: (track) => startWaveByTrack(track),
        onFindUncensored: async (track) => {
          if (!track) return;
          toast('Ищем оригинал без цензуры (SC / VK / Deezer)...');
          try {
            const alt = await NexoryApi.findUncensoredAlternative(track, { force: true });
            if (!alt) {
              toast('Оригинал на других площадках не найден');
              return;
            }
            const tKey = `${track.source || 'yandex'}:${track.id}`;
            const curOv = { ...(NexoryStore.get().uncensoredOverrides || {}) };
            curOv[tKey] = {
              id: alt.id,
              source: alt.source,
              title: alt.title,
              artist: alt.artist,
              cover: alt.cover || track.cover || null,
              durationMs: alt.durationMs || track.durationMs || 0,
              scTranscoding: alt.scTranscoding || [],
              url: alt.url || '',
              previewUrl: alt.previewUrl || '',
            };
            NexoryStore.patch({ uncensoredOverrides: curOv });
            const srcLabel = alt.source === 'soundcloud' ? 'SoundCloud' : (alt.source === 'vk' ? 'VK' : (alt.source === 'deezer' ? 'Deezer' : alt.source));
            toast(`Без цензуры: сохранена версия из ${srcLabel}`);
            playQueue([track], 0, false, `Без цензуры · ${srcLabel}`);
          } catch (err) {
            toast(err?.message || 'Не удалось найти версию без цензуры');
          }
        },
        onToast: toast,
        onOpenContextMenu: (e, track, ctx) => openTrackContextMenu(e, track, ctx),
        onCreatePlaylist: () => openCreatePlaylistModal(),
        onRenamePlaylist: (_id, detailObj) => openRenamePlaylistModal(detailObj),
        onDeletePlaylist: (id) => {
          NexoryStore.patch({ playlists: (NexoryStore.get().playlists || []).filter((p) => p.id !== id) });
          if (st.detail?.type === 'playlist' && st.detail.id === id) st.detail = null;
          renderLibrary();
          toast('Плейлист удалён');
        },
        onImportTracks: ({ name, tracks, cover }) => {
          const saved = {
            id: `pl_${Date.now()}`,
            name: name || 'Импортированный плейлист',
            cover: cover || tracks.find((t) => t.cover)?.cover || null,
            tracks: (tracks || []).map((t) => ({ ...t, addedAt: t.addedAt || Date.now() })),
          };
          NexoryStore.patch({ playlists: [saved, ...(NexoryStore.get().playlists || [])] });
          st.detail = { type: 'playlist', id: saved.id, title: saved.name, cover: saved.cover, tracks: saved.tracks };
          switchView('library');
          toast(`Импортировано «${saved.name}» (${saved.tracks.length} тр.)`);
        },
        onAddToPlaylist: (trackOrList) => openAddToPlaylistModal(trackOrList),
        onRemoveFromPlaylist: (playlistId, _track, idx) => {
          const cfg = NexoryStore.get();
          const pls = (cfg.playlists || []).map((p) => (
            p.id === playlistId ? { ...p, tracks: (p.tracks || []).filter((_, j) => j !== idx) } : p
          ));
          NexoryStore.patch({ playlists: pls });
          if (st.detail?.type === 'playlist' && st.detail.id === playlistId) {
            const updatedPl = pls.find((p) => p.id === playlistId);
            if (updatedPl) st.detail.tracks = updatedPl.tracks || [];
          }
          renderLibrary();
        },
        onRemoveFromQueue: (queueIdx) => {
          if (!Number.isInteger(queueIdx) || queueIdx < 0 || queueIdx >= st.queue.length) return;
          st.queue.splice(queueIdx, 1);
          if (queueIdx < st.queueIdx) st.queueIdx--;
          else if (queueIdx === st.queueIdx && st.queueIdx >= st.queue.length) st.queueIdx = st.queue.length - 1;
          invalidateStandbyPreload();
          renderMainPlayerQueue();
        },
        onPlayNext: (track) => {
          if (!track) return;
          st.queue.splice(st.queueIdx + 1, 0, { ...track });
          invalidateStandbyPreload();
          toast('Поставлено следующим в очередь');
          if (st.view === 'player' || $('fp-queue-panel')?.classList.contains('open')) renderMainPlayerQueue();
          else updateNextTrackPreview();
        },
        onAddToQueue: (track) => {
          if (!track) return;
          st.queue.push({ ...track });
          invalidateStandbyPreload();
          toast('Добавлено в очередь');
          if (st.view === 'player' || $('fp-queue-panel')?.classList.contains('open')) renderMainPlayerQueue();
          else updateNextTrackPreview();
        },
        onSaveTrackSettings: (track) => {
          const k = trackKey(track);
          if (!k) return;
          const cfg = NexoryStore.get();
          const fx = AudioFX.getState();
          const trackSettings = {
            ...(cfg.trackSettings || {}),
            [k]: {
              speedMode: fx.speedMode || 'default',
              customSpeed: fx.customSpeed || 1,
              eqPreset: fx.eqPreset || 'flat',
              gains: [...(fx.gains || [0, 0, 0, 0, 0, 0])],
              preampGain: Number(fx.preampDb || 0),
              spaceMode: fx.spaceMode || 'normal',
              spaceIntensity: Number(fx.spaceIntensity ?? 85),
              spaceSpeed: Number(fx.spaceSpeed ?? 0.2),
              reverbMode: fx.reverbMode || 'off',
              reverb: Number(fx.reverb ?? 0),
              lyricsOffsetMs: Number(cfg.lyricsOffsetMs || 0),
            },
          };
          NexoryStore.patch({ trackSettings });
          syncSettingsControls();
          toast('Настройки звука запомнены для этого трека');
        },
        onOpenDetail: (detail) => {
          st.detail = detail;
          switchView('library');
        },
      });
    }

    if (window.NexorySettingsUI?.init) {
      window.NexorySettingsUI.init({
        onPatchConfig: (part) => {
          const updated = NexoryStore.patch(part);
          if ('overlay' in part) {
            pushOverlay(true);
            setTimeout(() => pushOverlay(true), 180);
          }
          if ('ducking' in part) AudioFX.setDucking(Boolean(updated.ducking));
          return updated;
        },
        onApplyAppearance: () => applyAppearance(),
        onSetGlobalHotkeys: (bindings) => {
          NexoryDesktop.setGlobalHotkeys(bindings).catch(() => {});
        },
        onToast: toast,
        onAudioFxChanged: () => updateFxSummary(),
        onClearSearchHistory: () => {
          NexoryStore.patch({ searchHistory: [] });
        },
        onResetTrackSettings: () => {
          st.baselineFx = null;
          st.baselineLyricsOffsetMs = null;
          NexoryStore.patch({ trackSettings: {} });
          syncSettingsControls();
        },
      });
    }
  }

  // ===== PLAYLIST MODAL HELPERS =====
  function setPlModalTab(tab) {
    st.plModalTab = tab;
    qsa('#pl-modal-tabs .modal-tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.plmtab === tab));
    $('pl-modal-pane-create')?.classList.toggle('hidden', tab !== 'create');
    $('pl-modal-pane-import')?.classList.toggle('hidden', tab !== 'import');
    setTimeout(() => (tab === 'import' ? $('pl-modal-import-url') : $('inp-pl-modal-name'))?.focus(), 40);
  }

  function setPlCoverPreview(url) {
    st.plModalCoverPath = url || '';
    const img = $('pl-modal-cover-preview');
    const ico = $('pl-modal-cover-ico');
    if (url) {
      img.src = url;
      img.classList.remove('hidden');
      ico.classList.add('hidden');
    } else {
      img.src = '';
      img.classList.add('hidden');
      ico.classList.remove('hidden');
    }
  }

  function openCreatePlaylistModal() {
    st.plModalMode = 'create';
    st.plRenameId = null;
    $('modal-pl-name-title').textContent = 'Новый плейлист';
    $('pl-modal-tabs').classList.remove('hidden');
    $('inp-pl-modal-name').value = '';
    $('pl-modal-import-url').value = '';
    $('pl-modal-url-hint').classList.add('hidden');
    $('pl-modal-create-status').textContent = '';
    $('pl-modal-import-status').textContent = '';
    $('btn-pl-modal-ok').textContent = 'Создать';
    setPlCoverPreview('');
    setPlModalTab('create');
    openModal('modal-pl-name');
  }

  function openRenamePlaylistModal(detailObj) {
    if (!detailObj) return;
    st.plModalMode = 'rename';
    st.plRenameId = detailObj?.id || null;
    $('modal-pl-name-title').textContent = 'Редактировать плейлист';
    $('pl-modal-tabs').classList.add('hidden');
    $('pl-modal-pane-create').classList.remove('hidden');
    $('pl-modal-pane-import').classList.add('hidden');
    $('pl-modal-url-hint').classList.add('hidden');
    $('pl-modal-create-status').textContent = '';
    $('btn-pl-modal-ok').textContent = 'Сохранить';
    $('inp-pl-modal-name').value = detailObj?.title || detailObj?.name || '';
    setPlCoverPreview(detailObj.cover || '');
    openModal('modal-pl-name');
    setTimeout(() => $('inp-pl-modal-name')?.focus(), 40);
  }

  // ===== HEADPHONE UNPLUG AUTO-PAUSE =====
  function setupDeviceUnplugListener() {
    if (!navigator.mediaDevices?.addEventListener) return;
    navigator.mediaDevices.enumerateDevices().then((devs) => {
      st.knownOutputDevices = devs.filter((d) => d.kind === 'audiooutput').map((d) => ({ deviceId: d.deviceId, label: d.label }));
    }).catch(() => {});

    navigator.mediaDevices.addEventListener('devicechange', async () => {
      if (NexoryStore.get().unplugPause === false) return;
      try {
        const devs = await navigator.mediaDevices.enumerateDevices();
        const outputs = devs.filter((d) => d.kind === 'audiooutput').map((d) => ({ deviceId: d.deviceId, label: d.label }));
        const prev = st.knownOutputDevices || [];
        st.knownOutputDevices = outputs;

        const curSink = AudioFX.getState().outputDeviceId || 'default';
        const selectedRemoved = curSink !== 'default' && !outputs.some((d) => d.deviceId === curSink);
        const deviceRemoved = prev.length > 0 && outputs.length < prev.length;

        if ((selectedRemoved || deviceRemoved) && !activeAudio().paused) {
          activeAudio().pause();
          toast('Аудиоустройство отключено — воспроизведение приостановлено');
        }
        if ($('settings-overlay')?.classList.contains('open') && st.activeSettingsPane === 'audio') {
          refreshAudioDevicesUI();
        }
      } catch {}
    });
  }

  // ===== BIND ALL EVENTS =====
  function bindEvents() {
    bindDeckEvents(deckA);
    bindDeckEvents(deckB);

    // Window focus & resize tracking (authoritative Rust Win32 focus + DOM fallback)
    const forceWebViewRepaint = () => {
      // Prevents black-screen WebView2 compositor freeze after Alt+Tab from fullscreen games in Gaming Mode
      requestAnimationFrame(() => {
        const root = document.documentElement;
        if (!root) return;
        root.style.opacity = '0.9999';
        void root.offsetHeight;
        requestAnimationFrame(() => { root.style.opacity = ''; });
      });
    };
    const setWinFocus = (focused) => {
      st.winFocused = Boolean(focused);
      if (st.winFocused) {
        AudioFX.setDucking(undefined, false);
        if (getOptMode() === 'gaming') forceWebViewRepaint();
      } else if (AudioFX.getState().ducking) {
        AudioFX.setDucking(undefined, true);
      }
      syncBackgroundIdleState();
    };
    window.addEventListener('focus', () => setWinFocus(true));
    window.addEventListener('blur', () => setWinFocus(false));
    NexoryDesktop.onWinFocus?.((focused) => setWinFocus(focused));
    document.addEventListener('visibilitychange', () => {
      syncBackgroundIdleState();
      if (!document.hidden && getOptMode() === 'gaming') forceWebViewRepaint();
    });
    window.addEventListener('beforeunload', () => saveLastSession(true));

    if (!st.sysThemeBound && window.matchMedia) {
      st.sysThemeBound = true;
      const mq = window.matchMedia('(prefers-color-scheme: light)');
      mq.addEventListener?.('change', () => {
        if (NexoryStore.get().themeMode === 'system') applyAppearance();
      });
    }

    let resizeScaleTimer = null;
    window.addEventListener('resize', () => {
      clearTimeout(resizeScaleTimer);
      resizeScaleTimer = setTimeout(() => applyZoomScale(), 120);
    });

    // Suppress default WebView2 browser context menu outside text inputs (1:1 native desktop feel)
    document.addEventListener('contextmenu', (e) => {
      if (!e.target.closest('input, textarea, [contenteditable="true"]')) e.preventDefault();
    });

    // Close context menu, lyrics popover & volume popover on outside click
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#ctx-menu')) $('ctx-menu').classList.remove('open');
      if (!e.target.closest('#lyrics-ctx-popover') && $('lyrics-ctx-popover')?.classList.contains('open')) {
        $('lyrics-ctx-popover').classList.remove('open');
      }
      if (!e.target.closest('#dock-vol-popover') && !e.target.closest('#btn-mute')) {
        $('dock-vol-popover')?.classList.remove('open');
      }
    });

    // Window controls & drag (including mini-window drag exclusion!)
    $('btn-win-back')?.addEventListener('click', () => {
      if (st.view === 'artist') {
        window.NexoryArtistUI?.goBack?.();
      } else if (st.view === 'library' && st.detail) {
        st.detail = null;
        renderLibrary();
      }
      syncWinBackButton();
    });
    $('btn-win-min').onclick = () => NexoryDesktop.winAction('minimize');
    $('btn-win-max').onclick = () => NexoryDesktop.winAction('maximize');
    $('btn-win-close').onclick = () => NexoryDesktop.winAction('close');
    $('win-pin-btn')?.addEventListener('click', toggleAlwaysOnTop);
    NexoryDesktop.onAlwaysOnTop?.((enabled) => {
      $('win-pin-btn')?.classList.toggle('active', Boolean(enabled));
    });
    NexoryDesktop.getAlwaysOnTop?.().then((enabled) => {
      $('win-pin-btn')?.classList.toggle('active', Boolean(enabled));
    }).catch(() => {});

    for (const dragEl of [$('win-drag-strip'), document.querySelector('.fp-top-bar'), $('mini-window')]) {
      if (!dragEl) continue;
      dragEl.addEventListener('mousedown', (e) => {
        if (e.button !== 0 || e.target.closest('button, input, a, .mini-ctrls, .mini-seek, canvas, [data-no-drag]')) return;
        NexoryDesktop.winAction('start-drag');
      });
    }
    $('win-drag-strip').addEventListener('dblclick', () => NexoryDesktop.winAction('maximize'));

    let togglingMini = false;
    const toggleMini = async () => {
      if (togglingMini) return;
      togglingMini = true;
      try {
        if (st.fpOpen) closeFullPlayer();
        closeSettingsOverlay();
        const mini = await NexoryDesktop.winAction('toggle-mini');
        document.body.classList.toggle('mini-mode', Boolean(mini));
        applyZoomScale();
        if (mini && window.NexoryMiniPlayer) {
          window.NexoryMiniPlayer.updateLayout();
          window.NexoryMiniPlayer.syncTrack(currentTrack());
          window.NexoryMiniPlayer.syncPlayState(!activeAudio().paused && Boolean(currentTrack()));
          window.NexoryMiniPlayer.syncModes(st.repeat, st.shuffle);
          const a = activeAudio();
          window.NexoryMiniPlayer.updateProgress(a?.currentTime || 0, a?.duration || 0);
        }
      } catch (err) {
        toast(err?.message || 'Ошибка переключения мини-окна');
      } finally {
        togglingMini = false;
      }
    };
    $('btn-dock-mini').onclick = toggleMini;
    $('np-btn-mini').onclick = toggleMini;
    $('btn-set-toggle-mini').onclick = toggleMini;

    // Navigation Rail
    qsa('.rail-btn[data-view]').forEach((b) => {
      b.onclick = () => { st.detail = null; switchView(b.dataset.view); };
    });
    $('rail-logo-btn').onclick = () => switchView('home');
    $('rail-search-btn').onclick = openSearch;
    $('rail-settings-btn').onclick = () => openSettingsOverlay();

    // Home
    $('btn-wave-play').onclick = () => startMyWave(false);
    $('hero-wave-box').onclick = () => startMyWave(false);
    $('btn-wave-tune').onclick = () => { renderMoodModal(); openModal('modal-wave'); };
    $('hero-mood-sub').onclick = () => { renderMoodModal(); openModal('modal-wave'); };
    $('btn-open-recent').onclick = () => {
      st.detail = { type: 'recent', title: 'Недавнее', tracks: NexoryStore.get().recent || [] };
      switchView('library');
    };

    $('home-recent-grid').onclick = (e) => {
      const item = e.target.closest('[data-recent-idx]');
      if (!item) return;
      const list = (NexoryStore.get().recent || []).slice(0, 20);
      const idx = Number(item.dataset.recentIdx);
      const qList = NexoryStore.get().queueFollowing === false && list[idx] ? [list[idx]] : list;
      playQueue(qList, NexoryStore.get().queueFollowing === false ? 0 : idx, false, 'Недавнее');
    };
    $('home-recent-grid').addEventListener('contextmenu', (e) => {
      const item = e.target.closest('[data-recent-idx]');
      if (!item) return;
      const list = (NexoryStore.get().recent || []).slice(0, 20);
      openTrackContextMenu(e, list[Number(item.dataset.recentIdx)]);
    });

    for (const row of [$('home-releases-row'), $('home-similar-row'), $('home-ym-releases-row'), $('home-charts-row')].filter(Boolean)) {
      let dragDown = false;
      let dragMoved = false;
      let dragStartX = 0;
      let dragStartScroll = 0;
      let dragLastX = 0;
      let dragLastT = 0;
      let dragVelocity = 0;
      let inertiaRaf = 0;
      let suppressNextClickUntil = 0;

      const stopInertia = () => {
        if (inertiaRaf) { cancelAnimationFrame(inertiaRaf); inertiaRaf = 0; }
      };

      row.addEventListener('dragstart', (e) => e.preventDefault());

      row.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        if (e.target.closest('[data-card-menu]')) return;
        stopInertia();
        dragDown = true;
        dragMoved = false;
        dragStartX = e.clientX;
        dragLastX = e.clientX;
        dragLastT = performance.now();
        dragVelocity = 0;
        dragStartScroll = row.scrollLeft;
      });

      row.addEventListener('pointermove', (e) => {
        if (!dragDown) return;
        const dx = e.clientX - dragStartX;
        if (!dragMoved && Math.abs(dx) > 6) {
          dragMoved = true;
          row.classList.add('is-dragging');
          try { row.setPointerCapture(e.pointerId); } catch {}
        }
        if (dragMoved) {
          row.scrollLeft = dragStartScroll - dx;
          const now = performance.now();
          const dt = Math.max(1, now - dragLastT);
          dragVelocity = (dragLastX - e.clientX) / dt; // px per ms
          dragLastX = e.clientX;
          dragLastT = now;
        }
      });

      const endDrag = (e) => {
        if (!dragDown) return;
        dragDown = false;
        row.classList.remove('is-dragging');
        try { row.releasePointerCapture(e.pointerId); } catch {}
        if (dragMoved) {
          suppressNextClickUntil = performance.now() + 180;
          let vel = Math.max(-2.6, Math.min(2.6, dragVelocity)) * 16;
          const step = () => {
            if (Math.abs(vel) < 0.35) { inertiaRaf = 0; return; }
            row.scrollLeft += vel;
            vel *= 0.92;
            inertiaRaf = requestAnimationFrame(step);
          };
          if (Math.abs(vel) >= 0.6) inertiaRaf = requestAnimationFrame(step);
        }
        dragMoved = false;
      };

      row.addEventListener('pointerup', endDrag);
      row.addEventListener('pointercancel', endDrag);

      row.onclick = async (e) => {
        if (performance.now() < suppressNextClickUntil) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        const card = e.target.closest('.cover-card');
        if (!card) return;
        const list = getHomeCardTrackList(card.dataset.cardGroup);
        const idx = Number(card.dataset.cardIdx);
        const item = list[idx];
        if (!item) return;

        if (e.target.closest('[data-card-menu]')) {
          openTrackContextMenu(e, item);
          return;
        }

        if (item.kind === 'album' && item.albumId && item.source === 'yandex') {
          try {
            toast('Загружаем альбом...');
            const res = await NexoryApi.yandex.getAlbumTracks(item.albumId);
            if (res.tracks?.length) {
              playQueue(res.tracks, 0, false, res.title);
              return;
            }
          } catch {}
        }

        const cfg = NexoryStore.get();
        const isWaveRel = card.dataset.cardGroup === 'rel' && st.waveTracks.length > 0;
        const qList = cfg.queueFollowing === false ? [item] : list;
        const qIdx = cfg.queueFollowing === false ? 0 : idx;
        const ctxLabel = card.dataset.cardGroup === 'chart' ? 'Чарты' : (card.dataset.cardGroup === 'ymrel' ? 'Релизы' : 'Для вас');
        playQueue(qList, qIdx, isWaveRel, ctxLabel);
      };
      row.addEventListener('contextmenu', (e) => {
        const card = e.target.closest('.cover-card');
        if (!card) return;
        const list = getHomeCardTrackList(card.dataset.cardGroup);
        const item = list[Number(card.dataset.cardIdx)];
        if (item) openTrackContextMenu(e, item);
      });
    }

    // Wave Mood + Language + Diversity Modal
    $('wave-mood-grid').onclick = (e) => {
      const b = e.target.closest('[data-mood]');
      if (!b) return;
      NexoryStore.patch({ waveMood: b.dataset.mood });
      if (st.waveEngine) st.waveEngine.setMood(b.dataset.mood);
      updateHeroGreeting();
      renderMoodModal();
      closeModal('modal-wave');
      if (st.isWaveQueue) startMyWave(true);
    };
    $('wave-lang-grid').onclick = (e) => {
      const b = e.target.closest('[data-wlang]');
      if (!b) return;
      NexoryStore.patch({ waveLanguage: b.dataset.wlang });
      updateHeroGreeting();
      renderMoodModal();
      if (st.isWaveQueue) startMyWave(true);
    };
    $('wave-div-grid').onclick = (e) => {
      const b = e.target.closest('[data-wdiv]');
      if (!b) return;
      NexoryStore.patch({ waveDiversity: b.dataset.wdiv });
      updateHeroGreeting();
      renderMoodModal();
      if (st.isWaveQueue) startMyWave(true);
    };

    // Floating Top Search + Window Search
    $('top-search-backdrop').onclick = closeTopSearch;
    let searchTimer = null;
    const wireSearchInput = (el) => {
      el.addEventListener('input', (e) => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => runSearch(e.target.value), 360);
      });
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { clearTimeout(searchTimer); runSearch(e.target.value); }
        if (e.key === 'Escape') closeTopSearch();
      });
    };
    wireSearchInput($('top-search-input'));
    wireSearchInput($('win-search-input'));
    $('btn-top-search-clear').onclick = () => { $('top-search-input').value = ''; runSearch(''); $('top-search-input').focus(); };

    const handleSourceSwitch = (e) => {
      const b = e.target.closest('[data-src]');
      if (!b) return;
      st.searchSource = b.dataset.src;
      syncSearchSourceButtons();
      const q = (st.view === 'search' ? $('win-search-input') : $('top-search-input')).value.trim();
      if (q) runSearch(q);
    };
    $('top-search-sources').onclick = handleSourceSwitch;
    $('win-search-sources').onclick = handleSourceSwitch;

    const handleTypeSwitch = (e) => {
      const b = e.target.closest('[data-stype]');
      if (!b) return;
      const prevType = st.searchType;
      st.searchType = b.dataset.stype || 'all';
      syncSearchTypeButtons();
      const target = NexoryStore.get().searchMode === 'window' && st.view === 'search'
        ? $('win-search-results')
        : $('top-search-results');
      const q = (st.view === 'search' ? $('win-search-input') : $('top-search-input')).value.trim();
      if (q && (st.searchType === 'lyrics' || prevType === 'lyrics')) {
        runSearch(q);
      } else {
        renderSearchResultsInto(target, q);
      }
    };
    $('top-search-types')?.addEventListener('click', handleTypeSwitch);
    $('win-search-types')?.addEventListener('click', handleTypeSwitch);

    const handleSearchResultClick = async (e) => {
      if (e.target.closest('[data-quick-sp-login]')) {
        closeTopSearch();
        toast('Открываем окно входа Spotify...');
        NexoryDesktop.spotifyOAuthLogin().catch((err) => toast(`Ошибка входа Spotify: ${err.message || err}`));
        return;
      }
      if (e.target.closest('[data-quick-open-int]')) {
        closeTopSearch();
        openSettingsDrawer('integrations');
        return;
      }
      if (e.target.closest('#btn-clear-sh')) {
        NexoryStore.patch({ searchHistory: [] });
        renderSearchResultsInto($('top-search-results'), '');
        return;
      }
      const hq = e.target.closest('[data-hq]');
      if (hq) { $('top-search-input').value = hq.dataset.hq; runSearch(hq.dataset.hq); return; }

      const alb = e.target.closest('[data-salbum]');
      if (alb) {
        const a = st.searchData.albums[Number(alb.dataset.salbum)];
        if (a) {
          closeTopSearch();
          if (a.source === 'yandex' || a.source === 'deezer' || a.source === 'soundcloud' || a.source === 'spotify') {
            toast('Загружаем альбом...');
            try {
              const res = a.source === 'spotify'
                ? await NexoryApi.spotify.getAlbumTracks(a.id)
                : (a.source === 'deezer'
                  ? await NexoryApi.deezer.getAlbumTracks(a.id)
                  : (a.source === 'soundcloud'
                    ? await NexoryApi.soundcloud.getPlaylistTracks(a.id)
                    : await NexoryApi.yandex.getAlbumTracks(a.id)));
              st.detail = { type: 'album', title: res.title || a.title, cover: res.cover || a.cover, tracks: res.tracks || [] };
              switchView('library');
            } catch (err) { toast(err.message); }
          } else if (a.tracks) {
            st.detail = { type: 'album', title: a.title, cover: a.cover, tracks: a.tracks };
            switchView('library');
          }
        }
        return;
      }
      const dotArt = e.target.closest('.dot-artist-card');
      if (dotArt) {
        const ref = {
          id: dotArt.dataset.dotArtistId || '',
          name: dotArt.dataset.dotArtistName || '',
          source: dotArt.dataset.dotArtistSrc || st.searchSource || '',
        };
        const qBtn = e.target.closest('[data-art-quick]');
        if (qBtn) {
          e.stopPropagation();
          closeTopSearch();
          window.NexoryArtistUI?.quickActionArtist?.(ref, qBtn.dataset.artQuick);
          return;
        }
        closeTopSearch();
        window.NexoryArtistUI?.openArtist?.(ref, { prevView: st.view, pushHistory: st.view === 'artist' });
        return;
      }
      const art = e.target.closest('[data-sartist]');
      if (art) {
        const a = st.searchData.artists[Number(art.dataset.sartist)];
        if (a) {
          closeTopSearch();
          window.NexoryArtistUI?.openArtist?.(
            { id: a.id || '', name: a.name || '', source: a.source || st.searchSource || '', avatar: a.cover || a.avatar || null },
            { prevView: st.view, pushHistory: st.view === 'artist' }
          );
        }
        return;
      }
      const plBtn = e.target.closest('[data-splaylist]');
      if (plBtn) {
        const p = st.searchData.playlists[Number(plBtn.dataset.splaylist)];
        if (p) {
          closeTopSearch();
          if (p.source === 'yandex' || p.source === 'deezer' || p.source === 'soundcloud' || p.source === 'spotify') {
            toast('Загружаем плейлист...');
            try {
              const res = p.source === 'spotify'
                ? await NexoryApi.spotify.getPlaylistTracks(p.id)
                : (p.source === 'deezer'
                  ? await NexoryApi.deezer.getPlaylistTracks(p.id)
                  : (p.source === 'soundcloud'
                    ? await NexoryApi.soundcloud.getPlaylistTracks(p.id)
                    : await NexoryApi.yandex.getPlaylistTracks(p.ownerUid, p.kind)));
              st.detail = { type: 'playlist_preview', title: res.title || p.title, cover: res.cover || p.cover, tracks: res.tracks || [] };
              switchView('library');
            } catch (err) { toast(err.message); }
          } else {
            st.detail = { type: 'playlist', id: p.id, title: p.title, cover: p.cover, tracks: p.tracks || [] };
            switchView('library');
          }
        }
        return;
      }

      const actBtn = e.target.closest('[data-act]');
      const row = e.target.closest('.track-row');
      if (!row && !actBtn) return;
      const idx = Number((actBtn || row).dataset.idx);
      const list = st.searchData.tracks || [];
      const track = list[idx];
      if (!track) return;

      if (actBtn) {
        e.stopPropagation();
        const a = actBtn.dataset.act;
        if (a === 'add') openAddToPlaylistModal(track);
        else if (a === 'like') toggleLike(track);
        else if (a === 'menu') openTrackContextMenu(e, track);
        return;
      }
      closeTopSearch();
      const cfg = NexoryStore.get();
      const qList = cfg.queueFollowing === false ? [track] : list;
      const qIdx = cfg.queueFollowing === false ? 0 : idx;
      playQueue(qList, qIdx, false, 'Поиск');
    };
    const handleSearchContextMenu = (e) => {
      const row = e.target.closest('.track-row');
      if (!row) return;
      const t = (st.searchData.tracks || [])[Number(row.dataset.idx)];
      if (t) openTrackContextMenu(e, t);
    };
    $('top-search-results').onclick = handleSearchResultClick;
    $('top-search-results').addEventListener('contextmenu', handleSearchContextMenu);
    $('win-search-results').onclick = handleSearchResultClick;
    $('win-search-results').addEventListener('contextmenu', handleSearchContextMenu);

    // Main Player, Next Preview & Draggable Queue + Full-Player Queue Panel
    $('np-cover-box').onclick = (e) => { if (!e.target.closest('button')) openFullPlayer(false); };
    $('np-btn-menu').onclick = (e) => openTrackContextMenu(e, currentTrack());
    $('np-btn-dislike')?.addEventListener('click', () => window.NexoryLibraryUI?.toggleDislike?.(currentTrack()));
    $('fp-btn-dislike')?.addEventListener('click', () => window.NexoryLibraryUI?.toggleDislike?.(currentTrack()));
    $('np-next-preview')?.addEventListener('click', () => nextTrack(false));
    $('fp-next-preview')?.addEventListener('click', () => nextTrack(false));

    $('btn-queue-clear').onclick = () => {
      st.queue = []; st.queueIdx = -1;
      invalidateStandbyPreload();
      activeAudio().pause();
      renderMainPlayerQueue();
      syncPlayIcons();
      toast('Очередь очищена');
    };

    const wireQueueListEvents = (listEl) => {
      if (!listEl) return;
      listEl.onclick = (e) => {
        const act = e.target.closest('[data-qact]');
        const row = e.target.closest('[data-q-idx]');
        if (!row && !act) return;
        const idx = Number((act || row).dataset.qIdx);
        if (act) {
          e.stopPropagation();
          const a = act.dataset.qact;
          if (a === 'like') toggleLike(st.queue[idx]);
          else if (a === 'menu') openTrackContextMenu(e, st.queue[idx], { type: 'queue', queueIdx: idx });
          else if (a === 'del') {
            st.queue.splice(idx, 1);
            if (idx < st.queueIdx) st.queueIdx--;
            else if (idx === st.queueIdx && st.queueIdx >= st.queue.length) st.queueIdx = st.queue.length - 1;
            invalidateStandbyPreload();
            renderMainPlayerQueue();
          }
          return;
        }
        invalidateStandbyPreload();
        st.queueIdx = idx;
        loadCurrentTrack(true);
        renderMainPlayerQueue();
      };
      listEl.addEventListener('contextmenu', (e) => {
        const row = e.target.closest('[data-q-idx]');
        if (!row) return;
        const idx = Number(row.dataset.qIdx);
        openTrackContextMenu(e, st.queue[idx], { type: 'queue', queueIdx: idx });
      });
      listEl.addEventListener('dragstart', (e) => {
        const row = e.target.closest('[data-q-idx]');
        if (!row) return;
        st.dragQueueIdx = Number(row.dataset.qIdx);
        row.classList.add('dragging');
      });
      listEl.addEventListener('dragover', (e) => {
        e.preventDefault();
        qsa('.track-row', listEl).forEach((r) => r.classList.remove('drag-over'));
        e.target.closest('[data-q-idx]')?.classList.add('drag-over');
      });
      listEl.addEventListener('drop', (e) => {
        e.preventDefault();
        const target = e.target.closest('[data-q-idx]');
        qsa('.track-row', listEl).forEach((r) => r.classList.remove('drag-over', 'dragging'));
        if (!target || st.dragQueueIdx < 0) return;
        const to = Number(target.dataset.qIdx);
        const from = st.dragQueueIdx;
        st.dragQueueIdx = -1;
        if (from === to) return;
        const curK = trackKey(currentTrack());
        const [moved] = st.queue.splice(from, 1);
        st.queue.splice(to, 0, moved);
        if (curK) {
          const ni = st.queue.findIndex((x) => trackKey(x) === curK);
          if (ni >= 0) st.queueIdx = ni;
        }
        invalidateStandbyPreload();
        renderMainPlayerQueue();
      });
    };
    wireQueueListEvents($('np-queue-list'));
    wireQueueListEvents($('fp-queue-list'));

    // Library tabs, filter, sort, detail back
    $('lib-inline-tabs').onclick = (e) => {
      const b = e.target.closest('[data-ltab]');
      if (!b) return;
      st.libTab = b.dataset.ltab;
      renderLibrary();
    };
    $('btn-lib-filter-toggle').onclick = () => {
      $('lib-filter-bar').classList.toggle('hidden');
      if (!$('lib-filter-bar').classList.contains('hidden')) $('lib-search-input').focus();
    };
    $('lib-search-input').oninput = (e) => { st.libFilterText = e.target.value; renderLibrary(); };
    $('lib-filter-bar').onclick = (e) => {
      const b = e.target.closest('[data-lsrc]');
      if (!b) return;
      st.libFilterSrc = b.dataset.lsrc;
      renderLibrary();
    };
    $('btn-lib-sort').onclick = () => {
      const order = ['newest', 'alpha', 'count'];
      st.libSort = order[(order.indexOf(st.libSort) + 1) % order.length];
      toast(`Сортировка: ${st.libSort === 'alpha' ? 'А–Я' : (st.libSort === 'count' ? 'По трекам' : 'Новые')}`);
      renderLibrary();
    };
    $('btn-lib-add-local').onclick = () => {
      st.detail = { type: 'offline', title: 'Локальные / Офлайн', tracks: openOfflineTracksList() };
      renderLibrary();
    };
    $('btn-detail-back').onclick = () => { st.detail = null; renderLibrary(); };
    $('btn-pick-files').onclick = () => importLocalFiles('files');
    $('btn-pick-folder').onclick = () => importLocalFiles('folder');

    // Playlist Create/Rename modal
    const isPlaylistUrl = (val) => {
      const s = String(val || '').trim();
      return /https?:\/\//i.test(s) || /(?:music\.yandex\.|ya\.cc\/|clck\.ru\/|vk\.com\/(?:music\/playlist|audio_playlist)|music\.vk\.com\/playlist|deezer\.com\/(?:[a-z]{2}\/)?(?:playlist|album)\/|soundcloud\.com\/|open\.spotify\.com\/|spotify\.link\/|youtube\.com\/|music\.youtube\.com\/|youtu\.be\/)/i.test(s);
    };
    const runPlaylistImport = async (rawUrl, statusEl, btnEl, modalId) => {
      const url = String(rawUrl || '').trim();
      if (!url) return;
      if (btnEl) btnEl.disabled = true;
      if (statusEl) { statusEl.style.color = 'var(--text-secondary)'; statusEl.textContent = 'Импортируем плейлист...'; }
      try {
        const pl = await NexoryApi.importPlaylist(url);
        if (!pl?.tracks?.length) throw new Error('Треки не найдены в плейлисте');
        const saved = {
          id: pl.id || `pl_${Date.now()}`,
          name: pl.name || 'Импортированный плейлист',
          cover: pl.cover || null,
          tracks: pl.tracks,
        };
        NexoryStore.patch({ playlists: [saved, ...(NexoryStore.get().playlists || [])] });
        if (statusEl) statusEl.textContent = '';
        if ($('import-url-input')) $('import-url-input').value = '';
        $('pl-modal-import-url').value = '';
        $('inp-pl-modal-name').value = '';
        $('pl-modal-url-hint').classList.add('hidden');
        closeModal(modalId);
        st.detail = { type: 'playlist', id: saved.id, title: saved.name, cover: saved.cover, tracks: saved.tracks };
        switchView('library');
        toast(`Импортировано «${saved.name}» (${saved.tracks.length} тр.)`);
      } catch (e) {
        if (statusEl) { statusEl.style.color = '#f87171'; statusEl.textContent = e.message || 'Ошибка импорта'; }
      } finally {
        if (btnEl) btnEl.disabled = false;
      }
    };
    $('pl-modal-tabs').onclick = (e) => {
      const b = e.target.closest('[data-plmtab]');
      if (b) setPlModalTab(b.dataset.plmtab);
    };
    $('btn-pl-pick-cover').onclick = async () => {
      const p = await NexoryDesktop.pickCustomFile('Обложка плейлиста', ['png', 'jpg', 'jpeg', 'webp']).catch(() => null);
      if (!p) return;
      const url = await NexoryDesktop.getAssetUrl(p).catch(() => '');
      if (url) setPlCoverPreview(url);
    };
    $('inp-pl-modal-name').oninput = (e) => {
      const isUrl = st.plModalMode === 'create' && isPlaylistUrl(e.target.value);
      $('pl-modal-url-hint').classList.toggle('hidden', !isUrl);
      $('btn-pl-modal-ok').textContent = isUrl ? 'Импортировать' : (st.plModalMode === 'rename' ? 'Сохранить' : 'Создать');
      $('pl-modal-create-status').textContent = '';
    };
    $('inp-pl-modal-name').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') $('btn-pl-modal-ok').click();
    });
    $('pl-modal-import-url').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') $('btn-pl-modal-import').click();
    });
    $('btn-pl-modal-import').onclick = () => runPlaylistImport($('pl-modal-import-url').value, $('pl-modal-import-status'), $('btn-pl-modal-import'), 'modal-pl-name');
    $('btn-pl-modal-ok').onclick = async () => {
      const name = $('inp-pl-modal-name').value.trim();
      if (!name) return;
      if (st.plModalMode === 'create' && isPlaylistUrl(name)) {
        await runPlaylistImport(name, $('pl-modal-create-status'), $('btn-pl-modal-ok'), 'modal-pl-name');
        return;
      }
      const cfg = NexoryStore.get();
      if (st.plModalMode === 'create') {
        const saved = { id: `pl_${Date.now()}`, name, cover: st.plModalCoverPath || null, tracks: [] };
        NexoryStore.patch({ playlists: [saved, ...(cfg.playlists || [])] });
        toast(`Плейлист «${name}» создан`);
      } else if (st.plModalMode === 'rename') {
        const targetId = st.plRenameId || st.detail?.id;
        if (targetId) {
          NexoryStore.patch({
            playlists: (cfg.playlists || []).map((p) => (
              p.id === targetId ? { ...p, name, cover: st.plModalCoverPath || p.cover || null } : p
            )),
          });
          if (st.detail?.type === 'playlist' && st.detail.id === targetId) {
            st.detail.title = name;
            if (st.plModalCoverPath) st.detail.cover = st.plModalCoverPath;
          }
          toast('Плейлист обновлён');
        }
        st.plRenameId = null;
      }
      closeModal('modal-pl-name');
      renderLibrary();
    };

    // Add-to-Playlist Modal (supports single track & multi-select arrays)
    $('add-pl-list').onclick = (e) => {
      const row = e.target.closest('[data-pick-pl]');
      if (!row || !st.pendingAddTrack) return;
      const cfg = NexoryStore.get();
      const items = Array.isArray(st.pendingAddTrack) ? st.pendingAddTrack : [st.pendingAddTrack];
      const atEnd = cfg.playlistAddPosition === 'end';
      const pls = (cfg.playlists || []).map((p) => {
        if (p.id !== row.dataset.pickPl) return p;
        const existingKeys = new Set((p.tracks || []).map(trackKey));
        const toAdd = items.filter((t) => !existingKeys.has(trackKey(t))).map((t) => ({ ...t, addedAt: t.addedAt || Date.now() }));
        if (!toAdd.length) return p;
        const tracks = atEnd ? [...(p.tracks || []), ...toAdd] : [...toAdd, ...(p.tracks || [])];
        return { ...p, tracks };
      });
      NexoryStore.patch({ playlists: pls });
      closeModal('modal-add-pl');
      toast('Добавлено в плейлист');
      if (st.view === 'library') renderLibrary();
    };
    $('btn-quick-pl-create').onclick = () => {
      const name = $('quick-pl-name').value.trim();
      if (!name || !st.pendingAddTrack) return;
      const items = Array.isArray(st.pendingAddTrack) ? st.pendingAddTrack : [st.pendingAddTrack];
      NexoryStore.patch({
        playlists: [{ id: `pl_${Date.now()}`, name, tracks: items.map((t) => ({ ...t, addedAt: t.addedAt || Date.now() })) }, ...(NexoryStore.get().playlists || [])],
      });
      closeModal('modal-add-pl');
      toast(`Создан плейлист «${name}»`);
      if (st.view === 'library') renderLibrary();
    };
    $('quick-pl-name').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') $('btn-quick-pl-create').click();
    });

    // JSON Backup in About pane
    $('btn-export-json-about').onclick = () => {
      const cfg = NexoryStore.get();
      const blob = new Blob([JSON.stringify({
        likes: cfg.likes || [],
        playlists: cfg.playlists || [],
        recent: cfg.recent || [],
        dislikes: cfg.dislikes || [],
        folders: cfg.folders || [],
      }, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `nexory-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      toast('Бэкап экспортирован');
    };

    // Native Drag & Drop (.dotifypreset, .dotifyplaylist, audio files/folders)
    NexoryDesktop.onFilesDropped(async (paths) => {
      if (!paths?.length) return;
      let audioPaths = paths;
      if (window.NexoryDotifyPresets?.importFilePaths) {
        const res = await window.NexoryDotifyPresets.importFilePaths(paths);
        audioPaths = res.remaining || [];
        if (!audioPaths.length) return;
      }
      toast('Сканируем аудиофайлы...');
      try {
        const added = await NexoryDesktop.scanLocalPaths(audioPaths);
        await NexoryStore.refreshLocalData();
        if (added?.length) {
          toast(`Добавлено локальных треков: ${added.length}`);
          st.detail = { type: 'offline', title: 'Локальные / Офлайн', tracks: openOfflineTracksList() };
          switchView('library');
        } else {
          toast('Поддерживаемые аудиофайлы не найдены');
        }
      } catch (e) {
        toast(`Ошибка импорта файлов: ${e.message || e}`);
      }
    });

    // Full-player inline bottom volume strip (drag/click directly on the bar + wheel + mute)
    let fpVolRevealTimer = null;
    const revealFpVol = () => {
      const z = $('fp-bottom-zone');
      if (!z) return;
      z.classList.add('vol-active');
      clearTimeout(fpVolRevealTimer);
      fpVolRevealTimer = setTimeout(() => z.classList.remove('vol-active'), 1400);
    };
    const fpPill = $('fp-bottom-pill');
    const fpZone = $('fp-bottom-zone');
    if (fpPill && fpZone) {
      let draggingVol = false;
      const applyVolFromPointer = (clientX) => {
        const rect = fpPill.getBoundingClientRect();
        if (!rect.width) return;
        const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
        setVolumeLevel(ratio);
        revealFpVol();
      };
      fpPill.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        draggingVol = true;
        fpZone.classList.add('dragging');
        try { fpPill.setPointerCapture(e.pointerId); } catch {}
        applyVolFromPointer(e.clientX);
      });
      fpPill.addEventListener('pointermove', (e) => {
        if (!draggingVol) return;
        applyVolFromPointer(e.clientX);
      });
      const stopDrag = (e) => {
        if (!draggingVol) return;
        draggingVol = false;
        fpZone.classList.remove('dragging');
        try { fpPill.releasePointerCapture(e.pointerId); } catch {}
      };
      fpPill.addEventListener('pointerup', stopDrag);
      fpPill.addEventListener('pointercancel', stopDrag);
    }
    if ($('fp-vol-mute')) $('fp-vol-mute').onclick = (e) => { e.stopPropagation(); toggleMute(); revealFpVol(); };
    if (fpZone) {
      fpZone.addEventListener('wheel', (e) => {
        e.preventDefault();
        const cur = typeof AudioFX.getMasterVolume === 'function' ? AudioFX.getMasterVolume() : 0.65;
        const step = e.deltaY < 0 ? 0.05 : -0.05;
        setVolumeLevel(cur + step);
        revealFpVol();
      }, { passive: false });
    }
    if ($('btn-dock-vol')) {
      $('btn-dock-vol').addEventListener('wheel', (e) => {
        e.preventDefault();
        const cur = typeof AudioFX.getMasterVolume === 'function' ? AudioFX.getMasterVolume() : 0.65;
        setVolumeLevel(cur + (e.deltaY < 0 ? 0.05 : -0.05));
      }, { passive: false });
    }

    // Playback Controls (Dock + Main Player + Full Player)
    for (const id of ['btn-play', 'np-btn-play', 'fp-btn-play']) $(id).onclick = togglePlayPause;
    for (const id of ['btn-next', 'np-btn-next', 'fp-btn-next']) $(id).onclick = () => nextTrack(false);
    for (const id of ['btn-prev', 'np-btn-prev', 'fp-btn-prev']) $(id).onclick = prevTrack;
    for (const id of ['btn-repeat', 'np-btn-repeat', 'fp-btn-repeat']) $(id).onclick = cycleRepeat;
    for (const id of ['btn-shuffle', 'np-btn-shuffle', 'fp-btn-shuffle']) $(id).onclick = toggleShuffle;
    for (const id of ['btn-dock-like', 'np-btn-like', 'fp-btn-like']) $(id).onclick = () => toggleLike(currentTrack());
    for (const id of ['btn-dock-add', 'np-btn-add', 'fp-btn-add']) $(id).onclick = () => openAddToPlaylistModal(currentTrack());

    // Dock Context Menu
    $('dock-track-meta')?.addEventListener('contextmenu', (e) => {
      const t = currentTrack();
      if (t) openTrackContextMenu(e, t);
    });
    $('player-dock')?.addEventListener('contextmenu', (e) => {
      if (e.target.closest('button, input')) return;
      const t = currentTrack();
      if (t) openTrackContextMenu(e, t);
    });

    // Volume (Dock Popover + Wheel + Main Player)
    setVolumeLevel(st.lastVolume);
    $('vol-slider').oninput = (e) => setVolumeLevel(e.target.value);
    $('np-vol-slider').oninput = (e) => setVolumeLevel(e.target.value);
    $('btn-mute').onclick = (e) => {
      e.stopPropagation();
      $('dock-vol-popover').classList.toggle('open');
    };
    $('btn-mute-toggle').onclick = toggleMute;
    $('np-btn-mute').onclick = toggleMute;
    const onVolWheel = (e) => {
      e.preventDefault();
      const step = e.deltaY < 0 ? 0.05 : -0.05;
      setVolumeLevel((AudioFX.getMasterVolume?.() ?? st.lastVolume) + step);
    };
    $('btn-mute').addEventListener('wheel', onVolWheel, { passive: false });
    $('dock-vol-popover').addEventListener('wheel', onVolWheel, { passive: false });

    // Seekbars (Dock Bottom Rail + Background-Progress Click-to-Seek + Main Player + Full Player)
    const seekDockByEvent = (e, rectEl) => {
      const a = activeAudio();
      if (!a.duration) return;
      const rect = rectEl.getBoundingClientRect();
      const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const fill = $('dock-progress-fill');
      fill.classList.add('jump');
      seekToSeconds(pct * a.duration);
      setTimeout(() => fill.classList.remove('jump'), 270);
    };
    $('dock-progress-hit').onclick = (e) => { e.stopPropagation(); seekDockByEvent(e, e.currentTarget); };
    $('player-dock').addEventListener('click', (e) => {
      if (!NexoryStore.get().miniProgressBg) return;
      if (e.target.closest('button, input, .dock-track-meta, .dock-right-pill')) return;
      seekDockByEvent(e, $('player-dock'));
    });
    const wireCanvasSeek = (wrapEl) => {
      const apply = (ev) => {
        const a = activeAudio();
        if (!a.duration) return;
        const rect = wrapEl.getBoundingClientRect();
        const pct = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
        seekToSeconds(pct * a.duration);
      };
      wrapEl.addEventListener('pointerdown', (e) => { st.seekScrubbing = true; wrapEl.setPointerCapture(e.pointerId); apply(e); });
      wrapEl.addEventListener('pointermove', (e) => { if (st.seekScrubbing) apply(e); });
      wrapEl.addEventListener('pointerup', () => { st.seekScrubbing = false; });
    };
    wireCanvasSeek($('fp-seek-wrap'));
    wireCanvasSeek($('np-seek-wrap'));

    // Notify user subtly when Uncensored Mode seamlessly switches a censored/banned track to SoundCloud / VK / Deezer
    window.addEventListener('nexory-uncensored-switch', (ev) => {
      const alt = ev?.detail?.alt;
      if (!alt) return;
      const srcName = alt.source === 'soundcloud' ? 'SoundCloud' : (alt.source === 'vk' ? 'VK' : (alt.source === 'deezer' ? 'Deezer' : alt.source));
      toast(`Без цензуры · играет оригинал из ${srcName}`);
    });

    // Global click delegation for ANY clickable artist name ([data-click-artist]) across Home, Search, Queue, Library
    document.addEventListener('click', (e) => {
      const aEl = e.target.closest('[data-click-artist]');
      if (!aEl) return;
      const name = String(aEl.dataset.clickArtist || '').trim();
      if (!name || name === '—') return;
      e.preventDefault();
      e.stopPropagation();
      closeTopSearch();
      if (st.fpOpen) closeFullPlayer();
      window.NexoryArtistUI?.openArtist?.(
        {
          id: aEl.dataset.clickArtistId || '',
          name,
          source: aEl.dataset.clickArtistSrc || '',
        },
        { prevView: st.view, pushHistory: st.view === 'artist' }
      );
    }, true);

    // Clickable artist links in Dock, Main Player & Full Player -> open 1:1 Dotify Artist Page!
    const openCurrentTrackArtist = (e) => {
      const tr = currentTrack();
      if (!tr || !tr.artist || tr.artist === '—') return;
      e?.stopPropagation?.();
      if (st.fpOpen) closeFullPlayer();
      window.NexoryArtistUI?.openArtist?.(
        { id: tr.artistId || '', name: tr.artist, source: tr.source || '' },
        { prevView: st.view, pushHistory: st.view === 'artist' }
      );
    };
    for (const artElId of ['dock-artist', 'np-artist', 'fp-artist']) {
      const el = $(artElId);
      if (el) {
        el.classList.add('artist-link-click');
        el.title = 'Открыть карточку артиста';
        el.addEventListener('click', openCurrentTrackArtist);
      }
    }

    // Full-Player open/close, bottom toolbar & queue panel
    $('dock-cover-btn').onclick = () => openFullPlayer(false);
    $('dock-track-meta').onclick = () => openFullPlayer(false);
    $('btn-dock-lyrics').onclick = () => openFullPlayer(true);
    $('np-btn-lyrics').onclick = () => openFullPlayer(true);
    $('btn-fp-close').onclick = closeFullPlayer;
    $('btn-fp-lyrics').onclick = () => {
      st.lyricsOpen = !st.lyricsOpen;
      $('full-player').classList.toggle('lyrics-on', st.lyricsOpen);
      $('btn-fp-lyrics').classList.toggle('active', st.lyricsOpen);
      if (st.lyricsOpen) {
        if (NexoryStore.get().fpViewMode === 'cover') {
          NexoryStore.patch({ fpViewMode: 'both' });
          applyAppearance();
        }
        loadLyricsForCurrent();
      }
    };
    $('btn-fp-mode').onclick = () => {
      const cur = NexoryStore.get().fpMode || 'standard';
      const next = FP_MODES[(FP_MODES.findIndex((m) => m.id === cur) + 1) % FP_MODES.length];
      NexoryStore.patch({ fpMode: next.id });
      applyAppearance();
    };
    $('btn-fp-bg').onclick = () => {
      const cur = NexoryStore.get().fpBgMode || 'blur';
      const next = FP_BG_MODES[(FP_BG_MODES.findIndex((m) => m.id === cur) + 1) % FP_BG_MODES.length];
      NexoryStore.patch({ fpBgMode: next.id });
      applyAppearance();
    };
    $('btn-fp-cache').onclick = () => cacheTrackOffline(currentTrack());
    $('btn-fp-queue').onclick = () => {
      const panel = $('fp-queue-panel');
      if (!panel) return;
      const open = !panel.classList.contains('open');
      panel.classList.toggle('open', open);
      $('btn-fp-queue').classList.toggle('active', open);
      if (open) renderMainPlayerQueue();
    };
    $('btn-fp-queue-close')?.addEventListener('click', () => {
      $('fp-queue-panel')?.classList.remove('open');
      $('btn-fp-queue')?.classList.remove('active');
    });

    // Right-Click Karaoke Quick Settings Popover
    $('fp-lyrics-box').addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const pop = $('lyrics-ctx-popover');
      syncSettingsControls();
      pop.classList.add('open');
      const pw = pop.offsetWidth || 300;
      const ph = pop.offsetHeight || 480;
      pop.style.left = `${Math.max(14, Math.min(window.innerWidth - pw - 14, e.clientX))}px`;
      pop.style.top = `${Math.max(14, Math.min(window.innerHeight - ph - 14, e.clientY))}px`;
    });
    $('btn-ly-pop-close').onclick = () => $('lyrics-ctx-popover').classList.remove('open');
    $('btn-ly-copy-line')?.addEventListener('click', () => {
      const txt = window.NexoryKaraoke?.getContextLineText?.() || '';
      if (txt) {
        navigator.clipboard?.writeText(txt).catch(() => {});
        toast('Строка скопирована');
      } else {
        toast('Нет текста для копирования');
      }
      $('lyrics-ctx-popover')?.classList.remove('open');
    });
    $('ly-pop-view').onclick = (e) => {
      const b = e.target.closest('[data-fpv]');
      if (!b) return;
      const mode = b.dataset.fpv;
      NexoryStore.patch({ fpViewMode: mode });
      if (mode === 'lyrics' || mode === 'both') {
        st.lyricsOpen = true;
        $('full-player').classList.add('lyrics-on');
        $('btn-fp-lyrics').classList.add('active');
        loadLyricsForCurrent();
      } else if (mode === 'cover') {
        st.lyricsOpen = false;
        $('full-player').classList.remove('lyrics-on');
        $('btn-fp-lyrics').classList.remove('active');
      }
      applyAppearance();
    };
    const bindLyStyle = (e) => { const b = e.target.closest('[data-lys]'); if (b) { NexoryStore.patch({ lyricsTextStyle: b.dataset.lys }); applyAppearance(); } };
    const bindLyAnim = (e) => { const b = e.target.closest('[data-lya]'); if (b) { NexoryStore.patch({ lyricsAnimStyle: b.dataset.lya }); applyAppearance(); } };
    const bindLySize = (e) => { const b = e.target.closest('[data-lysz]'); if (b) { NexoryStore.patch({ lyricsFontSize: b.dataset.lysz }); applyAppearance(); } };
    $('ly-pop-style').onclick = bindLyStyle;
    $('set-ly-style').onclick = bindLyStyle;
    $('ly-pop-anim').onclick = bindLyAnim;
    $('set-ly-anim').onclick = bindLyAnim;
    $('ly-pop-size').onclick = bindLySize;
    $('set-ly-size').onclick = bindLySize;
    $('range-ly-offset').oninput = (e) => {
      const v = Number(e.target.value) || 0;
      NexoryStore.patch({ lyricsOffsetMs: v });
      syncSettingsControls();
      window.NexoryKaraoke?.syncTick?.(getSmoothTime(), 0, NexoryStore.get());
    };

    // AudioFX Modal open + EQ bars drag + Reset / Save
    $('btn-dock-fx').onclick = openFxModal;
    $('np-btn-fx').onclick = openFxModal;
    $('btn-fp-fx').onclick = openFxModal;
    $('btn-open-fx-settings').onclick = openFxModal;

    $('range-fx-speed').oninput = (e) => {
      const v = Number(e.target.value);
      AudioFX.setSpeed('custom', v);
      $('val-fx-speed').textContent = `${v.toFixed(2)}×`;
      setSliderFill(e.target, $('fill-fx-speed'));
      updateFxSummary();
    };
    $('fx-eq-bars').addEventListener('pointerdown', (e) => {
      const track = e.target.closest('[data-eq-band]');
      if (!track) return;
      AudioFX.attachDecks(deckA, deckB);
      const band = Number(track.dataset.eqBand);
      const updateFromY = (ev) => {
        const rect = track.getBoundingClientRect();
        const db = Math.round(Math.max(0, Math.min(1, 1 - (ev.clientY - rect.top) / rect.height)) * 24 - 12);
        AudioFX.setBand(band, db);
        if ($(`eq-db-${band}`)) $(`eq-db-${band}`).textContent = `${db > 0 ? '+' : ''}${db} dB`;
        if ($(`eq-fill-${band}`)) $(`eq-fill-${band}`).style.height = `${((db + 12) / 24) * 100}%`;
        qsa('#fx-eq-presets .seg-btn, #fx-custom-presets-list .fx-custom-preset-pill').forEach((b) => b.classList.remove('active'));
        updateFxSummary();
      };
      track.setPointerCapture(e.pointerId);
      updateFromY(e);
      const move = (ev) => updateFromY(ev);
      const up = () => { track.removeEventListener('pointermove', move); track.removeEventListener('pointerup', up); };
      track.addEventListener('pointermove', move);
      track.addEventListener('pointerup', up);
    });
    $('range-fx-reverb').oninput = (e) => {
      AudioFX.attachDecks(deckA, deckB);
      AudioFX.setReverb(Number(e.target.value));
      $('val-fx-reverb').textContent = `${e.target.value}%`;
      setSliderFill(e.target, $('fill-fx-reverb'));
      updateFxSummary();
    };
    $('btn-fx-reset').onclick = () => {
      AudioFX.setSpeed('default', 1.0);
      AudioFX.setPreamp(0);
      AudioFX.setPreset('flat');
      AudioFX.setSpaceConfig({ mode: 'normal', intensity: 85, speed: 0.2 });
      AudioFX.setReverbMode('off');
      AudioFX.setReverb(0);
      AudioFX.save();
      renderAudioFxModal();
      toast('AudioFX сброшен');
    };
    $('btn-fx-save').onclick = () => { AudioFX.save(); closeModal('modal-fx'); toast('AudioFX сохранён'); };

    // ===== 1:1 3D SETTINGS DRAWER EVENTS =====
    $('btn-settings-close').onclick = closeSettingsOverlay;
    $('threed-click-catcher').onclick = closeSettingsOverlay;
    $('settings-overlay').addEventListener('click', (e) => {
      if (e.target === $('settings-overlay')) closeSettingsOverlay();
    });
    $('settings-nav').onclick = (e) => {
      const b = e.target.closest('[data-spane]');
      if (b) selectSettingsPane(b.dataset.spane);
    };
    const runSettingsSearch = (raw) => {
      const q = String(raw || '').trim().toLowerCase();
      $('settings-search-clear')?.classList.toggle('show', Boolean(q));
      qsa('#settings-content .search-hit').forEach((el) => el.classList.remove('search-hit'));

      if (!q) {
        qsa('#settings-nav .snav-btn').forEach((b) => b.classList.remove('hidden'));
        syncSettingsIntuitiveState();
        return;
      }

      let firstMatchedPane = null;
      qsa('#settings-nav .snav-btn').forEach((b) => {
        const paneId = b.dataset.spane;
        const paneEl = $(`spane-${paneId}`);
        const navMatch = b.textContent.toLowerCase().includes(q);
        let hits = 0;
        if (paneEl) {
          qsa('.scard-row, .capsule-slider-row', paneEl).forEach((row) => {
            if (row.textContent.toLowerCase().includes(q)) {
              row.classList.add('search-hit');
              hits += 1;
            }
          });
        }
        const matched = navMatch || hits > 0;
        b.classList.toggle('hidden', !matched);
        const badge = b.querySelector('.snav-badge');
        if (badge) {
          badge.classList.remove('on');
          if (hits > 0) {
            badge.textContent = String(hits);
            badge.classList.add('hit');
          } else {
            badge.textContent = '';
            badge.classList.remove('hit');
          }
        }
        if (matched && !firstMatchedPane) firstMatchedPane = paneId;
      });

      if (firstMatchedPane && firstMatchedPane !== st.activeSettingsPane) {
        selectSettingsPane(firstMatchedPane);
      }
      const firstHit = $(`spane-${st.activeSettingsPane}`)?.querySelector('.search-hit');
      if (firstHit) firstHit.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };

    $('settings-search-input').oninput = (e) => runSettingsSearch(e.target.value);
    if ($('settings-search-clear')) {
      $('settings-search-clear').onclick = () => {
        $('settings-search-input').value = '';
        runSettingsSearch('');
        $('settings-search-input').focus();
      };
    }

    // General settings (startupMode & unplugPause handled by NexorySettingsUI)
    $('set-lang-grid').onclick = (e) => { const b = e.target.closest('[data-lang]'); if (b) { NexoryStore.patch({ language: b.dataset.lang }); applyLanguage(b.dataset.lang); syncSettingsControls(); toast(b.dataset.lang === 'en' ? 'Language updated' : 'Язык обновлён'); } };
    $('set-addpos-grid').onclick = (e) => { const b = e.target.closest('[data-addpos]'); if (b) { NexoryStore.patch({ playlistAddPosition: b.dataset.addpos }); syncSettingsControls(); } };
    // Optimization section controls (Нет / Обычная / Для игр)
    if ($('opt-mode-cards')) {
      $('opt-mode-cards').onclick = (e) => {
        const card = e.target.closest('[data-opt]');
        if (!card) return;
        const m = card.dataset.opt;
        NexoryStore.patch({ optimizationMode: m });
        applyOptimizationMode();
        toast(m === 'gaming' ? 'Режим «Для игр» включён (макс. FPS)' : (m === 'normal' ? 'Обычная оптимизация включена' : 'Оптимизация отключена'));
      };
    }
    if ($('sw-opt-pause-unfocused')) {
      $('sw-opt-pause-unfocused').onclick = () => {
        const cur = NexoryStore.get().optPauseUnfocused !== false;
        NexoryStore.patch({ optPauseUnfocused: !cur });
        applyOptimizationMode();
      };
    }
    if ($('sw-opt-gaming-audio')) {
      $('sw-opt-gaming-audio').onclick = () => {
        const cur = NexoryStore.get().optGamingLightAudio !== false;
        NexoryStore.patch({ optGamingLightAudio: !cur });
        applyOptimizationMode();
      };
    }
    if ($('sw-opt-gaming-overlay')) {
      $('sw-opt-gaming-overlay').onclick = () => {
        const cur = NexoryStore.get().optGamingHideOverlay !== false;
        NexoryStore.patch({ optGamingHideOverlay: !cur });
        applyOptimizationMode();
      };
    }
    if ($('sw-opt-disable-gpu')) {
      $('sw-opt-disable-gpu').onclick = () => {
        const next = !Boolean(NexoryStore.get().optDisableGpuAccel);
        NexoryStore.patch({ optDisableGpuAccel: next });
        updateOptimizationUI();
        toast(next ? 'Нажми «Перезапустить» для режима 0% GPU' : 'Нажми «Перезапустить» чтобы вернуть GPU-ускорение');
      };
    }
    if ($('btn-opt-relaunch')) {
      $('btn-opt-relaunch').onclick = () => {
        NexoryDesktop.relaunchApp?.().catch((e) => toast(`Ошибка перезапуска: ${e}`));
      };
    }

    $('set-saver-grid').onclick = (e) => { const b = e.target.closest('[data-saver]'); if (b) { NexoryStore.patch({ resourceSaver: b.dataset.saver }); syncSettingsControls(); syncBackgroundIdleState(); } };
    $('sw-autostart').onclick = async () => {
      const next = !$('sw-autostart').classList.contains('on');
      try {
        await NexoryDesktop.setAutostart(next);
        $('sw-autostart').classList.toggle('on', next);
        toast(next ? 'Автозапуск Windows включён' : 'Автозапуск Windows отключён');
      } catch (err) { toast(`Ошибка автозапуска: ${err}`); }
    };
    $('sw-tray').onclick = () => {
      const next = !(NexoryStore.get().minimizeToTray !== false);
      NexoryStore.patch({ minimizeToTray: next });
      NexoryDesktop.setTrayBehavior(next);
      syncSettingsControls();
    };

    // Audio settings (gapless, ducking, queueSimilar, queueFollowing handled by NexorySettingsUI)
    $('sel-audio-device').onchange = async (e) => {
      const ok = await AudioFX.applyOutputDevice(e.target.value);
      AudioFX.save();
      toast(ok ? 'Устройство вывода переключено' : 'Переключение устройства не поддерживается этим выходом');
    };
    $('audio-quality-grid').onclick = (e) => {
      const b = e.target.closest('[data-aq]');
      if (!b) return;
      NexoryStore.patch({ audioQuality: b.dataset.aq });
      syncSettingsControls();
      toast('Качество аудио обновлено (применится к следующему треку)');
    };
    $('sw-crossfade').onclick = () => {
      const fx = AudioFX.getState();
      AudioFX.setCrossfade(!fx.crossfade, fx.crossfadeSec);
      AudioFX.save(); syncSettingsControls(); syncSettingsIntuitiveState(); updateFxSummary();
    };
    $('range-crossfade-sec').oninput = (e) => {
      AudioFX.setCrossfade(AudioFX.getState().crossfade, Number(e.target.value));
      AudioFX.save(); syncSettingsControls(); updateFxSummary();
    };
    $('sw-normalization').onclick = () => {
      AudioFX.attachDecks(deckA, deckB);
      AudioFX.setNormalization(!AudioFX.getState().normalization);
      AudioFX.save(); syncSettingsControls(); updateFxSummary();
    };

    // Storage settings (clear-search-history & reset-track-settings handled by NexorySettingsUI)
    $('sw-autocache-listened').onclick = () => {
      NexoryStore.patch({ autoCacheListened: !NexoryStore.get().autoCacheListened });
      syncSettingsControls();
    };
    $('sw-autocache-liked').onclick = () => {
      NexoryStore.patch({ autoCacheLiked: !NexoryStore.get().autoCacheLiked });
      syncSettingsControls();
    };
    $('cache-max-grid').onclick = (e) => {
      const b = e.target.closest('[data-cmax]');
      if (!b) return;
      NexoryStore.patch({ cacheMaxGb: Number(b.dataset.cmax) });
      syncSettingsControls();
    };
    $('btn-st-add-files').onclick = () => importLocalFiles('files');
    $('btn-st-add-folder').onclick = () => importLocalFiles('folder');
    $('btn-clear-cache').onclick = async () => {
      await NexoryDesktop.clearCache();
      await NexoryStore.refreshLocalData();
      refreshStorageUI();
      if (st.view === 'library') renderLibrary();
      toast('Офлайн-кэш очищен');
    };
    $('storage-folders-list').onclick = async (e) => {
      const b = e.target.closest('[data-rm-folder]');
      if (!b) return;
      await NexoryDesktop.removeLocalFolder(b.dataset.rmFolder);
      await NexoryStore.refreshLocalData();
      refreshStorageUI();
      toast('Папка удалена из библиотеки');
    };
    $('storage-cached-list').onclick = async (e) => {
      const b = e.target.closest('[data-rm-cache]');
      if (!b) return;
      await NexoryDesktop.deleteCachedTrack(b.dataset.rmCache);
      await NexoryStore.refreshLocalData();
      refreshStorageUI();
      toast('Удалено из кэша');
    };

    // Integrations (Discord + YM + VK + SC + Gateway)
    $('sw-discord').onclick = () => {
      NexoryStore.patch({ discordEnabled: !NexoryStore.get().discordEnabled, discordClientId: $('inp-discord-id').value.trim() });
      syncSettingsControls();
      syncDiscord(true);
    };
    $('inp-discord-id').onchange = () => {
      NexoryStore.patch({ discordClientId: $('inp-discord-id').value.trim() });
      syncDiscord(true);
    };
    if ($('btn-dc-oauth-login')) {
      $('btn-dc-oauth-login').onclick = async () => {
        try {
          toast('Открываем окно подключения Discord...');
          await NexoryDesktop.discordOAuthLogin();
        } catch (e) {
          toast(`Ошибка Discord: ${e.message || e}`);
        }
      };
    }
    if ($('btn-disc-dc')) {
      $('btn-disc-dc').onclick = () => {
        if ($('inp-discord-id')) $('inp-discord-id').value = '';
        NexoryStore.patch({ discordEnabled: false, discordClientId: '' });
        syncSettingsControls();
        syncDiscord(true);
        toast('Discord отключён');
      };
    }
    if ($('btn-dc-relaunch-admin')) {
      $('btn-dc-relaunch-admin').onclick = async () => {
        try {
          await NexoryDesktop.relaunchAsAdmin();
        } catch (e) {
          toast(e?.message || 'Отменено');
        }
      };
    }
    if (typeof NexoryDesktop.onDiscordAppId === 'function') {
      NexoryDesktop.onDiscordAppId((appId) => {
        const id = String(appId || '').trim();
        if (!id) return;
        if ($('inp-discord-id')) $('inp-discord-id').value = id;
        NexoryStore.patch({ discordEnabled: true, discordClientId: id });
        syncSettingsControls();
        syncDiscord(true);
        toast(`Discord подключён (ID: ${id})`);
      });
    }
    if ($('btn-ym-oauth-login')) {
      $('btn-ym-oauth-login').onclick = async () => {
        try {
          toast('Открываем окно входа Яндекс...');
          await NexoryDesktop.yandexOAuthLogin();
        } catch (e) {
          toast(`Ошибка входа Яндекс: ${e.message || e}`);
        }
      };
    }
    if (typeof NexoryDesktop.onYandexOAuthToken === 'function') {
      NexoryDesktop.onYandexOAuthToken(async (token) => {
        const tok = String(token || '').trim();
        if (!tok) return;
        if ($('inp-ym-token')) $('inp-ym-token').value = tok;
        try {
          const user = await NexoryApi.yandex.validate(tok);
          NexoryStore.patch({ yandexToken: tok, yandexUser: user });
          syncSettingsControls();
          syncSettingsIntuitiveState();
          toast(`Яндекс Музыка подключена: ${user}`);
          prefetchHomeData();
        } catch (e) {
          NexoryStore.patch({ yandexToken: tok });
          syncSettingsControls();
          toast(`Токен получен, но проверка не прошла: ${e.message || e}`);
        }
      });
    }
    $('btn-check-ym').onclick = async () => {
      const tok = $('inp-ym-token').value.trim();
      try {
        const user = await NexoryApi.yandex.validate(tok);
        NexoryStore.patch({ yandexToken: tok, yandexUser: user });
        syncSettingsControls(); toast(`Яндекс подключён: ${user}`); prefetchHomeData();
      } catch (e) { toast(e.message); }
    };
    $('btn-disc-ym').onclick = () => {
      $('inp-ym-token').value = '';
      NexoryStore.patch({ yandexToken: '', yandexUser: '' });
      st.ymReleases = [];
      st.ymCharts = [];
      renderHomeSections();
      syncSettingsControls(); toast('Яндекс Музыка отключена');
    };
    if ($('btn-vk-oauth-login')) {
      $('btn-vk-oauth-login').onclick = async () => {
        try {
          toast('Открываем окно входа VK...');
          await NexoryDesktop.vkOAuthLogin();
        } catch (e) {
          toast(`Ошибка входа VK: ${e.message || e}`);
        }
      };
    }
    if (typeof NexoryDesktop.onVkOAuthToken === 'function') {
      NexoryDesktop.onVkOAuthToken(async (tok) => {
        const clean = String(tok || '').trim();
        if (!clean) return;
        if ($('inp-vk-token')) $('inp-vk-token').value = clean;
        try {
          const user = await NexoryApi.vk.validate(clean);
          NexoryStore.patch({ vkToken: clean, vkUser: user });
          syncSettingsControls();
          syncSettingsIntuitiveState();
          toast(`VK подключён: ${user}`);
        } catch (e) {
          NexoryStore.patch({ vkToken: clean });
          syncSettingsControls();
          toast(`Токен VK получен, но проверка не прошла: ${e.message || e}`);
        }
      });
    }
    $('btn-check-vk').onclick = async () => {
      const tok = $('inp-vk-token').value.trim();
      try {
        const user = await NexoryApi.vk.validate(tok);
        NexoryStore.patch({ vkToken: tok, vkUser: user });
        syncSettingsControls(); toast(`VK подключён: ${user}`);
      } catch (e) { toast(e.message); }
    };
    $('btn-disc-vk').onclick = () => {
      $('inp-vk-token').value = '';
      NexoryStore.patch({ vkToken: '', vkUser: '' });
      syncSettingsControls(); toast('VK Музыка отключена');
    };
    $('btn-discover-sc').onclick = async () => {
      toast('Ищем SoundCloud Client ID...');
      try {
        const cid = await NexoryApi.soundcloud.discoverClientId();
        $('inp-sc-id').value = cid;
        NexoryStore.patch({ scClientId: cid });
        syncSettingsControls(); toast('Client ID найден');
      } catch (e) { toast(e.message); }
    };
    $('btn-check-sc').onclick = async () => {
      const cid = $('inp-sc-id').value.trim();
      try {
        await NexoryApi.soundcloud.validate(cid);
        NexoryStore.patch({ scClientId: cid });
        syncSettingsControls(); toast('SoundCloud подключён');
      } catch (e) { toast(e.message); }
    };
    $('btn-disc-sc').onclick = () => {
      $('inp-sc-id').value = '';
      NexoryStore.patch({ scClientId: '' });
      syncSettingsControls(); toast('SoundCloud Client ID сброшен (включён автоподбор)');
    };

    // Spotify 1-click Dotify-style login + manual sp_dc / ClientID:ClientSecret + personal library import
    if ($('btn-sp-oauth-login')) {
      $('btn-sp-oauth-login').onclick = async () => {
        try {
          toast('Открываем окно входа Spotify...');
          await NexoryDesktop.spotifyOAuthLogin();
        } catch (e) {
          toast(`Ошибка входа Spotify: ${e.message || e}`);
        }
      };
    }
    if (typeof NexoryDesktop.onSpotifyAuthAction === 'function') {
      NexoryDesktop.onSpotifyAuthAction((act) => {
        if (act === 'retry') {
          toast('Повторяем вход в Spotify...');
          NexoryDesktop.spotifyOAuthLogin().catch((e) => toast(`Ошибка входа Spotify: ${e.message || e}`));
        } else if (act === 'proxy') {
          openSettingsDrawer('proxy');
          setTimeout(() => $('inp-proxy-url')?.focus(), 180);
          toast('Укажи HTTP или SOCKS5 прокси и нажми «Применить», затем повтори вход в Spotify');
        } else if (act === 'manual') {
          openSettingsDrawer('integrations');
          setTimeout(() => $('inp-sp-token')?.focus(), 180);
          toast('Вставь ClientID:ClientSecret (работает без VPN) или sp_dc и нажми «Проверить»');
        }
      });
    }
    if (typeof NexoryDesktop.onSpotifySession === 'function') {
      NexoryDesktop.onSpotifySession(async (sess) => {
        const spDc = String(sess?.spDc || '').trim();
        const accessToken = String(sess?.accessToken || '').trim();
        const expiresAt = Number(sess?.expiresAt || (Date.now() + 3300000));
        if (!spDc && !accessToken) return;
        NexoryStore.patch({
          ...(spDc ? { spotifySpDc: spDc } : {}),
          ...(accessToken ? { spotifyAccessToken: accessToken, spotifyTokenExpiresAt: expiresAt } : {}),
        });
        if ($('inp-sp-token') && spDc) $('inp-sp-token').value = spDc;
        try {
          const info = await NexoryApi.spotify.validate('');
          syncSettingsControls();
          syncSettingsIntuitiveState();
          toast(`Spotify подключён: ${info.username}`);
        } catch (e) {
          syncSettingsControls();
          syncSettingsIntuitiveState();
          toast(`Сессия Spotify получена, но проверка не прошла: ${e.message || e}`);
        }
      });
    }
    if ($('btn-check-sp')) {
      $('btn-check-sp').onclick = async () => {
        const val = $('inp-sp-token')?.value?.trim() || '';
        try {
          toast('Проверяем подключение Spotify...');
          const info = await NexoryApi.spotify.validate(val);
          syncSettingsControls();
          syncSettingsIntuitiveState();
          toast(`Spotify подключён: ${info.username}`);
        } catch (e) {
          toast(e.message || 'Не удалось подключить Spotify');
        }
      };
    }
    if ($('btn-sp-import-lib')) {
      $('btn-sp-import-lib').onclick = async () => {
        const btn = $('btn-sp-import-lib');
        if (btn) btn.disabled = true;
        try {
          toast('Загружаем твои плейлисты и любимые Spotify...');
          const { liked, playlists } = await NexoryApi.spotify.getMyLibrary();
          const cur = NexoryStore.get();
          const existingPls = Array.isArray(cur.playlists) ? [...cur.playlists] : [];
          let addedPls = 0;
          const upsertPl = (pl) => {
            if (!pl?.tracks?.length) return;
            const idx = existingPls.findIndex((x) => x.id === pl.id || (x.name === pl.name && x.tracks?.[0]?.source === 'spotify'));
            if (idx >= 0) existingPls[idx] = { ...existingPls[idx], ...pl };
            else { existingPls.unshift(pl); addedPls++; }
          };
          if (liked.length) {
            upsertPl({
              id: 'sp_liked_tracks',
              name: 'Любимые Spotify',
              cover: liked.find((t) => t.cover)?.cover || null,
              tracks: liked,
            });
          }
          for (const pl of playlists) upsertPl(pl);
          NexoryStore.patch({ playlists: existingPls });
          if (st.view === 'library') renderLibrary();
          toast(`Импортировано из Spotify: ${playlists.length} плейлистов${liked.length ? ` и ${liked.length} любимых` : ''}`);
        } catch (e) {
          toast(e.message || 'Не удалось загрузить библиотеку Spotify');
        } finally {
          if (btn) btn.disabled = false;
        }
      };
    }
    if ($('btn-disc-sp')) {
      $('btn-disc-sp').onclick = () => {
        if ($('inp-sp-token')) $('inp-sp-token').value = '';
        NexoryStore.patch({
          spotifySpDc: '',
          spotifyAccessToken: '',
          spotifyTokenExpiresAt: 0,
          spotifyClientId: '',
          spotifyClientSecret: '',
          spotifyUser: '',
          spotifyAvatar: '',
          spotifyProduct: '',
        });
        syncSettingsControls();
        syncSettingsIntuitiveState();
        toast('Аккаунт Spotify отключён');
      };
    }

    // Deezer 1-click Dotify-style ARL login + manual ARL
    if ($('btn-dz-oauth-login')) {
      $('btn-dz-oauth-login').onclick = async () => {
        try {
          toast('Открываем окно входа Deezer...');
          await NexoryDesktop.deezerOAuthLogin();
        } catch (e) {
          toast(`Ошибка входа Deezer: ${e.message || e}`);
        }
      };
    }
    if (typeof NexoryDesktop.onDeezerArlToken === 'function') {
      NexoryDesktop.onDeezerArlToken(async (arl) => {
        const clean = String(arl || '').trim();
        if (!clean) return;
        if ($('inp-dz-arl')) $('inp-dz-arl').value = clean;
        try {
          const info = await NexoryApi.deezer.validate(clean);
          NexoryStore.patch({ deezerArl: clean, deezerUser: info.username, deezerAvatar: info.avatar });
          syncSettingsControls();
          syncSettingsIntuitiveState();
          toast(`Deezer подключён: ${info.username}`);
        } catch (e) {
          NexoryStore.patch({ deezerArl: clean });
          syncSettingsControls();
          toast(`ARL получен, но проверка не прошла: ${e.message || e}`);
        }
      });
    }
    if ($('btn-check-dz')) {
      $('btn-check-dz').onclick = async () => {
        const arl = $('inp-dz-arl')?.value?.trim() || '';
        try {
          const info = await NexoryApi.deezer.validate(arl);
          NexoryStore.patch({ deezerArl: arl, deezerUser: info.username, deezerAvatar: info.avatar });
          syncSettingsControls();
          syncSettingsIntuitiveState();
          toast(`Deezer подключён: ${info.username}`);
        } catch (e) { toast(e.message || 'Неверный ARL Deezer'); }
      };
    }
    if ($('btn-disc-dz')) {
      $('btn-disc-dz').onclick = () => {
        if ($('inp-dz-arl')) $('inp-dz-arl').value = '';
        NexoryStore.patch({ deezerArl: '', deezerUser: '', deezerAvatar: '' });
        syncSettingsControls();
        syncSettingsIntuitiveState();
        toast('Аккаунт Deezer отключён');
      };
    }

    $('api-mode-grid').onclick = (e) => { const b = e.target.closest('[data-apimode]'); if (b) { NexoryStore.patch({ apiMode: b.dataset.apimode }); syncSettingsControls(); } };
    $('btn-save-services').onclick = () => {
      NexoryStore.patch({
        yandexToken: $('inp-ym-token').value.trim(),
        vkToken: $('inp-vk-token').value.trim(),
        scClientId: $('inp-sc-id').value.trim(),
        deezerArl: $('inp-dz-arl')?.value?.trim() || '',
        gatewayUrl: $('inp-gw-url').value.trim(),
        gatewaySecret: $('inp-gw-secret').value.trim(),
      });
      syncSettingsControls(); toast('Параметры источников сохранены');
    };

    // Proxy settings
    $('btn-proxy-apply').onclick = async () => {
      const url = $('inp-proxy-url').value.trim();
      try {
        await NexoryDesktop.setProxy(url);
        NexoryStore.patch({ proxyUrl: url });
        toast(url ? 'Прокси применён' : 'Прокси отключён');
      } catch (e) { toast(String(e)); }
    };
    $('btn-proxy-test').onclick = async () => {
      const url = $('inp-proxy-url').value.trim();
      $('proxy-test-result').textContent = 'Проверяем соединение...';
      try {
        const res = await NexoryDesktop.testProxy(url);
        $('proxy-test-result').textContent = `Успешно: ${res}`;
      } catch (e) { $('proxy-test-result').textContent = String(e); }
    };

    // Look & Appearance settings (themes, fonts, tabs pos/style/adaptive/autohide handled by NexorySettingsUI)
    $('btn-upload-font').onclick = async () => {
      const p = await NexoryDesktop.pickCustomFile('Выбрать шрифт', ['ttf', 'otf', 'woff', 'woff2']).catch(() => null);
      if (!p) return;
      const name = p.split(/[\\/]/).pop().replace(/\.[^.]+$/, '');
      NexoryStore.patch({ customFontPath: p, customFontName: name, font: 'NexoryCustomFont' });
      applyAppearance(); toast(`Шрифт «${name}» загружен`);
    };
    $('btn-remove-font').onclick = () => { NexoryStore.patch({ customFontPath: '', customFontName: '', font: 'YS Text' }); applyAppearance(); };
    $('font-weight-grid').onclick = (e) => { const b = e.target.closest('[data-fw]'); if (b) { NexoryStore.patch({ fontWeight: b.dataset.fw }); applyAppearance(); } };
    $('rounding-grid').onclick = (e) => { const b = e.target.closest('[data-round]'); if (b) { NexoryStore.patch({ rounding: b.dataset.round }); applyAppearance(); } };
    $('sw-platforms').onclick = () => { NexoryStore.patch({ showPlatforms: !(NexoryStore.get().showPlatforms !== false) }); applyAppearance(); };
    $('win-buttons-grid').onclick = (e) => { const b = e.target.closest('[data-wbtn]'); if (b) { NexoryStore.patch({ windowButtons: b.dataset.wbtn }); applyAppearance(); } };
    $('scale-win-grid').onclick = (e) => { const b = e.target.closest('[data-scale]'); if (b) { NexoryStore.patch({ scaleWindowed: Number(b.dataset.scale) }); applyAppearance(); } };
    $('scale-fs-grid').onclick = (e) => { const b = e.target.closest('[data-scalefs]'); if (b) { NexoryStore.patch({ scaleFullscreen: b.dataset.scalefs === 'auto' ? 'auto' : Number(b.dataset.scalefs) }); applyAppearance(); } };
    $('search-mode-grid').onclick = (e) => { const b = e.target.closest('[data-smode]'); if (b) { NexoryStore.patch({ searchMode: b.dataset.smode }); syncSettingsControls(); } };
    $('range-font-size').oninput = (e) => { NexoryStore.patch({ fontSize: Number(e.target.value) }); applyAppearance(); };
    $('range-glass-blur').oninput = (e) => { NexoryStore.patch({ glassBlur: Number(e.target.value) }); applyAppearance(); };
    $('range-glass-opacity').oninput = (e) => { NexoryStore.patch({ glassOpacity: Number(e.target.value) }); applyAppearance(); };

    // Player & 4 Dotify Mini-player Presets settings
    $('fp-mode-grid').onclick = (e) => { const b = e.target.closest('[data-fpmode]'); if (b) { NexoryStore.patch({ fpMode: b.dataset.fpmode }); applyAppearance(); } };
    $('fp-bg-grid').onclick = (e) => { const b = e.target.closest('[data-fpbg]'); if (b) { NexoryStore.patch({ fpBgMode: b.dataset.fpbg }); applyAppearance(); } };
    $('sw-visualizer').onclick = () => {
      const next = !(NexoryStore.get().fpVisualizer !== false);
      const curPlace = NexoryStore.get().visPlacement || 'off';
      NexoryStore.patch({
        fpVisualizer: next,
        visPlacement: next ? (curPlace === 'off' ? 'strip' : curPlace) : 'off',
      });
      applyAppearance();
    };
    $('seek-styles-grid').onclick = (e) => { const c = e.target.closest('[data-seekstyle]'); if (c) { NexoryStore.patch({ seekStyle: c.dataset.seekstyle }); applyAppearance(); toast('Стиль ползунка обновлён'); } };
    $('mini-preset-grid').onclick = (e) => {
      const c = e.target.closest('[data-mpreset]');
      if (!c) return;
      const preset = MINI_PRESETS[c.dataset.mpreset];
      if (!preset) return;
      NexoryStore.patch(preset);
      applyAppearance();
      toast('Пресет мини-плеера применён');
    };
    $('mini-bg-grid').onclick = (e) => { const b = e.target.closest('[data-mbg]'); if (b) { NexoryStore.patch({ miniBg: b.dataset.mbg, miniPreset: 'custom' }); applyAppearance(); } };
    $('mini-prog-grid').onclick = (e) => {
      const b = e.target.closest('[data-mprog]');
      if (!b) return;
      const cfg = NexoryStore.get();
      const m = b.dataset.mprog;
      if (m === 'line') NexoryStore.patch({ miniProgressLine: !(cfg.miniProgressLine !== false), miniPreset: 'custom' });
      else if (m === 'bg') NexoryStore.patch({ miniProgressBg: !cfg.miniProgressBg, miniPreset: 'custom' });
      else if (m === 'ring') NexoryStore.patch({ miniProgressRing: !cfg.miniProgressRing, miniPreset: 'custom' });
      applyAppearance();
    };
    $('mini-cover-grid').onclick = (e) => { const b = e.target.closest('[data-mcov]'); if (b) { NexoryStore.patch({ miniCoverShape: b.dataset.mcov, miniPreset: 'custom' }); applyAppearance(); } };
    $('mini-border-grid').onclick = (e) => { const b = e.target.closest('[data-mbord]'); if (b) { NexoryStore.patch({ miniBorderShape: b.dataset.mbord, miniPreset: 'custom' }); applyAppearance(); } };
    $('mini-style-grid').onclick = (e) => { const b = e.target.closest('[data-mstyle]'); if (b) { NexoryStore.patch({ miniStyle: b.dataset.mstyle }); applyAppearance(); } };

    // Overlay settings (#sw-overlay & #range-ov-opacity; mode/9-pos/size/border/follow handled by NexorySettingsUI)
    const applyOv = async (patch) => {
      const cur = NexoryStore.get().overlay || { enabled: false, mode: 'disabled', position: 'bottom-right', opacity: 0.88, size: 1.0, border: 'default', follow: false };
      const ov = { ...cur, ...patch };
      if ('enabled' in patch) {
        ov.mode = patch.enabled ? (cur.mode && cur.mode !== 'disabled' ? cur.mode : 'card') : 'disabled';
      }
      NexoryStore.patch({ overlay: ov });
      syncSettingsControls();
      const updatedCfg = NexoryStore.get();
      if (!isOverlayAllowed(updatedCfg)) {
        await NexoryDesktop.setOverlay({ enabled: false, mode: 'disabled' }).catch(() => {});
        if (ov.enabled) toast('Оверлей скрыт активным режимом «Для игр»');
        return;
      }
      await NexoryDesktop.setOverlay(ov).catch(() => {});
      if (ov.enabled) {
        pushOverlay(true);
        setTimeout(() => pushOverlay(true), 180);
      }
    };
    let ovSliderTimer = 0;
    $('sw-overlay').onclick = () => applyOv({ enabled: !NexoryStore.get().overlay?.enabled });
    $('range-ov-opacity').oninput = (e) => {
      const val = Number(e.target.value) / 100;
      clearTimeout(ovSliderTimer);
      ovSliderTimer = setTimeout(() => applyOv({ opacity: val }), 60);
    };

    // Custom Wallpaper & CSS (wallpaperDim & customPresets handled by NexorySettingsUI)
    $('btn-pick-wallpaper').onclick = async () => {
      const p = await NexoryDesktop.pickCustomFile('Выбрать обои', ['png', 'jpg', 'jpeg', 'webp']).catch(() => null);
      if (!p) return;
      NexoryStore.patch({ wallpaperPath: p });
      applyAppearance(); toast('Обои применены');
    };
    $('btn-clear-wallpaper').onclick = () => { NexoryStore.patch({ wallpaperPath: '', wallpaperDim: 0 }); applyAppearance(); toast('Обои сброшены'); };
    $('range-wp-blur').oninput = (e) => { NexoryStore.patch({ wallpaperBlur: Number(e.target.value) }); applyAppearance(); };
    $('range-wp-opacity').oninput = (e) => { NexoryStore.patch({ wallpaperOpacity: Number(e.target.value) }); applyAppearance(); };
    $('btn-apply-css').onclick = () => { NexoryStore.patch({ customCss: $('inp-custom-css').value }); applyAppearance(); toast('Пользовательский CSS применён'); };
    $('btn-clear-css').onclick = () => { $('inp-custom-css').value = ''; NexoryStore.patch({ customCss: '' }); applyAppearance(); toast('CSS очищен'); };

    $('btn-reset-settings').onclick = () => {
      NexoryStore.patch({
        themeGroup: 'amoled', themeMode: 'dark', adaptcover: false, font: 'Unbounded + Inter', customFontPath: '',
        fontSize: 15, fontWeight: 'auto', rounding: 'medium', tabsPosition: 'left',
        tabsStyle: 'default', adaptiveTabs: false, autohide: false, windowButtons: 'auto', scaleWindowed: 100,
        wallpaperPath: '', wallpaperDim: 0, customCss: '',
      });
      applyAppearance(); toast('Оформление сброшено');
    };

    // Modals close
    qsa('[data-close-modal]').forEach((b) => { b.onclick = () => closeModal(b.dataset.closeModal); });
    qsa('.modal-backdrop').forEach((m) => { m.addEventListener('click', (e) => { if (e.target === m) m.classList.remove('open'); }); });

    // Global Tauri media keys, tray actions, overlay actions & OS media session
    NexoryDesktop.onMediaKey((key) => executeActionById(key));

    NexoryDesktop.onTrayAction?.((act) => {
      if (act === 'prev') prevTrack();
      else if (act === 'next') nextTrack(false);
      else if (act === 'toggle') togglePlayPause();
    });

    NexoryDesktop.onOverlayRequestSync?.(() => pushOverlay(true));
    NexoryDesktop.onOverlayAction?.((payload) => {
      if (!payload || !payload.action) return;
      const { action, value } = payload;
      if (action === 'ready') pushOverlay(true);
      else if (action === 'toggle') togglePlayPause();
      else if (action === 'next') nextTrack(false);
      else if (action === 'prev') prevTrack();
      else if (action === 'cycle-repeat') cycleRepeat();
      else if (action === 'toggle-shuffle') toggleShuffle();
      else if (action === 'seek' && value != null) {
        const a = activeAudio();
        if (a && Number.isFinite(a.duration) && a.duration > 0) {
          const ratio = Number(value) > 1 ? Number(value) / 100 : Number(value);
          seekToSeconds(Math.max(0, Math.min(1, ratio)) * a.duration);
        }
      } else if (action === 'volume' && value != null) {
        setVolumeLevel(value);
      }
    });

    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.setActionHandler('play', () => activeAudio().play().catch(() => {}));
        navigator.mediaSession.setActionHandler('pause', () => activeAudio().pause());
        navigator.mediaSession.setActionHandler('nexttrack', () => nextTrack(false));
        navigator.mediaSession.setActionHandler('previoustrack', () => prevTrack());
      } catch {}
    }

    // In-app keyboard shortcuts (dispatches all 21 configured keybinds, ignoring inputs & recording mode)
    window.addEventListener('keydown', (e) => {
      if (document.querySelector('.hotkey-btn.recording')) return;

      const tag = document.activeElement?.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable;

      if (e.key === 'Escape') {
        const hadOverlay = $('top-search-panel')?.classList.contains('open')
          || $('settings-overlay')?.classList.contains('open')
          || Boolean(document.querySelector('.modal-backdrop.open'))
          || st.fpOpen;
        closeTopSearch();
        closeSettingsOverlay();
        qsa('.modal-backdrop.open').forEach((m) => m.classList.remove('open'));
        $('ctx-menu').classList.remove('open');
        $('lyrics-ctx-popover')?.classList.remove('open');
        $('dock-vol-popover')?.classList.remove('open');
        closeFullPlayer();
        if (!hadOverlay && st.view === 'artist') {
          window.NexoryArtistUI?.goBack?.();
        }
        return;
      }

      if (typing) return;

      const pressed = eventToNormalizedCombo(e);
      if (pressed) {
        const hotkeys = NexoryStore.get().hotkeys || {};
        const defs = window.NexorySettingsUI?.KEYBIND_DEFS || [];
        const matched = defs.find((d) => {
          const bound = hotkeys[d.id];
          return bound && normalizeComboStr(bound) === pressed;
        });
        if (matched) {
          e.preventDefault();
          executeActionById(matched.id);
          return;
        }
      }

      if (e.code === 'Space') { e.preventDefault(); togglePlayPause(); }
      else if (e.key === 'ArrowRight') seekRelative(5);
      else if (e.key === 'ArrowLeft') seekRelative(-5);
      else if (e.key.toLowerCase() === 'f') st.fpOpen ? closeFullPlayer() : openFullPlayer(null);
    });
  }

  // ===== STARTUP RESTORATION =====
  async function restoreStartupSession() {
    const cfg = NexoryStore.get();
    const mode = cfg.startupMode || 'disabled';
    if (mode === 'disabled') return;
    const sess = cfg.lastSession;
    if (!sess || !Array.isArray(sess.queue) || !sess.queue.length) return;

    const idx = Math.max(0, Math.min(Number(sess.queueIdx) || 0, sess.queue.length - 1));
    if (mode === 'track') {
      const t = sess.queue[idx];
      if (!t) return;
      st.queue = [{ ...t }];
      st.queueIdx = 0;
      st.queueContext = 'Последний трек';
      st.isWaveQueue = false;
      await loadCurrentTrack(false, false, null);
      renderMainPlayerQueue();
    } else if (mode === 'queue') {
      st.queue = sess.queue.map((t) => ({ ...t }));
      st.queueIdx = idx;
      st.queueContext = sess.queueContext || 'Очередь воспроизведения';
      st.isWaveQueue = Boolean(sess.isWaveQueue);
      await loadCurrentTrack(false, false, Number(sess.cur) || 0);
      renderMainPlayerQueue();
    }
  }

  // ===== BOOT =====
  async function init() {
    await NexoryStore.init();
    await NexoryStore.refreshLocalData();
    const cfg = NexoryStore.get();

    st.gpuAccelDisabledBoot = Boolean(await NexoryDesktop.getGpuAccelState?.().catch(() => false));
    AudioFX.setDucking(Boolean(cfg.ducking ?? AudioFX.getState().ducking));
    NexoryDesktop.setTrayBehavior(cfg.minimizeToTray !== false).catch(() => {});
    if (cfg.hotkeys) {
      NexoryDesktop.setGlobalHotkeys(filterGlobalHotkeys(cfg.hotkeys)).catch(() => {});
    }
    if (isOverlayAllowed(cfg)) {
      NexoryDesktop.setOverlay(cfg.overlay).catch(() => {});
    } else {
      NexoryDesktop.setOverlay({ enabled: false, mode: 'disabled' }).catch(() => {});
    }

    initModules();
    await applyAppearance();
    updateHeroGreeting();
    updateFxSummary();

    st.waveEngine = DotifyWaveEngine.mount(
      $('wave-canvas'),
      $('wave-glow-canvas'),
      () => !activeAudio().paused,
      () => {
        const c = NexoryStore.get();
        const m = getOptMode(c);
        const paused = isAppRenderPaused(c) || st.view !== 'home' || st.fpOpen;
        return {
          paused,
          fps: m === 'none' ? 60 : 30,
          staticOnly: m === 'gaming',
        };
      }
    );
    st.waveEngine.setMood(cfg.waveMood || 'default');

    initLottieDucks();
    bindEvents();
    setupDeviceUnplugListener();
    await restoreStartupSession();
    renderHomeSections();
    renderMainPlayerQueue();
    syncPlayIcons();
    syncModeButtons();
    applyOptimizationMode();
    wakeAnimLoop();
    prefetchHomeData();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
