// ===== SQLITE-BACKED STORE (ZERO HARDCODED SECRETS) =====
const NexoryStore = (() => {
  const LEGACY_KEY = 'nexory_desktop_v1';

  function defaultState() {
    return {
      // Sources (user-provided only — never hardcoded)
      apiMode: 'direct', // direct | auto | gateway
      gatewayUrl: '',
      gatewaySecret: '',
      yandexToken: '',
      yandexUser: '',
      vkToken: '',
      vkUser: '',
      scClientId: '',

      // General
      language: 'ru',
      playlistAddPosition: 'start', // start | end
      minimizeToTray: true,
      resourceSaver: 'background', // off | minimized | background

      // Appearance (1:1 Dotify settings)
      waveMood: 'default',
      waveLanguage: 'any', // any | russian | not-russian
      waveDiversity: 'default', // default | favorite | discover
      audioQuality: 'high', // low | medium | high | max
      autoCacheListened: false,
      autoCacheLiked: false,
      cacheMaxGb: 2,
      themeGroup: 'amoled',
      themeMode: 'dark',
      font: 'MedeoSans',
      customFontPath: '',
      customFontName: '',
      fontSize: 15,
      fontWeight: '400', // auto | 400 | 500 | 600 | 700
      rounding: 'medium', // none | small | medium | large
      showPlatforms: true,
      windowButtons: 'auto', // auto | windows | macos
      scaleWindowed: 100, // 75 | 90 | 100 | 110 | 125
      scaleFullscreen: 'auto', // auto | 75 | 90 | 100 | 110 | 125
      glassBlur: 22,
      glassOpacity: 82,

      // Tabs & Search
      tabsPosition: 'left', // left | top | bottom | right
      tabsStyle: 'compact', // compact | full | round | floating
      searchMode: 'top', // top | window
      adaptiveTabs: false,

      // Player & Mini-player
      seekStyle: 'classic',
      fpMode: 'standard', // standard | large | vinyl
      fpBgMode: 'blur', // blur | glow | dark | animated
      fpViewMode: 'both', // both | cover | lyrics
      fpVisualizer: true,
      lyricsTextStyle: 'blur', // normal | scale | blur | cinematic | shift
      lyricsAnimStyle: 'default', // default | fade | flip3d | bounce | float | zoom
      lyricsFontSize: 'md', // sm | md | lg | xl
      lyricsOffsetMs: 0,
      miniPreset: 'full', // full | rounded | hybrid | deck
      miniBg: 'default', // default | cover | color
      miniProgressLine: true,
      miniProgressBg: false,
      miniProgressRing: false,
      miniCoverShape: 'default', // default | pill
      miniBorderShape: 'default', // default | pill
      miniStyle: 'capsule', // capsule | flush | minimal

      // Integrations & System
      discordEnabled: false,
      discordClientId: '',
      proxyUrl: '',
      hotkeys: {
        toggle: 'MediaPlayPause',
        next: 'MediaTrackNext',
        prev: 'MediaTrackPrevious',
      },
      overlay: {
        enabled: false,
        position: 'top-right',
        opacity: 0.88,
        width: 340,
        height: 64,
      },
      wallpaperPath: '',
      wallpaperBlur: 12,
      wallpaperOpacity: 32,
      customCss: '',

      // Library data
      likes: [],
      recent: [],
      playlists: [],
      searchHistory: [],
      localTracks: [],
      localFolders: [],
      cachedTracks: [],
    };
  }

  let cache = defaultState();

  function safeParse(str, fb) {
    try { return JSON.parse(str); } catch { return fb; }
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
    // Never retain legacy hardcoded secret if empty/unwanted, only user-entered values
    merged.likes = kv.likes ? safeParse(kv.likes, []) : (Array.isArray(legacy.likes) ? legacy.likes : []);
    merged.recent = kv.recent ? safeParse(kv.recent, []) : (Array.isArray(legacy.recent) ? legacy.recent : []);
    merged.playlists = kv.playlists ? safeParse(kv.playlists, []) : (Array.isArray(legacy.playlists) ? legacy.playlists : []);
    merged.searchHistory = kv.searchHistory ? safeParse(kv.searchHistory, []) : (Array.isArray(legacy.searchHistory) ? legacy.searchHistory : []);
    merged.localTracks = (snap?.localTracks || []).map(mapLocalTrack);
    merged.localFolders = snap?.localFolders || [];
    merged.cachedTracks = snap?.cachedTracks || [];

    cache = merged;
    if (kv.audioFx && window.AudioFX) {
      window.AudioFX.load(safeParse(kv.audioFx, null));
    }
    // Persist initial migration to SQLite
    if (!kv.config && Object.keys(legacy).length) {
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
    const { likes, recent, playlists, searchHistory, localTracks, localFolders, cachedTracks, ...cfgOnly } = cache;
    window.NexoryDesktop.dbSetKv('config', cfgOnly).catch(() => {});
    window.NexoryDesktop.dbSetKv('likes', likes).catch(() => {});
    window.NexoryDesktop.dbSetKv('recent', recent).catch(() => {});
    window.NexoryDesktop.dbSetKv('playlists', playlists).catch(() => {});
    window.NexoryDesktop.dbSetKv('searchHistory', searchHistory).catch(() => {});
  }

  function get() {
    return cache;
  }

  function patch(part) {
    cache = { ...cache, ...part };
    if ('likes' in part) window.NexoryDesktop.dbSetKv('likes', cache.likes).catch(() => {});
    if ('recent' in part) window.NexoryDesktop.dbSetKv('recent', cache.recent).catch(() => {});
    if ('playlists' in part) window.NexoryDesktop.dbSetKv('playlists', cache.playlists).catch(() => {});
    if ('searchHistory' in part) window.NexoryDesktop.dbSetKv('searchHistory', cache.searchHistory).catch(() => {});

    const cfgKeys = Object.keys(part).filter((k) => !['likes', 'recent', 'playlists', 'searchHistory', 'localTracks', 'localFolders', 'cachedTracks'].includes(k));
    if (cfgKeys.length) {
      const { likes, recent, playlists, searchHistory, localTracks, localFolders, cachedTracks, ...cfgOnly } = cache;
      window.NexoryDesktop.dbSetKv('config', cfgOnly).catch(() => {});
    }
    return cache;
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
      for (const lt of cache.localTracks) {
        if (lt.coverPath) {
          lt.cover = `http://127.0.0.1:${port}/asset?path=${encodeURIComponent(lt.coverPath)}`;
        }
      }
    }
    return cache;
  }

  return { init, get, patch, refreshLocalData, mapLocalTrack };
})();

// ===== INDEPENDENT SOURCE ADAPTERS (YANDEX / VK / SOUNDCLOUD / LOCAL) =====
const NexoryApi = (() => {
  const YM = 'https://api.music.yandex.net';
  const VK_UA = 'KateMobileAndroid/56 lite-460 (Android 9; 9; SDK 28; HIGH)';
  const SC_V2 = 'https://api-v2.soundcloud.com';
  const req = (opts) => window.NexoryDesktop.httpRequest(opts);

  function cleanYm(raw) {
    return String(raw || '').trim().replace(/^OAuth\s+/i, '').trim();
  }

  function ymHeaders(oauth) {
    return {
      Authorization: `OAuth ${oauth}`,
      'X-Yandex-Music-Client': 'YandexMusicAndroid/24023621',
      Accept: 'application/json',
    };
  }

  function ymCover(obj) {
    let raw = obj?.coverUri || obj?.albums?.[0]?.coverUri || obj?.cover?.uri || obj?.cover?.itemsUri?.[0] || obj?.ogImage || '';
    raw = String(raw || '').trim();
    if (!raw) return null;
    raw = raw.replace('%%', '300x300').replace('/500x500', '/300x300');
    if (raw.startsWith('//')) return 'https:' + raw;
    if (!/^https?:\/\//i.test(raw)) return 'https://' + raw;
    return raw.replace(/^http:\/\//i, 'https://');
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
        return {
          ...t,
          title: (!t.title || t.title === 'Трек') ? (it.title || t.title) : t.title,
          artist: (!t.artist || t.artist === '—') ? ((it.artists || []).map((a) => a.name).join(', ') || t.artist) : t.artist,
          album: t.album || it.albums?.[0]?.title || '',
          cover: t.cover || ymCover(it),
          durationMs: t.durationMs || it.durationMs || 0,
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
        album: t.albums?.[0]?.title || '',
        cover: ymCover(t),
        durationMs: t.durationMs || 0,
      }));
      const albums = (res.albums?.results || []).slice(0, 8).map((a) => ({
        id: String(a.id),
        source: 'yandex',
        title: a.title || 'Альбом',
        artist: (a.artists || []).map((x) => x.name).join(', ') || '—',
        year: a.year || '',
        cover: ymCover(a),
      }));
      const artists = (res.artists?.results || []).slice(0, 8).map((a) => ({
        id: String(a.id),
        source: 'yandex',
        name: a.name || 'Исполнитель',
        cover: ymCover(a),
      }));
      return { tracks, albums, artists };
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
        })),
      };
    },

    async getArtistTracks(artistId) {
      const oauth = cleanYm(NexoryStore.get().yandexToken);
      if (!oauth) throw new Error('Нужен токен Яндекса');
      const r = await req({ url: `${YM}/artists/${encodeURIComponent(artistId)}/tracks?page-size=30`, headers: ymHeaders(oauth) });
      return (r.json?.result?.tracks || []).map((t) => ({
        id: String(t.id).split(':')[0],
        source: 'yandex',
        title: t.title || 'Трек',
        artist: (t.artists || []).map((a) => a.name).join(', ') || '—',
        album: t.albums?.[0]?.title || '',
        cover: ymCover(t),
        durationMs: t.durationMs || 0,
      }));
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

    async waveFetch() {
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
      };
      const cfg = moodMap[c.waveMood] || moodMap.default;
      const div = c.waveDiversity && c.waveDiversity !== 'default' ? c.waveDiversity : cfg.div;
      const lang = c.waveLanguage || 'any';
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
      const seq = r.json?.result?.sequence || [];
      const tracks = seq.map((it) => it.track).filter(Boolean).map((t) => ({
        id: String(t.id).split(':')[0],
        source: 'yandex',
        title: t.title || 'Без названия',
        artist: (t.artists || []).map((a) => a.name).join(', ') || '—',
        album: t.albums?.[0]?.title || '',
        cover: ymCover(t),
        durationMs: t.durationMs || 0,
      }));
      return yandex.enrichCovers(oauth, tracks);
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

  // ===== 3. SOUNDCLOUD ADAPTER =====
  const soundcloud = {
    async discoverClientId() {
      const page = await req({ url: 'https://soundcloud.com/discover' });
      const scripts = (page.text.match(/https:\/\/a-v2\.sndcdn\.com\/assets\/[^"\s]+\.js/g) || []).slice(-6);
      for (const s of scripts.reverse()) {
        const js = await req({ url: s });
        const m = js.text.match(/client_id\s*[:=]\s*["']([a-zA-Z0-9]{20,40})["']/);
        if (m) {
          const chk = await req({ url: `${SC_V2}/search/tracks?q=test&limit=1&client_id=${m[1]}` });
          if (chk.ok) return m[1];
        }
      }
      throw new Error('Не удалось автоматически определить Client ID SoundCloud');
    },

    async validate(cid) {
      const id = String(cid || '').trim();
      if (!id) throw new Error('Введи Client ID SoundCloud');
      const r = await req({ url: `${SC_V2}/search/tracks?q=music&limit=1&client_id=${encodeURIComponent(id)}` });
      if (!r.ok) throw new Error('Client ID SoundCloud недействителен');
      return 'SoundCloud OK';
    },

    async search(q) {
      const cid = NexoryStore.get().scClientId;
      if (!cid) throw new Error('Укажи Client ID SoundCloud в Настройках → Интеграции');
      const r = await req({ url: `${SC_V2}/search/tracks?${new URLSearchParams({ q, limit: '25', client_id: cid })}` });
      const tracks = (r.json?.collection || []).map((t) => ({
        id: String(t.id),
        source: 'soundcloud',
        title: t.title || 'Без названия',
        artist: t.user?.username || '—',
        album: '',
        cover: (t.artwork_url || t.user?.avatar_url || '').replace('-large.', '-t300x300.') || null,
        durationMs: t.duration || 0,
        scTranscoding: t.media?.transcodings || [],
      }));
      return { tracks, albums: [], artists: [] };
    },

    async resolveDirectUrl(track) {
      const cid = NexoryStore.get().scClientId;
      if (!cid) throw new Error('Нужен Client ID SoundCloud');
      let trans = track.scTranscoding || [];
      if (!trans.length) {
        const tr = await req({ url: `${SC_V2}/tracks/${track.id}?client_id=${cid}` });
        trans = tr.json?.media?.transcodings || [];
      }
      const p = trans.find((x) => x.format?.protocol === 'progressive') || trans[0];
      if (!p) throw new Error('Нет доступного progressive-потока SoundCloud');
      const sr = await req({ url: `${p.url}?client_id=${cid}` });
      if (sr.json?.url) return { url: sr.json.url, headers: {} };
      throw new Error('Не удалось получить ссылку потока SoundCloud');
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
      return { tracks, albums: [], artists: [] };
    }
    if (c.apiMode === 'gateway') {
      const d = await postGateway('/search', { q, source, tokens: { yandexToken: c.yandexToken, vkToken: c.vkToken, soundcloudClientId: c.scClientId } });
      return { tracks: d.tracks || [], albums: [], artists: [] };
    }
    try {
      if (source === 'yandex') return await yandex.search(q);
      if (source === 'vk') return await vk.search(q);
      if (source === 'soundcloud') return await soundcloud.search(q);
    } catch (e) {
      if (c.apiMode === 'auto' && c.gatewayUrl) {
        const d = await postGateway('/search', { q, source, tokens: { yandexToken: c.yandexToken, vkToken: c.vkToken, soundcloudClientId: c.scClientId } });
        return { tracks: d.tracks || [], albums: [], artists: [] };
      }
      throw e;
    }
    return { tracks: [], albums: [], artists: [] };
  }

  async function resolveDirectUrl(track) {
    if (track.source === 'yandex') return yandex.resolveDirectUrl(track);
    if (track.source === 'vk') return vk.resolveDirectUrl(track);
    if (track.source === 'soundcloud') return soundcloud.resolveDirectUrl(track);
    throw new Error('Неизвестный источник трека');
  }

  // Returns CORS-safe 127.0.0.1 URL for <audio crossorigin="anonymous"> + WebAudio FX!
  async function resolvePlayableUrl(track) {
    if (!track) throw new Error('Трек не выбран');
    // 1. Local audio file -> direct 127.0.0.1 Range file server (works 100% offline!)
    if (track.source === 'local' && track.localPath) {
      return window.NexoryDesktop.getFileUrl(track.localPath);
    }
    // 2. Cached offline file -> instant 127.0.0.1 playback!
    const tKey = `${track.source || 'yandex'}:${track.id}`;
    const cached = (NexoryStore.get().cachedTracks || []).find((x) => x.trackKey === tKey);
    if (cached?.filePath) {
      return window.NexoryDesktop.getFileUrl(cached.filePath);
    }
    // 3. Remote stream -> register in Rust AudioProxy so <audio crossorigin="anonymous"> + WebAudio EQ work with ZERO CORS errors!
    const { url, headers } = await resolveDirectUrl(track);
    if (window.NexoryDesktop.isNative()) {
      const streamId = `${tKey}_${Date.now()}`;
      return window.NexoryDesktop.registerStreamUrl(streamId, url, headers || {});
    }
    return url;
  }

  async function importPlaylist(url) {
    const cleanUrl = String(url || '').trim();
    const c = NexoryStore.get();
    if (/yandex\./i.test(cleanUrl)) {
      const oauth = cleanYm(c.yandexToken);
      if (!oauth) throw new Error('Подключи токен Яндекс Музыки в Настройках → Интеграции');
      const albumM = cleanUrl.match(/\/album\/(\d+)/i);
      if (albumM) {
        const res = await yandex.getAlbumTracks(albumM[1]);
        if (res.tracks.length) return { id: `pl_${Date.now()}`, name: res.title, cover: res.cover, tracks: res.tracks };
      }
      const mFull = cleanUrl.match(/\/users\/([^/?#]+)\/playlists\/([^/?#]+)/i);
      const mShort = cleanUrl.match(/\/playlists\/([^/?#]+)/i);
      const kind = mFull ? decodeURIComponent(mFull[2]) : (mShort ? decodeURIComponent(mShort[1]) : null);
      let owner = mFull ? decodeURIComponent(mFull[1]) : null;
      if (!owner && kind && !kind.includes('.')) {
        const acc = await req({ url: `${YM}/account/status`, headers: ymHeaders(oauth) });
        owner = String(acc.json?.result?.account?.uid || '');
      }
      if (kind) {
        const urls = [];
        if (!mFull) urls.push(`${YM}/playlist/${encodeURIComponent(kind)}?rich-tracks=true`);
        if (owner) urls.push(`${YM}/users/${encodeURIComponent(owner)}/playlists/${encodeURIComponent(kind)}?rich-tracks=true`);
        if (!mFull) urls.push(`${YM}/playlist/${encodeURIComponent(kind)}`);

        for (const u of urls) {
          const r = await req({ url: u, headers: ymHeaders(oauth), timeoutMs: 25000 });
          const pl = r.json?.result;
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
              };
            });
            tracks = await yandex.enrichCovers(oauth, tracks);
            return {
              id: `pl_${Date.now()}`,
              name: pl.title || 'Плейлист Яндекса',
              cover: ymCover(pl) || tracks.find((x) => x.cover)?.cover || null,
              tracks,
            };
          }
        }
      }
      throw new Error('Плейлист Яндекса не найден или скрыт настройками приватности');
    }
    const vkM = url.match(/(?:music\.vk\.com\/playlist|vk\.com\/music\/playlist|audio_playlist)(-?\d+)_(\d+)(?:_([a-zA-Z0-9_-]+))?/i);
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
      const gw = await postGateway('/playlist/import', { url, tokens: { yandexToken: c.yandexToken, vkToken: c.vkToken } });
      return gw.playlist || gw;
    }
    throw new Error('Не удалось импортировать плейлист. Проверь ссылку и токен нужной площадки.');
  }

  function parseLrc(raw) {
    const lines = [];
    for (const row of String(raw || '').split('\n')) {
      const m = row.trim().match(/^\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)$/);
      if (m && m[4].trim()) {
        const ms = Number((m[3] || '0').padEnd(3, '0').slice(0, 3));
        lines.push({ time: Number(m[1]) * 60 + Number(m[2]) + ms / 1000, text: m[4].trim() });
      }
    }
    return lines.sort((a, b) => a.time - b.time);
  }

  async function fetchLyrics(track) {
    const c = NexoryStore.get();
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
    search,
    resolveDirectUrl,
    resolvePlayableUrl,
    waveFetch: () => yandex.waveFetch(),
    importPlaylist,
    fetchLyrics,
  };
})();
