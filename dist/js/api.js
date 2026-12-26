const NexoryStore = (() => {
  const KEY = 'nexory_desktop_v1';
  const DEFAULT_GW_URL = 'http://85.239.34.229';
  const DEFAULT_GW_SECRET = 'd7e68022ac41dd20db61c45f6ed54222c0bd56e5313f15b50263ef3358c70dca';

  function defaults() {
    return {
      apiMode: 'auto',
      gatewayUrl: DEFAULT_GW_URL,
      gatewaySecret: DEFAULT_GW_SECRET,
      yandexToken: '',
      vkToken: '',
      scClientId: '',
      waveMood: 'default',
      themeGroup: 'amoled',
      themeMode: 'dark',
      font: 'MedeoSans',
      fontSize: 15,
      rounding: 'medium',
      glassBlur: 22,
      glassOpacity: 80,
      seekStyle: 'classic',
      fpMode: 'standard',
      likes: [],
      recent: [],
      playlists: [],
      searchHistory: [],
      radioSessionId: '',
      batchAnchorId: '',
    };
  }

  function get() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {};
      const m = { ...defaults(), ...saved };
      if (!m.gatewayUrl) m.gatewayUrl = DEFAULT_GW_URL;
      if (!m.gatewaySecret) m.gatewaySecret = DEFAULT_GW_SECRET;
      return m;
    } catch {
      return defaults();
    }
  }

  function patch(part) {
    const next = { ...get(), ...part };
    localStorage.setItem(KEY, JSON.stringify(next));
    return next;
  }

  return { get, patch, DEFAULT_GW_URL, DEFAULT_GW_SECRET };
})();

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

  function ymCover(t) {
    let raw = t?.coverUri || t?.albums?.[0]?.coverUri || t?.ogImage || '';
    raw = String(raw || '').trim();
    if (!raw) return null;
    raw = raw.replace('%%', '300x300').replace('/500x500', '/300x300');
    if (raw.startsWith('//')) return 'https:' + raw;
    if (!/^https?:\/\//i.test(raw)) return 'https://' + raw;
    return raw.replace(/^http:\/\//i, 'https://');
  }

  // MD5 for Yandex stream signature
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
    const bases = [raw];
    if (!/:\d+$/.test(raw)) bases.push(`${raw}:3950`);
    let lastErr = 'Gateway недоступен';
    for (const b of bases) {
      const r = await req({
        url: `${b}/mobile/v1${path}`,
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${c.gatewaySecret}` },
        body: JSON.stringify(body),
        timeoutMs: 18000,
      });
      if (r.ok && r.json && r.json.ok !== false) return r.json;
      lastErr = r.json?.error || r.error || `HTTP ${r.status}`;
    }
    throw new Error(lastErr);
  }

  async function validateYandex(tok) {
    const oauth = cleanYm(tok);
    const r = await req({ url: `${YM}/account/status`, headers: ymHeaders(oauth) });
    if (!r.ok) throw new Error('Токен Яндекса недействителен');
    return r.json?.result?.account?.login || 'OK';
  }

  async function validateVk(tok) {
    const body = new URLSearchParams({ access_token: tok.trim(), fields: 'photo_100', v: '5.131' }).toString();
    const r = await req({
      url: 'https://api.vk.com/method/users.get',
      method: 'POST',
      headers: { 'User-Agent': VK_UA, 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
    const u = r.json?.response?.[0];
    if (!u) throw new Error(r.json?.error?.error_msg || 'Ошибка VK');
    return `${u.first_name || ''} ${u.last_name || ''}`.trim();
  }

  async function discoverScClientId() {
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
    throw new Error('Не найден Client ID SoundCloud');
  }

  async function enrichYmCovers(oauth, tracks) {
    const miss = tracks.filter((t) => !t.cover && t.id).map((t) => t.id);
    if (!miss.length) return tracks;
    const r = await req({
      url: `${YM}/tracks`,
      method: 'POST',
      headers: { ...ymHeaders(oauth), 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ 'track-ids': miss.join(',') }).toString(),
    });
    const list = r.json?.result || [];
    const map = {};
    for (const it of list) {
      const id = String(it.id || '').split(':')[0];
      const c = ymCover(it);
      if (id && c) map[id] = c;
    }
    return tracks.map((t) => (!t.cover && map[t.id] ? { ...t, cover: map[t.id] } : t));
  }

  async function search(q, source) {
    const c = NexoryStore.get();
    if (c.apiMode === 'gateway') {
      const d = await postGateway('/search', { q, source, tokens: { yandexToken: c.yandexToken, vkToken: c.vkToken, soundcloudClientId: c.scClientId } });
      return d.tracks || [];
    }
    try {
      if (source === 'yandex') {
        const oauth = cleanYm(c.yandexToken);
        if (!oauth) throw new Error('Добавь токен Яндекса в настройках');
        const r = await req({ url: `${YM}/search?${new URLSearchParams({ text: q, type: 'track', page: '0' })}`, headers: ymHeaders(oauth) });
        return (r.json?.result?.tracks?.results || []).map((t) => ({
          id: String(t.id),
          source: 'yandex',
          title: t.title || 'Без названия',
          artist: (t.artists || []).map((a) => a.name).join(', ') || '—',
          cover: ymCover(t),
          durationMs: t.durationMs || 0,
        }));
      }
      if (source === 'vk') {
        if (!c.vkToken) throw new Error('Добавь токен VK в настройках');
        const r = await req({
          url: 'https://api.vk.com/method/audio.search',
          method: 'POST',
          headers: { 'User-Agent': VK_UA, 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ q, access_token: c.vkToken, count: '25', auto_complete: '1', v: '5.131' }).toString(),
        });
        const items = r.json?.response?.items || r.json?.response || [];
        return items.filter((t) => t.url).map((t) => ({
          id: String(t.id),
          source: 'vk',
          title: t.title || 'Без названия',
          artist: t.artist || '—',
          url: t.url,
          cover: t.album?.thumb?.photo_300 || null,
          durationMs: (t.duration || 0) * 1000,
        }));
      }
      if (source === 'soundcloud') {
        if (!c.scClientId) throw new Error('Добавь Client ID SoundCloud в настройках');
        const r = await req({ url: `${SC_V2}/search/tracks?${new URLSearchParams({ q, limit: '25', client_id: c.scClientId })}` });
        return (r.json?.collection || []).map((t) => ({
          id: String(t.id),
          source: 'soundcloud',
          title: t.title || 'Без названия',
          artist: t.user?.username || '—',
          cover: (t.artwork_url || t.user?.avatar_url || '').replace('-large.', '-t300x300.') || null,
          durationMs: t.duration || 0,
          scTranscoding: t.media?.transcodings || [],
        }));
      }
    } catch (e) {
      if (c.apiMode === 'auto') {
        const d = await postGateway('/search', { q, source, tokens: { yandexToken: c.yandexToken, vkToken: c.vkToken, soundcloudClientId: c.scClientId } });
        return d.tracks || [];
      }
      throw e;
    }
    return [];
  }

  async function resolveUrl(track) {
    if (track.url && track.source === 'vk') return track.url;
    const c = NexoryStore.get();
    if (track.source === 'yandex') {
      const oauth = cleanYm(c.yandexToken);
      const info = await req({ url: `${YM}/tracks/${encodeURIComponent(track.id)}/download-info`, headers: ymHeaders(oauth) });
      const rows = (info.json?.result || []).sort((a, b) => (b.bitrateInKbps || 0) - (a.bitrateInKbps || 0));
      const src = rows.find((r) => String(r.codec).includes('mp3')) || rows[0];
      if (!src?.downloadInfoUrl) throw new Error('Нет потока Яндекса');
      const xml = await req({ url: src.downloadInfoUrl, headers: { Authorization: `OAuth ${oauth}`, Accept: 'application/xml' } });
      const host = (xml.text.match(/<host>([^<]+)<\/host>/) || [])[1];
      const p = (xml.text.match(/<path>([^<]+)<\/path>/) || [])[1];
      const ts = (xml.text.match(/<ts>([^<]+)<\/ts>/) || [])[1];
      const s = (xml.text.match(/<s>([^<]+)<\/s>/) || [])[1];
      if (!host || !p || !ts || !s) throw new Error('Ошибка XML Яндекса');
      const sign = md5Hex(`XGRlBW9FXlekgbPrRHuSiA${p.slice(1)}${s}`);
      return `https://${host}/get-mp3/${sign}/${ts}${p}`;
    }
    if (track.source === 'soundcloud') {
      const cid = c.scClientId;
      let trans = track.scTranscoding || [];
      if (!trans.length) {
        const tr = await req({ url: `${SC_V2}/tracks/${track.id}?client_id=${cid}` });
        trans = tr.json?.media?.transcodings || [];
      }
      const p = trans.find((x) => x.format?.protocol === 'progressive') || trans[0];
      if (!p) throw new Error('Нет стрима SoundCloud');
      const sr = await req({ url: `${p.url}?client_id=${cid}` });
      if (sr.json?.url) return sr.json.url;
    }
    throw new Error('Не удалось получить аудиопоток');
  }

  async function waveFetch(reset = false) {
    const c = NexoryStore.get();
    const oauth = cleanYm(c.yandexToken);
    if (!oauth) throw new Error('Нужен токен Яндекса в настройках');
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
    const body = {
      seeds: cfg.mood === 'all' ? ['user:onyourwave'] : ['user:onyourwave', `mood:${cfg.mood}`],
      includeTracksInResponse: true,
      includeWaveModel: true,
      interactive: true,
      ...(cfg.mood !== 'all' || cfg.div !== 'default'
        ? { waveSettings: { moodEnergy: cfg.mood, diversity: cfg.div, language: 'any' } }
        : {}),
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
      cover: ymCover(t),
      durationMs: t.durationMs || 0,
    }));
    return enrichYmCovers(oauth, tracks);
  }

  async function importPlaylist(url) {
    const c = NexoryStore.get();
    if (url.includes('yandex') && c.yandexToken) {
      const oauth = cleanYm(c.yandexToken);
      const albumM = url.match(/\/album\/(\d+)/i);
      if (albumM) {
        const r = await req({ url: `${YM}/albums/${albumM[1]}/with-tracks`, headers: ymHeaders(oauth) });
        const res = r.json?.result || {};
        const rows = (res.volumes || []).flat();
        if (rows.length) {
          return {
            id: `pl_${Date.now()}`,
            name: res.title || 'Альбом Яндекса',
            tracks: rows.map((t) => ({
              id: String(t.id).split(':')[0],
              source: 'yandex',
              title: t.title || 'Трек',
              artist: (t.artists || []).map((a) => a.name).join(', ') || '—',
              cover: ymCover(t),
              durationMs: t.durationMs || 0,
            })),
          };
        }
      }
      const mFull = url.match(/\/users\/([^/?#]+)\/playlists\/([^/?#]+)/i);
      const mShort = url.match(/\/playlists\/([^/?#]+)/i);
      let kind = mFull ? decodeURIComponent(mFull[2]) : (mShort ? decodeURIComponent(mShort[1]) : null);
      let owner = mFull ? decodeURIComponent(mFull[1]) : null;
      if (!owner && kind) {
        const acc = await req({ url: `${YM}/account/status`, headers: ymHeaders(oauth) });
        owner = String(acc.json?.result?.account?.uid || '');
      }
      if (kind) {
        const urls = [
          ...(!mFull ? [`${YM}/playlist/${encodeURIComponent(kind)}?rich-tracks=true`] : []),
          ...(owner ? [`${YM}/users/${encodeURIComponent(owner)}/playlists/${encodeURIComponent(kind)}?rich-tracks=true`] : []),
        ];
        for (const u of urls) {
          const r = await req({ url: u, headers: ymHeaders(oauth) });
          const pl = r.json?.result;
          if (pl?.tracks?.length) {
            return {
              id: `pl_${Date.now()}`,
              name: pl.title || 'Плейлист Яндекса',
              tracks: pl.tracks.map((row) => {
                const t = row.track || row;
                return {
                  id: String(t.id || row.id).split(':')[0],
                  source: 'yandex',
                  title: t.title || 'Трек',
                  artist: (t.artists || []).map((a) => a.name).join(', ') || '—',
                  cover: ymCover(t),
                  durationMs: t.durationMs || 0,
                };
              }),
            };
          }
        }
      }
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
        url: t.url,
        cover: t.album?.thumb?.photo_300 || null,
        durationMs: (t.duration || 0) * 1000,
      }));
      if (tracks.length) return { id: `pl_${Date.now()}`, name: 'VK плейлист', tracks };
    }
    const gw = await postGateway('/playlist/import', { url, tokens: { yandexToken: c.yandexToken, vkToken: c.vkToken } });
    return gw.playlist || gw;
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

  return { validateYandex, validateVk, discoverScClientId, search, resolveUrl, waveFetch, importPlaylist, fetchLyrics };
})();
