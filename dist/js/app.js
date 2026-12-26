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

  const audio = $('audio');

  const st = {
    view: 'home',
    searchSource: 'yandex',
    searchResults: [],
    libTab: 'all',
    libSort: 'newest', // newest | alpha | count
    openPlaylistId: null,
    queue: [],
    queueIdx: -1,
    isWaveQueue: false,
    repeat: 'off', // off | all | one
    shuffle: false,
    waveTracks: [],
    loadingTrack: false,
    fpOpen: false,
    lyricsOpen: false,
    lyricsCache: new Map(),
    activeLyrics: null,
    activeLyricIdx: -1,
    pendingAddTrack: null,
    plModalMode: null, // 'create' | 'rename'
    waveEngine: null,
    seekScrubbing: false,
    seekBarsCache: new Map(),
    toastTimer: null,
    lastVolume: 0.9,
  };

  // ===== UTILITIES =====
  function trackKey(t) {
    return t ? `${t.source || 'yandex'}:${t.id}` : '';
  }

  function currentTrack() {
    return st.queue[st.queueIdx] || null;
  }

  function escHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function fmtMs(ms) {
    if (!ms || !Number.isFinite(ms)) return '';
    return fmtTime(ms / 1000);
  }

  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(st.toastTimer);
    st.toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function isLiked(track) {
    if (!track) return false;
    const k = trackKey(track);
    return NexoryStore.get().likes.some((x) => trackKey(x) === k);
  }

  function setSliderFill(inputEl, fillEl) {
    const min = Number(inputEl.min || 0);
    const max = Number(inputEl.max || 100);
    const val = Number(inputEl.value || 0);
    const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
    fillEl.style.width = `${Math.max(0, Math.min(100, pct))}%`;
  }

  function coverHtml(src) {
    if (src) {
      return `<img src="${escHtml(src)}" loading="lazy" alt="" onerror="this.onerror=null;this.src='${FALLBACK_ART}'" />`;
    }
    return `<div class="cover-fallback"><img src="${FALLBACK_ART}" alt="" /></div>`;
  }

  function collageHtml(tracks) {
    const covers = [];
    for (const t of tracks || []) {
      if (t.cover && !covers.includes(t.cover)) covers.push(t.cover);
      if (covers.length >= 4) break;
    }
    if (!covers.length) {
      return `<div class="pl-collage single"><div class="pl-collage-empty"><span class="ico ico-lg ico-library"></span></div></div>`;
    }
    if (covers.length < 4) {
      return `<div class="pl-collage single"><img src="${escHtml(covers[0])}" loading="lazy" alt="" onerror="this.src='${FALLBACK_ART}'" /></div>`;
    }
    return `<div class="pl-collage">${covers.map((c) => `<img src="${escHtml(c)}" loading="lazy" alt="" onerror="this.src='${FALLBACK_ART}'" />`).join('')}</div>`;
  }

  // ===== THEMES & APPEARANCE (26 DOTIFY THEMES) =====
  function applyAppearance() {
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

    if (theme && theme.colors) {
      for (const [k, v] of Object.entries(theme.colors)) {
        root.style.setProperty(k, v);
      }
      if (theme.glass?.saturate) {
        root.style.setProperty('--glass-saturate', `${theme.glass.saturate}%`);
      } else {
        root.style.setProperty('--glass-saturate', '150%');
      }
    }

    root.style.setProperty('--font-family', `'${cfg.font || 'MedeoSans'}'`);
    root.style.setProperty('--ui-font-size', `${cfg.fontSize || 15}px`);
    root.style.setProperty('--shell-blur', `${cfg.glassBlur ?? 22}px`);
    root.style.setProperty('--shell-alpha', String((cfg.glassOpacity ?? 80) / 100));

    $('full-player').setAttribute('data-fp-mode', cfg.fpMode || 'standard');
    const modeObj = FP_MODES.find((m) => m.id === (cfg.fpMode || 'standard')) || FP_MODES[0];
    $('btn-fp-mode').textContent = modeObj.label;

    renderThemeCards();
    syncAppearanceControls();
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
      const active = cfg.themeGroup === g.id ? 'active' : '';
      return `
        <button class="theme-card ${active}" data-tgroup="${g.id}">
          <div class="theme-swatch" style="background:${bg}">
            <div class="theme-swatch-row">
              <span class="theme-swatch-dot" style="background:${pri}"></span>
              <span class="theme-swatch-bar" style="background:${fg}"></span>
            </div>
            <div class="theme-swatch-row">
              <span class="theme-swatch-bar" style="background:${card};opacity:1;height:10px;border-radius:4px"></span>
            </div>
          </div>
          <div class="theme-card-name">${escHtml(g.name)}</div>
        </button>`;
    }).join('');
  }

  function renderFontsAndSeekStyles() {
    const cfg = NexoryStore.get();
    $('fonts-grid').innerHTML = FONTS.map((f) => `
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
    if (id === 'thin') {
      return `<svg width="100%" height="18" viewBox="0 0 160 18"><rect x="0" y="8" width="160" height="2" rx="1" fill="currentColor" opacity="0.22"/><rect x="0" y="8" width="96" height="2" rx="1" fill="currentColor"/></svg>`;
    }
    if (id === 'smooth') {
      return `<svg width="100%" height="18" viewBox="0 0 160 18"><rect x="0" y="5" width="160" height="8" rx="4" fill="currentColor" opacity="0.18"/><rect x="0" y="5" width="98" height="8" rx="4" fill="currentColor"/></svg>`;
    }
    if (id === 'wavy') {
      return `<svg width="100%" height="18" viewBox="0 0 160 18" fill="none"><path d="M2 9 Q10 3 18 9 T34 9 T50 9 T66 9 T82 9 T98 9" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><line x1="100" y1="9" x2="158" y2="9" stroke="currentColor" stroke-width="2" opacity="0.25" stroke-linecap="round"/></svg>`;
    }
    if (id === 'gradient') {
      return `<svg width="100%" height="18" viewBox="0 0 160 18"><defs><linearGradient id="g_${id}" x1="0" x2="1"><stop offset="0%" stop-color="#f472b6"/><stop offset="50%" stop-color="#818cf8"/><stop offset="100%" stop-color="#38bdf8"/></linearGradient></defs><rect x="0" y="6" width="160" height="6" rx="3" fill="currentColor" opacity="0.18"/><rect x="0" y="6" width="104" height="6" rx="3" fill="url(#g_${id})"/></svg>`;
    }
    if (id === 'waveform' || id === 'live') {
      const hs = [4, 9, 14, 7, 12, 16, 10, 6, 13, 15, 8, 5, 11, 14, 9, 6, 12, 8, 5, 10];
      return `<svg width="100%" height="18" viewBox="0 0 160 18">${hs.map((h, i) => `<rect x="${i * 8 + 1}" y="${(18 - h) / 2}" width="3.5" height="${h}" rx="1.75" fill="currentColor" opacity="${i < 12 ? 1 : 0.25}"/>`).join('')}</svg>`;
    }
    return `<svg width="100%" height="18" viewBox="0 0 160 18"><rect x="0" y="7" width="160" height="4" rx="2" fill="currentColor" opacity="0.22"/><rect x="0" y="7" width="94" height="4" rx="2" fill="currentColor"/><circle cx="94" cy="9" r="5" fill="currentColor"/></svg>`;
  }

  function syncAppearanceControls() {
    const cfg = NexoryStore.get();
    qsa('#theme-mode-bar .theme-mode-btn').forEach((b) => b.classList.toggle('active', b.dataset.tmode === cfg.themeMode));
    qsa('#rounding-grid .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.round === cfg.rounding));
    qsa('#fp-mode-grid .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.fpmode === cfg.fpMode));
    qsa('#api-mode-grid .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.apimode === cfg.apiMode));
    qsa('#fonts-grid .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.font === cfg.font));
    qsa('#seek-styles-grid .seek-style-card').forEach((b) => b.classList.toggle('active', b.dataset.seekstyle === cfg.seekStyle));

    $('range-font-size').value = cfg.fontSize || 15;
    $('val-font-size').textContent = `${cfg.fontSize || 15}px`;
    setSliderFill($('range-font-size'), $('fill-font-size'));

    $('range-glass-blur').value = cfg.glassBlur ?? 22;
    $('val-glass-blur').textContent = `${cfg.glassBlur ?? 22}px`;
    setSliderFill($('range-glass-blur'), $('fill-glass-blur'));

    $('range-glass-opacity').value = cfg.glassOpacity ?? 80;
    $('val-glass-opacity').textContent = `${cfg.glassOpacity ?? 80}%`;
    setSliderFill($('range-glass-opacity'), $('fill-glass-opacity'));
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
    if (!forceNew && st.isWaveQueue && currentTrack()) {
      togglePlayPause();
      return;
    }
    if (st.waveEngine) st.waveEngine.setScattered(true);
    $('wave-play-label').textContent = 'Загрузка...';
    try {
      const tracks = await NexoryApi.waveFetch(true);
      if (!tracks.length) throw new Error('Волна не вернула треки');
      st.waveTracks = tracks;
      st.isWaveQueue = true;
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
    const cfg = NexoryStore.get();
    if (!cfg.yandexToken) return;
    try {
      const tracks = await NexoryApi.waveFetch(false);
      if (tracks.length) {
        st.waveTracks = tracks;
        renderHomeSections();
      }
    } catch {}
  }

  // ===== VIEW SWITCHING =====
  function switchView(name) {
    st.view = name;
    qsa('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${name}`));
    qsa('.rail-btn[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === name));
    const homeIco = $('rail-home-ico');
    if (homeIco) {
      homeIco.className = name === 'home' ? 'ico ico-home-bold' : 'ico ico-home';
    }
    if (name === 'home') renderHomeSections();
    if (name === 'library') renderLibrary();
    if (name === 'search') {
      renderSearchHistory();
      setTimeout(() => $('search-input')?.focus(), 40);
    }
    if (name === 'settings') {
      loadServiceInputs();
      updateFxSummary();
    }
  }

  // ===== HOME SECTIONS =====
  function renderHomeSections() {
    const cfg = NexoryStore.get();
    const curKey = trackKey(currentTrack());
    const playing = !audio.paused;

    // 1. Recent 4-col compact Dotify grid
    const recent = (cfg.recent || []).slice(0, 20);
    const secRecent = $('sec-recent');
    if (!recent.length) {
      secRecent.classList.add('hidden');
    } else {
      secRecent.classList.remove('hidden');
      $('home-recent-grid').innerHTML = recent.map((t, i) => {
        const isCur = trackKey(t) === curKey;
        const rightContent = isCur
          ? `<div class="playing-bars ${playing ? '' : 'paused'}"><span></span><span></span><span></span></div>`
          : `<span class="recent-dur">${escHtml(fmtMs(t.durationMs))}</span>`;
        return `
          <div class="recent-item ${isCur ? 'playing' : ''}" data-recent-idx="${i}">
            <div class="recent-cover-wrap">${coverHtml(t.cover)}</div>
            <div class="recent-meta">
              <div class="recent-title">${escHtml(t.title)}</div>
              <div class="recent-artist">${escHtml(t.artist)}</div>
            </div>
            <div class="recent-right">
              <button class="recent-add" data-add-recent="${i}" title="В плейлист">+</button>
              ${rightContent}
            </div>
          </div>`;
      }).join('');
    }

    // 2. Releases / Для вас
    const pool = st.waveTracks.length ? st.waveTracks : (cfg.likes.length ? cfg.likes : cfg.recent);
    const firstBatch = pool.slice(0, 12);
    const secRel = $('sec-releases');
    if (!firstBatch.length) {
      secRel.classList.add('hidden');
    } else {
      secRel.classList.remove('hidden');
      $('home-releases-row').innerHTML = firstBatch.map((t, i) => coverCardHtml(t, 'rel', i)).join('');
    }

    // 3. Similar to [artist]
    const secondBatch = pool.length > 10 ? pool.slice(8, 20) : (cfg.likes || []).slice(0, 12);
    const secSim = $('sec-similar');
    if (!secondBatch.length) {
      secSim.classList.add('hidden');
    } else {
      secSim.classList.remove('hidden');
      const artists = [];
      for (const t of (cfg.recent || []).concat(secondBatch)) {
        const a = (t.artist || '').split(',')[0].trim();
        if (a && a !== '—' && !artists.some((x) => x.name === a)) {
          artists.push({ name: a, cover: t.cover });
        }
        if (artists.length >= 2) break;
      }
      $('similar-artists-label').innerHTML = artists
        .map((a) => `${a.cover ? `<img src="${escHtml(a.cover)}" alt="" />` : ''}<span>${escHtml(a.name)}</span>`)
        .join('<span style="opacity:.4">,</span>');
      $('home-similar-row').innerHTML = secondBatch.map((t, i) => coverCardHtml(t, 'sim', i)).join('');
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

  // ===== SEARCH =====
  function renderSearchHistory() {
    const hist = NexoryStore.get().searchHistory || [];
    const wrap = $('search-history-wrap');
    if (!hist.length || $('search-input').value.trim()) {
      wrap.classList.add('hidden');
    } else {
      wrap.classList.remove('hidden');
      $('search-history-chips').innerHTML = hist.map((q) => `
        <button class="history-chip" data-hq="${escHtml(q)}">${escHtml(q)}</button>`).join('');
    }
    updateSearchEmptyState();
  }

  function updateSearchEmptyState() {
    const hasRes = st.searchResults.length > 0;
    const searching = !$('search-status').classList.contains('hidden');
    $('search-empty').classList.toggle('hidden', hasRes || searching);
  }

  async function runSearch(rawQ) {
    const q = String(rawQ || '').trim();
    $('btn-search-clear').classList.toggle('hidden', !q);
    if (!q) {
      st.searchResults = [];
      $('search-results').innerHTML = '';
      $('search-status').classList.add('hidden');
      renderSearchHistory();
      return;
    }

    const cfg = NexoryStore.get();
    const hist = [q, ...(cfg.searchHistory || []).filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 12);
    NexoryStore.patch({ searchHistory: hist });
    $('search-history-wrap').classList.add('hidden');

    $('search-status').textContent = 'Ищем треки...';
    $('search-status').classList.remove('hidden');
    $('search-empty').classList.add('hidden');
    try {
      const tracks = await NexoryApi.search(q, st.searchSource);
      st.searchResults = tracks;
      $('search-status').classList.add('hidden');
      renderTrackList($('search-results'), tracks, 'search');
      if (!tracks.length) {
        $('search-empty-title').textContent = 'Ничего не найдено';
        $('search-empty').classList.remove('hidden');
      }
    } catch (e) {
      $('search-status').textContent = e.message || 'Ошибка поиска';
      st.searchResults = [];
      $('search-results').innerHTML = '';
    }
  }

  function renderTrackList(container, tracks, listType) {
    const curKey = trackKey(currentTrack());
    const playing = !audio.paused;
    container.innerHTML = tracks.map((t, i) => {
      const isCur = trackKey(t) === curKey;
      const liked = isLiked(t);
      const srcName = t.source === 'vk' ? 'VK' : (t.source === 'soundcloud' ? 'SC' : 'YM');
      return `
        <div class="track-row ${isCur ? 'playing' : ''}" data-list-type="${listType}" data-idx="${i}">
          <div class="track-row-cover">${coverHtml(t.cover)}</div>
          <div class="track-row-info">
            <div class="track-row-title">${escHtml(t.title)}</div>
            <div class="track-row-artist">${escHtml(t.artist)}</div>
          </div>
          <span class="track-src-badge">${srcName}</span>
          <div class="recent-dur" style="min-width:34px;text-align:right">
            ${isCur ? `<div class="playing-bars ${playing ? '' : 'paused'}"><span></span><span></span><span></span></div>` : escHtml(fmtMs(t.durationMs))}
          </div>
          <div class="track-row-actions">
            <button class="icon-action" data-act="add" data-list-type="${listType}" data-idx="${i}" title="В плейлист">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14" stroke-linecap="round"/></svg>
            </button>
            <button class="icon-action ${liked ? 'liked' : ''}" data-act="like" data-list-type="${listType}" data-idx="${i}" title="Нравится">
              <span class="ico ico-sm ico-heart"></span>
            </button>
            ${listType === 'playlist' ? `<button class="icon-action" data-act="remove" data-idx="${i}" title="Убрать из плейлиста">✕</button>` : ''}
          </div>
        </div>`;
    }).join('');
  }

  // ===== LIBRARY =====
  function renderLibrary() {
    if (st.openPlaylistId) {
      renderPlaylistDetail();
      return;
    }
    $('lib-root-pane').classList.remove('hidden');
    $('lib-detail-pane').classList.add('hidden');

    const cfg = NexoryStore.get();
    qsa('#lib-tabs .pill-tab').forEach((b) => b.classList.toggle('active', b.dataset.ltab === st.libTab));

    const sortLabels = { newest: 'Сортировка: Новые', alpha: 'Сортировка: А–Я', count: 'Сортировка: По трекам' };
    $('btn-lib-sort').textContent = sortLabels[st.libSort];
    $('lib-sort-wrap').classList.toggle('hidden', st.libTab === 'import');

    const grid = $('lib-playlists-grid');
    const likesList = $('lib-likes-list');
    const importStage = $('lib-import-stage');
    const emptyEl = $('lib-empty');

    grid.classList.add('hidden');
    likesList.classList.add('hidden');
    importStage.classList.add('hidden');
    emptyEl.classList.add('hidden');

    if (st.libTab === 'import') {
      importStage.classList.remove('hidden');
      return;
    }

    if (st.libTab === 'likes') {
      const likes = cfg.likes || [];
      if (!likes.length) {
        emptyEl.classList.remove('hidden');
      } else {
        likesList.classList.remove('hidden');
        renderTrackList(likesList, likes, 'likes');
      }
      return;
    }

    // All or Playlists
    let pls = [...(cfg.playlists || [])];
    if (st.libSort === 'alpha') pls.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ru'));
    else if (st.libSort === 'count') pls.sort((a, b) => (b.tracks?.length || 0) - (a.tracks?.length || 0));

    const cards = [];
    if (st.libTab === 'all' && (cfg.likes?.length || 0) > 0) {
      cards.push(`
        <div class="pl-card" data-open-likes="1">
          ${collageHtml(cfg.likes)}
          <div class="pl-name">Любимые треки</div>
          <div class="pl-meta">${cfg.likes.length} треков</div>
        </div>`);
    }
    for (const pl of pls) {
      cards.push(`
        <div class="pl-card" data-open-pl="${escHtml(pl.id)}">
          ${collageHtml(pl.tracks)}
          <div class="pl-name">${escHtml(pl.name)}</div>
          <div class="pl-meta">${(pl.tracks || []).length} треков</div>
        </div>`);
    }

    if (!cards.length) {
      emptyEl.classList.remove('hidden');
    } else {
      grid.classList.remove('hidden');
      grid.innerHTML = cards.join('');
    }
  }

  function renderPlaylistDetail() {
    const cfg = NexoryStore.get();
    const pl = (cfg.playlists || []).find((p) => p.id === st.openPlaylistId);
    if (!pl) {
      st.openPlaylistId = null;
      renderLibrary();
      return;
    }
    $('lib-root-pane').classList.add('hidden');
    $('lib-detail-pane').classList.remove('hidden');
    $('pl-detail-cover').innerHTML = collageHtml(pl.tracks);
    $('pl-detail-name').textContent = pl.name;
    $('pl-detail-count').textContent = `${(pl.tracks || []).length} треков`;
    renderTrackList($('pl-detail-tracks'), pl.tracks || [], 'playlist');
  }

  // ===== PLAYBACK ENGINE =====
  function playQueue(tracks, index = 0, isWave = false) {
    if (!tracks || !tracks.length) return;
    st.queue = tracks.map((t) => ({ ...t }));
    st.queueIdx = Math.max(0, Math.min(index, st.queue.length - 1));
    st.isWaveQueue = isWave;
    loadCurrentTrack(true);
    renderQueue();
  }

  async function loadCurrentTrack(autoplay = true) {
    const track = currentTrack();
    if (!track) return;
    st.loadingTrack = true;
    updateNowPlayingUI(track);
    recordRecent(track);

    if (st.lyricsOpen) loadLyricsForCurrent();

    try {
      AudioFX.attach(audio);
      AudioFX.resumeIfNeeded();
      const url = await NexoryApi.resolveUrl(track);
      if (trackKey(currentTrack()) !== trackKey(track)) return;
      audio.src = url;
      AudioFX.applySpeed(audio);
      if (autoplay) {
        await audio.play();
      }
    } catch (e) {
      toast(e.message || 'Не удалось воспроизвести трек');
    } finally {
      st.loadingTrack = false;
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
          title,
          artist,
          artwork: track.cover ? [{ src: track.cover, sizes: '300x300', type: 'image/jpeg' }] : [],
        });
      } catch {}
    }
  }

  function togglePlayPause() {
    if (!currentTrack()) {
      if (st.waveTracks.length) playQueue(st.waveTracks, 0, true);
      else startMyWave(true);
      return;
    }
    AudioFX.attach(audio);
    AudioFX.resumeIfNeeded();
    if (audio.paused) audio.play().catch(() => {});
    else audio.pause();
  }

  async function nextTrack(fromEnded = false) {
    if (!st.queue.length) return;
    if (fromEnded && st.repeat === 'one') {
      audio.currentTime = 0;
      audio.play().catch(() => {});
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
          const more = await NexoryApi.waveFetch(false);
          if (more.length) {
            st.queue.push(...more);
            st.queueIdx = nextIdx;
            loadCurrentTrack(true);
            renderQueue();
            return;
          }
        } catch {}
      }
      if (st.repeat === 'all') nextIdx = 0;
      else return;
    }
    st.queueIdx = nextIdx;
    loadCurrentTrack(true);
    renderQueue();
  }

  function prevTrack() {
    if (!st.queue.length) return;
    if (audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }
    st.queueIdx = st.queueIdx > 0 ? st.queueIdx - 1 : (st.repeat === 'all' ? st.queue.length - 1 : 0);
    loadCurrentTrack(true);
    renderQueue();
  }

  function toggleLike(track) {
    if (!track) return;
    const cfg = NexoryStore.get();
    const k = trackKey(track);
    const exists = cfg.likes.some((x) => trackKey(x) === k);
    const likes = exists ? cfg.likes.filter((x) => trackKey(x) !== k) : [track, ...cfg.likes];
    NexoryStore.patch({ likes });
    toast(exists ? 'Убрано из любимых' : 'Добавлено в любимые');
    syncLikeButtons();
    if (st.view === 'library' && st.libTab === 'likes') renderLibrary();
    if (st.view === 'search') renderTrackList($('search-results'), st.searchResults, 'search');
  }

  function syncLikeButtons() {
    const liked = isLiked(currentTrack());
    $('btn-dock-like').classList.toggle('liked', liked);
    $('fp-btn-like').classList.toggle('liked', liked);
    $('dock-like-ico').className = `ico ico-sm ${liked ? 'ico-heart' : 'ico-heart-broken'}`;
    $('fp-like-ico').className = `ico ico-sm ${liked ? 'ico-heart' : 'ico-heart-broken'}`;
  }

  function syncPlayIcons() {
    const playing = !audio.paused && !!currentTrack();
    const cls = playing ? 'ico-pause' : 'ico-play';
    $('dock-play-ico').className = `ico ${cls}`;
    $('fp-play-ico').className = `ico ${cls}`;
    $('mini-play-ico').className = `ico ${cls}`;
    $('wave-play-ico').className = `ico ico-sm ${playing && st.isWaveQueue ? 'ico-pause' : 'ico-play'}`;
    $('wave-play-label').textContent = playing && st.isWaveQueue ? 'Пауза' : 'Слушать';
    $('full-player').classList.toggle('paused', !playing);
  }

  function syncModeButtons() {
    const repActive = st.repeat !== 'off';
    $('btn-repeat').classList.toggle('active', repActive);
    $('fp-btn-repeat').classList.toggle('active', repActive);
    $('btn-repeat').title = st.repeat === 'one' ? 'Повтор: 1 трек' : (st.repeat === 'all' ? 'Повтор: очередь' : 'Повтор выкл.');
    $('btn-shuffle').classList.toggle('active', st.shuffle);
    $('fp-btn-shuffle').classList.toggle('active', st.shuffle);
  }

  function refreshActiveHighlights() {
    if (st.view === 'home') renderHomeSections();
    if (st.view === 'search' && st.searchResults.length) renderTrackList($('search-results'), st.searchResults, 'search');
    if (st.view === 'library') renderLibrary();
    renderQueue();
  }

  // ===== QUEUE DRAWER =====
  function renderQueue() {
    $('queue-count').textContent = String(st.queue.length);
    const list = $('queue-list');
    if (!st.queue.length) {
      list.innerHTML = `<div style="padding:36px 12px;text-align:center;color:var(--text-tertiary);font-size:13px">Очередь пуста</div>`;
      return;
    }
    const playing = !audio.paused;
    list.innerHTML = st.queue.map((t, i) => {
      const active = i === st.queueIdx;
      return `
        <div class="recent-item ${active ? 'playing' : ''}" data-q-idx="${i}">
          <div class="recent-cover-wrap">${coverHtml(t.cover)}</div>
          <div class="recent-meta">
            <div class="recent-title">${escHtml(t.title)}</div>
            <div class="recent-artist">${escHtml(t.artist)}</div>
          </div>
          <div class="recent-right">
            ${active ? `<div class="playing-bars ${playing ? '' : 'paused'}"><span></span><span></span><span></span></div>` : `<span class="recent-dur">${escHtml(fmtMs(t.durationMs))}</span>`}
          </div>
        </div>`;
    }).join('');
  }

  // ===== FULL-SCREEN PLAYER & ANIMATED KARAOKE =====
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
    if (!track) {
      box.innerHTML = `<div class="lyrics-empty">Включи трек, чтобы увидеть текст</div>`;
      return;
    }
    const k = trackKey(track);
    if (st.lyricsCache.has(k)) {
      renderLyricsBox(st.lyricsCache.get(k));
      return;
    }
    box.innerHTML = `<div class="lyrics-empty">Ищем текст песни...</div>`;
    const res = await NexoryApi.fetchLyrics(track);
    st.lyricsCache.set(k, res);
    if (trackKey(currentTrack()) === k) renderLyricsBox(res);
  }

  function renderLyricsBox(data) {
    st.activeLyrics = data;
    st.activeLyricIdx = -1;
    const box = $('fp-lyrics-box');
    if (data?.synced?.length) {
      box.innerHTML = data.synced.map((l, i) => `
        <div class="lyric-line" data-lidx="${i}" data-ltime="${l.time}">${escHtml(l.text)}</div>`).join('');
      syncLyricsHighlight();
    } else if (data?.plain) {
      box.innerHTML = `<div class="lyrics-plain">${escHtml(data.plain)}</div>`;
    } else {
      box.innerHTML = `<div class="lyrics-empty">Текст для этого трека не найден</div>`;
    }
  }

  function syncLyricsHighlight() {
    if (!st.fpOpen || !st.lyricsOpen || !st.activeLyrics?.synced?.length) return;
    const t = audio.currentTime + 0.12;
    const lines = st.activeLyrics.synced;
    let idx = -1;
    for (let i = 0; i < lines.length; i++) {
      if (t >= lines[i].time) idx = i;
      else break;
    }
    if (idx === st.activeLyricIdx) return;
    st.activeLyricIdx = idx;
    const nodes = qsa('.lyric-line', $('fp-lyrics-box'));
    nodes.forEach((n, i) => {
      n.classList.toggle('active', i === idx);
      n.classList.toggle('past', i < idx);
    });
    if (idx >= 0 && nodes[idx]) {
      nodes[idx].scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  // ===== 7 SEEKBAR STYLES LIVE CANVAS =====
  function getWaveformSeed(key) {
    if (st.seekBarsCache.has(key)) return st.seekBarsCache.get(key);
    let h = 2166136261;
    for (let i = 0; i < key.length; i++) {
      h ^= key.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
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

  function drawFullSeekbar(now) {
    const canvas = $('fp-seek-canvas');
    if (st.fpOpen && canvas) {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth || 320;
      const h = canvas.clientHeight || 28;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const dur = audio.duration || 0;
      const pct = dur > 0 ? Math.max(0, Math.min(1, audio.currentTime / dur)) : 0;
      const style = NexoryStore.get().seekStyle || 'classic';
      const mid = h / 2;
      const splitX = w * pct;
      const playing = !audio.paused;
      const t = now * 0.003;

      if (style === 'thin') {
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(0, mid - 1, w, 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, mid - 1, splitX, 2);
      } else if (style === 'smooth') {
        roundRect(ctx, 0, mid - 4, w, 8, 4, 'rgba(255,255,255,0.18)');
        if (splitX > 2) roundRect(ctx, 0, mid - 4, Math.max(8, splitX), 8, 4, '#ffffff');
      } else if (style === 'gradient') {
        roundRect(ctx, 0, mid - 3, w, 6, 3, 'rgba(255,255,255,0.18)');
        const g = ctx.createLinearGradient(0, 0, w, 0);
        const shift = (Math.sin(t * 0.5) + 1) * 0.5;
        g.addColorStop(0, '#f472b6');
        g.addColorStop(0.35 + shift * 0.3, '#a78bfa');
        g.addColorStop(1, '#38bdf8');
        if (splitX > 2) roundRect(ctx, 0, mid - 3, Math.max(6, splitX), 6, 3, g);
      } else if (style === 'wavy') {
        ctx.strokeStyle = 'rgba(255,255,255,0.24)';
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(splitX, mid);
        ctx.lineTo(w, mid);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        const phase = playing ? t * 2.2 : 0;
        const amp = playing ? 4.2 : 2.6;
        for (let x = 0; x <= splitX; x += 2) {
          const y = mid + Math.sin(x * 0.16 - phase) * amp;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      } else if (style === 'waveform' || style === 'live') {
        const bars = getWaveformSeed(trackKey(currentTrack()) || 'nexory');
        const gap = w / bars.length;
        const bw = Math.max(2, gap * 0.52);
        for (let i = 0; i < bars.length; i++) {
          const x = i * gap + (gap - bw) / 2;
          let amp = bars[i];
          if (style === 'live' && playing) {
            amp = Math.max(0.18, Math.min(1, amp * (0.72 + 0.36 * Math.sin(t * 2.4 + i * 0.55))));
          }
          const bh = Math.max(4, amp * (h - 6));
          const played = (i + 0.5) / bars.length <= pct;
          roundRect(ctx, x, mid - bh / 2, bw, bh, bw / 2, played ? '#ffffff' : 'rgba(255,255,255,0.28)');
        }
      } else {
        // classic
        roundRect(ctx, 0, mid - 2, w, 4, 2, 'rgba(255,255,255,0.24)');
        if (splitX > 1) roundRect(ctx, 0, mid - 2, splitX, 4, 2, '#ffffff');
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(Math.max(5, Math.min(w - 5, splitX)), mid, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    requestAnimationFrame(drawFullSeekbar);
  }

  function roundRect(ctx, x, y, w, h, r, fill) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  }

  // ===== AUDIO FX MODAL =====
  function renderAudioFxModal() {
    const s = AudioFX.load();
    qsa('#fx-speed-pills .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.speed === s.speedMode));
    $('fx-custom-speed-wrap').classList.toggle('hidden', s.speedMode !== 'custom');
    $('range-fx-speed').value = s.customSpeed;
    $('val-fx-speed').textContent = `${Number(s.customSpeed).toFixed(2)}×`;
    setSliderFill($('range-fx-speed'), $('fill-fx-speed'));

    $('fx-eq-presets').innerHTML = Object.entries(AudioFX.PRESETS).map(([k, v]) => `
      <button class="seg-btn ${s.eqPreset === k ? 'active' : ''}" data-eqpreset="${k}" style="padding:5px 10px;font-size:12px">
        ${escHtml(v.label)}
      </button>`).join('');

    const labels = ['60', '150', '400', '1k', '2.4k', '15k'];
    $('fx-eq-bars').innerHTML = AudioFX.FREQS.map((_, i) => {
      const db = s.gains[i] || 0;
      const pct = ((db + 12) / 24) * 100;
      return `
        <div class="eq-col">
          <div class="eq-db" id="eq-db-${i}">${db > 0 ? '+' : ''}${db} dB</div>
          <div class="eq-track" data-eq-band="${i}">
            <div class="eq-zero-line"></div>
            <div class="eq-track-fill" id="eq-fill-${i}" style="height:${pct}%"></div>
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
    const parts = [];
    if (s.speedMode !== 'default') parts.push(`Скорость: ${s.speedMode}`);
    if (s.eqPreset !== 'neutral') parts.push(`EQ: ${AudioFX.PRESETS[s.eqPreset]?.label || 'Свой'}`);
    if (s.spaceMode !== 'normal') parts.push(s.spaceMode.toUpperCase());
    if (s.reverb > 0) parts.push(`Reverb ${s.reverb}%`);
    const el = $('fx-summary-text');
    if (el) el.textContent = parts.length ? parts.join(' • ') : 'Стандартные настройки (без эффектов)';
  }

  // ===== MODALS =====
  function openModal(id) { $(id)?.classList.add('open'); }
  function closeModal(id) { $(id)?.classList.remove('open'); }

  function openAddToPlaylistModal(track) {
    if (!track) return;
    st.pendingAddTrack = track;
    $('add-pl-track-name').textContent = `${track.title} — ${track.artist}`;
    const pls = NexoryStore.get().playlists || [];
    $('add-pl-list').innerHTML = pls.length
      ? pls.map((p) => `
          <button class="pl-pick-row" data-pick-pl="${escHtml(p.id)}">
            <span style="font-weight:600;font-size:13.5px">${escHtml(p.name)}</span>
            <span style="font-size:12px;color:var(--text-tertiary)">${(p.tracks || []).length} треков</span>
          </button>`).join('')
      : `<div style="font-size:13px;color:var(--text-tertiary);padding:8px 0">Плейлистов пока нет — создай ниже</div>`;
    $('quick-pl-name').value = '';
    openModal('modal-add-pl');
  }

  // ===== SETTINGS: SERVICES =====
  function loadServiceInputs() {
    const cfg = NexoryStore.get();
    $('inp-ym-token').value = cfg.yandexToken || '';
    $('inp-vk-token').value = cfg.vkToken || '';
    $('inp-sc-id').value = cfg.scClientId || '';
    $('inp-gw-url').value = cfg.gatewayUrl || NexoryStore.DEFAULT_GW_URL;
    $('inp-gw-secret').value = cfg.gatewaySecret || NexoryStore.DEFAULT_GW_SECRET;
    syncAppearanceControls();
  }

  function saveServiceInputs() {
    NexoryStore.patch({
      yandexToken: $('inp-ym-token').value.trim(),
      vkToken: $('inp-vk-token').value.trim(),
      scClientId: $('inp-sc-id').value.trim(),
      gatewayUrl: $('inp-gw-url').value.trim() || NexoryStore.DEFAULT_GW_URL,
      gatewaySecret: $('inp-gw-secret').value.trim() || NexoryStore.DEFAULT_GW_SECRET,
    });
    $('services-status').textContent = 'Сохранено';
    toast('Настройки сервисов сохранены');
    prefetchHomeWave();
  }

  // ===== LOTTIE DUCK =====
  function initLottieDucks() {
    if (!window.lottie) return;
    for (const id of ['duck-lib', 'duck-search']) {
      const el = $(id);
      if (!el) continue;
      try {
        window.lottie.loadAnimation({
          container: el,
          renderer: 'svg',
          loop: true,
          autoplay: true,
          path: 'assets/dotify/duck.json',
        });
      } catch {}
    }
  }

  // ===== EVENT WIRING =====
  function bindEvents() {
    // Window controls & Tauri v2 drag
    $('btn-win-min').onclick = () => NexoryDesktop.winAction('minimize');
    $('btn-win-max').onclick = () => NexoryDesktop.winAction('maximize');
    $('btn-win-close').onclick = () => NexoryDesktop.winAction('close');

    for (const dragEl of [$('win-drag-strip'), document.querySelector('.fp-top-bar'), $('mini-window')]) {
      if (!dragEl) continue;
      dragEl.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        if (e.target.closest('button, input, a, .fp-top-tools, .mini-ctrls')) return;
        NexoryDesktop.winAction('start-drag');
      });
    }
    $('win-drag-strip').addEventListener('dblclick', () => NexoryDesktop.winAction('maximize'));

    // Compact Mini-player toggle
    const toggleMini = async () => {
      const mini = await NexoryDesktop.winAction('toggle-mini');
      document.body.classList.toggle('mini-mode', Boolean(mini));
    };
    $('btn-dock-mini').onclick = toggleMini;
    $('mini-expand').onclick = toggleMini;

    // Left icon rail
    qsa('.rail-btn[data-view]').forEach((b) => {
      b.onclick = () => {
        st.openPlaylistId = null;
        switchView(b.dataset.view);
      };
    });
    $('rail-logo-btn').onclick = () => switchView('home');
    $('rail-wave-btn').onclick = () => { renderMoodModal(); openModal('modal-wave'); };

    // Home Hero
    $('btn-wave-play').onclick = () => startMyWave(false);
    $('hero-wave-box').onclick = () => startMyWave(false);
    $('btn-wave-tune').onclick = () => { renderMoodModal(); openModal('modal-wave'); };
    $('hero-mood-sub').onclick = () => { renderMoodModal(); openModal('modal-wave'); };
    $('btn-open-recent').onclick = () => { st.libTab = 'likes'; switchView('library'); };

    // Home delegation (Recent + Carousels)
    $('home-recent-grid').onclick = (e) => {
      const addBtn = e.target.closest('[data-add-recent]');
      const recent = (NexoryStore.get().recent || []).slice(0, 20);
      if (addBtn) {
        e.stopPropagation();
        openAddToPlaylistModal(recent[Number(addBtn.dataset.addRecent)]);
        return;
      }
      const item = e.target.closest('[data-recent-idx]');
      if (item) playQueue(recent, Number(item.dataset.recentIdx), false);
    };

    for (const row of [$('home-releases-row'), $('home-similar-row')]) {
      row.addEventListener('wheel', (e) => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          e.preventDefault();
          row.scrollLeft += e.deltaY * 1.1;
        }
      }, { passive: false });
      row.onclick = (e) => {
        const card = e.target.closest('.cover-card');
        if (!card) return;
        const cfg = NexoryStore.get();
        const pool = st.waveTracks.length ? st.waveTracks : (cfg.likes.length ? cfg.likes : cfg.recent);
        const list = card.dataset.cardGroup === 'rel'
          ? pool.slice(0, 12)
          : (pool.length > 10 ? pool.slice(8, 20) : (cfg.likes || []).slice(0, 12));
        playQueue(list, Number(card.dataset.cardIdx), card.dataset.cardGroup === 'rel' && st.waveTracks.length > 0);
      };
    }

    // Wave Mood Modal
    $('wave-mood-grid').onclick = (e) => {
      const btn = e.target.closest('[data-mood]');
      if (!btn) return;
      const id = btn.dataset.mood;
      NexoryStore.patch({ waveMood: id });
      if (st.waveEngine) st.waveEngine.setMood(id);
      updateHeroGreeting();
      renderMoodModal();
      closeModal('modal-wave');
      if (st.isWaveQueue) startMyWave(true);
      else toast(`Волна: ${(DotifyWaveEngine.MOODS.find((m) => m.id === id) || {}).label || id}`);
    };

    // Search
    let searchDebounce = null;
    $('search-input').addEventListener('input', (e) => {
      clearTimeout(searchDebounce);
      const val = e.target.value;
      $('btn-search-clear').classList.toggle('hidden', !val.trim());
      searchDebounce = setTimeout(() => runSearch(val), 420);
    });
    $('search-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        clearTimeout(searchDebounce);
        runSearch(e.target.value);
      }
    });
    $('btn-search-clear').onclick = () => {
      $('search-input').value = '';
      runSearch('');
      $('search-input').focus();
    };
    $('search-source-pills').onclick = (e) => {
      const btn = e.target.closest('[data-src]');
      if (!btn) return;
      st.searchSource = btn.dataset.src;
      qsa('#search-source-pills .pill-tab').forEach((b) => b.classList.toggle('active', b === btn));
      if ($('search-input').value.trim()) runSearch($('search-input').value);
    };
    $('search-history-chips').onclick = (e) => {
      const chip = e.target.closest('[data-hq]');
      if (!chip) return;
      $('search-input').value = chip.dataset.hq;
      runSearch(chip.dataset.hq);
    };
    $('btn-clear-history').onclick = () => {
      NexoryStore.patch({ searchHistory: [] });
      renderSearchHistory();
    };

    // Shared Track List delegation (Search, Likes, Playlist Detail)
    const handleTrackListClick = (e) => {
      const actBtn = e.target.closest('[data-act]');
      const row = e.target.closest('.track-row');
      if (!row && !actBtn) return;
      const listType = (actBtn || row).dataset.listType || row?.dataset.listType;
      const idx = Number((actBtn || row).dataset.idx);
      const cfg = NexoryStore.get();
      let list = [];
      if (listType === 'search') list = st.searchResults;
      else if (listType === 'likes') list = cfg.likes || [];
      else if (listType === 'playlist') {
        const pl = (cfg.playlists || []).find((p) => p.id === st.openPlaylistId);
        list = pl ? pl.tracks || [] : [];
      }
      const track = list[idx];
      if (!track) return;

      if (actBtn) {
        e.stopPropagation();
        const act = actBtn.dataset.act;
        if (act === 'add') openAddToPlaylistModal(track);
        else if (act === 'like') toggleLike(track);
        else if (act === 'remove' && listType === 'playlist') {
          const pls = (cfg.playlists || []).map((p) => (
            p.id === st.openPlaylistId ? { ...p, tracks: p.tracks.filter((_, j) => j !== idx) } : p
          ));
          NexoryStore.patch({ playlists: pls });
          renderPlaylistDetail();
          toast('Трек удалён из плейлиста');
        }
        return;
      }
      playQueue(list, idx, false);
    };
    $('search-results').onclick = handleTrackListClick;
    $('lib-likes-list').onclick = handleTrackListClick;
    $('pl-detail-tracks').onclick = handleTrackListClick;

    // Library tabs & actions
    $('lib-tabs').onclick = (e) => {
      const btn = e.target.closest('[data-ltab]');
      if (!btn) return;
      st.libTab = btn.dataset.ltab;
      renderLibrary();
    };
    $('btn-lib-sort').onclick = () => {
      const order = ['newest', 'alpha', 'count'];
      st.libSort = order[(order.indexOf(st.libSort) + 1) % order.length];
      renderLibrary();
    };
    $('lib-playlists-grid').onclick = (e) => {
      const likesCard = e.target.closest('[data-open-likes]');
      if (likesCard) { st.libTab = 'likes'; renderLibrary(); return; }
      const plCard = e.target.closest('[data-open-pl]');
      if (plCard) { st.openPlaylistId = plCard.dataset.openPl; renderPlaylistDetail(); }
    };
    $('btn-pl-back').onclick = () => { st.openPlaylistId = null; renderLibrary(); };
    $('btn-pl-play-all').onclick = () => {
      const pl = (NexoryStore.get().playlists || []).find((p) => p.id === st.openPlaylistId);
      if (pl?.tracks?.length) playQueue(pl.tracks, 0, false);
    };
    $('btn-pl-shuffle').onclick = () => {
      const pl = (NexoryStore.get().playlists || []).find((p) => p.id === st.openPlaylistId);
      if (!pl?.tracks?.length) return;
      st.shuffle = true;
      syncModeButtons();
      playQueue(pl.tracks, Math.floor(Math.random() * pl.tracks.length), false);
    };
    $('btn-new-playlist').onclick = () => {
      st.plModalMode = 'create';
      $('modal-pl-name-title').textContent = 'Новый плейлист';
      $('inp-pl-modal-name').value = '';
      openModal('modal-pl-name');
      setTimeout(() => $('inp-pl-modal-name').focus(), 40);
    };
    $('btn-pl-rename').onclick = () => {
      const pl = (NexoryStore.get().playlists || []).find((p) => p.id === st.openPlaylistId);
      if (!pl) return;
      st.plModalMode = 'rename';
      $('modal-pl-name-title').textContent = 'Переименовать плейлист';
      $('inp-pl-modal-name').value = pl.name || '';
      openModal('modal-pl-name');
      setTimeout(() => $('inp-pl-modal-name').focus(), 40);
    };
    $('btn-pl-modal-ok').onclick = () => {
      const name = $('inp-pl-modal-name').value.trim();
      if (!name) return;
      const cfg = NexoryStore.get();
      if (st.plModalMode === 'create') {
        const pl = { id: `pl_${Date.now()}`, name, tracks: [] };
        NexoryStore.patch({ playlists: [pl, ...(cfg.playlists || [])] });
        toast(`Плейлист «${name}» создан`);
      } else if (st.plModalMode === 'rename' && st.openPlaylistId) {
        const pls = (cfg.playlists || []).map((p) => (p.id === st.openPlaylistId ? { ...p, name } : p));
        NexoryStore.patch({ playlists: pls });
        toast('Плейлист переименован');
      }
      closeModal('modal-pl-name');
      renderLibrary();
    };
    $('btn-pl-delete').onclick = () => {
      if (!st.openPlaylistId) return;
      const cfg = NexoryStore.get();
      NexoryStore.patch({ playlists: (cfg.playlists || []).filter((p) => p.id !== st.openPlaylistId) });
      st.openPlaylistId = null;
      toast('Плейлист удалён');
      renderLibrary();
    };

    // Import playlist URL & JSON backup
    $('btn-import-run').onclick = async () => {
      const url = $('import-url-input').value.trim();
      if (!url) return;
      $('import-status').textContent = 'Импортируем треки...';
      try {
        const pl = await NexoryApi.importPlaylist(url);
        if (!pl?.tracks?.length) throw new Error('Не удалось найти треки по ссылке');
        const cfg = NexoryStore.get();
        const saved = { id: pl.id || `pl_${Date.now()}`, name: pl.name || 'Импортированный плейлист', tracks: pl.tracks };
        NexoryStore.patch({ playlists: [saved, ...(cfg.playlists || [])] });
        $('import-url-input').value = '';
        $('import-status').textContent = `Готово: ${saved.name} (${saved.tracks.length} треков)`;
        toast(`Импортировано: ${saved.tracks.length} треков`);
        st.openPlaylistId = saved.id;
        renderPlaylistDetail();
      } catch (e) {
        $('import-status').textContent = e.message || 'Ошибка импорта';
        toast(e.message || 'Ошибка импорта');
      }
    };

    $('btn-export-json').onclick = () => {
      const cfg = NexoryStore.get();
      const blob = new Blob([JSON.stringify({ likes: cfg.likes, playlists: cfg.playlists, recent: cfg.recent }, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `nexory-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      toast('Бэкап экспортирован');
    };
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
        toast('Медиатека восстановлена из JSON');
        st.libTab = 'all';
        renderLibrary();
      } catch {
        toast('Некорректный JSON файл');
      }
      e.target.value = '';
    };

    // Add to playlist modal
    $('add-pl-list').onclick = (e) => {
      const row = e.target.closest('[data-pick-pl]');
      if (!row || !st.pendingAddTrack) return;
      const pid = row.dataset.pickPl;
      const cfg = NexoryStore.get();
      const k = trackKey(st.pendingAddTrack);
      const pls = (cfg.playlists || []).map((p) => {
        if (p.id !== pid) return p;
        if ((p.tracks || []).some((x) => trackKey(x) === k)) return p;
        return { ...p, tracks: [st.pendingAddTrack, ...(p.tracks || [])] };
      });
      NexoryStore.patch({ playlists: pls });
      closeModal('modal-add-pl');
      toast('Трек добавлен в плейлист');
      if (st.view === 'library') renderLibrary();
    };
    $('btn-quick-pl-create').onclick = () => {
      const name = $('quick-pl-name').value.trim();
      if (!name || !st.pendingAddTrack) return;
      const cfg = NexoryStore.get();
      const pl = { id: `pl_${Date.now()}`, name, tracks: [st.pendingAddTrack] };
      NexoryStore.patch({ playlists: [pl, ...(cfg.playlists || [])] });
      closeModal('modal-add-pl');
      toast(`Создан плейлист «${name}»`);
      if (st.view === 'library') renderLibrary();
    };

    // Dock & Full-Player playback controls
    $('btn-play').onclick = togglePlayPause;
    $('fp-btn-play').onclick = togglePlayPause;
    $('mini-play').onclick = togglePlayPause;
    $('btn-next').onclick = () => nextTrack(false);
    $('fp-btn-next').onclick = () => nextTrack(false);
    $('mini-next').onclick = () => nextTrack(false);
    $('btn-prev').onclick = prevTrack;
    $('fp-btn-prev').onclick = prevTrack;
    $('mini-prev').onclick = prevTrack;

    const cycleRepeat = () => {
      const order = ['off', 'all', 'one'];
      st.repeat = order[(order.indexOf(st.repeat) + 1) % order.length];
      syncModeButtons();
      toast(st.repeat === 'one' ? 'Повтор трека' : (st.repeat === 'all' ? 'Повтор очереди' : 'Повтор выключен'));
    };
    $('btn-repeat').onclick = cycleRepeat;
    $('fp-btn-repeat').onclick = cycleRepeat;

    const toggleShuffle = () => {
      st.shuffle = !st.shuffle;
      syncModeButtons();
      toast(st.shuffle ? 'Перемешивание включено' : 'Перемешивание выключено');
    };
    $('btn-shuffle').onclick = toggleShuffle;
    $('fp-btn-shuffle').onclick = toggleShuffle;

    $('btn-dock-like').onclick = () => toggleLike(currentTrack());
    $('fp-btn-like').onclick = () => toggleLike(currentTrack());
    $('btn-dock-add').onclick = () => openAddToPlaylistModal(currentTrack());
    $('fp-btn-add').onclick = () => openAddToPlaylistModal(currentTrack());

    // Volume
    audio.volume = st.lastVolume;
    $('vol-slider').oninput = (e) => {
      const v = Number(e.target.value);
      audio.volume = v;
      if (v > 0) st.lastVolume = v;
    };
    $('btn-mute').onclick = () => {
      if (audio.volume > 0) {
        st.lastVolume = audio.volume;
        audio.volume = 0;
      } else {
        audio.volume = st.lastVolume || 0.9;
      }
      $('vol-slider').value = audio.volume;
    };

    // Dock progress seek (with 280ms jump easing)
    $('dock-progress-hit').onclick = (e) => {
      if (!audio.duration) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const fill = $('dock-progress-fill');
      fill.classList.add('jump');
      audio.currentTime = pct * audio.duration;
      fill.style.width = `${pct * 100}%`;
      setTimeout(() => fill.classList.remove('jump'), 290);
    };

    // Full-Player canvas seekbar drag/click
    const seekFromEvent = (e) => {
      if (!audio.duration) return;
      const rect = $('fp-seek-wrap').getBoundingClientRect();
      const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      audio.currentTime = pct * audio.duration;
    };
    $('fp-seek-wrap').addEventListener('pointerdown', (e) => {
      st.seekScrubbing = true;
      $('fp-seek-wrap').setPointerCapture(e.pointerId);
      seekFromEvent(e);
    });
    $('fp-seek-wrap').addEventListener('pointermove', (e) => {
      if (st.seekScrubbing) seekFromEvent(e);
    });
    $('fp-seek-wrap').addEventListener('pointerup', () => { st.seekScrubbing = false; });

    // Open/Close Full-Player, Queue, Lyrics, FX
    $('dock-cover-btn').onclick = () => openFullPlayer(false);
    $('dock-track-meta').onclick = () => openFullPlayer(false);
    $('btn-dock-lyrics').onclick = () => openFullPlayer(true);
    $('btn-fp-close').onclick = closeFullPlayer;
    $('btn-fp-lyrics').onclick = () => {
      st.lyricsOpen = !st.lyricsOpen;
      $('full-player').classList.toggle('lyrics-on', st.lyricsOpen);
      $('btn-fp-lyrics').classList.toggle('active', st.lyricsOpen);
      if (st.lyricsOpen) loadLyricsForCurrent();
    };
    $('btn-fp-mode').onclick = () => {
      const cur = NexoryStore.get().fpMode || 'standard';
      const idx = FP_MODES.findIndex((m) => m.id === cur);
      const next = FP_MODES[(idx + 1) % FP_MODES.length];
      NexoryStore.patch({ fpMode: next.id });
      applyAppearance();
    };
    $('fp-lyrics-box').onclick = (e) => {
      const line = e.target.closest('.lyric-line');
      if (!line) return;
      const sec = Number(line.dataset.ltime);
      if (Number.isFinite(sec)) {
        audio.currentTime = sec;
        if (audio.paused) audio.play().catch(() => {});
      }
    };

    const toggleQueue = () => $('queue-drawer').classList.toggle('open');
    $('btn-dock-queue').onclick = toggleQueue;
    $('btn-fp-queue').onclick = () => { closeFullPlayer(); $('queue-drawer').classList.add('open'); };
    $('btn-queue-close').onclick = () => $('queue-drawer').classList.remove('open');
    $('queue-list').onclick = (e) => {
      const item = e.target.closest('[data-q-idx]');
      if (!item) return;
      st.queueIdx = Number(item.dataset.qIdx);
      loadCurrentTrack(true);
      renderQueue();
    };

    const openFx = () => { renderAudioFxModal(); openModal('modal-fx'); };
    $('btn-dock-fx').onclick = openFx;
    $('btn-fp-fx').onclick = openFx;
    $('btn-open-fx-settings').onclick = openFx;

    // AudioFX interactions
    $('fx-speed-pills').onclick = (e) => {
      const b = e.target.closest('[data-speed]');
      if (!b) return;
      AudioFX.attach(audio);
      AudioFX.setSpeed(b.dataset.speed, audio);
      renderAudioFxModal();
    };
    $('range-fx-speed').oninput = (e) => {
      const v = Number(e.target.value);
      AudioFX.setSpeed('custom', audio, v);
      $('val-fx-speed').textContent = `${v.toFixed(2)}×`;
      setSliderFill(e.target, $('fill-fx-speed'));
      updateFxSummary();
    };
    $('fx-eq-presets').onclick = (e) => {
      const b = e.target.closest('[data-eqpreset]');
      if (!b) return;
      AudioFX.attach(audio);
      AudioFX.setPreset(b.dataset.eqpreset);
      renderAudioFxModal();
    };
    $('fx-eq-bars').addEventListener('pointerdown', (e) => {
      const track = e.target.closest('[data-eq-band]');
      if (!track) return;
      AudioFX.attach(audio);
      const band = Number(track.dataset.eqBand);
      const updateFromY = (ev) => {
        const rect = track.getBoundingClientRect();
        const pct = Math.max(0, Math.min(1, 1 - (ev.clientY - rect.top) / rect.height));
        const db = Math.round(pct * 24 - 12);
        AudioFX.setBand(band, db);
        $(`eq-db-${band}`).textContent = `${db > 0 ? '+' : ''}${db} dB`;
        $(`eq-fill-${band}`).style.height = `${((db + 12) / 24) * 100}%`;
        qsa('#fx-eq-presets .seg-btn').forEach((b) => b.classList.remove('active'));
        updateFxSummary();
      };
      track.setPointerCapture(e.pointerId);
      updateFromY(e);
      const move = (ev) => updateFromY(ev);
      const up = () => {
        track.removeEventListener('pointermove', move);
        track.removeEventListener('pointerup', up);
      };
      track.addEventListener('pointermove', move);
      track.addEventListener('pointerup', up);
    });
    $('fx-space-pills').onclick = (e) => {
      const b = e.target.closest('[data-space]');
      if (!b) return;
      AudioFX.attach(audio);
      AudioFX.setSpace(b.dataset.space);
      renderAudioFxModal();
    };
    $('range-fx-reverb').oninput = (e) => {
      AudioFX.attach(audio);
      AudioFX.setReverb(Number(e.target.value));
      $('val-fx-reverb').textContent = `${e.target.value}%`;
      setSliderFill(e.target, $('fill-fx-reverb'));
      updateFxSummary();
    };
    $('btn-fx-reset').onclick = () => {
      AudioFX.setSpeed('default', audio, 1.0);
      AudioFX.setPreset('neutral');
      AudioFX.setSpace('normal');
      AudioFX.setReverb(0);
      AudioFX.save();
      renderAudioFxModal();
      toast('AudioFX сброшен');
    };
    $('btn-fx-save').onclick = () => {
      AudioFX.save();
      closeModal('modal-fx');
      toast('AudioFX сохранён');
    };

    // Settings navigation & controls
    $('settings-nav').onclick = (e) => {
      const btn = e.target.closest('[data-spane]');
      if (!btn) return;
      qsa('.settings-nav-btn').forEach((b) => b.classList.toggle('active', b === btn));
      qsa('.settings-pane').forEach((p) => p.classList.toggle('active', p.id === `spane-${btn.dataset.spane}`));
    };
    $('theme-mode-bar').onclick = (e) => {
      const b = e.target.closest('[data-tmode]');
      if (!b) return;
      NexoryStore.patch({ themeMode: b.dataset.tmode });
      applyAppearance();
    };
    $('themes-grid').onclick = (e) => {
      const c = e.target.closest('[data-tgroup]');
      if (!c) return;
      NexoryStore.patch({ themeGroup: c.dataset.tgroup });
      applyAppearance();
    };
    $('fonts-grid').onclick = (e) => {
      const b = e.target.closest('[data-font]');
      if (!b) return;
      NexoryStore.patch({ font: b.dataset.font });
      applyAppearance();
    };
    $('rounding-grid').onclick = (e) => {
      const b = e.target.closest('[data-round]');
      if (!b) return;
      NexoryStore.patch({ rounding: b.dataset.round });
      applyAppearance();
    };
    $('fp-mode-grid').onclick = (e) => {
      const b = e.target.closest('[data-fpmode]');
      if (!b) return;
      NexoryStore.patch({ fpMode: b.dataset.fpmode });
      applyAppearance();
    };
    $('seek-styles-grid').onclick = (e) => {
      const c = e.target.closest('[data-seekstyle]');
      if (!c) return;
      NexoryStore.patch({ seekStyle: c.dataset.seekstyle });
      syncAppearanceControls();
      toast('Стиль ползунка обновлён');
    };
    $('api-mode-grid').onclick = (e) => {
      const b = e.target.closest('[data-apimode]');
      if (!b) return;
      NexoryStore.patch({ apiMode: b.dataset.apimode });
      syncAppearanceControls();
    };

    $('range-font-size').oninput = (e) => {
      NexoryStore.patch({ fontSize: Number(e.target.value) });
      applyAppearance();
    };
    $('range-glass-blur').oninput = (e) => {
      NexoryStore.patch({ glassBlur: Number(e.target.value) });
      applyAppearance();
    };
    $('range-glass-opacity').oninput = (e) => {
      NexoryStore.patch({ glassOpacity: Number(e.target.value) });
      applyAppearance();
    };

    // Service token checks
    $('btn-save-services').onclick = saveServiceInputs;
    $('btn-check-ym').onclick = async () => {
      const tok = $('inp-ym-token').value.trim();
      if (!tok) return toast('Вставь токен Яндекса');
      try {
        const login = await NexoryApi.validateYandex(tok);
        NexoryStore.patch({ yandexToken: tok });
        toast(`Яндекс подключён: ${login}`);
        prefetchHomeWave();
      } catch (e) {
        toast(e.message);
      }
    };
    $('btn-check-vk').onclick = async () => {
      const tok = $('inp-vk-token').value.trim();
      if (!tok) return toast('Вставь токен VK');
      try {
        const name = await NexoryApi.validateVk(tok);
        NexoryStore.patch({ vkToken: tok });
        toast(`VK подключён: ${name}`);
      } catch (e) {
        toast(e.message);
      }
    };
    $('btn-discover-sc').onclick = async () => {
      toast('Ищем SoundCloud Client ID...');
      try {
        const cid = await NexoryApi.discoverScClientId();
        $('inp-sc-id').value = cid;
        NexoryStore.patch({ scClientId: cid });
        toast('SoundCloud Client ID найден');
      } catch (e) {
        toast(e.message);
      }
    };

    // Modal backdrops & close buttons
    qsa('[data-close-modal]').forEach((b) => {
      b.onclick = () => closeModal(b.dataset.closeModal);
    });
    qsa('.modal-backdrop').forEach((m) => {
      m.addEventListener('click', (e) => {
        if (e.target === m) m.classList.remove('open');
      });
    });

    // Audio element events
    audio.addEventListener('play', () => { syncPlayIcons(); refreshActiveHighlights(); });
    audio.addEventListener('pause', () => { syncPlayIcons(); refreshActiveHighlights(); });
    audio.addEventListener('ended', () => nextTrack(true));
    audio.addEventListener('timeupdate', () => {
      const dur = audio.duration || 0;
      const cur = audio.currentTime || 0;
      const pct = dur > 0 ? Math.min(100, (cur / dur) * 100) : 0;
      $('dock-progress-fill').style.width = `${pct}%`;
      $('mini-progress-fill').style.width = `${pct}%`;
      $('fp-cur-time').textContent = fmtTime(cur);
      $('fp-dur-time').textContent = fmtTime(dur);
      syncLyricsHighlight();
    });

    // Global Tauri media keys
    NexoryDesktop.onMediaKey((key) => {
      if (key === 'toggle') togglePlayPause();
      else if (key === 'next') nextTrack(false);
      else if (key === 'prev') prevTrack();
    });

    // Browser MediaSession actions
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.setActionHandler('play', () => audio.play().catch(() => {}));
        navigator.mediaSession.setActionHandler('pause', () => audio.pause());
        navigator.mediaSession.setActionHandler('nexttrack', () => nextTrack(false));
        navigator.mediaSession.setActionHandler('previoustrack', () => prevTrack());
      } catch {}
    }

    // Desktop keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      const tag = document.activeElement?.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA';
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        closeFullPlayer();
        switchView('search');
        return;
      }
      if (e.key === 'Escape') {
        qsa('.modal-backdrop.open').forEach((m) => m.classList.remove('open'));
        $('queue-drawer').classList.remove('open');
        closeFullPlayer();
        return;
      }
      if (typing) return;
      if (e.code === 'Space') { e.preventDefault(); togglePlayPause(); }
      else if (e.key === 'ArrowRight' && audio.duration) { audio.currentTime = Math.min(audio.duration, audio.currentTime + 5); }
      else if (e.key === 'ArrowLeft' && audio.duration) { audio.currentTime = Math.max(0, audio.currentTime - 5); }
      else if (e.key.toLowerCase() === 'f') { st.fpOpen ? closeFullPlayer() : openFullPlayer(null); }
      else if (e.key.toLowerCase() === 'l') { toggleLike(currentTrack()); }
      else if (e.key.toLowerCase() === 'q') { toggleQueue(); }
      else if (e.key.toLowerCase() === 'e') { openFx(); }
    });
  }

  // ===== BOOT =====
  function init() {
    renderFontsAndSeekStyles();
    applyAppearance();
    updateHeroGreeting();
    AudioFX.load();
    updateFxSummary();

    st.waveEngine = DotifyWaveEngine.mount(
      $('wave-canvas'),
      $('wave-glow-canvas'),
      () => !audio.paused
    );
    st.waveEngine.setMood(NexoryStore.get().waveMood || 'default');

    initLottieDucks();
    bindEvents();
    renderHomeSections();
    renderQueue();
    syncPlayIcons();
    syncModeButtons();
    requestAnimationFrame(drawFullSeekbar);
    prefetchHomeWave();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
