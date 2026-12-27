(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const qsa = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const FALLBACK_ART = 'assets/images/nexory-icon.png';
  const FONTS = [
    { id: 'MedeoSans', label: 'Medeo Sans' },
    { id: 'MedeoMono', label: 'Medeo Mono' },
    { id: 'MedeoPixel', label: 'Medeo Pixel' },
    { id: 'Inter Variable', label: 'Inter' },
    { id: 'Caveat', label: 'Caveat' },
    { id: 'Lobster', label: 'Lobster' },
    { id: 'Amatic SC', label: 'Amatic SC' },
    { id: 'Russo One', label: 'Russo One' },
    { id: 'Press Start 2P', label: 'Pixel 2P' },
    { id: 'Pacifico', label: 'Pacifico' },
  ];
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
  const SETTINGS_TITLES = {
    general: 'Общее',
    audio: 'Аудио',
    storage: 'Хранилище',
    integrations: 'Интеграции',
    proxy: 'Прокси',
    keybinds: 'Клавиши',
    about: 'О приложении',
    look: 'Вид',
    player: 'Плеер',
    miniplayer: 'Мини плеер',
    overlay: 'Оверлей',
    custom: 'Кастом',
  };

  const deckA = $('audio');
  const deckB = $('audio-b');
  const activeAudio = () => AudioFX.getActiveDeck() || deckA;

  const st = {
    view: 'home',
    searchSource: 'yandex',
    searchData: { tracks: [], albums: [], artists: [] },
    libTab: 'all',
    libSort: 'newest',
    libFilterText: '',
    libFilterSrc: 'all',
    detail: null, // { type: 'favorites'|'offline'|'playlist'|'album'|'artist', id, title, sub, cover, tracks }
    queue: [],
    queueIdx: -1,
    queueContext: 'Очередь воспроизведения',
    isWaveQueue: false,
    repeat: 'off',
    shuffle: false,
    waveTracks: [],
    fpOpen: false,
    lyricsOpen: false,
    lyricsCache: new Map(),
    activeLyrics: null,
    activeLyricIdx: -1,
    activeLyricText: '',
    pendingAddTrack: null,
    plModalMode: null,
    waveEngine: null,
    seekScrubbing: false,
    seekBarsCache: new Map(),
    toastTimer: null,
    lastVolume: 0.9,
    crossfadeTriggered: false,
    recordingHotkey: null,
    dragQueueIdx: -1,
    lastOverlayPush: 0,
    lastDiscordKey: '',
    winFocused: true,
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

  // ===== APPEARANCE, THEMES, FONTS, TABS, WALLPAPER, CUSTOM CSS =====
  async function applyAppearance() {
    const cfg = NexoryStore.get();
    const groups = window.DOTIFY_THEME_GROUPS || [];
    const themes = window.DOTIFY_THEMES || [];
    const group = groups.find((g) => g.id === cfg.themeGroup) || groups[1] || groups[0];
    const themeId = group ? (cfg.themeMode === 'light' ? group.lightThemeId : group.darkThemeId) : 'amoled';
    const theme = themes.find((t) => t.id === themeId) || themes[0];

    const root = document.documentElement;
    root.classList.toggle('light', cfg.themeMode === 'light');
    root.classList.toggle('amoled', themeId === 'amoled');
    root.setAttribute('data-rounding', cfg.rounding || 'medium');
    root.setAttribute('data-tabs-pos', cfg.tabsPosition || 'left');
    root.setAttribute('data-tabs-style', cfg.tabsStyle || 'compact');
    root.setAttribute('data-win-buttons', cfg.windowButtons || 'auto');
    root.setAttribute('data-mini-style', cfg.miniStyle || 'capsule');
    root.setAttribute('data-show-platforms', String(cfg.showPlatforms !== false));

    if (theme?.colors) {
      for (const [k, v] of Object.entries(theme.colors)) root.style.setProperty(k, v);
      root.style.setProperty('--glass-saturate', theme.glass?.saturate ? `${theme.glass.saturate}%` : '150%');
    }

    // Custom uploaded font
    if (cfg.customFontPath) {
      const fUrl = await NexoryDesktop.getAssetUrl(cfg.customFontPath).catch(() => '');
      $('custom-font-slot').textContent = fUrl
        ? `@font-face { font-family: 'NexoryCustomFont'; src: url('${fUrl}'); font-display: swap; }`
        : '';
      $('btn-remove-font').classList.remove('hidden');
    } else {
      $('custom-font-slot').textContent = '';
      $('btn-remove-font').classList.add('hidden');
    }

    const activeFont = cfg.font === 'NexoryCustomFont' && cfg.customFontPath ? 'NexoryCustomFont' : (cfg.font || 'MedeoSans');
    root.style.setProperty('--font-family', `'${activeFont}'`);
    root.style.setProperty('--font-weight-base', cfg.fontWeight === 'auto' ? '400' : String(cfg.fontWeight || '400'));
    root.style.setProperty('--ui-font-size', `${cfg.fontSize || 15}px`);
    root.style.setProperty('--shell-blur', `${cfg.glassBlur ?? 22}px`);
    root.style.setProperty('--shell-alpha', String((cfg.glassOpacity ?? 82) / 100));

    // UI Scale
    const scalePct = Number(cfg.scaleWindowed) || 100;
    document.body.style.zoom = scalePct === 100 ? '' : `${scalePct}%`;

    // Custom Wallpaper
    const wpLayer = $('wallpaper-layer');
    if (cfg.wallpaperPath) {
      const wUrl = await NexoryDesktop.getAssetUrl(cfg.wallpaperPath).catch(() => '');
      if (wUrl) {
        wpLayer.style.backgroundImage = `url("${wUrl}")`;
        wpLayer.style.setProperty('--wp-blur', `${cfg.wallpaperBlur ?? 12}px`);
        wpLayer.style.setProperty('--wp-opacity', String((cfg.wallpaperOpacity ?? 32) / 100));
        wpLayer.classList.add('active');
      }
    } else {
      wpLayer.classList.remove('active');
      wpLayer.style.backgroundImage = '';
    }

    // Custom CSS
    $('custom-css-slot').textContent = cfg.customCss || '';

    // Full-player cover mode
    $('full-player').setAttribute('data-fp-mode', cfg.fpMode || 'standard');
    const modeObj = FP_MODES.find((m) => m.id === (cfg.fpMode || 'standard')) || FP_MODES[0];
    $('btn-fp-mode').textContent = modeObj.label;

    // Window buttons preview inside Settings
    const wfDots = $('wf-win-dots');
    if (wfDots) {
      wfDots.innerHTML = cfg.windowButtons === 'macos'
        ? `<span class="wf-dot" style="background:#ff5f57"></span><span class="wf-dot" style="background:#febc2e"></span><span class="wf-dot" style="background:#28c840"></span>`
        : `<span style="font-size:11px;opacity:.6">—</span><span style="font-size:11px;opacity:.6">□</span><span style="font-size:11px;opacity:.6">×</span>`;
    }

    renderThemeCards();
    renderFontsAndSeekStyles();
    syncSettingsControls();
  }

  function renderThemeCards() {
    const cfg = NexoryStore.get();
    const groups = window.DOTIFY_THEME_GROUPS || [];
    const themes = window.DOTIFY_THEMES || [];
    const grid = $('themes-grid');
    if (!grid) return;
    grid.innerHTML = groups.map((g) => {
      const tid = cfg.themeMode === 'light' ? g.lightThemeId : g.darkThemeId;
      const th = themes.find((t) => t.id === tid) || {};
      const c = th.colors || {};
      const bg = `hsl(${c['--background'] || '0 0% 0%'})`;
      const card = `hsl(${c['--card'] || '0 0% 7%'})`;
      const pri = `hsl(${c['--primary'] || '0 0% 100%'})`;
      const fg = `hsl(${c['--foreground'] || '0 0% 98%'})`;
      return `
        <button class="theme-card ${cfg.themeGroup === g.id ? 'active' : ''}" data-tgroup="${g.id}">
          <div class="theme-swatch" style="background:${bg}">
            <div class="theme-swatch-row">
              <span class="theme-swatch-dot" style="background:${pri}"></span>
              <span class="theme-swatch-bar" style="background:${fg}"></span>
            </div>
            <div class="theme-swatch-row">
              <span class="theme-swatch-bar" style="background:${card};opacity:1;height:8px;border-radius:4px"></span>
            </div>
          </div>
          <div class="theme-card-name">${escHtml(g.name)}</div>
        </button>`;
    }).join('');
  }

  function renderFontsAndSeekStyles() {
    const cfg = NexoryStore.get();
    const allFonts = cfg.customFontPath
      ? [{ id: 'NexoryCustomFont', label: cfg.customFontName || 'Свой шрифт' }, ...FONTS]
      : FONTS;
    $('fonts-grid').innerHTML = allFonts.map((f) => `
      <button class="seg-btn ${cfg.font === f.id ? 'active' : ''}" data-font="${f.id}" style="font-family:'${f.id}',sans-serif">
        ${escHtml(f.label)}
      </button>`).join('');

    $('seek-styles-grid').innerHTML = SEEK_STYLES.map((s) => `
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

    qsa('#theme-mode-bar .theme-mode-btn').forEach((b) => b.classList.toggle('active', b.dataset.tmode === cfg.themeMode));
    qsa('#rounding-grid .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.round === cfg.rounding));
    qsa('#font-weight-grid .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.fw === String(cfg.fontWeight)));
    qsa('#win-buttons-grid .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.wbtn === cfg.windowButtons));
    qsa('#scale-win-grid .seg-btn').forEach((b) => b.classList.toggle('active', Number(b.dataset.scale) === Number(cfg.scaleWindowed)));
    qsa('#tabs-pos-grid .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.tpos === cfg.tabsPosition));
    qsa('#tabs-style-grid .tab-style-card').forEach((b) => b.classList.toggle('active', b.dataset.tstyle === cfg.tabsStyle));
    qsa('#search-mode-grid .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.smode === cfg.searchMode));
    qsa('#fp-mode-grid .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.fpmode === cfg.fpMode));
    qsa('#mini-style-grid .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.mstyle === cfg.miniStyle));
    qsa('#api-mode-grid .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.apimode === cfg.apiMode));
    qsa('#set-lang-grid .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.lang === cfg.language));
    qsa('#set-addpos-grid .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.addpos === cfg.playlistAddPosition));
    qsa('#set-saver-grid .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.saver === cfg.resourceSaver));
    qsa('#overlay-pos-grid .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.ovpos === (cfg.overlay?.position || 'top-right')));

    $('sw-tray').classList.toggle('on', cfg.minimizeToTray !== false);
    $('sw-platforms').classList.toggle('on', cfg.showPlatforms !== false);
    $('sw-visualizer').classList.toggle('on', cfg.fpVisualizer !== false);
    $('sw-crossfade').classList.toggle('on', Boolean(fx.crossfade));
    $('sw-normalization').classList.toggle('on', Boolean(fx.normalization));
    $('sw-discord').classList.toggle('on', Boolean(cfg.discordEnabled));
    $('sw-overlay').classList.toggle('on', Boolean(cfg.overlay?.enabled));

    const bindRange = (id, fillId, valId, val, suffix) => {
      const el = $(id);
      if (!el) return;
      el.value = val;
      if ($(valId)) $(valId).textContent = `${val}${suffix}`;
      setSliderFill(el, $(fillId));
    };
    bindRange('range-font-size', 'fill-font-size', 'val-font-size', cfg.fontSize || 15, 'px');
    bindRange('range-glass-blur', 'fill-glass-blur', 'val-glass-blur', cfg.glassBlur ?? 22, 'px');
    bindRange('range-glass-opacity', 'fill-glass-opacity', 'val-glass-opacity', cfg.glassOpacity ?? 82, '%');
    bindRange('range-crossfade-sec', 'fill-crossfade-sec', 'val-crossfade-sec', fx.crossfadeSec || 4, ' с');
    bindRange('range-ov-opacity', 'fill-ov-opacity', 'val-ov-opacity', Math.round((cfg.overlay?.opacity ?? 0.88) * 100), '%');
    bindRange('range-wp-blur', 'fill-wp-blur', 'val-wp-blur', cfg.wallpaperBlur ?? 12, 'px');
    bindRange('range-wp-opacity', 'fill-wp-opacity', 'val-wp-opacity', cfg.wallpaperOpacity ?? 32, '%');

    // Hotkey labels
    const hk = cfg.hotkeys || {};
    $('hk-toggle').textContent = hk.toggle || 'MediaPlayPause';
    $('hk-next').textContent = hk.next || 'MediaTrackNext';
    $('hk-prev').textContent = hk.prev || 'MediaTrackPrevious';

    // Integration badges
    const setBadge = (id, ok, text) => {
      const el = $(id);
      if (!el) return;
      el.classList.toggle('ok', Boolean(ok));
      el.textContent = text;
    };
    setBadge('ym-status-pill', Boolean(cfg.yandexToken), cfg.yandexToken ? (cfg.yandexUser || 'Подключено') : 'Не подключено');
    setBadge('vk-status-pill', Boolean(cfg.vkToken), cfg.vkToken ? (cfg.vkUser || 'Подключено') : 'Не подключено');
    setBadge('sc-status-pill', Boolean(cfg.scClientId), cfg.scClientId ? 'Подключено' : 'Не подключено');
  }

  // ===== GREETING & WAVE =====
  function updateHeroGreeting() {
    const h = new Date().getHours();
    const moodId = NexoryStore.get().waveMood || 'default';
    const mood = (DotifyWaveEngine.MOODS || []).find((m) => m.id === moodId) || { label: 'Мой вкус' };
    let line1 = 'Музыкальный поток', line2 = 'для тебя';
    if (h >= 0 && h < 6) { line1 = 'Тихие песни'; line2 = 'для ночи'; }
    else if (h < 12) { line1 = 'Утренний ритм'; line2 = 'для старта'; }
    else if (h < 18) { line1 = 'Твой саундтрек'; line2 = 'на день'; }
    else { line1 = 'Вечерние треки'; line2 = 'после дел'; }
    $('hero-greeting').innerHTML = `${line1}<br /><span class="muted-word">${line2}</span>`;
    $('hero-mood-sub').textContent = `${mood.label} ›`;
  }

  function renderMoodModal() {
    const active = NexoryStore.get().waveMood || 'default';
    $('wave-mood-grid').innerHTML = DotifyWaveEngine.MOODS.map((m) => `
      <button class="mood-btn ${m.id === active ? 'active' : ''}" data-mood="${m.id}">
        <span class="mood-dot" style="background:${m.tint}"></span>
        <span>${escHtml(m.label)}</span>
      </button>`).join('');
  }

  async function startMyWave(forceNew = false) {
    if (!forceNew && st.isWaveQueue && currentTrack()) { togglePlayPause(); return; }
    if (st.waveEngine) st.waveEngine.setScattered(true);
    $('wave-play-label').textContent = 'Загрузка...';
    try {
      const tracks = await NexoryApi.waveFetch();
      if (!tracks.length) throw new Error('Волна не вернула треки');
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

  async function prefetchHomeWave() {
    if (!NexoryStore.get().yandexToken) return;
    try {
      const tracks = await NexoryApi.waveFetch();
      if (tracks.length) { st.waveTracks = tracks; renderHomeSections(); }
    } catch {}
  }

  // ===== VIEWS & NAVIGATION =====
  function switchView(name) {
    st.view = name;
    qsa('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${name}`));
    qsa('.rail-btn[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === name));
    $('rail-home-ico').className = name === 'home' ? 'ico ico-home-bold' : 'ico ico-home';
    if (name === 'home') renderHomeSections();
    if (name === 'player') renderMainPlayerQueue();
    if (name === 'library') renderLibrary();
    if (name === 'search') {
      $('win-search-empty').classList.toggle('hidden', st.searchData.tracks.length > 0);
      setTimeout(() => $('win-search-input')?.focus(), 40);
    }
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
              <div class="recent-artist">${escHtml(t.artist)}</div>
            </div>
            <div class="recent-right">${right}</div>
          </div>`;
      }).join('');
    }

    const pool = st.waveTracks.length ? st.waveTracks : (cfg.localTracks.length ? cfg.localTracks : (cfg.likes.length ? cfg.likes : cfg.recent));
    const first = pool.slice(0, 14);
    $('sec-releases').classList.toggle('hidden', !first.length);
    if (first.length) $('home-releases-row').innerHTML = first.map((t, i) => coverCardHtml(t, 'rel', i)).join('');

    const second = pool.length > 10 ? pool.slice(8, 22) : (cfg.likes || []).slice(0, 14);
    $('sec-similar').classList.toggle('hidden', !second.length);
    if (second.length) {
      const artists = [];
      for (const t of (cfg.recent || []).concat(second)) {
        const a = (t.artist || '').split(',')[0].trim();
        if (a && a !== '—' && !artists.some((x) => x.name === a)) artists.push({ name: a, cover: t.cover });
        if (artists.length >= 2) break;
      }
      $('similar-artists-label').innerHTML = artists
        .map((a) => `${a.cover ? `<img src="${escHtml(a.cover)}" alt="" />` : ''}<span>${escHtml(a.name)}</span>`)
        .join('<span style="opacity:.4">,</span>');
      $('home-similar-row').innerHTML = second.map((t, i) => coverCardHtml(t, 'sim', i)).join('');
    }
  }

  function coverCardHtml(t, group, idx) {
    return `
      <div class="cover-card" data-card-group="${group}" data-card-idx="${idx}">
        <div class="cover-art-box">
          ${coverHtml(t.cover)}
          <div class="cover-play-badge"><span class="ico ico-sm ico-play"></span></div>
        </div>
        <div class="cover-title">${escHtml(t.title)}</div>
        <div class="cover-artist">${escHtml(t.artist)}</div>
      </div>`;
  }

  // ===== 1:1 MAIN PLAYER & DRAGGABLE QUEUE (▶) =====
  function renderMainPlayerQueue() {
    $('np-context-chip').textContent = st.queueContext || 'Очередь воспроизведения';
    $('np-queue-count').textContent = String(st.queue.length);
    const list = $('np-queue-list');
    if (!st.queue.length) {
      list.innerHTML = `<div style="padding:36px 12px;text-align:center;color:var(--text-tertiary);font-size:13px">Очередь пуста — включи трек, локальный файл или Мою волну</div>`;
      return;
    }
    const playing = !activeAudio().paused;
    list.innerHTML = st.queue.map((t, i) => {
      const active = i === st.queueIdx;
      const liked = isLiked(t);
      return `
        <div class="track-row ${active ? 'playing' : ''}" draggable="true" data-q-idx="${i}">
          <div class="track-row-cover">${coverHtml(t.cover)}</div>
          <div class="track-row-info">
            <div class="track-row-title">${escHtml(t.title)}</div>
            <div class="track-row-artist">${escHtml(t.artist)}</div>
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

  // ===== 1:1 FLOATING TOP SEARCH & WINDOW SEARCH =====
  function openSearch() {
    if (NexoryStore.get().searchMode === 'window') {
      switchView('search');
      return;
    }
    $('top-search-backdrop').classList.add('open');
    $('top-search-panel').classList.add('open');
    syncSearchSourceButtons();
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

  async function runSearch(rawQ) {
    const q = String(rawQ || '').trim();
    $('btn-top-search-clear').classList.toggle('hidden', !q);
    const target = NexoryStore.get().searchMode === 'window' && st.view === 'search'
      ? $('win-search-results')
      : $('top-search-results');

    if (!q) {
      st.searchData = { tracks: [], albums: [], artists: [] };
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
      const res = await NexoryApi.search(q, st.searchSource);
      st.searchData = res;
      renderSearchResultsInto(target, q);
    } catch (e) {
      target.innerHTML = `<div style="padding:18px;text-align:center;color:#f87171;font-size:13px">${escHtml(e.message || 'Ошибка поиска')}</div>`;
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
    const { tracks, albums, artists } = st.searchData;
    if (!tracks.length && !albums.length && !artists.length) {
      container.innerHTML = `<div style="padding:22px;text-align:center;color:var(--text-tertiary);font-size:13px">Ничего не найдено</div>`;
      return;
    }

    let html = '';
    if (artists.length) {
      html += `<div class="search-group-title">Исполнители</div><div class="search-mini-cards">${artists.map((a, i) => `
        <button class="search-mini-card artist" data-sartist="${i}">
          ${a.cover ? `<img src="${escHtml(a.cover)}" alt="" />` : `<img src="${FALLBACK_ART}" alt="" />`}
          <div class="smc-t">${escHtml(a.name)}</div>
        </button>`).join('')}</div>`;
    }
    if (albums.length) {
      html += `<div class="search-group-title">Альбомы</div><div class="search-mini-cards">${albums.map((a, i) => `
        <button class="search-mini-card" data-salbum="${i}">
          ${a.cover ? `<img src="${escHtml(a.cover)}" alt="" />` : `<img src="${FALLBACK_ART}" alt="" />`}
          <div class="smc-t">${escHtml(a.title)}</div>
          <div class="smc-s">${escHtml(a.artist)}</div>
        </button>`).join('')}</div>`;
    }
    if (tracks.length) {
      html += `<div class="search-group-title">Треки</div><div class="track-list">${tracks.map((t, i) => trackRowHtml(t, 'search', i)).join('')}</div>`;
    }
    container.innerHTML = html;
  }

  function trackRowHtml(t, listType, idx, extraDel = false) {
    const isCur = trackKey(t) === trackKey(currentTrack());
    const playing = !activeAudio().paused;
    const liked = isLiked(t);
    return `
      <div class="track-row ${isCur ? 'playing' : ''}" data-list-type="${listType}" data-idx="${idx}">
        <div class="track-row-cover">${coverHtml(t.cover)}</div>
        <div class="track-row-info">
          <div class="track-row-title">${escHtml(t.title)}</div>
          <div class="track-row-artist">${escHtml(t.artist)}${t.album ? ` · ${escHtml(t.album)}` : ''}</div>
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

  // ===== 1:1 UNIFIED LIBRARY (ALL / PLAYLISTS / ALBUMS / ARTISTS + BUILT-IN FAVORITES & OFFLINE) =====
  function renderLibrary() {
    if (st.detail) { renderLibraryDetail(); return; }
    $('lib-root-pane').classList.remove('hidden');
    $('lib-detail-pane').classList.add('hidden');

    qsa('#lib-inline-tabs .lib-inline-tab').forEach((b) => b.classList.toggle('active', b.dataset.ltab === st.libTab));
    qsa('#lib-filter-bar [data-lsrc]').forEach((b) => b.classList.toggle('active', b.dataset.lsrc === st.libFilterSrc));

    const cfg = NexoryStore.get();
    const q = st.libFilterText.trim().toLowerCase();
    const srcF = st.libFilterSrc;
    const matchText = (s) => !q || String(s || '').toLowerCase().includes(q);
    const matchTrack = (t) => matchText(`${t.title} ${t.artist} ${t.album}`) && (srcF === 'all' || t.source === srcF);

    const grid = $('lib-grid');
    const empty = $('lib-empty');
    let cards = [];

    if (st.libTab === 'all' || st.libTab === 'playlists') {
      const favTracks = (cfg.likes || []).filter(matchTrack);
      const offlineCount = (cfg.localTracks || []).filter(matchTrack).length + (cfg.cachedTracks || []).length;

      // Built-in Dotify monochrome cards ALWAYS shown first!
      if (matchText('Любимые')) {
        cards.push(`
          <div class="lib-card" data-open-builtin="favorites">
            <div class="lib-card-art"><span class="ico ico-xl ico-heart" style="color:hsl(var(--foreground))"></span></div>
            <div class="lib-card-title">Любимые</div>
            <div class="lib-card-sub">Лайкнутые треки</div>
            <div class="lib-card-count">${favTracks.length} треков</div>
          </div>`);
      }
      if (matchText('Скачанные локальное кэш')) {
        cards.push(`
          <div class="lib-card" data-open-builtin="offline">
            <div class="lib-card-art"><span class="ico ico-xl ico-download" style="color:hsl(var(--foreground)/.75)"></span></div>
            <div class="lib-card-title">Скачанные</div>
            <div class="lib-card-sub">Кеш и локальное</div>
            <div class="lib-card-count">${offlineCount} треков</div>
          </div>`);
      }

      let pls = [...(cfg.playlists || [])].filter((p) => matchText(p.name));
      if (st.libSort === 'alpha') pls.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ru'));
      else if (st.libSort === 'count') pls.sort((a, b) => (b.tracks?.length || 0) - (a.tracks?.length || 0));

      for (const pl of pls) {
        cards.push(`
          <div class="lib-card" data-open-pl="${escHtml(pl.id)}">
            ${libCollageHtml(pl.tracks)}
            <div class="lib-card-title">${escHtml(pl.name)}</div>
            <div class="lib-card-sub">Плейлист</div>
            <div class="lib-card-count">${(pl.tracks || []).length} треков</div>
          </div>`);
      }
    } else if (st.libTab === 'albums') {
      const albMap = new Map();
      for (const t of allKnownTracks().filter(matchTrack)) {
        const alb = (t.album || '').trim();
        if (!alb) continue;
        const k = `${alb.toLowerCase()}::${(t.artist || '').split(',')[0].trim().toLowerCase()}`;
        if (!albMap.has(k)) albMap.set(k, { title: alb, artist: t.artist, cover: t.cover, tracks: [] });
        const item = albMap.get(k);
        if (!item.cover && t.cover) item.cover = t.cover;
        item.tracks.push(t);
      }
      let albums = Array.from(albMap.values());
      if (st.libSort === 'alpha') albums.sort((a, b) => a.title.localeCompare(b.title, 'ru'));
      else if (st.libSort === 'count') albums.sort((a, b) => b.tracks.length - a.tracks.length);

      cards = albums.map((a, i) => `
        <div class="lib-card" data-open-album="${i}" data-alb-title="${escHtml(a.title)}" data-alb-artist="${escHtml(a.artist)}">
          <div class="lib-card-art">${coverHtml(a.cover)}</div>
          <div class="lib-card-title">${escHtml(a.title)}</div>
          <div class="lib-card-sub">${escHtml(a.artist)}</div>
          <div class="lib-card-count">${a.tracks.length} треков</div>
        </div>`);
    } else if (st.libTab === 'artists') {
      const artMap = new Map();
      for (const t of allKnownTracks().filter(matchTrack)) {
        const name = (t.artist || '').split(',')[0].trim();
        if (!name || name === '—') continue;
        const k = name.toLowerCase();
        if (!artMap.has(k)) artMap.set(k, { name, cover: t.cover, tracks: [] });
        const item = artMap.get(k);
        if (!item.cover && t.cover) item.cover = t.cover;
        item.tracks.push(t);
      }
      let artists = Array.from(artMap.values());
      if (st.libSort === 'alpha') artists.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
      else artists.sort((a, b) => b.tracks.length - a.tracks.length);

      cards = artists.map((a) => `
        <div class="lib-card" data-open-artist="${escHtml(a.name)}">
          <div class="lib-card-art artist-round">${coverHtml(a.cover)}</div>
          <div class="lib-card-title" style="text-align:center">${escHtml(a.name)}</div>
          <div class="lib-card-count" style="text-align:center">${a.tracks.length} треков</div>
        </div>`);
    }

    if (!cards.length) {
      grid.classList.add('hidden');
      empty.classList.remove('hidden');
      $('lib-empty-title').textContent = st.libTab === 'albums' ? 'Альбомов пока нет' : (st.libTab === 'artists' ? 'Исполнителей пока нет' : 'Пока пусто');
    } else {
      empty.classList.add('hidden');
      grid.classList.remove('hidden');
      grid.innerHTML = cards.join('');
    }
  }

  function libCollageHtml(tracks) {
    const covers = [];
    for (const t of tracks || []) {
      if (t.cover && !covers.includes(t.cover)) covers.push(t.cover);
      if (covers.length >= 4) break;
    }
    if (!covers.length) return `<div class="lib-card-art"><span class="ico ico-xl ico-library" style="opacity:.45"></span></div>`;
    if (covers.length < 4) return `<div class="lib-card-art"><img src="${escHtml(covers[0])}" loading="lazy" alt="" onerror="this.src='${FALLBACK_ART}'" /></div>`;
    return `<div class="lib-card-art collage">${covers.map((c) => `<img src="${escHtml(c)}" loading="lazy" alt="" onerror="this.src='${FALLBACK_ART}'" />`).join('')}</div>`;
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

  function renderLibraryDetail() {
    const d = st.detail;
    if (!d) return;
    $('lib-root-pane').classList.add('hidden');
    $('lib-detail-pane').classList.remove('hidden');

    // Refresh live data for dynamic detail views
    const cfg = NexoryStore.get();
    if (d.type === 'favorites') d.tracks = cfg.likes || [];
    else if (d.type === 'offline') d.tracks = openOfflineTracksList();
    else if (d.type === 'playlist') {
      const pl = (cfg.playlists || []).find((p) => p.id === d.id);
      if (!pl) { st.detail = null; renderLibrary(); return; }
      d.title = pl.name;
      d.tracks = pl.tracks || [];
    }

    $('detail-type').textContent = d.type === 'offline' ? 'Офлайн · Кеш и локальное' : (d.type === 'favorites' ? 'Коллекция' : (d.type === 'album' ? 'Альбом' : (d.type === 'artist' ? 'Исполнитель' : 'Плейлист')));
    $('detail-name').textContent = d.title;
    $('detail-sub').textContent = `${d.tracks.length} треков`;

    if (d.type === 'favorites') {
      $('detail-cover').innerHTML = `<span class="ico ico-xl ico-heart"></span>`;
    } else if (d.type === 'offline') {
      $('detail-cover').innerHTML = `<span class="ico ico-xl ico-download"></span>`;
    } else if (d.cover) {
      $('detail-cover').innerHTML = coverHtml(d.cover);
    } else {
      const firstCov = d.tracks.find((t) => t.cover)?.cover;
      $('detail-cover').innerHTML = coverHtml(firstCov);
    }

    $('offline-dropzone').classList.toggle('hidden', d.type !== 'offline');

    let actions = `
      <button class="btn-primary-pill" id="btn-det-play"><span class="ico ico-sm ico-play"></span>Слушать</button>
      <button class="btn-secondary" id="btn-det-shuffle"><span class="ico ico-sm ico-shuffle"></span>Вперемешку</button>`;
    if (d.type === 'playlist') {
      actions += `
        <button class="btn-secondary" id="btn-det-rename">Переименовать</button>
        <button class="btn-secondary btn-danger" id="btn-det-delete">Удалить</button>`;
    }
    $('detail-actions').innerHTML = actions;

    const canRemove = d.type === 'playlist' || d.type === 'offline';
    $('detail-tracks').innerHTML = d.tracks.length
      ? d.tracks.map((t, i) => trackRowHtml(t, 'detail', i, canRemove)).join('')
      : `<div style="padding:28px;text-align:center;color:var(--text-tertiary);font-size:13px">Здесь пока нет треков</div>`;
  }

  // ===== PLAYBACK ENGINE (CORS-SAFE 127.0.0.1 PROXY + REAL CROSSFADE + FX + DISCORD + OVERLAY) =====
  function playQueue(tracks, index = 0, isWave = false, contextLabel = null) {
    if (!tracks || !tracks.length) return;
    st.queue = tracks.map((t) => ({ ...t }));
    st.queueIdx = Math.max(0, Math.min(index, st.queue.length - 1));
    st.isWaveQueue = isWave;
    if (contextLabel) st.queueContext = contextLabel;
    else if (!isWave) st.queueContext = 'Очередь воспроизведения';
    loadCurrentTrack(true);
    if (st.view === 'player') renderMainPlayerQueue();
  }

  async function loadCurrentTrack(autoplay = true) {
    const track = currentTrack();
    if (!track) return;
    st.crossfadeTriggered = false;
    updateNowPlayingUI(track);
    recordRecent(track);
    if (st.lyricsOpen || NexoryStore.get().overlay?.enabled) loadLyricsForCurrent();

    try {
      AudioFX.attachDecks(deckA, deckB);
      AudioFX.resumeIfNeeded();
      const playableUrl = await NexoryApi.resolvePlayableUrl(track);
      if (trackKey(currentTrack()) !== trackKey(track)) return;
      await AudioFX.crossfadeTo(playableUrl, autoplay);
      syncDiscord(true);
      pushOverlay(true);
    } catch (e) {
      toast(e.message || 'Не удалось воспроизвести трек');
    } finally {
      syncPlayIcons();
      refreshActiveHighlights();
    }
  }

  function recordRecent(track) {
    const cfg = NexoryStore.get();
    const k = trackKey(track);
    const next = [track, ...(cfg.recent || []).filter((x) => trackKey(x) !== k)].slice(0, 40);
    NexoryStore.patch({ recent: next });
  }

  function updateNowPlayingUI(track) {
    const cover = track?.cover || FALLBACK_ART;
    const title = track?.title || 'Ничего не играет';
    const artist = track?.artist || '—';

    $('dock-cover-img').src = cover;
    $('dock-title').textContent = title;
    $('dock-artist').textContent = artist;

    $('np-cover-img').src = cover;
    $('np-artist-avatar').src = cover;
    $('np-title').textContent = title;
    $('np-artist').textContent = artist;

    $('fp-cover-img').src = cover;
    $('fp-artist-avatar').src = cover;
    $('fp-title').textContent = title;
    $('fp-artist').textContent = artist;
    $('fp-ambient-bg').style.backgroundImage = `url("${cover}")`;
    $('fp-large-bleed').style.backgroundImage = `url("${cover}")`;

    $('mini-cover-img').src = cover;
    $('mini-title').textContent = title;
    $('mini-artist').textContent = artist;

    syncLikeButtons();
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
    if (a.paused) a.play().catch(() => {});
    else a.pause();
  }

  async function nextTrack(fromEnded = false) {
    if (!st.queue.length) return;
    if (fromEnded && st.repeat === 'one') {
      const a = activeAudio();
      a.currentTime = 0;
      a.play().catch(() => {});
      return;
    }
    let nextIdx;
    if (st.shuffle && st.queue.length > 1) {
      do { nextIdx = Math.floor(Math.random() * st.queue.length); } while (nextIdx === st.queueIdx);
    } else {
      nextIdx = st.queueIdx + 1;
    }
    if (nextIdx >= st.queue.length) {
      if (st.isWaveQueue) {
        try {
          const more = await NexoryApi.waveFetch();
          if (more.length) {
            st.queue.push(...more);
            st.queueIdx = nextIdx;
            loadCurrentTrack(true);
            return;
          }
        } catch {}
      }
      if (st.repeat === 'all') nextIdx = 0;
      else return;
    }
    st.queueIdx = nextIdx;
    loadCurrentTrack(true);
  }

  function prevTrack() {
    if (!st.queue.length) return;
    const a = activeAudio();
    if (a.currentTime > 3) { a.currentTime = 0; return; }
    st.queueIdx = st.queueIdx > 0 ? st.queueIdx - 1 : (st.repeat === 'all' ? st.queue.length - 1 : 0);
    loadCurrentTrack(true);
  }

  function toggleLike(track) {
    if (!track) return;
    const cfg = NexoryStore.get();
    const k = trackKey(track);
    const exists = (cfg.likes || []).some((x) => trackKey(x) === k);
    const likes = exists ? cfg.likes.filter((x) => trackKey(x) !== k) : [track, ...(cfg.likes || [])];
    NexoryStore.patch({ likes });
    toast(exists ? 'Убрано из любимых' : 'Добавлено в любимые');
    syncLikeButtons();
    refreshActiveHighlights();
  }

  async function cacheTrackOffline(track) {
    if (!track || track.source === 'local') return toast('Локальный файл уже на компьютере');
    if (isCached(track)) return toast('Трек уже в офлайн-кэше');
    toast('Сохраняем в офлайн-кэш...');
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
      toast('Сохранено в «Скачанные»');
      if (st.view === 'library') renderLibrary();
    } catch (e) {
      toast(`Не удалось сохранить: ${e.message || e}`);
    }
  }

  function syncLikeButtons() {
    const liked = isLiked(currentTrack());
    for (const [btnId, icoId] of [['btn-dock-like', 'dock-like-ico'], ['np-btn-like', 'np-like-ico'], ['fp-btn-like', 'fp-like-ico']]) {
      $(btnId)?.classList.toggle('liked', liked);
      if ($(icoId)) $(icoId).className = `ico ico-sm ${liked ? 'ico-heart' : 'ico-heart-broken'}`;
    }
  }

  function syncPlayIcons() {
    const playing = !activeAudio().paused && !!currentTrack();
    const cls = playing ? 'ico-pause' : 'ico-play';
    $('dock-play-ico').className = `ico ${cls}`;
    $('np-play-ico').className = `ico ${cls}`;
    $('fp-play-ico').className = `ico ${cls}`;
    $('mini-play-ico').className = `ico ${cls}`;
    $('wave-play-ico').className = `ico ico-sm ${playing && st.isWaveQueue ? 'ico-pause' : 'ico-play'}`;
    $('wave-play-label').textContent = playing && st.isWaveQueue ? 'Пауза' : 'Слушать';
    $('full-player').classList.toggle('paused', !playing);
  }

  function syncModeButtons() {
    const rep = st.repeat !== 'off';
    for (const id of ['btn-repeat', 'np-btn-repeat', 'fp-btn-repeat']) $(id)?.classList.toggle('active', rep);
    for (const id of ['btn-shuffle', 'np-btn-shuffle', 'fp-btn-shuffle']) $(id)?.classList.toggle('active', st.shuffle);
  }

  function refreshActiveHighlights() {
    if (st.view === 'home') renderHomeSections();
    if (st.view === 'player') renderMainPlayerQueue();
    if (st.view === 'library') renderLibrary();
  }

  // ===== DISCORD RPC & DESKTOP OVERLAY BROADCAST =====
  async function syncDiscord(force = false) {
    const cfg = NexoryStore.get();
    const t = currentTrack();
    const a = activeAudio();
    const key = `${cfg.discordEnabled}:${cfg.discordClientId}:${trackKey(t)}:${!a.paused}`;
    if (!force && key === st.lastDiscordKey) return;
    st.lastDiscordKey = key;
    if (!cfg.discordEnabled) {
      $('discord-status-pill').textContent = 'Отключено';
      $('discord-status-pill').classList.remove('ok');
      NexoryDesktop.discordUpdate({ enabled: false }).catch(() => {});
      return;
    }
    if (!cfg.discordClientId) {
      $('discord-status-pill').textContent = 'Укажите App ID';
      return;
    }
    try {
      const res = await NexoryDesktop.discordUpdate({
        enabled: true,
        clientId: cfg.discordClientId,
        title: t?.title || '',
        artist: t?.artist || '',
        coverUrl: t?.cover || null,
        playing: !a.paused,
        elapsedSec: a.currentTime || 0,
        durationSec: a.duration || (t?.durationMs ? t.durationMs / 1000 : 0),
      });
      $('discord-status-pill').textContent = res === 'connected' ? 'Активно в Discord' : 'Готово';
      $('discord-status-pill').classList.toggle('ok', res === 'connected');
    } catch (e) {
      $('discord-status-pill').textContent = 'Discord не найден';
      $('discord-status-pill').classList.remove('ok');
    }
  }

  function pushOverlay(force = false) {
    const cfg = NexoryStore.get();
    if (!cfg.overlay?.enabled) return;
    const now = performance.now();
    if (!force && now - st.lastOverlayPush < 500) return;
    st.lastOverlayPush = now;
    const t = currentTrack();
    const a = activeAudio();
    const pct = a.duration ? (a.currentTime / a.duration) * 100 : 0;
    NexoryDesktop.overlayUpdate({
      title: t?.title || 'Nexory',
      artist: t?.artist || '',
      lyric: st.activeLyricText || '',
      cover: t?.cover || FALLBACK_ART,
      playing: !a.paused,
      progress: pct,
      opacity: cfg.overlay.opacity ?? 0.88,
    }).catch(() => {});
  }

  // ===== FULL-SCREEN PLAYER & PROGRESSIVE BLUR KARAOKE =====
  function openFullPlayer(withLyrics = null) {
    st.fpOpen = true;
    $('full-player').classList.add('open');
    if (withLyrics !== null) {
      st.lyricsOpen = withLyrics;
      $('full-player').classList.toggle('lyrics-on', st.lyricsOpen);
      $('btn-fp-lyrics').classList.toggle('active', st.lyricsOpen);
    }
    if (st.lyricsOpen) loadLyricsForCurrent();
  }

  function closeFullPlayer() {
    st.fpOpen = false;
    $('full-player').classList.remove('open');
  }

  async function loadLyricsForCurrent() {
    const track = currentTrack();
    const box = $('fp-lyrics-box');
    if (!track) { box.innerHTML = `<div class="lyrics-empty">Включи трек, чтобы увидеть текст</div>`; return; }
    const k = trackKey(track);
    if (st.lyricsCache.has(k)) { renderLyricsBox(st.lyricsCache.get(k)); return; }
    box.innerHTML = `<div class="lyrics-empty">Ищем текст песни...</div>`;
    const res = await NexoryApi.fetchLyrics(track);
    st.lyricsCache.set(k, res);
    if (trackKey(currentTrack()) === k) renderLyricsBox(res);
  }

  function formatLyricLineHtml(text) {
    // Style parenthesized backing vocals like Dotify Screenshot 1: "(they cut off)"
    return escHtml(text).replace(/(\([^)]+\))/g, '<span class="lyric-backing">$1</span>');
  }

  function renderLyricsBox(data) {
    st.activeLyrics = data;
    st.activeLyricIdx = -1;
    st.activeLyricText = '';
    const box = $('fp-lyrics-box');
    if (data?.synced?.length) {
      box.innerHTML = data.synced.map((l, i) => `
        <div class="lyric-line" data-lidx="${i}" data-ltime="${l.time}" data-dist="3">${formatLyricLineHtml(l.text)}</div>`).join('');
      syncLyricsHighlight();
    } else if (data?.plain) {
      box.innerHTML = `<div class="lyrics-plain">${escHtml(data.plain)}</div>`;
    } else {
      box.innerHTML = `<div class="lyrics-empty">Текст для этого трека не найден</div>`;
    }
  }

  function syncLyricsHighlight() {
    if (!st.activeLyrics?.synced?.length) return;
    const t = activeAudio().currentTime + 0.14;
    const lines = st.activeLyrics.synced;
    let idx = -1;
    for (let i = 0; i < lines.length; i++) {
      if (t >= lines[i].time) idx = i;
      else break;
    }
    if (idx === st.activeLyricIdx) return;
    st.activeLyricIdx = idx;
    st.activeLyricText = idx >= 0 ? lines[idx].text : '';
    pushOverlay(true);

    if (!st.fpOpen || !st.lyricsOpen) return;
    const nodes = qsa('.lyric-line', $('fp-lyrics-box'));
    nodes.forEach((n, i) => {
      const dist = idx < 0 ? 1 : Math.abs(i - idx);
      n.classList.toggle('active', i === idx);
      n.setAttribute('data-dist', String(Math.min(3, dist)));
    });
    if (idx >= 0 && nodes[idx]) {
      nodes[idx].scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  // ===== 7 SEEKBAR STYLES + LIVE FFT ANALYSER (DRAWN ON BOTH MAIN PLAYER & FULL PLAYER) =====
  function getWaveformSeed(key) {
    if (st.seekBarsCache.has(key)) return st.seekBarsCache.get(key);
    let h = 2166136261;
    for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
    const bars = [];
    for (let i = 0; i < 48; i++) {
      h = Math.imul(h ^ (h >>> 15), 2246822519);
      const r = ((h >>> 0) % 1000) / 1000;
      const env = Math.sin(((i + 0.5) / 48) * Math.PI);
      bars.push(0.22 + (0.28 + 0.5 * env) * r);
    }
    st.seekBarsCache.set(key, bars);
    return bars;
  }

  function drawSeekCanvas(canvas, now, lightOnDark) {
    if (!canvas) return;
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
    const cfg = NexoryStore.get();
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
      const seedBars = getWaveformSeed(trackKey(currentTrack()) || 'nexory');
      const liveFft = (style === 'live' && playing && cfg.fpVisualizer !== false) ? AudioFX.getFrequencyBars(seedBars.length) : null;
      const gap = w / seedBars.length;
      const bw = Math.max(2, gap * 0.52);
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

  function animLoop(now) {
    const saver = NexoryStore.get().resourceSaver;
    const pausedBySaver = (saver === 'background' && !st.winFocused) || (saver === 'minimized' && document.hidden);
    if (!pausedBySaver) {
      if (st.fpOpen) drawSeekCanvas($('fp-seek-canvas'), now, true);
      if (st.view === 'player') drawSeekCanvas($('np-seek-canvas'), now, false);
    }
    requestAnimationFrame(animLoop);
  }

  // ===== CONTEXT MENU =====
  function openTrackContextMenu(ev, track, extra = {}) {
    ev.preventDefault();
    ev.stopPropagation();
    if (!track) return;
    const menu = $('ctx-menu');
    const liked = isLiked(track);
    const cached = isCached(track);
    menu.innerHTML = `
      <button class="ctx-item" data-cact="play-next">Включить следующим</button>
      <button class="ctx-item" data-cact="add-queue">Добавить в конец очереди</button>
      <button class="ctx-item" data-cact="add-pl">Добавить в плейлист...</button>
      <button class="ctx-item" data-cact="like">${liked ? 'Убрать из любимых' : 'Добавить в любимые'}</button>
      ${track.source !== 'local' ? `<button class="ctx-item" data-cact="cache">${cached ? 'Уже в офлайн-кэше ✓' : 'Скачать в офлайн-кэш'}</button>` : ''}
      <div class="ctx-sep"></div>
      <button class="ctx-item" data-cact="copy">Скопировать название</button>
      <button class="ctx-item" data-cact="full">Открыть в полноэкранном</button>
    `;
    menu.style.left = `${Math.min(window.innerWidth - 230, ev.clientX)}px`;
    menu.style.top = `${Math.min(window.innerHeight - 260, ev.clientY)}px`;
    menu.classList.add('open');

    menu.onclick = (e) => {
      const btn = e.target.closest('[data-cact]');
      if (!btn) return;
      const a = btn.dataset.cact;
      menu.classList.remove('open');
      if (a === 'play-next') {
        st.queue.splice(st.queueIdx + 1, 0, { ...track });
        toast('Поставлено следующим в очередь');
        if (st.view === 'player') renderMainPlayerQueue();
      } else if (a === 'add-queue') {
        st.queue.push({ ...track });
        toast('Добавлено в очередь');
        if (st.view === 'player') renderMainPlayerQueue();
      } else if (a === 'add-pl') openAddToPlaylistModal(track);
      else if (a === 'like') toggleLike(track);
      else if (a === 'cache') cacheTrackOffline(track);
      else if (a === 'copy') {
        navigator.clipboard?.writeText(`${track.artist} — ${track.title}`).catch(() => {});
        toast('Скопировано');
      } else if (a === 'full') openFullPlayer(null);
    };
  }

  // ===== SETTINGS OVERLAY & STORAGE / AUDIO DEVICES / INTEGRATIONS =====
  async function openSettingsOverlay(pane = null) {
    $('settings-overlay').classList.add('open');
    if (pane) selectSettingsPane(pane);
    loadSettingsInputs();
    refreshStorageUI();
    refreshAudioDevicesUI();
    const auto = await NexoryDesktop.getAutostart().catch(() => false);
    $('sw-autostart').classList.toggle('on', Boolean(auto));
  }

  function closeSettingsOverlay() {
    $('settings-overlay').classList.remove('open');
    st.recordingHotkey = null;
  }

  function selectSettingsPane(pane) {
    qsa('#settings-nav .snav-btn').forEach((b) => b.classList.toggle('active', b.dataset.spane === pane));
    qsa('#settings-content .spane').forEach((p) => p.classList.toggle('active', p.id === `spane-${pane}`));
    $('settings-pane-title').textContent = SETTINGS_TITLES[pane] || 'Настройки';
    if (pane === 'storage') refreshStorageUI();
    if (pane === 'audio') refreshAudioDevicesUI();
  }

  function loadSettingsInputs() {
    const cfg = NexoryStore.get();
    $('inp-ym-token').value = cfg.yandexToken || '';
    $('inp-vk-token').value = cfg.vkToken || '';
    $('inp-sc-id').value = cfg.scClientId || '';
    $('inp-gw-url').value = cfg.gatewayUrl || '';
    $('inp-gw-secret').value = cfg.gatewaySecret || '';
    $('inp-discord-id').value = cfg.discordClientId || '';
    $('inp-proxy-url').value = cfg.proxyUrl || '';
    $('inp-custom-css').value = cfg.customCss || '';
    syncSettingsControls();
    updateFxSummary();
  }

  async function refreshAudioDevicesUI() {
    const sel = $('sel-audio-device');
    if (!sel) return;
    const devs = await AudioFX.listOutputDevices();
    const cur = AudioFX.getState().outputDeviceId || 'default';
    sel.innerHTML = devs.length
      ? devs.map((d) => `<option value="${escHtml(d.deviceId)}" ${d.deviceId === cur ? 'selected' : ''}>${escHtml(d.label)}</option>`).join('')
      : `<option value="default">Системное устройство по умолчанию</option>`;
  }

  async function refreshStorageUI() {
    const stats = await NexoryDesktop.getStorageStats().catch(() => null);
    if (stats) {
      $('storage-stats-text').textContent = `Кэш: ${fmtBytes(stats.cacheBytes)} (${stats.cacheCount} тр.) · Обложки: ${fmtBytes(stats.coversBytes)} · Локальные: ${stats.localCount} тр. (${fmtBytes(stats.localBytes)})`;
    }
    const cfg = NexoryStore.get();
    const folders = cfg.localFolders || [];
    $('storage-folders-list').innerHTML = folders.length
      ? folders.map((f) => `
          <div class="pl-pick-row">
            <span style="font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHtml(f)}</span>
            <button class="btn-secondary btn-danger" style="height:26px;font-size:11.5px;padding:0 10px" data-rm-folder="${escHtml(f)}">Удалить</button>
          </div>`).join('')
      : `<div style="font-size:12.5px;color:var(--text-tertiary)">Папки локальной музыки не добавлены</div>`;

    const cached = cfg.cachedTracks || [];
    $('storage-cached-list').innerHTML = cached.length
      ? cached.map((c) => `
          <div class="pl-pick-row">
            <span style="font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHtml(c.artist)} — ${escHtml(c.title)} (${fmtBytes(c.sizeBytes)})</span>
            <button class="btn-secondary btn-danger" style="height:26px;font-size:11.5px;padding:0 10px" data-rm-cache="${escHtml(c.trackKey)}">Удалить</button>
          </div>`).join('')
      : `<div style="font-size:12.5px;color:var(--text-tertiary)">Кэшированных треков пока нет</div>`;
  }

  // ===== AUDIO FX MODAL =====
  function renderAudioFxModal() {
    const s = AudioFX.getState();
    qsa('#fx-speed-pills .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.speed === s.speedMode));
    $('fx-custom-speed-wrap').classList.toggle('hidden', s.speedMode !== 'custom');
    $('range-fx-speed').value = s.customSpeed;
    $('val-fx-speed').textContent = `${Number(s.customSpeed).toFixed(2)}×`;
    setSliderFill($('range-fx-speed'), $('fill-fx-speed'));

    $('fx-eq-presets').innerHTML = Object.entries(AudioFX.PRESETS).map(([k, v]) => `
      <button class="seg-btn ${s.eqPreset === k ? 'active' : ''}" data-eqpreset="${k}" style="padding:4px 10px;font-size:11.5px">
        ${escHtml(v.label)}
      </button>`).join('');

    const labels = ['60', '150', '400', '1k', '2.4k', '15k'];
    $('fx-eq-bars').innerHTML = AudioFX.FREQS.map((_, i) => {
      const db = s.gains[i] || 0;
      return `
        <div class="eq-col">
          <div class="eq-db" id="eq-db-${i}">${db > 0 ? '+' : ''}${db} dB</div>
          <div class="eq-track" data-eq-band="${i}">
            <div class="eq-zero-line"></div>
            <div class="eq-track-fill" id="eq-fill-${i}" style="height:${((db + 12) / 24) * 100}%"></div>
          </div>
          <div class="eq-freq">${labels[i]}</div>
        </div>`;
    }).join('');

    qsa('#fx-space-pills .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.space === s.spaceMode));
    $('range-fx-reverb').value = s.reverb;
    $('val-fx-reverb').textContent = `${s.reverb}%`;
    setSliderFill($('range-fx-reverb'), $('fill-fx-reverb'));
    updateFxSummary();
  }

  function updateFxSummary() {
    const s = AudioFX.getState();
    const p = [];
    if (s.speedMode !== 'default') p.push(`Скорость: ${s.speedMode}`);
    if (s.eqPreset !== 'neutral') p.push(`EQ: ${AudioFX.PRESETS[s.eqPreset]?.label || 'Свой'}`);
    if (s.spaceMode !== 'normal') p.push(s.spaceMode.toUpperCase());
    if (s.reverb > 0) p.push(`Reverb ${s.reverb}%`);
    if (s.crossfade) p.push(`Кроссфейд ${s.crossfadeSec}с`);
    if (s.normalization) p.push('Нормализация');
    if ($('fx-summary-text')) $('fx-summary-text').textContent = p.length ? p.join(' · ') : '6-полосный EQ, 8D / 16D, Reverb, Скорость';
  }

  // ===== MODALS & LOCAL IMPORT HELPERS =====
  function openModal(id) { $(id)?.classList.add('open'); }
  function closeModal(id) { $(id)?.classList.remove('open'); }

  function openAddToPlaylistModal(track) {
    if (!track) return;
    st.pendingAddTrack = track;
    $('add-pl-track-name').textContent = `${track.title} — ${track.artist}`;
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
      if (!$(id)) continue;
      try { window.lottie.loadAnimation({ container: $(id), renderer: 'svg', loop: true, autoplay: true, path: 'assets/dotify/duck.json' }); } catch {}
    }
  }

  // ===== AUDIO DECK LISTENERS =====
  function bindDeckEvents(el) {
    el.addEventListener('play', () => { if (el === activeAudio()) { syncPlayIcons(); refreshActiveHighlights(); syncDiscord(true); pushOverlay(true); } });
    el.addEventListener('pause', () => { if (el === activeAudio()) { syncPlayIcons(); refreshActiveHighlights(); syncDiscord(true); pushOverlay(true); } });
    el.addEventListener('ended', () => { if (el === activeAudio() && !st.crossfadeTriggered) nextTrack(true); });
    el.addEventListener('timeupdate', () => {
      if (el !== activeAudio()) return;
      const dur = el.duration || 0;
      const cur = el.currentTime || 0;
      const pct = dur > 0 ? Math.min(100, (cur / dur) * 100) : 0;
      $('dock-progress-fill').style.width = `${pct}%`;
      $('mini-progress-fill').style.width = `${pct}%`;
      $('fp-cur-time').textContent = fmtTime(cur);
      $('fp-dur-time').textContent = fmtTime(dur);
      $('np-cur-time').textContent = fmtTime(cur);
      $('np-dur-time').textContent = fmtTime(dur);
      syncLyricsHighlight();
      pushOverlay(false);

      // Real Crossfade trigger near end of track!
      const fx = AudioFX.getState();
      if (fx.crossfade && dur > 10 && !st.crossfadeTriggered && st.repeat !== 'one' && (dur - cur) <= (fx.crossfadeSec || 4)) {
        st.crossfadeTriggered = true;
        nextTrack(false);
      }
    });
  }

  // ===== BIND ALL EVENTS =====
  function bindEvents() {
    bindDeckEvents(deckA);
    bindDeckEvents(deckB);

    // Window focus tracking for resource saver
    window.addEventListener('focus', () => { st.winFocused = true; });
    window.addEventListener('blur', () => { st.winFocused = false; });

    // Close context menu on outside click
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#ctx-menu')) $('ctx-menu').classList.remove('open');
    });

    // Window controls & drag
    $('btn-win-min').onclick = () => NexoryDesktop.winAction('minimize');
    $('btn-win-max').onclick = () => NexoryDesktop.winAction('maximize');
    $('btn-win-close').onclick = () => NexoryDesktop.winAction('close');
    for (const dragEl of [$('win-drag-strip'), document.querySelector('.fp-top-bar'), $('mini-window')]) {
      if (!dragEl) continue;
      dragEl.addEventListener('mousedown', (e) => {
        if (e.button !== 0 || e.target.closest('button, input, a, .mini-ctrls')) return;
        NexoryDesktop.winAction('start-drag');
      });
    }
    $('win-drag-strip').addEventListener('dblclick', () => NexoryDesktop.winAction('maximize'));

    const toggleMini = async () => {
      closeSettingsOverlay();
      const mini = await NexoryDesktop.winAction('toggle-mini');
      document.body.classList.toggle('mini-mode', Boolean(mini));
    };
    $('btn-dock-mini').onclick = toggleMini;
    $('np-btn-mini').onclick = toggleMini;
    $('btn-set-toggle-mini').onclick = toggleMini;
    $('mini-expand').onclick = toggleMini;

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
    $('btn-open-recent').onclick = () => { st.detail = { type: 'favorites', title: 'Любимые', tracks: NexoryStore.get().likes || [] }; switchView('library'); };

    $('home-recent-grid').onclick = (e) => {
      const item = e.target.closest('[data-recent-idx]');
      if (!item) return;
      const list = (NexoryStore.get().recent || []).slice(0, 20);
      playQueue(list, Number(item.dataset.recentIdx), false, 'Недавнее');
    };
    $('home-recent-grid').addEventListener('contextmenu', (e) => {
      const item = e.target.closest('[data-recent-idx]');
      if (!item) return;
      const list = (NexoryStore.get().recent || []).slice(0, 20);
      openTrackContextMenu(e, list[Number(item.dataset.recentIdx)]);
    });

    for (const row of [$('home-releases-row'), $('home-similar-row')]) {
      row.addEventListener('wheel', (e) => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); row.scrollLeft += e.deltaY * 1.1; }
      }, { passive: false });
      row.onclick = (e) => {
        const card = e.target.closest('.cover-card');
        if (!card) return;
        const cfg = NexoryStore.get();
        const pool = st.waveTracks.length ? st.waveTracks : (cfg.localTracks.length ? cfg.localTracks : (cfg.likes.length ? cfg.likes : cfg.recent));
        const list = card.dataset.cardGroup === 'rel' ? pool.slice(0, 14) : (pool.length > 10 ? pool.slice(8, 22) : (cfg.likes || []).slice(0, 14));
        playQueue(list, Number(card.dataset.cardIdx), card.dataset.cardGroup === 'rel' && st.waveTracks.length > 0, 'Для вас');
      };
    }

    // Wave Mood Modal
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

    const handleSearchResultClick = async (e) => {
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
        if (a && a.source === 'yandex') {
          closeTopSearch();
          toast('Загружаем альбом...');
          try {
            const res = await NexoryApi.yandex.getAlbumTracks(a.id);
            st.detail = { type: 'album', title: res.title, cover: res.cover, tracks: res.tracks };
            switchView('library');
          } catch (err) { toast(err.message); }
        }
        return;
      }
      const art = e.target.closest('[data-sartist]');
      if (art) {
        const a = st.searchData.artists[Number(art.dataset.sartist)];
        if (a && a.source === 'yandex') {
          closeTopSearch();
          toast('Загружаем треки исполнителя...');
          try {
            const tracks = await NexoryApi.yandex.getArtistTracks(a.id);
            st.detail = { type: 'artist', title: a.name, cover: a.cover, tracks };
            switchView('library');
          } catch (err) { toast(err.message); }
        }
        return;
      }
      handleTrackRowClick(e);
    };
    $('top-search-results').onclick = handleSearchResultClick;
    $('win-search-results').onclick = handleSearchResultClick;

    // Main Player & Draggable Queue
    $('np-cover-box').onclick = (e) => { if (!e.target.closest('button')) openFullPlayer(false); };
    $('np-btn-menu').onclick = (e) => openTrackContextMenu(e, currentTrack());
    $('btn-queue-clear').onclick = () => {
      st.queue = []; st.queueIdx = -1;
      activeAudio().pause();
      renderMainPlayerQueue();
      syncPlayIcons();
      toast('Очередь очищена');
    };
    $('np-queue-list').onclick = (e) => {
      const act = e.target.closest('[data-qact]');
      const row = e.target.closest('[data-q-idx]');
      if (!row && !act) return;
      const idx = Number((act || row).dataset.qIdx);
      if (act) {
        e.stopPropagation();
        const a = act.dataset.qact;
        if (a === 'like') toggleLike(st.queue[idx]);
        else if (a === 'menu') openTrackContextMenu(e, st.queue[idx]);
        else if (a === 'del') {
          st.queue.splice(idx, 1);
          if (idx < st.queueIdx) st.queueIdx--;
          else if (idx === st.queueIdx && st.queueIdx >= st.queue.length) st.queueIdx = st.queue.length - 1;
          renderMainPlayerQueue();
        }
        return;
      }
      st.queueIdx = idx;
      loadCurrentTrack(true);
      renderMainPlayerQueue();
    };
    // Queue Drag & Drop reordering!
    $('np-queue-list').addEventListener('dragstart', (e) => {
      const row = e.target.closest('[data-q-idx]');
      if (!row) return;
      st.dragQueueIdx = Number(row.dataset.qIdx);
      row.classList.add('dragging');
    });
    $('np-queue-list').addEventListener('dragover', (e) => {
      e.preventDefault();
      qsa('#np-queue-list .track-row').forEach((r) => r.classList.remove('drag-over'));
      e.target.closest('[data-q-idx]')?.classList.add('drag-over');
    });
    $('np-queue-list').addEventListener('drop', (e) => {
      e.preventDefault();
      const target = e.target.closest('[data-q-idx]');
      qsa('#np-queue-list .track-row').forEach((r) => r.classList.remove('drag-over', 'dragging'));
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
      renderMainPlayerQueue();
    });

    // Shared track row click / contextmenu
    function getListByType(type) {
      if (type === 'search') return st.searchData.tracks || [];
      if (type === 'detail') return st.detail?.tracks || [];
      return [];
    }
    function handleTrackRowClick(e) {
      const actBtn = e.target.closest('[data-act]');
      const row = e.target.closest('.track-row');
      if (!row && !actBtn) return;
      const type = (actBtn || row).dataset.listType || row?.dataset.listType;
      const idx = Number((actBtn || row).dataset.idx);
      const list = getListByType(type);
      const track = list[idx];
      if (!track) return;

      if (actBtn) {
        e.stopPropagation();
        const a = actBtn.dataset.act;
        if (a === 'add') openAddToPlaylistModal(track);
        else if (a === 'like') toggleLike(track);
        else if (a === 'menu') openTrackContextMenu(e, track);
        else if (a === 'remove' && st.detail) {
          if (st.detail.type === 'playlist') {
            const pls = (NexoryStore.get().playlists || []).map((p) => (
              p.id === st.detail.id ? { ...p, tracks: p.tracks.filter((_, j) => j !== idx) } : p
            ));
            NexoryStore.patch({ playlists: pls });
            renderLibraryDetail();
          } else if (st.detail.type === 'offline') {
            (async () => {
              if (track.source === 'local') await NexoryDesktop.removeLocalTrack(track.id);
              else if (track._cachedKey) await NexoryDesktop.deleteCachedTrack(track._cachedKey);
              await NexoryStore.refreshLocalData();
              renderLibraryDetail();
              toast('Удалено из Скачанных');
            })();
          }
        }
        return;
      }
      if (type === 'search') closeTopSearch();
      playQueue(list, idx, false, type === 'detail' ? st.detail?.title : 'Поиск');
    }
    $('detail-tracks').onclick = handleTrackRowClick;
    $('detail-tracks').addEventListener('contextmenu', (e) => {
      const row = e.target.closest('.track-row');
      if (row) openTrackContextMenu(e, getListByType('detail')[Number(row.dataset.idx)]);
    });

    // Library tabs, filter, sort, cards, detail actions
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
    $('btn-lib-add-pl').onclick = () => {
      st.plModalMode = 'create';
      $('modal-pl-name-title').textContent = 'Новый плейлист';
      $('inp-pl-modal-name').value = '';
      openModal('modal-pl-name');
      setTimeout(() => $('inp-pl-modal-name').focus(), 40);
    };
    $('btn-lib-add-local').onclick = () => {
      st.detail = { type: 'offline', title: 'Скачанные', tracks: openOfflineTracksList() };
      renderLibraryDetail();
    };
    $('btn-lib-import-modal').onclick = () => openModal('modal-import');

    $('lib-grid').onclick = (e) => {
      const builtin = e.target.closest('[data-open-builtin]');
      if (builtin) {
        if (builtin.dataset.openBuiltin === 'favorites') {
          st.detail = { type: 'favorites', title: 'Любимые', tracks: NexoryStore.get().likes || [] };
        } else {
          st.detail = { type: 'offline', title: 'Скачанные', tracks: openOfflineTracksList() };
        }
        renderLibraryDetail();
        return;
      }
      const plEl = e.target.closest('[data-open-pl]');
      if (plEl) {
        const pl = (NexoryStore.get().playlists || []).find((p) => p.id === plEl.dataset.openPl);
        if (pl) { st.detail = { type: 'playlist', id: pl.id, title: pl.name, tracks: pl.tracks || [] }; renderLibraryDetail(); }
        return;
      }
      const albEl = e.target.closest('[data-open-album]');
      if (albEl) {
        const title = albEl.dataset.albTitle;
        const tracks = allKnownTracks().filter((t) => (t.album || '').trim() === title);
        st.detail = { type: 'album', title, cover: tracks.find((t) => t.cover)?.cover, tracks };
        renderLibraryDetail();
        return;
      }
      const artEl = e.target.closest('[data-open-artist]');
      if (artEl) {
        const name = artEl.dataset.openArtist;
        const tracks = allKnownTracks().filter((t) => (t.artist || '').toLowerCase().includes(name.toLowerCase()));
        st.detail = { type: 'artist', title: name, cover: tracks.find((t) => t.cover)?.cover, tracks };
        renderLibraryDetail();
      }
    };

    $('btn-detail-back').onclick = () => { st.detail = null; renderLibrary(); };
    $('detail-actions').onclick = (e) => {
      if (!st.detail) return;
      if (e.target.closest('#btn-det-play') && st.detail.tracks.length) {
        playQueue(st.detail.tracks, 0, false, st.detail.title);
      } else if (e.target.closest('#btn-det-shuffle') && st.detail.tracks.length) {
        st.shuffle = true; syncModeButtons();
        playQueue(st.detail.tracks, Math.floor(Math.random() * st.detail.tracks.length), false, st.detail.title);
      } else if (e.target.closest('#btn-det-rename')) {
        st.plModalMode = 'rename';
        $('modal-pl-name-title').textContent = 'Переименовать плейлист';
        $('inp-pl-modal-name').value = st.detail.title;
        openModal('modal-pl-name');
      } else if (e.target.closest('#btn-det-delete')) {
        NexoryStore.patch({ playlists: (NexoryStore.get().playlists || []).filter((p) => p.id !== st.detail.id) });
        st.detail = null; renderLibrary(); toast('Плейлист удалён');
      }
    };

    $('btn-pick-files').onclick = () => importLocalFiles('files');
    $('btn-pick-folder').onclick = () => importLocalFiles('folder');

    // Tauri native Drag & Drop audio files/folders!
    NexoryDesktop.onFilesDropped(async (paths) => {
      if (!paths?.length) return;
      toast('Сканируем аудиофайлы...');
      try {
        const added = await NexoryDesktop.scanLocalPaths(paths);
        await NexoryStore.refreshLocalData();
        if (added?.length) {
          toast(`Добавлено локальных треков: ${added.length}`);
          st.detail = { type: 'offline', title: 'Скачанные', tracks: openOfflineTracksList() };
          switchView('library');
        } else {
          toast('Поддерживаемые аудиофайлы не найдены');
        }
      } catch (e) {
        toast(`Ошибка импорта файлов: ${e.message || e}`);
      }
    });

    // Playlist Create/Rename & Add-to-Playlist Modals
    $('btn-pl-modal-ok').onclick = () => {
      const name = $('inp-pl-modal-name').value.trim();
      if (!name) return;
      const cfg = NexoryStore.get();
      if (st.plModalMode === 'create') {
        NexoryStore.patch({ playlists: [{ id: `pl_${Date.now()}`, name, tracks: [] }, ...(cfg.playlists || [])] });
        toast(`Плейлист «${name}» создан`);
      } else if (st.plModalMode === 'rename' && st.detail?.id) {
        NexoryStore.patch({ playlists: (cfg.playlists || []).map((p) => (p.id === st.detail.id ? { ...p, name } : p)) });
        toast('Переименовано');
      }
      closeModal('modal-pl-name');
      renderLibrary();
    };
    $('add-pl-list').onclick = (e) => {
      const row = e.target.closest('[data-pick-pl]');
      if (!row || !st.pendingAddTrack) return;
      const cfg = NexoryStore.get();
      const k = trackKey(st.pendingAddTrack);
      const atEnd = cfg.playlistAddPosition === 'end';
      const pls = (cfg.playlists || []).map((p) => {
        if (p.id !== row.dataset.pickPl) return p;
        if ((p.tracks || []).some((x) => trackKey(x) === k)) return p;
        const tracks = atEnd ? [...(p.tracks || []), st.pendingAddTrack] : [st.pendingAddTrack, ...(p.tracks || [])];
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
      NexoryStore.patch({ playlists: [{ id: `pl_${Date.now()}`, name, tracks: [st.pendingAddTrack] }, ...(NexoryStore.get().playlists || [])] });
      closeModal('modal-add-pl');
      toast(`Создан плейлист «${name}»`);
    };

    // Import URL & JSON Backup
    $('btn-import-run').onclick = async () => {
      const url = $('import-url-input').value.trim();
      if (!url) return;
      $('import-status').textContent = 'Импортируем...';
      try {
        const pl = await NexoryApi.importPlaylist(url);
        if (!pl?.tracks?.length) throw new Error('Треки не найдены');
        const saved = { id: pl.id || `pl_${Date.now()}`, name: pl.name || 'Плейлист', tracks: pl.tracks };
        NexoryStore.patch({ playlists: [saved, ...(NexoryStore.get().playlists || [])] });
        $('import-url-input').value = '';
        $('import-status').textContent = '';
        closeModal('modal-import');
        st.detail = { type: 'playlist', id: saved.id, title: saved.name, tracks: saved.tracks };
        switchView('library');
        toast(`Импортировано ${saved.tracks.length} треков`);
      } catch (e) {
        $('import-status').textContent = e.message || 'Ошибка импорта';
      }
    };
    const exportJson = () => {
      const cfg = NexoryStore.get();
      const blob = new Blob([JSON.stringify({ likes: cfg.likes, playlists: cfg.playlists, recent: cfg.recent }, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `nexory-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      toast('Бэкап экспортирован');
    };
    $('btn-export-json').onclick = exportJson;
    $('btn-export-json-about').onclick = exportJson;
    $('btn-import-json').onclick = () => $('file-import-json').click();
    $('file-import-json').onchange = async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        const cfg = NexoryStore.get();
        NexoryStore.patch({
          likes: Array.isArray(data.likes) ? data.likes : cfg.likes,
          playlists: Array.isArray(data.playlists) ? data.playlists : cfg.playlists,
          recent: Array.isArray(data.recent) ? data.recent : cfg.recent,
        });
        closeModal('modal-import');
        renderLibrary();
        toast('Медиатека восстановлена из JSON');
      } catch { toast('Некорректный JSON'); }
      e.target.value = '';
    };

    // Playback Controls (Dock + Main Player + Full Player + Mini)
    for (const id of ['btn-play', 'np-btn-play', 'fp-btn-play', 'mini-play']) $(id).onclick = togglePlayPause;
    for (const id of ['btn-next', 'np-btn-next', 'fp-btn-next', 'mini-next']) $(id).onclick = () => nextTrack(false);
    for (const id of ['btn-prev', 'np-btn-prev', 'fp-btn-prev', 'mini-prev']) $(id).onclick = prevTrack;
    const cycleRepeat = () => {
      const order = ['off', 'all', 'one'];
      st.repeat = order[(order.indexOf(st.repeat) + 1) % order.length];
      syncModeButtons();
      toast(st.repeat === 'one' ? 'Повтор трека' : (st.repeat === 'all' ? 'Повтор очереди' : 'Повтор выключен'));
    };
    for (const id of ['btn-repeat', 'np-btn-repeat', 'fp-btn-repeat']) $(id).onclick = cycleRepeat;
    const toggleShuffle = () => { st.shuffle = !st.shuffle; syncModeButtons(); toast(st.shuffle ? 'Перемешивание вкл.' : 'Перемешивание выкл.'); };
    for (const id of ['btn-shuffle', 'np-btn-shuffle', 'fp-btn-shuffle']) $(id).onclick = toggleShuffle;
    for (const id of ['btn-dock-like', 'np-btn-like', 'fp-btn-like']) $(id).onclick = () => toggleLike(currentTrack());
    for (const id of ['btn-dock-add', 'np-btn-add', 'fp-btn-add']) $(id).onclick = () => openAddToPlaylistModal(currentTrack());

    // Volume (synced across Dock and Main Player)
    const setVol = (v) => {
      const nv = Math.max(0, Math.min(1, Number(v) || 0));
      AudioFX.setMasterVolume(nv);
      if (nv > 0) st.lastVolume = nv;
      $('vol-slider').value = nv;
      $('np-vol-slider').value = nv;
    };
    setVol(st.lastVolume);
    $('vol-slider').oninput = (e) => setVol(e.target.value);
    $('np-vol-slider').oninput = (e) => setVol(e.target.value);
    const toggleMute = () => setVol(activeAudio().volume > 0 ? 0 : (st.lastVolume || 0.9));
    $('btn-mute').onclick = toggleMute;
    $('np-btn-mute').onclick = toggleMute;

    // Seekbars (Dock + Main Player + Full Player)
    $('dock-progress-hit').onclick = (e) => {
      const a = activeAudio();
      if (!a.duration) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const fill = $('dock-progress-fill');
      fill.classList.add('jump');
      a.currentTime = pct * a.duration;
      fill.style.width = `${pct * 100}%`;
      setTimeout(() => fill.classList.remove('jump'), 270);
    };
    const wireCanvasSeek = (wrapEl) => {
      const apply = (ev) => {
        const a = activeAudio();
        if (!a.duration) return;
        const rect = wrapEl.getBoundingClientRect();
        const pct = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
        a.currentTime = pct * a.duration;
      };
      wrapEl.addEventListener('pointerdown', (e) => { st.seekScrubbing = true; wrapEl.setPointerCapture(e.pointerId); apply(e); });
      wrapEl.addEventListener('pointermove', (e) => { if (st.seekScrubbing) apply(e); });
      wrapEl.addEventListener('pointerup', () => { st.seekScrubbing = false; });
    };
    wireCanvasSeek($('fp-seek-wrap'));
    wireCanvasSeek($('np-seek-wrap'));

    // Full-Player open/close & bottom toolbar
    $('dock-cover-btn').onclick = () => openFullPlayer(false);
    $('dock-track-meta').onclick = () => openFullPlayer(false);
    $('btn-dock-lyrics').onclick = () => openFullPlayer(true);
    $('np-btn-lyrics').onclick = () => openFullPlayer(true);
    $('btn-fp-close').onclick = closeFullPlayer;
    $('btn-fp-lyrics').onclick = () => {
      st.lyricsOpen = !st.lyricsOpen;
      $('full-player').classList.toggle('lyrics-on', st.lyricsOpen);
      $('btn-fp-lyrics').classList.toggle('active', st.lyricsOpen);
      if (st.lyricsOpen) loadLyricsForCurrent();
    };
    $('btn-fp-mode').onclick = () => {
      const cur = NexoryStore.get().fpMode || 'standard';
      const next = FP_MODES[(FP_MODES.findIndex((m) => m.id === cur) + 1) % FP_MODES.length];
      NexoryStore.patch({ fpMode: next.id });
      applyAppearance();
    };
    $('btn-fp-cache').onclick = () => cacheTrackOffline(currentTrack());
    $('btn-fp-queue').onclick = () => { closeFullPlayer(); switchView('player'); };
    $('fp-lyrics-box').onclick = (e) => {
      const line = e.target.closest('.lyric-line');
      if (!line) return;
      const sec = Number(line.dataset.ltime);
      if (Number.isFinite(sec)) {
        const a = activeAudio();
        a.currentTime = sec;
        if (a.paused) a.play().catch(() => {});
      }
    };

    // AudioFX Modal
    const openFx = () => { renderAudioFxModal(); openModal('modal-fx'); };
    $('btn-dock-fx').onclick = openFx;
    $('np-btn-fx').onclick = openFx;
    $('btn-fp-fx').onclick = openFx;
    $('btn-open-fx-settings').onclick = openFx;

    $('fx-speed-pills').onclick = (e) => {
      const b = e.target.closest('[data-speed]');
      if (!b) return;
      AudioFX.attachDecks(deckA, deckB);
      AudioFX.setSpeed(b.dataset.speed);
      renderAudioFxModal();
    };
    $('range-fx-speed').oninput = (e) => {
      const v = Number(e.target.value);
      AudioFX.setSpeed('custom', v);
      $('val-fx-speed').textContent = `${v.toFixed(2)}×`;
      setSliderFill(e.target, $('fill-fx-speed'));
      updateFxSummary();
    };
    $('fx-eq-presets').onclick = (e) => {
      const b = e.target.closest('[data-eqpreset]');
      if (!b) return;
      AudioFX.attachDecks(deckA, deckB);
      AudioFX.setPreset(b.dataset.eqpreset);
      renderAudioFxModal();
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
        $(`eq-db-${band}`).textContent = `${db > 0 ? '+' : ''}${db} dB`;
        $(`eq-fill-${band}`).style.height = `${((db + 12) / 24) * 100}%`;
        qsa('#fx-eq-presets .seg-btn').forEach((b) => b.classList.remove('active'));
        updateFxSummary();
      };
      track.setPointerCapture(e.pointerId);
      updateFromY(e);
      const move = (ev) => updateFromY(ev);
      const up = () => { track.removeEventListener('pointermove', move); track.removeEventListener('pointerup', up); };
      track.addEventListener('pointermove', move);
      track.addEventListener('pointerup', up);
    });
    $('fx-space-pills').onclick = (e) => {
      const b = e.target.closest('[data-space]');
      if (!b) return;
      AudioFX.attachDecks(deckA, deckB);
      AudioFX.setSpace(b.dataset.space);
      renderAudioFxModal();
    };
    $('range-fx-reverb').oninput = (e) => {
      AudioFX.attachDecks(deckA, deckB);
      AudioFX.setReverb(Number(e.target.value));
      $('val-fx-reverb').textContent = `${e.target.value}%`;
      setSliderFill(e.target, $('fill-fx-reverb'));
      updateFxSummary();
    };
    $('btn-fx-reset').onclick = () => {
      AudioFX.setSpeed('default', 1.0); AudioFX.setPreset('neutral'); AudioFX.setSpace('normal'); AudioFX.setReverb(0);
      AudioFX.save(); renderAudioFxModal(); toast('AudioFX сброшен');
    };
    $('btn-fx-save').onclick = () => { AudioFX.save(); closeModal('modal-fx'); toast('AudioFX сохранён'); };

    // ===== SETTINGS OVERLAY EVENTS =====
    $('btn-settings-close').onclick = closeSettingsOverlay;
    $('settings-overlay').addEventListener('click', (e) => {
      if (e.target === $('settings-overlay')) closeSettingsOverlay();
    });
    $('settings-nav').onclick = (e) => {
      const b = e.target.closest('[data-spane]');
      if (b) selectSettingsPane(b.dataset.spane);
    };
    $('settings-search-input').oninput = (e) => {
      const q = e.target.value.trim().toLowerCase();
      qsa('#settings-nav .snav-btn').forEach((b) => {
        b.classList.toggle('hidden', q && !b.textContent.toLowerCase().includes(q));
      });
    };

    // General settings
    $('set-lang-grid').onclick = (e) => { const b = e.target.closest('[data-lang]'); if (b) { NexoryStore.patch({ language: b.dataset.lang }); syncSettingsControls(); toast('Язык обновлён'); } };
    $('set-addpos-grid').onclick = (e) => { const b = e.target.closest('[data-addpos]'); if (b) { NexoryStore.patch({ playlistAddPosition: b.dataset.addpos }); syncSettingsControls(); } };
    $('set-saver-grid').onclick = (e) => { const b = e.target.closest('[data-saver]'); if (b) { NexoryStore.patch({ resourceSaver: b.dataset.saver }); syncSettingsControls(); } };
    $('sw-autostart').onclick = async () => {
      const next = !$('sw-autostart').classList.contains('on');
      try {
        await NexoryDesktop.setAutostart(next);
        $('sw-autostart').classList.toggle('on', next);
        toast(next ? 'Автозапуск Windows включён' : 'Автозапуск Windows отключён');
      } catch (e) { toast(`Ошибка автозапуска: ${e}`); }
    };
    $('sw-tray').onclick = () => {
      const next = !(NexoryStore.get().minimizeToTray !== false);
      NexoryStore.patch({ minimizeToTray: next });
      NexoryDesktop.setTrayBehavior(next);
      syncSettingsControls();
    };

    // Audio settings
    $('sel-audio-device').onchange = async (e) => {
      const ok = await AudioFX.applyOutputDevice(e.target.value);
      AudioFX.save();
      toast(ok ? 'Устройство вывода переключено' : 'Переключение устройства не поддерживается этим выходом');
    };
    $('sw-crossfade').onclick = () => {
      const fx = AudioFX.getState();
      AudioFX.setCrossfade(!fx.crossfade, fx.crossfadeSec);
      AudioFX.save(); syncSettingsControls(); updateFxSummary();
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

    // Storage settings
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
    $('btn-check-ym').onclick = async () => {
      const tok = $('inp-ym-token').value.trim();
      try {
        const user = await NexoryApi.yandex.validate(tok);
        NexoryStore.patch({ yandexToken: tok, yandexUser: user });
        syncSettingsControls(); toast(`Яндекс подключён: ${user}`); prefetchHomeWave();
      } catch (e) { toast(e.message); }
    };
    $('btn-disc-ym').onclick = () => {
      $('inp-ym-token').value = '';
      NexoryStore.patch({ yandexToken: '', yandexUser: '' });
      syncSettingsControls(); toast('Яндекс Музыка отключена');
    };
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
      syncSettingsControls(); toast('SoundCloud отключён');
    };
    $('api-mode-grid').onclick = (e) => { const b = e.target.closest('[data-apimode]'); if (b) { NexoryStore.patch({ apiMode: b.dataset.apimode }); syncSettingsControls(); } };
    $('btn-save-services').onclick = () => {
      NexoryStore.patch({
        yandexToken: $('inp-ym-token').value.trim(),
        vkToken: $('inp-vk-token').value.trim(),
        scClientId: $('inp-sc-id').value.trim(),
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

    // Global Hotkey recorder
    qsa('.hotkey-btn').forEach((btn) => {
      btn.onclick = () => {
        st.recordingHotkey = btn.dataset.hk;
        qsa('.hotkey-btn').forEach((b) => b.classList.remove('recording'));
        btn.classList.add('recording');
        btn.textContent = 'Нажми комбинацию...';
      };
    });

    // Look & Appearance settings
    $('theme-mode-bar').onclick = (e) => { const b = e.target.closest('[data-tmode]'); if (b) { NexoryStore.patch({ themeMode: b.dataset.tmode }); applyAppearance(); } };
    $('themes-grid').onclick = (e) => { const c = e.target.closest('[data-tgroup]'); if (c) { NexoryStore.patch({ themeGroup: c.dataset.tgroup }); applyAppearance(); } };
    $('fonts-grid').onclick = (e) => { const b = e.target.closest('[data-font]'); if (b) { NexoryStore.patch({ font: b.dataset.font }); applyAppearance(); } };
    $('btn-upload-font').onclick = async () => {
      const p = await NexoryDesktop.pickCustomFile('Выбрать шрифт', ['ttf', 'otf', 'woff', 'woff2']).catch(() => null);
      if (!p) return;
      const name = p.split(/[\\/]/).pop().replace(/\.[^.]+$/, '');
      NexoryStore.patch({ customFontPath: p, customFontName: name, font: 'NexoryCustomFont' });
      applyAppearance(); toast(`Шрифт «${name}» загружен`);
    };
    $('btn-remove-font').onclick = () => { NexoryStore.patch({ customFontPath: '', customFontName: '', font: 'MedeoSans' }); applyAppearance(); };
    $('font-weight-grid').onclick = (e) => { const b = e.target.closest('[data-fw]'); if (b) { NexoryStore.patch({ fontWeight: b.dataset.fw }); applyAppearance(); } };
    $('rounding-grid').onclick = (e) => { const b = e.target.closest('[data-round]'); if (b) { NexoryStore.patch({ rounding: b.dataset.round }); applyAppearance(); } };
    $('sw-platforms').onclick = () => { NexoryStore.patch({ showPlatforms: !(NexoryStore.get().showPlatforms !== false) }); applyAppearance(); };
    $('win-buttons-grid').onclick = (e) => { const b = e.target.closest('[data-wbtn]'); if (b) { NexoryStore.patch({ windowButtons: b.dataset.wbtn }); applyAppearance(); } };
    $('scale-win-grid').onclick = (e) => { const b = e.target.closest('[data-scale]'); if (b) { NexoryStore.patch({ scaleWindowed: Number(b.dataset.scale) }); applyAppearance(); } };
    $('tabs-pos-grid').onclick = (e) => { const b = e.target.closest('[data-tpos]'); if (b) { NexoryStore.patch({ tabsPosition: b.dataset.tpos }); applyAppearance(); } };
    $('tabs-style-grid').onclick = (e) => { const b = e.target.closest('[data-tstyle]'); if (b) { NexoryStore.patch({ tabsStyle: b.dataset.tstyle }); applyAppearance(); } };
    $('search-mode-grid').onclick = (e) => { const b = e.target.closest('[data-smode]'); if (b) { NexoryStore.patch({ searchMode: b.dataset.smode }); syncSettingsControls(); } };
    $('range-font-size').oninput = (e) => { NexoryStore.patch({ fontSize: Number(e.target.value) }); applyAppearance(); };
    $('range-glass-blur').oninput = (e) => { NexoryStore.patch({ glassBlur: Number(e.target.value) }); applyAppearance(); };
    $('range-glass-opacity').oninput = (e) => { NexoryStore.patch({ glassOpacity: Number(e.target.value) }); applyAppearance(); };

    // Player & Mini-player settings
    $('fp-mode-grid').onclick = (e) => { const b = e.target.closest('[data-fpmode]'); if (b) { NexoryStore.patch({ fpMode: b.dataset.fpmode }); applyAppearance(); } };
    $('sw-visualizer').onclick = () => { NexoryStore.patch({ fpVisualizer: !(NexoryStore.get().fpVisualizer !== false) }); syncSettingsControls(); };
    $('seek-styles-grid').onclick = (e) => { const c = e.target.closest('[data-seekstyle]'); if (c) { NexoryStore.patch({ seekStyle: c.dataset.seekstyle }); applyAppearance(); toast('Стиль ползунка обновлён'); } };
    $('mini-style-grid').onclick = (e) => { const b = e.target.closest('[data-mstyle]'); if (b) { NexoryStore.patch({ miniStyle: b.dataset.mstyle }); applyAppearance(); } };

    // Overlay settings
    const applyOv = async (patch) => {
      const ov = { ...(NexoryStore.get().overlay || { enabled: false, position: 'top-right', opacity: 0.88, width: 340, height: 64 }), ...patch };
      NexoryStore.patch({ overlay: ov });
      syncSettingsControls();
      await NexoryDesktop.setOverlay(ov).catch(() => {});
      if (ov.enabled) pushOverlay(true);
    };
    $('sw-overlay').onclick = () => applyOv({ enabled: !NexoryStore.get().overlay?.enabled });
    $('overlay-pos-grid').onclick = (e) => { const b = e.target.closest('[data-ovpos]'); if (b) applyOv({ position: b.dataset.ovpos }); };
    $('range-ov-opacity').oninput = (e) => applyOv({ opacity: Number(e.target.value) / 100 });

    // Custom Wallpaper & CSS
    $('btn-pick-wallpaper').onclick = async () => {
      const p = await NexoryDesktop.pickCustomFile('Выбрать обои', ['png', 'jpg', 'jpeg', 'webp']).catch(() => null);
      if (!p) return;
      NexoryStore.patch({ wallpaperPath: p });
      applyAppearance(); toast('Обои применены');
    };
    $('btn-clear-wallpaper').onclick = () => { NexoryStore.patch({ wallpaperPath: '' }); applyAppearance(); toast('Обои сброшены'); };
    $('range-wp-blur').oninput = (e) => { NexoryStore.patch({ wallpaperBlur: Number(e.target.value) }); applyAppearance(); };
    $('range-wp-opacity').oninput = (e) => { NexoryStore.patch({ wallpaperOpacity: Number(e.target.value) }); applyAppearance(); };
    $('btn-apply-css').onclick = () => { NexoryStore.patch({ customCss: $('inp-custom-css').value }); applyAppearance(); toast('Пользовательский CSS применён'); };
    $('btn-clear-css').onclick = () => { $('inp-custom-css').value = ''; NexoryStore.patch({ customCss: '' }); applyAppearance(); toast('CSS очищен'); };

    $('btn-reset-settings').onclick = () => {
      NexoryStore.patch({
        themeGroup: 'amoled', themeMode: 'dark', font: 'MedeoSans', customFontPath: '',
        fontSize: 15, fontWeight: '400', rounding: 'medium', tabsPosition: 'left',
        tabsStyle: 'compact', windowButtons: 'auto', scaleWindowed: 100,
        wallpaperPath: '', customCss: '',
      });
      applyAppearance(); toast('Оформление сброшено');
    };

    // Modals close
    qsa('[data-close-modal]').forEach((b) => { b.onclick = () => closeModal(b.dataset.closeModal); });
    qsa('.modal-backdrop').forEach((m) => { m.addEventListener('click', (e) => { if (e.target === m) m.classList.remove('open'); }); });

    // Global Tauri media keys & custom shortcuts
    NexoryDesktop.onMediaKey((key) => {
      if (key === 'toggle') togglePlayPause();
      else if (key === 'next') nextTrack(false);
      else if (key === 'prev') prevTrack();
    });
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.setActionHandler('play', () => activeAudio().play().catch(() => {}));
        navigator.mediaSession.setActionHandler('pause', () => activeAudio().pause());
        navigator.mediaSession.setActionHandler('nexttrack', () => nextTrack(false));
        navigator.mediaSession.setActionHandler('previoustrack', () => prevTrack());
      } catch {}
    }

    // Keyboard shortcuts + Hotkey recording
    window.addEventListener('keydown', async (e) => {
      if (st.recordingHotkey) {
        e.preventDefault();
        if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return;
        const parts = [];
        if (e.ctrlKey) parts.push('Ctrl');
        if (e.altKey) parts.push('Alt');
        if (e.shiftKey) parts.push('Shift');
        const keyName = e.code === 'Space' ? 'Space' : (e.key.length === 1 ? e.key.toUpperCase() : e.code);
        parts.push(keyName);
        const combo = parts.join('+');
        const act = st.recordingHotkey;
        st.recordingHotkey = null;
        qsa('.hotkey-btn').forEach((b) => b.classList.remove('recording'));
        const nextHk = { ...(NexoryStore.get().hotkeys || {}), [act]: combo };
        NexoryStore.patch({ hotkeys: nextHk });
        syncSettingsControls();
        await NexoryDesktop.setGlobalHotkeys(nextHk).catch(() => {});
        toast(`Горячая клавиша сохранена: ${combo}`);
        return;
      }

      const tag = document.activeElement?.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        closeFullPlayer();
        closeSettingsOverlay();
        openSearch();
        return;
      }
      if (e.key === 'Escape') {
        closeTopSearch();
        closeSettingsOverlay();
        qsa('.modal-backdrop.open').forEach((m) => m.classList.remove('open'));
        $('ctx-menu').classList.remove('open');
        closeFullPlayer();
        return;
      }
      if (typing) return;
      const a = activeAudio();
      if (e.code === 'Space') { e.preventDefault(); togglePlayPause(); }
      else if (e.key === 'ArrowRight' && a.duration) a.currentTime = Math.min(a.duration, a.currentTime + 5);
      else if (e.key === 'ArrowLeft' && a.duration) a.currentTime = Math.max(0, a.currentTime - 5);
      else if (e.key.toLowerCase() === 'f') st.fpOpen ? closeFullPlayer() : openFullPlayer(null);
      else if (e.key.toLowerCase() === 'l') toggleLike(currentTrack());
      else if (e.key.toLowerCase() === 'e') openFx();
    });
  }

  // ===== BOOT =====
  async function init() {
    await NexoryStore.init();
    await NexoryStore.refreshLocalData();
    const cfg = NexoryStore.get();

    NexoryDesktop.setTrayBehavior(cfg.minimizeToTray !== false).catch(() => {});
    if (cfg.hotkeys) NexoryDesktop.setGlobalHotkeys(cfg.hotkeys).catch(() => {});
    if (cfg.overlay?.enabled) NexoryDesktop.setOverlay(cfg.overlay).catch(() => {});

    await applyAppearance();
    updateHeroGreeting();
    updateFxSummary();

    st.waveEngine = DotifyWaveEngine.mount(
      $('wave-canvas'),
      $('wave-glow-canvas'),
      () => {
        const saver = NexoryStore.get().resourceSaver;
        if (saver === 'background' && !st.winFocused) return false;
        return !activeAudio().paused;
      }
    );
    st.waveEngine.setMood(cfg.waveMood || 'default');

    initLottieDucks();
    bindEvents();
    renderHomeSections();
    renderMainPlayerQueue();
    syncPlayIcons();
    syncModeButtons();
    requestAnimationFrame(animLoop);
    prefetchHomeWave();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
