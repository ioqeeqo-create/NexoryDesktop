// ===== NEXORY LIBRARY, FOLDERS, DISLIKES, HISTORY, IMPORT & CONTEXT MENU (1:1 DOTIFY PARITY) =====
window.NexoryLibraryUI = (() => {
  'use strict';

  const FALLBACK_ART = 'assets/images/nexory-icon.png';
  const STYLE_ID = 'nexory-library-ui-styles';

  const SOLID_HEART_SVG = `<svg width="42" height="42" viewBox="0 0 24 24" fill="currentColor" style="color:hsl(var(--foreground))"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>`;
  const HISTORY_SVG = `<svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="color:hsl(var(--foreground) / .82)"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/></svg>`;
  const FOLDER_SVG = `<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" style="color:hsl(var(--foreground) / .76)"><path d="M3 6.5A2.5 2.5 0 0 1 5.5 4h3.67a2.5 2.5 0 0 1 1.77.73l1.33 1.34c.23.23.55.36.88.36H18.5A2.5 2.5 0 0 1 21 8.93v8.57A2.5 2.5 0 0 1 18.5 20h-13A2.5 2.5 0 0 1 3 17.5v-11z"/></svg>`;
  const PIN_SVG = `<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M16 3a1 1 0 0 1 .7.3l4 4a1 1 0 0 1-1.4 1.4l-.8-.8-3.8 3.8.7 3.7a1 1 0 0 1-.27.9l-1.4 1.4a1 1 0 0 1-1.42 0l-3.3-3.3-4.6 4.6a1 1 0 1 1-1.42-1.42l4.6-4.6-3.3-3.3a1 1 0 0 1 0-1.42l1.4-1.4a1 1 0 0 1 .9-.27l3.7.7 3.8-3.8-.8-.8A1 1 0 0 1 16 3z"/></svg>`;

  let deps = {
    onPlayQueue: null,
    onToggleLike: null,
    onCacheTrack: null,
    onUncacheTrack: null,
    onPatchConfig: null,
    onOpenArtist: null,
    onOpenAlbum: null,
    onWaveByTrack: null,
    onToast: null,
    onOpenContextMenu: null,
    onCreatePlaylist: null,
    onRenamePlaylist: null,
    onDeletePlaylist: null,
    onCreateFolder: null,
    onRenameFolder: null,
    onDeleteFolder: null,
    onMovePlaylistToFolder: null,
    onSetPlaylistCover: null,
    onPinPlaylist: null,
    onRemoveDuplicates: null,
    onImportTracks: null,
    onAddToPlaylist: null,
    onRemoveFromPlaylist: null,
    onRemoveFromQueue: null,
    onPlayNext: null,
    onAddToQueue: null,
    onSaveTrackSettings: null,
    onOpenDetail: null,
  };

  const ui = {
    initialized: false,
    lastState: null,
    lastDetail: null,
    openFolderIds: new Set(),
    historyPeriod: 'all', // today | week | month | all
    detailSearch: '',
    detailSort: 'custom', // custom | title | artist | duration | added | duplicates
    selectMode: false,
    selectedKeys: new Set(),
    lastSelectedKey: null,
    dragPlaylistId: null,
    dragTrackIdx: -1,
    importTab: 'url', // url | text | file
    importFileResult: null,
    importBusy: false,
    importAbortSeq: 0,
    folderModalMode: 'create', // create | rename | move
    folderModalId: null,
    moveModalPlaylistId: null,
  };

  // ===== UTILITIES =====
  function $(id) {
    return document.getElementById(id);
  }

  function qsa(sel, root = document) {
    return Array.from(root.querySelectorAll(sel));
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function notify(msg) {
    if (typeof deps.onToast === 'function') deps.onToast(msg);
  }

  function trackKey(t) {
    if (!t) return '';
    if (t._cachedKey) return String(t._cachedKey);
    return `${t.source || 'yandex'}:${t.id ?? ''}`;
  }

  function normalizeTrackDupKey(t) {
    const title = String(t?.title || '').toLowerCase().replace(/\s+/g, ' ').trim();
    const artist = String(t?.artist || '').toLowerCase().replace(/\s+/g, ' ').trim();
    return `${title}|${artist}`;
  }

  function fmtMs(ms) {
    if (!ms || !Number.isFinite(ms) || ms <= 0) return '';
    const sec = Math.floor(ms / 1000);
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  }

  function fmtDurationTotal(tracks) {
    const totalMs = (tracks || []).reduce((acc, t) => acc + (Number(t?.durationMs) || 0), 0);
    if (!totalMs) return '';
    const mins = Math.round(totalMs / 60000);
    if (mins < 60) return `${mins} мин`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m ? `${h} ч ${m} мин` : `${h} ч`;
  }

  function sourceBadgeLabel(t) {
    if (!t) return 'YM';
    if (t.source === 'local') return t.format || 'LOCAL';
    if (t.source === 'vk') return 'VK';
    if (t.source === 'soundcloud') return 'SC';
    if (t.source === 'deezer') return 'DZ';
    return 'YM';
  }

  function coverHtml(src) {
    if (src) {
      return `<img src="${esc(src)}" loading="lazy" alt="" onerror="this.onerror=null;this.src='${FALLBACK_ART}'" />`;
    }
    return `<div class="cover-fallback"><img src="${FALLBACK_ART}" alt="" /></div>`;
  }

  function getStoreConfig(state) {
    if (state && typeof state === 'object') {
      if (state.config && typeof state.config === 'object') return { ...state.config, ...state };
      return state;
    }
    if (window.NexoryStore?.get) {
      return { ...(ui.lastState || {}), ...window.NexoryStore.get() };
    }
    return ui.lastState || {};
  }

  function patchConfig(part) {
    if (ui.lastState && typeof ui.lastState === 'object') {
      if (ui.lastState.config && typeof ui.lastState.config === 'object') {
        ui.lastState = { ...ui.lastState, ...part, config: { ...ui.lastState.config, ...part } };
      } else {
        ui.lastState = { ...ui.lastState, ...part };
      }
    }
    if (typeof deps.onPatchConfig === 'function') {
      const res = deps.onPatchConfig(part);
      if (res && typeof res === 'object') {
        ui.lastState = { ...(ui.lastState || {}), ...res };
      }
      return res;
    }
    if (window.NexoryStore?.patch) {
      return window.NexoryStore.patch(part);
    }
    return ui.lastState;
  }

  function isLiked(track, cfg) {
    const k = trackKey(track);
    if (!k) return false;
    return (cfg.likes || []).some((x) => trackKey(x) === k);
  }

  function isDisliked(track, cfg) {
    const k = trackKey(track);
    if (!k) return false;
    return (cfg.dislikes || []).some((x) => trackKey(x) === k);
  }

  function isCached(track, cfg) {
    const k = trackKey(track);
    if (!k) return false;
    return (cfg.cachedTracks || []).some((x) => x.trackKey === k);
  }

  function allKnownTracks(cfg) {
    const map = new Map();
    const add = (t) => {
      if (!t || (t.id == null && !t.localPath)) return;
      const k = trackKey(t);
      if (k && !map.has(k)) map.set(k, t);
    };
    (cfg.localTracks || []).forEach(add);
    (cfg.cachedTracks || []).forEach((ct) => add({
      id: ct.trackKey.split(':').slice(1).join(':') || ct.trackKey,
      source: ct.source || ct.trackKey.split(':')[0] || 'yandex',
      title: ct.title,
      artist: ct.artist,
      album: ct.album,
      cover: ct.cover,
      durationMs: ct.durationMs,
      _cachedKey: ct.trackKey,
    }));
    (cfg.likes || []).forEach(add);
    (cfg.recent || []).forEach(add);
    (cfg.playlists || []).forEach((p) => (p.tracks || []).forEach(add));
    return Array.from(map.values());
  }

  function getOfflineTracks(cfg) {
    const cachedAsTracks = (cfg.cachedTracks || []).map((ct) => ({
      id: ct.trackKey.split(':').slice(1).join(':') || ct.trackKey,
      source: ct.source || ct.trackKey.split(':')[0] || 'yandex',
      title: ct.title,
      artist: ct.artist,
      album: ct.album,
      cover: ct.cover,
      durationMs: ct.durationMs,
      _cachedKey: ct.trackKey,
      addedAt: ct.addedAt || 0,
    }));
    return [...(cfg.localTracks || []), ...cachedAsTracks];
  }

  function getPlaylistFolderId(pl, cfg) {
    if (!pl) return null;
    if (pl.folderId) return pl.folderId;
    if (cfg.folderPlacement && cfg.folderPlacement[pl.id]) return cfg.folderPlacement[pl.id];
    return null;
  }

  // ===== COMPLEMENTARY RUNTIME STYLES (ONLY RULES NOT IN app.css) =====
  function injectStyles() {
    if (typeof document === 'undefined' || $(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .lib-card { position: relative; }
      .lib-card-hover-play {
        position: absolute;
        right: 9px;
        bottom: 9px;
        z-index: 5;
        width: 36px;
        height: 36px;
        border-radius: 999px;
        background: hsl(var(--primary));
        color: hsl(var(--primary-foreground));
        display: inline-flex;
        align-items: center;
        justify-content: center;
        opacity: 0;
        transform: translateY(6px);
        box-shadow: 0 8px 22px rgba(0, 0, 0, 0.42);
        transition: opacity 0.16s ease, transform 0.18s cubic-bezier(0.22, 1, 0.36, 1);
      }
      .lib-card:hover .lib-card-hover-play { opacity: 1; transform: translateY(0); }
      .lib-card-hover-play:hover { transform: scale(1.07); }
      .lib-card-menu-btn {
        position: absolute;
        top: 8px;
        left: 8px;
        z-index: 5;
        width: 26px;
        height: 26px;
        border-radius: 999px;
        background: rgba(10, 10, 14, 0.72);
        color: #fff;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        opacity: 0;
        transition: opacity 0.15s ease, background 0.15s ease;
      }
      .lib-card:hover .lib-card-menu-btn,
      .lib-card-menu-btn:focus-visible { opacity: 1; }
      .lib-card-menu-btn:hover { background: rgba(10, 10, 14, 0.92); }
      .lib-folder-card.open { border-color: hsl(var(--primary) / 0.55); background: var(--bg-selected); }
      .lib-folder-actions { display: flex; align-items: center; gap: 4px; flex-shrink: 0; }
      .lib-folder-drawer {
        grid-column: 1 / -1;
        padding: 14px 16px;
        border-radius: var(--radius-dialog);
        background: var(--bg-plate);
        border: 1px solid var(--border-default);
        animation: page-enter 0.2s ease both;
      }
      .lib-folder-drawer-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 12px;
        flex-wrap: wrap;
      }
      .lib-folder-drawer-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
        gap: 16px;
      }
      .track-row.selectable { grid-template-columns: 26px 42px 1fr auto auto auto; }
      .track-row.is-dup { box-shadow: inset 3px 0 0 #f59e0b; }
      .import-preview-list {
        max-height: 165px;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 4px;
        padding: 8px;
        border-radius: 10px;
        background: hsl(var(--secondary) / 0.7);
        border: 1px solid var(--border-subtle);
        text-align: left;
        margin-bottom: 8px;
      }
      .import-preview-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 12px;
        padding: 4px 6px;
        border-radius: 6px;
        background: var(--bg-plate);
      }
      .import-preview-row.matched { border-left: 2px solid #10b981; }
      .import-preview-row.unmatched { border-left: 2px solid #f87171; opacity: 0.75; }
      .import-progress-bar {
        width: 100%;
        height: 6px;
        border-radius: 999px;
        background: hsl(var(--secondary));
        overflow: hidden;
        margin: 6px 0;
      }
      .import-progress-fill {
        height: 100%;
        width: 0%;
        background: hsl(var(--primary));
        transition: width 0.2s ease;
      }
    `;
    document.head.appendChild(style);
  }

  // ===== MODAL: FOLDER (#modal-folder from dist/index.html) =====
  function bindFolderModal() {
    const modal = $('modal-folder');
    if (!modal || modal.dataset.nexoryFolderBound === '1') return;
    modal.dataset.nexoryFolderBound = '1';

    // Ensure move-to-folder list container exists inside #modal-folder without disturbing existing IDs
    const card = modal.querySelector('.modal-card');
    if (card && !$('folder-modal-move-wrap')) {
      const moveWrap = document.createElement('div');
      moveWrap.id = 'folder-modal-move-wrap';
      moveWrap.className = 'hidden';
      moveWrap.innerHTML = `
        <div id="folder-modal-move-sub" style="font-size:12.5px;color:var(--text-secondary);margin-bottom:10px"></div>
        <div id="folder-modal-pick-list" class="pl-pick-list"></div>
      `;
      card.appendChild(moveWrap);
    }

    modal.addEventListener('click', (e) => {
      if (e.target === modal || e.target.closest('[data-close-modal="modal-folder"]')) {
        modal.classList.remove('open');
        return;
      }
      const pick = e.target.closest('[data-move-folder-id]');
      if (pick && ui.moveModalPlaylistId) {
        const fid = pick.dataset.moveFolderId || null;
        movePlaylistToFolder(ui.moveModalPlaylistId, fid || null);
        modal.classList.remove('open');
      }
    });

    $('btn-folder-save')?.addEventListener('click', () => {
      const name = $('inp-folder-name')?.value?.trim() || '';
      if (!name) {
        notify('Введи название папки');
        return;
      }
      if (ui.folderModalMode === 'rename' && ui.folderModalId) {
        renameFolder(ui.folderModalId, name);
      } else {
        createFolder(name);
      }
      modal.classList.remove('open');
    });

    $('btn-folder-delete')?.addEventListener('click', () => {
      if (ui.folderModalId) {
        deleteFolder(ui.folderModalId);
        modal.classList.remove('open');
      }
    });

    $('inp-folder-name')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') $('btn-folder-save')?.click();
    });
  }

  function openFolderModal(mode, folderId = null, currentName = '', playlistId = null) {
    bindFolderModal();
    const modal = $('modal-folder');
    if (!modal) return;

    ui.folderModalMode = mode;
    ui.folderModalId = folderId;
    ui.moveModalPlaylistId = playlistId;

    const card = modal.querySelector('.modal-card');
    const formStack = card?.querySelector('div[style*="flex-direction:column"]');
    const moveWrap = $('folder-modal-move-wrap');
    const delBtn = $('btn-folder-delete');
    const titleEl = $('modal-folder-title');
    const saveBtn = $('btn-folder-save');
    const inp = $('inp-folder-name');

    if (mode === 'move') {
      const cfg = getStoreConfig();
      const pl = (cfg.playlists || []).find((p) => p.id === playlistId);
      const curFid = getPlaylistFolderId(pl, cfg);
      const folders = cfg.folders || [];
      if (titleEl) titleEl.textContent = 'Переместить в папку';
      if (formStack) formStack.classList.add('hidden');
      if (moveWrap) moveWrap.classList.remove('hidden');
      if ($('folder-modal-move-sub')) $('folder-modal-move-sub').textContent = pl ? `Плейлист: ${pl.name}` : '';

      const rows = [];
      if (curFid) {
        rows.push(`<button class="pl-pick-row" data-move-folder-id=""><span style="font-weight:600;font-size:13px">Убрать из папки (в корень)</span><span style="font-size:12px;color:var(--text-tertiary)">Корень</span></button>`);
      }
      for (const f of folders) {
        const active = f.id === curFid;
        rows.push(`<button class="pl-pick-row" data-move-folder-id="${esc(f.id)}"><span style="font-weight:600;font-size:13px">${esc(f.name)}</span><span style="font-size:12px;color:var(--text-tertiary)">${active ? 'Текущая ✓' : 'Выбрать'}</span></button>`);
      }
      if (!folders.length) {
        rows.push(`<div style="font-size:12.5px;color:var(--text-tertiary);padding:8px 0">Папок пока нет — создай папку в Медиатеке</div>`);
      }
      if ($('folder-modal-pick-list')) $('folder-modal-pick-list').innerHTML = rows.join('');
    } else {
      if (formStack) formStack.classList.remove('hidden');
      if (moveWrap) moveWrap.classList.add('hidden');
      if (titleEl) titleEl.textContent = mode === 'rename' ? 'Переименовать папку' : 'Новая папка';
      if (saveBtn) saveBtn.textContent = mode === 'rename' ? 'Сохранить' : 'Создать';
      if (delBtn) delBtn.classList.toggle('hidden', mode !== 'rename');
      if (inp) inp.value = currentName || '';
      setTimeout(() => inp?.focus?.(), 40);
    }

    modal.classList.add('open');
  }

  // ===== FOLDER & PLAYLIST MUTATIONS =====
  function createFolder(name) {
    const clean = String(name || '').trim();
    if (!clean) return null;
    if (typeof deps.onCreateFolder === 'function') {
      return deps.onCreateFolder(clean);
    }
    const cfg = getStoreConfig();
    const folders = [...(cfg.folders || [])];
    const folder = {
      id: `fld_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: clean,
      position: folders.length,
      createdAt: Date.now(),
    };
    folders.push(folder);
    patchConfig({ folders });
    notify(`Папка «${clean}» создана`);
    renderLibrary(getStoreConfig());
    return folder;
  }

  function renameFolder(folderId, name) {
    const clean = String(name || '').trim();
    if (!clean || !folderId) return;
    if (typeof deps.onRenameFolder === 'function') {
      return deps.onRenameFolder(folderId, clean);
    }
    const cfg = getStoreConfig();
    const folders = (cfg.folders || []).map((f) => (f.id === folderId ? { ...f, name: clean } : f));
    patchConfig({ folders });
    if (ui.lastDetail?.type === 'folder' && ui.lastDetail.id === folderId) {
      ui.lastDetail.title = clean;
      renderDetail(ui.lastDetail, getStoreConfig());
    } else {
      renderLibrary(getStoreConfig());
    }
    notify('Папка переименована');
  }

  function deleteFolder(folderId) {
    if (!folderId) return;
    if (typeof deps.onDeleteFolder === 'function') {
      return deps.onDeleteFolder(folderId);
    }
    const cfg = getStoreConfig();
    const folders = (cfg.folders || []).filter((f) => f.id !== folderId);
    const playlists = (cfg.playlists || []).map((p) => (p.folderId === folderId ? { ...p, folderId: null } : p));
    const folderPlacement = { ...(cfg.folderPlacement || {}) };
    for (const [pid, fid] of Object.entries(folderPlacement)) {
      if (fid === folderId) delete folderPlacement[pid];
    }
    ui.openFolderIds.delete(folderId);
    patchConfig({ folders, playlists, folderPlacement });
    if (ui.lastDetail?.type === 'folder' && ui.lastDetail.id === folderId) {
      ui.lastDetail = null;
    }
    notify('Папка удалена (плейлисты сохранены)');
    renderLibrary(getStoreConfig());
  }

  function movePlaylistToFolder(playlistId, folderId) {
    if (!playlistId) return;
    if (typeof deps.onMovePlaylistToFolder === 'function') {
      return deps.onMovePlaylistToFolder(playlistId, folderId || null);
    }
    const cfg = getStoreConfig();
    const fid = folderId || null;
    const playlists = (cfg.playlists || []).map((p) => (p.id === playlistId ? { ...p, folderId: fid } : p));
    const folderPlacement = { ...(cfg.folderPlacement || {}) };
    if (fid) folderPlacement[playlistId] = fid;
    else delete folderPlacement[playlistId];
    patchConfig({ playlists, folderPlacement });
    notify(fid ? 'Плейлист перемещён в папку' : 'Плейлист перемещён из папки');
    renderLibrary(getStoreConfig());
  }

  function togglePinPlaylist(playlistId) {
    if (!playlistId) return;
    if (typeof deps.onPinPlaylist === 'function') {
      return deps.onPinPlaylist(playlistId);
    }
    const cfg = getStoreConfig();
    let pinnedNow = false;
    const playlists = (cfg.playlists || []).map((p) => {
      if (p.id !== playlistId) return p;
      pinnedNow = !p.pinned;
      return { ...p, pinned: pinnedNow };
    });
    patchConfig({ playlists });
    notify(pinnedNow ? 'Плейлист закреплён' : 'Плейлист откреплён');
    if (ui.lastDetail?.type === 'playlist' && ui.lastDetail.id === playlistId) {
      renderDetail(ui.lastDetail, getStoreConfig());
    } else {
      renderLibrary(getStoreConfig());
    }
  }

  async function pickAndSetPlaylistCover(playlistId) {
    if (!playlistId) return;
    if (typeof deps.onSetPlaylistCover === 'function') {
      return deps.onSetPlaylistCover(playlistId);
    }
    try {
      const p = await window.NexoryDesktop?.pickCustomFile?.('Обложка плейлиста', ['png', 'jpg', 'jpeg', 'webp']);
      if (!p) return;
      const url = await window.NexoryDesktop?.getAssetUrl?.(p);
      if (!url) return;
      const cfg = getStoreConfig();
      const playlists = (cfg.playlists || []).map((pl) => (pl.id === playlistId ? { ...pl, cover: url } : pl));
      patchConfig({ playlists });
      notify('Обложка плейлиста обновлена');
      if (ui.lastDetail?.type === 'playlist' && ui.lastDetail.id === playlistId) {
        ui.lastDetail.cover = url;
        renderDetail(ui.lastDetail, getStoreConfig());
      } else {
        renderLibrary(getStoreConfig());
      }
    } catch (e) {
      notify(`Не удалось обновить обложку: ${e?.message || e}`);
    }
  }

  function removeDuplicatesFromPlaylist(playlistId) {
    if (!playlistId) return;
    if (typeof deps.onRemoveDuplicates === 'function') {
      return deps.onRemoveDuplicates(playlistId);
    }
    const cfg = getStoreConfig();
    const pl = (cfg.playlists || []).find((p) => p.id === playlistId);
    if (!pl) return;
    const seen = new Set();
    const deduped = [];
    let removed = 0;
    for (const t of pl.tracks || []) {
      const dk = normalizeTrackDupKey(t);
      if (seen.has(dk)) {
        removed++;
      } else {
        seen.add(dk);
        deduped.push(t);
      }
    }
    if (!removed) {
      notify('Дубликаты не найдены');
      return;
    }
    const playlists = (cfg.playlists || []).map((p) => (p.id === playlistId ? { ...p, tracks: deduped } : p));
    patchConfig({ playlists });
    notify(`Удалено дубликатов: ${removed}`);
    if (ui.detailSort === 'duplicates') ui.detailSort = 'custom';
    if (ui.lastDetail?.type === 'playlist' && ui.lastDetail.id === playlistId) {
      ui.lastDetail.tracks = deduped;
      renderDetail(ui.lastDetail, getStoreConfig());
    }
  }

  function exportPlaylistFile(detail, format = 'm3u') {
    if (!detail) return;
    const tracks = detail.tracks || [];
    const safeName = String(detail.title || 'playlist').replace(/[\\/:*?"<>|]+/g, '_');
    let content = '';
    let mime = 'text/plain;charset=utf-8';
    let ext = format;
    if (format === 'json') {
      mime = 'application/json;charset=utf-8';
      content = JSON.stringify({ title: detail.title, tracks }, null, 2);
    } else {
      const lines = ['#EXTM3U', `#PLAYLIST:${detail.title || 'Nexory Playlist'}`];
      for (const t of tracks) {
        const sec = t.durationMs ? Math.round(t.durationMs / 1000) : -1;
        lines.push(`#EXTINF:${sec},${t.artist || 'Unknown'} - ${t.title || 'Untitled'}`);
        if (t.localPath) lines.push(t.localPath);
        else if (t.url) lines.push(t.url);
        else lines.push(`nexory://${t.source || 'yandex'}/${t.id}`);
      }
      content = lines.join('\n');
      ext = 'm3u';
    }
    const blob = new Blob([content], { type: mime });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${safeName}.${ext}`;
    a.click();
    URL.revokeObjectURL(a.href);
    notify(`Экспортировано в ${ext.toUpperCase()}`);
  }

  // ===== DISLIKES =====
  function toggleDislike(track) {
    if (!track) return { disliked: false };
    const cfg = getStoreConfig();
    const k = trackKey(track);
    const list = cfg.dislikes || [];
    const exists = list.some((x) => trackKey(x) === k);
    const dislikes = exists
      ? list.filter((x) => trackKey(x) !== k)
      : [{ ...track, dislikedAt: Date.now() }, ...list];
    patchConfig({ dislikes });
    notify(exists ? 'Убрано из дизлайков' : 'Добавлено в дизлайки');
    if (ui.lastDetail?.type === 'dislikes') {
      ui.lastDetail.tracks = dislikes;
      renderDetail(ui.lastDetail, getStoreConfig());
    } else if (ui.lastState && !ui.lastDetail) {
      renderLibrary(getStoreConfig());
    }
    return { disliked: !exists, track, dislikes };
  }

  // ===== TOOLBAR BINDING =====
  function bindLibraryToolbarButtons() {
    const addFolderBtn = $('btn-lib-add-folder');
    if (addFolderBtn && addFolderBtn.dataset.nexoryFolderBtnBound !== '1') {
      addFolderBtn.dataset.nexoryFolderBtnBound = '1';
      addFolderBtn.addEventListener('click', () => openFolderModal('create'));
    }
    const importBtn = $('btn-lib-import-modal');
    if (importBtn && importBtn.dataset.nexoryImpBtnBound !== '1') {
      importBtn.dataset.nexoryImpBtnBound = '1';
      importBtn.addEventListener('click', () => openImportModal('url'));
    }
    const addPlBtn = $('btn-lib-add-pl');
    if (addPlBtn && addPlBtn.dataset.nexoryPlBtnBound !== '1' && typeof deps.onCreatePlaylist === 'function') {
      addPlBtn.dataset.nexoryPlBtnBound = '1';
      addPlBtn.addEventListener('click', () => deps.onCreatePlaylist());
    }
  }

  // ===== RENDER LIBRARY GRID =====
  function renderFolderCardHtml(folder, nestedPlaylists, isOpen) {
    const count = nestedPlaylists.length;
    const shown = nestedPlaylists.slice(0, 4);
    const thumbs = [];
    for (let i = 0; i < Math.min(4, shown.length); i++) {
      const cov = shown[i].cover || (shown[i].tracks || []).find((t) => t.cover)?.cover;
      if (cov) thumbs.push(`<img src="${esc(cov)}" loading="lazy" alt="" onerror="this.src='${FALLBACK_ART}'" />`);
      else thumbs.push(`<div style="background:hsl(var(--foreground)/.06)"></div>`);
    }
    const countLabel = count === 0 ? 'Пустая папка' : `${count} ${count === 1 ? 'плейлист' : (count < 5 ? 'плейлиста' : 'плейлистов')}`;
    return `
      <div class="lib-folder-card ${isOpen ? 'open' : ''}" data-folder-card="${esc(folder.id)}" data-drop-folder="${esc(folder.id)}">
        <div class="lib-folder-thumb ${thumbs.length ? '' : 'empty'}">
          ${thumbs.length ? thumbs.join('') : FOLDER_SVG}
        </div>
        <div class="lib-folder-meta">
          <div class="lib-folder-name">${esc(folder.name)}</div>
          <div class="lib-folder-count">${esc(countLabel)}</div>
        </div>
        <span class="lib-folder-badge">${count}</span>
        <div class="lib-folder-actions">
          <button class="icon-action" data-folder-menu="${esc(folder.id)}" title="Действия с папкой">⋮</button>
        </div>
      </div>`;
  }

  function libCollageHtml(tracks, customCover = null) {
    if (customCover) {
      return `<img src="${esc(customCover)}" loading="lazy" alt="" onerror="this.src='${FALLBACK_ART}'" />`;
    }
    const covers = [];
    for (const t of tracks || []) {
      if (t.cover && !covers.includes(t.cover)) covers.push(t.cover);
      if (covers.length >= 4) break;
    }
    if (!covers.length) return `<span class="ico ico-xl ico-library" style="opacity:.45"></span>`;
    if (covers.length < 4) return `<img src="${esc(covers[0])}" loading="lazy" alt="" onerror="this.src='${FALLBACK_ART}'" />`;
    return covers.map((c) => `<img src="${esc(c)}" loading="lazy" alt="" onerror="this.src='${FALLBACK_ART}'" />`).join('');
  }

  function isCollagePlaylist(pl) {
    if (pl.cover) return false;
    const covers = new Set();
    for (const t of pl.tracks || []) {
      if (t.cover) covers.add(t.cover);
      if (covers.size >= 4) return true;
    }
    return false;
  }

  function renderPlaylistCardHtml(pl) {
    const collage = isCollagePlaylist(pl);
    return `
      <div class="lib-card" draggable="true" data-open-pl="${esc(pl.id)}" data-pl-id="${esc(pl.id)}">
        <div class="lib-card-art ${collage ? 'collage' : ''}">
          ${libCollageHtml(pl.tracks, pl.cover)}
          ${pl.pinned ? `<span class="lib-card-pin-badge" title="Закреплено">${PIN_SVG}</span>` : ''}
          <button class="lib-card-menu-btn" data-pl-menu="${esc(pl.id)}" title="Меню плейлиста">⋮</button>
          <button class="lib-card-hover-play" data-pl-play="${esc(pl.id)}" title="Слушать плейлист"><span class="ico ico-sm ico-play"></span></button>
        </div>
        <div class="lib-card-title">${esc(pl.name)}</div>
        <div class="lib-card-sub">Плейлист</div>
        <div class="lib-card-count">${(pl.tracks || []).length} треков</div>
      </div>`;
  }

  function renderLibrary(state) {
    injectStyles();
    bindLibraryToolbarButtons();
    ui.lastState = state || ui.lastState || {};
    const cfg = getStoreConfig(ui.lastState);

    $('lib-root-pane')?.classList.remove('hidden');
    $('lib-detail-pane')?.classList.add('hidden');
    ui.lastDetail = null;

    const libTab = cfg.libTab || 'all';
    const libSort = cfg.libSort || 'newest';
    const q = String(cfg.libFilterText || '').trim().toLowerCase();
    const srcF = cfg.libFilterSrc || 'all';
    const matchText = (s) => !q || String(s || '').toLowerCase().includes(q);
    const matchTrack = (t) => matchText(`${t?.title || ''} ${t?.artist || ''} ${t?.album || ''}`) && (srcF === 'all' || t?.source === srcF);

    qsa('#lib-inline-tabs .lib-inline-tab').forEach((b) => b.classList.toggle('active', b.dataset.ltab === libTab));
    qsa('#lib-filter-bar [data-lsrc]').forEach((b) => b.classList.toggle('active', b.dataset.lsrc === srcF));

    const statsEl = $('lib-stats');
    if (statsEl) {
      const totalPls = (cfg.playlists || []).length;
      const totalFlds = (cfg.folders || []).length;
      const totalFav = (cfg.likes || []).length;
      const totalOff = getOfflineTracks(cfg).length;
      statsEl.textContent = `${totalPls} плейлистов · ${totalFlds} папок · ${totalFav} лайков · ${totalOff} офлайн`;
    }

    const grid = $('lib-grid');
    const empty = $('lib-empty');
    if (!grid) return;

    const foldersRow = $('lib-folders-row');
    let cards = [];

    if (libTab === 'all' || libTab === 'playlists') {
      const favTracks = (cfg.likes || []).filter(matchTrack);
      const offlineTracks = getOfflineTracks(cfg).filter(matchTrack);

      if (matchText('Мне нравится Любимые')) {
        cards.push(`
          <div class="lib-card" data-open-builtin="favorites">
            <div class="lib-card-art">
              ${SOLID_HEART_SVG}
              <button class="lib-card-hover-play" data-builtin-play="favorites" title="Слушать"><span class="ico ico-sm ico-play"></span></button>
            </div>
            <div class="lib-card-title">Мне нравится</div>
            <div class="lib-card-sub">Любимые треки</div>
            <div class="lib-card-count">${favTracks.length} треков</div>
          </div>`);
      }

      if (matchText('Локальные Офлайн Скачанные кеш кэш')) {
        cards.push(`
          <div class="lib-card" data-open-builtin="offline">
            <div class="lib-card-art">
              <span class="ico ico-xl ico-download" style="color:hsl(var(--foreground)/.78)"></span>
              <button class="lib-card-hover-play" data-builtin-play="offline" title="Слушать"><span class="ico ico-sm ico-play"></span></button>
            </div>
            <div class="lib-card-title">Локальные / Офлайн</div>
            <div class="lib-card-sub">Файлы и кеш</div>
            <div class="lib-card-count">${offlineTracks.length} треков</div>
          </div>`);
      }

      const allPls = [...(cfg.playlists || [])];
      let pls = allPls.filter((p) => {
        if (!matchText(p.name)) return false;
        if (srcF !== 'all' && !(p.tracks || []).some((t) => t.source === srcF)) return false;
        return true;
      });

      if (libSort === 'alpha') {
        pls.sort((a, b) => (Number(Boolean(b.pinned)) - Number(Boolean(a.pinned))) || (a.name || '').localeCompare(b.name || '', 'ru'));
      } else if (libSort === 'count') {
        pls.sort((a, b) => (Number(Boolean(b.pinned)) - Number(Boolean(a.pinned))) || ((b.tracks?.length || 0) - (a.tracks?.length || 0)));
      } else {
        pls.sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
      }

      const folders = [...(cfg.folders || [])].sort((a, b) => (a.position || 0) - (b.position || 0));
      const folderMap = new Map(folders.map((f) => [f.id, []]));
      const rootPls = [];

      for (const pl of pls) {
        const fid = getPlaylistFolderId(pl, cfg);
        if (fid && folderMap.has(fid) && !q) {
          folderMap.get(fid).push(pl);
        } else {
          rootPls.push(pl);
        }
      }

      const folderCards = [];
      for (const f of folders) {
        if (q && !matchText(f.name)) continue;
        const nested = folderMap.get(f.id) || [];
        const isOpen = ui.openFolderIds.has(f.id);
        folderCards.push(renderFolderCardHtml(f, nested, isOpen));
        if (isOpen) {
          folderCards.push(`
            <div class="lib-folder-drawer" data-folder-drawer="${esc(f.id)}">
              <div class="lib-folder-drawer-head">
                <div style="display:flex;align-items:center;gap:10px">
                  ${FOLDER_SVG}
                  <div>
                    <div style="font-weight:700;font-size:15px">${esc(f.name)}</div>
                    <div style="font-size:12px;color:var(--text-tertiary)">${nested.length} плейлистов</div>
                  </div>
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap">
                  <button class="btn-secondary" style="height:30px;font-size:12px" data-folder-open-detail="${esc(f.id)}">Открыть</button>
                  <button class="btn-secondary" style="height:30px;font-size:12px" data-folder-rename="${esc(f.id)}">Переименовать</button>
                  <button class="btn-secondary btn-danger" style="height:30px;font-size:12px" data-folder-delete="${esc(f.id)}">Удалить</button>
                  <button class="btn-secondary" style="height:30px;font-size:12px" data-folder-close="${esc(f.id)}">Свернуть</button>
                </div>
              </div>
              ${nested.length
                ? `<div class="lib-folder-drawer-grid">${nested.map((pl) => renderPlaylistCardHtml(pl)).join('')}</div>`
                : `<div style="font-size:12.5px;color:var(--text-tertiary);padding:8px 2px">Папка пуста — перетащи сюда плейлист или выбери «Переместить в папку» в меню плейлиста</div>`}
            </div>`);
        }
      }

      if (foldersRow) {
        foldersRow.innerHTML = folderCards.join('');
        foldersRow.classList.toggle('hidden', !folderCards.length);
      } else {
        cards.push(...folderCards);
      }

      for (const pl of rootPls) {
        cards.push(renderPlaylistCardHtml(pl));
      }
    } else if (libTab === 'albums') {
      if (foldersRow) foldersRow.classList.add('hidden');
      const albMap = new Map();
      for (const t of allKnownTracks(cfg).filter(matchTrack)) {
        const alb = (t.album || '').trim();
        if (!alb) continue;
        const k = `${alb.toLowerCase()}::${(t.artist || '').split(',')[0].trim().toLowerCase()}`;
        if (!albMap.has(k)) albMap.set(k, { title: alb, artist: t.artist, cover: t.cover, tracks: [] });
        const item = albMap.get(k);
        if (!item.cover && t.cover) item.cover = t.cover;
        item.tracks.push(t);
      }
      const albums = Array.from(albMap.values());
      if (libSort === 'alpha') albums.sort((a, b) => a.title.localeCompare(b.title, 'ru'));
      else if (libSort === 'count') albums.sort((a, b) => b.tracks.length - a.tracks.length);

      cards = albums.map((a, i) => `
        <div class="lib-card" data-open-album="${i}" data-alb-title="${esc(a.title)}" data-alb-artist="${esc(a.artist)}">
          <div class="lib-card-art">
            ${coverHtml(a.cover)}
            <button class="lib-card-hover-play" data-alb-play="${i}" data-alb-title="${esc(a.title)}" title="Слушать альбом"><span class="ico ico-sm ico-play"></span></button>
          </div>
          <div class="lib-card-title">${esc(a.title)}</div>
          <div class="lib-card-sub">${esc(a.artist)}</div>
          <div class="lib-card-count">${a.tracks.length} треков</div>
        </div>`);
    } else if (libTab === 'artists') {
      if (foldersRow) foldersRow.classList.add('hidden');
      const artMap = new Map();
      // 1. Subscribed artists first (from 1:1 Dotify Artist Page)
      for (const sa of (cfg.subscribedArtists || [])) {
        if (!sa?.name) continue;
        if (q && !sa.name.toLowerCase().includes(q)) continue;
        if (srcFilter !== 'all' && sa.source && sa.source !== srcFilter) continue;
        const k = sa.name.toLowerCase();
        artMap.set(k, {
          id: sa.id || '',
          source: sa.source || 'yandex',
          name: sa.name,
          avatar: sa.avatar || sa.cover || null,
          cover: sa.avatar || sa.cover || null,
          followers: Number(sa.followers || 0),
          subscribed: true,
          tracks: [],
        });
      }
      // 2. Artists from saved/local/liked tracks
      for (const t of allKnownTracks(cfg).filter(matchTrack)) {
        const name = (t.artist || '').split(',')[0].trim();
        if (!name || name === '—') continue;
        const k = name.toLowerCase();
        if (!artMap.has(k)) {
          artMap.set(k, {
            id: t.artistId || '',
            source: t.source || '',
            name,
            avatar: t.cover || null,
            cover: t.cover || null,
            followers: 0,
            subscribed: false,
            tracks: [],
          });
        }
        const item = artMap.get(k);
        if (!item.id && t.artistId) item.id = t.artistId;
        if (!item.cover && t.cover) { item.cover = t.cover; item.avatar = t.cover; }
        item.tracks.push(t);
      }
      const artists = Array.from(artMap.values());
      if (libSort === 'alpha') artists.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
      else artists.sort((a, b) => (Number(b.subscribed) - Number(a.subscribed)) || (b.tracks.length - a.tracks.length));

      cards = artists.map((a) => {
        const subLabel = a.subscribed
          ? (a.tracks.length ? `Подписка · ${a.tracks.length} тр.` : 'Вы подписаны')
          : `${a.tracks.length} треков`;
        if (window.NexoryArtistUI?.renderArtistCardHtml) {
          return window.NexoryArtistUI.renderArtistCardHtml(a, { subtitle: subLabel });
        }
        return `
          <div class="lib-card" data-open-artist="${esc(a.name)}">
            <div class="lib-card-art artist-round">
              ${coverHtml(a.cover)}
              <button class="lib-card-hover-play" data-artist-play="${esc(a.name)}" title="Слушать исполнителя"><span class="ico ico-sm ico-play"></span></button>
            </div>
            <div class="lib-card-title" style="text-align:center">${esc(a.name)}</div>
            <div class="lib-card-count" style="text-align:center">${esc(subLabel)}</div>
          </div>`;
      });
    }

    if (!cards.length) {
      grid.classList.add('hidden');
      if (empty) empty.classList.remove('hidden');
      const titleEl = $('lib-empty-title');
      if (titleEl) {
        titleEl.textContent = libTab === 'albums' ? 'Альбомов пока нет' : (libTab === 'artists' ? 'Исполнителей пока нет' : 'Пока пусто');
      }
    } else {
      if (empty) empty.classList.add('hidden');
      grid.classList.remove('hidden');
      grid.innerHTML = cards.join('');
    }
  }

  // ===== DETAIL VIEW (ALIGNED 100% WITH #lib-detail-pane, #detail-toolbar, #detail-multiselect-bar, #detail-history-periods) =====
  function filterByHistoryPeriod(tracks, period) {
    if (!period || period === 'all') return tracks;
    const now = Date.now();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const cutoff = period === 'today'
      ? startOfToday.getTime()
      : (period === 'week' ? now - 7 * 86400000 : now - 30 * 86400000);
    return tracks.filter((t) => {
      const ts = Number(t?.playedAt || t?.addedAt || 0);
      return ts ? ts >= cutoff : true;
    });
  }

  function sortAndFilterDetailTracks(tracks) {
    let out = (tracks || []).map((t, origIdx) => ({ track: t, origIdx }));
    const q = ui.detailSearch.trim().toLowerCase();
    if (q) {
      out = out.filter(({ track }) =>
        `${track.title || ''} ${track.artist || ''} ${track.album || ''}`.toLowerCase().includes(q)
      );
    }

    const dupCounts = new Map();
    for (const { track } of out) {
      const dk = normalizeTrackDupKey(track);
      dupCounts.set(dk, (dupCounts.get(dk) || 0) + 1);
    }

    if (ui.detailSort === 'duplicates') {
      out = out.filter(({ track }) => (dupCounts.get(normalizeTrackDupKey(track)) || 0) > 1);
      out.sort((a, b) => normalizeTrackDupKey(a.track).localeCompare(normalizeTrackDupKey(b.track), 'ru'));
    } else if (ui.detailSort === 'title' || ui.detailSort === 'title_asc') {
      out.sort((a, b) => (a.track.title || '').localeCompare(b.track.title || '', 'ru'));
    } else if (ui.detailSort === 'title_desc') {
      out.sort((a, b) => (b.track.title || '').localeCompare(a.track.title || '', 'ru'));
    } else if (ui.detailSort === 'artist' || ui.detailSort === 'artist_asc') {
      out.sort((a, b) => (a.track.artist || '').localeCompare(b.track.artist || '', 'ru'));
    } else if (ui.detailSort === 'artist_desc') {
      out.sort((a, b) => (b.track.artist || '').localeCompare(a.track.artist || '', 'ru'));
    } else if (ui.detailSort === 'duration' || ui.detailSort === 'duration_asc') {
      out.sort((a, b) => (a.track.durationMs || 0) - (b.track.durationMs || 0));
    } else if (ui.detailSort === 'duration_desc') {
      out.sort((a, b) => (b.track.durationMs || 0) - (a.track.durationMs || 0));
    } else if (ui.detailSort === 'added' || ui.detailSort === 'added_desc') {
      out.sort((a, b) => (b.track.addedAt || b.origIdx) - (a.track.addedAt || a.origIdx));
    } else if (ui.detailSort === 'added_asc') {
      out.sort((a, b) => (a.track.addedAt || a.origIdx) - (b.track.addedAt || b.origIdx));
    }

    return { items: out, dupCounts };
  }

  function renderDetail(detail, state) {
    injectStyles();
    if (!detail) {
      renderLibrary(state);
      return;
    }

    const prevKey = ui.lastDetail ? `${ui.lastDetail.type}:${ui.lastDetail.id || ui.lastDetail.title || ''}` : '';
    const nextKey = `${detail.type}:${detail.id || detail.title || ''}`;
    if (prevKey !== nextKey) {
      ui.detailSearch = '';
      ui.detailSort = 'custom';
      ui.selectMode = false;
      ui.selectedKeys.clear();
      ui.lastSelectedKey = null;
    }

    ui.lastState = state || ui.lastState || {};
    const cfg = getStoreConfig(ui.lastState);

    const d = { ...detail };
    if (d.type === 'favorites') d.tracks = cfg.likes || [];
    else if (d.type === 'offline') d.tracks = getOfflineTracks(cfg);
    else if (d.type === 'dislikes') d.tracks = cfg.dislikes || [];
    else if (d.type === 'recent' || d.type === 'history') {
      d.type = 'recent';
      d.tracks = filterByHistoryPeriod(cfg.recent || [], ui.historyPeriod);
    } else if (d.type === 'playlist') {
      const pl = (cfg.playlists || []).find((p) => p.id === d.id);
      if (!pl) {
        ui.lastDetail = null;
        renderLibrary(cfg);
        return;
      }
      d.title = pl.name;
      d.cover = pl.cover || null;
      d.pinned = Boolean(pl.pinned);
      d.folderId = getPlaylistFolderId(pl, cfg);
      d.tracks = pl.tracks || [];
    }

    ui.lastDetail = d;

    $('lib-root-pane')?.classList.add('hidden');
    $('lib-detail-pane')?.classList.remove('hidden');

    const typeLabels = {
      offline: 'Офлайн · Кеш и локальное',
      favorites: 'Коллекция · Мне нравится',
      dislikes: 'Коллекция · Дизлайки',
      recent: 'История прослушиваний',
      folder: 'Папка плейлистов',
      album: 'Альбом',
      artist: 'Исполнитель',
      playlist: 'Плейлист',
    };
    if ($('detail-type')) $('detail-type').textContent = typeLabels[d.type] || 'Плейлист';
    if ($('detail-name')) $('detail-name').textContent = d.title || 'Без названия';

    $('offline-dropzone')?.classList.toggle('hidden', d.type !== 'offline');

    const toolbar = $('detail-toolbar');
    const msBar = $('detail-multiselect-bar');
    const histPeriods = $('detail-history-periods');
    const tracksEl = $('detail-tracks');

    // Folder Detail Subview
    if (d.type === 'folder') {
      const nested = (cfg.playlists || []).filter((p) => getPlaylistFolderId(p, cfg) === d.id);
      if ($('detail-sub')) $('detail-sub').textContent = `${nested.length} плейлистов`;
      if ($('detail-cover')) $('detail-cover').innerHTML = FOLDER_SVG;
      if ($('detail-actions')) {
        $('detail-actions').innerHTML = `
          <button class="btn-secondary" id="btn-det-fld-rename">Переименовать папку</button>
          <button class="btn-secondary btn-danger" id="btn-det-fld-delete">Удалить папку</button>
        `;
      }
      toolbar?.classList.add('hidden');
      msBar?.classList.add('hidden');
      histPeriods?.classList.add('hidden');
      if (tracksEl) {
        tracksEl.innerHTML = nested.length
          ? `<div class="lib-grid">${nested.map((pl) => renderPlaylistCardHtml(pl)).join('')}</div>`
          : `<div style="padding:28px;text-align:center;color:var(--text-tertiary);font-size:13px">В этой папке пока нет плейлистов</div>`;
      }
      return;
    }

    toolbar?.classList.remove('hidden');

    // Track-based Detail View
    const rawTracks = d.tracks || [];
    const { items, dupCounts } = sortAndFilterDetailTracks(rawTracks);
    const totalDur = fmtDurationTotal(rawTracks);
    if ($('detail-sub')) {
      $('detail-sub').textContent = `${rawTracks.length} треков${totalDur ? ` · ${totalDur}` : ''}`;
    }

    if ($('detail-cover')) {
      if (d.type === 'favorites') $('detail-cover').innerHTML = SOLID_HEART_SVG;
      else if (d.type === 'offline') $('detail-cover').innerHTML = `<span class="ico ico-xl ico-download"></span>`;
      else if (d.type === 'dislikes') $('detail-cover').innerHTML = `<span class="ico ico-xl ico-heart-broken" style="color:#f87171"></span>`;
      else if (d.type === 'recent') $('detail-cover').innerHTML = HISTORY_SVG;
      else if (d.cover) $('detail-cover').innerHTML = coverHtml(d.cover);
      else $('detail-cover').innerHTML = coverHtml(rawTracks.find((t) => t.cover)?.cover);
    }

    const hasDuplicates = Array.from(dupCounts.values()).some((c) => c > 1);
    let actionsHtml = `
      <button class="btn-primary-pill" id="btn-det-play" ${rawTracks.length ? '' : 'disabled'}><span class="ico ico-sm ico-play"></span>Слушать</button>
      <button class="btn-secondary" id="btn-det-shuffle" ${rawTracks.length ? '' : 'disabled'}><span class="ico ico-sm ico-shuffle"></span>Вперемешку</button>
    `;
    if (d.type === 'playlist') {
      actionsHtml += `
        <button class="btn-secondary" id="btn-det-pin">${d.pinned ? 'Открепить' : 'Закрепить'}</button>
        <button class="btn-secondary" id="btn-det-cover">Сменить обложку</button>
        <button class="btn-secondary" id="btn-det-move-folder">В папку</button>
        <button class="btn-secondary" id="btn-det-export-m3u">Экспорт M3U</button>
        <button class="btn-secondary" id="btn-det-export-json">Экспорт JSON</button>
        ${(ui.detailSort === 'duplicates' || hasDuplicates) ? `<button class="btn-secondary" id="btn-det-dedup">Удалить дубликаты</button>` : ''}
        <button class="btn-secondary" id="btn-det-rename">Переименовать</button>
        <button class="btn-secondary btn-danger" id="btn-det-delete">Удалить</button>
      `;
    } else if (d.type === 'recent' && rawTracks.length) {
      actionsHtml += `<button class="btn-secondary btn-danger" id="btn-det-clear-history">Очистить историю</button>`;
    }
    if ($('detail-actions')) $('detail-actions').innerHTML = actionsHtml;

    // Sync existing #detail-toolbar elements from dist/index.html
    const searchInp = $('detail-search-input');
    if (searchInp && searchInp.value !== ui.detailSearch) searchInp.value = ui.detailSearch;

    const sortSel = $('detail-sort-select');
    if (sortSel) sortSel.value = ui.detailSort;

    if (histPeriods) {
      histPeriods.classList.toggle('hidden', d.type !== 'recent');
      qsa('[data-hperiod]', histPeriods).forEach((b) => {
        b.classList.toggle('active', b.dataset.hperiod === ui.historyPeriod);
      });
    }

    const msToggleBtn = $('btn-detail-multiselect');
    if (msToggleBtn) {
      msToggleBtn.textContent = ui.selectMode ? 'Отмена' : 'Выбрать';
      msToggleBtn.classList.toggle('active', ui.selectMode);
    }

    // Sync existing #detail-multiselect-bar elements from dist/index.html
    const canRemove = d.type === 'playlist' || d.type === 'offline' || d.type === 'dislikes' || d.type === 'favorites';
    if (msBar) {
      msBar.classList.toggle('hidden', !ui.selectMode);
      const countEl = $('ms-selected-count');
      if (countEl) countEl.textContent = `Выбрано: ${ui.selectedKeys.size}`;
      const selAllBtn = $('btn-ms-select-all');
      if (selAllBtn) {
        selAllBtn.textContent = items.length > 0 && ui.selectedKeys.size === items.length ? 'Снять всё' : 'Выделить всё';
      }
      if ($('btn-ms-add-pl')) $('btn-ms-add-pl').disabled = ui.selectedKeys.size === 0;
      if ($('btn-ms-queue')) $('btn-ms-queue').disabled = ui.selectedKeys.size === 0;
      if ($('btn-ms-remove')) {
        $('btn-ms-remove').classList.toggle('hidden', !canRemove);
        $('btn-ms-remove').disabled = ui.selectedKeys.size === 0;
      }
    }

    if (!tracksEl) return;
    if (!items.length) {
      tracksEl.innerHTML = `<div style="padding:28px;text-align:center;color:var(--text-tertiary);font-size:13px">${
        ui.detailSearch
          ? 'По запросу ничего не найдено'
          : (ui.detailSort === 'duplicates' ? 'Дубликатов не найдено — все треки уникальны' : 'Здесь пока нет треков')
      }</div>`;
      return;
    }

    const curKey = trackKey(cfg.currentTrack);
    const isPlaying = Boolean(cfg.isPlaying);
    const canDragOrder = d.type === 'playlist' && ui.detailSort === 'custom' && !ui.detailSearch && !ui.selectMode;

    tracksEl.innerHTML = items.map(({ track: t, origIdx }, dispIdx) => {
      const k = trackKey(t);
      const isCur = curKey && k === curKey;
      const liked = isLiked(t, cfg);
      const selKey = `${k}#${origIdx}`;
      const isSel = ui.selectedKeys.has(selKey);
      const isDup = ui.detailSort === 'duplicates' || (dupCounts.get(normalizeTrackDupKey(t)) || 0) > 1;
      return `
        <div class="track-row ${isCur ? 'playing' : ''} ${ui.selectMode ? 'selectable' : ''} ${isSel ? 'selected' : ''} ${isDup && ui.detailSort === 'duplicates' ? 'is-dup' : ''}"
             ${canDragOrder ? 'draggable="true"' : ''}
             data-list-type="detail"
             data-idx="${origIdx}"
             data-disp-idx="${dispIdx}"
             data-sel-key="${esc(selKey)}">
          ${ui.selectMode ? `<span class="track-select-check">${isSel ? '✓' : ''}</span>` : ''}
          <div class="track-row-cover">${coverHtml(t.cover)}</div>
          <div class="track-row-info">
            <div class="track-row-title">${esc(t.title)}</div>
            <div class="track-row-artist"><span class="artist-link-click" data-click-artist="${esc(t.artist)}" data-click-artist-id="${esc(t.artistId || '')}" data-click-artist-src="${esc(t.source || '')}">${esc(t.artist)}</span>${t.album ? ` · ${esc(t.album)}` : ''}</div>
          </div>
          <span class="track-src-badge">${esc(sourceBadgeLabel(t))}</span>
          <div class="recent-dur" style="min-width:34px;text-align:right">
            ${isCur ? `<div class="playing-bars ${isPlaying ? '' : 'paused'}"><span></span><span></span><span></span></div>` : esc(fmtMs(t.durationMs))}
          </div>
          <div class="track-row-actions">
            <button class="icon-action" data-act="add" data-list-type="detail" data-idx="${origIdx}" title="В плейлист">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14" stroke-linecap="round"/></svg>
            </button>
            <button class="icon-action ${liked ? 'liked' : ''}" data-act="like" data-list-type="detail" data-idx="${origIdx}" title="Нравится">
              <span class="ico ico-sm ico-heart"></span>
            </button>
            <button class="icon-action" data-act="menu" data-list-type="detail" data-idx="${origIdx}" title="Меню">⋮</button>
            ${canRemove ? `<button class="icon-action" data-act="remove" data-list-type="detail" data-idx="${origIdx}" title="Удалить">✕</button>` : ''}
          </div>
        </div>`;
    }).join('');
  }

  // ===== CONTEXT MENU HTML & HANDLER =====
  function buildContextMenuHtml(track, ctx = {}) {
    if (!track) return '';
    const cfg = getStoreConfig();
    const liked = isLiked(track, cfg);
    const disliked = isDisliked(track, cfg);
    const cached = isCached(track, cfg);
    const inPlaylist = ctx?.type === 'playlist' || Boolean(ctx?.playlistId);
    const inQueue = ctx?.type === 'queue' || Number.isInteger(ctx?.queueIdx);
    const hasAlbum = Boolean(track.album || track.albumId);

    return `
      <button class="ctx-item" data-cact="play-next">Играть далее</button>
      <button class="ctx-item" data-cact="add-queue">Добавить в очередь</button>
      <button class="ctx-item" data-cact="like">${liked ? 'Убрать лайк' : 'Мне нравится'}</button>
      <button class="ctx-item" data-cact="dislike">${disliked ? 'Снова интересно' : 'Не интересно'}</button>
      <button class="ctx-item" data-cact="wave-track">Вкус по треку</button>
      <div class="ctx-sep"></div>
      <button class="ctx-item" data-cact="add-pl">Добавить в плейлист</button>
      ${inPlaylist ? `<button class="ctx-item danger" data-cact="remove-from-playlist">Удалить из плейлиста</button>` : ''}
      ${inQueue ? `<button class="ctx-item danger" data-cact="remove-from-queue">Удалить из очереди</button>` : ''}
      <div class="ctx-sep"></div>
      <button class="ctx-item" data-cact="open-artist">К исполнителю</button>
      ${hasAlbum ? `<button class="ctx-item" data-cact="open-album">К альбому</button>` : ''}
      ${track.source !== 'local' ? `<button class="ctx-item" data-cact="find-uncensored">Найти без цензуры (SC / VK / DZ)</button>` : ''}
      ${track.source !== 'local' ? `<button class="ctx-item" data-cact="${cached ? 'uncache' : 'cache'}">${cached ? 'Убрать из кеша' : 'Сохранить офлайн'}</button>` : ''}
      <div class="ctx-sep"></div>
      <button class="ctx-item" data-cact="copy-link">Скопировать ссылку</button>
      <button class="ctx-item" data-cact="copy">Скопировать название</button>
      <button class="ctx-item" data-cact="remember-fx">Запомнить настройки звука</button>
    `;
  }

  function buildTrackShareLink(track) {
    if (!track) return '';
    if (track.url && /^https?:\/\//i.test(track.url)) return track.url;
    if (track.source === 'yandex' && track.id) return `https://music.yandex.ru/track/${track.id}`;
    if (track.source === 'vk' && track.id) return `https://vk.com/audio${track.id}`;
    if (track.source === 'soundcloud' && track.id) return `https://soundcloud.com/tracks/${track.id}`;
    return track.localPath || `${track.artist || ''} — ${track.title || ''}`;
  }

  function handleContextAction(action, track, ctx = {}) {
    if (!track || !action) return false;
    if (action === 'play-next') {
      if (typeof deps.onPlayNext === 'function') deps.onPlayNext(track);
      return true;
    }
    if (action === 'add-queue') {
      if (typeof deps.onAddToQueue === 'function') deps.onAddToQueue(track);
      return true;
    }
    if (action === 'like') {
      if (typeof deps.onToggleLike === 'function') deps.onToggleLike(track);
      return true;
    }
    if (action === 'dislike') {
      toggleDislike(track);
      return true;
    }
    if (action === 'wave-track') {
      if (typeof deps.onWaveByTrack === 'function') deps.onWaveByTrack(track);
      return true;
    }
    if (action === 'add-pl') {
      if (typeof deps.onAddToPlaylist === 'function') deps.onAddToPlaylist(track);
      return true;
    }
    if (action === 'remove-from-playlist') {
      if (typeof deps.onRemoveFromPlaylist === 'function') {
        deps.onRemoveFromPlaylist(ctx.playlistId || ui.lastDetail?.id, track, ctx.idx);
      }
      return true;
    }
    if (action === 'remove-from-queue') {
      if (typeof deps.onRemoveFromQueue === 'function') deps.onRemoveFromQueue(ctx.queueIdx, track);
      return true;
    }
    if (action === 'open-artist') {
      const name = String(track.artist || '').split(',')[0].trim();
      if (name && typeof deps.onOpenArtist === 'function') {
        deps.onOpenArtist({ id: track.artistId || '', name, source: track.source || '' }, [track]);
      }
      return true;
    }
    if (action === 'open-album') {
      const title = String(track.album || '').trim();
      if (typeof deps.onOpenAlbum === 'function') {
        const tracks = allKnownTracks(getStoreConfig()).filter((t) => (t.album || '').trim() === title);
        deps.onOpenAlbum(title, tracks, track);
      }
      return true;
    }
    if (action === 'find-uncensored') {
      if (typeof deps.onFindUncensored === 'function') deps.onFindUncensored(track);
      return true;
    }
    if (action === 'cache') {
      if (typeof deps.onCacheTrack === 'function') deps.onCacheTrack(track);
      return true;
    }
    if (action === 'uncache') {
      if (typeof deps.onUncacheTrack === 'function') {
        deps.onUncacheTrack(track);
      } else {
        const k = track._cachedKey || trackKey(track);
        window.NexoryDesktop?.deleteCachedTrack?.(k).then(async () => {
          await window.NexoryStore?.refreshLocalData?.();
          notify('Удалено из кеша');
          if (ui.lastDetail) renderDetail(ui.lastDetail, getStoreConfig());
          else renderLibrary(getStoreConfig());
        }).catch(() => {});
      }
      return true;
    }
    if (action === 'copy-link') {
      const link = buildTrackShareLink(track);
      navigator.clipboard?.writeText(link).catch(() => {});
      notify('Ссылка скопирована');
      return true;
    }
    if (action === 'copy') {
      navigator.clipboard?.writeText(`${track.artist || ''} — ${track.title || ''}`).catch(() => {});
      notify('Название скопировано');
      return true;
    }
    if (action === 'remember-fx') {
      if (typeof deps.onSaveTrackSettings === 'function') {
        deps.onSaveTrackSettings(track);
      } else if (window.AudioFX?.getState) {
        const cfg = getStoreConfig();
        const fx = window.AudioFX.getState();
        const k = trackKey(track);
        const trackSettings = {
          ...(cfg.trackSettings || {}),
          [k]: {
            speedMode: fx.speedMode,
            customSpeed: fx.customSpeed,
            eqPreset: fx.eqPreset,
            gains: [...(fx.gains || [])],
            preampGain: fx.preampGain || 0,
            spaceMode: fx.spaceMode,
            reverb: fx.reverb,
            reverbMode: fx.reverbMode || 'off',
            lyricsOffsetMs: Number(cfg.lyricsOffsetMs) || 0,
          },
        };
        patchConfig({ trackSettings });
        notify('Настройки звука запомнены для этого трека');
      }
      return true;
    }
    return false;
  }

  // ===== PLAYLIST IMPORT PARSERS (TXT / CSV / M3U / M3U8 / LIST) & BULK SEARCH =====
  function parseCsvLine(line, delimiter = ',') {
    const out = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  }

  function parseTrackLine(raw) {
    const clean = String(raw || '')
      .replace(/^\s*\d+[.)]\s*/, '')
      .replace(/^[-•*]\s+/, '')
      .trim();
    if (!clean) return null;
    const seps = [' — ', ' – ', ' - ', ' —', '— ', '\t'];
    for (const sep of seps) {
      const idx = clean.indexOf(sep);
      if (idx > 0) {
        const artist = clean.slice(0, idx).trim();
        const title = clean.slice(idx + sep.length).trim();
        if (artist && title) return { artist, title, query: `${artist} ${title}`, raw: clean };
      }
    }
    return { artist: '', title: clean, query: clean, raw: clean };
  }

  function parsePlaylistFileContent(filename, text) {
    const lower = String(filename || '').toLowerCase();
    const baseName = String(filename || '').replace(/\.[^.]+$/, '').trim() || 'Импортированный плейлист';
    const content = String(text || '').replace(/^\uFEFF/, '').trim();
    if (!content) return { title: baseName, entries: [] };

    if (/\.json$/i.test(lower) || content.startsWith('{') || content.startsWith('[')) {
      try {
        const parsed = JSON.parse(content);
        if (Array.isArray(parsed.tracks)) {
          return {
            title: parsed.title || parsed.name || baseName,
            directTracks: parsed.tracks,
            entries: parsed.tracks.map((t) => ({
              artist: t.artist || '',
              title: t.title || '',
              query: `${t.artist || ''} ${t.title || ''}`.trim(),
              raw: `${t.artist || ''} - ${t.title || ''}`,
            })),
          };
        }
      } catch {}
    }

    if (/\.m3u8?$/i.test(lower) || content.startsWith('#EXTM3U')) {
      const entries = [];
      let pendingInfo = '';
      let playlistTitle = baseName;
      for (const rawRow of content.split(/\r?\n/)) {
        const row = rawRow.trim();
        if (!row) continue;
        if (row.startsWith('#PLAYLIST:')) {
          const t = row.slice(10).trim();
          if (t) playlistTitle = t;
        } else if (row.startsWith('#EXTINF:')) {
          const comma = row.indexOf(',');
          pendingInfo = comma >= 0 ? row.slice(comma + 1).trim() : '';
        } else if (!row.startsWith('#')) {
          const fallbackName = row.split(/[\\/]/).pop().replace(/\.[^.]+$/, '').replace(/_/g, ' ');
          const parsed = parseTrackLine(pendingInfo || fallbackName);
          if (parsed) {
            if (/^[a-zA-Z]:[\\/]|^\//.test(row)) parsed.localPath = row;
            entries.push(parsed);
          }
          pendingInfo = '';
        }
      }
      return { title: playlistTitle, entries };
    }

    if (/\.csv$/i.test(lower)) {
      const lines = content.split(/\r?\n/).filter((l) => l.trim());
      if (!lines.length) return { title: baseName, entries: [] };
      const delim = lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
      const firstCols = parseCsvLine(lines[0], delim).map((c) => c.toLowerCase());
      let artistIdx = firstCols.findIndex((c) => /artist|исполнитель|author|band/i.test(c));
      let titleIdx = firstCols.findIndex((c) => /title|track|name|название|трек/i.test(c));
      let albumIdx = firstCols.findIndex((c) => /album|альбом/i.test(c));
      const hasHeader = artistIdx >= 0 || titleIdx >= 0;
      if (artistIdx < 0) artistIdx = 0;
      if (titleIdx < 0) titleIdx = firstCols.length > 1 ? 1 : 0;

      const start = hasHeader ? 1 : 0;
      const entries = [];
      for (let i = start; i < lines.length; i++) {
        const cols = parseCsvLine(lines[i], delim);
        const artist = cols[artistIdx] || '';
        const title = cols[titleIdx] || '';
        const album = albumIdx >= 0 ? (cols[albumIdx] || '') : '';
        if (title || artist) {
          entries.push({
            artist,
            title: title || artist,
            album,
            query: `${artist} ${title}`.trim(),
            raw: artist && title ? `${artist} - ${title}` : (title || artist),
          });
        }
      }
      return { title: baseName, entries };
    }

    const entries = content.split(/\r?\n/).map(parseTrackLine).filter(Boolean);
    return { title: baseName, entries };
  }

  function matchLocalEntry(entry, localPool) {
    if (!localPool.length) return null;
    if (entry.localPath) {
      const byPath = localPool.find((t) => t.localPath && t.localPath.toLowerCase() === entry.localPath.toLowerCase());
      if (byPath) return byPath;
    }
    const et = String(entry.title || '').toLowerCase().trim();
    const ea = String(entry.artist || '').toLowerCase().trim();
    return localPool.find((t) => {
      const tt = String(t.title || '').toLowerCase();
      const ta = String(t.artist || '').toLowerCase();
      if (et && ea) return tt.includes(et) && ta.includes(ea);
      return et && (tt === et || `${ta} - ${tt}`.includes(et));
    }) || null;
  }

  async function bulkResolveEntries(entries, source, progressCb, abortSeq) {
    const cfg = getStoreConfig();
    const localPool = [...(cfg.localTracks || []), ...getOfflineTracks(cfg)];
    const matched = [];
    const results = [];

    for (let i = 0; i < entries.length; i++) {
      if (abortSeq !== ui.importAbortSeq) break;
      const entry = entries[i];
      let found = null;

      if (source === 'local') {
        found = matchLocalEntry(entry, localPool);
      } else {
        found = matchLocalEntry(entry, localPool);
        if (!found && window.NexoryApi?.search) {
          try {
            const res = await window.NexoryApi.search(entry.query || entry.raw, source);
            found = res?.tracks?.[0] || null;
          } catch {}
        }
      }

      if (found) matched.push(found);
      results.push({ entry, found });
      if (progressCb) progressCb(i + 1, entries.length, results, matched);
    }
    return { matched, results };
  }

  // ===== IMPORT MODAL (ALIGNED 100% WITH #modal-import IN dist/index.html) =====
  function switchImportTab(tab) {
    const mapped = tab === 'list' ? 'text' : (tab === 'json' ? 'url' : tab);
    const valid = ['url', 'text', 'file'].includes(mapped) ? mapped : 'url';
    ui.importTab = valid;
    qsa('#import-modal-tabs .modal-tab-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.imptab === valid);
    });
    $('import-url-pane')?.classList.toggle('hidden', valid !== 'url');
    $('import-text-pane')?.classList.toggle('hidden', valid !== 'text');
    $('import-file-pane')?.classList.toggle('hidden', valid !== 'file');
    if (valid === 'url') setTimeout(() => $('import-url-input')?.focus?.(), 40);
    if (valid === 'text') setTimeout(() => $('import-text-input')?.focus?.(), 40);
  }

  function bindImportModal() {
    const modal = $('modal-import');
    if (!modal || modal.dataset.nexoryImportBound === '1') return modal;
    modal.dataset.nexoryImportBound = '1';

    // Inject non-invasive live preview + source picker inside #import-text-pane & #import-file-pane
    const textPane = $('import-text-pane');
    if (textPane && !$('import-text-source')) {
      const srcRow = document.createElement('div');
      srcRow.className = 'field-row';
      srcRow.style.marginBottom = '8px';
      srcRow.innerHTML = `
        <span style="font-size:12px;color:var(--text-tertiary)">Источник поиска:</span>
        <select id="import-text-source" class="select-input" style="max-width:190px;height:32px;font-size:12px">
          <option value="yandex">Яндекс Музыка</option>
          <option value="vk">VK Музыка</option>
          <option value="soundcloud">SoundCloud</option>
          <option value="deezer">Deezer</option>
          <option value="local">Локальные</option>
        </select>`;
      const ta = $('import-text-input');
      if (ta && ta.nextSibling) textPane.insertBefore(srcRow, ta.nextSibling);
      else textPane.appendChild(srcRow);

      const prev = document.createElement('div');
      prev.id = 'import-text-preview';
      prev.className = 'import-preview-list hidden';
      const progBar = document.createElement('div');
      progBar.id = 'import-text-prog-bar';
      progBar.className = 'import-progress-bar hidden';
      progBar.innerHTML = `<div class="import-progress-fill" id="import-text-prog-fill"></div>`;
      const progText = $('import-text-progress');
      if (progText) {
        textPane.insertBefore(prev, progText);
        textPane.insertBefore(progBar, progText);
      }
    }

    const filePane = $('import-file-pane');
    if (filePane && !$('import-file-source')) {
      const srcRow = document.createElement('div');
      srcRow.className = 'field-row';
      srcRow.style.marginBottom = '8px';
      srcRow.innerHTML = `
        <span style="font-size:12px;color:var(--text-tertiary)">Источник поиска:</span>
        <select id="import-file-source" class="select-input" style="max-width:190px;height:32px;font-size:12px">
          <option value="yandex">Яндекс Музыка</option>
          <option value="vk">VK Музыка</option>
          <option value="soundcloud">SoundCloud</option>
          <option value="deezer">Deezer</option>
          <option value="local">Локальные</option>
        </select>`;
      const prev = document.createElement('div');
      prev.id = 'import-file-preview';
      prev.className = 'import-preview-list hidden';
      const progBar = document.createElement('div');
      progBar.id = 'import-file-prog-bar';
      progBar.className = 'import-progress-bar hidden';
      progBar.innerHTML = `<div class="import-progress-fill" id="import-file-prog-fill"></div>`;
      const statusEl = $('import-file-status');
      if (statusEl) {
        filePane.insertBefore(srcRow, statusEl);
        filePane.insertBefore(prev, statusEl);
        filePane.insertBefore(progBar, statusEl);
      }
    }

    $('import-modal-tabs')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-imptab]');
      if (b) switchImportTab(b.dataset.imptab);
    });

    modal.addEventListener('click', (e) => {
      if (e.target === modal || e.target.closest('[data-close-modal="modal-import"]')) {
        ui.importAbortSeq++;
        modal.classList.remove('open');
      }
    });

    // Tab 1: URL Import
    const runUrlImport = async () => {
      const url = $('import-url-input')?.value?.trim() || '';
      if (!url) return;
      const btn = $('btn-import-run');
      const status = $('import-status');
      if (btn) btn.disabled = true;
      if (status) {
        status.style.color = 'var(--text-secondary)';
        status.textContent = 'Импортируем плейлист...';
      }
      try {
        if (!window.NexoryApi?.importPlaylist) throw new Error('API импорта недоступен');
        const pl = await window.NexoryApi.importPlaylist(url);
        if (!pl?.tracks?.length) throw new Error('Треки не найдены');
        saveImportedPlaylist(pl.name || 'Импортированный плейлист', pl.tracks, pl.cover || null);
        modal.classList.remove('open');
      } catch (err) {
        if (status) {
          status.style.color = '#f87171';
          status.textContent = err?.message || 'Ошибка импорта';
        }
      } finally {
        if (btn) btn.disabled = false;
      }
    };
    $('btn-import-run')?.addEventListener('click', runUrlImport);
    $('import-url-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') runUrlImport();
    });

    // Tab 2: List ("Списком")
    const updateListPreview = () => {
      const raw = $('import-text-input')?.value || '';
      const entries = raw.split(/\r?\n/).map(parseTrackLine).filter(Boolean);
      const progEl = $('import-text-progress');
      if (progEl) {
        progEl.style.color = 'var(--text-secondary)';
        progEl.textContent = `${entries.length} ${entries.length === 1 ? 'строка' : (entries.length < 5 ? 'строки' : 'строк')} распознано`;
      }
      const prev = $('import-text-preview');
      if (prev) {
        if (entries.length) {
          prev.classList.remove('hidden');
          prev.innerHTML = entries.slice(0, 30).map((en) => `
            <div class="import-preview-row">
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${en.artist ? `<b>${esc(en.artist)}</b> — ` : ''}${esc(en.title)}</span>
              <span style="color:var(--text-tertiary);flex-shrink:0">${en.artist ? 'Артист + Трек' : 'Поиск'}</span>
            </div>`).join('');
        } else {
          prev.classList.add('hidden');
        }
      }
    };
    $('import-text-input')?.addEventListener('input', updateListPreview);
    $('btn-import-text-run')?.addEventListener('click', async () => {
      const entries = ($('import-text-input')?.value || '').split(/\r?\n/).map(parseTrackLine).filter(Boolean);
      if (!entries.length || ui.importBusy) {
        notify('Вставь хотя бы одну строку вида Исполнитель - Название');
        return;
      }
      const name = $('import-text-pl-name')?.value?.trim() || 'Список треков';
      const source = $('import-text-source')?.value || 'yandex';
      await executeBulkImport(
        entries,
        name,
        source,
        $('import-text-preview'),
        $('import-text-prog-bar'),
        $('import-text-prog-fill'),
        $('import-text-progress'),
        $('btn-import-text-run'),
        modal
      );
    });

    // Tab 3: File (TXT / CSV / M3U / M3U8)
    $('btn-import-playlist-file')?.addEventListener('click', () => $('file-import-playlist')?.click());
    $('file-import-playlist')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const text = await file.text();
      const parsed = parsePlaylistFileContent(file.name, text);
      ui.importFileResult = parsed;
      if ($('import-file-name')) $('import-file-name').textContent = file.name;
      if ($('import-file-pl-name') && !$('import-file-pl-name').value.trim()) {
        $('import-file-pl-name').value = parsed.title || 'Импортированный плейлист';
      }
      const prev = $('import-file-preview');
      const statusEl = $('import-file-status');
      if (parsed.entries.length) {
        if (prev) {
          prev.classList.remove('hidden');
          prev.innerHTML = parsed.entries.slice(0, 40).map((en) => `
            <div class="import-preview-row">
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(en.artist ? `${en.artist} — ${en.title}` : en.title)}</span>
              <span style="color:var(--text-tertiary);flex-shrink:0">Ожидает</span>
            </div>`).join('') + (parsed.entries.length > 40 ? `<div style="font-size:11px;color:var(--text-tertiary);padding:4px 6px">...и ещё ${parsed.entries.length - 40}</div>` : '');
        }
        if (statusEl) {
          statusEl.style.color = 'var(--text-secondary)';
          statusEl.textContent = `Распознано треков: ${parsed.entries.length}`;
        }
      } else {
        prev?.classList.add('hidden');
        if (statusEl) {
          statusEl.style.color = '#f87171';
          statusEl.textContent = 'Не найдено ни одной строки с треками';
        }
      }
      e.target.value = '';
    });

    $('btn-import-file-run')?.addEventListener('click', async () => {
      const parsed = ui.importFileResult;
      if (!parsed?.entries?.length || ui.importBusy) {
        notify('Сначала выбери файл .txt, .csv или .m3u');
        return;
      }
      const name = $('import-file-pl-name')?.value?.trim() || parsed.title || 'Импортированный плейлист';
      if (parsed.directTracks?.length) {
        saveImportedPlaylist(name, parsed.directTracks, null);
        modal.classList.remove('open');
        return;
      }
      const source = $('import-file-source')?.value || 'yandex';
      await executeBulkImport(
        parsed.entries,
        name,
        source,
        $('import-file-preview'),
        $('import-file-prog-bar'),
        $('import-file-prog-fill'),
        $('import-file-status'),
        $('btn-import-file-run'),
        modal
      );
    });

    // JSON Backup inside URL/JSON tab
    $('btn-export-json')?.addEventListener('click', () => {
      const cfg = getStoreConfig();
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
      notify('Бэкап экспортирован');
    });
    $('btn-import-json')?.addEventListener('click', () => $('file-import-json')?.click());
    $('file-import-json')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        const cfg = getStoreConfig();
        patchConfig({
          likes: Array.isArray(data.likes) ? data.likes : (cfg.likes || []),
          playlists: Array.isArray(data.playlists) ? data.playlists : (cfg.playlists || []),
          recent: Array.isArray(data.recent) ? data.recent : (cfg.recent || []),
          dislikes: Array.isArray(data.dislikes) ? data.dislikes : (cfg.dislikes || []),
          folders: Array.isArray(data.folders) ? data.folders : (cfg.folders || []),
        });
        modal.classList.remove('open');
        renderLibrary(getStoreConfig());
        notify('Медиатека восстановлена из JSON');
      } catch {
        notify('Некорректный JSON');
      }
      e.target.value = '';
    });

    return modal;
  }

  async function executeBulkImport(entries, name, source, prevEl, progEl, progFillEl, statusEl, btnEl, modal) {
    ui.importBusy = true;
    const seq = ++ui.importAbortSeq;
    if (btnEl) btnEl.disabled = true;
    progEl?.classList.remove('hidden');
    if (progFillEl) progFillEl.style.width = '0%';
    prevEl?.classList.remove('hidden');

    try {
      const { matched, results } = await bulkResolveEntries(entries, source, (done, total, rows, foundList) => {
        if (progFillEl) progFillEl.style.width = `${Math.round((done / total) * 100)}%`;
        if (statusEl) {
          statusEl.style.color = 'var(--text-secondary)';
          statusEl.textContent = `Поиск ${done} / ${total} · Найдено: ${foundList.length}`;
        }
        if (prevEl) {
          prevEl.innerHTML = rows.slice(-25).map(({ entry, found }) => `
            <div class="import-preview-row ${found ? 'matched' : 'unmatched'}">
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(found ? `${found.artist} — ${found.title}` : entry.raw)}</span>
              <span style="flex-shrink:0;color:${found ? '#34d399' : '#f87171'}">${found ? '✓' : 'Не найден'}</span>
            </div>`).join('');
          prevEl.scrollTop = prevEl.scrollHeight;
        }
      }, seq);

      if (seq !== ui.importAbortSeq) return;
      if (!matched.length) {
        if (statusEl) {
          statusEl.style.color = '#f87171';
          statusEl.textContent = 'Не удалось найти ни одного трека (проверь источник и токен)';
        }
        return;
      }

      saveImportedPlaylist(name, matched, matched.find((t) => t.cover)?.cover || null);
      if (statusEl) {
        statusEl.style.color = '#34d399';
        statusEl.textContent = `Готово! Добавлено ${matched.length} из ${results.length}`;
      }
      setTimeout(() => modal.classList.remove('open'), 450);
    } finally {
      ui.importBusy = false;
      if (btnEl) btnEl.disabled = false;
    }
  }

  function saveImportedPlaylist(name, tracks, cover = null) {
    if (typeof deps.onImportTracks === 'function') {
      deps.onImportTracks({ name, tracks, cover });
      return;
    }
    const cfg = getStoreConfig();
    const saved = {
      id: `pl_${Date.now()}`,
      name: name || 'Импортированный плейлист',
      cover: cover || tracks.find((t) => t.cover)?.cover || null,
      tracks: tracks.map((t) => ({ ...t, addedAt: t.addedAt || Date.now() })),
    };
    patchConfig({ playlists: [saved, ...(cfg.playlists || [])] });
    notify(`Импортировано «${saved.name}» (${saved.tracks.length} тр.)`);
    if (typeof deps.onOpenDetail === 'function') {
      deps.onOpenDetail({ type: 'playlist', id: saved.id, title: saved.name, cover: saved.cover, tracks: saved.tracks });
    } else {
      renderDetail({ type: 'playlist', id: saved.id, title: saved.name, cover: saved.cover, tracks: saved.tracks }, getStoreConfig());
    }
  }

  function openImportModal(tab = 'url') {
    injectStyles();
    const modal = bindImportModal();
    if (!modal) return;
    switchImportTab(tab);
    if ($('import-status')) $('import-status').textContent = '';
    if ($('import-file-status')) $('import-file-status').textContent = '';
    if ($('import-text-progress')) $('import-text-progress').textContent = '';
    modal.classList.add('open');
  }

  // ===== DOM EVENT DELEGATION =====
  function openBuiltinDetail(kind) {
    const cfg = getStoreConfig();
    let detail = null;
    if (kind === 'favorites') detail = { type: 'favorites', title: 'Мне нравится', tracks: cfg.likes || [] };
    else if (kind === 'offline') detail = { type: 'offline', title: 'Локальные / Офлайн', tracks: getOfflineTracks(cfg) };
    else if (kind === 'dislikes') detail = { type: 'dislikes', title: 'Дизлайки', tracks: cfg.dislikes || [] };
    else if (kind === 'recent') detail = { type: 'recent', title: 'Недавнее', tracks: cfg.recent || [] };
    if (!detail) return;
    if (typeof deps.onOpenDetail === 'function') deps.onOpenDetail(detail);
    else renderDetail(detail, cfg);
  }

  function openPlaylistMenu(ev, plId) {
    ev.preventDefault();
    ev.stopPropagation();
    const cfg = getStoreConfig();
    const pl = (cfg.playlists || []).find((p) => p.id === plId);
    if (!pl) return;
    const menu = $('ctx-menu');
    if (!menu) return;
    const inFolder = Boolean(getPlaylistFolderId(pl, cfg));
    menu.innerHTML = `
      <button class="ctx-item" data-plctx="play">Слушать</button>
      <button class="ctx-item" data-plctx="pin">${pl.pinned ? 'Открепить' : 'Закрепить'}</button>
      <button class="ctx-item" data-plctx="move">Переместить в папку...</button>
      ${inFolder ? `<button class="ctx-item" data-plctx="unfolder">Убрать из папки</button>` : ''}
      <button class="ctx-item" data-plctx="cover">Сменить обложку</button>
      <button class="ctx-item" data-plctx="rename">Переименовать</button>
      <button class="ctx-item" data-plctx="export-m3u">Экспорт M3U</button>
      <div class="ctx-sep"></div>
      <button class="ctx-item danger" data-plctx="delete">Удалить плейлист</button>
    `;
    menu.style.left = `${Math.min(window.innerWidth - 230, ev.clientX)}px`;
    menu.style.top = `${Math.min(window.innerHeight - 280, ev.clientY)}px`;
    menu.classList.add('open');

    menu.onclick = (e) => {
      const btn = e.target.closest('[data-plctx]');
      if (!btn) return;
      menu.classList.remove('open');
      const act = btn.dataset.plctx;
      if (act === 'play' && pl.tracks?.length && deps.onPlayQueue) deps.onPlayQueue(pl.tracks, 0, false, pl.name);
      else if (act === 'pin') togglePinPlaylist(pl.id);
      else if (act === 'move') openFolderModal('move', null, '', pl.id);
      else if (act === 'unfolder') movePlaylistToFolder(pl.id, null);
      else if (act === 'cover') pickAndSetPlaylistCover(pl.id);
      else if (act === 'rename') {
        if (typeof deps.onRenamePlaylist === 'function') deps.onRenamePlaylist(pl.id, pl);
      } else if (act === 'export-m3u') exportPlaylistFile({ title: pl.name, tracks: pl.tracks || [] }, 'm3u');
      else if (act === 'delete') {
        if (typeof deps.onDeletePlaylist === 'function') deps.onDeletePlaylist(pl.id);
        else {
          patchConfig({ playlists: (cfg.playlists || []).filter((x) => x.id !== pl.id) });
          renderLibrary(getStoreConfig());
          notify('Плейлист удалён');
        }
      }
    };
  }

  function openFolderMenu(ev, folderId) {
    ev.preventDefault();
    ev.stopPropagation();
    const cfg = getStoreConfig();
    const folder = (cfg.folders || []).find((f) => f.id === folderId);
    if (!folder) return;
    const menu = $('ctx-menu');
    if (!menu) return;
    menu.innerHTML = `
      <button class="ctx-item" data-fldctx="open">Открыть папку</button>
      <button class="ctx-item" data-fldctx="rename">Переименовать папку</button>
      <div class="ctx-sep"></div>
      <button class="ctx-item danger" data-fldctx="delete">Удалить папку</button>
    `;
    menu.style.left = `${Math.min(window.innerWidth - 230, ev.clientX)}px`;
    menu.style.top = `${Math.min(window.innerHeight - 160, ev.clientY)}px`;
    menu.classList.add('open');

    menu.onclick = (e) => {
      const btn = e.target.closest('[data-fldctx]');
      if (!btn) return;
      menu.classList.remove('open');
      const act = btn.dataset.fldctx;
      if (act === 'open') {
        const detail = { type: 'folder', id: folder.id, title: folder.name };
        if (typeof deps.onOpenDetail === 'function') deps.onOpenDetail(detail);
        else renderDetail(detail, getStoreConfig());
      } else if (act === 'rename') {
        openFolderModal('rename', folder.id, folder.name);
      } else if (act === 'delete') {
        deleteFolder(folder.id);
      }
    };
  }

  function bindGridEvents(container) {
    if (!container || container.dataset.nexoryLibBound === '1') return;
    container.dataset.nexoryLibBound = '1';

    container.addEventListener('click', (e) => {
      const cfg = getStoreConfig();

      const builtinPlay = e.target.closest('[data-builtin-play]');
      if (builtinPlay) {
        e.stopPropagation();
        const k = builtinPlay.dataset.builtinPlay;
        const list = k === 'favorites' ? (cfg.likes || []) : (k === 'offline' ? getOfflineTracks(cfg) : (cfg.recent || []));
        if (list.length && deps.onPlayQueue) deps.onPlayQueue(list, 0, false, k === 'favorites' ? 'Мне нравится' : (k === 'offline' ? 'Локальные / Офлайн' : 'Недавнее'));
        return;
      }

      const plPlay = e.target.closest('[data-pl-play]');
      if (plPlay) {
        e.stopPropagation();
        const pl = (cfg.playlists || []).find((p) => p.id === plPlay.dataset.plPlay);
        if (pl?.tracks?.length && deps.onPlayQueue) deps.onPlayQueue(pl.tracks, 0, false, pl.name);
        return;
      }

      const albPlay = e.target.closest('[data-alb-play]');
      if (albPlay) {
        e.stopPropagation();
        const title = albPlay.dataset.albTitle;
        const tracks = allKnownTracks(cfg).filter((t) => (t.album || '').trim() === title);
        if (tracks.length && deps.onPlayQueue) deps.onPlayQueue(tracks, 0, false, title);
        return;
      }

      const artPlay = e.target.closest('[data-artist-play]');
      if (artPlay) {
        e.stopPropagation();
        const name = artPlay.dataset.artistPlay;
        const tracks = allKnownTracks(cfg).filter((t) => (t.artist || '').toLowerCase().includes(name.toLowerCase()));
        if (tracks.length && deps.onPlayQueue) deps.onPlayQueue(tracks, 0, false, name);
        return;
      }

      const plMenu = e.target.closest('[data-pl-menu]');
      if (plMenu) {
        openPlaylistMenu(e, plMenu.dataset.plMenu);
        return;
      }

      const fldMenu = e.target.closest('[data-folder-menu]');
      if (fldMenu) {
        openFolderMenu(e, fldMenu.dataset.folderMenu);
        return;
      }

      const fldOpenDet = e.target.closest('[data-folder-open-detail]');
      if (fldOpenDet) {
        const f = (cfg.folders || []).find((x) => x.id === fldOpenDet.dataset.folderOpenDetail);
        if (f) {
          const detail = { type: 'folder', id: f.id, title: f.name };
          if (typeof deps.onOpenDetail === 'function') deps.onOpenDetail(detail);
          else renderDetail(detail, cfg);
        }
        return;
      }

      const fldRen = e.target.closest('[data-folder-rename]');
      if (fldRen) {
        const f = (cfg.folders || []).find((x) => x.id === fldRen.dataset.folderRename);
        if (f) openFolderModal('rename', f.id, f.name);
        return;
      }

      const fldDel = e.target.closest('[data-folder-delete]');
      if (fldDel) {
        deleteFolder(fldDel.dataset.folderDelete);
        return;
      }

      const fldClose = e.target.closest('[data-folder-close]');
      if (fldClose) {
        ui.openFolderIds.delete(fldClose.dataset.folderClose);
        renderLibrary(cfg);
        return;
      }

      const fldCard = e.target.closest('[data-folder-card]');
      if (fldCard) {
        const fid = fldCard.dataset.folderCard;
        if (ui.openFolderIds.has(fid)) ui.openFolderIds.delete(fid);
        else ui.openFolderIds.add(fid);
        renderLibrary(cfg);
        return;
      }

      const builtin = e.target.closest('[data-open-builtin]');
      if (builtin) {
        openBuiltinDetail(builtin.dataset.openBuiltin);
        return;
      }

      const plEl = e.target.closest('[data-open-pl]');
      if (plEl) {
        const pl = (cfg.playlists || []).find((p) => p.id === plEl.dataset.openPl);
        if (pl) {
          const detail = { type: 'playlist', id: pl.id, title: pl.name, cover: pl.cover || null, tracks: pl.tracks || [] };
          if (typeof deps.onOpenDetail === 'function') deps.onOpenDetail(detail);
          else renderDetail(detail, cfg);
        }
        return;
      }

      const albEl = e.target.closest('[data-open-album]');
      if (albEl) {
        const title = albEl.dataset.albTitle;
        const tracks = allKnownTracks(cfg).filter((t) => (t.album || '').trim() === title);
        if (typeof deps.onOpenAlbum === 'function') deps.onOpenAlbum(title, tracks);
        else renderDetail({ type: 'album', title, cover: tracks.find((t) => t.cover)?.cover, tracks }, cfg);
        return;
      }

      const dotArt = e.target.closest('.dot-artist-card');
      if (dotArt) {
        const ref = {
          id: dotArt.dataset.dotArtistId || '',
          name: dotArt.dataset.dotArtistName || '',
          source: dotArt.dataset.dotArtistSrc || '',
        };
        const qBtn = e.target.closest('[data-art-quick]');
        if (qBtn) {
          e.stopPropagation();
          window.NexoryArtistUI?.quickActionArtist?.(ref, qBtn.dataset.artQuick);
          return;
        }
        const tracks = allKnownTracks(cfg).filter((t) => (t.artist || '').toLowerCase().includes(ref.name.toLowerCase()));
        if (typeof deps.onOpenArtist === 'function') deps.onOpenArtist(ref, tracks);
        else window.NexoryArtistUI?.openArtist?.(ref);
        return;
      }

      const artEl = e.target.closest('[data-open-artist]');
      if (artEl) {
        const name = artEl.dataset.openArtist;
        const tracks = allKnownTracks(cfg).filter((t) => (t.artist || '').toLowerCase().includes(name.toLowerCase()));
        if (typeof deps.onOpenArtist === 'function') deps.onOpenArtist(name, tracks);
        else renderDetail({ type: 'artist', title: name, cover: tracks.find((t) => t.cover)?.cover, tracks }, cfg);
      }
    });

    container.addEventListener('contextmenu', (e) => {
      const plEl = e.target.closest('[data-open-pl]');
      if (plEl) {
        openPlaylistMenu(e, plEl.dataset.openPl);
        return;
      }
      const fldEl = e.target.closest('[data-folder-card]');
      if (fldEl) {
        openFolderMenu(e, fldEl.dataset.folderCard);
      }
    });

    // Drag playlist onto folder (matches .lib-folder-card.drag-over in app.css)
    container.addEventListener('dragstart', (e) => {
      const plEl = e.target.closest('[data-pl-id]');
      if (!plEl) return;
      ui.dragPlaylistId = plEl.dataset.plId;
    });
    container.addEventListener('dragover', (e) => {
      const fld = e.target.closest('[data-drop-folder]');
      qsa('.lib-folder-card.drag-over', document).forEach((el) => {
        if (el !== fld) el.classList.remove('drag-over');
      });
      if (fld && ui.dragPlaylistId) {
        e.preventDefault();
        fld.classList.add('drag-over');
      }
    });
    container.addEventListener('dragleave', (e) => {
      const fld = e.target.closest('[data-drop-folder]');
      if (fld) fld.classList.remove('drag-over');
    });
    container.addEventListener('drop', (e) => {
      const fld = e.target.closest('[data-drop-folder]');
      qsa('.lib-folder-card.drag-over', document).forEach((el) => el.classList.remove('drag-over'));
      if (fld && ui.dragPlaylistId) {
        e.preventDefault();
        const pid = ui.dragPlaylistId;
        ui.dragPlaylistId = null;
        movePlaylistToFolder(pid, fld.dataset.dropFolder);
      }
    });
  }

  function bindDetailEvents() {
    const pane = $('lib-detail-pane');
    if (!pane || pane.dataset.nexoryDetailBound === '1') return;
    pane.dataset.nexoryDetailBound = '1';

    $('detail-search-input')?.addEventListener('input', (e) => {
      ui.detailSearch = e.target.value;
      renderDetail(ui.lastDetail, getStoreConfig());
    });

    $('detail-sort-select')?.addEventListener('change', (e) => {
      ui.detailSort = e.target.value || 'custom';
      renderDetail(ui.lastDetail, getStoreConfig());
    });

    pane.addEventListener('click', (e) => {
      const d = ui.lastDetail;
      const cfg = getStoreConfig();
      if (!d) return;

      const hPill = e.target.closest('[data-hperiod]');
      if (hPill) {
        ui.historyPeriod = hPill.dataset.hperiod || 'all';
        renderDetail(d, cfg);
        return;
      }

      if (e.target.closest('#btn-det-pin') && d.id) { togglePinPlaylist(d.id); return; }
      if (e.target.closest('#btn-det-cover') && d.id) { pickAndSetPlaylistCover(d.id); return; }
      if (e.target.closest('#btn-det-move-folder') && d.id) { openFolderModal('move', null, '', d.id); return; }
      if (e.target.closest('#btn-det-export-m3u')) { exportPlaylistFile(d, 'm3u'); return; }
      if (e.target.closest('#btn-det-export-json')) { exportPlaylistFile(d, 'json'); return; }
      if (e.target.closest('#btn-det-dedup') && d.id) { removeDuplicatesFromPlaylist(d.id); return; }

      if (e.target.closest('#btn-det-fld-rename') && d.type === 'folder') {
        openFolderModal('rename', d.id, d.title);
        return;
      }
      if (e.target.closest('#btn-det-fld-delete') && d.type === 'folder') {
        deleteFolder(d.id);
        return;
      }
      if (e.target.closest('#btn-det-clear-history')) {
        patchConfig({ recent: [] });
        d.tracks = [];
        renderDetail(d, getStoreConfig());
        notify('История прослушиваний очищена');
        return;
      }

      if (e.target.closest('#btn-detail-multiselect') || e.target.closest('#btn-ms-cancel')) {
        ui.selectMode = !ui.selectMode;
        if (!ui.selectMode) {
          ui.selectedKeys.clear();
          ui.lastSelectedKey = null;
        }
        renderDetail(d, cfg);
        return;
      }

      if (e.target.closest('#btn-ms-select-all')) {
        const { items } = sortAndFilterDetailTracks(d.tracks || []);
        const allSelected = items.length > 0 && ui.selectedKeys.size === items.length;
        ui.selectedKeys.clear();
        if (!allSelected) {
          items.forEach(({ track, origIdx }) => ui.selectedKeys.add(`${trackKey(track)}#${origIdx}`));
        }
        renderDetail(d, cfg);
        return;
      }

      const selectedTracks = () => {
        const { items } = sortAndFilterDetailTracks(d.tracks || []);
        return items
          .filter(({ track, origIdx }) => ui.selectedKeys.has(`${trackKey(track)}#${origIdx}`))
          .map(({ track }) => track);
      };

      if (e.target.closest('#btn-ms-queue')) {
        const list = selectedTracks();
        if (list.length && typeof deps.onAddToQueue === 'function') {
          list.forEach((t) => deps.onAddToQueue(t));
          notify(`Добавлено в очередь: ${list.length}`);
        }
        ui.selectMode = false;
        ui.selectedKeys.clear();
        renderDetail(d, cfg);
        return;
      }

      if (e.target.closest('#btn-ms-add-pl')) {
        const list = selectedTracks();
        if (list.length && typeof deps.onAddToPlaylist === 'function') {
          deps.onAddToPlaylist(list.length === 1 ? list[0] : list);
        }
        return;
      }

      if (e.target.closest('#btn-ms-remove')) {
        const { items } = sortAndFilterDetailTracks(d.tracks || []);
        const idxs = new Set(
          items
            .filter(({ track, origIdx }) => ui.selectedKeys.has(`${trackKey(track)}#${origIdx}`))
            .map(({ origIdx }) => origIdx)
        );
        if (d.type === 'playlist') {
          const nextTracks = (d.tracks || []).filter((_, i) => !idxs.has(i));
          patchConfig({
            playlists: (cfg.playlists || []).map((p) => (p.id === d.id ? { ...p, tracks: nextTracks } : p)),
          });
        } else if (d.type === 'favorites') {
          const remKeys = new Set(selectedTracks().map(trackKey));
          patchConfig({ likes: (cfg.likes || []).filter((t) => !remKeys.has(trackKey(t))) });
        } else if (d.type === 'dislikes') {
          const remKeys = new Set(selectedTracks().map(trackKey));
          patchConfig({ dislikes: (cfg.dislikes || []).filter((t) => !remKeys.has(trackKey(t))) });
        }
        ui.selectMode = false;
        ui.selectedKeys.clear();
        notify(`Удалено треков: ${idxs.size}`);
        renderDetail(d, getStoreConfig());
        return;
      }

      if (e.target.closest('#btn-det-play') && (d.tracks || []).length) {
        const { items } = sortAndFilterDetailTracks(d.tracks || []);
        const playList = items.map((x) => x.track);
        if (playList.length && deps.onPlayQueue) deps.onPlayQueue(playList, 0, false, d.title);
        return;
      }

      if (e.target.closest('#btn-det-shuffle') && (d.tracks || []).length) {
        const { items } = sortAndFilterDetailTracks(d.tracks || []);
        const playList = items.map((x) => x.track);
        if (playList.length && deps.onPlayQueue) {
          deps.onPlayQueue(playList, Math.floor(Math.random() * playList.length), false, d.title, true);
        }
        return;
      }

      if (e.target.closest('#btn-det-rename') && d.type === 'playlist') {
        if (typeof deps.onRenamePlaylist === 'function') deps.onRenamePlaylist(d.id, d);
        return;
      }

      if (e.target.closest('#btn-det-delete') && d.type === 'playlist') {
        if (typeof deps.onDeletePlaylist === 'function') deps.onDeletePlaylist(d.id);
        return;
      }

      if (d.type === 'folder') {
        const plPlay = e.target.closest('[data-pl-play]');
        if (plPlay) {
          e.stopPropagation();
          const pl = (cfg.playlists || []).find((p) => p.id === plPlay.dataset.plPlay);
          if (pl?.tracks?.length && deps.onPlayQueue) deps.onPlayQueue(pl.tracks, 0, false, pl.name);
          return;
        }
        const plMenu = e.target.closest('[data-pl-menu]');
        if (plMenu) {
          openPlaylistMenu(e, plMenu.dataset.plMenu);
          return;
        }
        const plEl = e.target.closest('[data-open-pl]');
        if (plEl) {
          const pl = (cfg.playlists || []).find((p) => p.id === plEl.dataset.openPl);
          if (pl) renderDetail({ type: 'playlist', id: pl.id, title: pl.name, cover: pl.cover || null, tracks: pl.tracks || [] }, cfg);
          return;
        }
      }

      // Track row clicks in detail view
      const actBtn = e.target.closest('[data-act]');
      const row = e.target.closest('.track-row');
      if (!row && !actBtn) return;

      const idx = Number((actBtn || row).dataset.idx);
      const tracks = d.tracks || [];
      const track = tracks[idx];
      if (!track) return;

      if (actBtn) {
        e.stopPropagation();
        const act = actBtn.dataset.act;
        if (act === 'add' && deps.onAddToPlaylist) deps.onAddToPlaylist(track);
        else if (act === 'like' && deps.onToggleLike) deps.onToggleLike(track);
        else if (act === 'menu') {
          const ctx = { type: d.type, playlistId: d.id, idx };
          if (typeof deps.onOpenContextMenu === 'function') deps.onOpenContextMenu(e, track, ctx);
        } else if (act === 'remove') {
          if (d.type === 'playlist') {
            if (typeof deps.onRemoveFromPlaylist === 'function') deps.onRemoveFromPlaylist(d.id, track, idx);
            else {
              patchConfig({
                playlists: (cfg.playlists || []).map((p) => (
                  p.id === d.id ? { ...p, tracks: p.tracks.filter((_, j) => j !== idx) } : p
                )),
              });
              renderDetail(d, getStoreConfig());
            }
          } else if (d.type === 'favorites' && deps.onToggleLike) {
            deps.onToggleLike(track);
          } else if (d.type === 'dislikes') {
            toggleDislike(track);
          } else if (d.type === 'offline') {
            (async () => {
              if (track.source === 'local') await window.NexoryDesktop?.removeLocalTrack?.(track.id);
              else if (track._cachedKey) await window.NexoryDesktop?.deleteCachedTrack?.(track._cachedKey);
              await window.NexoryStore?.refreshLocalData?.();
              renderDetail(d, getStoreConfig());
              notify('Удалено из Скачанных');
            })();
          }
        }
        return;
      }

      if (ui.selectMode && row) {
        const selKey = row.dataset.selKey;
        if (e.shiftKey && ui.lastSelectedKey) {
          const allRows = qsa('.track-row', $('detail-tracks'));
          const a = allRows.findIndex((r) => r.dataset.selKey === ui.lastSelectedKey);
          const b = allRows.findIndex((r) => r.dataset.selKey === selKey);
          if (a >= 0 && b >= 0) {
            const [lo, hi] = [Math.min(a, b), Math.max(a, b)];
            for (let i = lo; i <= hi; i++) ui.selectedKeys.add(allRows[i].dataset.selKey);
          }
        } else if (ui.selectedKeys.has(selKey)) {
          ui.selectedKeys.delete(selKey);
        } else {
          ui.selectedKeys.add(selKey);
        }
        ui.lastSelectedKey = selKey;
        renderDetail(d, cfg);
        return;
      }

      const { items } = sortAndFilterDetailTracks(tracks);
      const dispIdx = Number(row?.dataset.dispIdx ?? 0);
      const playList = items.map((x) => x.track);
      if (playList.length && deps.onPlayQueue) {
        deps.onPlayQueue(playList, Math.max(0, dispIdx), false, d.title);
      }
    });

    pane.addEventListener('contextmenu', (e) => {
      const d = ui.lastDetail;
      if (!d) return;
      const row = e.target.closest('.track-row');
      if (!row) return;
      const idx = Number(row.dataset.idx);
      const track = (d.tracks || [])[idx];
      if (!track) return;
      const ctx = { type: d.type, playlistId: d.id, idx };
      if (typeof deps.onOpenContextMenu === 'function') deps.onOpenContextMenu(e, track, ctx);
    });

    // Drag & drop reorder inside playlist detail
    const tracksEl = $('detail-tracks');
    if (tracksEl) {
      tracksEl.addEventListener('dragstart', (e) => {
        const row = e.target.closest('.track-row[data-idx]');
        if (!row) return;
        ui.dragTrackIdx = Number(row.dataset.idx);
        row.classList.add('dragging');
      });
      tracksEl.addEventListener('dragover', (e) => {
        if (ui.dragTrackIdx < 0) return;
        e.preventDefault();
        qsa('.track-row', tracksEl).forEach((r) => r.classList.remove('drag-over'));
        e.target.closest('.track-row[data-idx]')?.classList.add('drag-over');
      });
      tracksEl.addEventListener('drop', (e) => {
        const target = e.target.closest('.track-row[data-idx]');
        qsa('.track-row', tracksEl).forEach((r) => r.classList.remove('drag-over', 'dragging'));
        if (!target || ui.dragTrackIdx < 0) return;
        const d = ui.lastDetail;
        if (!d || d.type !== 'playlist') return;
        const from = ui.dragTrackIdx;
        const to = Number(target.dataset.idx);
        ui.dragTrackIdx = -1;
        if (from === to) return;
        const cfg = getStoreConfig();
        const pl = (cfg.playlists || []).find((p) => p.id === d.id);
        if (!pl) return;
        const nextTracks = [...(pl.tracks || [])];
        const [moved] = nextTracks.splice(from, 1);
        nextTracks.splice(to, 0, moved);
        patchConfig({ playlists: (cfg.playlists || []).map((p) => (p.id === d.id ? { ...p, tracks: nextTracks } : p)) });
        renderDetail(d, getStoreConfig());
      });
    }
  }

  // ===== INIT =====
  function init(nextDeps = {}) {
    deps = { ...deps, ...(nextDeps || {}) };
    injectStyles();
    bindFolderModal();
    bindImportModal();
    bindLibraryToolbarButtons();
    if (!ui.initialized) {
      ui.initialized = true;
      bindGridEvents($('lib-grid'));
      bindGridEvents($('lib-folders-row'));
      bindDetailEvents();
    }
    return api;
  }

  const api = {
    init,
    renderLibrary,
    renderDetail,
    openImportModal,
    toggleDislike,
    buildContextMenuHtml,
    handleContextAction,
    openFolderModal,
    createFolder,
    renameFolder,
    deleteFolder,
    movePlaylistToFolder,
    togglePinPlaylist,
    removeDuplicatesFromPlaylist,
    exportPlaylistFile,
    parsePlaylistFileContent,
    parseTrackLine,
  };

  return api;
})();
