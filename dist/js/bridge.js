window.NexoryDesktop = (() => {
  const getTauri = () => window.__TAURI__ || null;

  async function invoke(cmd, args = {}) {
    const t = getTauri();
    if (t?.core?.invoke) {
      return t.core.invoke(cmd, args);
    }
    return null;
  }

  function listen(evName, cb) {
    const t = getTauri();
    if (t?.event?.listen) {
      return t.event.listen(evName, (ev) => cb(ev.payload));
    }
    return Promise.resolve(() => {});
  }

  async function httpRequest(opts) {
    const t = getTauri();
    if (t?.core?.invoke) {
      return t.core.invoke('http_request', {
        opts: {
          url: String(opts.url || ''),
          method: String(opts.method || 'GET'),
          headers: opts.headers || {},
          body: opts.body != null ? String(opts.body) : null,
          timeoutMs: Number(opts.timeoutMs || 20000),
        },
      });
    }
    const res = await fetch(opts.url, {
      method: opts.method || 'GET',
      headers: opts.headers || {},
      body: opts.body ?? undefined,
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return { ok: res.ok, status: res.status, text, json, error: null };
  }

  return {
    isNative: () => Boolean(getTauri()?.core?.invoke),
    winAction: (action, arg) => invoke('win_action', { action: arg != null ? `${action}:${arg}` : action }),
    setAlwaysOnTop: (enabled) => invoke('win_action', { action: `set-always-on-top:${Boolean(enabled)}` }),
    getAlwaysOnTop: () => invoke('win_action', { action: 'get-always-on-top' }),
    setTrayBehavior: (minimizeToTray) => invoke('set_tray_behavior', { minimizeToTray: Boolean(minimizeToTray) }),
    httpRequest,

    // Local Audio Proxy
    getProxyPort: () => invoke('get_proxy_port'),
    registerStreamUrl: (id, url, headers = {}) => invoke('register_stream_url', { id, url, headers }),
    registerHlsUrl: (id, url, headers = {}) => invoke('register_hls_url', { id, url, headers }),
    getFileUrl: (path) => invoke('get_file_url', { path }),
    getAssetUrl: (path) => invoke('get_asset_url', { path }),

    // SQLite Database
    dbSnapshot: () => invoke('db_snapshot'),
    dbSetKv: (key, value) => invoke('db_set_kv', { key, value: typeof value === 'string' ? value : JSON.stringify(value) }),

    // Local Music & Cache
    pickAudioFiles: () => invoke('pick_audio_files'),
    pickMusicFolder: () => invoke('pick_music_folder'),
    pickCustomFile: (title, extensions) => invoke('pick_custom_file', { title, extensions }),
    pickCustomFiles: (title, extensions) => invoke('pick_custom_files', { title, extensions }),
    readTextFile: (path) => invoke('read_text_file', { path: String(path || '') }),
    fileExists: (path) => invoke('file_exists', { path: String(path || '') }),
    savePresetMedia: (id, dataUrl) => invoke('save_preset_media', { id: String(id || ''), dataUrl: String(dataUrl || '') }),
    exportTextFile: (defaultName, ext, content) => invoke('export_text_file', {
      defaultName: String(defaultName || 'preset.dotifypreset'),
      ext: String(ext || 'dotifypreset'),
      content: String(content || ''),
    }),
    scanLocalPaths: (paths) => invoke('scan_local_paths', { paths }),
    removeLocalFolder: (path) => invoke('remove_local_folder', { path }),
    removeLocalTrack: (id) => invoke('remove_local_track', { id }),
    cacheTrack: (req) => invoke('cache_track', { req }),
    deleteCachedTrack: (trackKey) => invoke('delete_cached_track', { trackKey }),
    getStorageStats: () => invoke('get_storage_stats'),
    clearCache: () => invoke('clear_cache'),

    // System Integrations
    setAutostart: (enabled) => invoke('set_autostart', { enabled: Boolean(enabled) }),
    getAutostart: () => invoke('get_autostart'),
    setProxy: (proxyUrl) => invoke('set_proxy', { proxyUrl: String(proxyUrl || '') }),
    testProxy: (proxyUrl) => invoke('test_proxy', { proxyUrl: String(proxyUrl || '') }),
    discordUpdate: (req) => invoke('discord_update', { req }),
    relaunchAsAdmin: () => invoke('relaunch_as_admin'),
    setGlobalHotkeys: (bindings) => invoke('set_global_hotkeys', { bindings }),
    setOverlay: (cfg) => invoke('set_overlay', { cfg: cfg || {} }),
    setOverlayExpanded: (expanded) => invoke('set_overlay_expanded', { expanded: Boolean(expanded) }),
    sendOverlayAction: (action, value = null) => invoke('overlay_action', {
      action: String(action || ''),
      value: value != null && Number.isFinite(Number(value)) ? Number(value) : null,
    }),
    overlayUpdate: (payload) => invoke('overlay_update', { payload }),
    getGpuAccelState: () => invoke('get_gpu_accel_state'),
    relaunchApp: () => invoke('relaunch_app'),
    yandexOAuthLogin: () => invoke('yandex_oauth_login'),
    vkOAuthLogin: () => invoke('vk_oauth_login'),
    deezerOAuthLogin: () => invoke('deezer_oauth_login'),
    spotifyOAuthLogin: () => invoke('spotify_oauth_login'),
    spotifyRefreshSession: () => invoke('spotify_refresh_session'),
    discordOAuthLogin: () => invoke('discord_oauth_login'),
    checkAppUpdate: () => invoke('check_app_update'),
    installAppUpdate: (downloadUrl, isPortable) => invoke('install_app_update', {
      downloadUrl: String(downloadUrl || ''),
      isPortable: Boolean(isPortable),
    }),

    // Events
    onMediaKey: (cb) => listen('media-key', cb),
    onTrayAction: (cb) => listen('tray-action', cb),
    onOverlayAction: (cb) => listen('overlay-action', cb),
    onOverlayRequestSync: (cb) => listen('overlay-request-sync', cb),
    onAlwaysOnTop: (cb) => listen('always-on-top', cb),
    onFilesDropped: (cb) => listen('files-dropped', cb),
    onYandexOAuthToken: (cb) => listen('yandex-oauth-token', cb),
    onVkOAuthToken: (cb) => listen('vk-oauth-token', cb),
    onDeezerArlToken: (cb) => listen('deezer-arl-token', cb),
    onSpotifySession: (cb) => listen('spotify-oauth-session', cb),
    onSpotifyAuthAction: (cb) => listen('spotify-auth-action', cb),
    onDiscordAppId: (cb) => listen('discord-app-id', cb),
    onUpdateProgress: (cb) => listen('update-progress', cb),
    onWinFocus: (cb) => listen('win-focus', cb),
  };
})();
