window.NexoryDesktop = (() => {
  const getTauri = () => window.__TAURI__ || null;

  async function winAction(action) {
    const t = getTauri();
    if (t?.core?.invoke) {
      return t.core.invoke('win_action', { action });
    }
    return false;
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
    // Browser fallback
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

  function onMediaKey(cb) {
    const t = getTauri();
    if (t?.event?.listen) {
      t.event.listen('media-key', (ev) => cb(ev.payload));
    }
  }

  return { winAction, httpRequest, onMediaKey };
})();
