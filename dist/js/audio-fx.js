const AudioFX = (() => {
  const FREQS = [60, 150, 400, 1000, 2400, 15000];
  const PRESETS = {
    neutral: { label: 'Нейтральный', gains: [0, 0, 0, 0, 0, 0] },
    bass: { label: 'Басы', gains: [7, 7, 5, 3, 1, 0] },
    treble: { label: 'Высокие', gains: [0, 0, 1, 3, 6, 7] },
    vocal: { label: 'Вокал', gains: [-2, 0, 3, 5, 4, 1] },
  };

  let ctx = null;
  let source = null;
  let filters = [];
  let panner = null;
  let dryGain = null;
  let wetGain = null;
  let convolver = null;
  let panTimer = null;

  let state = {
    speedMode: 'default', // 'slow' | 'default' | 'speed' | 'custom'
    customSpeed: 1.0,
    eqPreset: 'neutral',
    gains: [0, 0, 0, 0, 0, 0],
    spaceMode: 'normal', // 'normal' | '8d' | '16d'
    reverb: 0, // 0..100
  };

  function load() {
    try {
      const s = JSON.parse(localStorage.getItem('nexory_fx_v1') || '{}');
      if (s && typeof s === 'object') state = { ...state, ...s };
    } catch {}
    return state;
  }

  function save() {
    localStorage.setItem('nexory_fx_v1', JSON.stringify(state));
  }

  function buildImpulse(audioCtx, seconds = 2.2, decay = 2.6) {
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

  function attach(audioEl) {
    load();
    applySpeed(audioEl);
    if (ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      source = ctx.createMediaElementSource(audioEl);

      filters = FREQS.map((f, i) => {
        const bq = ctx.createBiquadFilter();
        bq.type = i === 0 ? 'lowshelf' : (i === FREQS.length - 1 ? 'highshelf' : 'peaking');
        bq.frequency.value = f;
        bq.Q.value = 1.0;
        bq.gain.value = state.gains[i] || 0;
        return bq;
      });

      panner = ctx.createStereoPanner();
      dryGain = ctx.createGain();
      wetGain = ctx.createGain();
      convolver = ctx.createConvolver();
      convolver.buffer = buildImpulse(ctx);

      let node = source;
      for (const f of filters) {
        node.connect(f);
        node = f;
      }
      node.connect(panner);
      panner.connect(dryGain);
      dryGain.connect(ctx.destination);

      panner.connect(convolver);
      convolver.connect(wetGain);
      wetGain.connect(ctx.destination);

      applyReverb();
      applySpace();
    } catch (e) {
      console.warn('WebAudio attach skipped:', e);
    }
  }

  function resumeIfNeeded() {
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  function applySpeed(audioEl) {
    if (!audioEl) return;
    let rate = 1.0;
    let pitch = true;
    if (state.speedMode === 'slow') { rate = 0.85; pitch = false; }
    else if (state.speedMode === 'speed') { rate = 1.18; pitch = false; }
    else if (state.speedMode === 'custom') { rate = state.customSpeed; pitch = false; }
    audioEl.playbackRate = rate;
    if ('preservesPitch' in audioEl) audioEl.preservesPitch = pitch;
  }

  function applyEq() {
    filters.forEach((f, i) => {
      f.gain.value = state.gains[i] || 0;
    });
  }

  function applyReverb() {
    if (!dryGain || !wetGain) return;
    const w = Math.max(0, Math.min(1, state.reverb / 100));
    wetGain.gain.value = w * 0.72;
    dryGain.gain.value = 1.0 - w * 0.22;
  }

  function applySpace() {
    if (panTimer) { cancelAnimationFrame(panTimer); panTimer = null; }
    if (!panner) return;
    if (state.spaceMode === 'normal') {
      panner.pan.value = 0;
      return;
    }
    const speed = state.spaceMode === '16d' ? 0.0022 : 0.0011;
    const tick = (t) => {
      if (state.spaceMode === 'normal') return;
      panner.pan.value = Math.sin(t * speed) * 0.85;
      panTimer = requestAnimationFrame(tick);
    };
    panTimer = requestAnimationFrame(tick);
  }

  function setSpeed(mode, audioEl, customVal) {
    state.speedMode = mode;
    if (customVal != null) state.customSpeed = customVal;
    applySpeed(audioEl);
  }

  function setPreset(key) {
    const p = PRESETS[key];
    if (!p) return;
    state.eqPreset = key;
    state.gains = [...p.gains];
    applyEq();
  }

  function setBand(idx, val) {
    state.eqPreset = 'custom';
    state.gains[idx] = Math.max(-12, Math.min(12, Number(val) || 0));
    applyEq();
  }

  function setSpace(mode) {
    state.spaceMode = mode;
    applySpace();
  }

  function setReverb(val) {
    state.reverb = Math.max(0, Math.min(100, Number(val) || 0));
    applyReverb();
  }

  return {
    FREQS,
    PRESETS,
    load,
    save,
    attach,
    resumeIfNeeded,
    applySpeed,
    setSpeed,
    setPreset,
    setBand,
    setSpace,
    setReverb,
    getState: () => state,
  };
})();
