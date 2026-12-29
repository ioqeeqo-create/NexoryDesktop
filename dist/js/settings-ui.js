// ===== NEXORY SETTINGS, KEYBINDS, CUSTOM PRESETS & THEME BUILDER MODULE (1:1 DOTIFY PARITY) =====
(() => {
  'use strict';

  const STYLE_ID = 'nexory-settings-ui-styles';

  const FONT_CATEGORIES = [
    { id: 'all', label: 'Все' },
    { id: 'system', label: 'Система' },
    { id: 'modern', label: 'Модерн' },
    { id: 'serif', label: 'Засечки' },
    { id: 'mono', label: 'Моно' },
  ];

  const DOTIFY_FONTS = [
    // Default & Modern
    { id: 'Unbounded + Inter', label: 'Unbounded + Inter', family: "'Unbounded', 'Inter', sans-serif", category: 'modern' },
    { id: 'Unbounded', label: 'Unbounded', family: "'Unbounded', sans-serif", category: 'modern' },
    { id: 'YS Text', label: 'YS Text (Яндекс)', family: "'YS Text', sans-serif", category: 'modern' },
    { id: 'YS Display', label: 'YS Display', family: "'YS Display', 'YS Text', sans-serif", category: 'modern' },
    { id: 'MedeoSans', label: 'Medeo Sans', family: "'MedeoSans', sans-serif", category: 'modern' },
    { id: 'Inter', label: 'Inter', family: "'Inter Variable', 'Inter', sans-serif", category: 'modern' },
    { id: 'Montserrat', label: 'Montserrat', family: "'Montserrat', sans-serif", category: 'modern' },
    { id: 'Manrope', label: 'Manrope', family: "'Manrope', sans-serif", category: 'modern' },
    { id: 'Rubik', label: 'Rubik', family: "'Rubik', sans-serif", category: 'modern' },
    { id: 'Orbitron', label: 'Orbitron', family: "'Orbitron', sans-serif", category: 'modern' },
    { id: 'Monoton', label: 'Monoton', family: "'Monoton', cursive, sans-serif", category: 'modern' },
    { id: 'Russo One', label: 'Russo One', family: "'Russo One', sans-serif", category: 'modern' },
    { id: 'Pacifico', label: 'Pacifico', family: "'Pacifico', cursive", category: 'modern' },
    { id: 'Lobster', label: 'Lobster', family: "'Lobster', cursive", category: 'modern' },
    { id: 'Caveat', label: 'Caveat', family: "'Caveat', cursive", category: 'modern' },
    { id: 'Amatic SC', label: 'Amatic SC', family: "'Amatic SC', cursive", category: 'modern' },
    { id: 'Rubik Beastly', label: 'Rubik Beastly', family: "'Rubik Beastly', cursive", category: 'modern' },
    { id: 'Rubik Spray Paint', label: 'Rubik Spray Paint', family: "'Rubik Spray Paint', cursive", category: 'modern' },

    // System
    { id: 'Segoe UI', label: 'Segoe UI', family: "'Segoe UI', Arial, sans-serif", category: 'system' },
    { id: 'Roboto', label: 'Roboto', family: "'Roboto', Arial, sans-serif", category: 'system' },
    { id: 'Arial', label: 'Arial', family: 'Arial, sans-serif', category: 'system' },
    { id: 'Verdana', label: 'Verdana', family: 'Verdana, sans-serif', category: 'system' },
    { id: 'Tahoma', label: 'Tahoma', family: 'Tahoma, sans-serif', category: 'system' },

    // Serif
    { id: 'Georgia', label: 'Georgia', family: 'Georgia, serif', category: 'serif' },
    { id: 'Times New Roman', label: 'Times New Roman', family: "'Times New Roman', Times, serif", category: 'serif' },
    { id: 'Palatino', label: 'Palatino', family: "'Palatino Linotype', 'Book Antiqua', Palatino, serif", category: 'serif' },

    // Monospace
    { id: 'VT323', label: 'VT323', family: "'VT323', monospace", category: 'mono' },
    { id: 'Press Start 2P', label: 'Press Start 2P', family: "'Press Start 2P', monospace", category: 'mono' },
    { id: 'MedeoMono', label: 'Medeo Mono', family: "'MedeoMono', monospace", category: 'mono' },
    { id: 'MedeoPixel', label: 'Medeo Pixel', family: "'MedeoPixel', monospace", category: 'mono' },
    { id: 'Consolas', label: 'Consolas', family: 'Consolas, monospace', category: 'mono' },
    { id: 'JetBrains Mono', label: 'JetBrains Mono', family: "'JetBrains Mono', monospace", category: 'mono' },
    { id: 'Fira Code', label: 'Fira Code', family: "'Fira Code', monospace", category: 'mono' },
    { id: 'Courier New', label: 'Courier New', family: "'Courier New', Courier, monospace", category: 'mono' },
  ];

  const KEYBIND_CATEGORIES = [
    { id: 'player', label: 'Плеер' },
    { id: 'navigation', label: 'Навигация' },
    { id: 'window', label: 'Окно и оверлей' },
  ];

  const KEYBIND_DEFS = [
    { id: 'playPause', category: 'player', name: 'Воспроизвести / пауза', desc: 'Начинает или приостанавливает воспроизведение', defaultKey: 'MediaPlayPause' },
    { id: 'next', category: 'player', name: 'Следующий трек', desc: 'Переключает на следующий трек в очереди', defaultKey: 'MediaTrackNext' },
    { id: 'prev', category: 'player', name: 'Предыдущий трек', desc: 'Переключает на предыдущий трек в очереди', defaultKey: 'MediaTrackPrevious' },
    { id: 'seekBackShort', category: 'player', name: 'Назад на 5 секунд', desc: 'Отматывает трек на 5 секунд назад', defaultKey: 'Shift+ArrowLeft' },
    { id: 'seekForwardShort', category: 'player', name: 'Вперёд на 5 секунд', desc: 'Проматывает трек на 5 секунд вперёд', defaultKey: 'Shift+ArrowRight' },
    { id: 'seekBack', category: 'player', name: 'Перемотать назад', desc: 'Отматывает трек на 10 секунд назад', defaultKey: 'Ctrl+ArrowLeft' },
    { id: 'seekForward', category: 'player', name: 'Перемотать вперёд', desc: 'Проматывает трек на 10 секунд вперёд', defaultKey: 'Ctrl+ArrowRight' },
    { id: 'volumeUp', category: 'player', name: 'Увеличить громкость', desc: 'Увеличивает громкость воспроизведения', defaultKey: 'Ctrl+ArrowUp' },
    { id: 'volumeDown', category: 'player', name: 'Уменьшить громкость', desc: 'Уменьшает громкость воспроизведения', defaultKey: 'Ctrl+ArrowDown' },
    { id: 'toggleMute', category: 'player', name: 'Выключить / включить звук', desc: 'Убирает звук и возвращает прежнюю громкость', defaultKey: 'M' },
    { id: 'toggleShuffle', category: 'player', name: 'Перемешивание', desc: 'Включает или выключает перемешивание очереди', defaultKey: 'S' },
    { id: 'cycleRepeat', category: 'player', name: 'Режим повтора', desc: 'Переключает повтор: выключен, трек, очередь', defaultKey: 'R' },
    { id: 'like', category: 'player', name: 'Добавить / убрать лайк', desc: 'Добавляет или убирает лайк у текущего трека', defaultKey: 'L' },

    { id: 'openSearch', category: 'navigation', name: 'Открыть поиск', desc: 'Открывает поиск и ставит курсор в поле', defaultKey: 'Ctrl+K' },
    { id: 'startWave', category: 'navigation', name: 'Запустить Мою волну', desc: 'Включает «Моя волна» с текущими настройками', defaultKey: 'W' },
    { id: 'toggleLyrics', category: 'navigation', name: 'Текст песни', desc: 'Открывает или закрывает караоке текущего трека', defaultKey: 'Ctrl+L' },
    { id: 'toggleQueue', category: 'navigation', name: 'Очередь', desc: 'Открывает или закрывает очередь воспроизведения', defaultKey: 'Ctrl+Q' },
    { id: 'openSettings', category: 'navigation', name: 'Настройки', desc: 'Открывает или закрывает панель настроек', defaultKey: 'Ctrl+Comma' },

    { id: 'toggleOverlay', category: 'window', name: 'Показать / скрыть оверлей', desc: 'Переключает видимость оверлея поверх окон', defaultKey: 'Ctrl+O' },
    { id: 'alwaysOnTop', category: 'window', name: 'Поверх других окон', desc: 'Закрепляет окно Nexory поверх остальных окон', defaultKey: 'Ctrl+T' },
    { id: 'openFx', category: 'window', name: 'AudioFX и эквалайзер', desc: 'Открывает панель эквалайзера и звуковых эффектов', defaultKey: 'E' },
  ];

  const DEFAULT_HOTKEYS = KEYBIND_DEFS.reduce((acc, item) => {
    acc[item.id] = item.defaultKey;
    return acc;
  }, { toggle: 'MediaPlayPause' });

  const OVERLAY_POSITIONS = [
    { id: 'top-left', label: 'Сверху слева' },
    { id: 'top-center', label: 'Сверху по центру' },
    { id: 'top-right', label: 'Сверху справа' },
    { id: 'left-center', label: 'Слева по центру' },
    { id: 'center', label: 'По центру' },
    { id: 'right-center', label: 'Справа по центру' },
    { id: 'bottom-left', label: 'Снизу слева' },
    { id: 'bottom-center', label: 'Снизу по центру' },
    { id: 'bottom-right', label: 'Снизу справа' },
  ];

  const EQ_FREQ_LABELS = ['60', '150', '400', '1K', '2.4K', '15K'];
  const MEDIA_KEY_SET = new Set(['mediaplaypause', 'mediatracknext', 'mediatrackprevious']);

  let deps = {};
  const state = {
    initialized: false,
    fontCategory: 'all',
    lastCfg: null,
    lastFx: null,
    recordingAction: null,
    conflictAction: null,
    conflictMessage: '',
    confirmTimers: new Map(),
    overlayPatchSeq: 0,
    customThemeDraft: { name: '', bgHex: '#0a0a0e', accentHex: '#a855f7' },
    boundContainers: new WeakSet(),
    globalListenersBound: false,
  };

  function $(id) {
    return document.getElementById(id);
  }

  function qsa(sel, root = document) {
    return Array.from((root || document).querySelectorAll(sel));
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getCfg() {
    if (state.lastCfg) return state.lastCfg;
    if (window.NexoryStore?.get) return window.NexoryStore.get();
    return {};
  }

  function getFx() {
    if (state.lastFx) return state.lastFx;
    if (window.AudioFX?.getState) return window.AudioFX.getState();
    return {};
  }

  function patchCfg(part) {
    const cur = getCfg();
    state.lastCfg = { ...cur, ...part };
    if (typeof deps.onPatchConfig === 'function') {
      deps.onPatchConfig(part);
    } else if (window.NexoryStore?.patch) {
      window.NexoryStore.patch(part);
    }
    return state.lastCfg;
  }

  function applyAppearance() {
    if (typeof deps.onApplyAppearance === 'function') {
      deps.onApplyAppearance();
    }
  }

  function toast(msg) {
    if (!msg) return;
    if (typeof deps.onToast === 'function') {
      deps.onToast(msg);
    }
  }

  function notifyFxChanged() {
    if (window.AudioFX?.save) window.AudioFX.save();
    state.lastFx = window.AudioFX?.getState ? window.AudioFX.getState() : state.lastFx;
    if (typeof deps.onAudioFxChanged === 'function') {
      deps.onAudioFxChanged(state.lastFx);
    }
  }

  function setSliderFill(inputEl, fillEl) {
    if (!inputEl || !fillEl) return;
    const min = Number(inputEl.min || 0);
    const max = Number(inputEl.max || 100);
    const val = Number(inputEl.value || 0);
    const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
    fillEl.style.width = `${Math.max(0, Math.min(100, pct))}%`;
  }

  function bindRange(id, fillId, valId, val, suffix, decimals = 0) {
    const el = $(id);
    if (!el) return;
    el.value = String(val);
    if ($(valId)) {
      const formatted = decimals > 0 ? Number(val).toFixed(decimals) : String(val);
      $(valId).textContent = `${formatted}${suffix}`;
    }
    setSliderFill(el, $(fillId));
  }

  function getFxRoot() {
    return $('modal-fx') || $('fx-overlay');
  }

  function injectStyles() {
    if (typeof document === 'undefined' || $(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .nx-font-card {
        display: flex; flex-direction: column; align-items: center; justify-content: center;
        gap: 6px; min-width: 102px; flex: 1 1 108px; height: 74px; padding: 8px 10px;
        border-radius: 12px; background: hsl(var(--secondary)); border: 1.5px solid var(--border-subtle);
        color: var(--text-secondary); position: relative; transition: background .15s ease, border-color .15s ease, color .15s ease;
      }
      .nx-font-card:hover { background: var(--bg-hover); color: var(--text-primary); }
      .nx-font-card.active { background: var(--bg-selected); border-color: hsl(var(--primary)); color: var(--text-primary); font-weight: 600; }
      .nx-font-sample { font-size: 22px; line-height: 1.05; }
      .nx-font-name { font-size: 11.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; font-family: var(--font-family, 'YS Text'), sans-serif; }
      .nx-card-del {
        position: absolute; top: -6px; right: -6px; width: 20px; height: 20px; border-radius: 999px;
        background: hsl(var(--popover)); border: 1px solid var(--border-default); color: var(--text-secondary);
        font-size: 11px; line-height: 1; display: flex; align-items: center; justify-content: center;
        opacity: 0; transition: opacity .15s ease, color .15s ease;
      }
      .nx-font-card:hover .nx-card-del, .theme-card:hover .nx-card-del { opacity: 1; }
      .nx-card-del:hover { color: #f87171; border-color: #f87171; }

      .theme-card { position: relative; }
      .theme-card-adapt .theme-swatch {
        background: linear-gradient(135deg, hsl(var(--primary) / .38), hsl(var(--card)) 55%, hsl(var(--primary) / .22));
      }
      .theme-card.custom-add .theme-swatch {
        display: flex; align-items: center; justify-content: center;
        border-style: dashed; background: var(--bg-plate); color: var(--text-secondary); font-size: 20px; font-weight: 600;
      }

      .nx-kb-badge {
        font-size: 10.5px; font-weight: 600; padding: 2px 7px; border-radius: 999px;
        background: hsl(var(--foreground) / .08); color: var(--text-secondary);
      }
      .nx-kb-badge.global { background: rgba(16, 185, 129, .15); color: #34d399; }
      .nx-kb-clear {
        width: 28px; height: 28px; border-radius: 8px; background: hsl(var(--secondary));
        border: 1px solid var(--border-subtle); color: var(--text-tertiary); font-size: 12px;
      }
      .nx-kb-clear:hover { color: #f87171; border-color: #f87171; }

      .nx-confirming {
        background: rgba(239, 68, 68, .18) !important;
        color: #f87171 !important;
        border-color: rgba(239, 68, 68, .55) !important;
      }
    `;
    document.head.appendChild(style);
  }

  // ===== 1. FONT LIST =====
  function getAllFontsForCfg(cfg) {
    const customList = [];
    if (Array.isArray(cfg?.customFonts)) {
      for (const cf of cfg.customFonts) {
        if (!cf) continue;
        const id = String(cf.id || cf.name || '').trim();
        if (!id) continue;
        customList.push({
          id,
          label: cf.label || cf.name || id,
          family: cf.family || `'${id}', sans-serif`,
          category: 'system',
          isCustom: true,
        });
      }
    }
    if (cfg?.customFontPath && !customList.some((x) => x.id === 'NexoryCustomFont')) {
      customList.unshift({
        id: 'NexoryCustomFont',
        label: cfg.customFontName || 'Свой шрифт',
        family: "'NexoryCustomFont', sans-serif",
        category: 'system',
        isCustom: true,
      });
    }
    return [...customList, ...DOTIFY_FONTS];
  }

  function renderFontList(cfgArg) {
    const cfg = cfgArg || getCfg();
    state.lastCfg = cfg;

    const tabsEl = $('font-cat-tabs');
    if (tabsEl) {
      tabsEl.innerHTML = FONT_CATEGORIES.map((cat) => `
        <button type="button" class="pill-tab ${state.fontCategory === cat.id ? 'active' : ''}" data-fcat="${esc(cat.id)}">
          ${esc(cat.label)}
        </button>
      `).join('');
    }

    const gridEl = $('fonts-grid');
    if (!gridEl) return;

    const allFonts = getAllFontsForCfg(cfg);
    const activeCat = state.fontCategory || 'all';
    const filtered = activeCat === 'all'
      ? allFonts
      : allFonts.filter((f) => f.category === activeCat);

    const curFont = cfg.font || 'YS Text';
    const isMatch = (f) => {
      if (curFont === f.id) return true;
      if (f.id === 'Inter' && curFont === 'Inter Variable') return true;
      return false;
    };

    gridEl.innerHTML = filtered.map((f) => `
      <button type="button" class="nx-font-card ${isMatch(f) ? 'active' : ''}" data-font="${esc(f.id)}" title="${esc(f.label)}">
        <span class="nx-font-sample" style="font-family:${esc(f.family)}">Аа</span>
        <span class="nx-font-name">${esc(f.label)}</span>
        ${f.isCustom ? `<span class="nx-card-del" data-del-font="${esc(f.id)}" title="Удалить шрифт">✕</span>` : ''}
      </button>
    `).join('');
  }

  // ===== 2. THEMES & CUSTOM THEME BUILDER =====
  function getThemeColorsMap(themeId, mode, customThemes) {
    const groups = window.DOTIFY_THEME_GROUPS || [];
    const themes = window.DOTIFY_THEMES || window.THEMES || [];
    const resolvedMode = window.NexoryThemes?.resolveThemeMode
      ? window.NexoryThemes.resolveThemeMode(mode || 'dark')
      : (mode === 'light' ? 'light' : 'dark');

    const grp = groups.find((g) => g.id === themeId);
    if (grp) {
      const targetId = resolvedMode === 'light' ? grp.lightThemeId : grp.darkThemeId;
      const found = themes.find((t) => t.id === targetId);
      if (found?.colors) return found.colors;
    }

    const custom = (Array.isArray(customThemes) ? customThemes : []).find((t) => t && t.id === themeId);
    if (custom) {
      if (custom.colors?.['--background']) return custom.colors;
      if (window.NexoryThemes?.generateCustomThemeVars) {
        return window.NexoryThemes.generateCustomThemeVars(custom.bgHex, custom.accentHex, resolvedMode === 'light');
      }
    }

    const exact = themes.find((t) => t.id === themeId);
    if (exact?.colors) return exact.colors;
    return (themes[0] && themes[0].colors) || {};
  }

  function themeSwatchHtml(colors, extraClass = '') {
    const bg = `hsl(${colors['--background'] || '0 0% 4%'})`;
    const card = `hsl(${colors['--card'] || '0 0% 8%'})`;
    const pri = `hsl(${colors['--primary'] || '0 0% 100%'})`;
    const fg = `hsl(${colors['--foreground'] || '0 0% 98%'})`;
    return `
      <div class="theme-swatch ${extraClass}" style="background:${esc(bg)}">
        <div class="theme-swatch-row">
          <span class="theme-swatch-dot" style="background:${esc(pri)}"></span>
          <span class="theme-swatch-bar" style="background:${esc(fg)}"></span>
        </div>
        <div class="theme-swatch-row">
          <span class="theme-swatch-bar" style="background:${esc(card)};opacity:1;height:8px;border-radius:4px"></span>
        </div>
      </div>
    `;
  }

  function renderCustomThemes(cfgArg) {
    const cfg = cfgArg || getCfg();
    state.lastCfg = cfg;
    const grid = $('themes-grid');
    if (!grid) return;

    const groups = window.DOTIFY_THEME_GROUPS || [];
    const themes = window.DOTIFY_THEMES || window.THEMES || [];
    const mode = cfg.themeMode || 'dark';
    const resolvedMode = window.NexoryThemes?.resolveThemeMode
      ? window.NexoryThemes.resolveThemeMode(mode)
      : (mode === 'light' ? 'light' : 'dark');
    const isLight = resolvedMode === 'light';
    const adaptOn = Boolean(cfg.adaptcover);
    const activeGroup = cfg.themeGroup || 'amoled';
    const customThemes = Array.isArray(cfg.customThemes) ? cfg.customThemes : [];

    // 1. "Под трек" (adaptcover) card
    const adaptColors = getThemeColorsMap(activeGroup, resolvedMode, customThemes);
    const adaptCard = `
      <button type="button" class="theme-card theme-card-adapt ${adaptOn ? 'active' : ''}" data-adaptcover="true" title="Цвета темы подстраиваются под обложку трека">
        ${themeSwatchHtml(adaptColors)}
        <div class="theme-card-name">Под трек</div>
      </button>
    `;

    // 2. All 26 Dotify themes (13 groups)
    const groupCards = groups.map((g) => {
      const tid = isLight ? g.lightThemeId : g.darkThemeId;
      const th = themes.find((t) => t.id === tid) || {};
      const colors = th.colors || {};
      const active = !adaptOn && activeGroup === g.id;
      return `
        <button type="button" class="theme-card ${active ? 'active' : ''}" data-tgroup="${esc(g.id)}">
          ${themeSwatchHtml(colors)}
          <div class="theme-card-name">${esc(g.name)}</div>
        </button>
      `;
    }).join('');

    // 3. User customThemes cards (with delete button)
    const customCards = customThemes.map((ct) => {
      if (!ct || !ct.id) return '';
      const colors = ct.colors?.['--background']
        ? ct.colors
        : (window.NexoryThemes?.generateCustomThemeVars
          ? window.NexoryThemes.generateCustomThemeVars(ct.bgHex, ct.accentHex, isLight)
          : {});
      const active = !adaptOn && activeGroup === ct.id;
      return `
        <div class="theme-card ${active ? 'active' : ''}" data-ctheme="${esc(ct.id)}" role="button" tabindex="0">
          ${themeSwatchHtml(colors)}
          <div class="theme-card-head">
            <div class="theme-card-name">${esc(ct.name || 'Своя тема')}</div>
            <button type="button" class="theme-card-del" data-del-ctheme="${esc(ct.id)}" title="Удалить тему">✕</button>
          </div>
        </div>
      `;
    }).join('');

    // 4. "+ Своя тема" card
    const addCard = `
      <button type="button" class="theme-card custom-add" data-open-custom-theme="true">
        <div class="theme-swatch">+</div>
        <div class="theme-card-name">+ Своя тема</div>
      </button>
    `;

    grid.innerHTML = adaptCard + groupCards + customCards + addCard;
  }

  function ensureCustomThemeModalDom() {
    let modal = $('modal-custom-theme');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'modal-custom-theme';
      modal.className = 'modal-backdrop';
      document.body.appendChild(modal);
    }

    if (!$('inp-ct-bg') || !$('inp-ct-accent') || !$('btn-ct-save')) {
      modal.innerHTML = `
        <div class="modal-card" style="max-width:440px">
          <div class="modal-head"><h3 id="modal-ct-title">Своя тема</h3><button class="icon-action" data-close-modal="modal-custom-theme">✕</button></div>
          <div style="display:flex;flex-direction:column;gap:12px">
            <input id="inp-ct-name" class="text-input" type="text" placeholder="Название темы (например: Неоновый рассвет)" />
            <div class="ct-color-row">
              <div>
                <div class="scard-label" style="font-size:13px">Цвет фона</div>
                <div class="scard-desc" id="ct-bg-hex">#0a0a0e</div>
              </div>
              <input class="ct-color-input" id="inp-ct-bg" type="color" value="#0a0a0e" />
            </div>
            <div class="ct-color-row">
              <div>
                <div class="scard-label" style="font-size:13px">Акцентный цвет</div>
                <div class="scard-desc" id="ct-accent-hex">#a855f7</div>
              </div>
              <input class="ct-color-input" id="inp-ct-accent" type="color" value="#a855f7" />
            </div>
            <div class="ct-preview-box" id="ct-preview-box">
              <div style="display:flex;align-items:center;justify-content:space-between">
                <span id="ct-preview-title" style="font-weight:700;font-size:14px">Предпросмотр темы</span>
                <span id="ct-preview-pill" style="padding:4px 12px;border-radius:999px;font-size:11.5px;font-weight:600">Акцент</span>
              </div>
              <div id="ct-preview-sub" style="font-size:12px;opacity:.72">Так будут выглядеть карточки, текст и элементы управления</div>
            </div>
            <div style="display:flex;justify-content:space-between;gap:8px;padding-top:4px">
              <button class="btn-secondary" id="btn-ct-random">Случайные цвета</button>
              <div style="display:flex;gap:8px">
                <button class="btn-secondary" data-close-modal="modal-custom-theme">Отмена</button>
                <button class="btn-primary-pill" id="btn-ct-save">Сохранить</button>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    if (!state.boundContainers.has(modal)) {
      state.boundContainers.add(modal);
      modal.addEventListener('click', (e) => {
        if (e.target === modal || e.target.closest('[data-close-modal="modal-custom-theme"]') || e.target.closest('[data-ct-close]')) {
          modal.classList.remove('open');
          return;
        }
        if (e.target.closest('#btn-ct-random')) {
          const hue = Math.floor(Math.random() * 360);
          const bgLight = Math.random() < 0.2 ? 95 : 6;
          const bgHex = window.NexoryThemes?.hslStringToHex
            ? window.NexoryThemes.hslStringToHex(`${hue} 24% ${bgLight}%`)
            : '#0f1016';
          const accentLit = bgLight > 50 ? 44 : 66;
          const accentHex = window.NexoryThemes?.hslStringToHex
            ? window.NexoryThemes.hslStringToHex(`${(hue + Math.floor(Math.random() * 60) - 30 + 360) % 360} 82% ${accentLit}%`)
            : '#a855f7';
          state.customThemeDraft.bgHex = bgHex;
          state.customThemeDraft.accentHex = accentHex;
          if ($('inp-ct-bg')) $('inp-ct-bg').value = bgHex;
          if ($('inp-ct-accent')) $('inp-ct-accent').value = accentHex;
          updateCustomThemePreview();
          return;
        }
        if (e.target.closest('#btn-ct-save')) {
          saveCustomThemeFromModal();
        }
      });

      modal.addEventListener('input', (e) => {
        if (e.target.id === 'inp-ct-name') {
          state.customThemeDraft.name = e.target.value;
          updateCustomThemePreview();
        } else if (e.target.id === 'inp-ct-bg') {
          state.customThemeDraft.bgHex = e.target.value;
          updateCustomThemePreview();
        } else if (e.target.id === 'inp-ct-accent') {
          state.customThemeDraft.accentHex = e.target.value;
          updateCustomThemePreview();
        }
      });
    }

    return modal;
  }

  function updateCustomThemePreview() {
    const bgHex = $('inp-ct-bg')?.value || state.customThemeDraft.bgHex || '#0a0a0e';
    const accentHex = $('inp-ct-accent')?.value || state.customThemeDraft.accentHex || '#a855f7';
    const name = ($('inp-ct-name')?.value || state.customThemeDraft.name || '').trim() || 'Предпросмотр темы';
    if ($('ct-bg-hex')) $('ct-bg-hex').textContent = bgHex;
    if ($('ct-accent-hex')) $('ct-accent-hex').textContent = accentHex;

    const preview = $('ct-preview-box');
    if (!preview) return;
    const vars = window.NexoryThemes?.generateCustomThemeVars
      ? window.NexoryThemes.generateCustomThemeVars(bgHex, accentHex)
      : {
        '--background': '0 0% 4%',
        '--foreground': '0 0% 96%',
        '--card': '0 0% 8%',
        '--primary': '0 0% 100%',
        '--primary-foreground': '0 0% 0%',
        '--muted-foreground': '0 0% 62%',
        '--border': '0 0% 14%',
      };

    preview.style.background = `hsl(${vars['--background']})`;
    preview.style.color = `hsl(${vars['--foreground']})`;
    preview.style.borderColor = `hsl(${vars['--border']})`;
    if ($('ct-preview-title')) $('ct-preview-title').textContent = name;
    if ($('ct-preview-pill')) {
      $('ct-preview-pill').style.background = `hsl(${vars['--primary']})`;
      $('ct-preview-pill').style.color = `hsl(${vars['--primary-foreground']})`;
    }
    if ($('ct-preview-sub')) {
      $('ct-preview-sub').style.color = `hsl(${vars['--muted-foreground']})`;
    }
  }

  function saveCustomThemeFromModal() {
    const cfg = getCfg();
    const name = ($('inp-ct-name')?.value || '').trim() || 'Моя тема';
    const bgHex = $('inp-ct-bg')?.value || '#0a0a0e';
    const accentHex = $('inp-ct-accent')?.value || '#a855f7';
    const colors = window.NexoryThemes?.generateCustomThemeVars
      ? window.NexoryThemes.generateCustomThemeVars(bgHex, accentHex)
      : {};
    const newTheme = {
      id: `custom_${Date.now()}`,
      name,
      bgHex,
      accentHex,
      colors,
    };
    const nextList = [...(Array.isArray(cfg.customThemes) ? cfg.customThemes : []), newTheme];
    const updated = patchCfg({
      customThemes: nextList,
      themeGroup: newTheme.id,
      adaptcover: false,
    });
    const modal = $('modal-custom-theme');
    if (modal) modal.classList.remove('open');
    renderCustomThemes(updated);
    applyAppearance();
    toast(`Тема «${name}» сохранена`);
  }

  function openCustomThemeModal(cfgArg) {
    const cfg = cfgArg || getCfg();
    state.lastCfg = cfg;
    const modal = ensureCustomThemeModalDom();
    const hue = Math.floor(Math.random() * 360);
    const defaultBg = window.NexoryThemes?.hslStringToHex
      ? window.NexoryThemes.hslStringToHex(`${hue} 20% 7%`)
      : '#0a0a0e';
    const defaultAccent = window.NexoryThemes?.hslStringToHex
      ? window.NexoryThemes.hslStringToHex(`${hue} 80% 65%`)
      : '#a855f7';

    state.customThemeDraft = { name: '', bgHex: defaultBg, accentHex: defaultAccent };
    if ($('inp-ct-name')) $('inp-ct-name').value = '';
    if ($('inp-ct-bg')) $('inp-ct-bg').value = defaultBg;
    if ($('inp-ct-accent')) $('inp-ct-accent').value = defaultAccent;
    updateCustomThemePreview();
    modal.classList.add('open');
    setTimeout(() => $('inp-ct-name')?.focus(), 40);
  }

  // ===== 3. CUSTOM PRESETS =====
  const PRESET_STYLE_KEYS = [
    'themeGroup', 'themeMode', 'adaptcover', 'font', 'fontSize', 'fontWeight',
    'rounding', 'glassBlur', 'glassOpacity', 'tabsPosition', 'tabsStyle',
    'adaptiveTabs', 'autohide', 'miniPreset', 'miniBg', 'miniProgressLine',
    'miniProgressBg', 'miniProgressRing', 'miniCoverShape', 'miniBorderShape',
    'miniStyle', 'miniPosition', 'wallpaperPath', 'wallpaperBlur',
    'wallpaperOpacity', 'wallpaperDim', 'customCss',
  ];

  function extractStyleSnapshot(cfg) {
    const snap = {};
    for (const k of PRESET_STYLE_KEYS) {
      if (k in cfg) snap[k] = cfg[k];
    }
    return snap;
  }

  function summarizePreset(p) {
    const data = p?.data || p || {};
    const theme = data.adaptcover ? 'Под трек' : (data.themeGroup || data.theme || 'amoled');
    const font = data.font || 'YS Text';
    const blur = data.glassBlur ?? 22;
    return `Тема: ${theme} · Шрифт: ${font} · Стекло: ${blur}px`;
  }

  function normalizeImportedPreset(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const baseData = raw.data && typeof raw.data === 'object' ? raw.data : raw;
    const looksLikePreset = Boolean(
      raw.name || baseData.themeGroup || baseData.theme || baseData.font || baseData.uiSettings || baseData.themeSettings
    );
    if (!looksLikePreset) return null;

    let styleData = {};
    if (baseData.uiSettings || baseData.themeSettings) {
      const ui = baseData.uiSettings || {};
      const th = baseData.themeSettings || {};
      styleData = {
        themeGroup: th.theme || 'amoled',
        themeMode: th.mode || 'dark',
        font: ui.font?.family && ui.font.family !== 'default' ? ui.font.family : 'YS Text',
        fontSize: ui.font?.size || 15,
        glassBlur: ui.transparency?.glass?.blur ?? 22,
        glassOpacity: ui.transparency?.opacity ?? 82,
        tabsPosition: ui.tabs?.position || 'left',
        tabsStyle: ui.tabs?.style || 'compact',
        autohide: Boolean(ui.tabs?.autohide),
        adaptiveTabs: Boolean(ui.tabs?.adaptive),
      };
    } else {
      for (const k of PRESET_STYLE_KEYS) {
        if (k in baseData) styleData[k] = baseData[k];
      }
    }

    return {
      id: `preset_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: String(raw.name || 'Импортированный пресет').trim() || 'Импортированный пресет',
      createdAt: Date.now(),
      data: styleData,
    };
  }

  function renderCustomPresets(cfgArg) {
    const cfg = cfgArg || getCfg();
    state.lastCfg = cfg;
    const listEl = $('custom-presets-list');
    if (!listEl) return;

    const presets = Array.isArray(cfg.customPresets) ? cfg.customPresets : [];
    const hasExternalToolbar = Boolean($('btn-save-custom-preset') && $('btn-import-custom-preset'));

    const fallbackBar = hasExternalToolbar ? '' : `
      <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px">
        <input id="inp-preset-name" class="text-input" type="text" maxlength="48" placeholder="Название пресета..." style="min-width:170px" />
        <button type="button" class="btn-primary-pill" id="btn-save-custom-preset">Сохранить пресет</button>
        <button type="button" class="btn-secondary" id="btn-import-custom-preset">Импорт JSON</button>
        <input id="file-import-preset" type="file" accept=".json,.dotifypreset" class="hidden" />
      </div>
    `;

    const itemsHtml = presets.length
      ? presets.map((p) => `
          <div class="preset-row" data-preset-id="${esc(p.id)}">
            <div class="preset-meta">
              <div class="preset-name">${esc(p.name || 'Пресет')}</div>
              <div class="preset-sub">${esc(summarizePreset(p))}</div>
            </div>
            <div class="preset-actions">
              <button type="button" class="btn-primary-pill" style="height:30px;font-size:12px;padding:0 12px" data-apply-preset="${esc(p.id)}">Применить</button>
              <button type="button" class="btn-secondary" style="height:30px;font-size:12px;padding:0 10px" data-export-preset="${esc(p.id)}">Экспорт JSON</button>
              <button type="button" class="btn-secondary btn-danger" style="height:30px;font-size:12px;padding:0 10px" data-del-preset="${esc(p.id)}">Удалить</button>
            </div>
          </div>
        `).join('')
      : `<div style="padding:12px 4px;color:var(--text-tertiary);font-size:12.5px">Пока нет сохранённых пресетов — назови и сохрани текущий стиль выше</div>`;

    listEl.innerHTML = fallbackBar + itemsHtml;
  }

  // ===== 4. KEYBINDS MANAGER (21 ACTIONS, CATEGORIES, CONFLICTS, GLOBAL VS APP BADGE) =====
  function normalizeComboForCompare(combo) {
    if (!combo) return '';
    const mapToken = (tok) => {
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
      return t;
    };
    const parts = String(combo).split('+').map(mapToken).filter(Boolean);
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

  function isGlobalCombo(combo) {
    if (!combo) return false;
    const norm = normalizeComboForCompare(combo);
    if (!norm) return false;
    if (MEDIA_KEY_SET.has(norm)) return true;
    return /(^|\+)(ctrl|alt|shift|super)\+/.test(`+${norm}`);
  }

  function formatComboDisplay(combo) {
    if (!combo) return 'Не назначено';
    const nice = {
      Ctrl: 'Ctrl',
      Alt: 'Alt',
      Shift: 'Shift',
      Super: 'Win',
      Space: 'Space',
      Comma: ',',
      Period: '.',
      Slash: '/',
      Minus: '-',
      Equal: '=',
      BracketLeft: '[',
      BracketRight: ']',
      ArrowLeft: '←',
      ArrowRight: '→',
      ArrowUp: '↑',
      ArrowDown: '↓',
      MediaPlayPause: 'MediaPlayPause',
      MediaTrackNext: 'MediaTrackNext',
      MediaTrackPrevious: 'MediaTrackPrevious',
    };
    return String(combo)
      .split('+')
      .map((p) => nice[p] || (p.startsWith('Key') && p.length === 4 ? p.slice(3) : p))
      .join(' + ');
  }

  function eventToCombo(e) {
    const mods = [];
    if (e.ctrlKey) mods.push('Ctrl');
    if (e.altKey) mods.push('Alt');
    if (e.shiftKey) mods.push('Shift');
    if (e.metaKey) mods.push('Super');

    const code = e.code || '';
    let keyName = '';
    if (code.startsWith('Key') && code.length === 4) {
      keyName = code.slice(3).toUpperCase();
    } else if (code.startsWith('Digit') && code.length === 6) {
      keyName = code.slice(5);
    } else if (/^F([1-9]|1[0-2])$/.test(code)) {
      keyName = code;
    } else if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Comma', 'Period', 'Slash', 'Minus', 'Equal', 'BracketLeft', 'BracketRight', 'MediaPlayPause', 'MediaTrackNext', 'MediaTrackPrevious'].includes(code)) {
      keyName = code;
    } else if (e.key && e.key.length === 1) {
      const k = e.key.toUpperCase();
      if (k === ',') keyName = 'Comma';
      else if (k === '.') keyName = 'Period';
      else if (k === '/') keyName = 'Slash';
      else if (k === '-') keyName = 'Minus';
      else if (k === '=') keyName = 'Equal';
      else if (k === '[') keyName = 'BracketLeft';
      else if (k === ']') keyName = 'BracketRight';
      else if (/^[A-Z0-9]$/.test(k)) keyName = k;
    }

    if (!keyName) return null;
    return [...mods, keyName].join('+');
  }

  function getResolvedHotkeys(cfg) {
    const raw = cfg?.hotkeys || {};
    const out = { ...DEFAULT_HOTKEYS, ...raw };
    if (!('playPause' in raw) && 'toggle' in raw) {
      out.playPause = raw.toggle;
    }
    if (!('toggle' in out)) {
      out.toggle = out.playPause;
    }
    return out;
  }

  function buildGlobalHotkeysPayload(hotkeys) {
    const payload = {};
    for (const def of KEYBIND_DEFS) {
      const combo = hotkeys[def.id];
      if (!combo || !isGlobalCombo(combo)) continue;
      const backendKey = def.id === 'playPause' ? 'toggle' : def.id;
      payload[backendKey] = combo;
    }
    return payload;
  }

  function pushHotkeysUpdate(nextHotkeys) {
    const synced = { ...nextHotkeys };
    if ('playPause' in synced) synced.toggle = synced.playPause;
    const cfg = patchCfg({ hotkeys: synced });
    const globalPayload = buildGlobalHotkeysPayload(synced);
    if (typeof deps.onSetGlobalHotkeys === 'function') {
      deps.onSetGlobalHotkeys(globalPayload);
    } else if (window.NexoryDesktop?.setGlobalHotkeys) {
      window.NexoryDesktop.setGlobalHotkeys(globalPayload).catch(() => {});
    }
    syncQuickHotkeyButtons(cfg);
    renderKeybinds(cfg);
  }

  function syncQuickHotkeyButtons(cfg) {
    const hk = getResolvedHotkeys(cfg);
    const map = [
      ['hk-toggle', 'playPause', hk.playPause || hk.toggle || 'MediaPlayPause'],
      ['hk-next', 'next', hk.next || 'MediaTrackNext'],
      ['hk-prev', 'prev', hk.prev || 'MediaTrackPrevious'],
    ];
    for (const [elId, actId, combo] of map) {
      const el = $(elId);
      if (!el) continue;
      const isRec = state.recordingAction === actId;
      el.classList.toggle('recording', isRec);
      el.textContent = isRec ? 'Нажмите клавиши…' : formatComboDisplay(combo);
    }
  }

  function renderKeybinds(cfgArg) {
    const cfg = cfgArg || getCfg();
    state.lastCfg = cfg;
    syncQuickHotkeyButtons(cfg);

    const container = $('keybinds-list');
    if (!container) return;

    const hotkeys = getResolvedHotkeys(cfg);
    const hasExternalReset = Boolean($('btn-keybinds-reset') && !container.contains($('btn-keybinds-reset')));

    const headHtml = hasExternalReset ? '' : `
      <div style="display:flex;justify-content:flex-end;margin-bottom:6px">
        <button type="button" class="btn-secondary" id="btn-keybinds-reset" style="height:30px;font-size:12px;padding:0 12px">
          Сбросить по умолчанию
        </button>
      </div>
    `;

    const catsHtml = KEYBIND_CATEGORIES.map((cat) => {
      const items = KEYBIND_DEFS.filter((d) => d.category === cat.id);
      const rowsHtml = items.map((d) => {
        const combo = hotkeys[d.id] || '';
        const isRec = state.recordingAction === d.id;
        const hasConflict = state.conflictAction === d.id && Boolean(state.conflictMessage);
        const global = isGlobalCombo(combo);
        const badgeHtml = combo
          ? `<span class="nx-kb-badge ${global ? 'global' : ''}">${global ? 'Глобально' : 'В приложении'}</span>`
          : '';
        const btnText = isRec ? 'Нажмите клавиши…' : formatComboDisplay(combo);

        return `
          <div class="keybind-row" data-kb-row="${esc(d.id)}">
            <div class="keybind-row-meta">
              <div class="keybind-row-title">
                <span>${esc(d.name)}</span>
                ${badgeHtml}
                ${hasConflict ? `<span class="keybind-conflict-badge">${esc(state.conflictMessage)}</span>` : ''}
              </div>
              <div class="keybind-row-sub">${esc(d.desc)}</div>
            </div>
            <div class="keybind-row-ctrl">
              <button type="button" class="hotkey-btn ${isRec ? 'recording' : ''}" data-kb-action="${esc(d.id)}">${esc(btnText)}</button>
              <button type="button" class="nx-kb-clear" data-kb-clear="${esc(d.id)}" title="Очистить" ${combo ? '' : 'disabled style="opacity:.35;pointer-events:none"'}>✕</button>
            </div>
          </div>
        `;
      }).join('');

      return `
        <div class="keybind-group">
          <div class="keybind-group-title">${esc(cat.label)}</div>
          ${rowsHtml}
        </div>
      `;
    }).join('');

    container.innerHTML = headHtml + catsHtml;
  }

  // ===== 5. SYNC CONTROLS (SETTINGS + #modal-fx) =====
  function syncOverlayPositionGrid(pos) {
    const grid = $('overlay-pos-grid');
    if (!grid) return;
    if (!grid.querySelector('[data-ovpos]')) {
      grid.className = 'overlay-pos-grid-3x3';
      grid.innerHTML = OVERLAY_POSITIONS.map((p) => `
        <button type="button" class="ov-pos-cell ${p.id === pos ? 'active' : ''}" data-ovpos="${esc(p.id)}" title="${esc(p.label)}" aria-label="${esc(p.label)}"></button>
      `).join('');
    }
    qsa('[data-ovpos]', grid).forEach((b) => {
      b.classList.toggle('active', b.dataset.ovpos === pos);
    });
  }

  function renderAudioFxControls(cfg, fx) {
    const fxRoot = getFxRoot();
    if (!fxRoot) return;

    // 14 EQ presets
    const presetsEl = $('fx-eq-presets');
    if (presetsEl && window.AudioFX?.EQ_PRESETS) {
      const builtIn = window.AudioFX.EQ_PRESETS;
      presetsEl.innerHTML = Object.entries(builtIn).map(([k, v]) => `
        <button type="button" class="seg-btn ${fx.eqPreset === k ? 'active' : ''}" data-eqpreset="${esc(k)}">${esc(v.label)}</button>
      `).join('');
    }

    // Custom EQ presets (#fx-custom-presets-list)
    const customEqEl = $('fx-custom-presets-list') || $('fx-custom-presets');
    if (customEqEl) {
      const customList = Array.isArray(fx.customPresets) ? fx.customPresets : [];
      customEqEl.innerHTML = customList.length
        ? customList.map((cp) => `
            <span class="fx-custom-preset-pill ${fx.eqPreset === cp.id ? 'active' : ''}">
              <button type="button" data-eqpreset="${esc(cp.id)}">${esc(cp.name)}</button>
              <button type="button" class="fx-preset-del" data-eq-copy="${esc(cp.id)}" title="Копировать код">⎘</button>
              <button type="button" class="fx-preset-del" data-eq-del="${esc(cp.id)}" title="Удалить пресет">✕</button>
            </span>
          `).join('')
        : `<span style="font-size:11.5px;color:var(--text-tertiary)">Нет сохранённых пресетов EQ</span>`;
    }

    // 6-band EQ bars
    const barsEl = $('fx-eq-bars');
    if (barsEl) {
      const gains = Array.isArray(fx.gains) ? fx.gains : [0, 0, 0, 0, 0, 0];
      barsEl.innerHTML = EQ_FREQ_LABELS.map((lbl, i) => {
        const db = Number(gains[i] || 0);
        const pct = Math.max(0, Math.min(100, ((db + 12) / 24) * 100));
        return `
          <div class="eq-col">
            <div class="eq-db" id="eq-db-${i}">${db > 0 ? '+' : ''}${db} dB</div>
            <div class="eq-track" data-eq-band="${i}">
              <div class="eq-zero-line"></div>
              <div class="eq-track-fill" id="eq-fill-${i}" style="height:${pct}%"></div>
            </div>
            <div class="eq-freq">${esc(lbl)}</div>
          </div>
        `;
      }).join('');
    }

    // Preamp
    const preampDb = Number(fx.preampDb ?? 0);
    bindRange('range-fx-preamp', 'fill-fx-preamp', 'val-fx-preamp', preampDb, ' дБ', 1);
    if ($('val-fx-preamp') && preampDb > 0) {
      $('val-fx-preamp').textContent = `+${preampDb.toFixed(1)} дБ`;
    }

    // Speed
    const speedMode = fx.speedMode || 'default';
    qsa('#fx-speed-pills [data-speed]', fxRoot).forEach((b) => {
      b.classList.toggle('active', b.dataset.speed === speedMode);
    });
    if ($('fx-custom-speed-wrap')) {
      $('fx-custom-speed-wrap').classList.toggle('hidden', speedMode !== 'custom');
    }
    bindRange('range-fx-speed', 'fill-fx-speed', 'val-fx-speed', Number(fx.customSpeed || 1), '×', 2);

    // Spatial (normal | 8d | 16d | custom)
    const spaceMode = fx.spaceMode || 'normal';
    qsa('#fx-space-pills [data-space]', fxRoot).forEach((b) => {
      b.classList.toggle('active', b.dataset.space === spaceMode);
    });
    bindRange('range-fx-space-intensity', 'fill-fx-space-intensity', 'val-fx-space-intensity', Number(fx.spaceIntensity ?? 85), '%');
    bindRange('range-fx-space-speed', 'fill-fx-space-speed', 'val-fx-space-speed', Number(fx.spaceSpeed ?? 0.2), ' Гц', 2);

    // Reverb mode (data-rmode="off|headphones|room|hall") + wet%
    const revMode = fx.reverbMode || 'off';
    qsa('#fx-reverb-modes [data-rmode]', fxRoot).forEach((b) => {
      b.classList.toggle('active', b.dataset.rmode === revMode);
    });
    bindRange('range-fx-reverb', 'fill-fx-reverb', 'val-fx-reverb', Number(fx.reverb ?? 0), '%');

    // Remember for track switch (#sw-fx-remember-track)
    const rememberSw = $('sw-fx-remember-track');
    if (rememberSw) {
      const curKey = cfg.currentTrackKey || rememberSw.dataset.trackKey || '';
      const hasTrackCfg = Boolean(curKey && cfg.trackSettings && cfg.trackSettings[curKey]);
      rememberSw.classList.toggle('on', hasTrackCfg);
    }
  }

  function syncControls(cfgArg, fxArg) {
    const cfg = cfgArg || getCfg();
    const fx = fxArg || getFx();
    state.lastCfg = cfg;
    state.lastFx = fx;

    const ov = cfg.overlay || {};
    const syncSeg = (containerSel, attr, val) => {
      const root = document.querySelector(containerSel);
      if (!root) return;
      qsa(`[${attr}]`, root).forEach((b) => {
        b.classList.toggle('active', String(b.getAttribute(attr)) === String(val));
      });
    };
    const syncSw = (id, on) => {
      const el = $(id);
      if (el) el.classList.toggle('on', Boolean(on));
    };

    // General & Startup
    syncSeg('#set-startup-grid', 'data-startup', cfg.startupMode || 'disabled');
    syncSeg('#set-lang-grid', 'data-lang', cfg.language || 'ru');
    syncSeg('#set-addpos-grid', 'data-addpos', cfg.playlistAddPosition || 'start');
    syncSeg('#set-saver-grid', 'data-saver', cfg.resourceSaver || 'background');
    syncSw('sw-tray', cfg.minimizeToTray !== false);
    syncSw('sw-unplug-pause', cfg.unplugPause !== false);

    // Audio & Queue Behavior
    syncSeg('#audio-quality-grid', 'data-aq', cfg.audioQuality || 'high');
    syncSw('sw-crossfade', Boolean(fx.crossfade));
    bindRange('range-crossfade-sec', 'fill-crossfade-sec', 'val-crossfade-sec', fx.crossfadeSec || 4, ' с');
    syncSw('sw-normalization', Boolean(fx.normalization));
    syncSw('sw-gapless', cfg.gapless !== false && cfg.gapless !== undefined ? Boolean(cfg.gapless) : true);
    syncSw('sw-ducking', Boolean(fx.ducking ?? cfg.ducking));
    syncSw('sw-queue-similar', cfg.queueSimilar !== false);
    syncSw('sw-queue-following', cfg.queueFollowing !== false);
    syncSw('sw-uncensored', Boolean(cfg.uncensoredFallback));
    syncSw('sw-uncensored-explicit', cfg.uncensoredReplaceExplicit !== false);
    document.querySelectorAll('[data-dep-of="uncensoredFallback"]').forEach((el) => {
      el.classList.toggle('dep-disabled', !cfg.uncensoredFallback);
    });

    // Storage
    syncSw('sw-autocache-listened', Boolean(cfg.autoCacheListened));
    syncSw('sw-autocache-liked', Boolean(cfg.autoCacheLiked));
    syncSeg('#cache-max-grid', 'data-cmax', Number(cfg.cacheMaxGb ?? 2));

    // Look & Themes & Tabs
    syncSeg('#theme-mode-bar', 'data-tmode', cfg.themeMode || 'dark');
    syncSw('sw-adaptcover', Boolean(cfg.adaptcover));
    syncSeg('#font-weight-grid', 'data-fw', String(cfg.fontWeight || 'auto'));
    bindRange('range-font-size', 'fill-font-size', 'val-font-size', cfg.fontSize || 15, 'px');
    syncSeg('#rounding-grid', 'data-round', cfg.rounding || 'medium');
    syncSw('sw-platforms', cfg.showPlatforms !== false);
    syncSeg('#win-buttons-grid', 'data-wbtn', cfg.windowButtons || 'auto');
    syncSeg('#scale-win-grid', 'data-scale', Number(cfg.scaleWindowed || 100));
    syncSeg('#scale-fs-grid', 'data-scalefs', String(cfg.scaleFullscreen || 'auto'));
    bindRange('range-glass-blur', 'fill-glass-blur', 'val-glass-blur', cfg.glassBlur ?? 22, 'px');
    bindRange('range-glass-opacity', 'fill-glass-opacity', 'val-glass-opacity', cfg.glassOpacity ?? 82, '%');
    syncSeg('#tabs-pos-grid', 'data-tpos', cfg.tabsPosition || 'left');
    syncSeg('#tabs-style-grid', 'data-tstyle', cfg.tabsStyle === 'round' ? 'circle' : (cfg.tabsStyle || 'compact'));
    syncSw('sw-adaptive-tabs', cfg.adaptiveTabs !== false && cfg.adaptiveTabs !== undefined ? Boolean(cfg.adaptiveTabs) : Boolean(cfg.adaptiveTabs));
    syncSw('sw-autohide', Boolean(cfg.autohide));
    syncSeg('#search-mode-grid', 'data-smode', cfg.searchMode || 'top');

    // Player & Layout & Visualizer & Lyrics
    syncSeg('#fp-mode-grid', 'data-fpmode', cfg.fpMode || 'standard');
    syncSeg('#fp-bg-grid', 'data-fpbg', cfg.fpBgMode || 'blur');
    syncSw('sw-visualizer', cfg.fpVisualizer !== false);
    syncSeg('#player-cover-pos-grid', 'data-cpos', cfg.coverPosition || 'left');
    syncSw('sw-cover-in-cover', Boolean(cfg.coverInCover));
    syncSeg('#player-title-align-grid', 'data-talign', cfg.titleAlignment || 'center');
    syncSw('sw-show-avatars', cfg.showAvatars !== false);
    syncSw('sw-show-next', cfg.showNextTrack !== false);
    syncSw('sw-show-queue', cfg.showQueue !== false);
    syncSeg('#player-queue-layout-grid', 'data-qlayout', cfg.queueLayout || 'bottom');
    syncSeg('#player-queue-style-grid', 'data-qstyle', cfg.queueStyle || 'normal');
    syncSeg('#vis-placement-grid', 'data-vplace', cfg.visPlacement || (cfg.fpVisualizer === false ? 'off' : 'strip'));
    syncSeg('#vis-style-grid', 'data-vstyle', cfg.visStyle || 'bars');
    syncSeg('#set-ly-style', 'data-lys', cfg.lyricsTextStyle || 'blur');
    syncSeg('#ly-pop-style', 'data-lys', cfg.lyricsTextStyle || 'blur');
    syncSeg('#set-ly-anim', 'data-lya', cfg.lyricsAnimStyle || 'default');
    syncSeg('#ly-pop-anim', 'data-lya', cfg.lyricsAnimStyle || 'default');
    syncSeg('#set-ly-size', 'data-lysz', cfg.lyricsFontSize || 'md');
    syncSeg('#ly-pop-size', 'data-lysz', cfg.lyricsFontSize || 'md');
    syncSeg('#set-ly-sync', 'data-lysync', cfg.lyricsSyncMode || 'words');
    syncSeg('#ly-pop-sync', 'data-lysync', cfg.lyricsSyncMode || 'words');
    syncSeg('#ly-pop-view', 'data-fpv', cfg.fpViewMode || 'both');

    // Miniplayer
    syncSeg('#mini-preset-grid', 'data-mpreset', cfg.miniPreset || 'full');
    syncSeg('#mini-bg-grid', 'data-mbg', cfg.miniBg || 'default');
    const progRoot = $('mini-prog-grid');
    if (progRoot) {
      qsa('[data-mprog]', progRoot).forEach((b) => {
        const m = b.dataset.mprog;
        const on = m === 'line'
          ? cfg.miniProgressLine !== false
          : (m === 'bg' ? Boolean(cfg.miniProgressBg) : Boolean(cfg.miniProgressRing));
        b.classList.toggle('active', on);
      });
    }
    syncSeg('#mini-cover-grid', 'data-mcov', cfg.miniCoverShape || 'default');
    syncSeg('#mini-border-grid', 'data-mbord', cfg.miniBorderShape || 'default');
    syncSeg('#mini-style-grid', 'data-mstyle', cfg.miniStyle || 'capsule');
    syncSeg('#mini-pos-grid', 'data-mpos', cfg.miniPosition || 'bottom');

    // Overlay (5 modes, 9 positions, size, border, follow)
    const ovMode = ov.mode || (ov.enabled ? 'card' : 'disabled');
    syncSw('sw-overlay', ovMode !== 'disabled' && Boolean(ov.enabled));
    syncSeg('#overlay-mode-grid', 'data-ovmode', ovMode);
    syncOverlayPositionGrid(ov.position || 'top-right');
    bindRange('range-ov-opacity', 'fill-ov-opacity', 'val-ov-opacity', Math.round((ov.opacity ?? 0.88) * 100), '%');
    bindRange('range-ov-size', 'fill-ov-size', 'val-ov-size', Math.round((ov.size ?? 1) * 100), '%');
    syncSeg('#overlay-border-grid', 'data-ovborder', ov.border || 'default');
    syncSw('sw-overlay-follow', Boolean(ov.follow));

    // Custom (Wallpaper Dim + CSS)
    bindRange('range-wp-blur', 'fill-wp-blur', 'val-wp-blur', cfg.wallpaperBlur ?? 12, 'px');
    bindRange('range-wp-opacity', 'fill-wp-opacity', 'val-wp-opacity', cfg.wallpaperOpacity ?? 32, '%');
    bindRange('range-wp-dim', 'fill-wp-dim', 'val-wp-dim', cfg.wallpaperDim ?? 0, '%');

    // Dynamic sub-sections
    renderFontList(cfg);
    renderCustomThemes(cfg);
    renderCustomPresets(cfg);
    renderKeybinds(cfg);
    renderAudioFxControls(cfg, fx);
  }

  // ===== 6. EVENT WIRING =====
  function handleInlineConfirm(btn, defaultLabel, onConfirm) {
    if (!btn) return;
    if (btn.dataset.confirming === '1') {
      const prevTimer = state.confirmTimers.get(btn);
      if (prevTimer) clearTimeout(prevTimer);
      state.confirmTimers.delete(btn);
      btn.dataset.confirming = '0';
      btn.classList.remove('nx-confirming');
      btn.textContent = defaultLabel;
      onConfirm();
      return;
    }

    btn.dataset.confirming = '1';
    btn.classList.add('nx-confirming');
    btn.textContent = 'Точно?';
    const timer = setTimeout(() => {
      btn.dataset.confirming = '0';
      btn.classList.remove('nx-confirming');
      btn.textContent = defaultLabel;
      state.confirmTimers.delete(btn);
    }, 3500);
    state.confirmTimers.set(btn, timer);
  }

  async function applyOverlayPatch(patch) {
    const seq = ++state.overlayPatchSeq;
    const cfg = getCfg();
    const curOv = cfg.overlay || {
      enabled: false,
      mode: 'disabled',
      position: 'top-right',
      opacity: 0.88,
      size: 1.0,
      border: 'default',
      follow: false,
    };
    const nextOv = { ...curOv, ...patch };
    if ('mode' in patch) {
      nextOv.enabled = patch.mode !== 'disabled';
    } else if ('enabled' in patch) {
      nextOv.mode = patch.enabled ? (curOv.mode && curOv.mode !== 'disabled' ? curOv.mode : 'card') : 'disabled';
    }

    state.lastCfg = { ...cfg, overlay: nextOv };
    syncControls(state.lastCfg, getFx());

    if (window.NexoryDesktop?.setOverlay) {
      await window.NexoryDesktop.setOverlay(nextOv).catch(() => {});
    }
    if (seq !== state.overlayPatchSeq) return;

    patchCfg({ overlay: nextOv });
    if (nextOv.enabled && typeof deps.onPushOverlay === 'function') {
      deps.onPushOverlay(true);
    }
  }

  function bindSettingsEvents() {
    const overlay = $('settings-overlay');
    if (!overlay || state.boundContainers.has(overlay)) return;
    state.boundContainers.add(overlay);

    overlay.addEventListener('click', (e) => {
      const cfg = getCfg();

      // Font category tabs ([data-fcat])
      const fcat = e.target.closest('[data-fcat]');
      if (fcat) {
        state.fontCategory = fcat.dataset.fcat;
        renderFontList(cfg);
        return;
      }

      // Delete custom font
      const delFont = e.target.closest('[data-del-font]');
      if (delFont) {
        e.stopPropagation();
        const id = delFont.dataset.delFont;
        const nextCustom = (Array.isArray(cfg.customFonts) ? cfg.customFonts : []).filter((x) => (x.id || x.name) !== id);
        const patch = { customFonts: nextCustom };
        if (id === 'NexoryCustomFont') {
          patch.customFontPath = '';
          patch.customFontName = '';
        }
        if (cfg.font === id) patch.font = 'YS Text';
        const updated = patchCfg(patch);
        renderFontList(updated);
        applyAppearance();
        toast('Шрифт удалён');
        return;
      }

      // Select font
      const fontBtn = e.target.closest('#fonts-grid [data-font]');
      if (fontBtn) {
        const updated = patchCfg({ font: fontBtn.dataset.font });
        renderFontList(updated);
        applyAppearance();
        return;
      }

      // Theme Mode (dark | light | system)
      const tmodeBtn = e.target.closest('#theme-mode-bar [data-tmode]');
      if (tmodeBtn) {
        const updated = patchCfg({ themeMode: tmodeBtn.dataset.tmode });
        renderCustomThemes(updated);
        applyAppearance();
        return;
      }

      // Adaptcover card or switch
      if (e.target.closest('[data-adaptcover]') || e.target.closest('#sw-adaptcover')) {
        const nextVal = e.target.closest('#sw-adaptcover') ? !cfg.adaptcover : true;
        const updated = patchCfg({ adaptcover: nextVal });
        syncControls(updated, getFx());
        applyAppearance();
        return;
      }

      // Delete custom theme
      const delCt = e.target.closest('[data-del-ctheme]');
      if (delCt) {
        e.stopPropagation();
        const id = delCt.dataset.delCtheme;
        const nextList = (Array.isArray(cfg.customThemes) ? cfg.customThemes : []).filter((t) => t.id !== id);
        const patch = { customThemes: nextList };
        if (cfg.themeGroup === id) patch.themeGroup = 'amoled';
        const updated = patchCfg(patch);
        renderCustomThemes(updated);
        applyAppearance();
        toast('Своя тема удалена');
        return;
      }

      // Open custom theme modal (#btn-open-custom-theme or card [data-open-custom-theme])
      if (e.target.closest('#btn-open-custom-theme') || e.target.closest('[data-open-custom-theme]')) {
        openCustomThemeModal(cfg);
        return;
      }

      // Select theme group or custom theme
      const tgrp = e.target.closest('#themes-grid [data-tgroup]');
      if (tgrp) {
        const updated = patchCfg({ themeGroup: tgrp.dataset.tgroup, adaptcover: false });
        renderCustomThemes(updated);
        applyAppearance();
        return;
      }
      const cth = e.target.closest('#themes-grid [data-ctheme]');
      if (cth) {
        const updated = patchCfg({ themeGroup: cth.dataset.ctheme, adaptcover: false });
        renderCustomThemes(updated);
        applyAppearance();
        return;
      }

      // Custom presets actions (#btn-save-custom-preset, #btn-import-custom-preset, #inp-preset-name, #file-import-preset)
      if (e.target.closest('#btn-save-custom-preset')) {
        const name = ($('inp-preset-name')?.value || '').trim() || `Стиль ${new Date().toLocaleTimeString().slice(0, 5)}`;
        const preset = {
          id: `preset_${Date.now()}`,
          name,
          createdAt: Date.now(),
          data: extractStyleSnapshot(cfg),
        };
        const updated = patchCfg({ customPresets: [preset, ...(Array.isArray(cfg.customPresets) ? cfg.customPresets : [])] });
        if ($('inp-preset-name')) $('inp-preset-name').value = '';
        renderCustomPresets(updated);
        toast(`Пресет «${name}» сохранён`);
        return;
      }
      if (e.target.closest('#btn-import-custom-preset')) {
        if ($('file-import-preset')) {
          $('file-import-preset').click();
        } else if (typeof deps.onImportPreset === 'function') {
          deps.onImportPreset();
        }
        return;
      }
      const applyP = e.target.closest('[data-apply-preset]');
      if (applyP) {
        const preset = (cfg.customPresets || []).find((p) => p.id === applyP.dataset.applyPreset);
        if (preset?.data) {
          const updated = patchCfg(extractStyleSnapshot(preset.data));
          syncControls(updated, getFx());
          applyAppearance();
          toast(`Пресет «${preset.name}» применён`);
        }
        return;
      }
      const exportP = e.target.closest('[data-export-preset]');
      if (exportP) {
        const preset = (cfg.customPresets || []).find((p) => p.id === exportP.dataset.exportPreset);
        if (!preset) return;
        if (typeof deps.onExportPreset === 'function') {
          deps.onExportPreset(preset);
        } else {
          const blob = new Blob([JSON.stringify(preset, null, 2)], { type: 'application/json' });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = `${String(preset.name || 'nexory-preset').replace(/[^\wа-яА-ЯёЁ-]+/g, '_')}.json`;
          a.click();
          URL.revokeObjectURL(a.href);
        }
        toast(`Пресет «${preset.name}» экспортирован`);
        return;
      }
      const delP = e.target.closest('[data-del-preset]');
      if (delP) {
        const nextList = (cfg.customPresets || []).filter((p) => p.id !== delP.dataset.delPreset);
        const updated = patchCfg({ customPresets: nextList });
        renderCustomPresets(updated);
        toast('Пресет удалён');
        return;
      }

      // Keybinds actions
      if (e.target.closest('#btn-keybinds-reset')) {
        state.recordingAction = null;
        state.conflictAction = null;
        state.conflictMessage = '';
        pushHotkeysUpdate({ ...DEFAULT_HOTKEYS });
        toast('Горячие клавиши сброшены по умолчанию');
        return;
      }
      const kbClear = e.target.closest('[data-kb-clear]');
      if (kbClear) {
        const act = kbClear.dataset.kbClear;
        const hotkeys = { ...getResolvedHotkeys(cfg), [act]: '' };
        state.recordingAction = null;
        state.conflictAction = null;
        state.conflictMessage = '';
        pushHotkeysUpdate(hotkeys);
        return;
      }
      const kbBtn = e.target.closest('[data-kb-action]');
      if (kbBtn) {
        const act = kbBtn.dataset.kbAction;
        state.recordingAction = state.recordingAction === act ? null : act;
        state.conflictAction = null;
        state.conflictMessage = '';
        renderKeybinds(cfg);
        return;
      }
      const quickHk = e.target.closest('.hotkey-btn[data-hk]');
      if (quickHk) {
        const rawHk = quickHk.dataset.hk;
        const act = rawHk === 'toggle' ? 'playPause' : rawHk;
        state.recordingAction = state.recordingAction === act ? null : act;
        state.conflictAction = null;
        state.conflictMessage = '';
        renderKeybinds(cfg);
        return;
      }

      // New settings segmented controls & switches (matching dist/index.html IDs)
      const startupBtn = e.target.closest('#set-startup-grid [data-startup]');
      if (startupBtn) {
        const updated = patchCfg({ startupMode: startupBtn.dataset.startup });
        syncControls(updated, getFx());
        return;
      }
      if (e.target.closest('#sw-gapless')) {
        const updated = patchCfg({ gapless: !(cfg.gapless !== false) });
        syncControls(updated, getFx());
        return;
      }
      if (e.target.closest('#sw-unplug-pause')) {
        const updated = patchCfg({ unplugPause: !(cfg.unplugPause !== false) });
        syncControls(updated, getFx());
        return;
      }
      if (e.target.closest('#sw-ducking')) {
        const nextVal = !(getFx().ducking ?? cfg.ducking);
        if (window.AudioFX?.setDucking) window.AudioFX.setDucking(nextVal);
        const updated = patchCfg({ ducking: nextVal });
        notifyFxChanged();
        syncControls(updated, getFx());
        return;
      }
      if (e.target.closest('#sw-queue-similar')) {
        const updated = patchCfg({ queueSimilar: !(cfg.queueSimilar !== false) });
        syncControls(updated, getFx());
        return;
      }
      if (e.target.closest('#sw-queue-following')) {
        const updated = patchCfg({ queueFollowing: !(cfg.queueFollowing !== false) });
        syncControls(updated, getFx());
        return;
      }
      if (e.target.closest('#sw-uncensored')) {
        const nextVal = !cfg.uncensoredFallback;
        const updated = patchCfg({ uncensoredFallback: nextVal });
        syncControls(updated, getFx());
        if (typeof deps.onToast === 'function') {
          deps.onToast(nextVal ? 'Режим «Без цензуры» включён' : 'Режим «Без цензуры» выключен');
        }
        return;
      }
      if (e.target.closest('#sw-uncensored-explicit')) {
        const nextVal = !(cfg.uncensoredReplaceExplicit !== false);
        const updated = patchCfg({ uncensoredReplaceExplicit: nextVal });
        syncControls(updated, getFx());
        return;
      }

      // Tabs: bottom_full, floating, adaptive, autohide
      const tposBtn = e.target.closest('#tabs-pos-grid [data-tpos]');
      if (tposBtn) {
        const updated = patchCfg({ tabsPosition: tposBtn.dataset.tpos });
        syncControls(updated, getFx());
        applyAppearance();
        return;
      }
      const tstyleBtn = e.target.closest('#tabs-style-grid [data-tstyle]');
      if (tstyleBtn) {
        const updated = patchCfg({ tabsStyle: tstyleBtn.dataset.tstyle });
        syncControls(updated, getFx());
        applyAppearance();
        return;
      }
      if (e.target.closest('#sw-adaptive-tabs')) {
        const updated = patchCfg({ adaptiveTabs: !(cfg.adaptiveTabs !== false) });
        syncControls(updated, getFx());
        applyAppearance();
        return;
      }
      if (e.target.closest('#sw-autohide')) {
        const updated = patchCfg({ autohide: !cfg.autohide });
        syncControls(updated, getFx());
        applyAppearance();
        return;
      }

      // Mini position
      const mposBtn = e.target.closest('#mini-pos-grid [data-mpos]');
      if (mposBtn) {
        const updated = patchCfg({ miniPosition: mposBtn.dataset.mpos });
        syncControls(updated, getFx());
        applyAppearance();
        return;
      }

      // Player layout & visualizer & lyrics syncMode
      const cposBtn = e.target.closest('#player-cover-pos-grid [data-cpos]');
      if (cposBtn) {
        const updated = patchCfg({ coverPosition: cposBtn.dataset.cpos });
        syncControls(updated, getFx());
        applyAppearance();
        return;
      }
      if (e.target.closest('#sw-cover-in-cover')) {
        const updated = patchCfg({ coverInCover: !cfg.coverInCover });
        syncControls(updated, getFx());
        applyAppearance();
        return;
      }
      const talignBtn = e.target.closest('#player-title-align-grid [data-talign]');
      if (talignBtn) {
        const updated = patchCfg({ titleAlignment: talignBtn.dataset.talign });
        syncControls(updated, getFx());
        applyAppearance();
        return;
      }
      if (e.target.closest('#sw-show-avatars')) {
        const updated = patchCfg({ showAvatars: !(cfg.showAvatars !== false) });
        syncControls(updated, getFx());
        applyAppearance();
        return;
      }
      if (e.target.closest('#sw-show-next')) {
        const updated = patchCfg({ showNextTrack: !(cfg.showNextTrack !== false) });
        syncControls(updated, getFx());
        applyAppearance();
        return;
      }
      if (e.target.closest('#sw-show-queue')) {
        const updated = patchCfg({ showQueue: !(cfg.showQueue !== false) });
        syncControls(updated, getFx());
        applyAppearance();
        return;
      }
      const qlayoutBtn = e.target.closest('#player-queue-layout-grid [data-qlayout]');
      if (qlayoutBtn) {
        const updated = patchCfg({ queueLayout: qlayoutBtn.dataset.qlayout });
        syncControls(updated, getFx());
        applyAppearance();
        return;
      }
      const qstyleBtn = e.target.closest('#player-queue-style-grid [data-qstyle]');
      if (qstyleBtn) {
        const updated = patchCfg({ queueStyle: qstyleBtn.dataset.qstyle });
        syncControls(updated, getFx());
        applyAppearance();
        return;
      }
      const vplaceBtn = e.target.closest('#vis-placement-grid [data-vplace]');
      if (vplaceBtn) {
        const place = vplaceBtn.dataset.vplace;
        const updated = patchCfg({ visPlacement: place, fpVisualizer: place !== 'off' });
        syncControls(updated, getFx());
        applyAppearance();
        return;
      }
      const vstyleBtn = e.target.closest('#vis-style-grid [data-vstyle]');
      if (vstyleBtn) {
        const updated = patchCfg({ visStyle: vstyleBtn.dataset.vstyle });
        syncControls(updated, getFx());
        applyAppearance();
        return;
      }
      const lysyncBtn = e.target.closest('#set-ly-sync [data-lysync]');
      if (lysyncBtn) {
        const updated = patchCfg({ lyricsSyncMode: lysyncBtn.dataset.lysync });
        syncControls(updated, getFx());
        applyAppearance();
        return;
      }

      // Overlay Mode, 9-pos, border, follow
      const ovModeBtn = e.target.closest('#overlay-mode-grid [data-ovmode]');
      if (ovModeBtn) {
        applyOverlayPatch({ mode: ovModeBtn.dataset.ovmode });
        return;
      }
      const ovPosBtn = e.target.closest('#overlay-pos-grid [data-ovpos]');
      if (ovPosBtn) {
        applyOverlayPatch({ position: ovPosBtn.dataset.ovpos });
        return;
      }
      const ovBorderBtn = e.target.closest('#overlay-border-grid [data-ovborder]');
      if (ovBorderBtn) {
        applyOverlayPatch({ border: ovBorderBtn.dataset.ovborder });
        return;
      }
      if (e.target.closest('#sw-overlay-follow')) {
        applyOverlayPatch({ follow: !(cfg.overlay?.follow) });
        return;
      }

      // Storage maintenance inline-confirm buttons
      const clearShBtn = e.target.closest('#btn-clear-search-history');
      if (clearShBtn) {
        handleInlineConfirm(clearShBtn, 'Очистить историю поиска', () => {
          if (typeof deps.onClearSearchHistory === 'function') {
            deps.onClearSearchHistory();
          } else {
            patchCfg({ searchHistory: [] });
          }
          toast('История поиска очищена');
        });
        return;
      }
      const resetTrackBtn = e.target.closest('#btn-reset-track-settings');
      if (resetTrackBtn) {
        handleInlineConfirm(resetTrackBtn, 'Сбросить настройки треков', () => {
          if (typeof deps.onResetTrackSettings === 'function') {
            deps.onResetTrackSettings();
          } else {
            patchCfg({ trackSettings: {} });
          }
          toast('Настройки треков сброшены');
        });
      }
    });

    overlay.addEventListener('change', async (e) => {
      if (e.target.id === 'file-import-preset') {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        try {
          const parsed = JSON.parse(await file.text());
          const preset = normalizeImportedPreset(parsed);
          if (!preset) throw new Error('Неверный формат пресета');
          const cfg = getCfg();
          const updated = patchCfg({ customPresets: [preset, ...(Array.isArray(cfg.customPresets) ? cfg.customPresets : [])] });
          renderCustomPresets(updated);
          if (typeof deps.onImportPreset === 'function') deps.onImportPreset(preset);
          toast(`Пресет «${preset.name}» импортирован`);
        } catch {
          toast('Некорректный файл пресета');
        }
      }
    });

    overlay.addEventListener('input', (e) => {
      if (e.target.id === 'range-ov-size') {
        applyOverlayPatch({ size: Number(e.target.value) / 100 });
      } else if (e.target.id === 'range-wp-dim') {
        const updated = patchCfg({ wallpaperDim: Number(e.target.value) });
        bindRange('range-wp-dim', 'fill-wp-dim', 'val-wp-dim', updated.wallpaperDim, '%');
        applyAppearance();
      }
    });
  }

  function bindAudioFxEvents() {
    for (const fxRoot of [$('modal-fx'), $('fx-overlay')].filter(Boolean)) {
      if (state.boundContainers.has(fxRoot)) continue;
      state.boundContainers.add(fxRoot);

      fxRoot.addEventListener('click', async (e) => {
        const fx = getFx();

        // Preset selection (14 built-in + custom)
        const presetBtn = e.target.closest('[data-eqpreset]');
        if (presetBtn && window.AudioFX?.setPreset) {
          window.AudioFX.setPreset(presetBtn.dataset.eqpreset);
          notifyFxChanged();
          renderAudioFxControls(getCfg(), getFx());
          return;
        }

        // Save new custom EQ preset (#btn-fx-save-preset + #inp-fx-preset-name)
        if (e.target.closest('#btn-fx-save-preset')) {
          const inp = $('inp-fx-preset-name');
          const raw = (inp?.value || '').trim();
          if (!raw) {
            toast('Введите название или код пресета');
            return;
          }
          if (raw.startsWith('NXEQ1:') || raw.startsWith('{')) {
            const imported = window.AudioFX?.importPresetCode?.(raw);
            if (!imported) {
              toast('Неверный код пресета EQ');
              return;
            }
            const nextList = [{ id: `eq_${Date.now()}`, ...imported }, ...(fx.customPresets || [])];
            window.AudioFX?.setCustomPresets?.(nextList);
            window.AudioFX?.setPreset?.(nextList[0].id);
            if (inp) inp.value = '';
            notifyFxChanged();
            renderAudioFxControls(getCfg(), getFx());
            toast(`Пресет EQ «${imported.name}» добавлен`);
            return;
          }
          const newPreset = {
            id: `eq_${Date.now()}`,
            name: raw,
            gains: [...(fx.gains || [0, 0, 0, 0, 0, 0])],
            preampDb: Number(fx.preampDb || 0),
          };
          const nextList = [newPreset, ...(fx.customPresets || [])];
          window.AudioFX?.setCustomPresets?.(nextList);
          window.AudioFX?.setPreset?.(newPreset.id);
          if (inp) inp.value = '';
          notifyFxChanged();
          renderAudioFxControls(getCfg(), getFx());
          toast(`Пресет EQ «${raw}» сохранён`);
          return;
        }

        // Copy current EQ preset code (#btn-fx-copy-preset)
        if (e.target.closest('#btn-fx-copy-preset')) {
          if (window.AudioFX?.exportPresetCode) {
            const code = window.AudioFX.exportPresetCode($('inp-fx-preset-name')?.value?.trim() || undefined);
            try { await navigator.clipboard.writeText(code); } catch {}
            toast('Код пресета скопирован');
          }
          return;
        }

        // Import EQ preset code (#btn-fx-import-preset)
        if (e.target.closest('#btn-fx-import-preset')) {
          const inp = $('inp-fx-preset-name');
          let raw = (inp?.value || '').trim();
          if (!raw && navigator.clipboard?.readText) {
            try { raw = (await navigator.clipboard.readText()).trim(); } catch {}
          }
          if (!raw) {
            toast('Вставьте код пресета (NXEQ1:...) в поле выше');
            return;
          }
          const imported = window.AudioFX?.importPresetCode?.(raw);
          if (!imported) {
            toast('Неверный код пресета EQ');
            return;
          }
          const nextList = [{ id: `eq_${Date.now()}`, ...imported }, ...(fx.customPresets || [])];
          window.AudioFX?.setCustomPresets?.(nextList);
          window.AudioFX?.setPreset?.(nextList[0].id);
          if (inp) inp.value = '';
          notifyFxChanged();
          renderAudioFxControls(getCfg(), getFx());
          toast(`Пресет EQ «${imported.name}» импортирован`);
          return;
        }

        // Copy individual custom EQ preset code
        const copyBtn = e.target.closest('[data-eq-copy]');
        if (copyBtn) {
          const cp = (fx.customPresets || []).find((p) => p.id === copyBtn.dataset.eqCopy);
          if (cp && window.AudioFX?.exportPresetCode) {
            const code = window.AudioFX.exportPresetCode(cp);
            try { await navigator.clipboard.writeText(code); } catch {}
            toast('Код пресета скопирован');
          }
          return;
        }

        // Delete custom EQ preset
        const delBtn = e.target.closest('[data-eq-del]');
        if (delBtn) {
          const id = delBtn.dataset.eqDel;
          const nextList = (fx.customPresets || []).filter((p) => p.id !== id);
          window.AudioFX?.setCustomPresets?.(nextList);
          if (fx.eqPreset === id) window.AudioFX?.setPreset?.('flat');
          notifyFxChanged();
          renderAudioFxControls(getCfg(), getFx());
          toast('Пресет EQ удалён');
          return;
        }

        // Reverb mode (data-rmode="off|headphones|room|hall")
        const revBtn = e.target.closest('#fx-reverb-modes [data-rmode]');
        if (revBtn && window.AudioFX?.setReverbMode) {
          window.AudioFX.setReverbMode(revBtn.dataset.rmode);
          notifyFxChanged();
          renderAudioFxControls(getCfg(), getFx());
          return;
        }

        // Spatial mode (normal | 8d | 16d | custom)
        const spBtn = e.target.closest('#fx-space-pills [data-space]');
        if (spBtn && window.AudioFX?.setSpace) {
          window.AudioFX.setSpace(spBtn.dataset.space);
          notifyFxChanged();
          renderAudioFxControls(getCfg(), getFx());
          return;
        }

        // Speed mode
        const spdBtn = e.target.closest('#fx-speed-pills [data-speed]');
        if (spdBtn && window.AudioFX?.setSpeed) {
          window.AudioFX.setSpeed(spdBtn.dataset.speed);
          notifyFxChanged();
          renderAudioFxControls(getCfg(), getFx());
          return;
        }

        // Remember for track (#sw-fx-remember-track)
        const remSw = e.target.closest('#sw-fx-remember-track');
        if (remSw) {
          const cfg = getCfg();
          const curKey = cfg.currentTrackKey || remSw.dataset.trackKey || '';
          if (!curKey) {
            toast('Сначала включите трек');
            return;
          }
          const trackSettings = { ...(cfg.trackSettings || {}) };
          if (trackSettings[curKey]) {
            delete trackSettings[curKey];
            toast('Настройки для трека сброшены');
          } else {
            trackSettings[curKey] = {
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
            };
            toast('Звук запомнен для этого трека');
          }
          const updated = patchCfg({ trackSettings });
          renderAudioFxControls(updated, fx);
        }
      });

      fxRoot.addEventListener('input', (e) => {
        if (e.target.id === 'range-fx-preamp' && window.AudioFX?.setPreamp) {
          const val = Number(e.target.value);
          window.AudioFX.setPreamp(val);
          notifyFxChanged();
          bindRange('range-fx-preamp', 'fill-fx-preamp', 'val-fx-preamp', val, ' дБ', 1);
          if ($('val-fx-preamp') && val > 0) $('val-fx-preamp').textContent = `+${val.toFixed(1)} дБ`;
        } else if (e.target.id === 'range-fx-space-intensity' && window.AudioFX?.setSpaceConfig) {
          const val = Number(e.target.value);
          window.AudioFX.setSpaceConfig({ intensity: val });
          notifyFxChanged();
          bindRange('range-fx-space-intensity', 'fill-fx-space-intensity', 'val-fx-space-intensity', val, '%');
        } else if (e.target.id === 'range-fx-space-speed' && window.AudioFX?.setSpaceConfig) {
          const val = Number(e.target.value);
          window.AudioFX.setSpaceConfig({ mode: getFx().spaceMode === 'normal' ? 'custom' : getFx().spaceMode, speed: val });
          notifyFxChanged();
          bindRange('range-fx-space-speed', 'fill-fx-space-speed', 'val-fx-space-speed', val, ' Гц', 2);
        }
      });
    }

    // Wire #ly-pop-sync inside #lyrics-ctx-popover
    const lyPop = $('lyrics-ctx-popover');
    if (lyPop && !state.boundContainers.has(lyPop)) {
      state.boundContainers.add(lyPop);
      lyPop.addEventListener('click', (e) => {
        const b = e.target.closest('[data-lysync]');
        if (!b) return;
        const updated = patchCfg({ lyricsSyncMode: b.dataset.lysync });
        syncControls(updated, getFx());
        applyAppearance();
      });
    }
  }

  function bindGlobalListeners() {
    if (state.globalListenersBound) return;
    state.globalListenersBound = true;

    window.addEventListener('keydown', (e) => {
      if (!state.recordingAction) return;
      e.preventDefault();
      e.stopPropagation();

      if (e.key === 'Escape' && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey) {
        state.recordingAction = null;
        state.conflictAction = null;
        state.conflictMessage = '';
        renderKeybinds(getCfg());
        return;
      }

      if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return;

      const combo = eventToCombo(e);
      if (!combo) return;

      const act = state.recordingAction;
      const cfg = getCfg();
      const hotkeys = getResolvedHotkeys(cfg);
      const normNew = normalizeComboForCompare(combo);

      const conflictDef = KEYBIND_DEFS.find((d) => {
        if (d.id === act) return false;
        const bound = hotkeys[d.id];
        return bound && normalizeComboForCompare(bound) === normNew;
      });

      if (conflictDef) {
        state.conflictAction = act;
        state.conflictMessage = `Уже занято: ${conflictDef.name}`;
        toast(`Сочетание занято: ${conflictDef.name}`);
        renderKeybinds(cfg);
        return;
      }

      state.recordingAction = null;
      state.conflictAction = null;
      state.conflictMessage = '';
      pushHotkeysUpdate({ ...hotkeys, [act]: combo });
      toast(`Клавиша назначена: ${formatComboDisplay(combo)}`);
    }, true);
  }

  function init(newDeps = {}) {
    deps = { ...deps, ...(newDeps || {}) };
    state.initialized = true;
    injectStyles();
    bindSettingsEvents();
    bindAudioFxEvents();
    bindGlobalListeners();
    const cfg = getCfg();
    const fx = getFx();
    if (Object.keys(cfg).length) {
      syncControls(cfg, fx);
    }
  }

  window.NexorySettingsUI = {
    FONT_CATEGORIES,
    DOTIFY_FONTS,
    KEYBIND_DEFS,
    DEFAULT_HOTKEYS,
    OVERLAY_POSITIONS,
    init,
    renderFontList,
    renderCustomThemes,
    openCustomThemeModal,
    renderCustomPresets,
    renderKeybinds,
    syncControls,
    isGlobalCombo,
    formatComboDisplay,
  };
})();
