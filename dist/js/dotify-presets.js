// ===== DOTIFY PRESET (.dotifypreset) & PLAYLIST (.dotifyplaylist) ENGINE =====
(() => {
  'use strict';

  const STYLE_ID = 'nexory-dotify-presets-styles';

  let deps = {
    getConfig: () => (typeof NexoryStore !== 'undefined' ? NexoryStore.get() : {}),
    patchConfig: (p) => { if (typeof NexoryStore !== 'undefined') NexoryStore.patch(p); },
    applyAppearance: async () => {},
    syncSettingsControls: () => {},
    renderLibrary: () => {},
    openPlaylistDetail: () => {},
    toast: () => {},
  };

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function clamp(v, lo, hi) {
    const n = Number(v);
    if (!Number.isFinite(n)) return lo;
    return Math.max(lo, Math.min(hi, n));
  }

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent = `
      .dp-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
        gap: 10px;
        margin-top: 8px;
      }
      .dp-card {
        position: relative;
        border-radius: 14px;
        overflow: hidden;
        background: hsl(var(--secondary));
        border: 1px solid var(--border-subtle);
        display: flex;
        flex-direction: column;
        transition: border-color .16s ease, transform .16s ease;
      }
      .dp-card:hover { border-color: var(--border-default); transform: translateY(-1px); }
      .dp-card.active { border-color: hsl(var(--foreground) / .55); box-shadow: 0 0 0 1px hsl(var(--foreground) / .2); }
      .dp-thumb {
        height: 88px;
        background: linear-gradient(135deg, rgba(255,255,255,.06), rgba(255,255,255,.02));
        background-size: cover;
        background-position: center;
        position: relative;
      }
      .dp-thumb-scrim {
        position: absolute;
        inset: 0;
        background: linear-gradient(to top, rgba(0,0,0,.78) 0%, rgba(0,0,0,.15) 60%, transparent 100%);
      }
      .dp-badge {
        position: absolute;
        top: 8px;
        left: 8px;
        font-size: 10px;
        font-weight: 700;
        padding: 2px 7px;
        border-radius: 999px;
        background: rgba(12, 12, 16, .75);
        border: 1px solid rgba(255, 255, 255, .14);
        color: #fff;
        backdrop-filter: blur(8px);
      }
      .dp-del {
        position: absolute;
        top: 7px;
        right: 7px;
        width: 24px;
        height: 24px;
        border-radius: 999px;
        background: rgba(12, 12, 16, .72);
        border: 1px solid rgba(255, 255, 255, .12);
        color: rgba(255, 255, 255, .82);
        font-size: 11px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        opacity: 0;
        transition: opacity .14s ease, background .14s ease;
      }
      .dp-card:hover .dp-del { opacity: 1; }
      .dp-del:hover { background: rgba(239, 68, 68, .85); color: #fff; }
      .dp-body {
        padding: 10px 12px 11px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .dp-name {
        font-size: 13.5px;
        font-weight: 700;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .dp-meta {
        font-size: 11px;
        color: var(--text-tertiary);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .dp-apply {
        height: 30px;
        border-radius: 9px;
        background: hsl(var(--foreground));
        color: hsl(var(--background));
        font-size: 12px;
        font-weight: 700;
        width: 100%;
        transition: opacity .14s ease;
      }
      .dp-apply:hover { opacity: .9; }
      .dp-card.active .dp-apply {
        background: hsl(var(--foreground) / .14);
        color: var(--text-primary);
      }
      .dp-empty {
        padding: 16px 12px;
        border-radius: 12px;
        border: 1px dashed var(--border-subtle);
        text-align: center;
        font-size: 12.5px;
        color: var(--text-tertiary);
        margin-top: 8px;
      }
    `;
    document.head.appendChild(st);
  }

  // Resolve any Dotify theme ID ("slate", "rose", "forest", "midnight", "light-rose", etc.) -> { themeGroup, themeMode }
  function resolveDotifyTheme(rawTheme, rawMode) {
    const groups = window.DOTIFY_THEME_GROUPS || [];
    const t = String(rawTheme || '').trim().toLowerCase();
    const explicitMode = rawMode === 'light' || rawMode === 'dark' || rawMode === 'system' ? rawMode : '';

    if (t) {
      // Exact match on group id
      const byGroup = groups.find((g) => g.id.toLowerCase() === t);
      if (byGroup) {
        return { themeGroup: byGroup.id, themeMode: explicitMode || 'dark' };
      }
      // Exact match on darkThemeId or lightThemeId
      for (const g of groups) {
        if (g.darkThemeId.toLowerCase() === t) {
          return { themeGroup: g.id, themeMode: explicitMode || 'dark' };
        }
        if (g.lightThemeId.toLowerCase() === t) {
          return { themeGroup: g.id, themeMode: explicitMode || 'light' };
        }
      }
      // Alias fallback
      const aliases = {
        blue: { themeGroup: 'sky', themeMode: 'dark' },
        green: { themeGroup: 'mint', themeMode: 'dark' },
        purple: { themeGroup: 'violet', themeMode: 'dark' },
        pink: { themeGroup: 'sakura', themeMode: 'dark' },
        red: { themeGroup: 'crimson', themeMode: 'dark' },
        cyan: { themeGroup: 'aqua', themeMode: 'dark' },
        paper: { themeGroup: 'amoled', themeMode: 'light' },
        mist: { themeGroup: 'slate', themeMode: 'light' },
      };
      if (aliases[t]) {
        return { themeGroup: aliases[t].themeGroup, themeMode: explicitMode || aliases[t].themeMode };
      }
    }
    return { themeGroup: 'amoled', themeMode: explicitMode || 'dark' };
  }

  function decodeAssetLocalhostPath(url) {
    const s = String(url || '').trim();
    if (!/^https?:\/\/asset\.localhost\//i.test(s)) return '';
    try {
      const rest = s.replace(/^https?:\/\/asset\.localhost\//i, '');
      return decodeURIComponent(rest);
    } catch {
      return '';
    }
  }

  async function resolvePresetMediaSource(presetId, slot, rawUrl) {
    const s = String(rawUrl || '').trim();
    if (!s) return '';
    if (/^data:image\//i.test(s)) {
      if (typeof window.NexoryDesktop?.savePresetMedia === 'function') {
        try {
          return await window.NexoryDesktop.savePresetMedia(`${presetId}_${slot}`, s);
        } catch {}
      }
      return s;
    }
    if (/^https?:\/\/asset\.localhost\//i.test(s)) {
      const localPath = decodeAssetLocalhostPath(s);
      if (localPath && typeof window.NexoryDesktop?.fileExists === 'function') {
        const ok = await window.NexoryDesktop.fileExists(localPath).catch(() => false);
        if (ok) return localPath;
      }
      return ''; // broken asset.localhost path from another computer
    }
    if (/^https?:\/\//i.test(s)) {
      return s;
    }
    if (typeof window.NexoryDesktop?.fileExists === 'function') {
      const ok = await window.NexoryDesktop.fileExists(s).catch(() => false);
      if (ok) return s;
    }
    return '';
  }

  function makeTinyThumb(dataUrl) {
    return new Promise((resolve) => {
      if (!dataUrl || !/^data:image\//i.test(dataUrl)) { resolve(''); return; }
      const img = new Image();
      img.onerror = () => resolve('');
      img.onload = () => {
        try {
          const w = 220;
          const h = Math.max(90, Math.round((img.height / Math.max(1, img.width)) * w));
          const c = document.createElement('canvas');
          c.width = w;
          c.height = Math.min(140, h);
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/jpeg', 0.72));
        } catch {
          resolve('');
        }
      };
      img.src = dataUrl;
    });
  }

  function pickScale(val, fallback = 100) {
    const raw = Array.isArray(val) ? val[0] : val;
    const n = Number(raw);
    if (!Number.isFinite(n) || n <= 0) return fallback;
    const allowed = [75, 90, 100, 110, 125];
    return allowed.reduce((best, x) => (Math.abs(x - n) < Math.abs(best - n) ? x : best), 100);
  }

  function mapTabsPos(pos) {
    const p = String(pos || '').toLowerCase();
    if (['left', 'right', 'top', 'bottom', 'bottom_full', 'floating'].includes(p)) return p;
    return 'left';
  }

  function mapTabsStyle(style) {
    const s = String(style || '').toLowerCase();
    if (['default', 'compact', 'full', 'circle', 'floating'].includes(s)) return s;
    return 'default';
  }

  // Parse both Dotify v1 (.data.ui + .data.theme) and v2 (.data.uiSettings + .data.themeSettings)
  async function parseDotifyPreset(rawJson, fallbackName = 'Dotify Preset') {
    const obj = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
    if (!obj || typeof obj !== 'object') throw new Error('Некорректный JSON пресета');
    const data = obj.data && typeof obj.data === 'object' ? obj.data : obj;
    if (!data.ui && !data.uiSettings && !data.theme && !data.themeSettings && !data.gifs) {
      throw new Error('Файл не похож на пресет Dotify');
    }

    const id = String(obj.id || `dp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`);
    const name = String(obj.name || fallbackName).trim() || 'Dotify Preset';

    const rawTheme = data.themeSettings?.theme ?? data.theme ?? 'amoled';
    const rawMode = data.themeSettings?.mode ?? '';
    const { themeGroup, themeMode } = resolveDotifyTheme(rawTheme, rawMode);

    const ui = data.uiSettings || data.ui || {};
    const fontFamily = String(
      ui.font?.family ||
      ui.customfont?.family ||
      (typeof ui.font === 'string' ? ui.font : '') ||
      'YS Text'
    ).trim();
    const fontSize = clamp(ui.font?.size ?? ui.fontsize ?? 15, 12, 20);
    const rawWeight = String(ui.font?.weight || 'auto').toLowerCase();
    const fontWeight = ['400', '500', '600', '700'].includes(rawWeight) ? rawWeight : 'auto';

    const rawRounding = String(ui.rounding || 'medium').toLowerCase();
    const rounding = ['none', 'small', 'medium', 'large'].includes(rawRounding) ? rawRounding : 'medium';

    const scaleWindowed = pickScale(ui.scale?.default ?? ui.defaultscale, 100);
    const scaleFullscreen = ui.scale?.maximized ? pickScale(ui.scale.maximized, 100) : 'auto';

    const tabsPosition = mapTabsPos(ui.tabs?.position);
    const tabsStyle = mapTabsStyle(ui.tabs?.style);
    const autohide = Boolean(ui.tabs?.autohide);
    const adaptiveTabs = Boolean(ui.tabs?.adaptive);

    const tr = ui.transparency || {};
    const glassBlur = clamp(tr.glass?.blur ?? 12, 0, 40);
    const glassOpacity = clamp(tr.opacity ?? 75, 25, 100);

    const vis = ui.visualizer || ui.visualization || {};
    const visEnabled = Boolean(vis.enabled);
    const visStyle = ['bars', 'wave', 'spectrum', 'dots', 'ring'].includes(String(vis.style || '').toLowerCase())
      ? String(vis.style).toLowerCase()
      : 'bars';
    const visPlacement = visEnabled ? (vis.onSlider ? 'slider' : 'strip') : 'off';

    const gifs = data.gifs || {};
    let wallpaperPath = await resolvePresetMediaSource(id, 'bg', gifs.background);
    if (!wallpaperPath && gifs.cover) {
      // If gifs.background was a broken asset.localhost path from another PC, fall back cleanly to gifs.cover!
      wallpaperPath = await resolvePresetMediaSource(id, 'cover', gifs.cover);
    }

    // Compute clean preview thumbnail for Settings gallery (never store 3MB GIF in JSON!)
    let thumb = '';
    const thumbSrc = obj.thumbnail || gifs.background || gifs.cover || '';
    if (/^https?:\/\//i.test(thumbSrc) && !/^https?:\/\/asset\.localhost\//i.test(thumbSrc)) {
      thumb = thumbSrc;
    } else if (/^data:image\//i.test(thumbSrc)) {
      thumb = await makeTinyThumb(thumbSrc);
    }

    // Map Dotify transparency blur/opacity cleanly onto Nexory wallpaper layer
    const wallpaperBlur = wallpaperPath ? clamp(Math.round(glassBlur * 0.65), 0, 32) : 0;
    const wallpaperOpacity = wallpaperPath ? clamp(Math.round(100 - glassOpacity * 0.52), 24, 82) : 32;
    const wallpaperDim = wallpaperPath ? clamp(Math.round(glassOpacity * 0.25), 0, 55) : 0;

    const customCss = String(data.customCss || data.customcss || ui.customCss || '').trim();

    const patch = {
      themeGroup,
      themeMode,
      adaptcover: false,
      font: fontFamily || 'YS Text',
      fontSize,
      fontWeight,
      rounding,
      scaleWindowed,
      scaleFullscreen,
      tabsPosition,
      tabsPos: tabsPosition,
      tabsStyle,
      autohide,
      adaptiveTabs,
      glassBlur,
      glassOpacity,
      visPlacement,
      visStyle,
      fpVisualizer: visEnabled,
      wallpaperPath,
      wallpaperBlur,
      wallpaperOpacity,
      wallpaperDim,
      customCss,
    };

    return {
      id,
      name,
      themeLabel: `${themeGroup} · ${themeMode === 'light' ? 'Светлая' : 'Тёмная'}`,
      fontLabel: fontFamily || 'YS Text',
      hasWallpaper: Boolean(wallpaperPath),
      thumb,
      importedAt: Date.now(),
      patch,
    };
  }

  function getSavedPresets() {
    const cfg = deps.getConfig() || {};
    return Array.isArray(cfg.dotifyPresets) ? cfg.dotifyPresets : [];
  }

  function savePresetList(list, activeId) {
    const patch = { dotifyPresets: list };
    if (activeId !== undefined) patch.activeDotifyPresetId = activeId;
    deps.patchConfig(patch);
  }

  async function applyPreset(preset) {
    if (!preset || !preset.patch) return;
    deps.patchConfig({
      ...preset.patch,
      activeDotifyPresetId: preset.id,
    });
    await deps.applyAppearance();
    deps.syncSettingsControls();
    renderPresetsGrid();
    deps.toast(`Пресет «${preset.name}» применён`);
  }

  async function importPresetFromContent(rawText, fallbackName = 'Dotify Preset', applyNow = true) {
    const parsed = await parseDotifyPreset(rawText, fallbackName);
    const list = getSavedPresets().filter((p) => p.id !== parsed.id);
    list.unshift(parsed);
    savePresetList(list.slice(0, 40), applyNow ? parsed.id : undefined);
    if (applyNow) {
      await applyPreset(parsed);
    } else {
      renderPresetsGrid();
    }
    return parsed;
  }

  async function importPlaylistFromContent(rawText, fallbackName = 'Плейлист Dotify') {
    const obj = typeof rawText === 'string' ? JSON.parse(rawText) : rawText;
    if (!obj || typeof obj !== 'object' || !Array.isArray(obj.songs)) {
      throw new Error('Файл не похож на плейлист Dotify (.dotifyplaylist)');
    }
    const name = String(obj.name || fallbackName).trim() || 'Плейлист Dotify';
    const plId = String(obj.id || `dpl_${Date.now().toString(36)}`);
    const tracks = obj.songs
      .filter((s) => s && (s.id || s.title))
      .map((s) => ({
        id: String(s.id || `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
        source: String(s.source || 'soundcloud').toLowerCase(),
        title: String(s.title || 'Без названия'),
        artist: String(s.artist || ''),
        album: String(s.album || ''),
        cover: String(s.coverArt || s.cover || ''),
        durationMs: Math.round((Number(s.duration) || 0) * 1000) || Number(s.durationMs || 0),
        url: String(s.url || ''),
      }));

    if (!tracks.length) throw new Error('В плейлисте нет треков');

    let cover = '';
    if (obj.cover && /^data:image\//i.test(obj.cover)) {
      cover = (await makeTinyThumb(obj.cover)) || '';
    } else if (obj.cover && /^https?:\/\//i.test(obj.cover)) {
      cover = obj.cover;
    } else {
      cover = tracks[0]?.cover || '';
    }

    const cfg = deps.getConfig() || {};
    const existing = Array.isArray(cfg.playlists) ? [...cfg.playlists] : [];
    const newPl = {
      id: plId,
      name,
      author: String(obj.author || 'Dotify'),
      cover,
      tracks,
      createdAt: Number(obj.created || Date.now()),
    };
    const idx = existing.findIndex((p) => String(p.id) === plId);
    if (idx >= 0) existing[idx] = newPl;
    else existing.unshift(newPl);

    deps.patchConfig({ playlists: existing });
    deps.renderLibrary();
    deps.openPlaylistDetail(newPl);
    deps.toast(`Плейлист «${name}» импортирован (${tracks.length} треков)`);
    return newPl;
  }

  async function importFilePaths(paths) {
    if (!Array.isArray(paths) || !paths.length) return { handled: 0, remaining: [] };
    const remaining = [];
    let handled = 0;
    let lastPreset = null;

    for (const p of paths) {
      const s = String(p || '');
      const low = s.toLowerCase();
      const baseName = s.split(/[\\/]/).pop() || 'Dotify';
      const cleanName = baseName.replace(/\.(dotifypreset|dotifyplaylist)$/i, '');

      if (low.endsWith('.dotifypreset')) {
        try {
          const text = await window.NexoryDesktop.readTextFile(s);
          lastPreset = await importPresetFromContent(text, cleanName, false);
          handled++;
        } catch (e) {
          deps.toast(`Ошибка пресета ${baseName}: ${e?.message || e}`);
        }
      } else if (low.endsWith('.dotifyplaylist')) {
        try {
          const text = await window.NexoryDesktop.readTextFile(s);
          await importPlaylistFromContent(text, cleanName);
          handled++;
        } catch (e) {
          deps.toast(`Ошибка плейлиста ${baseName}: ${e?.message || e}`);
        }
      } else {
        remaining.push(s);
      }
    }

    if (lastPreset) {
      await applyPreset(lastPreset);
    }
    return { handled, remaining };
  }

  async function exportCurrentPreset() {
    const cfg = deps.getConfig() || {};
    const groups = window.DOTIFY_THEME_GROUPS || [];
    const grp = groups.find((g) => g.id === (cfg.themeGroup || 'amoled'));
    const themeId = cfg.themeMode === 'light' ? (grp?.lightThemeId || 'light') : (grp?.darkThemeId || 'amoled');

    const payload = {
      id: `preset_${Date.now()}`,
      name: `Nexory ${grp?.name || cfg.themeGroup || 'AMOLED'}`,
      data: {
        themeSettings: {
          theme: themeId,
          mode: cfg.themeMode || 'dark',
        },
        uiSettings: {
          language: cfg.language || 'ru',
          rounding: cfg.rounding || 'medium',
          visualizer: {
            enabled: cfg.visPlacement !== 'off',
            style: cfg.visStyle || 'bars',
            onSlider: cfg.visPlacement === 'slider',
          },
          transparency: {
            enabled: true,
            opacity: Number(cfg.glassOpacity ?? 75),
            glass: { blur: Number(cfg.glassBlur ?? 12) },
          },
          scale: {
            default: [Number(cfg.scaleWindowed || 100)],
            maximized: [Number(cfg.scaleFullscreen === 'auto' ? (cfg.scaleWindowed || 100) : (cfg.scaleFullscreen || 100))],
          },
          font: {
            family: cfg.font || 'YS Text',
            size: Number(cfg.fontSize || 15),
            weight: cfg.fontWeight === 'auto' ? 'default' : String(cfg.fontWeight || 'default'),
          },
          tabs: {
            position: cfg.tabsPosition || 'left',
            style: cfg.tabsStyle || 'default',
            autohide: Boolean(cfg.autohide),
            adaptive: Boolean(cfg.adaptiveTabs),
          },
        },
        gifs: {
          background: /^https?:\/\//i.test(cfg.wallpaperPath || '') ? cfg.wallpaperPath : '',
        },
        customCss: cfg.customCss || '',
      },
      timestamp: Date.now(),
    };

    try {
      const saved = await window.NexoryDesktop.exportTextFile(
        `nexory-${themeId}.dotifypreset`,
        'dotifypreset',
        JSON.stringify(payload, null, 2)
      );
      if (saved) deps.toast('Пресет сохранён в .dotifypreset');
    } catch (e) {
      deps.toast(`Ошибка экспорта: ${e?.message || e}`);
    }
  }

  function renderPresetsGrid() {
    injectStyles();
    const wrap = $('dotify-presets-list');
    if (!wrap) return;
    const cfg = deps.getConfig() || {};
    const activeId = cfg.activeDotifyPresetId || '';
    const list = getSavedPresets();

    if (!list.length) {
      wrap.innerHTML = `<div class="dp-empty">Нет сохранённых пресетов.<br/>Нажмите «Импорт .dotifypreset» или просто перетащите файл <b>.dotifypreset</b> / <b>.dotifyplaylist</b> прямо в окно Nexory.</div>`;
      return;
    }

    wrap.innerHTML = `<div class="dp-grid">${list.map((p) => {
      const isAct = p.id === activeId;
      const bgStyle = p.thumb ? `background-image:url('${esc(p.thumb)}')` : '';
      return `
        <div class="dp-card ${isAct ? 'active' : ''}" data-dpid="${esc(p.id)}">
          <div class="dp-thumb" style="${bgStyle}">
            <div class="dp-thumb-scrim"></div>
            <span class="dp-badge">${esc(p.themeLabel || 'Dotify')}</span>
            <button class="dp-del" data-dpdel="${esc(p.id)}" title="Удалить пресет">✕</button>
          </div>
          <div class="dp-body">
            <div>
              <div class="dp-name" title="${esc(p.name)}">${esc(p.name)}</div>
              <div class="dp-meta">${esc(p.fontLabel || 'YS Text')}${p.hasWallpaper ? ' · обои' : ''}</div>
            </div>
            <button class="dp-apply" data-dpapply="${esc(p.id)}">${isAct ? 'Применён' : 'Применить'}</button>
          </div>
        </div>
      `;
    }).join('')}</div>`;

    wrap.querySelectorAll('[data-dpapply]').forEach((b) => {
      b.onclick = () => {
        const found = getSavedPresets().find((x) => x.id === b.dataset.dpapply);
        if (found) applyPreset(found);
      };
    });
    wrap.querySelectorAll('[data-dpdel]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const id = b.dataset.dpdel;
        const next = getSavedPresets().filter((x) => x.id !== id);
        const curAct = deps.getConfig()?.activeDotifyPresetId;
        savePresetList(next, curAct === id ? '' : undefined);
        renderPresetsGrid();
        deps.toast('Пресет удалён');
      };
    });
  }

  function init(newDeps = {}) {
    deps = { ...deps, ...newDeps };
    injectStyles();

    if ($('btn-import-dotify-preset')) {
      $('btn-import-dotify-preset').onclick = async () => {
        try {
          const paths = await window.NexoryDesktop.pickCustomFiles('Пресеты Dotify', ['dotifypreset', 'json']);
          if (paths?.length) await importFilePaths(paths);
        } catch (e) {
          deps.toast(`Ошибка импорта: ${e?.message || e}`);
        }
      };
    }

    if ($('btn-export-dotify-preset')) {
      $('btn-export-dotify-preset').onclick = exportCurrentPreset;
    }

    if ($('btn-import-dotify-playlist')) {
      $('btn-import-dotify-playlist').onclick = async () => {
        try {
          const paths = await window.NexoryDesktop.pickCustomFiles('Плейлисты Dotify', ['dotifyplaylist', 'json']);
          if (paths?.length) await importFilePaths(paths);
        } catch (e) {
          deps.toast(`Ошибка импорта: ${e?.message || e}`);
        }
      };
    }

    renderPresetsGrid();
  }

  window.NexoryDotifyPresets = {
    init,
    importFilePaths,
    importPresetFromContent,
    importPlaylistFromContent,
    exportCurrentPreset,
    renderPresetsGrid,
    parseDotifyPreset,
  };
})();
