// ===== SQLITE-BACKED STORE (ZERO HARDCODED SECRETS) =====
const NexoryStore = (() => {
  const LEGACY_KEY = 'nexory_desktop_v1';
  const DEDICATED_KV_KEYS = [
    'likes',
    'recent',
    'playlists',
    'searchHistory',
    'dislikes',
    'folders',
    'customThemes',
    'customPresets',
    'trackSettings',
    'lastSession',
    'subscribedArtists',
  ];
  const TRANSIENT_KEYS = ['localTracks', 'localFolders', 'cachedTracks'];

  const DEFAULT_KEYBINDS = {
    playPause: 'MediaPlayPause',
    next: 'MediaTrackNext',
    prev: 'MediaTrackPrevious',
    seekBackShort: 'Shift+ArrowLeft',
    seekForwardShort: 'Shift+ArrowRight',
    seekBack: 'Ctrl+ArrowLeft',
    seekForward: 'Ctrl+ArrowRight',
    volumeUp: 'Ctrl+ArrowUp',
    volumeDown: 'Ctrl+ArrowDown',
    toggleMute: 'M',
    toggleShuffle: 'S',
    cycleRepeat: 'R',
    like: 'L',
    openSearch: 'Ctrl+K',
    startWave: 'W',
    toggleLyrics: 'Ctrl+L',
    toggleQueue: '',
    openSettings: 'Ctrl+Comma',
    toggleOverlay: 'Ctrl+O',
    alwaysOnTop: 'Ctrl+T',
    openFx: 'E',
  };

  const DEFAULT_CONFIG = {
    // Sources (user-provided only — never hardcoded)
    apiMode: 'direct', // direct | auto | gateway
    gatewayUrl: '',
    gatewaySecret: '',
    yandexToken: '',
    yandexUser: '',
    vkToken: '',
    vkUser: '',
    scClientId: '',
    deezerArl: '',
    deezerUser: '',
    deezerAvatar: '',
    spotifySpDc: '',
    spotifyAccessToken: '',
    spotifyTokenExpiresAt: 0,
    spotifyClientId: '',
    spotifyClientSecret: '',
    spotifyUser: '',
    spotifyAvatar: '',
    spotifyProduct: '',
    subscribedArtists: [],

    // General
    language: 'ru',
    playlistAddPosition: 'start', // start | end
    minimizeToTray: false,
    startupMode: 'disabled', // disabled | track | queue
    unplugPause: true,
    resourceSaver: 'minimized', // off | minimized | background
    optimizationMode: 'normal', // none | normal | gaming
    optGamingHideOverlay: true,
    optGamingLightAudio: true,
    optPauseUnfocused: true,
    optDisableGpuAccel: false,

    // Audio & Queue Behavior
    waveMood: 'default',
    waveLanguage: 'any', // any | russian | not-russian
    waveDiversity: 'default', // default | favorite | discover
    audioQuality: 'max', // low | medium | high | max
    gapless: true,
    ducking: false,
    uncensoredFallback: false,
    uncensoredReplaceExplicit: true,
    uncensoredOverrides: {},
    queueSimilar: false,
    queueFollowing: true,
    autoCacheListened: false,
    autoCacheLiked: false,
    cacheMaxGb: 2,

    // Appearance (User Stock Defaults)
    themeGroup: 'amoled',
    themeMode: 'dark', // dark | light | system
    adaptcover: false,
    font: 'Unbounded + Inter',
    fontMigratedYs: true,
    fontMigratedUnbounded: true,
    customFontPath: '',
    customFontName: '',
    customFonts: [],
    fontSize: 14,
    fontWeight: '600', // auto | 400 | 500 | 600 | 700
    rounding: 'large', // none | small | medium | large
    showPlatforms: true,
    windowButtons: 'auto', // auto | windows | macos
    scaleWindowed: 90, // 75 | 90 | 100 | 110 | 125
    scaleFullscreen: 'auto', // auto | 75 | 90 | 100 | 110 | 125
    glassBlur: 10,
    glassOpacity: 71,

    // Tabs & Search
    tabsPosition: 'left', // left | right | top | bottom | bottom_full | floating
    tabsPos: 'left',
    tabsStyle: 'circle', // default | compact | full | circle | floating
    adaptiveTabs: false,
    autohide: false,
    searchMode: 'top', // top | window

    // Player & Visualizer & Lyrics
    seekStyle: 'waveform',
    fpMode: 'standard', // standard | large | vinyl
    fpBgMode: 'animated', // blur | glow | dark | animated
    fpViewMode: 'both', // both | cover | lyrics
    fpVisualizer: false,
    coverPosition: 'left', // left | right
    coverInCover: false,
    titleAlignment: 'left', // left | center | right
    showAvatars: true,
    showNextTrack: false,
    showQueue: true,
    queueLayout: 'bottom', // bottom | left | right
    queueStyle: 'normal', // normal | expanded
    visPlacement: 'off', // off | strip | cover | slider
    visStyle: 'bars', // bars | wave | spectrum | dots | ring
    lyricsSyncMode: 'words', // words | lines
    lyricsTextStyle: 'normal', // normal | scale | blur | cinematic | shift
    lyricsAnimStyle: 'default', // default | wave | bounce | flip3d | blur | float | drift | fade | zoom
    lyricsFontSize: 'md', // sm | md | lg | xl
    lyricsOffsetMs: 200,

    // Mini-player
    miniPreset: 'custom', // full | rounded | hybrid | deck | custom
    miniBg: 'default', // default | cover | color
    miniProgressLine: false,
    miniProgressBg: true,
    miniProgressRing: false,
    miniCoverShape: 'default', // default | pill
    miniBorderShape: 'pill', // default | pill
    miniStyle: 'capsule', // capsule | flush | minimal
    miniPosition: 'bottom', // bottom | top

    // AudioFX metadata
    fxCustomPresets: [],
    fxRememberTrack: false,

    // Integrations & System (no personal tokens)
    discordEnabled: false,
    discordClientId: '',
    proxyUrl: '',
    keybinds: { ...DEFAULT_KEYBINDS },
    hotkeys: {
      ...DEFAULT_KEYBINDS,
      toggle: 'MediaPlayPause',
    },
    overlayMode: 'island',
    overlayPos: 'top-right',
    overlaySize: 110,
    overlayBorder: 'pill',
    overlayFollow: false,
    overlay: {
      enabled: true,
      mode: 'island',
      position: 'top-right',
      opacity: 0.92,
      size: 1.1,
      border: 'pill',
      follow: false,
      width: 340,
      height: 64,
    },
    wallpaperPath: '',
    wallpaperBlur: 13,
    wallpaperOpacity: 32,
    wallpaperDim: 0,
    customCss: '',
  };

  function defaultState() {
    return {
      ...DEFAULT_CONFIG,
      keybinds: { ...DEFAULT_KEYBINDS },
      hotkeys: { ...DEFAULT_KEYBINDS, toggle: 'MediaPlayPause' },
      overlay: { ...DEFAULT_CONFIG.overlay },
      customFonts: [],
      fxCustomPresets: [],
      likes: [],
      recent: [],
      playlists: [],
      searchHistory: [],
      dislikes: [],
      folders: [],
      customThemes: [],
      customPresets: [],
      trackSettings: {},
      lastSession: null,
      localTracks: [],
      localFolders: [],
      cachedTracks: [],
    };
  }

  let cache = defaultState();

  function safeParse(str, fb) {
    try { return JSON.parse(str); } catch { return fb; }
  }

  function stripNonConfigKeys(obj) {
    const out = {};
    for (const [k, v] of Object.entries(obj || {})) {
      if (!DEDICATED_KV_KEYS.includes(k) && !TRANSIENT_KEYS.includes(k)) {
        out[k] = v;
      }
    }
    return out;
  }

  function normalizeOverlay(cfg) {
    const base = { ...DEFAULT_CONFIG.overlay };
    const ov = { ...base, ...(cfg.overlay || {}) };
    if (cfg.overlayMode && !cfg.overlay?.mode) ov.mode = cfg.overlayMode;
    if (cfg.overlayPos && !cfg.overlay?.position) ov.position = cfg.overlayPos;
    if (cfg.overlaySize != null && cfg.overlay?.size == null) {
      const sz = Number(cfg.overlaySize);
      ov.size = sz > 3 ? sz / 100 : sz;
    }
    if (cfg.overlayBorder && !cfg.overlay?.border) ov.border = cfg.overlayBorder;
    if (cfg.overlayFollow != null && cfg.overlay?.follow == null) ov.follow = Boolean(cfg.overlayFollow);
    if (ov.mode === 'disabled' && ov.enabled) ov.mode = 'card';
    ov.enabled = ov.mode !== 'disabled' && Boolean(ov.enabled);
    cfg.overlay = ov;
    cfg.overlayMode = ov.mode;
    cfg.overlayPos = ov.position;
    cfg.overlaySize = Math.round((ov.size ?? 1) * 100);
    cfg.overlayBorder = ov.border;
    cfg.overlayFollow = Boolean(ov.follow);
  }

  async function init() {
    let legacy = {};
    try { legacy = JSON.parse(localStorage.getItem(LEGACY_KEY) || '{}') || {}; } catch {}

    const snap = await window.NexoryDesktop.dbSnapshot().catch(() => null);
    const kv = snap?.kv || {};
    const savedCfg = kv.config ? safeParse(kv.config, {}) : {};

    // Migrate legacy keys once if SQLite config is empty
    const merged = {
      ...defaultState(),
      ...(Object.keys(savedCfg).length ? savedCfg : legacy),
    };
    // One-time upgrade to Unbounded (Black/ExtraBold) + Inter default font pairing
    let didMigrateFont = false;
    if (!savedCfg.fontMigratedUnbounded && (!merged.font || merged.font === 'MedeoSans' || merged.font === 'YS Text')) {
      merged.font = 'Unbounded + Inter';
      merged.fontMigratedYs = true;
      merged.fontMigratedUnbounded = true;
      didMigrateFont = true;
    }

    // Sync tabsPos <-> tabsPosition, hotkeys <-> keybinds, overlay fields
    if (savedCfg.tabsPos && !savedCfg.tabsPosition) merged.tabsPosition = savedCfg.tabsPos;
    merged.tabsPos = merged.tabsPosition || 'left';
    merged.hotkeys = {
      ...DEFAULT_KEYBINDS,
      ...(merged.keybinds || {}),
      ...(merged.hotkeys || {}),
    };
    if (!merged.hotkeys.playPause && merged.hotkeys.toggle) merged.hotkeys.playPause = merged.hotkeys.toggle;
    merged.hotkeys.toggle = merged.hotkeys.playPause || merged.hotkeys.toggle || 'MediaPlayPause';
    merged.keybinds = { ...merged.hotkeys };
    delete merged.keybinds.toggle;
    normalizeOverlay(merged);

    // Load each partitioned collection from its own dedicated SQLite kv key
    const readPartition = (key, fallbackVal) => {
      if (kv[key] != null) return safeParse(kv[key], fallbackVal);
      if (savedCfg[key] !== undefined) return savedCfg[key];
      if (legacy[key] !== undefined) return legacy[key];
      return fallbackVal;
    };

    merged.likes = Array.isArray(readPartition('likes', [])) ? readPartition('likes', []) : [];
    merged.recent = Array.isArray(readPartition('recent', [])) ? readPartition('recent', []) : [];
    merged.playlists = Array.isArray(readPartition('playlists', [])) ? readPartition('playlists', []) : [];
    merged.searchHistory = Array.isArray(readPartition('searchHistory', [])) ? readPartition('searchHistory', []) : [];
    merged.dislikes = Array.isArray(readPartition('dislikes', [])) ? readPartition('dislikes', []) : [];
    merged.folders = Array.isArray(readPartition('folders', [])) ? readPartition('folders', []) : [];
    merged.customThemes = Array.isArray(readPartition('customThemes', [])) ? readPartition('customThemes', []) : [];
    merged.customPresets = Array.isArray(readPartition('customPresets', [])) ? readPartition('customPresets', []) : [];
    const ts = readPartition('trackSettings', {});
    merged.trackSettings = ts && typeof ts === 'object' && !Array.isArray(ts) ? ts : {};
    const ls = readPartition('lastSession', null);
    merged.lastSession = ls && typeof ls === 'object' ? ls : null;

    merged.localTracks = (snap?.localTracks || []).map(mapLocalTrack);
    merged.localFolders = snap?.localFolders || [];
    merged.cachedTracks = snap?.cachedTracks || [];

    const port = await window.NexoryDesktop.getProxyPort().catch(() => 0);
    if (port) {
      window.__nexoryProxyPort = port;
      const fixSavedCover = (u) => {
        if (!u || typeof u !== 'string') return u;
        const mLocal = u.match(/^http:\/\/127\.0\.0\.1:\d+\/img\?u=(.+)$/);
        if (mLocal) return `http://127.0.0.1:${port}/img?u=${mLocal[1]}`;
        if (/^https?:\/\/[^/]*sndcdn\.com\//i.test(u)) {
          const hi = u.replace('-large.', '-t500x500.');
          return `http://127.0.0.1:${port}/img?u=${encodeURIComponent(hi)}`;
        }
        return u;
      };
      const fixList = (arr) => {
        if (!Array.isArray(arr)) return;
        for (const it of arr) {
          if (!it || typeof it !== 'object') continue;
          if (it.cover) it.cover = fixSavedCover(it.cover);
          if (it.avatar) it.avatar = fixSavedCover(it.avatar);
        }
      };
      fixList(merged.likes);
      fixList(merged.recent);
      fixList(merged.subscribedArtists);
      for (const pl of (merged.playlists || [])) {
        if (pl?.cover) pl.cover = fixSavedCover(pl.cover);
        fixList(pl?.tracks);
      }
      if (merged.lastSession?.queue) fixList(merged.lastSession.queue);
      for (const lt of merged.localTracks) {
        if (lt.coverPath) lt.cover = `http://127.0.0.1:${port}/asset?path=${encodeURIComponent(lt.coverPath)}`;
      }
    }

    cache = merged;
    if (kv.audioFx && window.AudioFX) {
      window.AudioFX.load(safeParse(kv.audioFx, null));
    }
    // Persist initial migration / partitioning to SQLite so kv.config stays lean
    const hadLegacyPartitionInConfig = DEDICATED_KV_KEYS.some((k) => k in savedCfg && kv[k] == null);
    if ((!kv.config && Object.keys(legacy).length) || didMigrateFont || hadLegacyPartitionInConfig) {
      persistAll();
    }
    return cache;
  }

  function mapLocalTrack(lt) {
    return {
      id: lt.id,
      source: 'local',
      title: lt.title || 'Без названия',
      artist: lt.artist || 'Локальный файл',
      album: lt.album || '',
      durationMs: lt.durationMs || 0,
      localPath: lt.path,
      coverPath: lt.coverPath || null,
      cover: null, // resolved via proxy asset URL when needed
      format: lt.format || '',
      sizeBytes: lt.sizeBytes || 0,
      addedAt: lt.addedAt || 0,
    };
  }

  function persistAll() {
    const cfgOnly = stripNonConfigKeys(cache);
    window.NexoryDesktop.dbSetKv('config', cfgOnly).catch(() => {});
    for (const key of DEDICATED_KV_KEYS) {
      window.NexoryDesktop.dbSetKv(key, cache[key]).catch(() => {});
    }
  }

  function get() {
    return cache;
  }

  function patch(part) {
    const next = { ...cache, ...part };
    if ('tabsPosition' in part && !('tabsPos' in part)) next.tabsPos = part.tabsPosition;
    if ('tabsPos' in part && !('tabsPosition' in part)) next.tabsPosition = part.tabsPos;
    if ('hotkeys' in part) {
      next.keybinds = { ...DEFAULT_KEYBINDS, ...part.hotkeys };
      delete next.keybinds.toggle;
    } else if ('keybinds' in part) {
      next.hotkeys = { ...DEFAULT_KEYBINDS, ...part.keybinds, toggle: part.keybinds?.playPause || next.hotkeys?.toggle || 'MediaPlayPause' };
    }
    if ('overlay' in part) {
      normalizeOverlay(next);
    }
    cache = next;

    for (const key of DEDICATED_KV_KEYS) {
      if (key in part) {
        window.NexoryDesktop.dbSetKv(key, cache[key]).catch(() => {});
      }
    }

    const cfgKeys = Object.keys(part).filter((k) => !DEDICATED_KV_KEYS.includes(k) && !TRANSIENT_KEYS.includes(k));
    if (cfgKeys.length) {
      window.NexoryDesktop.dbSetKv('config', stripNonConfigKeys(cache)).catch(() => {});
    }
    return cache;
  }

  function addRecent(track) {
    if (!track) return cache.recent || [];
    const k = `${track.source || 'yandex'}:${track.id}`;
    const entry = { ...track, playedAt: Date.now() };
    const next = [entry, ...(cache.recent || []).filter((x) => `${x.source || 'yandex'}:${x.id}` !== k)].slice(0, 60);
    patch({ recent: next });
    return next;
  }

  async function refreshLocalData() {
    const snap = await window.NexoryDesktop.dbSnapshot().catch(() => null);
    if (!snap) return cache;
    cache.localTracks = (snap.localTracks || []).map(mapLocalTrack);
    cache.localFolders = snap.localFolders || [];
    cache.cachedTracks = snap.cachedTracks || [];
    // Resolve local cover URLs through proxy
    const port = await window.NexoryDesktop.getProxyPort().catch(() => 0);
    if (port) {
      window.__nexoryProxyPort = port;
      for (const lt of cache.localTracks) {
        if (lt.coverPath) {
          lt.cover = `http://127.0.0.1:${port}/asset?path=${encodeURIComponent(lt.coverPath)}`;
        }
      }
    }
    return cache;
  }

  return {
    DEFAULT_CONFIG,
    DEFAULT_KEYBINDS,
    init,
    get,
    patch,
    addRecent,
    persistAll,
    refreshLocalData,
    mapLocalTrack,
  };
})();
window.NexoryStore = NexoryStore;

// ===== INDEPENDENT SOURCE ADAPTERS (YANDEX / VK / SOUNDCLOUD / DEEZER / LOCAL) =====
const NexoryApi = (() => {
  const YM = 'https://api.music.yandex.net';
  const VK_UA = 'KateMobileAndroid/56 lite-460 (Android 9; 9; SDK 28; HIGH)';
  const SC_V2 = 'https://api-v2.soundcloud.com';
  const DZ_API = 'https://api.deezer.com';
  const DZ_WEB = 'https://www.deezer.com';
  const SP_API = 'https://api.spotify.com/v1';
  const SP_ACCOUNTS = 'https://accounts.spotify.com/api/token';
  const WEB_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
  const req = (opts) => window.NexoryDesktop.httpRequest(opts);

  function cleanYm(raw) {
    return String(raw || '').trim().replace(/^OAuth\s+/i, '').trim();
  }

  function ymHeaders(oauth) {
    const h = {
      'X-Yandex-Music-Client': 'YandexMusicAndroid/24023621',
      Accept: 'application/json',
    };
    const clean = cleanYm(oauth);
    if (clean) h.Authorization = `OAuth ${clean}`;
    return h;
  }

  function ymCover(obj, size = '300x300') {
    let raw = obj?.coverUri || obj?.albums?.[0]?.coverUri || obj?.cover?.uri || obj?.cover?.itemsUri?.[0] || obj?.ogImage || '';
    raw = String(raw || '').trim();
    if (!raw) return null;
    raw = raw.replace('%%', size).replace('/500x500', `/${size}`).replace('/300x300', `/${size}`);
    if (raw.startsWith('//')) return 'https:' + raw;
    if (!/^https?:\/\//i.test(raw)) return 'https://' + raw;
    return raw.replace(/^http:\/\//i, 'https://');
  }

  function ymTrackFlags(t) {
    const disc = Array.isArray(t?.disclaimers) ? t.disclaimers : [];
    const explicit = Boolean(
      t?.contentWarning === 'explicit'
      || disc.some((d) => String(d).toLowerCase() === 'explicit')
    );
    const censored = Boolean(
      disc.some((d) => /^exclamationIcon:|^descriptionText:|censor|clean|modal|excl/i.test(String(d)))
      || /\b(clean|censored|edited|radio\s*edit)\b/i.test(String(t?.version || ''))
    );
    const unavailable = t?.available === false;
    return { explicit, censored, unavailable };
  }

  function md5Hex(str) {
    const cmn = (q, a, b, x, s, t) => {
      a = (((a + q) | 0) + ((x + t) | 0)) | 0;
      return (((a << s) | (a >>> (32 - s))) + b) | 0;
    };
    const ff = (a, b, c, d, x, s, t) => cmn((b & c) | (~b & d), a, b, x, s, t);
    const gg = (a, b, c, d, x, s, t) => cmn((b & d) | (c & ~d), a, b, x, s, t);
    const hh = (a, b, c, d, x, s, t) => cmn(b ^ c ^ d, a, b, x, s, t);
    const ii = (a, b, c, d, x, s, t) => cmn(c ^ (b | ~d), a, b, x, s, t);
    const bytes = new TextEncoder().encode(str);
    const n = bytes.length;
    const tail = new Uint8Array((((n + 8) >>> 6) + 1) << 6);
    tail.set(bytes);
    tail[n] = 0x80;
    const dv = new DataView(tail.buffer);
    dv.setUint32(tail.length - 8, n * 8, true);
    let a = 1732584193, b = -271733879, c = -1732584194, d = 271733878;
    for (let i = 0; i < tail.length; i += 64) {
      const k = [];
      for (let j = 0; j < 16; j++) k[j] = dv.getInt32(i + j * 4, true);
      const oa = a, ob = b, oc = c, od = d;
      a = ff(a,b,c,d,k[0],7,-680876936); d = ff(d,a,b,c,k[1],12,-389564586); c = ff(c,d,a,b,k[2],17,606105819); b = ff(b,c,d,a,k[3],22,-1044525330);
      a = ff(a,b,c,d,k[4],7,-176418897); d = ff(d,a,b,c,k[5],12,1200080426); c = ff(c,d,a,b,k[6],17,-1473231341); b = ff(b,c,d,a,k[7],22,-45705983);
      a = ff(a,b,c,d,k[8],7,1770035416); d = ff(d,a,b,c,k[9],12,-1958414417); c = ff(c,d,a,b,k[10],17,-42063); b = ff(b,c,d,a,k[11],22,-1990404162);
      a = ff(a,b,c,d,k[12],7,1804603682); d = ff(d,a,b,c,k[13],12,-40341101); c = ff(c,d,a,b,k[14],17,-1502002290); b = ff(b,c,d,a,k[15],22,1236535329);
      a = gg(a,b,c,d,k[1],5,-165796510); d = gg(d,a,b,c,k[6],9,-1069501632); c = gg(c,d,a,b,k[11],14,643717713); b = gg(b,c,d,a,k[0],20,-373897302);
      a = gg(a,b,c,d,k[5],5,-701558691); d = gg(d,a,b,c,k[10],9,38016083); c = gg(c,d,a,b,k[15],14,-660478335); b = gg(b,c,d,a,k[4],20,-405537848);
      a = gg(a,b,c,d,k[9],5,568446438); d = gg(d,a,b,c,k[14],9,-1019803690); c = gg(c,d,a,b,k[3],14,-187363961); b = gg(b,c,d,a,k[8],20,1163531501);
      a = gg(a,b,c,d,k[13],5,-1444681467); d = gg(d,a,b,c,k[2],9,-51403784); c = gg(c,d,a,b,k[7],14,1735328473); b = gg(b,c,d,a,k[12],20,-1926607734);
      a = hh(a,b,c,d,k[5],4,-378558); d = hh(d,a,b,c,k[8],11,-2022574463); c = hh(c,d,a,b,k[11],16,1839030562); b = hh(b,c,d,a,k[14],23,-35309556);
      a = hh(a,b,c,d,k[1],4,-1530992060); d = hh(d,a,b,c,k[4],11,1272893353); c = hh(c,d,a,b,k[7],16,-155497632); b = hh(b,c,d,a,k[10],23,-1094730640);
      a = hh(a,b,c,d,k[13],4,681279174); d = hh(d,a,b,c,k[0],11,-358537222); c = hh(c,d,a,b,k[3],16,-722521979); b = hh(b,c,d,a,k[6],23,76029189);
      a = hh(a,b,c,d,k[9],4,-640364487); d = hh(d,a,b,c,k[12],11,-421815835); c = hh(c,d,a,b,k[15],16,530742520); b = hh(b,c,d,a,k[2],23,-995338651);
      a = ii(a,b,c,d,k[0],6,-198630844); d = ii(d,a,b,c,k[7],10,1126891415); c = ii(c,d,a,b,k[14],15,-1416354905); b = ii(b,c,d,a,k[5],21,-57434055);
      a = ii(a,b,c,d,k[12],6,1700485571); d = ii(d,a,b,c,k[3],10,-1894986606); c = ii(c,d,a,b,k[10],15,-1051523); b = ii(b,c,d,a,k[1],21,-2054922799);
      a = ii(a,b,c,d,k[8],6,1873313359); d = ii(d,a,b,c,k[15],10,-30611744); c = ii(c,d,a,b,k[6],15,-1560198380); b = ii(b,c,d,a,k[13],21,1309151649);
      a = ii(a,b,c,d,k[4],6,-145523070); d = ii(d,a,b,c,k[11],10,-1120210379); c = ii(c,d,a,b,k[2],15,718787259); b = ii(b,c,d,a,k[9],21,-343485551);
      a = (a + oa) | 0; b = (b + ob) | 0; c = (c + oc) | 0; d = (d + od) | 0;
    }
    return [a, b, c, d].map((x) => {
      let s = '';
      for (let j = 0; j < 4; j++) s += ((x >>> (j * 8)) & 255).toString(16).padStart(2, '0');
      return s;
    }).join('');
  }

  async function postGateway(path, body) {
    const c = NexoryStore.get();
    const raw = String(c.gatewayUrl || '').trim().replace(/\/+$/, '');
    if (!raw) throw new Error('Gateway URL не указан в настройках');
    const bases = [raw];
    if (!/:\d+$/.test(raw)) bases.push(`${raw}:3950`);
    let lastErr = 'Gateway недоступен';
    for (const b of bases) {
      const headers = { 'Content-Type': 'application/json' };
      if (c.gatewaySecret) headers.Authorization = `Bearer ${c.gatewaySecret}`;
      const r = await req({
        url: `${b}/mobile/v1${path}`,
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        timeoutMs: 18000,
      });
      if (r.ok && r.json && r.json.ok !== false) return r.json;
      lastErr = r.json?.error || r.error || `HTTP ${r.status}`;
    }
    throw new Error(lastErr);
  }

  // ===== 1. YANDEX ADAPTER =====
  const yandex = {
    async validate(tok) {
      const oauth = cleanYm(tok);
      if (!oauth) throw new Error('Введи OAuth-токен Яндекса');
      const r = await req({ url: `${YM}/account/status`, headers: ymHeaders(oauth) });
      if (!r.ok || !r.json?.result?.account) throw new Error('Токен Яндекса недействителен');
      return r.json.result.account.displayName || r.json.result.account.login || 'Подключено';
    },

    async enrichCovers(oauth, tracks) {
      const miss = tracks.filter((t) => (!t.cover || !t.title || t.title === 'Трек' || t.artist === '—') && t.id).map((t) => t.id);
      if (!miss.length) return tracks;
      const map = {};
      for (let i = 0; i < miss.length; i += 100) {
        const chunk = miss.slice(i, i + 100);
        const r = await req({
          url: `${YM}/tracks`,
          method: 'POST',
          headers: { ...ymHeaders(oauth), 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ 'track-ids': chunk.join(',') }).toString(),
          timeoutMs: 20000,
        }).catch(() => null);
        for (const it of (r?.json?.result || [])) {
          const id = String(it.id || '').split(':')[0];
          if (id) map[id] = it;
        }
      }
      return tracks.map((t) => {
        const it = map[t.id];
        if (!it) return t;
        const fl = ymTrackFlags(it);
        return {
          ...t,
          title: (!t.title || t.title === 'Трек') ? (it.title || t.title) : t.title,
          artist: (!t.artist || t.artist === '—') ? ((it.artists || []).map((a) => a.name).join(', ') || t.artist) : t.artist,
          album: t.album || it.albums?.[0]?.title || '',
          cover: t.cover || ymCover(it),
          durationMs: t.durationMs || it.durationMs || 0,
          explicit: Boolean(t.explicit || fl.explicit),
          censored: Boolean(t.censored || fl.censored),
          unavailable: t.unavailable ?? fl.unavailable,
        };
      });
    },

    async search(q) {
      const oauth = cleanYm(NexoryStore.get().yandexToken);
      if (!oauth) throw new Error('Подключи Яндекс Музыку в Настройках → Интеграции');
      const r = await req({ url: `${YM}/search?${new URLSearchParams({ text: q, type: 'all', page: '0' })}`, headers: ymHeaders(oauth) });
      const res = r.json?.result || {};
      const tracks = (res.tracks?.results || []).map((t) => ({
        id: String(t.id),
        source: 'yandex',
        title: t.title || 'Без названия',
        artist: (t.artists || []).map((a) => a.name).join(', ') || '—',
        artistId: t.artists?.[0]?.id != null ? String(t.artists[0].id) : '',
        album: t.albums?.[0]?.title || '',
        albumId: t.albums?.[0]?.id != null ? String(t.albums[0].id) : '',
        cover: ymCover(t),
        durationMs: t.durationMs || 0,
        ...ymTrackFlags(t),
      }));
      const albums = (res.albums?.results || []).slice(0, 12).map((a) => ({
        id: String(a.id),
        source: 'yandex',
        title: a.title || 'Альбом',
        artist: (a.artists || []).map((x) => x.name).join(', ') || '—',
        artistId: a.artists?.[0]?.id != null ? String(a.artists[0].id) : '',
        year: a.year || '',
        cover: ymCover(a, '400x400'),
      }));
      const artists = (res.artists?.results || []).slice(0, 12).map((a) => ({
        id: String(a.id),
        source: 'yandex',
        name: a.name || 'Исполнитель',
        cover: ymCover(a, '400x400'),
        avatar: ymCover(a, '400x400'),
        followers: Number(a.likesCount || a.counts?.likes || 0),
        trackCount: Number(a.counts?.tracks || 0),
      }));
      const playlists = (res.playlists?.results || []).slice(0, 8).map((p) => ({
        id: String(p.kind ?? p.id ?? ''),
        kind: String(p.kind ?? p.id ?? ''),
        ownerUid: String(p.owner?.uid ?? p.uid ?? ''),
        source: 'yandex',
        title: p.title || 'Плейлист',
        artist: p.owner?.name || p.owner?.login || 'Яндекс Музыка',
        trackCount: Number(p.trackCount || 0),
        cover: ymCover(p),
      }));
      return { tracks, albums, artists, playlists };
    },

    async getPlaylistTracks(ownerUid, kind) {
      const oauth = cleanYm(NexoryStore.get().yandexToken);
      if (!oauth) throw new Error('Нужен токен Яндекса');
      const urls = [];
      if (ownerUid && kind) urls.push(`${YM}/users/${encodeURIComponent(ownerUid)}/playlists/${encodeURIComponent(kind)}?rich-tracks=true`);
      if (kind) urls.push(`${YM}/playlist/${encodeURIComponent(kind)}?rich-tracks=true`);
      for (const u of urls) {
        const r = await req({ url: u, headers: ymHeaders(oauth), timeoutMs: 20000 }).catch(() => null);
        const pl = r?.json?.result;
        if (pl?.tracks?.length) {
          let tracks = pl.tracks.map((row) => {
            const t = row.track || row;
            return {
              id: String(t.id || row.id).split(':')[0],
              source: 'yandex',
              title: t.title || 'Трек',
              artist: (t.artists || []).map((a) => a.name).join(', ') || '—',
              album: t.albums?.[0]?.title || '',
              cover: ymCover(t),
              durationMs: t.durationMs || 0,
              ...ymTrackFlags(t),
            };
          });
          tracks = await yandex.enrichCovers(oauth, tracks);
          return {
            title: pl.title || 'Плейлист',
            cover: ymCover(pl) || tracks.find((x) => x.cover)?.cover || null,
            tracks,
          };
        }
      }
      return { title: 'Плейлист', cover: null, tracks: [] };
    },

    async getAlbumTracks(albumId) {
      const oauth = cleanYm(NexoryStore.get().yandexToken);
      if (!oauth) throw new Error('Нужен токен Яндекса');
      const r = await req({ url: `${YM}/albums/${encodeURIComponent(albumId)}/with-tracks`, headers: ymHeaders(oauth) });
      const res = r.json?.result || {};
      return {
        title: res.title || 'Альбом',
        cover: ymCover(res),
        tracks: (res.volumes || []).flat().map((t) => ({
          id: String(t.id).split(':')[0],
          source: 'yandex',
          title: t.title || 'Трек',
          artist: (t.artists || []).map((a) => a.name).join(', ') || '—',
          album: res.title || '',
          cover: ymCover(t) || ymCover(res),
          durationMs: t.durationMs || 0,
          ...ymTrackFlags(t),
        })),
      };
    },

    async getArtistTracks(artistId, page = 0, pageSize = 40) {
      const oauth = cleanYm(NexoryStore.get().yandexToken);
      const r = await req({ url: `${YM}/artists/${encodeURIComponent(artistId)}/tracks?page=${page}&page-size=${pageSize}`, headers: ymHeaders(oauth) });
      return (r.json?.result?.tracks || []).map((t) => ({
        id: String(t.id).split(':')[0],
        source: 'yandex',
        title: t.title || 'Трек',
        artist: (t.artists || []).map((a) => a.name).join(', ') || '—',
        artistId: t.artists?.[0]?.id != null ? String(t.artists[0].id) : String(artistId),
        album: t.albums?.[0]?.title || '',
        albumId: t.albums?.[0]?.id != null ? String(t.albums[0].id) : '',
        cover: ymCover(t),
        durationMs: t.durationMs || 0,
        ...ymTrackFlags(t),
      }));
    },

    async getArtistInfo(artistId) {
      const oauth = cleanYm(NexoryStore.get().yandexToken);
      const r = await req({
        url: `${YM}/artists/${encodeURIComponent(artistId)}/brief-info`,
        headers: ymHeaders(oauth),
        timeoutMs: 16000,
      });
      const res = r.json?.result;
      if (!res?.artist) throw new Error('Исполнитель не найден в Яндекс Музыке');
      const art = res.artist;
      const mapTrack = (t) => ({
        id: String(t.id).split(':')[0],
        source: 'yandex',
        title: t.title || 'Трек',
        artist: (t.artists || []).map((a) => a.name).join(', ') || art.name || '—',
        artistId: t.artists?.[0]?.id != null ? String(t.artists[0].id) : String(art.id),
        album: t.albums?.[0]?.title || '',
        albumId: t.albums?.[0]?.id != null ? String(t.albums[0].id) : '',
        cover: ymCover(t, '300x300'),
        durationMs: t.durationMs || 0,
        ...ymTrackFlags(t),
      });
      const mapAlbum = (al) => ({
        id: String(al.id),
        source: 'yandex',
        title: al.title || 'Альбом',
        artist: (al.artists || []).map((a) => a.name).join(', ') || art.name || '—',
        year: al.year || '',
        releaseDate: al.releaseDate || (al.year ? String(al.year) : ''),
        type: al.type || 'album',
        trackCount: Number(al.trackCount || 0),
        cover: ymCover(al, '400x400'),
      });
      const popular = (res.popularTracks || []).map(mapTrack);
      const allAlbums = (res.albums || []).map(mapAlbum);
      const sortedByYear = [...allAlbums].sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0));
      const newReleases = (res.lastReleases || []).length
        ? res.lastReleases.map(mapAlbum)
        : (sortedByYear.length ? [sortedByYear[0]] : []);
      const newIds = new Set(newReleases.map((x) => x.id));
      const albums = allAlbums.filter((x) => !newIds.has(x.id));
      const feats = (res.alsoAlbums || []).map(mapAlbum);
      const related = (res.similarArtists || []).map((sa) => ({
        id: String(sa.id),
        source: 'yandex',
        name: sa.name || 'Исполнитель',
        avatar: ymCover(sa, '400x400'),
        cover: ymCover(sa, '400x400'),
        followers: Number(sa.likesCount || 0),
      }));
      return {
        id: String(art.id),
        source: 'yandex',
        name: art.name || 'Исполнитель',
        avatar: ymCover(art, '1000x1000') || popular.find((x) => x.cover)?.cover || null,
        verified: Boolean(art.verified || (res.stats?.lastMonthListeners || 0) > 100000),
        stats: {
          listeners: Number(res.stats?.lastMonthListeners || 0),
          followers: Number(art.likesCount || 0),
        },
        counts: {
          tracks: Number(art.counts?.tracks || popular.length),
          albums: Number(art.counts?.directAlbums || allAlbums.length),
        },
        description: art.description?.text || '',
        genres: Array.isArray(art.genres) ? art.genres : [],
        popular,
        newReleases,
        albums: albums.length ? albums : allAlbums,
        feats,
        related,
      };
    },

    async resolveDirectUrl(track) {
      const cfg = NexoryStore.get();
      const oauth = cleanYm(cfg.yandexToken);
      if (!oauth) throw new Error('Нужен токен Яндекса');
      const info = await req({ url: `${YM}/tracks/${encodeURIComponent(track.id)}/download-info`, headers: ymHeaders(oauth) });
      const rows = (info.json?.result || []).filter((r) => r.downloadInfoUrl);
      const mp3Rows = rows.filter((r) => String(r.codec).includes('mp3')).sort((a, b) => (b.bitrateInKbps || 0) - (a.bitrateInKbps || 0));
      const pool = mp3Rows.length ? mp3Rows : rows.sort((a, b) => (b.bitrateInKbps || 0) - (a.bitrateInKbps || 0));
      const q = cfg.audioQuality || 'high';
      let src = pool[0];
      if (q === 'low') src = pool[pool.length - 1] || pool[0];
      else if (q === 'medium') src = pool.find((r) => (r.bitrateInKbps || 0) <= 192) || pool[0];
      if (!src?.downloadInfoUrl) throw new Error('Поток Яндекса недоступен для аккаунта');
      const xml = await req({ url: src.downloadInfoUrl, headers: { Authorization: `OAuth ${oauth}`, Accept: 'application/xml' } });
      const host = (xml.text.match(/<host>([^<]+)<\/host>/) || [])[1];
      const p = (xml.text.match(/<path>([^<]+)<\/path>/) || [])[1];
      const ts = (xml.text.match(/<ts>([^<]+)<\/ts>/) || [])[1];
      const s = (xml.text.match(/<s>([^<]+)<\/s>/) || [])[1];
      if (!host || !p || !ts || !s) throw new Error('Не удалось разобрать XML потока Яндекса');
      const sign = md5Hex(`XGRlBW9FXlekgbPrRHuSiA${p.slice(1)}${s}`);
      return { url: `https://${host}/get-mp3/${sign}/${ts}${p}`, headers: {} };
    },

    _waveSession: {
      id: null,
      batchId: null,
      settingsSig: '',
      queueIds: [],
      seenOrder: [],
    },

    _rememberWaveId(id) {
      const clean = String(id || '').split(':')[0];
      if (!clean) return;
      const ws = yandex._waveSession;
      if (!ws.queueIds.includes(clean)) ws.queueIds.push(clean);
      if (ws.queueIds.length > 60) ws.queueIds = ws.queueIds.slice(-60);
      const idx = ws.seenOrder.indexOf(clean);
      if (idx >= 0) ws.seenOrder.splice(idx, 1);
      ws.seenOrder.push(clean);
      if (ws.seenOrder.length > 160) ws.seenOrder = ws.seenOrder.slice(-160);
    },

    async waveFeedback(type, trackId = null, totalPlayedSeconds = 0) {
      try {
        const ws = yandex._waveSession;
        if (!ws.id) return;
        const oauth = cleanYm(NexoryStore.get().yandexToken);
        if (!oauth) return;
        const payload = {
          event: {
            type,
            timestamp: new Date().toISOString(),
          },
          batchId: ws.batchId || undefined,
        };
        if (trackId) payload.event.trackId = String(trackId).split(':')[0];
        if (totalPlayedSeconds > 0) payload.event.totalPlayedSeconds = Number(totalPlayedSeconds.toFixed(1));
        await req({
          url: `${YM}/rotor/session/${encodeURIComponent(ws.id)}/feedback`,
          method: 'POST',
          headers: { ...ymHeaders(oauth), 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          timeoutMs: 6000,
        }).catch(() => null);
      } catch {}
    },

    async waveFetch(opts = {}) {
      const c = NexoryStore.get();
      const oauth = cleanYm(c.yandexToken);
      if (!oauth) throw new Error('Подключи Яндекс Музыку в настройках');
      const moodMap = {
        default: { mood: 'all', div: 'default' },
        chill: { mood: 'calm', div: 'default' },
        happy: { mood: 'fun', div: 'default' },
        sleep: { mood: 'calm', div: 'favorite' },
        hype: { mood: 'active', div: 'discover' },
        night: { mood: 'calm', div: 'discover' },
        sad: { mood: 'sad', div: 'default' },
        rage: { mood: 'active', div: 'popular' },
        focus: { mood: 'calm', div: 'default' },
        summer: { mood: 'fun', div: 'discover' },
        niche: { mood: 'all', div: 'discover' },
        iceberg: { mood: 'sad', div: 'discover' },
        unknown: { mood: 'all', div: 'discover' },
        workout: { mood: 'active', div: 'default' },
        study: { mood: 'calm', div: 'favorite' },
        winter: { mood: 'sad', div: 'favorite' },
      };
      const cfg = moodMap[c.waveMood] || moodMap.default;
      const div = c.waveDiversity && c.waveDiversity !== 'default' ? c.waveDiversity : cfg.div;
      const lang = c.waveLanguage || 'any';
      const sig = `${cfg.mood}|${div}|${lang}`;
      const ws = yandex._waveSession;
      const continueSession = Boolean(opts && opts.continueSession);
      const excludeSet = new Set([
        ...ws.seenOrder,
        ...((opts && Array.isArray(opts.excludeIds)) ? opts.excludeIds.map((x) => String(x || '').split(':')[0]) : []),
      ]);

      const mapSeq = (seq) => (seq || []).map((it) => it.track || it).filter((t) => t && t.id).map((t) => ({
        id: String(t.id).split(':')[0],
        source: 'yandex',
        title: t.title || 'Без названия',
        artist: (t.artists || []).map((a) => a.name).join(', ') || '—',
        album: t.albums?.[0]?.title || '',
        cover: ymCover(t),
        durationMs: t.durationMs || 0,
        ...ymTrackFlags(t),
      }));

      const createSession = async () => {
        const seeds = ['user:onyourwave'];
        if (cfg.mood !== 'all') seeds.push(`mood:${cfg.mood}`);
        if (lang === 'russian') seeds.push('language:russian');
        else if (lang === 'not-russian') seeds.push('language:not-russian');
        const body = {
          seeds,
          includeTracksInResponse: true,
          includeWaveModel: true,
          interactive: true,
          waveSettings: {
            moodEnergy: cfg.mood,
            diversity: div,
            language: lang,
          },
        };
        const r = await req({
          url: `${YM}/rotor/session/new`,
          method: 'POST',
          headers: { ...ymHeaders(oauth), 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const res = r.json?.result || {};
        ws.id = res.radioSessionId || res.sessionId || null;
        ws.batchId = res.batchId || null;
        ws.settingsSig = sig;
        ws.queueIds = [];
        return mapSeq(res.sequence);
      };

      const fetchNextFromSession = async () => {
        if (!ws.id) return [];
        const r = await req({
          url: `${YM}/rotor/session/${encodeURIComponent(ws.id)}/tracks`,
          method: 'POST',
          headers: { ...ymHeaders(oauth), 'Content-Type': 'application/json' },
          body: JSON.stringify({ queue: ws.queueIds.slice(-30) }),
          timeoutMs: 12000,
        }).catch(() => null);
        const res = r?.json?.result || {};
        if (res.batchId) ws.batchId = res.batchId;
        return mapSeq(res.sequence);
      };

      let rawTracks = [];
      if (continueSession && ws.id && ws.settingsSig === sig) {
        rawTracks = await fetchNextFromSession();
      }
      if (!rawTracks.length) {
        rawTracks = await createSession();
      }

      const collected = [];
      const localSeen = new Set();
      const acceptBatch = (batch) => {
        for (const t of batch) {
          if (!t?.id) continue;
          // Always inform Yandex queue about returned IDs so next batch advances
          if (!ws.queueIds.includes(t.id)) ws.queueIds.push(t.id);
          if (localSeen.has(t.id) || excludeSet.has(t.id)) continue;
          localSeen.add(t.id);
          collected.push(t);
        }
      };

      acceptBatch(rawTracks);

      // If Yandex returned mostly duplicates, pull up to 2 more batches from the same session
      for (let attempt = 0; attempt < 2 && collected.length < 4 && ws.id; attempt++) {
        const extra = await fetchNextFromSession();
        if (!extra.length) break;
        acceptBatch(extra);
      }

      // Final fallback: if everything was already seen (e.g. narrow mood), still return non-duplicate within batch
      const finalTracks = collected.length ? collected : rawTracks.filter((t, i, arr) => arr.findIndex((x) => x.id === t.id) === i);
      finalTracks.forEach((t) => yandex._rememberWaveId(t.id));
      return yandex.enrichCovers(oauth, finalTracks);
    },

    async fetchNewReleases() {
      const oauth = cleanYm(NexoryStore.get().yandexToken);
      if (!oauth) return [];
      try {
        for (const path of ['/landing3/new-releases', '/new-releases']) {
          const r = await req({ url: `${YM}${path}`, headers: ymHeaders(oauth), timeoutMs: 12000 }).catch(() => null);
          const res = r?.json?.result;
          if (!res) continue;
          const rawItems = res.newReleases || res.blocks?.[0]?.entities || res.albums || [];
          const mapped = [];
          for (const entry of rawItems) {
            const it = entry?.data?.album || entry?.data?.track || entry?.album || entry?.track || entry;
            if (!it || !it.id) continue;
            const isTrack = Boolean(it.durationMs || it.realId);
            mapped.push({
              id: String(it.id).split(':')[0],
              albumId: isTrack ? String(it.albums?.[0]?.id || '') : String(it.id),
              kind: isTrack ? 'track' : 'album',
              source: 'yandex',
              title: it.title || 'Релиз',
              artist: (it.artists || []).map((a) => a.name).join(', ') || '—',
              album: isTrack ? (it.albums?.[0]?.title || '') : (it.title || ''),
              cover: ymCover(it),
              durationMs: it.durationMs || 0,
              year: it.year || '',
            });
            if (mapped.length >= 20) break;
          }
          if (mapped.length) return mapped;
        }
      } catch {}
      return [];
    },

    async fetchCharts() {
      const oauth = cleanYm(NexoryStore.get().yandexToken);
      if (!oauth) return [];
      try {
        for (const path of ['/landing3/chart', '/chart']) {
          const r = await req({ url: `${YM}${path}`, headers: ymHeaders(oauth), timeoutMs: 12000 }).catch(() => null);
          const res = r?.json?.result;
          if (!res) continue;
          const list = res.chart?.tracks || res.tracks || res.blocks?.[0]?.entities || [];
          const tracks = [];
          for (let i = 0; i < list.length; i++) {
            const row = list[i];
            const t = row?.track || row?.data?.track || row;
            if (!t || !t.id) continue;
            tracks.push({
              id: String(t.id).split(':')[0],
              source: 'yandex',
              title: t.title || 'Трек',
              artist: (t.artists || []).map((a) => a.name).join(', ') || '—',
              album: t.albums?.[0]?.title || '',
              cover: ymCover(t),
              durationMs: t.durationMs || 0,
              ...ymTrackFlags(t),
              chartRank: Number(row?.chart?.position || row?.position || (tracks.length + 1)),
            });
            if (tracks.length >= 25) break;
          }
          if (tracks.length) return yandex.enrichCovers(oauth, tracks);
        }
      } catch {}
      return [];
    },

    async fetchWaveByTrack(track) {
      const oauth = cleanYm(NexoryStore.get().yandexToken);
      if (!oauth || !track?.id) return [];
      try {
        const cleanId = String(track.id).split(':')[0];
        const r = await req({
          url: `${YM}/rotor/session/new`,
          method: 'POST',
          headers: { ...ymHeaders(oauth), 'Content-Type': 'application/json' },
          body: JSON.stringify({
            seeds: [`track:${cleanId}`],
            includeTracksInResponse: true,
            includeWaveModel: true,
            interactive: true,
          }),
          timeoutMs: 14000,
        }).catch(() => null);
        let seq = r?.json?.result?.sequence || [];
        if (!seq.length) {
          const stRes = await req({
            url: `${YM}/rotor/station/track:${encodeURIComponent(cleanId)}/tracks`,
            headers: ymHeaders(oauth),
            timeoutMs: 12000,
          }).catch(() => null);
          seq = stRes?.json?.result?.sequence || [];
        }
        const tracks = seq.map((it) => it.track || it).filter((t) => t && t.id && String(t.id).split(':')[0] !== cleanId).map((t) => ({
          id: String(t.id).split(':')[0],
          source: 'yandex',
          title: t.title || 'Без названия',
          artist: (t.artists || []).map((a) => a.name).join(', ') || '—',
          album: t.albums?.[0]?.title || '',
          cover: ymCover(t),
          durationMs: t.durationMs || 0,
          ...ymTrackFlags(t),
        }));
        if (tracks.length) return yandex.enrichCovers(oauth, tracks);
      } catch {}
      return [];
    },
  };

  // ===== 2. VK ADAPTER =====
  const vk = {
    async validate(tok) {
      const t = String(tok || '').trim();
      if (!t) throw new Error('Введи Access Token VK');
      const r = await req({
        url: 'https://api.vk.com/method/users.get',
        method: 'POST',
        headers: { 'User-Agent': VK_UA, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ access_token: t, fields: 'photo_100', v: '5.131' }).toString(),
      });
      const u = r.json?.response?.[0];
      if (!u) throw new Error(r.json?.error?.error_msg || 'Токен VK недействителен');
      return `${u.first_name || ''} ${u.last_name || ''}`.trim() || 'Подключено';
    },

    async search(q) {
      const tok = NexoryStore.get().vkToken;
      if (!tok) throw new Error('Подключи VK Музыку в Настройках → Интеграции');
      const r = await req({
        url: 'https://api.vk.com/method/audio.search',
        method: 'POST',
        headers: { 'User-Agent': VK_UA, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ q, access_token: tok, count: '30', auto_complete: '1', v: '5.131' }).toString(),
      });
      const items = r.json?.response?.items || r.json?.response || [];
      const tracks = items.filter((t) => t.url).map((t) => ({
        id: `${t.owner_id || 0}_${t.id}`,
        source: 'vk',
        title: t.title || 'Без названия',
        artist: t.artist || '—',
        album: t.album?.title || '',
        url: t.url,
        cover: t.album?.thumb?.photo_300 || null,
        durationMs: (t.duration || 0) * 1000,
      }));
      return { tracks, albums: [], artists: [] };
    },

    async resolveDirectUrl(track) {
      if (track.url) return { url: track.url, headers: { 'User-Agent': VK_UA } };
      throw new Error('У трека VK отсутствует доступный поток');
    },
  };

  // ===== 3. SOUNDCLOUD ADAPTER (ZERO-CONFIG AUTO CLIENT_ID + API-V2 + HLS STREAMING) =====
  const soundcloud = {
    _cachedCid: '',
    _fallbackCids: ['KKzJxmw11tYpCs6T24P4uUYhqmjalG6M'],

    _art(raw) {
      const s = String(raw || '').trim();
      if (!s) return null;
      const hi = s.replace('-large.', '-t500x500.');
      const port = Number(window.__nexoryProxyPort || 0);
      if (port > 0 && /sndcdn\.com\//i.test(hi)) {
        return `http://127.0.0.1:${port}/img?u=${encodeURIComponent(hi)}`;
      }
      if (/sndcdn\.com\//i.test(hi)) {
        return `https://wsrv.nl/?url=${encodeURIComponent(hi)}&w=300&h=300&fit=cover&output=webp&q=68`;
      }
      return hi;
    },

    _mapTrack(t) {
      const rawArt = t.artwork_url || t.user?.avatar_url || '';
      return {
        id: String(t.id),
        source: 'soundcloud',
        title: t.title || 'Без названия',
        artist: t.user?.username || t.publisher_metadata?.artist || '—',
        artistId: t.user?.id != null ? String(t.user.id) : '',
        album: t.genre || '',
        cover: soundcloud._art(rawArt),
        durationMs: Number(t.duration || t.full_duration || 0),
        playCount: Number(t.playback_count || 0),
        scTranscoding: t.media?.transcodings || [],
        permalinkUrl: t.permalink_url || '',
      };
    },

    async _checkCid(cid) {
      if (!cid) return false;
      const r = await req({
        url: `${SC_V2}/search/tracks?q=a&limit=1&client_id=${encodeURIComponent(cid)}`,
        headers: { 'User-Agent': WEB_UA },
        timeoutMs: 8000,
      }).catch(() => null);
      return Boolean(r && r.ok);
    },

    async discoverClientId() {
      // Method 1 (works even when sndcdn.com JS assets are DPI-blocked!): extract clientId from m.soundcloud.com __NEXT_DATA__
      try {
        const sr = await req({
          url: 'https://m.soundcloud.com/search/sounds?q=music',
          headers: { 'User-Agent': WEB_UA },
          timeoutMs: 10000,
        });
        const permM = String(sr.text || '').match(/"permalink_url"\s*:\s*"(https:\/\/soundcloud\.com\/[^"]+)"/);
        if (permM && permM[1]) {
          const mobUrl = permM[1].replace('https://soundcloud.com', 'https://m.soundcloud.com');
          const tr = await req({ url: mobUrl, headers: { 'User-Agent': WEB_UA }, timeoutMs: 10000 });
          const cidM = String(tr.text || '').match(/"clientId"\s*:\s*"([a-zA-Z0-9]{20,40})"/)
            || String(tr.text || '').match(/client_id=([a-zA-Z0-9]{20,40})/);
          if (cidM && cidM[1] && await soundcloud._checkCid(cidM[1])) {
            soundcloud._cachedCid = cidM[1];
            return cidM[1];
          }
        }
      } catch {}

      // Method 2: validate known rotating SoundCloud mobile/web client IDs
      for (const cand of soundcloud._fallbackCids) {
        if (await soundcloud._checkCid(cand)) {
          soundcloud._cachedCid = cand;
          return cand;
        }
      }

      // Method 3: classic desktop soundcloud.com/discover JS bundle scan
      try {
        const page = await req({ url: 'https://soundcloud.com/discover', headers: { 'User-Agent': WEB_UA }, timeoutMs: 9000 });
        const scripts = (String(page.text || '').match(/https:\/\/a-v2\.sndcdn\.com\/assets\/[^"\s]+\.js/g) || []).slice(-6);
        for (const s of scripts.reverse()) {
          const js = await req({ url: s, headers: { 'User-Agent': WEB_UA }, timeoutMs: 8000 }).catch(() => null);
          const m = String(js?.text || '').match(/client_id\s*[:=]\s*["']([a-zA-Z0-9]{20,40})["']/);
          if (m && m[1] && await soundcloud._checkCid(m[1])) {
            soundcloud._cachedCid = m[1];
            return m[1];
          }
        }
      } catch {}

      throw new Error('Не удалось получить Client ID SoundCloud — проверь сеть или укажи прокси в настройках');
    },

    async ensureClientId(forceRefresh = false) {
      if (!forceRefresh) {
        const saved = String(NexoryStore.get().scClientId || '').trim();
        if (saved) return saved;
        if (soundcloud._cachedCid) return soundcloud._cachedCid;
      }
      const cid = await soundcloud.discoverClientId();
      soundcloud._cachedCid = cid;
      NexoryStore.patch({ scClientId: cid });
      return cid;
    },

    async validate(cid) {
      const id = String(cid || '').trim();
      if (!id) throw new Error('Введи Client ID SoundCloud');
      if (!(await soundcloud._checkCid(id))) throw new Error('Client ID SoundCloud недействителен');
      soundcloud._cachedCid = id;
      return 'SoundCloud OK';
    },

    async _apiGet(path, params = {}, retry = true) {
      const cid = await soundcloud.ensureClientId(false);
      const qs = new URLSearchParams({ ...params, client_id: cid }).toString();
      const r = await req({
        url: `${SC_V2}${path}${path.includes('?') ? '&' : '?'}${qs}`,
        headers: { 'User-Agent': WEB_UA },
        timeoutMs: 14000,
      });
      if ((r.status === 401 || r.status === 403) && retry) {
        const fresh = await soundcloud.ensureClientId(true);
        const qs2 = new URLSearchParams({ ...params, client_id: fresh }).toString();
        return req({
          url: `${SC_V2}${path}${path.includes('?') ? '&' : '?'}${qs2}`,
          headers: { 'User-Agent': WEB_UA },
          timeoutMs: 14000,
        });
      }
      return r;
    },

    async search(q) {
      const [trRes, usRes, alRes, plRes] = await Promise.allSettled([
        soundcloud._apiGet('/search/tracks', { q, limit: '25' }),
        soundcloud._apiGet('/search/users', { q, limit: '10' }),
        soundcloud._apiGet('/search/albums', { q, limit: '10' }),
        soundcloud._apiGet('/search/playlists_without_albums', { q, limit: '10' }),
      ]);
      const trCol = trRes.status === 'fulfilled' ? (trRes.value?.json?.collection || []) : [];
      const usCol = usRes.status === 'fulfilled' ? (usRes.value?.json?.collection || []) : [];
      const alCol = alRes.status === 'fulfilled' ? (alRes.value?.json?.collection || []) : [];
      const plCol = plRes.status === 'fulfilled' ? (plRes.value?.json?.collection || []) : [];

      const tracks = trCol.filter((t) => t && t.id).map((t) => soundcloud._mapTrack(t));
      const artists = usCol.filter((u) => u && u.id).map((u) => ({
        id: String(u.id),
        source: 'soundcloud',
        name: u.username || u.full_name || 'Исполнитель',
        avatar: soundcloud._art(u.avatar_url),
        cover: soundcloud._art(u.avatar_url),
        followers: Number(u.followers_count || 0),
        verified: Boolean(u.verified),
      }));
      const albums = alCol.filter((a) => a && a.id).map((a) => ({
        id: String(a.id),
        source: 'soundcloud',
        title: a.title || 'Альбом',
        artist: a.user?.username || '—',
        year: a.release_date ? String(a.release_date).slice(0, 4) : (a.created_at ? String(a.created_at).slice(0, 4) : ''),
        cover: soundcloud._art(a.artwork_url || a.tracks?.[0]?.artwork_url || a.user?.avatar_url),
        trackCount: Number(a.track_count || a.tracks?.length || 0),
      }));
      const playlists = plCol.filter((p) => p && p.id).map((p) => ({
        id: String(p.id),
        source: 'soundcloud',
        title: p.title || 'Плейлист',
        artist: p.user?.username || 'SoundCloud',
        trackCount: Number(p.track_count || p.tracks?.length || 0),
        cover: soundcloud._art(p.artwork_url || p.tracks?.[0]?.artwork_url || p.user?.avatar_url),
      }));
      return { tracks, albums, artists, playlists };
    },

    async getPlaylistTracks(playlistId) {
      const r = await soundcloud._apiGet(`/playlists/${encodeURIComponent(playlistId)}`, { representation: 'full' });
      const pl = r?.json;
      if (!pl) throw new Error('Плейлист SoundCloud не найден');
      const rawTracks = pl.tracks || [];
      const missingIds = rawTracks.filter((t) => !t.title && t.id).map((t) => t.id);
      const hydratedMap = new Map();
      for (let i = 0; i < missingIds.length; i += 40) {
        const chunk = missingIds.slice(i, i + 40);
        const hr = await soundcloud._apiGet('/tracks', { ids: chunk.join(',') }).catch(() => null);
        for (const it of (Array.isArray(hr?.json) ? hr.json : [])) hydratedMap.set(String(it.id), it);
      }
      const tracks = rawTracks.map((t) => hydratedMap.get(String(t.id)) || t).filter((t) => t && t.title).map((t) => soundcloud._mapTrack(t));
      return {
        title: pl.title || 'Плейлист SoundCloud',
        cover: soundcloud._art(pl.artwork_url) || tracks.find((x) => x.cover)?.cover || null,
        tracks,
      };
    },

    async getArtistInfo(userId) {
      const [uRes, topRes, alRes, relRes] = await Promise.allSettled([
        soundcloud._apiGet(`/users/${encodeURIComponent(userId)}`),
        soundcloud._apiGet(`/users/${encodeURIComponent(userId)}/toptracks`, { limit: '40' }),
        soundcloud._apiGet(`/users/${encodeURIComponent(userId)}/albums`, { limit: '20' }),
        soundcloud._apiGet(`/users/${encodeURIComponent(userId)}/relatedartists`, { limit: '14' }),
      ]);
      const u = uRes.status === 'fulfilled' ? uRes.value?.json : null;
      if (!u?.id) throw new Error('Исполнитель SoundCloud не найден');
      let popular = (topRes.status === 'fulfilled' ? (topRes.value?.json?.collection || []) : []).map((t) => soundcloud._mapTrack(t));
      if (!popular.length) {
        const trRes = await soundcloud._apiGet(`/users/${encodeURIComponent(userId)}/tracks`, { limit: '30' }).catch(() => null);
        popular = (trRes?.json?.collection || []).map((t) => soundcloud._mapTrack(t));
      }
      const allAlbums = (alRes.status === 'fulfilled' ? (alRes.value?.json?.collection || []) : []).map((a) => ({
        id: String(a.id),
        source: 'soundcloud',
        title: a.title || 'Альбом',
        artist: u.username || '—',
        year: a.release_date ? String(a.release_date).slice(0, 4) : (a.created_at ? String(a.created_at).slice(0, 4) : ''),
        cover: soundcloud._art(a.artwork_url || a.user?.avatar_url),
        trackCount: Number(a.track_count || 0),
      }));
      const related = (relRes.status === 'fulfilled' ? (relRes.value?.json?.collection || []) : []).map((ru) => ({
        id: String(ru.id),
        source: 'soundcloud',
        name: ru.username || 'Исполнитель',
        avatar: soundcloud._art(ru.avatar_url),
        cover: soundcloud._art(ru.avatar_url),
        followers: Number(ru.followers_count || 0),
      }));
      return {
        id: String(u.id),
        source: 'soundcloud',
        name: u.username || u.full_name || 'Исполнитель',
        avatar: soundcloud._art(u.avatar_url),
        verified: Boolean(u.verified),
        stats: { listeners: 0, followers: Number(u.followers_count || 0) },
        counts: { tracks: Number(u.track_count || popular.length), albums: allAlbums.length },
        description: u.description || '',
        genres: u.city ? [u.city, u.country_code].filter(Boolean) : [],
        popular,
        newReleases: allAlbums.length ? [allAlbums[0]] : [],
        albums: allAlbums.slice(1).length ? allAlbums.slice(1) : allAlbums,
        feats: [],
        related,
      };
    },

    async resolveDirectUrl(track) {
      const cid = await soundcloud.ensureClientId(false);
      let trans = track.scTranscoding || [];
      if (!trans.length) {
        const tr = await soundcloud._apiGet(`/tracks/${encodeURIComponent(track.id)}`);
        trans = tr?.json?.media?.transcodings || [];
      }
      // Prefer HLS first so playback goes through Rust /hls + /hls-seg (12KB fresh-TCP chunked proxy,
      // immune to 16KB CloudFront/SoundCloud ISP stalls), falling back to progressive if HLS absent.
      const hls = trans.find((x) => x.format?.protocol === 'hls' && !x.snipped && String(x.format?.mime_type || '').includes('mp4'))
        || trans.find((x) => x.format?.protocol === 'hls' && !x.snipped)
        || trans.find((x) => x.format?.protocol === 'hls');
      const prog = trans.find((x) => x.format?.protocol === 'progressive' && !x.snipped)
        || trans.find((x) => x.format?.protocol === 'progressive');
      const pick = hls || prog || trans[0];
      if (!pick?.url) throw new Error('Нет доступного аудиопотока SoundCloud для этого трека');
      const sep = pick.url.includes('?') ? '&' : '?';
      const sr = await req({
        url: `${pick.url}${sep}client_id=${encodeURIComponent(cid)}`,
        headers: { 'User-Agent': WEB_UA },
        timeoutMs: 12000,
      });
      if (sr.json?.url) {
        const isHls = pick.format?.protocol === 'hls' || /\.m3u8(\?|$)/i.test(sr.json.url);
        return { url: sr.json.url, headers: {}, isHls };
      }
      throw new Error('Не удалось получить ссылку потока SoundCloud');
    },
  };

  // ===== 4. DEEZER ADAPTER (1-CLICK DOTIFY ARL LOGIN + PUBLIC CATALOG + ARTIST/ALBUM/PLAYLIST) =====
  const deezer = {
    _session: { arl: '', apiToken: '', licenseToken: '', userId: 0, username: '', avatar: '' },

    _mapTrack(t, fallbackAlbum = '', fallbackCover = null) {
      const cover = t.album?.cover_big || t.album?.cover_medium || t.album?.cover_xl || fallbackCover || null;
      return {
        id: String(t.id),
        source: 'deezer',
        title: t.title || t.title_short || 'Без названия',
        artist: t.artist?.name || (Array.isArray(t.contributors) ? t.contributors.map((c) => c.name).join(', ') : '') || '—',
        artistId: t.artist?.id != null ? String(t.artist.id) : '',
        album: t.album?.title || fallbackAlbum || '',
        albumId: t.album?.id != null ? String(t.album.id) : '',
        cover,
        durationMs: Number(t.duration || 0) * 1000,
        previewUrl: t.preview || '',
      };
    },

    async validate(arl) {
      const clean = String(arl || '').trim();
      if (!clean) throw new Error('Введи ARL токен Deezer или войди через кнопку');
      const r = await req({
        url: `${DZ_WEB}/ajax/gw-light.php?method=deezer.getUserData&input=3&api_version=1.0&api_token=null`,
        method: 'GET',
        headers: {
          Cookie: `arl=${clean}`,
          'User-Agent': WEB_UA,
          'Accept-Language': 'en-US,en;q=0.9',
          Accept: 'application/json',
        },
        timeoutMs: 12000,
      });
      const res = r?.json?.results;
      const u = res?.USER;
      if (!u || !u.USER_ID || Number(u.USER_ID) === 0) {
        throw new Error('ARL токен Deezer недействителен или устарел');
      }
      const username = u.BLOG_NAME || u.FIRSTNAME || `Deezer #${u.USER_ID}`;
      const avatar = u.USER_PICTURE ? `https://e-cdns-images.dzcdn.net/images/user/${u.USER_PICTURE}/250x250-000000-80-0-0.jpg` : '';
      deezer._session = {
        arl: clean,
        apiToken: res.checkForm || '',
        licenseToken: u.OPTIONS?.license_token || '',
        userId: Number(u.USER_ID),
        username,
        avatar,
      };
      return { username, avatar, userId: Number(u.USER_ID) };
    },

    async search(q) {
      const enc = encodeURIComponent(q);
      const [trR, alR, arR, plR] = await Promise.allSettled([
        req({ url: `${DZ_API}/search/track?q=${enc}&limit=25`, headers: { 'User-Agent': WEB_UA }, timeoutMs: 12000 }),
        req({ url: `${DZ_API}/search/album?q=${enc}&limit=12`, headers: { 'User-Agent': WEB_UA }, timeoutMs: 12000 }),
        req({ url: `${DZ_API}/search/artist?q=${enc}&limit=12`, headers: { 'User-Agent': WEB_UA }, timeoutMs: 12000 }),
        req({ url: `${DZ_API}/search/playlist?q=${enc}&limit=10`, headers: { 'User-Agent': WEB_UA }, timeoutMs: 12000 }),
      ]);
      const tracks = (trR.status === 'fulfilled' ? (trR.value?.json?.data || []) : []).map((t) => deezer._mapTrack(t));
      const albums = (alR.status === 'fulfilled' ? (alR.value?.json?.data || []) : []).map((a) => ({
        id: String(a.id),
        source: 'deezer',
        title: a.title || 'Альбом',
        artist: a.artist?.name || '—',
        artistId: a.artist?.id != null ? String(a.artist.id) : '',
        year: '',
        trackCount: Number(a.nb_tracks || 0),
        cover: a.cover_big || a.cover_medium || null,
      }));
      const artists = (arR.status === 'fulfilled' ? (arR.value?.json?.data || []) : []).map((a) => ({
        id: String(a.id),
        source: 'deezer',
        name: a.name || 'Исполнитель',
        avatar: a.picture_big || a.picture_medium || null,
        cover: a.picture_big || a.picture_medium || null,
        followers: Number(a.nb_fan || 0),
      }));
      const playlists = (plR.status === 'fulfilled' ? (plR.value?.json?.data || []) : []).map((p) => ({
        id: String(p.id),
        source: 'deezer',
        title: p.title || 'Плейлист',
        artist: p.user?.name || 'Deezer',
        trackCount: Number(p.nb_tracks || 0),
        cover: p.picture_big || p.picture_medium || null,
      }));
      return { tracks, albums, artists, playlists };
    },

    async getAlbumTracks(albumId) {
      const r = await req({ url: `${DZ_API}/album/${encodeURIComponent(albumId)}`, headers: { 'User-Agent': WEB_UA }, timeoutMs: 12000 });
      const al = r?.json;
      if (!al?.id) throw new Error('Альбом Deezer не найден');
      const cov = al.cover_big || al.cover_medium || null;
      return {
        title: al.title || 'Альбом',
        cover: cov,
        tracks: (al.tracks?.data || []).map((t) => deezer._mapTrack(t, al.title, cov)),
      };
    },

    async getPlaylistTracks(playlistId) {
      const r = await req({ url: `${DZ_API}/playlist/${encodeURIComponent(playlistId)}`, headers: { 'User-Agent': WEB_UA }, timeoutMs: 15000 });
      const pl = r?.json;
      if (!pl?.id) throw new Error('Плейлист Deezer не найден');
      return {
        title: pl.title || 'Плейлист Deezer',
        cover: pl.picture_big || pl.picture_medium || null,
        tracks: (pl.tracks?.data || []).map((t) => deezer._mapTrack(t)),
      };
    },

    async getArtistInfo(artistId) {
      const id = encodeURIComponent(artistId);
      const [infoR, topR, albR, relR] = await Promise.allSettled([
        req({ url: `${DZ_API}/artist/${id}`, headers: { 'User-Agent': WEB_UA }, timeoutMs: 12000 }),
        req({ url: `${DZ_API}/artist/${id}/top?limit=50`, headers: { 'User-Agent': WEB_UA }, timeoutMs: 12000 }),
        req({ url: `${DZ_API}/artist/${id}/albums?limit=30`, headers: { 'User-Agent': WEB_UA }, timeoutMs: 12000 }),
        req({ url: `${DZ_API}/artist/${id}/related?limit=14`, headers: { 'User-Agent': WEB_UA }, timeoutMs: 12000 }),
      ]);
      const art = infoR.status === 'fulfilled' ? infoR.value?.json : null;
      if (!art?.id) throw new Error('Исполнитель Deezer не найден');
      const popular = (topR.status === 'fulfilled' ? (topR.value?.json?.data || []) : []).map((t) => deezer._mapTrack(t));
      const rawAlbums = (albR.status === 'fulfilled' ? (albR.value?.json?.data || []) : []).map((a) => ({
        id: String(a.id),
        source: 'deezer',
        title: a.title || 'Альбом',
        artist: art.name || '—',
        year: a.release_date ? String(a.release_date).slice(0, 4) : '',
        releaseDate: a.release_date || '',
        type: a.record_type || 'album',
        cover: a.cover_big || a.cover_medium || null,
      })).sort((a, b) => String(b.releaseDate || '').localeCompare(String(a.releaseDate || '')));
      const related = (relR.status === 'fulfilled' ? (relR.value?.json?.data || []) : []).map((ra) => ({
        id: String(ra.id),
        source: 'deezer',
        name: ra.name || 'Исполнитель',
        avatar: ra.picture_big || ra.picture_medium || null,
        cover: ra.picture_big || ra.picture_medium || null,
        followers: Number(ra.nb_fan || 0),
      }));
      return {
        id: String(art.id),
        source: 'deezer',
        name: art.name || 'Исполнитель',
        avatar: art.picture_xl || art.picture_big || art.picture_medium || null,
        verified: Number(art.nb_fan || 0) >= 10000,
        stats: { listeners: 0, followers: Number(art.nb_fan || 0) },
        counts: { tracks: popular.length, albums: Number(art.nb_album || rawAlbums.length) },
        description: '',
        genres: [],
        popular,
        newReleases: rawAlbums.length ? [rawAlbums[0]] : [],
        albums: rawAlbums.slice(1).length ? rawAlbums.slice(1) : rawAlbums,
        feats: [],
        related,
      };
    },

    async resolveDirectUrl(track) {
      let preview = track.previewUrl || '';
      if (!preview && track.id) {
        const r = await req({ url: `${DZ_API}/track/${encodeURIComponent(track.id)}`, headers: { 'User-Agent': WEB_UA }, timeoutMs: 10000 }).catch(() => null);
        preview = r?.json?.preview || '';
      }
      if (preview) {
        return { url: preview, headers: { 'User-Agent': WEB_UA }, isPreview: true };
      }
      throw new Error('Для этого трека Deezer недоступен открытый поток воспроизведения');
    },
  };

  // ===== 5. SPOTIFY ADAPTER (1:1 DOTIFY LOGIN + WEB API + FULL AUDIO BRIDGE) =====
  const spotify = {
    _refreshInFlight: null,
    _audioBridgeCache: new Map(),

    isConfigured() {
      const c = NexoryStore.get();
      return Boolean(
        String(c.spotifyAccessToken || '').trim()
        || String(c.spotifySpDc || '').trim()
        || (String(c.spotifyClientId || '').trim() && String(c.spotifyClientSecret || '').trim())
      );
    },

    _pickImage(images, preferLarge = true) {
      if (!Array.isArray(images) || !images.length) return null;
      const sorted = [...images].filter((x) => x?.url).sort((a, b) => Number(b.width || 0) - Number(a.width || 0));
      if (!sorted.length) return null;
      if (preferLarge) return sorted[0].url;
      return (sorted.find((x) => Number(x.width || 0) <= 360) || sorted[sorted.length - 1]).url;
    },

    _mapTrack(t, fallbackAlbum = '', fallbackCover = null) {
      if (!t || !t.id) return null;
      const cover = spotify._pickImage(t.album?.images, true) || fallbackCover || null;
      const artists = Array.isArray(t.artists) ? t.artists : [];
      return {
        id: String(t.id),
        source: 'spotify',
        title: t.name || 'Без названия',
        artist: artists.map((a) => a.name).filter(Boolean).join(', ') || '—',
        artistId: artists[0]?.id ? String(artists[0].id) : '',
        album: t.album?.name || fallbackAlbum || '',
        albumId: t.album?.id ? String(t.album.id) : '',
        cover,
        durationMs: Number(t.duration_ms || 0),
        explicit: Boolean(t.explicit),
        isrc: t.external_ids?.isrc || '',
        previewUrl: t.preview_url || '',
        popularity: Number(t.popularity || 0),
      };
    },

    async _fetchClientCredentialsToken(clientId, clientSecret) {
      const basic = btoa(`${clientId}:${clientSecret}`);
      const r = await req({
        url: SP_ACCOUNTS,
        method: 'POST',
        headers: {
          Authorization: `Basic ${basic}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': WEB_UA,
        },
        body: 'grant_type=client_credentials',
        timeoutMs: 12000,
      });
      if (!r.ok || !r.json?.access_token) {
        const msg = r.json?.error_description || r.json?.error || `HTTP ${r.status}`;
        throw new Error(`Spotify Client ID / Secret недействительны (${msg})`);
      }
      const exp = Date.now() + Math.max(300, Number(r.json.expires_in || 3600) - 60) * 1000;
      NexoryStore.patch({
        spotifyAccessToken: r.json.access_token,
        spotifyTokenExpiresAt: exp,
      });
      return r.json.access_token;
    },

    async ensureAccessToken(forceRefresh = false) {
      const c = NexoryStore.get();
      const now = Date.now();
      const curTok = String(c.spotifyAccessToken || '').trim();
      const curExp = Number(c.spotifyTokenExpiresAt || 0);
      if (!forceRefresh && curTok && (curExp === 0 || curExp > now + 45000)) {
        return curTok;
      }
      if (spotify._refreshInFlight) return spotify._refreshInFlight;

      spotify._refreshInFlight = (async () => {
        try {
          const cid = String(c.spotifyClientId || '').trim();
          const csec = String(c.spotifyClientSecret || '').trim();
          if (cid && csec) {
            return await spotify._fetchClientCredentialsToken(cid, csec);
          }
          if (String(c.spotifySpDc || '').trim() && typeof window.NexoryDesktop?.spotifyRefreshSession === 'function') {
            const sess = await window.NexoryDesktop.spotifyRefreshSession();
            if (sess?.accessToken) {
              NexoryStore.patch({
                spotifyAccessToken: sess.accessToken,
                spotifyTokenExpiresAt: Number(sess.expiresAt || (Date.now() + 3300000)),
                ...(sess.spDc ? { spotifySpDc: sess.spDc } : {}),
              });
              return sess.accessToken;
            }
          }
          if (curTok && !forceRefresh) return curTok;
          throw new Error('Подключи Spotify в Настройках → Интеграции (1 клик или Client ID:Secret)');
        } finally {
          spotify._refreshInFlight = null;
        }
      })();
      return spotify._refreshInFlight;
    },

    async _apiGet(path, params = {}, allowRetry = true) {
      const tok = await spotify.ensureAccessToken(false);
      const qs = new URLSearchParams();
      for (const [k, v] of Object.entries(params || {})) {
        if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
      }
      const sep = path.includes('?') ? '&' : '?';
      const url = path.startsWith('http')
        ? path
        : `${SP_API}${path}${qs.toString() ? sep + qs.toString() : ''}`;
      const r = await req({
        url,
        headers: {
          Authorization: `Bearer ${tok}`,
          Accept: 'application/json',
          'User-Agent': WEB_UA,
        },
        timeoutMs: 14000,
      });
      if (r.status === 401 && allowRetry) {
        await spotify.ensureAccessToken(true);
        return spotify._apiGet(path, params, false);
      }
      if (r.status === 429) {
        throw new Error('Spotify перегружен (429). Попробуй через пару секунд.');
      }
      if (!r.ok) {
        const msg = r.json?.error?.message || r.error || `HTTP ${r.status}`;
        throw new Error(`Spotify: ${msg}`);
      }
      return r.json;
    },

    async validate(rawInput = '') {
      const raw = String(rawInput || '').trim();
      const patch = {};

      if (raw) {
        // Mode 1: ClientID:ClientSecret (works from Russia WITHOUT VPN!)
        const pairM = raw.match(/^([a-f0-9]{32})\s*[:\s/|]+\s*([a-f0-9]{32})$/i);
        if (pairM) {
          patch.spotifyClientId = pairM[1];
          patch.spotifyClientSecret = pairM[2];
          patch.spotifySpDc = '';
          NexoryStore.patch(patch);
          await spotify._fetchClientCredentialsToken(pairM[1], pairM[2]);
        } else if (/^Bearer\s+/i.test(raw) || /^BQ[A-Za-z0-9_-]{40,}$/.test(raw)) {
          const cleanTok = raw.replace(/^Bearer\s+/i, '').trim();
          patch.spotifyAccessToken = cleanTok;
          patch.spotifyTokenExpiresAt = Date.now() + 3300000;
          NexoryStore.patch(patch);
        } else {
          // Mode 2: sp_dc cookie pasted manually
          const dc = raw.replace(/^sp_dc=/i, '').split(';')[0].trim();
          if (dc.length < 20) throw new Error('Вставь sp_dc cookie, Bearer-токен или пару ClientID:ClientSecret');
          patch.spotifySpDc = dc;
          NexoryStore.patch(patch);
          await spotify.ensureAccessToken(true);
        }
      }

      // Check user profile first (/v1/me works for user login tokens)
      try {
        const me = await spotify._apiGet('/me');
        if (me?.id) {
          const username = me.display_name || me.id || 'Spotify';
          const avatar = spotify._pickImage(me.images, false) || '';
          const product = me.product || 'free';
          NexoryStore.patch({ spotifyUser: username, spotifyAvatar: avatar, spotifyProduct: product });
          return { username, avatar, product, hasUserLibrary: true };
        }
      } catch {}

      // Fallback check for Client Credentials token (catalog access without user profile)
      const sr = await spotify._apiGet('/search', { q: 'a', type: 'track', limit: '1' });
      if (sr?.tracks) {
        const username = 'Spotify API';
        NexoryStore.patch({ spotifyUser: username, spotifyAvatar: '', spotifyProduct: 'catalog' });
        return { username, avatar: '', product: 'catalog', hasUserLibrary: false };
      }
      throw new Error('Сессия Spotify недействительна — войди через кнопку или проверь ключи');
    },

    async search(q) {
      if (!spotify.isConfigured()) {
        throw new Error('Подключи Spotify в Настройках → Интеграции (кнопка входа 1 клик или Client ID:Secret)');
      }
      const d = await spotify._apiGet('/search', {
        q,
        type: 'track,album,artist,playlist',
        limit: '20',
      });
      const tracks = (d?.tracks?.items || []).map((t) => spotify._mapTrack(t)).filter(Boolean);
      const albums = (d?.albums?.items || []).filter(Boolean).slice(0, 14).map((a) => ({
        id: String(a.id),
        source: 'spotify',
        title: a.name || 'Альбом',
        artist: (a.artists || []).map((x) => x.name).join(', ') || '—',
        artistId: a.artists?.[0]?.id ? String(a.artists[0].id) : '',
        year: a.release_date ? String(a.release_date).slice(0, 4) : '',
        trackCount: Number(a.total_tracks || 0),
        cover: spotify._pickImage(a.images, true),
      }));
      const artists = (d?.artists?.items || []).filter(Boolean).slice(0, 14).map((a) => ({
        id: String(a.id),
        source: 'spotify',
        name: a.name || 'Исполнитель',
        avatar: spotify._pickImage(a.images, true),
        cover: spotify._pickImage(a.images, true),
        followers: Number(a.followers?.total || 0),
      }));
      const playlists = (d?.playlists?.items || []).filter(Boolean).slice(0, 12).map((p) => ({
        id: String(p.id),
        source: 'spotify',
        title: p.name || 'Плейлист',
        artist: p.owner?.display_name || 'Spotify',
        trackCount: Number(p.tracks?.total || 0),
        cover: spotify._pickImage(p.images, true),
      }));
      return { tracks, albums, artists, playlists };
    },

    async getAlbumTracks(albumId) {
      const al = await spotify._apiGet(`/albums/${encodeURIComponent(albumId)}`);
      if (!al?.id) throw new Error('Альбом Spotify не найден');
      const cov = spotify._pickImage(al.images, true);
      const items = [...(al.tracks?.items || [])];
      let next = al.tracks?.next || null;
      for (let page = 0; page < 3 && next && items.length < 200; page++) {
        const extra = await spotify._apiGet(next).catch(() => null);
        if (!extra?.items?.length) break;
        items.push(...extra.items);
        next = extra.next || null;
      }
      const tracks = items.map((t) => spotify._mapTrack({ ...t, album: { id: al.id, name: al.name, images: al.images } }, al.name, cov)).filter(Boolean);
      return {
        title: al.name || 'Альбом Spotify',
        cover: cov,
        tracks,
      };
    },

    async getPlaylistTracks(playlistId) {
      const pl = await spotify._apiGet(`/playlists/${encodeURIComponent(playlistId)}`);
      if (!pl?.id) throw new Error('Плейлист Spotify не найден');
      const cov = spotify._pickImage(pl.images, true);
      const rows = [...(pl.tracks?.items || [])];
      let next = pl.tracks?.next || null;
      for (let page = 0; page < 3 && next && rows.length < 300; page++) {
        const extra = await spotify._apiGet(next).catch(() => null);
        if (!extra?.items?.length) break;
        rows.push(...extra.items);
        next = extra.next || null;
      }
      const tracks = rows.map((row) => spotify._mapTrack(row?.track)).filter(Boolean);
      return {
        title: pl.name || 'Плейлист Spotify',
        cover: cov || tracks.find((x) => x.cover)?.cover || null,
        tracks,
      };
    },

    async getArtistInfo(artistId) {
      const id = encodeURIComponent(artistId);
      const [infoR, topR, albR, relR] = await Promise.allSettled([
        spotify._apiGet(`/artists/${id}`),
        spotify._apiGet(`/artists/${id}/top-tracks`, { market: 'US' }),
        spotify._apiGet(`/artists/${id}/albums`, { include_groups: 'album,single', limit: '30', market: 'US' }),
        spotify._apiGet(`/artists/${id}/related-artists`),
      ]);
      const art = infoR.status === 'fulfilled' ? infoR.value : null;
      if (!art?.id) throw new Error('Исполнитель Spotify не найден');
      const popular = (topR.status === 'fulfilled' ? (topR.value?.tracks || []) : [])
        .map((t) => spotify._mapTrack(t)).filter(Boolean);
      const seenAlb = new Set();
      const rawAlbums = [];
      for (const a of (albR.status === 'fulfilled' ? (albR.value?.items || []) : [])) {
        if (!a?.id) continue;
        const dedupeKey = `${String(a.name || '').toLowerCase()}|${String(a.release_date || '').slice(0, 4)}`;
        if (seenAlb.has(dedupeKey)) continue;
        seenAlb.add(dedupeKey);
        rawAlbums.push({
          id: String(a.id),
          source: 'spotify',
          title: a.name || 'Альбом',
          artist: art.name || '—',
          year: a.release_date ? String(a.release_date).slice(0, 4) : '',
          releaseDate: a.release_date || '',
          type: a.album_type || 'album',
          cover: spotify._pickImage(a.images, true),
        });
      }
      rawAlbums.sort((a, b) => String(b.releaseDate || '').localeCompare(String(a.releaseDate || '')));
      const related = (relR.status === 'fulfilled' ? (relR.value?.artists || []) : []).slice(0, 14).map((ra) => ({
        id: String(ra.id),
        source: 'spotify',
        name: ra.name || 'Исполнитель',
        avatar: spotify._pickImage(ra.images, true),
        cover: spotify._pickImage(ra.images, true),
        followers: Number(ra.followers?.total || 0),
      }));
      return {
        id: String(art.id),
        source: 'spotify',
        name: art.name || 'Исполнитель',
        avatar: spotify._pickImage(art.images, true),
        verified: Number(art.followers?.total || 0) >= 10000 || Number(art.popularity || 0) >= 45,
        stats: { listeners: 0, followers: Number(art.followers?.total || 0) },
        counts: { tracks: popular.length, albums: rawAlbums.length },
        description: '',
        genres: Array.isArray(art.genres) ? art.genres.slice(0, 5) : [],
        popular,
        newReleases: rawAlbums.length ? [rawAlbums[0]] : [],
        albums: rawAlbums.slice(1).length ? rawAlbums.slice(1) : rawAlbums,
        feats: [],
        related,
      };
    },

    async getMyLibrary() {
      const [plR, lkR] = await Promise.allSettled([
        spotify._apiGet('/me/playlists', { limit: '50' }),
        spotify._apiGet('/me/tracks', { limit: '50' }),
      ]);
      const playlistsMeta = (plR.status === 'fulfilled' ? (plR.value?.items || []) : []).filter((p) => p?.id);
      const liked = (lkR.status === 'fulfilled' ? (lkR.value?.items || []) : [])
        .map((row) => spotify._mapTrack(row?.track)).filter(Boolean);
      if (plR.status === 'rejected' && lkR.status === 'rejected') {
        throw new Error('Для импорта личной медиатеки войди через кнопку «Войти через Spotify» (Client ID:Secret не даёт доступ к /me)');
      }
      const playlists = [];
      for (const meta of playlistsMeta.slice(0, 20)) {
        try {
          const full = await spotify.getPlaylistTracks(meta.id);
          if (full.tracks.length) {
            playlists.push({
              id: `sp_pl_${meta.id}`,
              name: full.title || meta.name || 'Плейлист Spotify',
              cover: full.cover || spotify._pickImage(meta.images, true),
              tracks: full.tracks,
            });
          }
        } catch {}
      }
      return { liked, playlists };
    },

    async resolveDirectUrl(track) {
      const key = `spotify:${track.id}`;
      const cached = spotify._audioBridgeCache.get(key);
      if (cached && cached.exp > Date.now()) {
        return resolveDirectUrl(cached.match);
      }

      const cfg = NexoryStore.get();
      const mainArtist = String(track.artist || '').split(/,|&|feat\.|ft\./i)[0].trim();
      const cleanTitle = cleanTrackSearchText(track.title || '');
      const query = `${mainArtist && mainArtist !== '—' ? mainArtist : ''} ${cleanTitle}`.trim();
      if (!query) {
        if (track.previewUrl) return { url: track.previewUrl, headers: { 'User-Agent': WEB_UA }, isPreview: true };
        throw new Error('Нет данных трека Spotify для воспроизведения');
      }

      const origLow = String(track.title || '').toLowerCase();
      const badWords = ['clean', 'censored', 'instrumental', 'karaoke', 'cover', 'sped up', 'speed up', 'slowed', 'nightcore', 'remix', '8d', 'bass boost', 'type beat', 'live', 'acoustic', 'snippet', 'teaser', 'reverb'];
      const activeBad = badWords.filter((w) => !origLow.includes(w));
      const normStr = (s) => String(s || '').toLowerCase().replace(/[^a-zа-яё0-9]+/gi, ' ').trim();
      const wantTitle = normStr(cleanTitle);
      const wantArtist = normStr(mainArtist);
      const wantDur = Number(track.durationMs || 0);
      const preferUncensored = Boolean(cfg.uncensoredFallback && track.explicit);

      const score = (cand) => {
        if (!cand || !cand.title) return -999;
        if (cand.unavailable) return -999;
        const ct = normStr(cand.title);
        const ca = normStr(cand.artist);
        const fullLow = `${cand.title} ${cand.artist}`.toLowerCase();
        let sc = 0;
        if (ct === wantTitle) sc += 62;
        else if (ct.includes(wantTitle) || wantTitle.includes(ct)) sc += 42;
        else {
          const toks = wantTitle.split(' ').filter((w) => w.length >= 2);
          const hits = toks.filter((w) => ct.includes(w)).length;
          sc += toks.length ? (hits / toks.length) * 34 : 0;
        }
        if (wantArtist) {
          if (ca.includes(wantArtist) || fullLow.includes(wantArtist)) sc += 32;
          else {
            const aToks = wantArtist.split(' ').filter((w) => w.length >= 2);
            const ahits = aToks.filter((w) => fullLow.includes(w)).length;
            sc += aToks.length ? (ahits / aToks.length) * 20 : 0;
          }
        }
        const cdur = Number(cand.durationMs || 0);
        if (wantDur > 20000 && cdur > 0) {
          const diff = Math.abs(cdur - wantDur) / 1000;
          if (diff <= 5) sc += 30;
          else if (diff <= 14) sc += 18;
          else if (diff <= 30) sc += 5;
          else if (diff > 55) sc -= 35;
        }
        if (cdur > 0 && cdur < 45000 && wantDur > 60000) sc -= 50;
        for (const bw of activeBad) {
          if (fullLow.includes(bw)) sc -= 38;
        }
        if (cand.source === 'yandex') {
          if (cand.censored && cfg.uncensoredFallback) sc -= 80;
          else sc += preferUncensored ? -4 : 18;
        } else if (cand.source === 'vk') {
          sc += 16;
        } else if (cand.source === 'soundcloud') {
          sc += 14;
        } else if (cand.source === 'deezer') {
          sc -= 18;
        }
        return sc;
      };

      const jobs = [];
      if (cfg.yandexToken) jobs.push(yandex.search(query).then((r) => r?.tracks || []));
      jobs.push(soundcloud.search(query).then((r) => r?.tracks || []));
      if (cfg.vkToken) jobs.push(vk.search(query).then((r) => r?.tracks || []));

      const settled = await Promise.allSettled(jobs);
      const ranked = [];
      for (const s of settled) {
        if (s.status === 'fulfilled' && Array.isArray(s.value)) {
          for (const cand of s.value.slice(0, 10)) {
            const sc = score(cand);
            if (sc >= 42) ranked.push({ cand, sc });
          }
        }
      }
      ranked.sort((a, b) => b.sc - a.sc);

      for (const item of ranked.slice(0, 4)) {
        try {
          const direct = await resolveDirectUrl(item.cand);
          if (direct?.url) {
            spotify._audioBridgeCache.set(key, { match: item.cand, exp: Date.now() + 20 * 60 * 1000 });
            if (spotify._audioBridgeCache.size > 250) spotify._audioBridgeCache.clear();
            return direct;
          }
        } catch {}
      }

      if (track.previewUrl) {
        return { url: track.previewUrl, headers: { 'User-Agent': WEB_UA }, isPreview: true };
      }
      const dz = await deezer.search(query).catch(() => null);
      if (dz?.tracks?.[0]) return deezer.resolveDirectUrl(dz.tracks[0]);
      throw new Error('Не удалось найти доступный аудиопоток для этого трека Spotify');
    },
  };

  // ===== UNIFIED SEARCH & STREAM RESOLUTION (127.0.0.1 CORS-SAFE PROXY) =====
  async function search(q, source) {
    const c = NexoryStore.get();
    if (source === 'local') {
      const ql = q.toLowerCase();
      const tracks = (c.localTracks || []).filter((t) =>
        `${t.title} ${t.artist} ${t.album}`.toLowerCase().includes(ql)
      );
      const albMap = new Map();
      const artMap = new Map();
      for (const t of tracks) {
        if (t.album) {
          const ak = t.album.toLowerCase();
          if (!albMap.has(ak)) albMap.set(ak, { id: t.album, source: 'local', title: t.album, artist: t.artist, cover: t.cover, tracks: [] });
          albMap.get(ak).tracks.push(t);
        }
        const firstArt = String(t.artist || '').split(',')[0].trim();
        if (firstArt && firstArt !== '—') {
          const rk = firstArt.toLowerCase();
          if (!artMap.has(rk)) artMap.set(rk, { id: firstArt, source: 'local', name: firstArt, cover: t.cover, tracks: [] });
          artMap.get(rk).tracks.push(t);
        }
      }
      const playlists = (c.playlists || []).filter((p) => String(p.name || '').toLowerCase().includes(ql)).map((p) => ({
        id: p.id,
        source: 'local',
        title: p.name,
        artist: `${(p.tracks || []).length} треков`,
        cover: p.cover || (p.tracks || []).find((t) => t.cover)?.cover || null,
        tracks: p.tracks || [],
      }));
      return {
        tracks,
        albums: Array.from(albMap.values()).slice(0, 8),
        artists: Array.from(artMap.values()).slice(0, 8),
        playlists,
      };
    }
    if (c.apiMode === 'gateway') {
      const d = await postGateway('/search', { q, source, tokens: { yandexToken: c.yandexToken, vkToken: c.vkToken, soundcloudClientId: c.scClientId } });
      return { tracks: d.tracks || [], albums: d.albums || [], artists: d.artists || [], playlists: d.playlists || [] };
    }
    try {
      if (source === 'all') {
        const jobs = [];
        if (c.yandexToken) jobs.push({ src: 'yandex', p: yandex.search(q) });
        if (spotify.isConfigured()) jobs.push({ src: 'spotify', p: spotify.search(q) });
        jobs.push({ src: 'soundcloud', p: soundcloud.search(q) });
        jobs.push({ src: 'deezer', p: deezer.search(q) });
        if (c.vkToken) jobs.push({ src: 'vk', p: vk.search(q).then((r) => ({ ...r, playlists: [] })) });
        jobs.push({ src: 'local', p: search(q, 'local') });

        const settled = await Promise.allSettled(jobs.map((j) => j.p));
        const buckets = settled.map((s) => (s.status === 'fulfilled' && s.value ? s.value : { tracks: [], albums: [], artists: [], playlists: [] }));

        const normKey = (a, b) => `${String(a || '').toLowerCase().replace(/[^a-zа-яё0-9]+/gi, '')}|${String(b || '').toLowerCase().replace(/[^a-zа-яё0-9]+/gi, '')}`;
        const interleaveUnique = (field, keyFn, limit) => {
          const seen = new Set();
          const out = [];
          const maxLen = Math.max(0, ...buckets.map((b) => (b[field] || []).length));
          for (let i = 0; i < maxLen && out.length < limit; i++) {
            for (const b of buckets) {
              const it = (b[field] || [])[i];
              if (!it) continue;
              const k = keyFn(it);
              if (k && seen.has(k)) continue;
              if (k) seen.add(k);
              out.push(it);
              if (out.length >= limit) break;
            }
          }
          return out;
        };

        return {
          tracks: interleaveUnique('tracks', (t) => normKey(t.artist?.split(',')[0], t.title), 45),
          artists: interleaveUnique('artists', (a) => normKey('', a.name), 16),
          albums: interleaveUnique('albums', (a) => normKey(a.artist, a.title), 16),
          playlists: interleaveUnique('playlists', (p) => normKey(p.source, p.title), 12),
        };
      }
      if (source === 'yandex') return await yandex.search(q);
      if (source === 'vk') return { ...(await vk.search(q)), playlists: [] };
      if (source === 'soundcloud') return await soundcloud.search(q);
      if (source === 'deezer') return await deezer.search(q);
      if (source === 'spotify') return await spotify.search(q);
    } catch (e) {
      if (c.apiMode === 'auto' && c.gatewayUrl) {
        const d = await postGateway('/search', { q, source, tokens: { yandexToken: c.yandexToken, vkToken: c.vkToken, soundcloudClientId: c.scClientId } });
        return { tracks: d.tracks || [], albums: d.albums || [], artists: d.artists || [], playlists: d.playlists || [] };
      }
      throw e;
    }
    return { tracks: [], albums: [], artists: [], playlists: [] };
  }

  async function fetchYmNewReleases() {
    return yandex.fetchNewReleases();
  }

  async function fetchYmCharts() {
    return yandex.fetchCharts();
  }

  async function fetchWaveByTrack(track) {
    if (!track) return [];
    const c = NexoryStore.get();
    if (track.source === 'yandex' && c.yandexToken) {
      const ym = await yandex.fetchWaveByTrack(track);
      if (ym.length) return ym;
    }
    // Fallback related search for VK / SoundCloud / Local or unauthenticated YM
    try {
      const query = track.artist && track.artist !== '—' ? track.artist.split(',')[0].trim() : track.title;
      if (!query) return [];
      const src = track.source === 'vk' || track.source === 'soundcloud' || track.source === 'local'
        ? track.source
        : (c.yandexToken ? 'yandex' : (c.vkToken ? 'vk' : (c.scClientId ? 'soundcloud' : 'local')));
      const res = await search(query, src);
      const seedId = `${track.source || ''}:${track.id ?? ''}`;
      return (res?.tracks || []).filter((t) => `${t.source || ''}:${t.id ?? ''}` !== seedId);
    } catch {
      return [];
    }
  }

  function parsePlaylistTextOrFile(text, ext = 'txt') {
    const cleanExt = String(ext || 'txt').toLowerCase().replace(/^\./, '');
    const content = String(text || '').replace(/^\uFEFF/, '').trim();
    if (!content) return { title: '', entries: [], directTracks: null };

    const parseLine = (raw) => {
      const s = String(raw || '').replace(/^\s*\d+[.)]\s*/, '').replace(/^[-•*]\s+/, '').trim();
      if (!s) return null;
      for (const sep of [' — ', ' – ', ' - ', '\t']) {
        const idx = s.indexOf(sep);
        if (idx > 0) {
          return { artist: s.slice(0, idx).trim(), title: s.slice(idx + sep.length).trim(), raw: s };
        }
      }
      return { artist: '', title: s, raw: s };
    };

    if (cleanExt === 'json' || content.startsWith('{') || content.startsWith('[')) {
      try {
        const parsed = JSON.parse(content);
        const list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.tracks) ? parsed.tracks : []);
        return {
          title: parsed.title || parsed.name || '',
          directTracks: list,
          entries: list.map((t) => ({ artist: t.artist || '', title: t.title || '', raw: `${t.artist || ''} - ${t.title || ''}` })),
        };
      } catch {}
    }

    if (cleanExt === 'm3u' || cleanExt === 'm3u8' || content.startsWith('#EXTM3U')) {
      const entries = [];
      let pendingInfo = '';
      let title = '';
      for (const rowRaw of content.split(/\r?\n/)) {
        const row = rowRaw.trim();
        if (!row) continue;
        if (row.startsWith('#PLAYLIST:')) title = row.slice(10).trim();
        else if (row.startsWith('#EXTINF:')) {
          const comma = row.indexOf(',');
          pendingInfo = comma >= 0 ? row.slice(comma + 1).trim() : '';
        } else if (!row.startsWith('#')) {
          const name = pendingInfo || row.split(/[\\/]/).pop().replace(/\.[^.]+$/, '').replace(/_/g, ' ');
          const parsed = parseLine(name);
          if (parsed) {
            if (/^[a-zA-Z]:[\\/]|^\//.test(row)) parsed.localPath = row;
            entries.push(parsed);
          }
          pendingInfo = '';
        }
      }
      return { title, entries, directTracks: null };
    }

    if (cleanExt === 'csv') {
      const lines = content.split(/\r?\n/).filter((l) => l.trim());
      if (!lines.length) return { title: '', entries: [], directTracks: null };
      const delim = lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
      const splitCsv = (line) => {
        const out = [];
        let cur = '';
        let inQ = false;
        for (let i = 0; i < line.length; i++) {
          const ch = line[i];
          if (ch === '"') {
            if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
            else inQ = !inQ;
          } else if (ch === delim && !inQ) {
            out.push(cur.trim());
            cur = '';
          } else {
            cur += ch;
          }
        }
        out.push(cur.trim());
        return out;
      };
      const hdr = splitCsv(lines[0]).map((x) => x.toLowerCase());
      let aIdx = hdr.findIndex((h) => /artist|исполнитель|author/.test(h));
      let tIdx = hdr.findIndex((h) => /title|track|name|название|трек/.test(h));
      const hasHdr = aIdx >= 0 || tIdx >= 0;
      if (aIdx < 0) aIdx = 0;
      if (tIdx < 0) tIdx = hdr.length > 1 ? 1 : 0;
      const entries = [];
      for (let i = hasHdr ? 1 : 0; i < lines.length; i++) {
        const cols = splitCsv(lines[i]);
        const artist = cols[aIdx] || '';
        const title = cols[tIdx] || '';
        if (artist || title) entries.push({ artist, title: title || artist, raw: artist && title ? `${artist} - ${title}` : (title || artist) });
      }
      return { title: '', entries, directTracks: null };
    }

    return {
      title: '',
      entries: content.split(/\r?\n/).map(parseLine).filter(Boolean),
      directTracks: null,
    };
  }

  async function resolveDirectUrl(track) {
    if (track.source === 'yandex') return yandex.resolveDirectUrl(track);
    if (track.source === 'vk') return vk.resolveDirectUrl(track);
    if (track.source === 'soundcloud') return soundcloud.resolveDirectUrl(track);
    if (track.source === 'deezer') return deezer.resolveDirectUrl(track);
    if (track.source === 'spotify') return spotify.resolveDirectUrl(track);
    throw new Error('Неизвестный источник трека');
  }

  // Unified rich Artist Page loader (Yandex / Spotify / Deezer / SoundCloud / Local fallback — NEVER silently fails!)
  async function getArtistInfo({ id = '', name = '', source = '' } = {}) {
    const cfg = NexoryStore.get();
    const src = source || (cfg.yandexToken ? 'yandex' : (spotify.isConfigured() ? 'spotify' : 'deezer'));
    const cleanId = String(id || '').trim();
    const isNumericId = /^\d+$/.test(cleanId);
    const isSpotifyId = /^[a-zA-Z0-9]{22}$/.test(cleanId);

    // 1. Direct by ID when known (wrapped in try/catch so errors fall through cleanly!)
    if (src === 'spotify' && isSpotifyId && spotify.isConfigured()) {
      try { return await spotify.getArtistInfo(cleanId); } catch {}
    }
    if (isNumericId) {
      try {
        if (src === 'yandex') return await yandex.getArtistInfo(cleanId);
        if (src === 'deezer') return await deezer.getArtistInfo(cleanId);
        if (src === 'soundcloud') return await soundcloud.getArtistInfo(cleanId);
      } catch {}
    }

    // 2. Resolve by name across best available source
    const cleanName = String(name || '').split(/,|feat\.|ft\.|&|·/i)[0].trim();
    if (cleanName) {
      const tryOrder = src === 'spotify'
        ? ['spotify', 'yandex', 'deezer', 'soundcloud']
        : (src === 'deezer'
          ? ['deezer', 'spotify', 'yandex', 'soundcloud']
          : (src === 'soundcloud' ? ['soundcloud', 'deezer', 'spotify', 'yandex'] : ['yandex', 'spotify', 'deezer', 'soundcloud']));
      for (const s of tryOrder) {
        if (s === 'yandex' && !cfg.yandexToken) continue;
        if (s === 'spotify' && !spotify.isConfigured()) continue;
        try {
          const sr = await search(cleanName, s);
          const best = (sr?.artists || []).find((a) => String(a.name || '').toLowerCase() === cleanName.toLowerCase()) || sr?.artists?.[0];
          if (best?.id) {
            if (s === 'spotify') return await spotify.getArtistInfo(best.id);
            if (s === 'yandex') return await yandex.getArtistInfo(best.id);
            if (s === 'deezer') return await deezer.getArtistInfo(best.id);
            if (s === 'soundcloud') return await soundcloud.getArtistInfo(best.id);
          }
        } catch {}
      }
    }

    // Local / cached tracks fallback so artist pages ALWAYS work even offline
    const pool = [...(cfg.localTracks || []), ...(cfg.likes || []), ...(cfg.recent || []), ...(cfg.playlists || []).flatMap((p) => p.tracks || [])];
    const ql = cleanName.toLowerCase();
    const seen = new Set();
    const tracks = [];
    for (const t of pool) {
      if (!t?.title) continue;
      if (ql && !String(t.artist || '').toLowerCase().includes(ql)) continue;
      const k = `${t.source || 'local'}:${t.id}`;
      if (seen.has(k)) continue;
      seen.add(k);
      tracks.push(t);
    }
    if (!tracks.length) throw new Error('Исполнитель не найден');
    return {
      id: id || cleanName,
      source: src || 'local',
      name: cleanName || name || 'Исполнитель',
      avatar: tracks.find((x) => x.cover)?.cover || null,
      verified: false,
      stats: { listeners: 0, followers: 0 },
      counts: { tracks: tracks.length, albums: 0 },
      description: '',
      genres: [],
      popular: tracks,
      newReleases: [],
      albums: [],
      feats: [],
      related: [],
    };
  }

  // ===== LYRICS SEARCH (find songs by a remembered lyric line in RU / EN) =====
  async function searchByLyrics(rawQ) {
    const q = String(rawQ || '').trim();
    if (!q) return { tracks: [], albums: [], artists: [], playlists: [] };
    const cfg = NexoryStore.get();
    const oauth = cleanYm(cfg.yandexToken);
    const ql = q.toLowerCase();

    const [ymRes, lrcRes, itunesRes] = await Promise.allSettled([
      req({
        url: `${YM}/search?${new URLSearchParams({ text: q, type: 'track', page: '0' })}`,
        headers: ymHeaders(oauth),
        timeoutMs: 10000,
      }),
      req({
        url: `https://lrclib.net/api/search?q=${encodeURIComponent(q)}`,
        headers: { 'User-Agent': WEB_UA },
        timeoutMs: 8000,
      }),
      req({
        url: `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&limit=10`,
        headers: { 'User-Agent': WEB_UA },
        timeoutMs: 8000,
      }),
    ]);

    const extractSnippet = (text) => {
      if (!text) return '';
      const lines = String(text).replace(/\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]/g, '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const words = ql.split(/\s+/).filter((w) => w.length >= 3);
      const hit = lines.find((l) => l.toLowerCase().includes(ql))
        || lines.find((l) => words.length && words.filter((w) => l.toLowerCase().includes(w)).length >= Math.min(2, words.length));
      return hit ? `«${hit.slice(0, 76)}»` : '';
    };

    const lrcSnippets = new Map();
    const lrcRows = lrcRes.status === 'fulfilled' && Array.isArray(lrcRes.value?.json) ? lrcRes.value.json : [];
    for (const r of lrcRows) {
      const k = `${String(r.artistName || '').toLowerCase()}|${String(r.trackName || '').toLowerCase()}`;
      const snip = extractSnippet(r.plainLyrics || r.syncedLyrics);
      if (snip && !lrcSnippets.has(k)) lrcSnippets.set(k, snip);
    }

    const tracks = [];
    const seen = new Set();
    const pushUnique = (t) => {
      if (!t?.title) return;
      const k = `${String(t.artist || '').split(',')[0].toLowerCase().trim()}|${String(t.title || '').toLowerCase().trim()}`;
      if (seen.has(k)) return;
      seen.add(k);
      if (!t.lyricSnippet) {
        const sn = lrcSnippets.get(k);
        if (sn) t.lyricSnippet = sn;
      }
      tracks.push(t);
    };

    const ymList = ymRes.status === 'fulfilled' ? (ymRes.value?.json?.result?.tracks?.results || []) : [];
    for (const t of ymList.slice(0, 18)) {
      const mapped = {
        id: String(t.id),
        source: 'yandex',
        title: t.title || 'Без названия',
        artist: (t.artists || []).map((a) => a.name).join(', ') || '—',
        artistId: t.artists?.[0]?.id != null ? String(t.artists[0].id) : '',
        album: t.albums?.[0]?.title || '',
        albumId: t.albums?.[0]?.id != null ? String(t.albums[0].id) : '',
        cover: ymCover(t),
        durationMs: t.durationMs || 0,
        lyricSnippet: `Совпадение по тексту: «${q.slice(0, 56)}»`,
        ...ymTrackFlags(t),
      };
      if (!oauth) mapped.unavailable = true;
      pushUnique(mapped);
    }

    const extraSeeds = [];
    for (const r of lrcRows.slice(0, 6)) {
      extraSeeds.push({ artist: r.artistName || '', title: r.trackName || '', snip: extractSnippet(r.plainLyrics || r.syncedLyrics) });
    }
    const itRows = itunesRes.status === 'fulfilled' ? (itunesRes.value?.json?.results || []) : [];
    for (const it of itRows.slice(0, 6)) {
      extraSeeds.push({ artist: it.artistName || '', title: it.trackName || '', snip: `Совпадение по тексту: «${q.slice(0, 56)}»` });
    }

    if (tracks.length < 12 && extraSeeds.length) {
      const lookups = await Promise.allSettled(
        extraSeeds.slice(0, 6).map(async (s) => {
          const sq = `${s.artist} ${s.title}`.trim();
          const sr = await (oauth ? yandex.search(sq) : soundcloud.search(sq)).catch(() => null);
          const best = sr?.tracks?.[0];
          if (best) return { ...best, lyricSnippet: s.snip || `Совпадение по тексту: «${q.slice(0, 56)}»` };
          const dz = await deezer.search(sq).catch(() => null);
          const db = dz?.tracks?.[0];
          return db ? { ...db, lyricSnippet: s.snip || `Совпадение по тексту: «${q.slice(0, 56)}»` } : null;
        })
      );
      for (const r of lookups) {
        if (r.status === 'fulfilled' && r.value) pushUnique(r.value);
      }
    }

    return { tracks, albums: [], artists: [], playlists: [] };
  }

  // ===== UNCENSORED / BANNED TRACK CROSS-PLATFORM RESOLVER =====
  const _uncensoredCache = new Map();

  function cleanTrackSearchText(raw) {
    return String(raw || '')
      .replace(/[\(\[]\s*(?:clean|censored|edited|radio\s*edit|explicit|prod\.?[^)\]]*|feat\.?[^)\]]*|ft\.?[^)\]]*)\s*[\)\]]/gi, ' ')
      .replace(/\s+(?:feat\.?|ft\.?|x)\s+.*$/i, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  async function findUncensoredAlternative(track, { force = false } = {}) {
    if (!track || !track.title) return null;
    const tKey = `${track.source || 'yandex'}:${track.id || track.title}`;
    const cfg = NexoryStore.get();

    if (!force && cfg.uncensoredOverrides?.[tKey]) {
      return cfg.uncensoredOverrides[tKey];
    }
    if (!force && _uncensoredCache.has(tKey)) {
      return _uncensoredCache.get(tKey);
    }

    const origTitle = String(track.title || '');
    const mainArtist = String(track.artist || '').split(/,|&|feat\.|ft\./i)[0].trim();
    const cleanTitle = cleanTrackSearchText(origTitle);
    const query = `${mainArtist && mainArtist !== '—' ? mainArtist : ''} ${cleanTitle}`.trim();
    if (!query) return null;

    const origLow = origTitle.toLowerCase();
    const badWords = ['clean', 'censored', 'instrumental', 'karaoke', 'cover', 'sped up', 'speed up', 'slowed', 'nightcore', 'remix', '8d', 'bass boost', 'type beat', 'live', 'acoustic', 'snippet', 'teaser', 'reverb'];
    const activeBad = badWords.filter((w) => !origLow.includes(w));
    const normStr = (s) => String(s || '').toLowerCase().replace(/[^a-zа-яё0-9]+/gi, ' ').trim();
    const wantTitle = normStr(cleanTitle);
    const wantArtist = normStr(mainArtist);
    const wantDur = Number(track.durationMs || 0);

    const scoreCandidate = (cand) => {
      if (!cand || !cand.title) return -999;
      if (cand.source === track.source && String(cand.id) === String(track.id)) return -999;
      const ct = normStr(cand.title);
      const ca = normStr(cand.artist);
      const fullLow = `${cand.title} ${cand.artist}`.toLowerCase();
      let score = 0;

      if (ct === wantTitle) score += 60;
      else if (ct.includes(wantTitle) || wantTitle.includes(ct)) score += 40;
      else {
        const wTokens = wantTitle.split(' ').filter((w) => w.length >= 2);
        const hits = wTokens.filter((w) => ct.includes(w)).length;
        score += wTokens.length ? (hits / wTokens.length) * 35 : 0;
      }

      if (wantArtist) {
        if (ca.includes(wantArtist) || fullLow.includes(wantArtist)) score += 32;
        else {
          const aToks = wantArtist.split(' ').filter((w) => w.length >= 2);
          const ahits = aToks.filter((w) => fullLow.includes(w)).length;
          score += aToks.length ? (ahits / aToks.length) * 20 : 0;
        }
      }

      const cdur = Number(cand.durationMs || 0);
      if (wantDur > 20000 && cdur > 0) {
        const diff = Math.abs(cdur - wantDur) / 1000;
        if (diff <= 6) score += 28;
        else if (diff <= 15) score += 16;
        else if (diff <= 35) score += 4;
        else if (diff > 60) score -= 35;
      }
      if (cdur > 0 && cdur < 45000 && wantDur > 60000) score -= 50;

      for (const bw of activeBad) {
        if (fullLow.includes(bw)) score -= 38;
      }

      if (cand.source === 'soundcloud') score += 14;
      else if (cand.source === 'vk') score += 16;
      else if (cand.source === 'deezer') score -= 12;

      return score;
    };

    const withTimeout = (p, ms = 2600) => Promise.race([
      p.catch(() => []),
      new Promise((resolve) => setTimeout(() => resolve([]), ms)),
    ]);

    const jobs = [];
    if (track.source !== 'vk' && cfg.vkToken) jobs.push(withTimeout(vk.search(query).then((r) => r?.tracks || []), 2400));
    if (track.source !== 'soundcloud') jobs.push(withTimeout(soundcloud.search(query).then((r) => r?.tracks || []), 2600));
    if (track.source !== 'deezer') jobs.push(withTimeout(deezer.search(query).then((r) => r?.tracks || []), 2400));
    if (track.source !== 'yandex' && cfg.yandexToken) jobs.push(withTimeout(yandex.search(query).then((r) => r?.tracks || []), 2400));

    // Fast path: race for an early high-confidence match (>= 78 score) while capping total wait at 2.6s
    let earlyBest = null;
    const candidates = [];
    await new Promise((resolve) => {
      if (!jobs.length) return resolve();
      let remaining = jobs.length;
      let done = false;
      const finish = () => { if (!done) { done = true; resolve(); } };
      const capTimer = setTimeout(finish, 2700);
      for (const j of jobs) {
        j.then((list) => {
          if (Array.isArray(list)) {
            for (const c of list.slice(0, 10)) {
              candidates.push(c);
              if (!earlyBest && scoreCandidate(c) >= 78) {
                earlyBest = c;
                clearTimeout(capTimer);
                finish();
              }
            }
          }
        }).finally(() => {
          remaining -= 1;
          if (remaining <= 0) {
            clearTimeout(capTimer);
            finish();
          }
        });
      }
    });

    let best = earlyBest;
    let bestScore = earlyBest ? scoreCandidate(earlyBest) : 36;
    for (const cand of candidates) {
      const sc = scoreCandidate(cand);
      if (sc > bestScore) {
        bestScore = sc;
        best = cand;
      }
    }

    if (best) {
      _uncensoredCache.set(tKey, best);
      if (_uncensoredCache.size > 200) _uncensoredCache.clear();
    }
    return best;
  }

  const _playableUrlCache = new Map();

  // Returns CORS-safe 127.0.0.1 URL for <audio crossorigin="anonymous"> + WebAudio FX!
  async function resolvePlayableUrl(track) {
    if (!track) throw new Error('Трек не выбран');
    // 1. Local audio file -> direct 127.0.0.1 Range file server (works 100% offline!)
    if (track.source === 'local' && track.localPath) {
      return window.NexoryDesktop.getFileUrl(track.localPath);
    }
    const cfg = NexoryStore.get();
    const tKey = `${track.source || 'yandex'}:${track.id}`;
    const cacheKey = `${tKey}|u:${cfg.uncensoredFallback ? 1 : 0}|q:${cfg.audioQuality || 'high'}`;
    if (!track._skipFallback) {
      const hit = _playableUrlCache.get(cacheKey);
      if (hit && Date.now() - hit.ts < 8 * 60 * 1000) {
        if (hit.uncensoredSource) {
          track._uncensoredSource = hit.uncensoredSource;
          track._uncensoredAlt = hit.uncensoredAlt;
        }
        return hit.url;
      }
    }

    // 2. User's saved per-track uncensored override
    if (!track._skipFallback && cfg.uncensoredOverrides?.[tKey]) {
      const ov = cfg.uncensoredOverrides[tKey];
      try {
        const res = await resolvePlayableUrl({ ...ov, _skipFallback: true });
        track._uncensoredSource = ov.source;
        track._uncensoredAlt = ov;
        window.dispatchEvent(new CustomEvent('nexory-uncensored-switch', { detail: { track, alt: ov, reason: 'override' } }));
        return res;
      } catch {}
    }

    // 3. Cached offline file -> instant 127.0.0.1 playback!
    const cached = (cfg.cachedTracks || []).find((x) => x.trackKey === tKey);
    if (cached?.filePath) {
      return window.NexoryDesktop.getFileUrl(cached.filePath);
    }

    // 4. Uncensored Mode (pre-emptive check for banned / censored / Explicit Yandex tracks)
    const uncensoredOn = Boolean(cfg.uncensoredFallback);
    const shouldPreempt = !track._skipFallback && uncensoredOn && (
      Boolean(track.unavailable)
      || Boolean(track.censored)
      || (track.source === 'yandex' && cfg.uncensoredReplaceExplicit !== false && Boolean(track.explicit))
    );
    if (shouldPreempt) {
      const alt = await findUncensoredAlternative(track).catch(() => null);
      if (alt) {
        try {
          const res = await resolvePlayableUrl({ ...alt, _skipFallback: true });
          track._uncensoredSource = alt.source;
          track._uncensoredAlt = alt;
          window.dispatchEvent(new CustomEvent('nexory-uncensored-switch', { detail: { track, alt, reason: track.unavailable ? 'banned' : 'censored' } }));
          return res;
        } catch {}
      }
    }

    // 5. Remote stream -> HLS goes through our 12KB-chunked Rust HLS proxy, progressive through Rust AudioProxy!
    let direct;
    try {
      direct = await resolveDirectUrl(track);
      delete track._uncensoredSource;
      delete track._uncensoredAlt;
    } catch (err) {
      if (!track._skipFallback && (uncensoredOn || track.unavailable)) {
        const alt = await findUncensoredAlternative(track).catch(() => null);
        if (alt) {
          const res = await resolvePlayableUrl({ ...alt, _skipFallback: true });
          track._uncensoredSource = alt.source;
          track._uncensoredAlt = alt;
          window.dispatchEvent(new CustomEvent('nexory-uncensored-switch', { detail: { track, alt, reason: 'unavailable' } }));
          return res;
        }
      }
      throw err;
    }

    const { url, headers, isHls } = direct;
    let finalUrl = url;
    if (isHls) {
      if (window.NexoryDesktop.isNative() && typeof window.NexoryDesktop.registerHlsUrl === 'function') {
        const streamId = `hls_${tKey}_${Date.now()}`;
        const localM3u = await window.NexoryDesktop.registerHlsUrl(streamId, url, headers || {});
        finalUrl = `hls::${localM3u}`;
      } else {
        finalUrl = `hls::${url}`;
      }
    } else if (window.NexoryDesktop.isNative()) {
      const streamId = `${tKey}_${Date.now()}`;
      finalUrl = await window.NexoryDesktop.registerStreamUrl(streamId, url, headers || {});
    }
    if (!track._skipFallback) {
      if (_playableUrlCache.size > 100) _playableUrlCache.clear();
      _playableUrlCache.set(cacheKey, {
        url: finalUrl,
        ts: Date.now(),
        uncensoredSource: track._uncensoredSource || null,
        uncensoredAlt: track._uncensoredAlt || null,
      });
    }
    return finalUrl;
  }

  async function importPlaylist(rawInput) {
    const rawStr = String(rawInput || '').trim();
    const urlMatch = rawStr.match(/https?:\/\/[^\s<>"']+/i);
    let cleanUrl = urlMatch ? urlMatch[0].replace(/[),.;]+$/, '') : rawStr;
    if (!/^https?:\/\//i.test(cleanUrl) && /(?:music\.yandex\.|vk\.com\/|music\.vk\.com\/|deezer\.com\/|soundcloud\.com\/|ya\.cc\/|open\.spotify\.com\/|spotify\.link\/|youtube\.com\/|music\.youtube\.com\/|youtu\.be\/)/i.test(cleanUrl)) {
      cleanUrl = `https://${cleanUrl}`;
    }

    // Resolve short links (ya.cc, clck.ru, on.soundcloud.com, dzr.page.link, spotify.link)
    if (/^https?:\/\/(?:ya\.cc|clck\.ru|on\.soundcloud\.com|dzr\.page\.link|spotify\.link)\//i.test(cleanUrl)) {
      const red = await req({ url: cleanUrl, headers: { 'User-Agent': WEB_UA }, timeoutMs: 12000 }).catch(() => null);
      if (red?.url && /^https?:\/\//i.test(red.url)) cleanUrl = red.url;
    }

    const c = NexoryStore.get();
    if (/yandex\./i.test(cleanUrl)) {
      const oauth = cleanYm(c.yandexToken);
      const albumM = cleanUrl.match(/\/album\/(\d+)/i);
      if (albumM) {
        const res = await yandex.getAlbumTracks(albumM[1]);
        if (res.tracks.length) return { id: `pl_${Date.now()}`, name: res.title, cover: res.cover, tracks: res.tracks };
      }
      const mIframe = cleanUrl.match(/\/iframe\/playlist\/([^/?#]+)\/([^/?#]+)/i);
      const mFull = cleanUrl.match(/\/users\/([^/?#]+)\/playlists\/([^/?#]+)/i);
      const mShort = cleanUrl.match(/\/playlists\/([^/?#]+)/i);
      const kind = mIframe ? decodeURIComponent(mIframe[2])
        : (mFull ? decodeURIComponent(mFull[2]) : (mShort ? decodeURIComponent(mShort[1]) : null));
      let owner = mIframe ? decodeURIComponent(mIframe[1]) : (mFull ? decodeURIComponent(mFull[1]) : null);
      if (!owner && kind && !kind.includes('.') && oauth) {
        const acc = await req({ url: `${YM}/account/status`, headers: ymHeaders(oauth) }).catch(() => null);
        owner = String(acc?.json?.result?.account?.uid || '');
      }
      if (kind) {
        const urls = [];
        if (kind.includes('.') || !owner) {
          urls.push(`${YM}/playlist/${encodeURIComponent(kind)}?rich-tracks=true`);
          urls.push(`${YM}/playlist/${encodeURIComponent(kind)}`);
        }
        if (owner) {
          urls.push(`${YM}/users/${encodeURIComponent(owner)}/playlists/${encodeURIComponent(kind)}?rich-tracks=true`);
          urls.push(`${YM}/users/${encodeURIComponent(owner)}/playlists/${encodeURIComponent(kind)}`);
        }

        for (const u of urls) {
          const r = await req({ url: u, headers: ymHeaders(oauth), timeoutMs: 25000 }).catch(() => null);
          const pl = r?.json?.result;
          if (pl?.tracks?.length) {
            let tracks = pl.tracks.map((row) => {
              const t = row.track || row;
              const rawId = t.id || row.id || '';
              return {
                id: String(rawId).split(':')[0],
                source: 'yandex',
                title: t.title || '',
                artist: (t.artists || []).map((a) => a.name).join(', ') || '—',
                artistId: t.artists?.[0]?.id != null ? String(t.artists[0].id) : '',
                album: t.albums?.[0]?.title || '',
                cover: ymCover(t),
                durationMs: t.durationMs || 0,
                ...ymTrackFlags(t),
              };
            }).filter((x) => x.id);
            // Hydrate missing metadata / covers (handles Yandex Desktop playlists >150 tracks with stub rows!)
            tracks = await yandex.enrichCovers(oauth, tracks);
            tracks = tracks.map((t) => ({ ...t, title: t.title || 'Трек' }));
            return {
              id: `pl_${Date.now()}`,
              name: pl.title || 'Плейлист Яндекса',
              cover: ymCover(pl, '400x400') || tracks.find((x) => x.cover)?.cover || null,
              tracks,
            };
          }
        }
      }
      throw new Error('Плейлист Яндекса не найден или скрыт настройками приватности (открой доступ по ссылке в Яндекс Музыке)');
    }

    // Helper: match imported [artist, title] entries to playable tracks (Yandex -> SoundCloud -> Deezer)
    const matchImportedEntries = async (entries) => {
      const matched = [];
      const hasYm = Boolean(cleanYm(c.yandexToken));
      const matchOne = async (entry) => {
        const q = `${entry.artist || ''} ${entry.title || ''}`.trim();
        if (!q) return null;
        if (hasYm) {
          const ym = await yandex.search(q).catch(() => null);
          if (ym?.tracks?.[0]) return ym.tracks[0];
        }
        const sc = await soundcloud.search(q).catch(() => null);
        if (sc?.tracks?.[0]) return sc.tracks[0];
        const dz = await deezer.search(q).catch(() => null);
        if (dz?.tracks?.[0]) return dz.tracks[0];
        return null;
      };
      const slice = entries.slice(0, 80);
      for (let i = 0; i < slice.length; i += 4) {
        const batch = slice.slice(i, i + 4);
        const res = await Promise.allSettled(batch.map(matchOne));
        for (const r of res) {
          if (r.status === 'fulfilled' && r.value) matched.push(r.value);
        }
      }
      return matched;
    };

    // YouTube & YouTube Music playlist link (native InnerTube WEB_REMIX — no API key needed!)
    const ytListM = cleanUrl.match(/(?:music\.youtube\.com|youtube\.com|youtu\.be)\/.*[?&]list=([a-zA-Z0-9_-]+)/i);
    if (ytListM) {
      const listId = ytListM[1];
      const browseId = listId.startsWith('VL') ? listId : `VL${listId}`;
      const r = await req({
        url: 'https://music.youtube.com/youtubei/v1/browse',
        method: 'POST',
        headers: { 'User-Agent': WEB_UA, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          context: { client: { clientName: 'WEB_REMIX', clientVersion: '1.20241120.01.00', hl: 'en', gl: 'US' } },
          browseId,
        }),
        timeoutMs: 18000,
      });
      const yd = r?.json;
      if (!yd) throw new Error('Не удалось загрузить плейлист YouTube Music');
      let plTitle = 'Плейлист YouTube Music';
      const rawItems = [];
      const walkYt = (obj) => {
        if (!obj || typeof obj !== 'object') return;
        if (obj.musicResponsiveHeaderRenderer?.title?.runs) {
          plTitle = obj.musicResponsiveHeaderRenderer.title.runs.map((x) => x.text).join('') || plTitle;
        } else if (obj.musicDetailHeaderRenderer?.title?.runs) {
          plTitle = obj.musicDetailHeaderRenderer.title.runs.map((x) => x.text).join('') || plTitle;
        }
        if (obj.musicResponsiveListItemRenderer) {
          const cols = obj.musicResponsiveListItemRenderer.flexColumns || [];
          const txts = cols.map((col) => (col?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || []).map((x) => x.text).join('').trim());
          const title = txts[0] || '';
          const artist = (txts[1] || '').split('•')[0].trim();
          if (title) rawItems.push({ title, artist });
        }
        if (Array.isArray(obj)) obj.forEach(walkYt);
        else Object.values(obj).forEach(walkYt);
      };
      walkYt(yd);
      if (!rawItems.length) throw new Error('В плейлисте YouTube Music не найдено треков (возможно, он приватный)');
      const tracks = await matchImportedEntries(rawItems);
      if (!tracks.length) throw new Error('Не удалось сопоставить треки из YouTube Music');
      return {
        id: `pl_${Date.now()}`,
        name: plTitle,
        cover: tracks.find((t) => t.cover)?.cover || null,
        tracks,
      };
    }

    // Spotify playlist / album link (direct Spotify Web API if connected — works even from Russia! Fallback to embed)
    const spM = cleanUrl.match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(playlist|album)\/([a-zA-Z0-9]+)/i);
    if (spM) {
      const kind = spM[1].toLowerCase();
      const spId = spM[2];
      if (spotify.isConfigured()) {
        try {
          const res = kind === 'album'
            ? await spotify.getAlbumTracks(spId)
            : await spotify.getPlaylistTracks(spId);
          if (res?.tracks?.length) {
            return {
              id: `pl_${Date.now()}`,
              name: res.title || (kind === 'album' ? 'Альбом Spotify' : 'Плейлист Spotify'),
              cover: res.cover || res.tracks.find((t) => t.cover)?.cover || null,
              tracks: res.tracks,
            };
          }
        } catch {}
      }
      const emb = await req({
        url: `https://open.spotify.com/embed/${kind}/${spId}`,
        headers: { 'User-Agent': WEB_UA, 'Accept-Language': 'en-US,en;q=0.9' },
        timeoutMs: 14000,
      }).catch(() => null);
      const html = String(emb?.text || '');
      const mNd = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i);
      let ent = null;
      if (mNd) {
        try {
          const nd = JSON.parse(mNd[1]);
          ent = nd?.props?.pageProps?.state?.data?.entity || null;
        } catch {}
      }
      const list = ent?.trackList || [];
      if (!list.length) {
        throw new Error('Подключи Spotify в Настройках → Интеграции (или включи прокси) чтобы импортировать плейлисты Spotify без ограничений');
      }
      const entries = list.map((it) => ({
        title: it.title || '',
        artist: it.subtitle || '',
      })).filter((x) => x.title);
      const tracks = await matchImportedEntries(entries);
      if (!tracks.length) throw new Error('Не удалось сопоставить треки из Spotify');
      return {
        id: `pl_${Date.now()}`,
        name: ent?.name || 'Плейлист Spotify',
        cover: ent?.coverArt?.sources?.[0]?.url || tracks.find((t) => t.cover)?.cover || null,
        tracks,
      };
    }

    // Deezer playlist or album link
    const dzPl = cleanUrl.match(/deezer\.com\/(?:[a-z]{2}\/)?playlist\/(\d+)/i);
    if (dzPl) {
      const res = await deezer.getPlaylistTracks(dzPl[1]);
      if (res.tracks.length) return { id: `pl_${Date.now()}`, name: res.title, cover: res.cover, tracks: res.tracks };
    }
    const dzAl = cleanUrl.match(/deezer\.com\/(?:[a-z]{2}\/)?album\/(\d+)/i);
    if (dzAl) {
      const res = await deezer.getAlbumTracks(dzAl[1]);
      if (res.tracks.length) return { id: `pl_${Date.now()}`, name: res.title, cover: res.cover, tracks: res.tracks };
    }

    // SoundCloud playlist / set link
    if (/soundcloud\.com\//i.test(cleanUrl)) {
      const res = await soundcloud._apiGet('/resolve', { url: cleanUrl }).catch(() => null);
      const obj = res?.json;
      if (obj?.kind === 'playlist' && obj?.id) {
        const pl = await soundcloud.getPlaylistTracks(obj.id);
        if (pl.tracks.length) return { id: `pl_${Date.now()}`, name: pl.title, cover: pl.cover, tracks: pl.tracks };
      }
    }

    const vkM = cleanUrl.match(/(?:music\.vk\.com\/playlist|vk\.com\/music\/playlist|audio_playlist)(-?\d+)_(\d+)(?:_([a-zA-Z0-9_-]+))?/i);
    if (vkM && c.vkToken) {
      const params = { owner_id: vkM[1], album_id: vkM[2], access_token: c.vkToken.trim(), count: '500', v: '5.131' };
      if (vkM[3]) params.access_key = vkM[3];
      const r = await req({
        url: 'https://api.vk.com/method/audio.get',
        method: 'POST',
        headers: { 'User-Agent': VK_UA, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(params).toString(),
      });
      const items = r.json?.response?.items || r.json?.response || [];
      const tracks = items.filter((t) => t.url).map((t) => ({
        id: `${t.owner_id || vkM[1]}_${t.id}`,
        source: 'vk',
        title: t.title || 'Без названия',
        artist: t.artist || '—',
        album: t.album?.title || '',
        url: t.url,
        cover: t.album?.thumb?.photo_300 || null,
        durationMs: (t.duration || 0) * 1000,
      }));
      if (tracks.length) return { id: `pl_${Date.now()}`, name: 'VK плейлист', tracks };
    }
    if (c.gatewayUrl) {
      const gw = await postGateway('/playlist/import', { url: cleanUrl, tokens: { yandexToken: c.yandexToken, vkToken: c.vkToken } });
      return gw.playlist || gw;
    }
    throw new Error('Не удалось импортировать плейлист. Проверь ссылку и доступ к плейлисту.');
  }

  function parseLrc(raw) {
    const rawLines = [];
    for (const row of String(raw || '').split('\n')) {
      const m = row.trim().match(/^\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)$/);
      if (!m) continue;
      const ms = Number((m[3] || '0').padEnd(3, '0').slice(0, 3));
      const lineTime = Number(m[1]) * 60 + Number(m[2]) + ms / 1000;
      const body = m[4].trim();
      if (!body) continue;

      // Support enhanced word-timed LRC: <00:12.34>word <00:12.80>next
      const wordTagRe = /<(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?>\s*([^<]+)/g;
      const tagged = [];
      let wm;
      while ((wm = wordTagRe.exec(body)) !== null) {
        const wms = Number((wm[3] || '0').padEnd(3, '0').slice(0, 3));
        const wt = Number(wm[1]) * 60 + Number(wm[2]) + wms / 1000;
        const txt = wm[4].trim();
        if (txt) tagged.push({ text: txt, time: wt, duration: 0 });
      }
      const cleanText = tagged.length ? tagged.map((w) => w.text).join(' ') : body.replace(/<\d{1,2}:\d{2}(?:\.\d{1,3})?>/g, '').trim();
      if (!cleanText) continue;
      rawLines.push({ time: lineTime, text: cleanText, taggedWords: tagged.length ? tagged : null });
    }
    rawLines.sort((a, b) => a.time - b.time);

    // Build Dotify word-level timing + backing vocal flags + instrumental interlude dots!
    const out = [];
    const buildWords = (line, nextTime) => {
      const gap = nextTime != null ? Math.max(0.5, nextTime - line.time) : 3.6;
      if (line.taggedWords) {
        const ws = line.taggedWords;
        let inParen = false;
        return ws.map((w, i) => {
          const s = w.text.trim();
          if (s.startsWith('(') || s.startsWith('（')) inParen = true;
          const isParen = inParen;
          if (/[)）][.,!?;:—"']*$/.test(s)) inParen = false;
          const nextWt = ws[i + 1]?.time ?? (line.time + Math.min(gap, 5.5));
          return { text: w.text, time: w.time, duration: Math.max(0.14, Math.min(1.8, nextWt - w.time)), isParen };
        });
      }
      const tokens = line.text.split(/\s+/).filter(Boolean);
      const weights = tokens.map((tok) => {
        let w = Math.max(2, tok.replace(/[^a-zA-Zа-яА-ЯёЁ0-9]/g, '').length);
        if (/[,;:—–-]$/.test(tok)) w += 2.2;
        if (/[.!?…]$/.test(tok)) w += 3.0;
        return w;
      });
      const totalW = weights.reduce((a, b) => a + b, 0) || 1;
      const estSpan = Math.min(gap * 0.9, Math.max(0.9, Math.min(gap, totalW * 0.082 + tokens.length * 0.08)));
      let cursor = line.time;
      let inParen = false;
      return tokens.map((tok, i) => {
        if (tok.startsWith('(') || tok.startsWith('（')) inParen = true;
        const isParen = inParen;
        if (/[)）][.,!?;:—"']*$/.test(tok)) inParen = false;
        const dur = Math.max(0.14, estSpan * (weights[i] / totalW));
        const word = { text: tok, time: cursor, duration: dur, isParen };
        cursor += dur;
        return word;
      });
    };

    if (rawLines.length && rawLines[0].time >= 4.2) {
      out.push({ isInterlude: true, time: 0.4, endTime: rawLines[0].time - 0.15, text: '', words: [] });
    }
    for (let i = 0; i < rawLines.length; i++) {
      const line = rawLines[i];
      const next = rawLines[i + 1];
      const words = buildWords(line, next?.time ?? null);
      const lastW = words[words.length - 1];
      const endTime = lastW ? lastW.time + lastW.duration : line.time + 2.6;
      const trimmed = line.text.trim();
      const isEntirelyParen = /^\(.*\)$/.test(trimmed);
      out.push({ time: line.time, endTime, text: line.text, words, isEntirelyParen, isInterlude: false });
      if (next && next.time - endTime >= 4.6) {
        out.push({ isInterlude: true, time: endTime + 0.35, endTime: next.time - 0.2, text: '', words: [] });
      }
    }
    return out;
  }

  async function readLocalLrcSidecar(track) {
    if (!track?.localPath) return '';
    const lrcPath = String(track.localPath).replace(/\.[^.\\/]+$/, '.lrc');
    if (!lrcPath || lrcPath === track.localPath) return '';
    try {
      if (typeof window.NexoryDesktop?.readTextFile === 'function') {
        const txt = await window.NexoryDesktop.readTextFile(lrcPath);
        if (txt && String(txt).trim()) return String(txt);
      }
    } catch {}
    try {
      if (typeof window.NexoryDesktop?.getFileUrl === 'function') {
        const fileUrl = await window.NexoryDesktop.getFileUrl(lrcPath);
        if (fileUrl) {
          const resp = await fetch(fileUrl);
          if (resp.ok) {
            const txt = await resp.text();
            if (txt && txt.trim()) return txt;
          }
        }
      }
    } catch {}
    return '';
  }

  async function fetchLyrics(track) {
    if (!track) return { synced: [], plain: '' };
    const c = NexoryStore.get();

    // Check local .lrc sidecar file before remote fallbacks
    if (track.source === 'local' || track.isLocal || track.localPath) {
      const sidecarText = await readLocalLrcSidecar(track);
      if (sidecarText) {
        const synced = parseLrc(sidecarText);
        return { synced, plain: synced.length ? '' : sidecarText };
      }
    }

    if (track.source === 'yandex' && c.yandexToken) {
      try {
        const oauth = cleanYm(c.yandexToken);
        const meta = await req({ url: `${YM}/tracks/${encodeURIComponent(track.id)}/lyrics`, headers: ymHeaders(oauth), timeoutMs: 8000 });
        const dl = meta.json?.result?.downloadUrl;
        if (dl) {
          const lrc = await req({ url: dl, timeoutMs: 8000 });
          const synced = parseLrc(lrc.text);
          if (synced.length) return { synced, plain: '' };
        }
      } catch {}
    }
    try {
      const dur = track.durationMs ? `&duration=${Math.round(track.durationMs / 1000)}` : '';
      const r = await req({
        url: `https://lrclib.net/api/get?track_name=${encodeURIComponent(track.title)}&artist_name=${encodeURIComponent(track.artist)}${dur}`,
        timeoutMs: 8000,
      });
      if (r.ok && r.json) {
        const synced = parseLrc(r.json.syncedLyrics);
        if (synced.length || r.json.plainLyrics) return { synced, plain: r.json.plainLyrics || '' };
      }
    } catch {}
    try {
      const r = await req({
        url: `https://api.lyrics.ovh/v1/${encodeURIComponent(track.artist)}/${encodeURIComponent(track.title)}`,
        timeoutMs: 8000,
      });
      if (r.ok && r.json?.lyrics) return { synced: [], plain: r.json.lyrics };
    } catch {}
    return { synced: [], plain: '' };
  }

  return {
    yandex,
    vk,
    soundcloud,
    deezer,
    spotify,
    search,
    searchByLyrics,
    findUncensoredAlternative,
    getArtistInfo,
    resolveDirectUrl,
    resolvePlayableUrl,
    waveFetch: (opts) => yandex.waveFetch(opts),
    waveFeedback: (...a) => yandex.waveFeedback(...a),
    fetchYmNewReleases,
    fetchYmCharts,
    fetchWaveByTrack,
    parsePlaylistTextOrFile,
    importPlaylist,
    fetchLyrics,
    parseLrc,
  };
})();
window.NexoryApi = NexoryApi;
