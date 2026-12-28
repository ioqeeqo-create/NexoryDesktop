// ===== NEXORY LISTEN-TOGETHER ROOMS (flow-social-server REST + WebSocket) =====
(() => {
  'use strict';

  const STYLE_ID = 'nexory-rooms-styles';
  const REACTIONS = ['🔥', '❤️', '⚡', '💀', '🎵'];
  const AVATAR_COLORS = ['#8b5cf6', '#ec4899', '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#06b6d4'];

  let deps = {
    getConfig: () => (typeof NexoryStore !== 'undefined' ? NexoryStore.get() : {}),
    patchConfig: (p) => { if (typeof NexoryStore !== 'undefined') NexoryStore.patch(p); },
    getCurrentTrack: () => null,
    getActiveAudio: () => null,
    getQueue: () => [],
    playRemoteTrack: async () => {},
    seekToSeconds: () => {},
    setPlaying: () => {},
    toast: () => {},
  };

  const state = {
    peerId: '',
    username: '',
    roomId: '',
    hostPeerId: '',
    members: [],
    chat: [],
    nowPlaying: null,
    playbackState: null,
    ws: null,
    wsAuthed: false,
    wsReconnectTimer: null,
    heartbeatTimer: null,
    pollTimer: null,
    applyingRemote: false,
    lastPushSig: '',
    lastAppliedTs: 0,
    serverOnline: null,
    showServerCfg: false,
  };

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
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
  }

  function getServerConfig() {
    const cfg = deps.getConfig() || {};
    const base = String(cfg.roomsServerUrl || '').trim().replace(/\/+$/, '');
    const secret = String(cfg.roomsServerSecret || '').trim();
    return { base, secret };
  }

  function isHost() {
    return Boolean(state.roomId && state.hostPeerId === state.peerId);
  }

  function avatarColor(name) {
    let h = 0;
    const s = String(name || 'N');
    for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    return AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length];
  }

  function genRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = 'NX-';
    for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
    return code;
  }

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
        width: 8px;
        height: 8px;
        border-radius: 999px;
        background: #34d399;
        box-shadow: 0 0 10px #34d399;
        display: none;
      }
      #rail-rooms-btn.in-room .room-live-dot { display: block; animation: pulse-live 1.8s ease-in-out infinite; }
      @keyframes pulse-live {
        0%, 100% { transform: scale(1); opacity: 1; }
        50% { transform: scale(1.28); opacity: .65; }
      }

      .nx-rooms-bd {
        position: fixed;
        inset: 0;
        z-index: 120;
        background: rgba(0, 0, 0, .62);
        backdrop-filter: blur(14px);
        display: none;
        align-items: center;
        justify-content: center;
        padding: 20px;
      }
      .nx-rooms-bd.open { display: flex; animation: overlay-in .18s ease both; }
      .nx-rooms-card {
        width: 100%;
        max-width: 660px;
        max-height: calc(100vh - 44px);
        overflow-y: auto;
        border-radius: 22px;
        background: hsl(var(--card));
        border: 1px solid var(--border-default);
        box-shadow: 0 32px 90px rgba(0, 0, 0, .75);
        padding: 22px 24px;
        display: flex;
        flex-direction: column;
        gap: 16px;
        color: var(--text-primary);
      }
      .nx-rm-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }
      .nx-rm-brand {
        display: flex;
        align-items: center;
        gap: 12px;
      }
      .nx-rm-ico {
        width: 42px;
        height: 42px;
        border-radius: 13px;
        background: linear-gradient(135deg, rgba(139, 92, 246, .28), rgba(59, 130, 246, .24));
        border: 1px solid rgba(167, 139, 250, .35);
        display: flex;
        align-items: center;
        justify-content: center;
        color: #c4b5fd;
      }
      .nx-rm-title { font-size: 20px; font-weight: 800; letter-spacing: -.02em; }
      .nx-rm-sub { font-size: 12.5px; color: var(--text-tertiary); margin-top: 2px; }

      .nx-rm-box {
        background: var(--bg-plate);
        border: 1px solid var(--border-subtle);
        border-radius: 16px;
        padding: 16px;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .nx-rm-code-banner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 14px 16px;
        border-radius: 16px;
        background: linear-gradient(135deg, rgba(139, 92, 246, .18), rgba(59, 130, 246, .12));
        border: 1px solid rgba(167, 139, 250, .32);
      }
      .nx-rm-code-val {
        font-family: var(--font-mono, monospace);
        font-size: 22px;
        font-weight: 800;
        letter-spacing: .08em;
        cursor: pointer;
      }
      .nx-rm-role-pill {
        font-size: 11.5px;
        font-weight: 700;
        padding: 3px 10px;
        border-radius: 999px;
        background: rgba(52, 211, 153, .16);
        color: #34d399;
      }
      .nx-rm-role-pill.host {
        background: rgba(250, 204, 21, .18);
        color: #facc15;
      }

      .nx-rm-np {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 10px 12px;
        border-radius: 13px;
        background: hsl(var(--secondary));
        border: 1px solid var(--border-subtle);
      }
      .nx-rm-np img {
        width: 46px;
        height: 46px;
        border-radius: 9px;
        object-fit: cover;
        flex-shrink: 0;
      }
      .nx-rm-np-info { flex: 1; min-width: 0; }
      .nx-rm-np-t { font-size: 14px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .nx-rm-np-a { font-size: 12px; color: var(--text-tertiary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

      .nx-rm-members {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .nx-rm-member {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 6px 10px 6px 6px;
        border-radius: 999px;
        background: hsl(var(--secondary));
        border: 1px solid var(--border-subtle);
        font-size: 12.5px;
        font-weight: 600;
      }
      .nx-rm-avatar {
        width: 24px;
        height: 24px;
        border-radius: 999px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-size: 11px;
        font-weight: 800;
        color: #fff;
      }
      .nx-rm-transfer {
        font-size: 11px;
        padding: 2px 6px;
        border-radius: 6px;
        background: hsl(var(--foreground) / .08);
        color: var(--text-secondary);
      }
      .nx-rm-transfer:hover { color: #facc15; background: rgba(250, 204, 21, .16); }

      .nx-rm-chat-log {
        max-height: 170px;
        min-height: 76px;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 8px 10px;
        border-radius: 12px;
        background: hsl(var(--background) / .55);
        border: 1px solid var(--border-subtle);
        font-size: 12.5px;
      }
      .nx-rm-msg { display: flex; gap: 6px; line-height: 1.35; }
      .nx-rm-msg-u { font-weight: 700; color: #c4b5fd; flex-shrink: 0; }
      .nx-rm-msg-sys { color: var(--text-tertiary); font-style: italic; font-size: 11.5px; }

      .nx-rm-reacts { display: flex; gap: 6px; }
      .nx-rm-react-btn {
        height: 32px;
        padding: 0 10px;
        border-radius: 999px;
        background: hsl(var(--secondary));
        border: 1px solid var(--border-subtle);
        font-size: 15px;
        transition: transform .12s ease, background .12s ease;
      }
      .nx-rm-react-btn:hover { transform: scale(1.12); background: var(--bg-hover); }

      .nx-rm-srv-dot {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 12px;
        color: var(--text-tertiary);
      }
      .nx-rm-srv-dot i {
        width: 8px;
        height: 8px;
        border-radius: 999px;
        display: inline-block;
        background: #71717a;
      }
      .nx-rm-srv-dot.ok i { background: #34d399; box-shadow: 0 0 8px rgba(52, 211, 153, .65); }
      .nx-rm-srv-dot.err i { background: #f87171; }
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
    if (!base) { state.serverOnline = false; renderModal(); return false; }
    try {
      const res = await window.NexoryDesktop.httpRequest({ url: `${base}/health`, method: 'GET', timeoutMs: 6000 });
      state.serverOnline = Boolean(res?.ok);
    } catch {
      state.serverOnline = false;
    }
    renderModal();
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
          return;
        }
        if (msg.t === 'room_tick' || msg.table === 'flow_rooms' || msg.table === 'flow_room_members') {
          pullRoomState();
          return;
        }
        if (msg.t === 'relay_room' && msg.room_id === state.roomId && msg.message) {
          const m = msg.message;
          if (m.type === 'chat' && m.text) {
            if (msg.from_peer_id !== state.peerId) {
              pushChat(m.username || 'Участник', m.text);
            }
          } else if (m.type === 'reaction' && m.emoji) {
            if (msg.from_peer_id !== state.peerId) {
              pushChat('', `${m.username || 'Кто-то'} отреагировал ${m.emoji}`, true);
              deps.toast(`${m.emoji} ${m.username || 'Друг'}`);
            }
          } else if (m.type === 'sync' && msg.from_peer_id !== state.peerId) {
            applyRemoteRoomData({
              host_peer_id: m.host_peer_id || state.hostPeerId,
              now_playing: m.now_playing,
              playback_state: m.playback_state,
              playback_ts: m.playback_ts,
            });
          }
        }
      };
      ws.onclose = () => {
        state.wsAuthed = false;
        if (state.roomId) {
          state.wsReconnectTimer = setTimeout(() => connectWs(), 3500);
        }
      };
    } catch {}
  }

  function sendRoomRelay(message) {
    if (!state.ws || !state.wsAuthed || state.ws.readyState !== 1 || !state.roomId) return;
    try {
      state.ws.send(JSON.stringify({
        op: 'relay_room',
        payload: { room_id: state.roomId, message },
      }));
    } catch {}
  }

  function pushChat(user, text, isSys = false) {
    state.chat.push({ user, text, isSys, ts: Date.now() });
    if (state.chat.length > 50) state.chat = state.chat.slice(-50);
    renderModal();
    const log = $('nx-rm-chat-log');
    if (log) log.scrollTop = log.scrollHeight;
  }

  // ===== ROOM LIFECYCLE & SYNC =====
  function updateRailIndicator() {
    const btn = $('rail-rooms-btn');
    if (btn) btn.classList.toggle('in-room', Boolean(state.roomId));
  }

  function buildPlaybackPayload() {
    const tr = deps.getCurrentTrack();
    const a = deps.getActiveAudio();
    const nowPlaying = tr ? {
      id: tr.id,
      source: tr.source || 'yandex',
      title: tr.title || '',
      artist: tr.artist || '',
      album: tr.album || '',
      cover: tr.cover || '',
      durationMs: tr.durationMs || 0,
      url: tr.source === 'vk' ? (tr.url || '') : '',
    } : null;
    const playbackState = {
      playing: Boolean(a && !a.paused),
      positionSec: Number((a?.currentTime || 0).toFixed(2)),
      ts: Date.now(),
    };
    return { nowPlaying, playbackState };
  }

  async function pushHostState(force = false) {
    if (!isHost() || !state.roomId || state.applyingRemote) return;
    const { nowPlaying, playbackState } = buildPlaybackPayload();
    const sig = `${nowPlaying?.source}:${nowPlaying?.id}|${playbackState.playing}|${Math.round(playbackState.positionSec / 2)}`;
    if (!force && sig === state.lastPushSig) return;
    state.lastPushSig = sig;
    state.nowPlaying = nowPlaying;
    state.playbackState = playbackState;

    const ts = Date.now();
    sendRoomRelay({
      type: 'sync',
      host_peer_id: state.hostPeerId,
      now_playing: nowPlaying,
      playback_state: playbackState,
      playback_ts: ts,
    });
    try {
      await apiReq('/flow-api/v1/rooms', 'PUT', {
        room_id: state.roomId,
        host_peer_id: state.hostPeerId,
        shared_queue: (deps.getQueue() || []).slice(0, 25),
        now_playing: nowPlaying,
        playback_state: playbackState,
        playback_ts: ts,
        updated_by_peer_id: state.peerId,
      });
    } catch {}
    renderModal();
  }

  async function applyRemoteRoomData(room) {
    if (!room) return;
    if (room.host_peer_id) state.hostPeerId = String(room.host_peer_id);
    if (room.now_playing) state.nowPlaying = room.now_playing;
    if (room.playback_state) state.playbackState = room.playback_state;
    renderModal();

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
        renderModal();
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
        profile: { color: avatarColor(state.username) },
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
    state.heartbeatTimer = setInterval(() => {
      sendHeartbeat();
      if (isHost()) pushHostState(false);
    }, 12000);
    state.pollTimer = setInterval(() => {
      if (!state.wsAuthed) pullRoomState();
      else if (isHost()) pushHostState(false);
    }, 4500);
  }

  async function createRoom() {
    ensureIdentity();
    const code = genRoomCode();
    try {
      const { nowPlaying, playbackState } = buildPlaybackPayload();
      await apiReq('/flow-api/v1/room-members', 'PUT', {
        room_id: code,
        peer_id: state.peerId,
        username: state.username,
        profile: { color: avatarColor(state.username) },
        last_seen: new Date().toISOString(),
      });
      await apiReq('/flow-api/v1/rooms', 'PUT', {
        room_id: code,
        host_peer_id: state.peerId,
        shared_queue: (deps.getQueue() || []).slice(0, 25),
        now_playing: nowPlaying,
        playback_state: playbackState,
        playback_ts: Date.now(),
        updated_by_peer_id: state.peerId,
      });
      state.roomId = code;
      state.hostPeerId = state.peerId;
      state.chat = [];
      state.nowPlaying = nowPlaying;
      state.playbackState = playbackState;
      pushChat('', `Комната ${code} создана. Отправь код друзьям!`, true);
      connectWs();
      startTimers();
      await pullRoomState();
      updateRailIndicator();
      navigator.clipboard?.writeText(code).catch(() => {});
      deps.toast(`Комната ${code} создана (код скопирован)`);
    } catch (e) {
      deps.toast(`Не удалось создать комнату: ${e.message || e}`);
    }
  }

  async function joinRoom(rawCode) {
    ensureIdentity();
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code) { deps.toast('Введи код комнаты'); return; }
    try {
      const room = await apiReq(`/flow-api/v1/rooms/${encodeURIComponent(code)}`, 'GET');
      await apiReq('/flow-api/v1/room-members', 'PUT', {
        room_id: code,
        peer_id: state.peerId,
        username: state.username,
        profile: { color: avatarColor(state.username) },
        last_seen: new Date().toISOString(),
      });
      state.roomId = code;
      state.hostPeerId = String(room.host_peer_id || '');
      state.chat = [];
      state.lastAppliedTs = 0;
      pushChat('', `Вы подключились к комнате ${code}`, true);
      connectWs();
      startTimers();
      await pullRoomState(true);
      updateRailIndicator();
      deps.toast(`Подключено к комнате ${code}`);
    } catch (e) {
      deps.toast(`Ошибка входа: ${e.message === 'not_found' ? 'Комната не найдена' : (e.message || e)}`);
    }
  }

  async function leaveRoom() {
    const oldCode = state.roomId;
    closeWs();
    clearInterval(state.heartbeatTimer);
    clearInterval(state.pollTimer);
    state.roomId = '';
    state.hostPeerId = '';
    state.members = [];
    state.nowPlaying = null;
    updateRailIndicator();
    renderModal();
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
      pushChat('', 'Права хоста переданы другому участнику', true);
      renderModal();
      deps.toast('Права хоста переданы');
    } catch (e) {
      deps.toast(`Ошибка передачи хоста: ${e.message || e}`);
    }
  }

  // ===== MODAL RENDER =====
  function renderModal() {
    const card = $('nx-rooms-card');
    if (!card) return;
    ensureIdentity();
    const { base, secret } = getServerConfig();
    const srvCls = state.serverOnline === true ? 'ok' : (state.serverOnline === false ? 'err' : '');
    const srvTxt = state.serverOnline === true ? 'Сервер онлайн' : (state.serverOnline === false ? 'Нет связи с сервером' : 'Проверка...');

    if (!state.roomId) {
      card.innerHTML = `
        <div class="nx-rm-head">
          <div class="nx-rm-brand">
            <div class="nx-rm-ico"><span class="ico ico-users"></span></div>
            <div>
              <div class="nx-rm-title">Слушать вместе</div>
              <div class="nx-rm-sub">Синхронные комнаты с друзьями, чат и живые реакции</div>
            </div>
          </div>
          <button class="icon-action" id="nx-rm-close">✕</button>
        </div>

        <div class="nx-rm-box">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span class="scard-label">Ваш никнейм в комнате</span>
            <span class="nx-rm-srv-dot ${srvCls}"><i></i>${srvTxt}</span>
          </div>
          <input class="text-input" id="nx-rm-nick" type="text" value="${esc(state.username)}" placeholder="Введите имя..." />
          <div style="display:flex;gap:10px;padding-top:4px">
            <button class="btn-primary-pill" id="nx-rm-create" style="flex:1;height:40px">Создать комнату</button>
          </div>
        </div>

        <div class="nx-rm-box">
          <div class="scard-label">Войти в комнату друга</div>
          <div class="field-row">
            <input class="text-input" id="nx-rm-join-code" type="text" placeholder="Код комнаты (например: NX-4821)" style="text-transform:uppercase;font-family:var(--font-mono,monospace)" />
            <button class="btn-secondary" id="nx-rm-join" style="height:38px;padding:0 18px">Войти</button>
          </div>
        </div>

        <div class="nx-rm-box">
          <div style="display:flex;justify-content:space-between;align-items:center;cursor:pointer" id="nx-rm-toggle-srv">
            <div>
              <div class="scard-label">Сервер комнат</div>
              <div class="scard-desc">${base ? esc(base) : 'Не настроен'}</div>
            </div>
            <button class="btn-secondary" type="button" style="height:28px;font-size:12px">${state.showServerCfg ? 'Скрыть' : 'Настроить'}</button>
          </div>
          ${state.showServerCfg ? `
            <div style="display:flex;flex-direction:column;gap:8px;padding-top:6px">
              <input class="text-input" id="nx-rm-srv-url" type="text" value="${esc(base)}" placeholder="http://host:port" />
              <input class="text-input" id="nx-rm-srv-sec" type="password" value="${esc(secret)}" placeholder="Секретный ключ сервера" />
              <div style="display:flex;gap:8px">
                <button class="btn-primary-pill" id="nx-rm-srv-save">Сохранить и проверить</button>
              </div>
            </div>
          ` : ''}
        </div>
      `;

      $('nx-rm-close').onclick = () => $('nx-rooms-bd')?.classList.remove('open');
      $('nx-rm-nick').onchange = (e) => {
        state.username = e.target.value.trim() || 'Listener';
        deps.patchConfig({ roomsUsername: state.username });
      };
      $('nx-rm-create').onclick = () => {
        const v = $('nx-rm-nick')?.value?.trim();
        if (v) { state.username = v; deps.patchConfig({ roomsUsername: v }); }
        createRoom();
      };
      $('nx-rm-join').onclick = () => {
        const v = $('nx-rm-nick')?.value?.trim();
        if (v) { state.username = v; deps.patchConfig({ roomsUsername: v }); }
        joinRoom($('nx-rm-join-code')?.value || '');
      };
      $('nx-rm-join-code').onkeydown = (e) => {
        if (e.key === 'Enter') $('nx-rm-join')?.click();
      };
      $('nx-rm-toggle-srv').onclick = () => { state.showServerCfg = !state.showServerCfg; renderModal(); };
      if ($('nx-rm-srv-save')) {
        $('nx-rm-srv-save').onclick = async () => {
          const url = ($('nx-rm-srv-url')?.value || '').trim().replace(/\/+$/, '');
          const sec = ($('nx-rm-srv-sec')?.value || '').trim();
          deps.patchConfig({ roomsServerUrl: url, roomsServerSecret: sec });
          const ok = await checkServerHealth();
          deps.toast(ok ? 'Сервер комнат подключён!' : 'Сервер не отвечает');
        };
      }
      return;
    }

    // ACTIVE ROOM VIEW
    const host = isHost();
    const np = host ? buildPlaybackPayload().nowPlaying : state.nowPlaying;
    const members = state.members.length ? state.members : [{ peer_id: state.peerId, username: state.username }];

    card.innerHTML = `
      <div class="nx-rm-head">
        <div class="nx-rm-brand">
          <div class="nx-rm-ico"><span class="ico ico-users-bold"></span></div>
          <div>
            <div class="nx-rm-title">Комната активна</div>
            <div class="nx-rm-sub">${state.wsAuthed ? '● WebSocket реальное время' : '● Синхронизация по REST'}</div>
          </div>
        </div>
        <button class="icon-action" id="nx-rm-close">✕</button>
      </div>

      <div class="nx-rm-code-banner">
        <div>
          <div style="font-size:11px;color:var(--text-tertiary);text-transform:uppercase;letter-spacing:.06em">Код комнаты</div>
          <div class="nx-rm-code-val" id="nx-rm-copy-code" title="Нажмите, чтобы скопировать">${esc(state.roomId)}</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px">
          <span class="nx-rm-role-pill ${host ? 'host' : ''}">${host ? '👑 Вы хост' : '🎧 Слушатель'}</span>
          <button class="btn-secondary" id="nx-rm-copy-btn" style="height:32px;font-size:12px">Копировать</button>
          <button class="btn-secondary btn-danger" id="nx-rm-leave" style="height:32px;font-size:12px">Выйти</button>
        </div>
      </div>

      <div class="nx-rm-np">
        <img src="${esc(np?.cover || 'assets/images/nexory-icon.png')}" alt="" />
        <div class="nx-rm-np-info">
          <div class="nx-rm-np-t">${esc(np?.title || 'Включите трек, чтобы слушать вместе')}</div>
          <div class="nx-rm-np-a">${esc(np?.artist || (host ? 'Вы управляете воспроизведением' : 'Ожидание хоста...'))}</div>
        </div>
        ${host
          ? `<button class="btn-secondary" id="nx-rm-push-sync" style="height:30px;font-size:12px">Синхр. всем</button>`
          : `<button class="btn-secondary" id="nx-rm-pull-sync" style="height:30px;font-size:12px">Синхронизировать</button>`}
      </div>

      <div class="nx-rm-box">
        <div class="scard-label">Участники · ${members.length}</div>
        <div class="nx-rm-members">
          ${members.map((m) => {
            const isMHost = m.peer_id === state.hostPeerId;
            const isMe = m.peer_id === state.peerId;
            const name = m.username || 'Участник';
            const col = m.profile?.color || avatarColor(name);
            return `
              <div class="nx-rm-member">
                <span class="nx-rm-avatar" style="background:${esc(col)}">${esc(name[0].toUpperCase())}</span>
                <span>${esc(name)}${isMe ? ' (Вы)' : ''}${isMHost ? ' 👑' : ''}</span>
                ${host && !isMe ? `<button class="nx-rm-transfer" data-transfer="${esc(m.peer_id)}" title="Передать права хоста">👑</button>` : ''}
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <div class="nx-rm-box">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span class="scard-label">Чат и реакции</span>
          <div class="nx-rm-reacts" id="nx-rm-reacts">
            ${REACTIONS.map((e) => `<button type="button" class="nx-rm-react-btn" data-re="${e}">${e}</button>`).join('')}
          </div>
        </div>
        <div class="nx-rm-chat-log" id="nx-rm-chat-log">
          ${state.chat.map((c) => c.isSys
            ? `<div class="nx-rm-msg-sys">${esc(c.text)}</div>`
            : `<div class="nx-rm-msg"><span class="nx-rm-msg-u">${esc(c.user)}:</span><span>${esc(c.text)}</span></div>`
          ).join('')}
        </div>
        <div class="field-row">
          <input class="text-input" id="nx-rm-chat-inp" type="text" placeholder="Написать в комнату..." />
          <button class="btn-primary-pill" id="nx-rm-chat-send">Отправить</button>
        </div>
      </div>
    `;

    $('nx-rm-close').onclick = () => $('nx-rooms-bd')?.classList.remove('open');
    const copyCode = () => {
      navigator.clipboard?.writeText(state.roomId).catch(() => {});
      deps.toast(`Код ${state.roomId} скопирован`);
    };
    $('nx-rm-copy-code').onclick = copyCode;
    $('nx-rm-copy-btn').onclick = copyCode;
    $('nx-rm-leave').onclick = leaveRoom;
    if ($('nx-rm-push-sync')) $('nx-rm-push-sync').onclick = () => { pushHostState(true); deps.toast('Синхронизация отправлена'); };
    if ($('nx-rm-pull-sync')) $('nx-rm-pull-sync').onclick = () => { pullRoomState(true); deps.toast('Синхронизировано с хостом'); };
    card.querySelectorAll('[data-transfer]').forEach((b) => {
      b.onclick = () => transferHost(b.dataset.transfer);
    });
    $('nx-rm-reacts').onclick = (e) => {
      const b = e.target.closest('[data-re]');
      if (!b) return;
      const emoji = b.dataset.re;
      sendRoomRelay({ type: 'reaction', emoji, username: state.username });
      pushChat('', `Вы отправили ${emoji}`, true);
    };
    const sendChat = () => {
      const inp = $('nx-rm-chat-inp');
      const txt = (inp?.value || '').trim();
      if (!txt) return;
      inp.value = '';
      sendRoomRelay({ type: 'chat', text: txt, username: state.username });
      pushChat(state.username, txt);
    };
    $('nx-rm-chat-send').onclick = sendChat;
    $('nx-rm-chat-inp').onkeydown = (e) => { if (e.key === 'Enter') sendChat(); };
  }

  function openModal() {
    injectStyles();
    let bd = $('nx-rooms-bd');
    if (!bd) {
      bd = document.createElement('div');
      bd.id = 'nx-rooms-bd';
      bd.className = 'nx-rooms-bd';
      bd.innerHTML = `<div class="nx-rooms-card" id="nx-rooms-card"></div>`;
      document.body.appendChild(bd);
      bd.addEventListener('click', (e) => { if (e.target === bd) bd.classList.remove('open'); });
    }
    renderModal();
    bd.classList.add('open');
    if (!state.roomId) checkServerHealth();
    else pullRoomState();
  }

  function onLocalPlaybackChanged() {
    if (isHost() && state.roomId && !state.applyingRemote) {
      pushHostState(true);
    }
  }

  function init(newDeps = {}) {
    deps = { ...deps, ...newDeps };
    injectStyles();
    ensureIdentity();
    const btn = $('rail-rooms-btn');
    if (btn) btn.onclick = openModal;
  }

  window.NexoryRooms = {
    init,
    openModal,
    onLocalPlaybackChanged,
    leaveRoom,
    isInRoom: () => Boolean(state.roomId),
  };
})();
