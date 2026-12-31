const AudioFX = (() => {
  const FREQS = [60, 150, 400, 1000, 2400, 15000];

  const EQ_PRESETS = {
    flat: { label: 'Нейтральный', gains: [0, 0, 0, 0, 0, 0] },
    bass: { label: 'Басы', gains: [5.5, 3.5, 0.5, 0, 0, 0] },
    treble: { label: 'Высокие', gains: [0, 0, 0, 2, 3.5, 6] },
    classical: { label: 'Классика', gains: [3.5, 0.5, -0.5, 0, 1.5, 4] },
    rock: { label: 'Рок', gains: [4.5, 2, -1, 1, 2.5, 2] },
    pop: { label: 'Поп', gains: [2.5, 0.5, -0.5, 2, 3.5, 2] },
    vocal: { label: 'Вокал', gains: [-1.5, 0.5, 3.5, 4, 2.5, -1] },
    jazz: { label: 'Джаз', gains: [3.5, 1.5, 1, -1, 0.5, 4] },
    headphones: { label: 'Наушники', gains: [1.5, 0.5, -0.5, -0.5, 0.5, 1] },
    laptop: { label: 'Ноутбук', gains: [0.5, 2.5, 2.5, 1, 1, 0] },
    night: { label: 'Ночь', gains: [-2.5, -1, 0, 0.5, 0.3, -2.5] },
    clarity: { label: 'Чёткость', gains: [-0.5, -0.3, -0.3, 0.5, 2, 1] },
    warm: { label: 'Тепло', gains: [2, 1.8, 0.8, 0, -0.8, -2] },
    space: { label: 'Простор', gains: [1, 0, -1, -0.5, 1, 3] },
  };
  const PRESETS = EQ_PRESETS;

  const REVERB_MODES = {
    off: { label: 'Выключено', dry: 1.0, wet: 0.0, seconds: 0.25, decay: 4.0, defaultPct: 0 },
    headphones: { label: 'Лёгкое', dry: 0.95, wet: 0.25, seconds: 0.25, decay: 4.0, defaultPct: 32 },
    room: { label: 'Комната', dry: 0.9, wet: 0.4, seconds: 0.8, decay: 2.5, defaultPct: 51 },
    hall: { label: 'Зал', dry: 0.75, wet: 0.55, seconds: 2.2, decay: 2.0, defaultPct: 71 },
  };

  let ctx = null;
  let decks = []; // [{ el, source, gain }]
  let activeDeckIdx = 0;
  let fadingOutDeckIdx = -1;
  let preampGain = null;
  let filters = [];
  let compressor = null;
  let normMakeup = null;
  let panner = null;
  let dryGain = null;
  let wetGain = null;
  let convolver = null;
  let duckGain = null;
  let analyser = null;
  let freqData = null;
  let impulseCache = new WeakMap();
  let panTimer = null;
  let panLastPerf = 0;
  let panPhase = 0;
  let fadeTimer = null;
  let fadeGen = 0;
  let masterVol = 0.65;
  let isDucked = false;
  let convolverConnected = false;
  let lightAudioBypass = false;

  function perceptualGain(v) {
    const u = clamp(v, 0, 1);
    return u <= 0.001 ? 0 : Math.pow(u, 2.5);
  }

  let state = {
    speedMode: 'default', // slow | default | speed | custom
    customSpeed: 1.0,
    eqPreset: 'flat',
    gains: [0, 0, 0, 0, 0, 0],
    preampDb: 0,
    customPresets: [],
    spaceMode: 'normal', // normal | 8d | 16d | custom
    spaceIntensity: 85, // 0..100
    spaceSpeed: 0.2, // 0.1..2.5 Hz
    reverbMode: 'room', // off | headphones | room | hall
    reverb: 100, // 0..100
    crossfade: true,
    crossfadeSec: 4,
    normalization: true,
    ducking: false,
    outputDeviceId: 'default',
  };

  function clamp(val, min, max) {
    const n = Number(val);
    if (!Number.isFinite(n)) return min;
    return Math.max(min, Math.min(max, n));
  }

  function normalizeGains(arr) {
    return FREQS.map((_, i) => clamp(Array.isArray(arr) ? arr[i] : 0, -12, 12));
  }

  function normalizeCustomPresets(list) {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const out = [];
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const id = String(item.id || item.name || `custom_${out.length + 1}`).trim();
      const name = String(item.name || id).trim();
      if (!id || !name || seen.has(id)) continue;
      seen.add(id);
      out.push({
        id,
        name,
        gains: normalizeGains(item.gains),
        preampDb: clamp(item.preampDb ?? item.preampGain ?? 0, -12, 12),
      });
    }
    return out;
  }

  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object') return;
    state = { ...state, ...raw };
    if (state.eqPreset === 'neutral') state.eqPreset = 'flat';
    state.gains = normalizeGains(state.gains);
    state.preampDb = clamp(state.preampDb ?? 0, -12, 12);
    state.customPresets = normalizeCustomPresets(state.customPresets);
    if (state.spaceMode === 'off') state.spaceMode = 'normal';
    if (!['normal', '8d', '16d', 'custom'].includes(state.spaceMode)) state.spaceMode = 'normal';
    state.spaceIntensity = clamp(state.spaceIntensity ?? 85, 0, 100);
    state.spaceSpeed = clamp(state.spaceSpeed ?? 0.2, 0.1, 2.5);
    if (!REVERB_MODES[state.reverbMode]) {
      state.reverbMode = state.reverb > 0 ? 'room' : 'off';
    }
    state.reverb = clamp(state.reverb ?? 0, 0, 100);
    state.crossfadeSec = clamp(state.crossfadeSec ?? 4, 1, 12);
    state.crossfade = Boolean(state.crossfade);
    state.normalization = Boolean(state.normalization);
    state.ducking = Boolean(state.ducking);
  }

  function load(fromObj) {
    if (fromObj && typeof fromObj === 'object') {
      normalizeState(fromObj);
    } else {
      try {
        const s = JSON.parse(localStorage.getItem('nexory_fx_v2') || '{}');
        normalizeState(s);
      } catch {}
    }
    return state;
  }

  function save() {
    try {
      localStorage.setItem('nexory_fx_v2', JSON.stringify(state));
    } catch {}
    if (window.NexoryDesktop?.dbSetKv) {
      window.NexoryDesktop.dbSetKv('audioFx', state).catch(() => {});
    }
  }

  function cancelAndHold(param, t) {
    try {
      if (typeof param.cancelAndHoldAtTime === 'function') {
        param.cancelAndHoldAtTime(t);
      } else {
        param.cancelScheduledValues(t);
      }
    } catch {
      try { param.cancelScheduledValues(t); } catch {}
    }
  }

  function buildImpulse(audioCtx, mode = 'room') {
    const cfg = REVERB_MODES[mode] || REVERB_MODES.room;
    let map = impulseCache.get(audioCtx);
    if (!map) {
      map = new Map();
      impulseCache.set(audioCtx, map);
    }
    const cached = map.get(mode);
    if (cached) return cached;

    const rate = audioCtx.sampleRate;
    const len = Math.max(1, Math.floor(rate * cfg.seconds));
    const buf = audioCtx.createBuffer(2, len, rate);
    // Gentle 1-pole high-pass / damping coefficient to avoid harsh hiss
    const rc = 1 / (2 * Math.PI * 120);
    const dt = 1 / rate;
    const alpha = rc / (rc + dt);

    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let prevIn = 0;
      let prevOut = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        prevOut = alpha * (prevOut + white - prevIn);
        prevIn = white;
        data[i] = prevOut * Math.pow(1 - i / len, cfg.decay);
      }
    }
    map.set(mode, buf);
    return buf;
  }

  function destroyHlsOnEl(el) {
    if (el && el._hls) {
      try { el._hls.destroy(); } catch {}
      el._hls = null;
    }
    if (el) el._hlsUrl = '';
  }

  function isHlsUrl(url) {
    if (!url) return false;
    const s = String(url);
    return s.startsWith('hls::') || /\/hls\?/i.test(s) || /\.m3u8(\?|$)/i.test(s) || /media-streaming\.soundcloud\.cloud/i.test(s);
  }

  function setAudioSource(el, rawUrl) {
    if (!el) return Promise.resolve();
    destroyHlsOnEl(el);
    if (!rawUrl) return Promise.resolve();
    const cleanUrl = String(rawUrl).startsWith('hls::') ? String(rawUrl).slice(5) : String(rawUrl);
    if (isHlsUrl(rawUrl) && typeof window.Hls !== 'undefined' && window.Hls.isSupported()) {
      return new Promise((resolve) => {
        let settled = false;
        const done = () => { if (!settled) { settled = true; clearTimeout(t); resolve(); } };
        const t = setTimeout(done, 8000);
        const hls = new window.Hls({
          enableWorker: true,
          lowLatencyMode: false,
          maxBufferLength: 30,
          maxMaxBufferLength: 60,
          manifestLoadingTimeOut: 20000,
          fragLoadingTimeOut: 25000,
          fragLoadingMaxRetry: 3,
        });
        el._hls = hls;
        el._hlsUrl = rawUrl;
        hls.on(window.Hls.Events.MANIFEST_PARSED, done);
        hls.on(window.Hls.Events.ERROR, (_ev, data) => {
          if (data?.fatal) done();
        });
        hls.loadSource(cleanUrl);
        hls.attachMedia(el);
      });
    }
    el.src = cleanUrl;
    try { el.load(); } catch {}
    return Promise.resolve();
  }

  function resetAudioElement(el) {
    if (!el) return;
    destroyHlsOnEl(el);
    try { el.pause(); } catch {}
    try { el.currentTime = 0; } catch {}
    try {
      el.removeAttribute('src');
      el.load();
    } catch {}
  }

  function isElPreloaded(el, url) {
    if (!el || !url) return false;
    const matchesUrl = el._hlsUrl === url || el.src === url || el.getAttribute('src') === url;
    return matchesUrl && el.readyState >= 2;
  }

  function attachDecks(deckA, deckB) {
    if (ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      // Use 'playback' latencyHint for a larger, rock-solid OS audio buffer (eliminates track stuttering under CPU/GPU load!)
      try {
        ctx = new AC({ latencyHint: 'playback' });
      } catch {
        ctx = new AC();
      }

      const bus = ctx.createGain();
      bus.gain.value = 1.0;

      decks = [deckA, deckB].filter(Boolean).map((el, i) => {
        el.volume = perceptualGain(masterVol);
        const source = ctx.createMediaElementSource(el);
        const gain = ctx.createGain();
        gain.gain.value = i === 0 ? 1.0 : 0.0;
        source.connect(gain);
        gain.connect(bus);
        return { el, source, gain };
      });

      preampGain = ctx.createGain();
      preampGain.gain.value = Math.pow(10, state.preampDb / 20);

      filters = FREQS.map((f, i) => {
        const bq = ctx.createBiquadFilter();
        bq.type = i === 0 ? 'lowshelf' : (i === FREQS.length - 1 ? 'highshelf' : 'peaking');
        bq.frequency.value = f;
        bq.Q.value = 1.0;
        bq.gain.value = state.gains[i] || 0;
        return bq;
      });

      compressor = ctx.createDynamicsCompressor();
      normMakeup = ctx.createGain();
      panner = ctx.createStereoPanner();
      dryGain = ctx.createGain();
      wetGain = ctx.createGain();
      convolver = ctx.createConvolver();
      convolver.buffer = buildImpulse(ctx, state.reverbMode === 'off' ? 'room' : state.reverbMode);
      duckGain = ctx.createGain();
      duckGain.gain.value = (state.ducking && isDucked) ? 0.3 : 1.0;
      analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.78;
      freqData = new Uint8Array(analyser.frequencyBinCount);

      bus.connect(preampGain);
      let node = preampGain;
      for (const f of filters) {
        node.connect(f);
        node = f;
      }
      node.connect(compressor);
      compressor.connect(normMakeup);
      normMakeup.connect(panner);

      panner.connect(dryGain);
      dryGain.connect(duckGain);

      // Convolver is connected dynamically only when reverb > 0 and not in light/gaming audio bypass
      wetGain.connect(duckGain);
      convolverConnected = false;

      duckGain.connect(analyser);
      analyser.connect(ctx.destination);

      applyPreamp();
      applyEq();
      applyNormalization();
      applyReverb();
      applySpace();
      applyDucking();
      applySpeedToAll();
      if (state.outputDeviceId && state.outputDeviceId !== 'default') {
        applyOutputDevice(state.outputDeviceId);
      }
    } catch (e) {
      console.warn('WebAudio attach failed:', e);
      ctx = null;
      decks = [];
    }
  }

  async function resumeIfNeeded() {
    if (!ctx || ctx.state !== 'suspended') return;
    let timer = null;
    try {
      await Promise.race([
        ctx.resume(),
        new Promise((resolve) => { timer = setTimeout(resolve, 400); }),
      ]);
    } catch {} finally {
      if (timer) clearTimeout(timer);
    }
  }

  function getActiveDeck() {
    return decks[activeDeckIdx]?.el || document.getElementById('audio');
  }

  function getInactiveDeck() {
    if (decks.length < 2) return null;
    return decks[activeDeckIdx === 0 ? 1 : 0]?.el || null;
  }

  function setMasterVolume(v) {
    masterVol = clamp(v, 0, 1);
    const actual = perceptualGain(masterVol);
    for (const d of decks) {
      d.el.volume = actual;
    }
    const primary = document.getElementById('audio');
    if (primary) primary.volume = actual;
    const secondary = document.getElementById('audio-b');
    if (secondary) secondary.volume = actual;
  }

  function getMasterVolume() {
    return masterVol;
  }

  function applySpeed(el) {
    if (!el) return;
    let rate = 1.0;
    let pitch = true;
    if (state.speedMode === 'slow') { rate = 0.85; pitch = false; }
    else if (state.speedMode === 'speed') { rate = 1.18; pitch = false; }
    else if (state.speedMode === 'custom') { rate = clamp(state.customSpeed || 1.0, 0.25, 4.0); pitch = false; }
    el.playbackRate = rate;
    if ('preservesPitch' in el) el.preservesPitch = pitch;
  }

  function applySpeedToAll() {
    for (const d of decks) applySpeed(d.el);
  }

  function applyPreamp() {
    if (!preampGain || !ctx) return;
    const target = Math.pow(10, clamp(state.preampDb, -12, 12) / 20);
    if (ctx.state === 'running') {
      preampGain.gain.setTargetAtTime(target, ctx.currentTime, 0.015);
    } else {
      preampGain.gain.value = target;
    }
  }

  function applyEq() {
    filters.forEach((f, i) => {
      const target = state.gains[i] || 0;
      if (ctx && ctx.state === 'running') {
        f.gain.setTargetAtTime(target, ctx.currentTime, 0.015);
      } else {
        f.gain.value = target;
      }
    });
  }

  function applyNormalization() {
    if (!compressor || !normMakeup || !ctx) return;
    const now = ctx.currentTime;
    if (state.normalization) {
      compressor.threshold.setValueAtTime(-20, now);
      compressor.knee.setValueAtTime(24, now);
      compressor.ratio.setValueAtTime(6, now);
      compressor.attack.setValueAtTime(0.005, now);
      compressor.release.setValueAtTime(0.22, now);
      normMakeup.gain.setValueAtTime(1.28, now);
    } else {
      compressor.threshold.setValueAtTime(0, now);
      compressor.knee.setValueAtTime(0, now);
      compressor.ratio.setValueAtTime(1, now);
      normMakeup.gain.setValueAtTime(1.0, now);
    }
  }

  function syncConvolverRoute(wantActive) {
    if (!panner || !convolver || !wetGain) return;
    if (wantActive && !convolverConnected) {
      try {
        panner.connect(convolver);
        convolver.connect(wetGain);
        convolverConnected = true;
      } catch {}
    } else if (!wantActive && convolverConnected) {
      try { panner.disconnect(convolver); } catch {}
      try { convolver.disconnect(wetGain); } catch {}
      convolverConnected = false;
    }
  }

  function applyReverb() {
    if (!dryGain || !wetGain) return;
    const mode = REVERB_MODES[state.reverbMode] ? state.reverbMode : 'off';
    const pct = clamp(state.reverb, 0, 100);
    if (lightAudioBypass || pct <= 0 || mode === 'off') {
      syncConvolverRoute(false);
      wetGain.gain.value = 0.0;
      dryGain.gain.value = 1.0;
      return;
    }
    if (ctx && convolver) {
      const nextBuf = buildImpulse(ctx, mode);
      if (convolver.buffer !== nextBuf) convolver.buffer = nextBuf;
    }
    syncConvolverRoute(true);
    const w = pct / 100;
    const modeCfg = REVERB_MODES[mode];
    if (mode !== 'off' && modeCfg && modeCfg.defaultPct > 0) {
      const ratio = w / (modeCfg.defaultPct / 100);
      wetGain.gain.value = clamp(modeCfg.wet * ratio, 0, 1.0);
      dryGain.gain.value = clamp(1.0 - (1.0 - modeCfg.dry) * ratio, 0.5, 1.0);
    } else {
      wetGain.gain.value = w * 0.78;
      dryGain.gain.value = 1.0 - w * 0.25;
    }
  }

  function setLightAudioMode(enabled) {
    lightAudioBypass = Boolean(enabled);
    applyReverb();
    applySpace();
  }

  function isConvolverActive() {
    return convolverConnected;
  }

  function applySpace() {
    if (panTimer) { cancelAnimationFrame(panTimer); panTimer = null; }
    if (!panner) return;
    if (state.spaceMode === 'normal' || lightAudioBypass) {
      panner.pan.value = 0;
      panLastPerf = 0;
      return;
    }
    panLastPerf = performance.now();
    const tick = (now) => {
      if (state.spaceMode === 'normal' || !panner) return;
      const dt = Math.min(0.1, Math.max(0, (now - panLastPerf) / 1000));
      panLastPerf = now;
      const hz = clamp(state.spaceSpeed || 0.2, 0.1, 2.5);
      const intensity = clamp(state.spaceIntensity ?? 85, 0, 100) / 100;
      panPhase = (panPhase + dt * Math.PI * 2 * hz) % (Math.PI * 4);
      let panVal;
      if (state.spaceMode === '16d') {
        panVal = (Math.sin(panPhase) * 0.76 + Math.sin(panPhase * 1.5) * 0.24) * 0.94 * intensity;
      } else {
        panVal = Math.sin(panPhase) * 0.9 * intensity;
      }
      panner.pan.value = clamp(panVal, -1, 1);
      panTimer = requestAnimationFrame(tick);
    };
    panTimer = requestAnimationFrame(tick);
  }

  function applyDucking() {
    if (!duckGain || !ctx) return;
    const target = (state.ducking && isDucked) ? 0.3 : 1.0;
    if (ctx.state === 'running') {
      duckGain.gain.setTargetAtTime(target, ctx.currentTime, 0.06);
    } else {
      duckGain.gain.value = target;
    }
  }

  async function listOutputDevices() {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    try {
      const devs = await navigator.mediaDevices.enumerateDevices();
      return devs
        .filter((d) => d.kind === 'audiooutput')
        .map((d) => ({
          deviceId: d.deviceId,
          label: d.label || (d.deviceId === 'default' ? 'Системное устройство по умолчанию' : `Аудиовыход ${d.deviceId.slice(0, 6)}`),
        }));
    } catch {
      return [];
    }
  }

  async function applyOutputDevice(deviceId) {
    state.outputDeviceId = deviceId || 'default';
    try {
      if (ctx && typeof ctx.setSinkId === 'function') {
        await ctx.setSinkId(deviceId === 'default' ? '' : deviceId);
      }
      for (const d of decks) {
        if (typeof d.el.setSinkId === 'function') {
          await d.el.setSinkId(deviceId === 'default' ? '' : deviceId);
        }
      }
      return true;
    } catch {
      return false;
    }
  }

  function preloadStandby(url) {
    if (!url || decks.length < 2) return false;
    if (fadeTimer) return false; // Do not clobber outgoing deck during active crossfade
    const standbyIdx = activeDeckIdx === 0 ? 1 : 0;
    const standby = decks[standbyIdx];
    if (!standby) return false;

    if (isElPreloaded(standby.el, url)) {
      if (ctx) {
        const now = ctx.currentTime;
        cancelAndHold(standby.gain.gain, now);
        standby.gain.gain.setValueAtTime(0.0, now);
      }
      return true;
    }

    resetAudioElement(standby.el);
    standby.el.preload = 'auto';
    standby.el.volume = perceptualGain(masterVol);
    setAudioSource(standby.el, url);
    if (ctx) {
      const now = ctx.currentTime;
      cancelAndHold(standby.gain.gain, now);
      standby.gain.gain.setValueAtTime(0.0, now);
    }
    return true;
  }

  function resetStandbyDeck() {
    if (decks.length < 2) return;
    const standbyIdx = activeDeckIdx === 0 ? 1 : 0;
    if (fadeTimer && fadingOutDeckIdx === standbyIdx) return;
    const standby = decks[standbyIdx];
    if (!standby) return;
    resetAudioElement(standby.el);
    if (ctx) {
      const now = ctx.currentTime;
      cancelAndHold(standby.gain.gain, now);
      standby.gain.gain.setValueAtTime(0.0, now);
    }
  }

  function isBenignPlayAbort(err) {
    if (!err) return false;
    const name = String(err.name || '');
    const msg = String(err.message || err || '').toLowerCase();
    return name === 'AbortError'
      || msg.includes('interrupted by a call to pause')
      || msg.includes('interrupted by a new load request')
      || msg.includes('the play() request was interrupted');
  }

  // Exception-safe equal-power crossfade (32-step linearRampToValueAtTime, zero orphaned audio)
  async function crossfadeTo(url, autoplay = true, allowCrossfade = true, preloadedOk = false) {
    if (ctx && ctx.state === 'suspended') {
      await resumeIfNeeded();
    }
    const gen = ++fadeGen;

    const hadActiveFade = Boolean(fadeTimer);
    if (fadeTimer) {
      clearTimeout(fadeTimer);
      fadeTimer = null;
    }

    const oldIdx = activeDeckIdx;
    const oldDeck = decks[oldIdx];
    const hasTwoDecks = Boolean(ctx && decks.length >= 2);
    const standbyIdx = oldIdx === 0 ? 1 : 0;
    const standbyDeck = hasTwoDecks ? decks[standbyIdx] : null;

    // Immediately silence and reset any prior outgoing deck if an overlapping fade was interrupted
    if (hadActiveFade && fadingOutDeckIdx >= 0 && decks[fadingOutDeckIdx] && fadingOutDeckIdx !== oldIdx) {
      const lingering = decks[fadingOutDeckIdx];
      if (ctx) {
        const now = ctx.currentTime;
        cancelAndHold(lingering.gain.gain, now);
        lingering.gain.gain.setValueAtTime(0.0, now);
      }
      if (!(preloadedOk && isElPreloaded(lingering.el, url))) {
        resetAudioElement(lingering.el);
      }
    }
    fadingOutDeckIdx = -1;

    const shouldFade = Boolean(
      hasTwoDecks &&
      state.crossfade &&
      allowCrossfade &&
      autoplay &&
      oldDeck &&
      !oldDeck.el.paused &&
      (oldDeck.el.currentTime || 0) > 0.25
    );

    if (!shouldFade) {
      // Gapless swap onto standby if it was already preloaded with this exact URL
      if (hasTwoDecks && standbyDeck && isElPreloaded(standbyDeck.el, url) && preloadedOk === true) {
        if (oldDeck) {
          try { oldDeck.el.pause(); } catch {}
          if (ctx) {
            const now = ctx.currentTime;
            cancelAndHold(oldDeck.gain.gain, now);
            oldDeck.gain.gain.setValueAtTime(0.0, now);
          }
        }
        try { standbyDeck.el.currentTime = 0; } catch {}
        applySpeed(standbyDeck.el);
        standbyDeck.el.volume = perceptualGain(masterVol);
        if (ctx) {
          const now = ctx.currentTime;
          cancelAndHold(standbyDeck.gain.gain, now);
          standbyDeck.gain.gain.setValueAtTime(1.0, now);
        }

        activeDeckIdx = standbyIdx;
        if (autoplay) {
          try {
            await standbyDeck.el.play();
          } catch (err) {
            if (isBenignPlayAbort(err)) {
              try { standbyDeck.el.pause(); } catch {}
              resetAudioElement(oldDeck?.el);
              return standbyDeck.el;
            }
            if (fadeGen === gen) {
              activeDeckIdx = oldIdx;
              if (ctx && oldDeck) {
                const now = ctx.currentTime;
                cancelAndHold(standbyDeck.gain.gain, now);
                standbyDeck.gain.gain.setValueAtTime(0.0, now);
                cancelAndHold(oldDeck.gain.gain, now);
                oldDeck.gain.gain.setValueAtTime(1.0, now);
              }
            }
            throw err;
          }
          if (fadeGen !== gen) {
            resetAudioElement(standbyDeck.el);
            return standbyDeck.el;
          }
        }
        resetAudioElement(oldDeck?.el);
        return standbyDeck.el;
      }

      // Single-deck direct playback / clean fallback when ctx is unavailable
      const cur = getActiveDeck();
      const other = getInactiveDeck();
      if (other) resetAudioElement(other);
      if (ctx && decks.length) {
        const now = ctx.currentTime;
        decks.forEach((d, idx) => {
          cancelAndHold(d.gain.gain, now);
          d.gain.gain.setValueAtTime(idx === activeDeckIdx ? 1.0 : 0.0, now);
        });
      }

      const reuseCur = Boolean(preloadedOk === true && isElPreloaded(cur, url));
      if (!reuseCur) {
        resetAudioElement(cur);
        await setAudioSource(cur, url);
      } else {
        try { cur.pause(); } catch {}
      }
      cur.volume = perceptualGain(masterVol);
      try { cur.currentTime = 0; } catch {}
      applySpeed(cur);

      if (autoplay) {
        try {
          await cur.play();
        } catch (err) {
          if (isBenignPlayAbort(err)) {
            try { cur.pause(); } catch {}
            return cur;
          }
          throw err;
        }
      }
      if (fadeGen !== gen) {
        try { cur.pause(); } catch {}
      }
      return cur;
    }

    const dur = clamp(state.crossfadeSec || 4, 0.8, 12);
    const newIdx = standbyIdx;
    const newDeck = decks[newIdx];

    // Prepare incoming deck silently; reuse preloaded buffer only when verified ready
    const reusePreloaded = Boolean(preloadedOk === true && isElPreloaded(newDeck.el, url));
    if (!reusePreloaded) {
      resetAudioElement(newDeck.el);
      await setAudioSource(newDeck.el, url);
    } else {
      try { newDeck.el.pause(); } catch {}
    }
    newDeck.el.volume = perceptualGain(masterVol);
    try { newDeck.el.currentTime = 0; } catch {}
    applySpeed(newDeck.el);

    const pre = ctx.currentTime;
    cancelAndHold(newDeck.gain.gain, pre);
    newDeck.gain.gain.setValueAtTime(0.0001, pre);

    // Switch active deck BEFORE awaiting play so oldDeck events never re-trigger auto-advance
    activeDeckIdx = newIdx;
    try {
      await newDeck.el.play();
    } catch (err) {
      if (isBenignPlayAbort(err)) {
        try { newDeck.el.pause(); } catch {}
        resetAudioElement(oldDeck?.el);
        return newDeck.el;
      }
      if (fadeGen === gen) {
        activeDeckIdx = oldIdx;
        const errT = ctx.currentTime;
        cancelAndHold(newDeck.gain.gain, errT);
        newDeck.gain.gain.setValueAtTime(0.0, errT);
      }
      throw err;
    }
    if (fadeGen !== gen) {
      resetAudioElement(newDeck.el);
      if (ctx) {
        const abortT = ctx.currentTime;
        cancelAndHold(newDeck.gain.gain, abortT);
        newDeck.gain.gain.setValueAtTime(0.0, abortT);
      }
      return newDeck.el;
    }

    // 32-step linearRampToValueAtTime equal-power cosine/sine envelope (never throws InvalidStateError)
    const start = ctx.currentTime;
    const steps = 32;
    const oldStartGain = clamp(
      Number.isFinite(oldDeck.gain.gain.value) ? oldDeck.gain.gain.value : 1.0,
      0.0001,
      1.0
    );
    const newStartGain = clamp(
      Number.isFinite(newDeck.gain.gain.value) ? newDeck.gain.gain.value : 0.0,
      0.0,
      1.0
    );

    cancelAndHold(newDeck.gain.gain, start);
    newDeck.gain.gain.setValueAtTime(newStartGain, start);
    cancelAndHold(oldDeck.gain.gain, start);
    oldDeck.gain.gain.setValueAtTime(oldStartGain, start);

    for (let i = 1; i <= steps; i++) {
      const p = i / steps;
      const t = start + p * dur;
      const fadeInVal = Math.sin(p * Math.PI * 0.5);
      const fadeOutVal = Math.cos(p * Math.PI * 0.5) * oldStartGain;
      newDeck.gain.gain.linearRampToValueAtTime(fadeInVal, t);
      oldDeck.gain.gain.linearRampToValueAtTime(fadeOutVal, t);
    }

    fadingOutDeckIdx = oldIdx;
    fadeTimer = setTimeout(() => {
      if (fadeGen !== gen) return;
      fadeTimer = null;
      fadingOutDeckIdx = -1;
      resetAudioElement(oldDeck.el);
      if (ctx) {
        const endT = ctx.currentTime;
        cancelAndHold(oldDeck.gain.gain, endT);
        oldDeck.gain.gain.setValueAtTime(0.0, endT);
        cancelAndHold(newDeck.gain.gain, endT);
        newDeck.gain.gain.setValueAtTime(1.0, endT);
      }
    }, Math.round(dur * 1000) + 160);

    return newDeck.el;
  }

  function getFrequencyBars(count = 48) {
    const n = Math.max(1, Math.floor(Number(count) || 48));
    const activeEl = getActiveDeck();
    const isIdle = !analyser || !freqData || !ctx || ctx.state !== 'running' || !activeEl || activeEl.paused || activeEl.ended;
    if (isIdle) {
      return new Array(n).fill(0);
    }
    analyser.getByteFrequencyData(freqData);
    const out = new Array(n);
    const usableBins = Math.max(1, Math.floor(freqData.length * 0.78));
    for (let i = 0; i < n; i++) {
      const idx = Math.min(freqData.length - 1, Math.floor((i / n) * usableBins));
      out[i] = clamp((freqData[idx] || 0) / 255, 0, 1);
    }
    return out;
  }

  function setPreset(key) {
    const normKey = key === 'neutral' ? 'flat' : key;
    const builtIn = EQ_PRESETS[normKey];
    if (builtIn) {
      state.eqPreset = normKey;
      state.gains = [...builtIn.gains];
      applyEq();
      return true;
    }
    const custom = state.customPresets.find((p) => p.id === normKey || p.name === normKey);
    if (custom) {
      state.eqPreset = custom.id;
      state.gains = [...custom.gains];
      if (typeof custom.preampDb === 'number') {
        state.preampDb = clamp(custom.preampDb, -12, 12);
        applyPreamp();
      }
      applyEq();
      return true;
    }
    return false;
  }

  function setPreamp(db) {
    state.preampDb = clamp(db, -12, 12);
    applyPreamp();
  }

  function setCustomPresets(list) {
    state.customPresets = normalizeCustomPresets(list);
    return state.customPresets;
  }

  function getPresets() {
    return {
      builtIn: EQ_PRESETS,
      custom: state.customPresets.map((p) => ({ ...p, gains: [...p.gains] })),
    };
  }

  function exportPresetCode(presetOrName) {
    let payload;
    if (presetOrName && typeof presetOrName === 'object') {
      payload = {
        v: 1,
        name: String(presetOrName.name || 'Custom EQ').trim(),
        gains: normalizeGains(presetOrName.gains),
        preampDb: clamp(presetOrName.preampDb ?? state.preampDb, -12, 12),
      };
    } else {
      const builtInLabel = EQ_PRESETS[state.eqPreset]?.label;
      const customObj = state.customPresets.find((p) => p.id === state.eqPreset);
      const fallbackName = customObj?.name || builtInLabel || 'Custom EQ';
      payload = {
        v: 1,
        name: typeof presetOrName === 'string' && presetOrName.trim() ? presetOrName.trim() : fallbackName,
        gains: [...state.gains],
        preampDb: state.preampDb,
      };
    }
    const json = JSON.stringify(payload);
    const b64 = btoa(unescape(encodeURIComponent(json)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    return `NXEQ1:${b64}`;
  }

  function importPresetCode(code) {
    if (typeof code !== 'string') return null;
    const trimmed = code.trim();
    if (!trimmed) return null;
    try {
      let parsed = null;
      if (trimmed.startsWith('{')) {
        parsed = JSON.parse(trimmed);
      } else {
        const rawB64 = trimmed.startsWith('NXEQ1:') ? trimmed.slice(6) : trimmed;
        const stdB64 = rawB64.replace(/-/g, '+').replace(/_/g, '/');
        const json = decodeURIComponent(escape(atob(stdB64)));
        parsed = JSON.parse(json);
      }
      if (!parsed || !Array.isArray(parsed.gains) || parsed.gains.length === 0) return null;
      const gains = normalizeGains(parsed.gains);
      const preampDb = clamp(parsed.preampDb ?? parsed.preampGain ?? 0, -12, 12);
      const name = String(parsed.name || 'Импорт EQ').trim() || 'Импорт EQ';

      state.gains = gains;
      state.preampDb = preampDb;
      state.eqPreset = 'custom';
      applyPreamp();
      applyEq();
      return { name, gains: [...gains], preampDb };
    } catch {
      return null;
    }
  }

  function setReverbMode(mode) {
    if (!REVERB_MODES[mode]) return;
    state.reverbMode = mode;
    state.reverb = REVERB_MODES[mode].defaultPct;
    applyReverb();
  }

  function setReverb(val) {
    const pct = clamp(val, 0, 100);
    state.reverb = pct;
    if (pct <= 0) {
      state.reverbMode = 'off';
    } else if (state.reverbMode === 'off') {
      state.reverbMode = 'room';
    }
    applyReverb();
  }

  function setSpace(mode) {
    const norm = mode === 'off' ? 'normal' : mode;
    if (!['normal', '8d', '16d', 'custom'].includes(norm)) return;
    state.spaceMode = norm;
    if (norm === '8d') state.spaceSpeed = 0.2;
    else if (norm === '16d') state.spaceSpeed = 0.42;
    applySpace();
  }

  function setSpaceConfig(cfg = {}) {
    if (!cfg || typeof cfg !== 'object') return;
    if (cfg.mode !== undefined) {
      const norm = cfg.mode === 'off' ? 'normal' : cfg.mode;
      if (['normal', '8d', '16d', 'custom'].includes(norm)) {
        state.spaceMode = norm;
      }
    }
    if (cfg.intensity !== undefined) {
      state.spaceIntensity = clamp(cfg.intensity, 0, 100);
    }
    if (cfg.speed !== undefined) {
      state.spaceSpeed = clamp(cfg.speed, 0.1, 2.5);
    }
    applySpace();
  }

  function setDucking(enabled, ducked) {
    if (enabled !== undefined) state.ducking = Boolean(enabled);
    if (ducked !== undefined) isDucked = Boolean(ducked);
    applyDucking();
  }

  return {
    FREQS,
    PRESETS,
    EQ_PRESETS,
    REVERB_MODES,
    load,
    save,
    attachDecks,
    resumeIfNeeded,
    getActiveDeck,
    getInactiveDeck,
    setMasterVolume,
    getMasterVolume,
    setLightAudioMode,
    isConvolverActive,
    crossfadeTo,
    preloadStandby,
    resetStandbyDeck,
    applySpeed,
    getFrequencyBars,
    listOutputDevices,
    applyOutputDevice,
    setSpeed: (mode, customVal) => {
      state.speedMode = mode;
      if (customVal != null) state.customSpeed = clamp(customVal, 0.25, 4.0);
      applySpeedToAll();
    },
    setPreset,
    setBand: (idx, val) => {
      if (idx < 0 || idx >= FREQS.length) return;
      state.eqPreset = 'custom';
      state.gains[idx] = clamp(val, -12, 12);
      applyEq();
    },
    setPreamp,
    setCustomPresets,
    getPresets,
    exportPresetCode,
    importPresetCode,
    setSpace,
    setSpaceConfig,
    setReverb,
    setReverbMode,
    setCrossfade: (on, sec) => {
      state.crossfade = Boolean(on);
      if (sec != null) state.crossfadeSec = clamp(sec, 1, 12);
    },
    setNormalization: (on) => {
      state.normalization = Boolean(on);
      applyNormalization();
    },
    setDucking,
    getState: () => state,
  };
})();

if (typeof window !== 'undefined') {
  window.AudioFX = AudioFX;
}
