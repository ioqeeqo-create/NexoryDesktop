const AudioFX = (() => {
  const FREQS = [60, 150, 400, 1000, 2400, 15000];
  const PRESETS = {
    neutral: { label: 'Нейтральный', gains: [0, 0, 0, 0, 0, 0] },
    bass: { label: 'Басы', gains: [7, 6, 4, 2, 1, 0] },
    treble: { label: 'Высокие', gains: [0, 0, 1, 3, 6, 7] },
    vocal: { label: 'Вокал', gains: [-2, 0, 3, 5, 4, 1] },
    electronic: { label: 'Электро', gains: [5, 3, -1, 1, 4, 6] },
  };

  let ctx = null;
  let decks = []; // [{ el, source, gain }]
  let activeDeckIdx = 0;
  let filters = [];
  let compressor = null;
  let normMakeup = null;
  let panner = null;
  let dryGain = null;
  let wetGain = null;
  let convolver = null;
  let analyser = null;
  let freqData = null;
  let panTimer = null;
  let masterVol = 0.9;

  let state = {
    speedMode: 'default', // slow | default | speed | custom
    customSpeed: 1.0,
    eqPreset: 'neutral',
    gains: [0, 0, 0, 0, 0, 0],
    spaceMode: 'normal', // normal | 8d | 16d
    reverb: 0, // 0..100
    crossfade: false,
    crossfadeSec: 4,
    normalization: false,
    outputDeviceId: 'default',
  };

  function load(fromObj) {
    if (fromObj && typeof fromObj === 'object') {
      state = { ...state, ...fromObj };
    } else {
      try {
        const s = JSON.parse(localStorage.getItem('nexory_fx_v2') || '{}');
        if (s && typeof s === 'object') state = { ...state, ...s };
      } catch {}
    }
    return state;
  }

  function save() {
    localStorage.setItem('nexory_fx_v2', JSON.stringify(state));
    if (window.NexoryDesktop?.dbSetKv) {
      window.NexoryDesktop.dbSetKv('audioFx', state).catch(() => {});
    }
  }

  function buildImpulse(audioCtx, seconds = 2.4, decay = 2.6) {
    const rate = audioCtx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = audioCtx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    return buf;
  }

  function attachDecks(deckA, deckB) {
    if (ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();

      const bus = ctx.createGain();
      bus.gain.value = 1.0;

      decks = [deckA, deckB].filter(Boolean).map((el, i) => {
        el.volume = masterVol;
        const source = ctx.createMediaElementSource(el);
        const gain = ctx.createGain();
        gain.gain.value = i === 0 ? 1.0 : 0.0;
        source.connect(gain);
        gain.connect(bus);
        return { el, source, gain };
      });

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
      convolver.buffer = buildImpulse(ctx);
      analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.78;
      freqData = new Uint8Array(analyser.frequencyBinCount);

      let node = bus;
      for (const f of filters) {
        node.connect(f);
        node = f;
      }
      node.connect(compressor);
      compressor.connect(normMakeup);
      normMakeup.connect(panner);

      panner.connect(dryGain);
      dryGain.connect(analyser);

      panner.connect(convolver);
      convolver.connect(wetGain);
      wetGain.connect(analyser);

      analyser.connect(ctx.destination);

      applyEq();
      applyNormalization();
      applyReverb();
      applySpace();
      applySpeedToAll();
      if (state.outputDeviceId && state.outputDeviceId !== 'default') {
        applyOutputDevice(state.outputDeviceId);
      }
    } catch (e) {
      console.warn('WebAudio attach failed:', e);
    }
  }

  function resumeIfNeeded() {
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  function getActiveDeck() {
    return decks[activeDeckIdx]?.el || document.getElementById('audio');
  }

  function getInactiveDeck() {
    return decks[activeDeckIdx === 0 ? 1 : 0]?.el || null;
  }

  function setMasterVolume(v) {
    masterVol = Math.max(0, Math.min(1, Number(v) || 0));
    for (const d of decks) {
      d.el.volume = masterVol;
    }
    const primary = document.getElementById('audio');
    if (primary) primary.volume = masterVol;
  }

  function applySpeed(el) {
    if (!el) return;
    let rate = 1.0;
    let pitch = true;
    if (state.speedMode === 'slow') { rate = 0.85; pitch = false; }
    else if (state.speedMode === 'speed') { rate = 1.18; pitch = false; }
    else if (state.speedMode === 'custom') { rate = Number(state.customSpeed) || 1.0; pitch = false; }
    el.playbackRate = rate;
    if ('preservesPitch' in el) el.preservesPitch = pitch;
  }

  function applySpeedToAll() {
    for (const d of decks) applySpeed(d.el);
  }

  function applyEq() {
    filters.forEach((f, i) => {
      f.gain.value = state.gains[i] || 0;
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

  function applyReverb() {
    if (!dryGain || !wetGain) return;
    const w = Math.max(0, Math.min(1, state.reverb / 100));
    wetGain.gain.value = w * 0.78;
    dryGain.gain.value = 1.0 - w * 0.25;
  }

  function applySpace() {
    if (panTimer) { cancelAnimationFrame(panTimer); panTimer = null; }
    if (!panner) return;
    if (state.spaceMode === 'normal') {
      panner.pan.value = 0;
      return;
    }
    const speed = state.spaceMode === '16d' ? 0.0024 : 0.00115;
    const tick = (t) => {
      if (state.spaceMode === 'normal') return;
      panner.pan.value = Math.sin(t * speed) * 0.88;
      panTimer = requestAnimationFrame(tick);
    };
    panTimer = requestAnimationFrame(tick);
  }

  async function listOutputDevices() {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    try {
      const devs = await navigator.mediaDevices.enumerateDevices();
      return devs
        .filter((d) => d.kind === 'audiooutput')
        .map((d) => ({ deviceId: d.deviceId, label: d.label || (d.deviceId === 'default' ? 'Системное устройство по умолчанию' : `Аудиовыход ${d.deviceId.slice(0, 6)}`) }));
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

  // Smooth crossfade transition between Deck A and Deck B
  async function crossfadeTo(url, autoplay = true) {
    resumeIfNeeded();
    if (!ctx || decks.length < 2 || !state.crossfade || getActiveDeck().paused) {
      const cur = getActiveDeck();
      const other = getInactiveDeck();
      if (other) {
        other.pause();
        other.removeAttribute('src');
      }
      if (decks[activeDeckIdx]?.gain && ctx) {
        decks[activeDeckIdx].gain.gain.cancelScheduledValues(ctx.currentTime);
        decks[activeDeckIdx].gain.gain.setValueAtTime(1.0, ctx.currentTime);
      }
      cur.src = url;
      applySpeed(cur);
      if (autoplay) await cur.play();
      return cur;
    }

    const dur = Math.max(0.8, Math.min(12, Number(state.crossfadeSec) || 4));
    const oldIdx = activeDeckIdx;
    const newIdx = activeDeckIdx === 0 ? 1 : 0;
    const oldDeck = decks[oldIdx];
    const newDeck = decks[newIdx];

    newDeck.el.src = url;
    newDeck.el.volume = masterVol;
    applySpeed(newDeck.el);

    const now = ctx.currentTime;
    newDeck.gain.gain.cancelScheduledValues(now);
    newDeck.gain.gain.setValueAtTime(0.001, now);
    oldDeck.gain.gain.cancelScheduledValues(now);
    oldDeck.gain.gain.setValueAtTime(oldDeck.gain.gain.value || 1.0, now);

    if (autoplay) await newDeck.el.play();

    newDeck.gain.gain.linearRampToValueAtTime(1.0, now + dur);
    oldDeck.gain.gain.linearRampToValueAtTime(0.0, now + dur);

    activeDeckIdx = newIdx;
    setTimeout(() => {
      if (activeDeckIdx === newIdx) {
        oldDeck.el.pause();
        oldDeck.el.currentTime = 0;
      }
    }, dur * 1000 + 180);

    return newDeck.el;
  }

  function getFrequencyBars(count = 48) {
    if (!analyser || !freqData) return null;
    analyser.getByteFrequencyData(freqData);
    const out = new Array(count);
    const step = Math.max(1, Math.floor(freqData.length / count));
    for (let i = 0; i < count; i++) {
      const v = freqData[Math.min(freqData.length - 1, Math.floor((i / count) * (freqData.length * 0.78)))] || 0;
      out[i] = Math.max(0.12, v / 255);
    }
    return out;
  }

  return {
    FREQS,
    PRESETS,
    load,
    save,
    attachDecks,
    resumeIfNeeded,
    getActiveDeck,
    getInactiveDeck,
    setMasterVolume,
    crossfadeTo,
    applySpeed,
    getFrequencyBars,
    listOutputDevices,
    applyOutputDevice,
    setSpeed: (mode, customVal) => {
      state.speedMode = mode;
      if (customVal != null) state.customSpeed = customVal;
      applySpeedToAll();
    },
    setPreset: (key) => {
      const p = PRESETS[key];
      if (!p) return;
      state.eqPreset = key;
      state.gains = [...p.gains];
      applyEq();
    },
    setBand: (idx, val) => {
      state.eqPreset = 'custom';
      state.gains[idx] = Math.max(-12, Math.min(12, Number(val) || 0));
      applyEq();
    },
    setSpace: (mode) => { state.spaceMode = mode; applySpace(); },
    setReverb: (val) => { state.reverb = Math.max(0, Math.min(100, Number(val) || 0)); applyReverb(); },
    setCrossfade: (on, sec) => {
      state.crossfade = Boolean(on);
      if (sec != null) state.crossfadeSec = Math.max(1, Math.min(12, Number(sec) || 4));
    },
    setNormalization: (on) => {
      state.normalization = Boolean(on);
      applyNormalization();
    },
    getState: () => state,
  };
})();
