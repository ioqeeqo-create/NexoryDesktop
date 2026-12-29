// ===== NEXORY LISTEN-TOGETHER ROOMS (Native AMOLED Studio View · Shared Queue · Profiles · Live Search) =====
(() => {
  'use strict';

  const STYLE_ID = 'nexory-rooms-styles';
  const MAX_ROOM_MEMBERS = 4;
  const MAX_ROOM_QUEUE = 40;
  const PLAYLIST_BATCH_LIMIT = 30;
  const BUILTIN_ROOMS_URL = 'http://c15.play2go.cloud:20490';
  const BUILTIN_ROOMS_KEY = 'a9807a28d9cb0dfb7918c77c3ca21ac5fa6b1f47f525f0ebbc68dd424ed4a4c1';
  const AVATAR_COLORS = ['#3f3f46', '#52525b', '#2563eb', '#059669', '#d97706', '#dc2626', '#0891b2', '#7c3aed'];

  let deps = {
    getConfig: () => (typeof NexoryStore !== 'undefined' ? NexoryStore.get() : {}),
    patchConfig: (p) => { if (typeof NexoryStore !== 'undefined') NexoryStore.patch(p); },
    getCurrentTrack: () => null,
    getActiveAudio: () => null,
    getQueue: () => [],
    searchTracks: async () => [],
    playRemoteTrack: async () => {},
    seekToSeconds: () => {},
    setPlaying: () => {},
    switchView: () => {},
    toast: () => {},
  };

  const state = {
    peerId: '',
    username: '',
    avatar: '',
    avatarColor: '#3f3f46',
    roomId: '',
    hostPeerId: '',
    openControl: true,
    members: [],
    sharedQueue: [],
    history: [],
    nowPlaying: null,
    playbackState: null,
    ws: null,
    wsAuthed: false,
    wsReconnectTimer: null,
    heartbeatTimer: null,
    pollTimer: null,
    progressTimer: null,
    applyingRemote: false,
    lastPushSig: '',
    lastAppliedTs: 0,
    serverOnline: null,
    showServerCfg: false,
    showProfilePop: false,
    showMembersPop: false,
    renderedMode: '', // '' | 'lobby' | 'active'
    searchSource: 'yandex',
    searchQuery: '',
    searchQuickTab: 'playlists', // 'playlists' | 'likes'
    selectedPlaylistId: '',
    searchResults: [],
    searchLoading: false,
    searchSeq: 0,
    searchDebounce: null,
  };

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function fmtTime(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r < 10 ? '0' : ''}${r}`;
  }
  function fmtMs(ms) {
    if (!ms || ms <= 0) return '';
    return fmtTime(ms / 1000);
  }

  function ensureIdentity() {
    const cfg = deps.getConfig() || {};
    if (!state.peerId) {
      state.peerId = cfg.roomsPeerId || localStorage.getItem('nexory_peer_id') || (`nx_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`);
      try { localStorage.setItem('nexory_peer_id', state.peerId); } catch {}
      if (!cfg.roomsPeerId) deps.patchConfig({ roomsPeerId: state.peerId });
    }
    if (!state.username) {
      state.username = (cfg.roomsUsername || cfg.yandexUser || 'Listener').trim() || 'Listener';
    }
    if (!state.avatar && cfg.roomsAvatar) {
      state.avatar = String(cfg.roomsAvatar);
    }
    state.avatarColor = cfg.roomsAvatarColor || pickColorForName(state.username);
  }

  function pickColorForName(name) {
    let h = 0;
    const s = String(name || 'N');
    for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    return AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length];
  }

  function getServerConfig() {
    const cfg = deps.getConfig() || {};
    const base = String(cfg.roomsServerUrl || BUILTIN_ROOMS_URL).trim().replace(/\/+$/, '');
    const secret = String(cfg.roomsServerSecret || BUILTIN_ROOMS_KEY).trim();
    return { base, secret };
  }

  function isHost() {
    return Boolean(state.roomId && state.hostPeerId === state.peerId);
  }

  function canControl() {
    return isHost() || state.openControl !== false;
  }

  function genRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = 'NX-';
    for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
    return code;
  }

  function sanitizeTrack(tr, addedByInfo = null) {
    if (!tr || !tr.id) return null;
    const item = {
      qid: tr.qid || `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      id: String(tr.id),
      source: tr.source || 'yandex',
      title: String(tr.title || 'Без названия'),
      artist: String(tr.artist || ''),
      album: String(tr.album || ''),
      cover: String(tr.cover || ''),
      durationMs: Number(tr.durationMs || 0),
      url: tr.source === 'vk' ? String(tr.url || '') : '',
      addedBy: addedByInfo?.username || tr.addedBy || state.username,
      addedByPeer: addedByInfo?.peerId || tr.addedByPeer || state.peerId,
      addedByColor: addedByInfo?.color || tr.addedByColor || state.avatarColor,
    };
    return item;
  }

  function findMemberAvatar(peerId) {
    if (peerId === state.peerId) return state.avatar || '';
    const m = state.members.find((x) => x.peer_id === peerId);
    return m?.profile?.avatar || '';
  }

  function renderAvatarHtml(name, avatarUrl, color, size = 28, extraClass = '') {
    const letter = esc((String(name || '?').trim()[0] || '?').toUpperCase());
    const bg = esc(color || pickColorForName(name));
    if (avatarUrl && avatarUrl.startsWith('data:image/')) {
      return `<span class="rm-av ${extraClass}" style="width:${size}px;height:${size}px"><img src="${esc(avatarUrl)}" alt="" /></span>`;
    }
    return `<span class="rm-av ${extraClass}" style="width:${size}px;height:${size}px;background:${bg};font-size:${Math.max(10, Math.round(size * 0.4))}px">${letter}</span>`;
  }

  // Compress uploaded avatar into crisp 112x112 JPEG (~3-5 KB) for instant server sync
  function processAvatarFile(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith('image/')) {
        reject(new Error('Выберите изображение'));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Ошибка чтения файла'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Неподдерживаемый формат'));
        img.onload = () => {
          const size = 112;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          let out = canvas.toDataURL('image/jpeg', 0.80);
          if (out.length > 16000) out = canvas.toDataURL('image/jpeg', 0.60);
          resolve(out);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  // ===== STYLES (Pure Dotify AMOLED Design System · Zero AI Gradients · Zero Horizontal Overflow) =====
  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent = `
      #rail-rooms-btn { position: relative; }
      .room-live-dot {
        position: absolute;
        top: 7px;
        right: 7px;
        width: 7px;
        height: 7px;
        border-radius: 999px;
        background: #22c55e;
        box-shadow: 0 0 8px rgba(34, 197, 94, .75);
        display: none;
      }
      #rail-rooms-btn.in-room .room-live-dot { display: block; animation: rm-pulse 2s ease-in-out infinite; }
      @keyframes rm-pulse {
        0%, 100% { transform: scale(1); opacity: 1; }
        50% { transform: scale(1.25); opacity: .6; }
      }

      #view-rooms {
        position: relative;
        overflow-x: clip;
        padding: 26px 28px 96px;
      }

      .rm-ambient {
        position: absolute;
        top: -80px;
        left: -60px;
        right: -60px;
        height: 360px;
        background-size: cover;
        background-position: center;
        filter: blur(92px) saturate(1.5) brightness(.32);
        opacity: 0;
        pointer-events: none;
        transition: opacity .5s ease, background-image .5s ease;
        -webkit-mask-image: linear-gradient(to bottom, #000 0%, transparent 100%);
        mask-image: linear-gradient(to bottom, #000 0%, transparent 100%);
        z-index: 0;
      }
      .rm-ambient.visible { opacity: .72; }

      .rm-shell {
        position: relative;
        z-index: 1;
        max-width: 1100px;
        margin: 0 auto;
        display: flex;
        flex-direction: column;
        gap: 20px;
        min-width: 0;
      }

      /* Header */
      .rm-topbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 12px;
        padding-right: 112px; /* room for frameless window controls */
        min-width: 0;
      }
      .rm-heading-wrap {
        display: flex;
        align-items: center;
        gap: 12px;
        min-width: 0;
        flex-wrap: wrap;
      }
      .rm-page-title {
        font-size: 26px;
        font-weight: 800;
        letter-spacing: -.03em;
        line-height: 1.1;
      }
      .rm-status-chip {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        height: 26px;
        padding: 0 11px;
        border-radius: 999px;
        background: var(--bg-plate);
        border: 1px solid var(--border-subtle);
        font-size: 12px;
        font-weight: 500;
        color: var(--text-secondary);
      }
      .rm-status-chip i {
        width: 6px;
        height: 6px;
        border-radius: 999px;
        background: var(--text-tertiary);
      }
      .rm-status-chip.ok i { background: #22c55e; box-shadow: 0 0 8px rgba(34, 197, 94, .65); }
      .rm-status-chip.err i { background: #ef4444; }

      .rm-topbar-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }

      /* Surfaces */
      .rm-surface {
        background: var(--bg-plate);
        border: 1px solid var(--border-subtle);
        border-radius: 18px;
        min-width: 0;
      }

      /* ===== LOBBY ===== */
      .rm-lobby-grid {
        display: grid;
        grid-template-columns: minmax(0, 340px) minmax(0, 1fr);
        gap: 18px;
        align-items: stretch;
      }
      @media (max-width: 820px) {
        .rm-lobby-grid { grid-template-columns: minmax(0, 1fr); }
      }

      .rm-profile-card {
        padding: 22px;
        display: flex;
        flex-direction: column;
        gap: 18px;
      }
      .rm-kicker {
        font-size: 11px;
        font-weight: 700;
        letter-spacing: .07em;
        text-transform: uppercase;
        color: var(--text-tertiary);
      }
      .rm-av-picker-row {
        display: flex;
        align-items: center;
        gap: 16px;
      }
      .rm-av-upload-btn {
        position: relative;
        width: 72px;
        height: 72px;
        border-radius: 999px;
        cursor: pointer;
        flex-shrink: 0;
        border: 1px solid var(--border-default);
        overflow: hidden;
        transition: transform .16s ease, border-color .16s ease;
      }
      .rm-av-upload-btn:hover { transform: scale(1.03); border-color: hsl(var(--foreground) / .45); }
      .rm-av-upload-overlay {
        position: absolute;
        inset: 0;
        background: rgba(0, 0, 0, .58);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 11px;
        font-weight: 600;
        color: #fff;
        opacity: 0;
        transition: opacity .15s ease;
      }
      .rm-av-upload-btn:hover .rm-av-upload-overlay { opacity: 1; }

      .rm-av {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border-radius: 999px;
        overflow: hidden;
        color: #fff;
        font-weight: 700;
        flex-shrink: 0;
        user-select: none;
      }
      .rm-av img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }

      .rm-color-dots {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
        margin-top: 6px;
      }
      .rm-cdot {
        width: 18px;
        height: 18px;
        border-radius: 999px;
        border: 2px solid transparent;
        cursor: pointer;
        transition: transform .12s ease, border-color .12s ease;
      }
      .rm-cdot:hover { transform: scale(1.15); }
      .rm-cdot.active { border-color: hsl(var(--foreground)); transform: scale(1.12); }

      .rm-session-card {
        padding: 24px;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 20px;
      }
      .rm-session-hero h2 {
        font-size: 21px;
        font-weight: 800;
        letter-spacing: -.02em;
        margin: 0 0 6px;
      }
      .rm-session-hero p {
        font-size: 13.5px;
        color: var(--text-secondary);
        line-height: 1.5;
        margin: 0;
        max-width: 480px;
      }
      .rm-create-btn {
        height: 44px;
        padding: 0 22px;
        border-radius: 12px;
        background: hsl(var(--foreground));
        color: hsl(var(--background));
        font-size: 14px;
        font-weight: 700;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        transition: opacity .15s ease, transform .14s ease;
        width: 100%;
      }
      .rm-create-btn:hover { opacity: .9; }
      .rm-create-btn:active { transform: scale(.99); }

      .rm-divider {
        display: flex;
        align-items: center;
        gap: 12px;
        font-size: 12px;
        color: var(--text-tertiary);
      }
      .rm-divider::before, .rm-divider::after {
        content: '';
        flex: 1;
        height: 1px;
        background: var(--border-subtle);
      }

      .rm-join-row {
        display: flex;
        gap: 10px;
        min-width: 0;
      }
      .rm-code-input {
        flex: 1;
        min-width: 0;
        height: 42px;
        padding: 0 14px;
        border-radius: 12px;
        background: hsl(var(--secondary));
        border: 1px solid var(--border-subtle);
        color: var(--text-primary);
        font-family: var(--font-mono, monospace);
        font-size: 14px;
        font-weight: 600;
        letter-spacing: .08em;
        text-transform: uppercase;
        outline: none;
        transition: border-color .15s ease;
      }
      .rm-code-input:focus { border-color: hsl(var(--foreground) / .45); }
      .rm-code-input::placeholder { letter-spacing: 0; text-transform: none; font-family: inherit; font-weight: 400; color: var(--text-tertiary); }

      .rm-btn {
        height: 36px;
        padding: 0 14px;
        border-radius: 10px;
        background: hsl(var(--secondary));
        border: 1px solid var(--border-subtle);
        color: var(--text-primary);
        font-size: 12.5px;
        font-weight: 600;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        white-space: nowrap;
        transition: background .14s ease, border-color .14s ease, color .14s ease;
      }
      .rm-btn:hover { background: var(--bg-hover); border-color: var(--border-default); }
      .rm-btn.danger { color: #f87171; border-color: rgba(248, 113, 113, .22); }
      .rm-btn.danger:hover { background: rgba(248, 113, 113, .12); }
      .rm-btn.active-pill { background: hsl(var(--foreground)); color: hsl(var(--background)); border-color: transparent; }

      .rm-srv-drawer {
        padding: 16px 18px;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .rm-srv-grid {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
        gap: 8px;
      }
      @media (max-width: 760px) {
        .rm-srv-grid { grid-template-columns: minmax(0, 1fr); }
      }

      /* ===== ACTIVE ROOM ===== */
      .rm-room-code-pill {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        height: 34px;
        padding: 0 12px;
        border-radius: 10px;
        background: hsl(var(--secondary));
        border: 1px solid var(--border-default);
        font-family: var(--font-mono, monospace);
        font-size: 14px;
        font-weight: 700;
        letter-spacing: .07em;
        cursor: pointer;
        transition: background .14s ease;
      }
      .rm-room-code-pill:hover { background: var(--bg-hover); }
      .rm-room-code-pill span.sub { font-family: inherit; font-size: 11px; font-weight: 500; letter-spacing: 0; color: var(--text-tertiary); }

      .rm-members-strip {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 10px 14px;
        flex-wrap: wrap;
        justify-content: space-between;
      }
      .rm-av-stack-wrap {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
        min-width: 0;
      }
      .rm-member-chip {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        height: 34px;
        padding: 0 11px 0 4px;
        border-radius: 999px;
        background: hsl(var(--secondary));
        border: 1px solid var(--border-subtle);
        font-size: 12.5px;
        font-weight: 600;
        max-width: 220px;
      }
      .rm-member-chip.is-host { border-color: hsl(var(--foreground) / .24); }
      .rm-member-name {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .rm-host-tag {
        font-size: 10px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: .04em;
        padding: 2px 6px;
        border-radius: 999px;
        background: hsl(var(--foreground) / .12);
        color: var(--text-secondary);
        flex-shrink: 0;
      }
      .rm-make-host {
        font-size: 11px;
        color: var(--text-tertiary);
        padding: 2px 6px;
        border-radius: 6px;
        transition: color .12s ease, background .12s ease;
      }
      .rm-make-host:hover { color: var(--text-primary); background: hsl(var(--foreground) / .1); }

      /* Active 2-column Studio Grid */
      .rm-studio-grid {
        display: grid;
        grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
        gap: 18px;
        align-items: start;
      }
      @media (max-width: 900px) {
        .rm-studio-grid { grid-template-columns: minmax(0, 1fr); }
      }

      .rm-col {
        display: flex;
        flex-direction: column;
        gap: 16px;
        min-width: 0;
      }

      /* Now Playing Hero Card */
      .rm-np-card {
        padding: 18px;
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
      .rm-np-top {
        display: flex;
        align-items: center;
        gap: 16px;
        min-width: 0;
      }
      .rm-np-cover {
        width: 84px;
        height: 84px;
        border-radius: 13px;
        object-fit: cover;
        flex-shrink: 0;
        background: hsl(var(--secondary));
        border: 1px solid var(--border-subtle);
      }
      .rm-np-meta {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .rm-np-title {
        font-size: 18px;
        font-weight: 800;
        letter-spacing: -.02em;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .rm-np-artist {
        font-size: 13.5px;
        color: var(--text-secondary);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .rm-np-added {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 11.5px;
        color: var(--text-tertiary);
        margin-top: 4px;
      }

      /* Progress bar inside Room Now Playing */
      .rm-prog-wrap {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .rm-prog-t {
        font-family: var(--font-mono, monospace);
        font-size: 11px;
        color: var(--text-tertiary);
        min-width: 32px;
      }
      .rm-prog-t.right { text-align: right; }
      .rm-prog-hit {
        flex: 1;
        height: 16px;
        display: flex;
        align-items: center;
        cursor: pointer;
      }
      .rm-prog-track {
        width: 100%;
        height: 4px;
        border-radius: 999px;
        background: hsl(var(--foreground) / .14);
        overflow: hidden;
        transition: height .14s ease;
      }
      .rm-prog-hit:hover .rm-prog-track { height: 6px; }
      .rm-prog-fill {
        height: 100%;
        width: 0%;
        border-radius: 999px;
        background: hsl(var(--foreground));
      }

      /* Room Transport Controls */
      .rm-transport {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding-top: 2px;
      }
      .rm-transport-btns {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .rm-ctrl {
        width: 36px;
        height: 36px;
        border-radius: 999px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        color: var(--text-secondary);
        background: hsl(var(--secondary));
        border: 1px solid var(--border-subtle);
        transition: background .14s ease, color .14s ease, transform .12s ease;
      }
      .rm-ctrl:hover { background: var(--bg-hover); color: var(--text-primary); }
      .rm-ctrl:active { transform: scale(.94); }
      .rm-ctrl.primary {
        width: 42px;
        height: 42px;
        background: hsl(var(--foreground));
        color: hsl(var(--background));
        border-color: transparent;
      }
      .rm-ctrl.primary:hover { opacity: .9; color: hsl(var(--background)); }
      .rm-ctrl.skip-btn {
        width: auto;
        padding: 0 13px;
        gap: 6px;
        font-size: 12px;
        font-weight: 600;
      }

      /* Queue Panel */
      .rm-panel {
        padding: 16px;
        display: flex;
        flex-direction: column;
        gap: 12px;
        min-width: 0;
      }
      .rm-panel-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .rm-panel-title {
        font-size: 14px;
        font-weight: 700;
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .rm-count-pill {
        font-size: 11px;
        font-weight: 700;
        padding: 2px 7px;
        border-radius: 999px;
        background: hsl(var(--secondary));
        color: var(--text-tertiary);
      }

      .rm-list {
        display: flex;
        flex-direction: column;
        gap: 4px;
        max-height: 540px;
        overflow-y: auto;
        padding-right: 2px;
      }
      .rm-empty {
        padding: 34px 16px;
        text-align: center;
        color: var(--text-tertiary);
        font-size: 13px;
        line-height: 1.5;
      }

      .rm-track-row {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 7px 8px;
        border-radius: 11px;
        transition: background .12s ease;
        min-width: 0;
      }
      .rm-track-row:hover { background: hsl(var(--foreground) / .055); }
      .rm-track-cov {
        width: 40px;
        height: 40px;
        border-radius: 8px;
        object-fit: cover;
        flex-shrink: 0;
        background: hsl(var(--secondary));
      }
      .rm-track-info {
        flex: 1;
        min-width: 0;
      }
      .rm-track-t {
        font-size: 13px;
        font-weight: 600;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .rm-track-sub {
        font-size: 11.5px;
        color: var(--text-tertiary);
        display: flex;
        align-items: center;
        gap: 6px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        margin-top: 1px;
      }
      .rm-track-acts {
        display: flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
      }
      .rm-mini-act {
        height: 28px;
        padding: 0 9px;
        border-radius: 8px;
        background: hsl(var(--secondary));
        border: 1px solid var(--border-subtle);
        color: var(--text-secondary);
        font-size: 11.5px;
        font-weight: 600;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        transition: background .12s ease, color .12s ease, border-color .12s ease;
      }
      .rm-mini-act:hover { background: var(--bg-hover); color: var(--text-primary); border-color: var(--border-default); }
      .rm-mini-act.icon-only { width: 28px; padding: 0; }
      .rm-mini-act.added { background: rgba(34, 197, 94, .16); color: #4ade80; border-color: rgba(34, 197, 94, .3); }

      /* Search Box inside Room */
      .rm-search-box {
        display: flex;
        align-items: center;
        gap: 8px;
        height: 40px;
        padding: 0 12px;
        border-radius: 12px;
        background: hsl(var(--secondary));
        border: 1px solid var(--border-subtle);
        transition: border-color .15s ease;
        min-width: 0;
      }
      .rm-search-box:focus-within { border-color: hsl(var(--foreground) / .4); }
      .rm-search-box input {
        flex: 1;
        min-width: 0;
        background: transparent;
        border: none;
        outline: none;
        color: var(--text-primary);
        font-size: 13.5px;
      }
      .rm-search-box input::placeholder { color: var(--text-tertiary); }

      .rm-src-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
      }
      .rm-src-pills {
        display: flex;
        align-items: center;
        gap: 4px;
      }
      .rm-src-btn {
        height: 28px;
        padding: 0 9px;
        border-radius: 8px;
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-size: 11.5px;
        font-weight: 600;
        color: var(--text-tertiary);
        background: transparent;
        border: 1px solid transparent;
        transition: background .12s ease, color .12s ease, border-color .12s ease;
      }
      .rm-src-btn img { width: 14px; height: 14px; border-radius: 4px; object-fit: cover; }
      .rm-src-btn:hover { color: var(--text-primary); background: hsl(var(--secondary)); }
      .rm-src-btn.active {
        color: var(--text-primary);
        background: hsl(var(--secondary));
        border-color: var(--border-default);
      }

      /* Inline Profile Drawer inside Active Room */
      .rm-profile-drawer {
        padding: 14px 16px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 14px;
        flex-wrap: wrap;
      }
    `;
    document.head.appendChild(st);
  }

  // ===== REST HELPER =====
  async function apiReq(path, method = 'GET', body = null) {
    const { base, secret } = getServerConfig();
    if (!base) throw new Error('Укажите адрес сервера комнат');
    const headers = { 'Content-Type': 'application/json' };
    if (secret) headers['Authorization'] = `Bearer ${secret}`;
    const res = await window.NexoryDesktop.httpRequest({
      url: `${base}${path}`,
      method,
      headers,
      body: body != null ? JSON.stringify(body) : null,
      timeoutMs: 10000,
    });
    if (!res?.ok) {
      const msg = res?.json?.error || res?.error || `HTTP ${res?.status || 0}`;
      throw new Error(String(msg));
    }
    return res.json || {};
  }

  async function checkServerHealth() {
    const { base } = getServerConfig();
    if (!base) { state.serverOnline = false; updateHeaderStatusDom(); return false; }
    try {
      const res = await window.NexoryDesktop.httpRequest({ url: `${base}/health`, method: 'GET', timeoutMs: 6000 });
      state.serverOnline = Boolean(res?.ok);
    } catch {
      state.serverOnline = false;
    }
    updateHeaderStatusDom();
    return state.serverOnline;
  }

  // ===== WEBSOCKET REALTIME =====
  function closeWs() {
    clearTimeout(state.wsReconnectTimer);
    state.wsAuthed = false;
    if (state.ws) {
      try { state.ws.onclose = null; state.ws.close(); } catch {}
      state.ws = null;
    }
  }

  function connectWs() {
    closeWs();
    if (!state.roomId) return;
    const { base, secret } = getServerConfig();
    if (!base || !secret) return;
    const wsUrl = base.replace(/^http:\/\//i, 'ws://').replace(/^https:\/\//i, 'wss://') + '/flow-api/ws';
    try {
      const ws = new WebSocket(wsUrl);
      state.ws = ws;
      ws.onopen = () => {
        ws.send(JSON.stringify({ op: 'auth', token: secret }));
      };
      ws.onmessage = (ev) => {
        let msg;
        try { msg = JSON.parse(String(ev.data || '{}')); } catch { return; }
        if (msg.op === 'auth_ok') {
          state.wsAuthed = true;
          ws.send(JSON.stringify({ op: 'bind', peer_id: state.peerId, username: state.username }));
          ws.send(JSON.stringify({
            op: 'sub',
            topics: [
              `room:${state.roomId}`,
              `room_peer:${state.roomId}`,
              `presence:${state.roomId}`,
            ],
          }));
          ws.send(JSON.stringify({ op: 'room_ping', room_id: state.roomId }));
          updateHeaderStatusDom();
          return;
        }
        if (msg.t === 'room_tick' || msg.table === 'flow_rooms' || msg.table === 'flow_room_members') {
          pullRoomState();
          return;
        }
        if (msg.t === 'relay_room' && msg.room_id === state.roomId && msg.message) {
          const m = msg.message;
          if (m.type === 'profile_updated') {
            pullRoomState();
            return;
          }
          if (m.type === 'sync' && msg.from_peer_id !== state.peerId) {
            applyRemoteRoomData({
              host_peer_id: m.host_peer_id || state.hostPeerId,
              now_playing: m.now_playing,
              shared_queue: m.shared_queue,
              playback_state: m.playback_state,
              playback_ts: m.playback_ts,
            });
            return;
          }
          if (m.type === 'room_cmd' && isHost() && msg.from_peer_id !== state.peerId) {
            handleHostRemoteCommand(m, msg.from_peer_id);
          }
        }
      };
      ws.onclose = () => {
        state.wsAuthed = false;
        updateHeaderStatusDom();
        if (state.roomId) {
          state.wsReconnectTimer = setTimeout(() => connectWs(), 3500);
        }
      };
    } catch {}
  }

  function sendRoomRelay(message) {
    if (!state.ws || !state.wsAuthed || state.ws.readyState !== 1 || !state.roomId) return false;
    try {
      state.ws.send(JSON.stringify({
        op: 'relay_room',
        payload: { room_id: state.roomId, message },
      }));
      return true;
    } catch {
      return false;
    }
  }

  // ===== COLLABORATIVE COMMAND ENGINE =====
  async function handleHostRemoteCommand(m, fromPeerId) {
    if (!isHost()) return;
    if (!state.openControl) {
      deps.toast(`${m.username || 'Участник'} запросил действие (включите «Общее управление»)`);
      return;
    }
    const actor = {
      username: m.username || 'Участник',
      peerId: fromPeerId || m.peerId || '',
      color: m.color || pickColorForName(m.username),
    };
    switch (m.cmd) {
      case 'queue_add': {
        const clean = sanitizeTrack(m.track, actor);
        if (!clean) return;
        if (state.sharedQueue.length >= MAX_ROOM_QUEUE) {
          deps.toast(`Очередь комнаты заполнена (максимум ${MAX_ROOM_QUEUE} треков)`);
          return;
        }
        state.sharedQueue.push(clean);
        deps.toast(`${actor.username} добавил «${clean.title}»`);
        await pushHostState(true);
        break;
      }
      case 'queue_add_batch': {
        const incoming = Array.isArray(m.tracks) ? m.tracks : [];
        const space = Math.max(0, MAX_ROOM_QUEUE - state.sharedQueue.length);
        const toAdd = incoming.slice(0, space).map((t) => sanitizeTrack(t, actor)).filter(Boolean);
        if (!toAdd.length) return;
        if (!deps.getCurrentTrack()?.id) {
          const first = toAdd.shift();
          if (toAdd.length) state.sharedQueue.push(...toAdd);
          await hostPlayTrackNow(first, `${actor.username} добавил треков: ${toAdd.length + 1}`);
        } else {
          state.sharedQueue.push(...toAdd);
          deps.toast(`${actor.username} добавил в очередь: ${toAdd.length} треков`);
          await pushHostState(true);
        }
        break;
      }
      case 'queue_clear': {
        if (state.sharedQueue.length) {
          state.sharedQueue = [];
          deps.toast(`${actor.username} очистил очередь комнаты`);
          await pushHostState(true);
        }
        break;
      }
      case 'queue_remove': {
        const before = state.sharedQueue.length;
        state.sharedQueue = state.sharedQueue.filter((t) => t.qid !== m.qid);
        if (state.sharedQueue.length !== before) await pushHostState(true);
        break;
      }
      case 'queue_promote': {
        const idx = state.sharedQueue.findIndex((t) => t.qid === m.qid);
        if (idx > 0) {
          const [it] = state.sharedQueue.splice(idx, 1);
          state.sharedQueue.unshift(it);
          await pushHostState(true);
        }
        break;
      }
      case 'queue_play_idx': {
        const idx = state.sharedQueue.findIndex((t) => t.qid === m.qid);
        if (idx >= 0) {
          const [picked] = state.sharedQueue.splice(idx, 1);
          await hostPlayTrackNow(picked, `${actor.username} включил «${picked.title}»`);
        }
        break;
      }
      case 'play_now': {
        const clean = sanitizeTrack(m.track, actor);
        if (clean) await hostPlayTrackNow(clean, `${actor.username} включил «${clean.title}»`);
        break;
      }
      case 'skip': {
        deps.toast(`${actor.username} пропустил трек`);
        await hostSkipTrack();
        break;
      }
      case 'prev': {
        deps.toast(`${actor.username} вернул предыдущий трек`);
        await hostPrevTrack();
        break;
      }
      case 'toggle_play': {
        const a = deps.getActiveAudio();
        if (a) {
          deps.setPlaying(a.paused);
          setTimeout(() => pushHostState(true), 90);
        }
        break;
      }
      case 'seek': {
        if (Number.isFinite(Number(m.sec))) {
          deps.seekToSeconds(Number(m.sec));
          setTimeout(() => pushHostState(true), 90);
        }
        break;
      }
    }
  }

  async function hostPlayTrackNow(trackItem, toastMsg = '') {
    if (!trackItem) return;
    const prev = state.nowPlaying || sanitizeTrack(deps.getCurrentTrack());
    if (prev && prev.id && `${prev.source}:${prev.id}` !== `${trackItem.source}:${trackItem.id}`) {
      state.history.push(prev);
      if (state.history.length > 30) state.history.shift();
    }
    state.nowPlaying = trackItem;
    state.applyingRemote = true;
    try {
      await deps.playRemoteTrack(trackItem, 0, true);
    } finally {
      setTimeout(() => { state.applyingRemote = false; }, 350);
    }
    if (toastMsg) deps.toast(toastMsg);
    await pushHostState(true);
  }

  async function hostSkipTrack() {
    if (state.sharedQueue.length > 0) {
      const next = state.sharedQueue.shift();
      await hostPlayTrackNow(next);
      return true;
    }
    deps.toast('Очередь комнаты пуста — добавьте треки в поиске справа');
    return false;
  }

  async function hostPrevTrack() {
    const a = deps.getActiveAudio();
    if (a && a.currentTime > 3.5) {
      deps.seekToSeconds(0);
      setTimeout(() => pushHostState(true), 90);
      return true;
    }
    if (state.history.length > 0) {
      const cur = state.nowPlaying || sanitizeTrack(deps.getCurrentTrack());
      const prev = state.history.pop();
      if (cur && cur.id) state.sharedQueue.unshift(cur);
      state.nowPlaying = prev;
      state.applyingRemote = true;
      try {
        await deps.playRemoteTrack(prev, 0, true);
      } finally {
        setTimeout(() => { state.applyingRemote = false; }, 350);
      }
      await pushHostState(true);
      return true;
    }
    deps.seekToSeconds(0);
    setTimeout(() => pushHostState(true), 90);
    return true;
  }

  // Public actions invoked by UI (works identically for Host & Guest!)
  async function actionAddToQueue(track) {
    const clean = sanitizeTrack(track);
    if (!clean) return;
    if (state.sharedQueue.length >= MAX_ROOM_QUEUE) {
      deps.toast(`Очередь комнаты заполнена (максимум ${MAX_ROOM_QUEUE})`);
      return;
    }
    if (isHost()) {
      // If nothing is playing in room yet, start playing immediately!
      if (!deps.getCurrentTrack()?.id) {
        await hostPlayTrackNow(clean, `Включено для комнаты: «${clean.title}»`);
      } else {
        state.sharedQueue.push(clean);
        deps.toast(`В очереди комнаты: «${clean.title}»`);
        await pushHostState(true);
      }
      return;
    }
    if (!canControl()) { deps.toast('Хост ограничил управление комнатой'); return; }
    if (!sendRoomRelay({ type: 'room_cmd', cmd: 'queue_add', track: clean, username: state.username, color: state.avatarColor })) {
      deps.toast('Нет WebSocket-соединения с комнатой');
      return;
    }
    deps.toast(`Добавлено в очередь: «${clean.title}»`);
  }

  async function actionAddBatchToQueue(tracks) {
    const raw = (Array.isArray(tracks) ? tracks : []).slice(0, PLAYLIST_BATCH_LIMIT);
    const space = Math.max(0, MAX_ROOM_QUEUE - state.sharedQueue.length);
    const cleanList = raw.slice(0, space).map((t) => sanitizeTrack(t)).filter(Boolean);
    if (!cleanList.length) {
      deps.toast(`Очередь комнаты заполнена (максимум ${MAX_ROOM_QUEUE})`);
      return 0;
    }
    if (isHost()) {
      if (!deps.getCurrentTrack()?.id) {
        const first = cleanList.shift();
        if (cleanList.length) state.sharedQueue.push(...cleanList);
        await hostPlayTrackNow(first, `Добавлено в комнату: ${cleanList.length + 1} треков`);
        return cleanList.length + 1;
      }
      state.sharedQueue.push(...cleanList);
      deps.toast(`Добавлено в очередь: ${cleanList.length} треков`);
      await pushHostState(true);
      return cleanList.length;
    }
    if (!canControl()) { deps.toast('Хост ограничил управление комнатой'); return 0; }
    if (!sendRoomRelay({ type: 'room_cmd', cmd: 'queue_add_batch', tracks: cleanList, username: state.username, color: state.avatarColor })) {
      deps.toast('Нет WebSocket-соединения с комнатой');
      return 0;
    }
    deps.toast(`Отправлено в очередь: ${cleanList.length} треков`);
    return cleanList.length;
  }

  async function actionClearQueue() {
    if (!state.sharedQueue.length) return;
    if (isHost()) {
      state.sharedQueue = [];
      await pushHostState(true);
      deps.toast('Очередь комнаты очищена');
      return;
    }
    if (!canControl()) { deps.toast('Хост ограничил управление комнатой'); return; }
    sendRoomRelay({ type: 'room_cmd', cmd: 'queue_clear', username: state.username });
  }

  async function actionPlayNow(track) {
    const clean = sanitizeTrack(track);
    if (!clean) return;
    if (isHost()) {
      await hostPlayTrackNow(clean, `Сейчас играет: «${clean.title}»`);
      return;
    }
    if (!canControl()) { deps.toast('Хост ограничил управление комнатой'); return; }
    sendRoomRelay({ type: 'room_cmd', cmd: 'play_now', track: clean, username: state.username, color: state.avatarColor });
    deps.toast(`Включаем «${clean.title}»...`);
  }

  async function actionRemoveQueued(qid) {
    if (!qid) return;
    if (isHost()) {
      state.sharedQueue = state.sharedQueue.filter((t) => t.qid !== qid);
      await pushHostState(true);
      return;
    }
    if (!canControl()) { deps.toast('Хост ограничил управление комнатой'); return; }
    sendRoomRelay({ type: 'room_cmd', cmd: 'queue_remove', qid, username: state.username });
  }

  async function actionPromoteQueued(qid) {
    if (!qid) return;
    if (isHost()) {
      const idx = state.sharedQueue.findIndex((t) => t.qid === qid);
      if (idx > 0) {
        const [it] = state.sharedQueue.splice(idx, 1);
        state.sharedQueue.unshift(it);
        await pushHostState(true);
      }
      return;
    }
    if (!canControl()) { deps.toast('Хост ограничил управление комнатой'); return; }
    sendRoomRelay({ type: 'room_cmd', cmd: 'queue_promote', qid, username: state.username });
  }

  async function actionPlayQueued(qid) {
    if (!qid) return;
    if (isHost()) {
      const idx = state.sharedQueue.findIndex((t) => t.qid === qid);
      if (idx >= 0) {
        const [picked] = state.sharedQueue.splice(idx, 1);
        await hostPlayTrackNow(picked);
      }
      return;
    }
    if (!canControl()) { deps.toast('Хост ограничил управление комнатой'); return; }
    sendRoomRelay({ type: 'room_cmd', cmd: 'queue_play_idx', qid, username: state.username });
  }

  async function actionSkip() {
    if (isHost()) {
      await hostSkipTrack();
      return;
    }
    if (!canControl()) { deps.toast('Хост ограничил управление комнатой'); return; }
    sendRoomRelay({ type: 'room_cmd', cmd: 'skip', username: state.username });
    deps.toast('Пропуск трека...');
  }

  async function actionPrev() {
    if (isHost()) {
      await hostPrevTrack();
      return;
    }
    if (!canControl()) { deps.toast('Хост ограничил управление комнатой'); return; }
    sendRoomRelay({ type: 'room_cmd', cmd: 'prev', username: state.username });
  }

  function actionTogglePlay() {
    if (isHost()) {
      const a = deps.getActiveAudio();
      if (a) {
        deps.setPlaying(a.paused);
        setTimeout(() => pushHostState(true), 90);
      }
      return;
    }
    if (!canControl()) { deps.toast('Хост ограничил управление комнатой'); return; }
    sendRoomRelay({ type: 'room_cmd', cmd: 'toggle_play', username: state.username });
  }

  function actionSeek(sec) {
    if (!Number.isFinite(sec)) return;
    if (isHost()) {
      deps.seekToSeconds(sec);
      setTimeout(() => pushHostState(true), 90);
      return;
    }
    if (!canControl()) { deps.toast('Хост ограничил управление комнатой'); return; }
    sendRoomRelay({ type: 'room_cmd', cmd: 'seek', sec, username: state.username });
  }

  // ===== ROOM STATE SYNC =====
  function updateRailIndicator() {
    const btn = $('rail-rooms-btn');
    if (btn) btn.classList.toggle('in-room', Boolean(state.roomId));
  }

  function buildPlaybackPayload() {
    const tr = deps.getCurrentTrack();
    const a = deps.getActiveAudio();
    let nowPlaying = null;
    if (tr && tr.id) {
      const keepMeta = state.nowPlaying && `${state.nowPlaying.source}:${state.nowPlaying.id}` === `${tr.source || 'yandex'}:${tr.id}`
        ? state.nowPlaying
        : null;
      nowPlaying = {
        id: String(tr.id),
        source: tr.source || 'yandex',
        title: tr.title || '',
        artist: tr.artist || '',
        album: tr.album || '',
        cover: tr.cover || '',
        durationMs: tr.durationMs || 0,
        url: tr.source === 'vk' ? (tr.url || '') : '',
        addedBy: keepMeta?.addedBy || state.username,
        addedByPeer: keepMeta?.addedByPeer || state.peerId,
        addedByColor: keepMeta?.addedByColor || state.avatarColor,
      };
    }
    const playbackState = {
      playing: Boolean(a && !a.paused),
      positionSec: Number((a?.currentTime || 0).toFixed(2)),
      durationSec: Number((a?.duration && Number.isFinite(a.duration) ? a.duration : ((tr?.durationMs || 0) / 1000)).toFixed(2)),
      openControl: state.openControl !== false,
      ts: Date.now(),
    };
    return { nowPlaying, playbackState };
  }

  async function pushHostState(force = false) {
    if (!isHost() || !state.roomId || state.applyingRemote) return;
    const { nowPlaying, playbackState } = buildPlaybackPayload();
    const qSig = state.sharedQueue.map((t) => t.qid).join(',');
    const sig = `${nowPlaying?.source}:${nowPlaying?.id}|${playbackState.playing}|${Math.round(playbackState.positionSec / 2)}|${qSig}|${playbackState.openControl}`;
    if (!force && sig === state.lastPushSig) return;
    state.lastPushSig = sig;
    state.nowPlaying = nowPlaying;
    state.playbackState = playbackState;

    const ts = Date.now();
    const queueSnap = state.sharedQueue.slice(0, MAX_ROOM_QUEUE);
    sendRoomRelay({
      type: 'sync',
      host_peer_id: state.hostPeerId,
      now_playing: nowPlaying,
      shared_queue: queueSnap,
      playback_state: playbackState,
      playback_ts: ts,
    });
    try {
      await apiReq('/flow-api/v1/rooms', 'PUT', {
        room_id: state.roomId,
        host_peer_id: state.hostPeerId,
        shared_queue: queueSnap,
        now_playing: nowPlaying,
        playback_state: playbackState,
        playback_ts: ts,
        updated_by_peer_id: state.peerId,
      });
    } catch {}
    updateNowPlayingDom();
    updateQueueDom();
    updateHeaderStatusDom();
  }

  async function applyRemoteRoomData(room) {
    if (!room) return;
    const prevHost = state.hostPeerId;
    if (room.host_peer_id) state.hostPeerId = String(room.host_peer_id);
    if (Array.isArray(room.shared_queue)) {
      state.sharedQueue = room.shared_queue.filter((t) => t && t.id).map((t) => ({
        ...t,
        qid: t.qid || `q_${t.source}_${t.id}`,
      }));
    }
    if (room.now_playing !== undefined) state.nowPlaying = room.now_playing;
    if (room.playback_state) {
      state.playbackState = room.playback_state;
      if (typeof room.playback_state.openControl === 'boolean') {
        state.openControl = room.playback_state.openControl;
      }
    }

    if (prevHost !== state.hostPeerId && state.renderedMode === 'active') {
      renderActiveView();
    } else {
      updateNowPlayingDom();
      updateQueueDom();
      updateMembersDom();
      updateHeaderStatusDom();
    }

    if (isHost()) return;
    const ts = Number(room.playback_ts || room.playback_state?.ts || 0);
    if (ts && ts < state.lastAppliedTs) return;
    if (ts) state.lastAppliedTs = ts;

    const remoteTrack = room.now_playing;
    const ps = room.playback_state || {};
    if (!remoteTrack || !remoteTrack.id) return;

    const cur = deps.getCurrentTrack();
    const curKey = cur ? `${cur.source}:${cur.id}` : '';
    const remKey = `${remoteTrack.source || 'yandex'}:${remoteTrack.id}`;
    const elapsedSince = ps.playing && ps.ts ? Math.max(0, (Date.now() - ps.ts) / 1000) : 0;
    const targetSec = Math.max(0, Number(ps.positionSec || 0) + elapsedSince);

    state.applyingRemote = true;
    try {
      if (curKey !== remKey) {
        await deps.playRemoteTrack(remoteTrack, targetSec, Boolean(ps.playing));
      } else {
        const a = deps.getActiveAudio();
        if (a) {
          if (Math.abs((a.currentTime || 0) - targetSec) > 1.8) {
            deps.seekToSeconds(targetSec);
          }
          deps.setPlaying(Boolean(ps.playing));
        }
      }
    } finally {
      setTimeout(() => { state.applyingRemote = false; }, 350);
    }
  }

  async function pullRoomState(forceApply = false) {
    if (!state.roomId) return;
    try {
      const [room, members] = await Promise.all([
        apiReq(`/flow-api/v1/rooms/${encodeURIComponent(state.roomId)}`, 'GET').catch(() => null),
        apiReq(`/flow-api/v1/room-members/${encodeURIComponent(state.roomId)}`, 'GET').catch(() => []),
      ]);
      if (Array.isArray(members)) {
        const cutoff = Date.now() - 90000;
        state.members = members.filter((m) => {
          const t = Date.parse(m.last_seen || '') || Number(m.last_seen || 0);
          return !t || t >= cutoff;
        });
      }
      if (room) {
        if (forceApply) state.lastAppliedTs = 0;
        await applyRemoteRoomData(room);
      } else {
        updateMembersDom();
      }
    } catch {}
  }

  async function sendHeartbeat() {
    if (!state.roomId) return;
    try {
      await apiReq('/flow-api/v1/room-members', 'PUT', {
        room_id: state.roomId,
        peer_id: state.peerId,
        username: state.username,
        profile: { avatar: state.avatar || '', color: state.avatarColor },
        last_seen: new Date().toISOString(),
      });
      if (state.ws && state.wsAuthed && state.ws.readyState === 1) {
        state.ws.send(JSON.stringify({ op: 'room_ping', room_id: state.roomId }));
      }
    } catch {}
  }

  function startTimers() {
    clearInterval(state.heartbeatTimer);
    clearInterval(state.pollTimer);
    clearInterval(state.progressTimer);
    state.heartbeatTimer = setInterval(() => {
      sendHeartbeat();
      if (isHost()) pushHostState(false);
    }, 12000);
    state.pollTimer = setInterval(() => {
      if (!state.wsAuthed) pullRoomState();
      else if (isHost()) pushHostState(false);
    }, 4500);
    state.progressTimer = setInterval(() => {
      updateProgressOnly();
    }, 500);
  }

  function stopTimers() {
    clearInterval(state.heartbeatTimer);
    clearInterval(state.pollTimer);
    clearInterval(state.progressTimer);
  }

  async function createRoom() {
    ensureIdentity();
    const code = genRoomCode();
    try {
      const { nowPlaying, playbackState } = buildPlaybackPayload();
      state.openControl = true;
      state.sharedQueue = [];
      state.history = [];
      await apiReq('/flow-api/v1/room-members', 'PUT', {
        room_id: code,
        peer_id: state.peerId,
        username: state.username,
        profile: { avatar: state.avatar || '', color: state.avatarColor },
        last_seen: new Date().toISOString(),
      });
      await apiReq('/flow-api/v1/rooms', 'PUT', {
        room_id: code,
        host_peer_id: state.peerId,
        shared_queue: [],
        now_playing: nowPlaying,
        playback_state: playbackState,
        playback_ts: Date.now(),
        updated_by_peer_id: state.peerId,
      });
      state.roomId = code;
      state.hostPeerId = state.peerId;
      state.nowPlaying = nowPlaying;
      state.playbackState = playbackState;
      connectWs();
      startTimers();
      renderView(true);
      await pullRoomState();
      updateRailIndicator();
      navigator.clipboard?.writeText(code).catch(() => {});
      deps.toast(`Комната ${code} создана — код скопирован`);
    } catch (e) {
      deps.toast(`Не удалось создать комнату: ${e.message || e}`);
    }
  }

  async function joinRoom(rawCode) {
    ensureIdentity();
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code) { deps.toast('Введите код комнаты'); return; }
    try {
      const [room, existingMembers] = await Promise.all([
        apiReq(`/flow-api/v1/rooms/${encodeURIComponent(code)}`, 'GET'),
        apiReq(`/flow-api/v1/room-members/${encodeURIComponent(code)}`, 'GET').catch(() => []),
      ]);
      const cutoff = Date.now() - 90000;
      const activeOthers = (Array.isArray(existingMembers) ? existingMembers : []).filter((m) => {
        if (!m || m.peer_id === state.peerId) return false;
        const t = Date.parse(m.last_seen || '') || Number(m.last_seen || 0);
        return !t || t >= cutoff;
      });
      if (activeOthers.length >= MAX_ROOM_MEMBERS) {
        deps.toast(`Комната заполнена (максимум ${MAX_ROOM_MEMBERS} участника)`);
        return;
      }
      await apiReq('/flow-api/v1/room-members', 'PUT', {
        room_id: code,
        peer_id: state.peerId,
        username: state.username,
        profile: { avatar: state.avatar || '', color: state.avatarColor },
        last_seen: new Date().toISOString(),
      });
      state.roomId = code;
      state.hostPeerId = String(room.host_peer_id || '');
      state.history = [];
      state.lastAppliedTs = 0;
      connectWs();
      startTimers();
      renderView(true);
      await pullRoomState(true);
      updateRailIndicator();
      deps.toast(`Вы в комнате ${code}`);
    } catch (e) {
      deps.toast(`Ошибка входа: ${e.message === 'not_found' ? 'Комната не найдена' : (e.message || e)}`);
    }
  }

  async function leaveRoom() {
    const oldCode = state.roomId;
    closeWs();
    stopTimers();
    state.roomId = '';
    state.hostPeerId = '';
    state.members = [];
    state.sharedQueue = [];
    state.history = [];
    state.nowPlaying = null;
    state.showProfilePop = false;
    updateRailIndicator();
    renderView(true);
    if (oldCode) {
      try {
        await apiReq('/flow-api/v1/room-members', 'DELETE', {
          room_id: oldCode,
          peer_id: state.peerId,
        });
      } catch {}
      deps.toast(`Вы вышли из комнаты ${oldCode}`);
    }
  }

  async function transferHost(targetPeerId) {
    if (!isHost() || !state.roomId || !targetPeerId) return;
    try {
      await apiReq(`/flow-api/v1/rooms/${encodeURIComponent(state.roomId)}/transfer-host`, 'POST', {
        peer_id: state.peerId,
        new_host_peer_id: targetPeerId,
      });
      state.hostPeerId = targetPeerId;
      sendRoomRelay({ type: 'profile_updated' });
      renderActiveView();
      deps.toast('Права хоста переданы');
    } catch (e) {
      deps.toast(`Ошибка передачи хоста: ${e.message || e}`);
    }
  }

  async function saveProfile(newName, newAvatar, newColor) {
    if (typeof newName === 'string') {
      state.username = newName.trim() || 'Listener';
      deps.patchConfig({ roomsUsername: state.username });
    }
    if (typeof newAvatar === 'string') {
      state.avatar = newAvatar;
      deps.patchConfig({ roomsAvatar: state.avatar });
    }
    if (typeof newColor === 'string') {
      state.avatarColor = newColor;
      deps.patchConfig({ roomsAvatarColor: state.avatarColor });
    }
    if (state.roomId) {
      await sendHeartbeat();
      sendRoomRelay({ type: 'profile_updated' });
      await pullRoomState();
      updateMembersDom();
    }
  }

  // ===== ROOM LIVE SEARCH =====
  async function runRoomSearch(query) {
    const q = String(query || '').trim();
    state.searchQuery = q;
    const seq = ++state.searchSeq;
    if (!q) {
      state.searchLoading = false;
      state.searchResults = [];
      updateSearchDom();
      return;
    }
    state.searchLoading = true;
    updateSearchDom();
    try {
      const tracks = await deps.searchTracks(q, state.searchSource);
      if (seq !== state.searchSeq) return;
      state.searchResults = Array.isArray(tracks) ? tracks.slice(0, 24) : [];
    } catch {
      if (seq !== state.searchSeq) return;
      state.searchResults = [];
    } finally {
      if (seq === state.searchSeq) {
        state.searchLoading = false;
        updateSearchDom();
      }
    }
  }

  function getQuickTracks() {
    const cfg = deps.getConfig() || {};
    const list = state.searchQuickTab === 'likes' ? (cfg.likes || []) : (cfg.recent || []);
    return list.slice(0, 20);
  }

  // ===== SURGICAL DOM UPDATERS (never blur search input!) =====
  function updateHeaderStatusDom() {
    const chip = $('rm-srv-chip');
    if (chip) {
      const ok = state.roomId ? state.wsAuthed : state.serverOnline === true;
      const err = !state.roomId && state.serverOnline === false;
      chip.className = `rm-status-chip ${ok ? 'ok' : (err ? 'err' : '')}`;
      chip.innerHTML = `<i></i>${state.roomId ? (state.wsAuthed ? 'Live' : 'Синхронизация') : (state.serverOnline === true ? 'Сервер онлайн' : (state.serverOnline === false ? 'Нет связи' : 'Проверка...'))}`;
    }
    const ctrlBtn = $('rm-toggle-control');
    if (ctrlBtn) {
      ctrlBtn.className = `rm-btn ${state.openControl ? 'active-pill' : ''}`;
      ctrlBtn.textContent = state.openControl ? 'Общее управление: Вкл' : 'Только хост';
    }
  }

  function updateProgressOnly() {
    if (state.renderedMode !== 'active') return;
    if (document.hidden || document.body.classList.contains('win-bg-idle')) return;
    const roomView = $('view-rooms');
    if (roomView && !roomView.classList.contains('active')) return;
    const fill = $('rm-prog-fill');
    const curEl = $('rm-prog-cur');
    const durEl = $('rm-prog-dur');
    if (!fill || !curEl || !durEl) return;
    const a = deps.getActiveAudio();
    const cur = a && Number.isFinite(a.currentTime) ? a.currentTime : 0;
    const dur = a && Number.isFinite(a.duration) && a.duration > 0
      ? a.duration
      : ((state.nowPlaying?.durationMs || 0) / 1000);
    const pct = dur > 0 ? Math.min(100, Math.max(0, (cur / dur) * 100)) : 0;
    fill.style.width = `${pct.toFixed(2)}%`;
    curEl.textContent = fmtTime(cur);
    durEl.textContent = fmtTime(dur);
    const playIco = $('rm-play-ico');
    if (playIco && a) {
      playIco.className = `ico ${a.paused ? 'ico-play' : 'ico-pause'}`;
    }
  }

  function updateNowPlayingDom() {
    if (state.renderedMode !== 'active') return;
    const np = isHost() ? (buildPlaybackPayload().nowPlaying || state.nowPlaying) : state.nowPlaying;
    const covUrl = np?.cover || 'assets/images/nexory-icon.png';
    const amb = $('rm-ambient');
    if (amb) {
      if (np?.cover) {
        amb.style.backgroundImage = `url("${np.cover}")`;
        amb.classList.add('visible');
      } else {
        amb.classList.remove('visible');
      }
    }
    if ($('rm-np-cover')) $('rm-np-cover').src = covUrl;
    if ($('rm-np-title')) $('rm-np-title').textContent = np?.title || 'Ничего не играет';
    if ($('rm-np-artist')) $('rm-np-artist').textContent = np?.artist || 'Найдите трек справа и поставьте в очередь';
    const addedWrap = $('rm-np-added');
    if (addedWrap) {
      if (np?.addedBy) {
        const av = findMemberAvatar(np.addedByPeer);
        addedWrap.innerHTML = `${renderAvatarHtml(np.addedBy, av, np.addedByColor, 18)}<span>Включил ${esc(np.addedBy)}</span>`;
        addedWrap.style.display = 'inline-flex';
      } else {
        addedWrap.style.display = 'none';
      }
    }
    updateProgressOnly();
  }

  function updateMembersDom() {
    if (state.renderedMode !== 'active') return;
    const wrap = $('rm-members-list');
    if (!wrap) return;
    const host = isHost();
    const list = (state.members.length
      ? state.members
      : [{ peer_id: state.peerId, username: state.username, profile: { avatar: state.avatar, color: state.avatarColor } }]).slice(0, MAX_ROOM_MEMBERS);

    const capEl = $('rm-members-cap');
    if (capEl) capEl.textContent = `${list.length} / ${MAX_ROOM_MEMBERS}`;

    wrap.innerHTML = list.map((m) => {
      const isMHost = m.peer_id === state.hostPeerId;
      const isMe = m.peer_id === state.peerId;
      const name = m.username || 'Участник';
      const av = isMe ? state.avatar : (m.profile?.avatar || '');
      const col = isMe ? state.avatarColor : (m.profile?.color || pickColorForName(name));
      return `
        <div class="rm-member-chip ${isMHost ? 'is-host' : ''}">
          ${renderAvatarHtml(name, av, col, 26)}
          <span class="rm-member-name">${esc(name)}${isMe ? ' · вы' : ''}</span>
          ${isMHost ? `<span class="rm-host-tag">Хост</span>` : ''}
          ${host && !isMe ? `<button class="rm-make-host" data-transfer="${esc(m.peer_id)}" title="Передать права хоста">Сделать хостом</button>` : ''}
        </div>
      `;
    }).join('');

    wrap.querySelectorAll('[data-transfer]').forEach((b) => {
      b.onclick = () => transferHost(b.dataset.transfer);
    });
  }

  function updateQueueDom() {
    if (state.renderedMode !== 'active') return;
    const listEl = $('rm-queue-list');
    const countEl = $('rm-queue-count');
    if (!listEl) return;
    if (countEl) countEl.textContent = `${state.sharedQueue.length} / ${MAX_ROOM_QUEUE}`;
    if ($('rm-queue-clear')) $('rm-queue-clear').classList.toggle('hidden', !state.sharedQueue.length || !canControl());

    if (!state.sharedQueue.length) {
      listEl.innerHTML = `<div class="rm-empty">Общая очередь пуста.<br/>Выбирайте треки в поиске справа — они сразу появятся у всех участников.</div>`;
      return;
    }

    const allow = canControl();
    listEl.innerHTML = state.sharedQueue.map((t, idx) => {
      const av = findMemberAvatar(t.addedByPeer);
      return `
        <div class="rm-track-row" data-qid="${esc(t.qid)}">
          <img class="rm-track-cov" src="${esc(t.cover || 'assets/images/nexory-icon.png')}" alt="" />
          <div class="rm-track-info">
            <div class="rm-track-t">${esc(t.title)}</div>
            <div class="rm-track-sub">
              <span>${esc(t.artist)}</span>
              <span>·</span>
              ${renderAvatarHtml(t.addedBy || '?', av, t.addedByColor, 15)}
              <span>${esc(t.addedBy || 'Участник')}</span>
            </div>
          </div>
          ${allow ? `
            <div class="rm-track-acts">
              <button class="rm-mini-act icon-only" data-qplay="${esc(t.qid)}" title="Включить сейчас"><span class="ico ico-xs ico-play"></span></button>
              ${idx > 0 ? `<button class="rm-mini-act icon-only" data-qup="${esc(t.qid)}" title="Поднять наверх">↑</button>` : ''}
              <button class="rm-mini-act icon-only" data-qdel="${esc(t.qid)}" title="Убрать из очереди">✕</button>
            </div>
          ` : ''}
        </div>
      `;
    }).join('');

    listEl.querySelectorAll('[data-qplay]').forEach((b) => { b.onclick = () => actionPlayQueued(b.dataset.qplay); });
    listEl.querySelectorAll('[data-qup]').forEach((b) => { b.onclick = () => actionPromoteQueued(b.dataset.qup); });
    listEl.querySelectorAll('[data-qdel]').forEach((b) => { b.onclick = () => actionRemoveQueued(b.dataset.qdel); });
  }

  function updateSearchDom() {
    if (state.renderedMode !== 'active') return;
    const listEl = $('rm-search-list');
    const quickBar = $('rm-quick-tabs');
    if (!listEl) return;

    const isSearching = Boolean(state.searchQuery);
    if (quickBar) quickBar.style.display = isSearching ? 'none' : 'flex';

    if (state.searchLoading) {
      listEl.innerHTML = `<div class="rm-empty">Поиск треков...</div>`;
      return;
    }

    const cfg = deps.getConfig() || {};

    // Playlists browser when not searching and on "Плейлисты" tab
    if (!isSearching && state.searchQuickTab === 'playlists') {
      const playlists = Array.isArray(cfg.playlists) ? cfg.playlists : [];
      if (state.selectedPlaylistId) {
        const pl = playlists.find((p) => String(p.id) === String(state.selectedPlaylistId));
        if (!pl) {
          state.selectedPlaylistId = '';
        } else {
          const tracks = Array.isArray(pl.tracks) ? pl.tracks : [];
          listEl.innerHTML = `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 4px 8px;border-bottom:1px solid var(--border-subtle);margin-bottom:4px">
              <button class="rm-mini-act" id="rm-pl-back">← Плейлисты</button>
              <span style="font-size:12.5px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;text-align:center">${esc(pl.name || pl.title || 'Плейлист')}</span>
              ${tracks.length ? `<button class="rm-mini-act" id="rm-pl-add-all">+ Все (${Math.min(tracks.length, PLAYLIST_BATCH_LIMIT)})</button>` : ''}
            </div>
            ${tracks.length ? tracks.slice(0, 60).map((t, i) => `
              <div class="rm-track-row">
                <img class="rm-track-cov" src="${esc(t.cover || 'assets/images/nexory-icon.png')}" alt="" />
                <div class="rm-track-info">
                  <div class="rm-track-t">${esc(t.title)}</div>
                  <div class="rm-track-sub">
                    <span>${esc(t.artist || '')}</span>
                    ${t.durationMs ? `<span>· ${fmtMs(t.durationMs)}</span>` : ''}
                  </div>
                </div>
                <div class="rm-track-acts">
                  <button class="rm-mini-act" data-sadd="${i}" title="Поставить в общую очередь">+ Очередь</button>
                  <button class="rm-mini-act icon-only" data-splay="${i}" title="Включить сейчас для всех"><span class="ico ico-xs ico-play"></span></button>
                </div>
              </div>
            `).join('') : `<div class="rm-empty">В этом плейлисте пока нет треков</div>`}
          `;
          if ($('rm-pl-back')) $('rm-pl-back').onclick = () => { state.selectedPlaylistId = ''; updateSearchDom(); };
          if ($('rm-pl-add-all')) {
            $('rm-pl-add-all').onclick = async () => {
              await actionAddBatchToQueue(tracks);
            };
          }
          listEl.querySelectorAll('[data-sadd]').forEach((b) => {
            b.onclick = () => {
              const tr = tracks[Number(b.dataset.sadd)];
              if (!tr) return;
              actionAddToQueue(tr);
              b.classList.add('added');
              b.textContent = '✓';
              setTimeout(() => { b.classList.remove('added'); b.textContent = '+ Очередь'; }, 900);
            };
          });
          listEl.querySelectorAll('[data-splay]').forEach((b) => {
            b.onclick = () => {
              const tr = tracks[Number(b.dataset.splay)];
              if (tr) actionPlayNow(tr);
            };
          });
          return;
        }
      }

      if (!playlists.length) {
        listEl.innerHTML = `<div class="rm-empty">У вас пока нет плейлистов.<br/>Воспользуйтесь поиском выше или вкладкой «Любимые».</div>`;
        return;
      }

      listEl.innerHTML = playlists.map((p, idx) => {
        const cov = p.cover || p.tracks?.[0]?.cover || 'assets/images/nexory-icon.png';
        const cnt = Array.isArray(p.tracks) ? p.tracks.length : 0;
        return `
          <div class="rm-track-row" data-open-pl="${esc(p.id)}" style="cursor:pointer">
            <img class="rm-track-cov" src="${esc(cov)}" alt="" />
            <div class="rm-track-info">
              <div class="rm-track-t">${esc(p.name || p.title || 'Плейлист')}</div>
              <div class="rm-track-sub"><span>${cnt} треков</span></div>
            </div>
            <div class="rm-track-acts">
              ${cnt > 0 ? `<button class="rm-mini-act" data-pl-queue="${idx}" title="Добавить треки в очередь">+ В очередь</button>` : ''}
              <button class="rm-mini-act icon-only" data-pl-open="${esc(p.id)}" title="Открыть плейлист">›</button>
            </div>
          </div>
        `;
      }).join('');

      listEl.querySelectorAll('[data-open-pl]').forEach((row) => {
        row.onclick = (e) => {
          if (e.target.closest('[data-pl-queue]')) return;
          state.selectedPlaylistId = row.dataset.openPl;
          updateSearchDom();
        };
      });
      listEl.querySelectorAll('[data-pl-queue]').forEach((b) => {
        b.onclick = async (e) => {
          e.stopPropagation();
          const pl = playlists[Number(b.dataset.plQueue)];
          const added = await actionAddBatchToQueue(pl?.tracks || []);
          if (!added) return;
          b.classList.add('added');
          b.textContent = `✓ +${added}`;
          setTimeout(() => { b.classList.remove('added'); b.textContent = '+ В очередь'; }, 1200);
        };
      });
      return;
    }

    const items = isSearching ? state.searchResults : (cfg.likes || []).slice(0, 40);
    if (!items.length) {
      listEl.innerHTML = `<div class="rm-empty">${isSearching ? 'Ничего не найдено' : 'В «Любимых» пока нет треков — воспользуйтесь поиском выше'}</div>`;
      return;
    }

    listEl.innerHTML = items.map((t, i) => `
      <div class="rm-track-row">
        <img class="rm-track-cov" src="${esc(t.cover || 'assets/images/nexory-icon.png')}" alt="" />
        <div class="rm-track-info">
          <div class="rm-track-t">${esc(t.title)}</div>
          <div class="rm-track-sub">
            <span>${esc(t.artist || '')}</span>
            ${t.durationMs ? `<span>· ${fmtMs(t.durationMs)}</span>` : ''}
          </div>
        </div>
        <div class="rm-track-acts">
          <button class="rm-mini-act" data-sadd="${i}" title="Поставить в общую очередь">+ Очередь</button>
          <button class="rm-mini-act icon-only" data-splay="${i}" title="Включить сейчас для всех"><span class="ico ico-xs ico-play"></span></button>
        </div>
      </div>
    `).join('');

    listEl.querySelectorAll('[data-sadd]').forEach((b) => {
      b.onclick = () => {
        const tr = items[Number(b.dataset.sadd)];
        if (!tr) return;
        actionAddToQueue(tr);
        b.classList.add('added');
        b.textContent = '✓';
        setTimeout(() => { b.classList.remove('added'); b.textContent = '+ Очередь'; }, 900);
      };
    });
    listEl.querySelectorAll('[data-splay]').forEach((b) => {
      b.onclick = () => {
        const tr = items[Number(b.dataset.splay)];
        if (tr) actionPlayNow(tr);
      };
    });
  }

  // ===== FULL VIEW RENDERERS (Lobby vs Active Room) =====
  function renderLobbyView() {
    const root = $('view-rooms');
    if (!root) return;
    ensureIdentity();
    state.renderedMode = 'lobby';

    root.innerHTML = `
      <div class="rm-shell">
        <div class="rm-topbar">
          <div class="rm-heading-wrap">
            <h1 class="rm-page-title">Комнаты</h1>
            <span class="rm-status-chip" id="rm-srv-chip"><i></i>Проверка...</span>
          </div>
        </div>

        <div class="rm-lobby-grid">
          <div class="rm-surface rm-profile-card">
            <div class="rm-kicker">Ваш профиль</div>
            <div class="rm-av-picker-row">
              <label class="rm-av-upload-btn" title="Загрузить аватарку">
                <span id="rm-lobby-av-preview">${renderAvatarHtml(state.username, state.avatar, state.avatarColor, 72)}</span>
                <span class="rm-av-upload-overlay">Фото</span>
                <input id="rm-av-file" type="file" accept="image/*" style="display:none" />
              </label>
              <div style="flex:1;min-width:0">
                <div style="font-size:14px;font-weight:700;margin-bottom:3px" id="rm-lobby-name-prev">${esc(state.username)}</div>
                <div style="font-size:12px;color:var(--text-tertiary)">Аватар и ник видны всем участникам комнаты</div>
                <div style="display:flex;gap:8px;margin-top:8px">
                  <button class="rm-btn" id="rm-av-pick-btn" style="height:28px;font-size:11.5px;padding:0 10px">Выбрать фото</button>
                  ${state.avatar ? `<button class="rm-btn" id="rm-av-clear-btn" style="height:28px;font-size:11.5px;padding:0 10px">Сбросить</button>` : ''}
                </div>
              </div>
            </div>

            <div>
              <div class="rm-kicker" style="margin-bottom:6px">Никнейм</div>
              <input class="text-input" id="rm-nick-inp" type="text" value="${esc(state.username)}" placeholder="Ваш никнейм" maxlength="28" />
            </div>

            <div>
              <div class="rm-kicker" style="margin-bottom:4px">Цвет без фото</div>
              <div class="rm-color-dots" id="rm-color-dots">
                ${AVATAR_COLORS.map((c) => `<button type="button" class="rm-cdot ${state.avatarColor === c ? 'active' : ''}" data-c="${c}" style="background:${c}"></button>`).join('')}
              </div>
            </div>
          </div>

          <div class="rm-surface rm-session-card">
            <div class="rm-session-hero">
              <div class="rm-kicker" style="margin-bottom:8px">Совместное прослушивание</div>
              <h2>Слушайте музыку синхронно</h2>
              <p>Создайте комнату до ${MAX_ROOM_MEMBERS} человек и поделитесь кодом. Каждый участник сможет искать треки, добавлять их из плейлистов в общую очередь и переключать воспроизведение в реальном времени.</p>
            </div>

            <div style="display:flex;flex-direction:column;gap:14px">
              <button class="rm-create-btn" id="rm-create-btn">
                <span class="ico ico-sm ico-users-bold"></span>
                <span>Создать комнату</span>
              </button>

              <div class="rm-divider">или войдите по коду</div>

              <div class="rm-join-row">
                <input class="rm-code-input" id="rm-join-code" type="text" placeholder="Код комнаты, например NX-4821" maxlength="12" />
                <button class="rm-btn active-pill" id="rm-join-btn" style="height:42px;padding:0 20px;border-radius:12px">Войти</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    updateHeaderStatusDom();

    const fileInp = $('rm-av-file');
    $('rm-av-pick-btn').onclick = () => fileInp.click();
    fileInp.onchange = async () => {
      const f = fileInp.files?.[0];
      if (!f) return;
      try {
        const dataUrl = await processAvatarFile(f);
        await saveProfile(undefined, dataUrl, undefined);
        renderLobbyView();
        deps.toast('Аватар обновлён');
      } catch (e) {
        deps.toast(e.message || 'Не удалось загрузить фото');
      }
    };
    if ($('rm-av-clear-btn')) {
      $('rm-av-clear-btn').onclick = async () => {
        await saveProfile(undefined, '', undefined);
        renderLobbyView();
      };
    }
    $('rm-nick-inp').oninput = (e) => {
      const v = e.target.value.trim() || 'Listener';
      if ($('rm-lobby-name-prev')) $('rm-lobby-name-prev').textContent = v;
      if (!state.avatar && $('rm-lobby-av-preview')) {
        $('rm-lobby-av-preview').innerHTML = renderAvatarHtml(v, '', state.avatarColor, 72);
      }
    };
    $('rm-nick-inp').onchange = (e) => saveProfile(e.target.value, undefined, undefined);
    $('rm-color-dots').onclick = async (e) => {
      const b = e.target.closest('[data-c]');
      if (!b) return;
      await saveProfile(undefined, undefined, b.dataset.c);
      renderLobbyView();
    };

    $('rm-create-btn').onclick = async () => {
      const n = $('rm-nick-inp')?.value;
      if (n) await saveProfile(n, undefined, undefined);
      createRoom();
    };
    $('rm-join-btn').onclick = async () => {
      const n = $('rm-nick-inp')?.value;
      if (n) await saveProfile(n, undefined, undefined);
      joinRoom($('rm-join-code')?.value || '');
    };
    $('rm-join-code').onkeydown = (e) => { if (e.key === 'Enter') $('rm-join-btn')?.click(); };
  }

  function renderActiveView() {
    const root = $('view-rooms');
    if (!root) return;
    ensureIdentity();
    state.renderedMode = 'active';
    const host = isHost();
    const allow = canControl();

    root.innerHTML = `
      <div class="rm-ambient" id="rm-ambient"></div>
      <div class="rm-shell">
        <div class="rm-topbar">
          <div class="rm-heading-wrap">
            <h1 class="rm-page-title">Комната</h1>
            <button class="rm-room-code-pill" id="rm-copy-code" title="Нажмите, чтобы скопировать код">
              <span>${esc(state.roomId)}</span>
              <span class="sub">Копировать</span>
            </button>
            <span class="rm-status-chip" id="rm-srv-chip"><i></i>Live</span>
          </div>
          <div class="rm-topbar-actions">
            ${host ? `<button class="rm-btn ${state.openControl ? 'active-pill' : ''}" id="rm-toggle-control" title="Разрешить всем участникам добавлять и переключать треки">${state.openControl ? 'Общее управление: Вкл' : 'Только хост'}</button>` : ''}
            <button class="rm-btn" id="rm-profile-toggle">Профиль</button>
            <button class="rm-btn" id="rm-sync-btn">${host ? 'Синхр. всем' : 'Синхронизировать'}</button>
            <button class="rm-btn danger" id="rm-leave-btn">Выйти</button>
          </div>
        </div>

        ${state.showProfilePop ? `
          <div class="rm-surface rm-profile-drawer">
            <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
              <label class="rm-av-upload-btn" style="width:46px;height:46px" title="Сменить фото">
                ${renderAvatarHtml(state.username, state.avatar, state.avatarColor, 46)}
                <span class="rm-av-upload-overlay" style="font-size:10px">Фото</span>
                <input id="rm-act-av-file" type="file" accept="image/*" style="display:none" />
              </label>
              <input class="text-input" id="rm-act-nick" type="text" value="${esc(state.username)}" placeholder="Никнейм" maxlength="28" style="width:200px;height:36px" />
              <button class="rm-btn active-pill" id="rm-act-prof-save">Сохранить</button>
              ${state.avatar ? `<button class="rm-btn" id="rm-act-av-clear">Убрать фото</button>` : ''}
            </div>
            <button class="rm-btn" id="rm-act-prof-close">Готово</button>
          </div>
        ` : ''}

        <div class="rm-surface rm-members-strip">
          <div class="rm-av-stack-wrap" id="rm-members-list"></div>
          <span class="rm-count-pill" id="rm-members-cap">1 / ${MAX_ROOM_MEMBERS}</span>
        </div>

        <div class="rm-studio-grid">
          <!-- LEFT COLUMN: NOW PLAYING + SHARED QUEUE -->
          <div class="rm-col">
            <div class="rm-surface rm-np-card">
              <div class="rm-np-top">
                <img class="rm-np-cover" id="rm-np-cover" src="assets/images/nexory-icon.png" alt="" />
                <div class="rm-np-meta">
                  <div class="rm-np-title" id="rm-np-title">Ничего не играет</div>
                  <div class="rm-np-artist" id="rm-np-artist">Найдите трек справа и поставьте в очередь</div>
                  <div class="rm-np-added" id="rm-np-added" style="display:none"></div>
                </div>
              </div>

              <div class="rm-prog-wrap">
                <span class="rm-prog-t" id="rm-prog-cur">0:00</span>
                <div class="rm-prog-hit" id="rm-prog-hit" title="Перемотать">
                  <div class="rm-prog-track"><div class="rm-prog-fill" id="rm-prog-fill"></div></div>
                </div>
                <span class="rm-prog-t right" id="rm-prog-dur">0:00</span>
              </div>

              <div class="rm-transport">
                <div class="rm-transport-btns">
                  <button class="rm-ctrl" id="rm-ctrl-prev" title="Предыдущий трек" ${allow ? '' : 'disabled'}><span class="ico ico-sm ico-prev"></span></button>
                  <button class="rm-ctrl primary" id="rm-ctrl-play" title="Плей / Пауза" ${allow ? '' : 'disabled'}><span class="ico ico-play" id="rm-play-ico"></span></button>
                  <button class="rm-ctrl skip-btn" id="rm-ctrl-skip" title="Скипнуть трек" ${allow ? '' : 'disabled'}>
                    <span class="ico ico-xs ico-next"></span>
                    <span>Скип</span>
                  </button>
                </div>
                <span style="font-size:11.5px;color:var(--text-tertiary)">${allow ? 'Все могут ставить и скипать' : 'Управляет только хост'}</span>
              </div>
            </div>

            <div class="rm-surface rm-panel">
              <div class="rm-panel-head">
                <div class="rm-panel-title">
                  <span>Общая очередь</span>
                  <span class="rm-count-pill" id="rm-queue-count">0 / ${MAX_ROOM_QUEUE}</span>
                </div>
                <button class="rm-mini-act hidden" id="rm-queue-clear" title="Очистить очередь">Очистить</button>
              </div>
              <div class="rm-list" id="rm-queue-list"></div>
            </div>
          </div>

          <!-- RIGHT COLUMN: INTEGRATED ROOM TRACK SEARCH -->
          <div class="rm-col">
            <div class="rm-surface rm-panel">
              <div class="rm-panel-head">
                <div class="rm-panel-title">Добавить в очередь</div>
              </div>

              <div class="rm-search-box">
                <span class="ico ico-xs ico-search" style="color:var(--text-tertiary)"></span>
                <input id="rm-search-input" type="text" value="${esc(state.searchQuery)}" placeholder="Поиск трека, исполнителя..." autocomplete="off" />
                <button class="icon-action ${state.searchQuery ? '' : 'hidden'}" id="rm-search-clear" style="width:22px;height:22px;font-size:12px">✕</button>
              </div>

              <div class="rm-src-row">
                <div class="rm-src-pills" id="rm-src-pills">
                  <button class="rm-src-btn ${state.searchSource === 'yandex' ? 'active' : ''}" data-rsrc="yandex"><img src="assets/images/source-yandex-music.png" alt="" />Яндекс</button>
                  <button class="rm-src-btn ${state.searchSource === 'vk' ? 'active' : ''}" data-rsrc="vk"><img src="assets/images/source-vk.png" alt="" />VK</button>
                  <button class="rm-src-btn ${state.searchSource === 'soundcloud' ? 'active' : ''}" data-rsrc="soundcloud"><img src="assets/images/source-soundcloud.png" alt="" />SC</button>
                  <button class="rm-src-btn ${state.searchSource === 'deezer' ? 'active' : ''}" data-rsrc="deezer"><img src="assets/images/source-deezer.svg" alt="" />Deezer</button>
                </div>
                <div class="rm-src-pills" id="rm-quick-tabs">
                  <button class="rm-src-btn ${state.searchQuickTab === 'playlists' ? 'active' : ''}" data-rq="playlists">Плейлисты</button>
                  <button class="rm-src-btn ${state.searchQuickTab === 'likes' ? 'active' : ''}" data-rq="likes">Любимые</button>
                </div>
              </div>

              <div class="rm-list" id="rm-search-list"></div>
            </div>
          </div>
        </div>
      </div>
    `;

    // Bind Header & Profile actions
    $('rm-copy-code').onclick = () => {
      navigator.clipboard?.writeText(state.roomId).catch(() => {});
      deps.toast(`Код ${state.roomId} скопирован`);
    };
    $('rm-leave-btn').onclick = leaveRoom;
    $('rm-sync-btn').onclick = () => {
      if (isHost()) { pushHostState(true); deps.toast('Синхронизация отправлена'); }
      else { pullRoomState(true); deps.toast('Синхронизировано'); }
    };
    if ($('rm-toggle-control')) {
      $('rm-toggle-control').onclick = async () => {
        state.openControl = !state.openControl;
        await pushHostState(true);
        renderActiveView();
        deps.toast(state.openControl ? 'Все участники могут управлять очередью и скипать' : 'Управление только у хоста');
      };
    }
    $('rm-profile-toggle').onclick = () => { state.showProfilePop = !state.showProfilePop; renderActiveView(); };
    if ($('rm-act-prof-close')) $('rm-act-prof-close').onclick = () => { state.showProfilePop = false; renderActiveView(); };
    if ($('rm-act-prof-save')) {
      $('rm-act-prof-save').onclick = async () => {
        await saveProfile($('rm-act-nick')?.value || '', undefined, undefined);
        state.showProfilePop = false;
        renderActiveView();
        deps.toast('Профиль обновлён');
      };
    }
    if ($('rm-act-av-file')) {
      $('rm-act-av-file').onchange = async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        try {
          const dataUrl = await processAvatarFile(f);
          await saveProfile(undefined, dataUrl, undefined);
          renderActiveView();
          deps.toast('Аватар обновлён');
        } catch (err) {
          deps.toast(err.message || 'Ошибка загрузки фото');
        }
      };
    }
    if ($('rm-act-av-clear')) {
      $('rm-act-av-clear').onclick = async () => {
        await saveProfile(undefined, '', undefined);
        renderActiveView();
      };
    }

    // Transport & Seek
    $('rm-ctrl-prev').onclick = actionPrev;
    $('rm-ctrl-play').onclick = actionTogglePlay;
    $('rm-ctrl-skip').onclick = actionSkip;
    if ($('rm-queue-clear')) $('rm-queue-clear').onclick = actionClearQueue;
    $('rm-prog-hit').onclick = (e) => {
      const a = deps.getActiveAudio();
      const dur = a && Number.isFinite(a.duration) && a.duration > 0 ? a.duration : ((state.nowPlaying?.durationMs || 0) / 1000);
      if (!dur || dur <= 0) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      actionSeek(pct * dur);
    };

    // Live Search
    const sInp = $('rm-search-input');
    const sClr = $('rm-search-clear');
    sInp.oninput = () => {
      const val = sInp.value;
      sClr.classList.toggle('hidden', !val);
      clearTimeout(state.searchDebounce);
      state.searchDebounce = setTimeout(() => runRoomSearch(val), 340);
    };
    sInp.onkeydown = (e) => {
      if (e.key === 'Enter') {
        clearTimeout(state.searchDebounce);
        runRoomSearch(sInp.value);
      }
    };
    sClr.onclick = () => {
      sInp.value = '';
      sClr.classList.add('hidden');
      runRoomSearch('');
      sInp.focus();
    };
    $('rm-src-pills').onclick = (e) => {
      const b = e.target.closest('[data-rsrc]');
      if (!b) return;
      state.searchSource = b.dataset.rsrc;
      $('rm-src-pills').querySelectorAll('[data-rsrc]').forEach((el) => el.classList.toggle('active', el === b));
      if (sInp.value.trim()) runRoomSearch(sInp.value);
    };
    $('rm-quick-tabs').onclick = (e) => {
      const b = e.target.closest('[data-rq]');
      if (!b) return;
      state.searchQuickTab = b.dataset.rq;
      $('rm-quick-tabs').querySelectorAll('[data-rq]').forEach((el) => el.classList.toggle('active', el === b));
      updateSearchDom();
    };

    updateHeaderStatusDom();
    updateMembersDom();
    updateNowPlayingDom();
    updateQueueDom();
    updateSearchDom();
  }

  function renderView(force = false) {
    injectStyles();
    const targetMode = state.roomId ? 'active' : 'lobby';
    if (!force && state.renderedMode === targetMode) {
      if (targetMode === 'active') {
        updateHeaderStatusDom();
        updateMembersDom();
        updateNowPlayingDom();
        updateQueueDom();
      } else {
        updateHeaderStatusDom();
      }
      return;
    }
    if (targetMode === 'active') renderActiveView();
    else renderLobbyView();
  }

  function onViewActivated() {
    renderView(false);
    if (!state.roomId) checkServerHealth();
    else pullRoomState();
  }

  function onLocalPlaybackChanged() {
    if (state.renderedMode === 'active') updateNowPlayingDom();
    if (isHost() && state.roomId && !state.applyingRemote) {
      pushHostState(true);
    }
  }

  // Called by app.js nextTrack/prevTrack when in an active room
  function handleLocalNext(fromEnded = false) {
    if (!state.roomId) return false;
    if (isHost()) {
      if (state.sharedQueue.length > 0) {
        hostSkipTrack();
        return true;
      }
      return false; // let normal queue/wave continue if room queue is empty
    }
    if (!fromEnded && canControl()) {
      actionSkip();
      return true;
    }
    return false;
  }

  function handleLocalPrev() {
    if (!state.roomId) return false;
    if (isHost() && state.history.length > 0) {
      hostPrevTrack();
      return true;
    }
    if (!isHost() && canControl()) {
      actionPrev();
      return true;
    }
    return false;
  }

  function init(newDeps = {}) {
    deps = { ...deps, ...newDeps };
    injectStyles();
    ensureIdentity();
  }

  window.NexoryRooms = {
    init,
    openModal: () => { deps.switchView('rooms'); onViewActivated(); },
    onViewActivated,
    onLocalPlaybackChanged,
    handleLocalNext,
    handleLocalPrev,
    leaveRoom,
    isInRoom: () => Boolean(state.roomId),
  };
})();
