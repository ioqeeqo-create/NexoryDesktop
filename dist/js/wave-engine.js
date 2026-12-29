// Authentic 1:1 Dotify 2D Dot-Matrix Wave & Dithered Ambient Glow Engine
const DotifyWaveEngine = (() => {
  const MOODS = [
    { id: 'default', label: 'Мой вкус', tint: '#D8DEDB' },
    { id: 'chill', label: 'Спокойная', tint: '#A9C6BA' },
    { id: 'happy', label: 'Весёлая', tint: '#E2C29C' },
    { id: 'sleep', label: 'Сон', tint: '#ABB2D2' },
    { id: 'hype', label: 'Хайп', tint: '#B8B2E1' },
    { id: 'night', label: 'Ночь', tint: '#9EB9D0' },
    { id: 'sad', label: 'Грустная', tint: '#B8ADCA' },
    { id: 'rage', label: 'Рейдж', tint: '#D4A19B' },
    { id: 'focus', label: 'Фокус', tint: '#D2D8CE' },
    { id: 'summer', label: 'Лето', tint: '#D9C494' },
    { id: 'niche', label: 'Нишевое', tint: '#B4B99A' },
    { id: 'iceberg', label: 'Айсберг', tint: '#ADD2D6' },
    { id: 'unknown', label: 'Незнакомое', tint: '#A6B5C9' },
    { id: 'workout', label: 'Энергия', tint: '#E3AE8C' },
    { id: 'study', label: 'Учёба', tint: '#B6C9A9' },
    { id: 'winter', label: 'Зимнее', tint: '#BFD8EA' },
  ];

  const PARAMS = ['tempo', 'drift', 'breath', 'twist', 'tilt', 'power', 'bend', 'cut', 'grain', 'fall', 'ripple', 'height', 'pulse', 'bridge'];

  const SHAPES = {
    default: { tempo: .78, drift: .32, breath: .19, twist: .17, tilt: -.08, power: 2, bend: .19, cut: 0, grain: 0, fall: 0, ripple: .1, height: 1.45, pulse: .14, bridge: .23, lobes: [[-.88, .12, .43, .34, 1], [-.42, -.14, .42, .38, 1], [.02, .1, .4, .32, 1], [.52, -.1, .38, .36, 1], [.94, .17, .34, .28, 1], [.18, -.35, .24, .22, .35]] },
    chill: { tempo: .48, drift: .25, breath: .16, twist: .09, tilt: -.08, power: 2, bend: .17, cut: 0, grain: 0, fall: 0, ripple: .1, height: 1.42, pulse: .06, bridge: .23, lobes: [[-.86, .04, .51, .25, 1], [-.4, -.02, .56, .31, 1], [.04, .04, .54, .3, 1], [.52, -.02, .5, .3, 1], [.98, .06, .38, .23, 1], [.15, -.2, .28, .2, .16]] },
    happy: { tempo: 1.03, drift: .36, breath: .25, twist: .17, tilt: -.06, power: 2, bend: .25, cut: 0, grain: 0, fall: 0, ripple: .1, height: 1.48, pulse: .2, bridge: .17, lobes: [[-.94, .26, .33, .31, 1], [-.5, -.1, .35, .37, 1], [-.03, -.27, .41, .35, 1], [.48, -.1, .36, .36, 1], [.92, .24, .33, .29, 1], [.05, .18, .23, .23, .3]] },
    sleep: { tempo: .28, drift: .17, breath: .15, twist: .06, tilt: 0, power: 2, bend: .11, cut: 0, grain: 0, fall: 0, ripple: .025, height: 1.55, pulse: .04, bridge: .08, lobes: [[-.92, .16, .53, .18, 1], [-.46, .1, .56, .23, 1], [0, .13, .58, .23, 1], [.5, .1, .55, .22, 1], [.98, .17, .4, .16, 1], [.12, -.18, .2, .14, .05]] },
    hype: { tempo: 1.65, drift: .4, breath: .27, twist: .23, tilt: -.08, power: 2.5, bend: .28, cut: 0, grain: 0, fall: 0, ripple: .23, height: 1.42, pulse: .34, bridge: .06, lobes: [[-.97, .24, .31, .28, 1], [-.58, -.25, .33, .37, 1], [-.08, .28, .35, .3, 1], [.35, -.22, .33, .4, 1], [.87, .1, .36, .32, 1], [.11, -.44, .21, .2, .42]] },
    night: { tempo: .56, drift: .23, breath: .16, twist: .15, tilt: -.22, power: 2, bend: .19, cut: .44, grain: 0, fall: 0, ripple: .1, height: 1.56, pulse: .08, bridge: .12, lobes: [[-.9, .19, .39, .32, 1], [-.47, -.03, .43, .37, 1], [.02, -.08, .43, .36, 1], [.52, .05, .4, .33, 1], [.96, .27, .3, .23, 1], [.1, -.36, .28, .24, .44]] },
    sad: { tempo: .5, drift: .24, breath: .17, twist: .12, tilt: .14, power: 2, bend: .17, cut: 0, grain: 0, fall: .24, ripple: .1, height: 1.42, pulse: .07, bridge: .12, lobes: [[-.72, -.18, .3, .37, 1], [-.35, .03, .31, .44, 1], [.05, .24, .3, .43, 1], [.45, .05, .29, .38, 1], [.78, .3, .24, .28, 1], [.13, -.42, .24, .21, .34]] },
    rage: { tempo: 1.4, drift: .23, breath: .21, twist: .12, tilt: -.08, power: 3.8, bend: .17, cut: 0, grain: 0, fall: 0, ripple: .18, height: 1.45, pulse: .3, bridge: .16, lobes: [[-.96, .13, .3, .25, 1], [-.5, -.18, .36, .32, 1], [-.03, .1, .35, .29, 1], [.43, -.17, .32, .33, 1], [.91, .18, .3, .23, 1], [.1, -.41, .25, .19, .23]] },
    focus: { tempo: .67, drift: .16, breath: .12, twist: .04, tilt: 0, power: 3, bend: .08, cut: 0, grain: 0, fall: 0, ripple: .035, height: 1.6, pulse: .07, bridge: .1, lobes: [[-1, .02, .39, .15, 1], [-.55, 0, .43, .2, 1], [-.07, 0, .44, .22, 1], [.42, 0, .44, .2, 1], [.93, .02, .4, .15, 1], [.13, -.2, .2, .1, .04]] },
    summer: { tempo: .78, drift: .38, breath: .22, twist: .18, tilt: -.1, power: 2, bend: .24, cut: 0, grain: 0, fall: 0, ripple: .1, height: 1.44, pulse: .13, bridge: .2, lobes: [[-.96, .2, .38, .29, 1], [-.48, -.08, .44, .36, 1], [.02, -.12, .46, .39, 1], [.55, .1, .42, .33, 1], [.99, .21, .3, .25, 1], [.35, -.35, .28, .21, .37]] },
    niche: { tempo: .87, drift: .43, breath: .21, twist: .24, tilt: .08, power: 2.6, bend: .27, cut: .28, grain: .18, fall: 0, ripple: .1, height: 1.42, pulse: .15, bridge: .04, lobes: [[-1, -.17, .27, .28, 1], [-.56, .23, .33, .27, 1], [-.12, -.2, .38, .38, 1], [.39, .25, .31, .29, 1], [.92, -.1, .31, .3, 1], [.55, -.39, .24, .21, .55]] },
    iceberg: { tempo: .44, drift: .2, breath: .15, twist: .1, tilt: -.17, power: 3.2, bend: .13, cut: .16, grain: 0, fall: 0, ripple: .025, height: 1.56, pulse: .07, bridge: .1, lobes: [[-.93, .19, .35, .23, 1], [-.5, -.08, .4, .3, 1], [-.04, -.25, .35, .34, 1], [.43, .06, .4, .3, 1], [.94, .22, .34, .22, 1], [.28, -.42, .23, .18, .38]] },
    unknown: { tempo: .72, drift: .39, breath: .2, twist: .22, tilt: .12, power: 2.4, bend: .24, cut: .22, grain: .12, fall: 0, ripple: .13, height: 1.46, pulse: .16, bridge: .08, lobes: [[-.95, -.12, .32, .3, 1], [-.52, .18, .36, .31, 1], [-.06, -.15, .39, .36, 1], [.44, .2, .34, .32, 1], [.93, -.08, .3, .27, 1], [.42, -.38, .25, .21, .45]] },
    workout: { tempo: 1.52, drift: .34, breath: .28, twist: .19, tilt: -.1, power: 2.8, bend: .26, cut: 0, grain: 0, fall: 0, ripple: .22, height: 1.43, pulse: .32, bridge: .14, lobes: [[-.96, .18, .32, .29, 1], [-.53, -.22, .35, .38, 1], [-.04, .21, .37, .32, 1], [.41, -.2, .34, .39, 1], [.9, .14, .34, .3, 1], [.08, -.42, .23, .2, .38]] },
    study: { tempo: .58, drift: .19, breath: .14, twist: .06, tilt: -.03, power: 2.4, bend: .12, cut: 0, grain: 0, fall: 0, ripple: .05, height: 1.54, pulse: .07, bridge: .16, lobes: [[-.94, .06, .45, .2, 1], [-.48, -.03, .48, .24, 1], [0, .04, .49, .25, 1], [.48, -.03, .47, .24, 1], [.94, .07, .41, .19, 1], [.14, -.22, .22, .15, .1]] },
    winter: { tempo: .42, drift: .21, breath: .16, twist: .11, tilt: -.14, power: 3.4, bend: .14, cut: .12, grain: .06, fall: .16, ripple: .04, height: 1.55, pulse: .08, bridge: .11, lobes: [[-.91, .16, .36, .24, 1], [-.48, -.06, .41, .31, 1], [-.02, -.2, .37, .35, 1], [.45, .07, .39, .3, 1], [.93, .21, .33, .22, 1], [.24, -.4, .24, .18, .35]] },
  };

  const BUCKETS = 64;
  const AMP = 0.25 + 0.7 * 0.95;
  const lerp = (a, b, u) => a + (b - a) * u;
  const smooth = (a, b, x) => {
    const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return u * u * (3 - 2 * u);
  };
  const hexToRgb = (hex) => ({
    r: parseInt(hex.slice(1, 3), 16),
    g: parseInt(hex.slice(3, 5), 16),
    b: parseInt(hex.slice(5, 7), 16),
  });
  const lerpRgb = (a, b, u) => ({ r: lerp(a.r, b.r, u), g: lerp(a.g, b.g, u), b: lerp(a.b, b.b, u) });
  const moodTint = (id) => hexToRgb((MOODS.find((m) => m.id === id) || MOODS[0]).tint);

  function hslToRgb(h, s, l) {
    s /= 100; l /= 100;
    const k = (n) => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return { r: Math.round(f(0) * 255), g: Math.round(f(8) * 255), b: Math.round(f(4) * 255) };
  }

  function readPrimaryTheme() {
    const root = document.documentElement;
    const raw = getComputedStyle(root).getPropertyValue('--primary').match(/[\d.]+/g);
    const primary = raw && raw.length >= 3 ? hslToRgb(+raw[0], +raw[1], +raw[2]) : { r: 255, g: 255, b: 255 };
    return { primary, dark: !root.classList.contains('light') };
  }

  function paintAmbientGlow(canvas, tintHex) {
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const w = Math.round(canvas.clientWidth * dpr);
    const h = Math.round(canvas.clientHeight * dpr);
    if (!w || !h) return;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { r, g, b } = hexToRgb(tintHex);
    const img = ctx.createImageData(w, h);
    const data = img.data;
    const cx = 0.78 * w;
    const cy = 0.44 * h;
    const rx = 0.28 * w;
    const ry = 0.46 * h;
    for (let y = 0; y < h; y++) {
      const dy = (y - cy) / ry;
      for (let x = Math.max(0, Math.floor(cx - rx)); x < w; x++) {
        const dx = (x - cx) / rx;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d >= 1) continue;
        const alpha = 0.105 * (1 - d * d * (3 - 2 * d)) * 255 + (Math.random() - 0.5);
        const idx = 4 * (y * w + x);
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = Math.max(0, Math.round(alpha));
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  function mount(waveCanvas, glowCanvas, getPlaying, getPerfPolicy) {
    const ctx = waveCanvas.getContext('2d');
    let colorCacheKey = '';
    const colorCache = new Map();
    let cachedTheme = readPrimaryTheme();
    let rafId = 0;
    let paintedOnce = false;
    let lastDrawTs = 0;
    const getColor = (rgb, key) => {
      let c = colorCache.get(key);
      if (!c) {
        const s = Math.floor(key / BUCKETS) / BUCKETS;
        const a = (key % BUCKETS) / BUCKETS;
        c = `rgba(${Math.round(rgb.r * s)},${Math.round(rgb.g * s)},${Math.round(rgb.b * s)},${a.toFixed(3)})`;
        colorCache.set(key, c);
      }
      return c;
    };

    const st = {
      from: SHAPES.default,
      to: SHAPES.default,
      fromColor: moodTint('default'),
      toColor: moodTint('default'),
      target: 'default',
      morph: 1,
      phase: 1.2,
      scatter: 0,
      scatteredTarget: 0,
    };

    let width = 0, height = 0;
    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      width = waveCanvas.clientWidth || 440;
      height = waveCanvas.clientHeight || 290;
      waveCanvas.width = Math.round(width * dpr);
      waveCanvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cachedTheme = readPrimaryTheme();
      const m = MOODS.find((x) => x.id === st.target) || MOODS[0];
      paintAmbientGlow(glowCanvas, m.tint);
      paintedOnce = false;
      wake();
    };
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(resize).observe(waveCanvas);

    function blendedShape() {
      const u = smooth(0, 1, st.morph);
      const out = {};
      for (const p of PARAMS) out[p] = lerp(st.from[p], st.to[p], u);
      out.lobes = st.to.lobes.map((l, i) => l.map((v, j) => lerp(st.from.lobes[i][j], v, u)));
      return out;
    }

    function setMood(id) {
      if (!SHAPES[id] || id === st.target) return;
      st.from = blendedShape();
      st.fromColor = lerpRgb(st.fromColor, st.toColor, smooth(0, 1, st.morph));
      st.to = SHAPES[id];
      st.toColor = moodTint(id);
      st.target = id;
      st.morph = 0;
      const m = MOODS.find((x) => x.id === id) || MOODS[0];
      paintAmbientGlow(glowCanvas, m.tint);
      paintedOnce = false;
      wake();
    }

    function setScattered(on) {
      st.scatteredTarget = on ? 1 : 0;
      wake();
    }

    function refreshTheme() {
      cachedTheme = readPrimaryTheme();
      colorCacheKey = '';
      paintedOnce = false;
      wake();
    }

    function wake() {
      if (rafId) return;
      last = performance.now();
      rafId = requestAnimationFrame(frame);
    }

    let last = performance.now();
    function frame(now) {
      rafId = 0;
      const policy = typeof getPerfPolicy === 'function'
        ? (getPerfPolicy() || { paused: false, fps: 30, staticOnly: false })
        : { paused: false, fps: 30, staticOnly: false };

      const visibleOnScreen = !document.hidden && waveCanvas.offsetParent !== null && width > 0 && height > 0;
      if (!visibleOnScreen || (policy.paused && paintedOnce)) {
        return; // 0% GPU/CPU when hidden, unfocused, or on another tab!
      }
      if (policy.staticOnly && paintedOnce) {
        return; // Gaming mode: 1 crisp static frame, zero continuous rAF!
      }

      const targetFps = Math.max(1, Number(policy.fps) || 30);
      const minInterval = 1000 / targetFps;
      if (paintedOnce && (now - lastDrawTs) < (minInterval - 1.5)) {
        rafId = requestAnimationFrame(frame);
        return;
      }
      lastDrawTs = now;

      const dt = Math.min(0.05, (now - last) * 0.001);
      last = now;
      const playing = getPlaying();
      if (st.morph < 1) st.morph = Math.min(1, st.morph + dt * 1.4);
      st.scatter += (st.scatteredTarget - st.scatter) * Math.min(1, dt * 6);

      const shape = blendedShape();
      if (!policy.staticOnly) {
        st.phase += dt * shape.tempo * (playing ? 1.55 : 0.72);
      }

      const theme = cachedTheme;
      const moodCol = lerpRgb(st.fromColor, st.toColor, smooth(0, 1, st.morph));
      const tint = lerpRgb(theme.primary, moodCol, 0.45);
      const ck = `${Math.round(tint.r)},${Math.round(tint.g)},${Math.round(tint.b)}`;
      if (ck !== colorCacheKey) { colorCache.clear(); colorCacheKey = ck; }

      ctx.clearRect(0, 0, width, height);

      // Field evaluator from Dotify view-CVxqHNBJ.js
      const tilt = shape.tilt + Math.sin(0.33 * st.phase) * shape.twist * AMP;
      const cs = Math.cos(tilt), sn = Math.sin(tilt);
      const driftX = Math.sin(0.51 * st.phase) * shape.drift * AMP * 0.65;
      const breath = 1 + Math.sin(1.2 * st.phase) * shape.breath * AMP;
      const lobes = shape.lobes.map(([lx, ly, rx, ry, w], idx) => ({
        x: lx + Math.sin(st.phase * (0.76 + 0.06 * idx) + 1.8 * idx) * shape.drift * AMP * 0.9,
        y: ly + Math.cos(st.phase * (0.87 + 0.04 * idx) + 1.4 * idx) * shape.drift * AMP,
        ix: 1 / (rx * breath * 1.12),
        iy: 1 / (ry * breath * 1.12),
        w: w * (1 + Math.sin(2.4 * st.phase - 0.9 * idx) * shape.pulse * AMP),
      }));
      const isSq = shape.power === 2;

      const evalField = (nx, ny) => {
        const cx = nx * cs - ny * sn - driftX;
        const cy = (nx * sn + ny * cs) / shape.height - Math.sin(2.1 * cx + 0.75 * st.phase) * shape.bend * AMP + Math.sin(3.7 * cx - 0.5 * st.phase) * shape.fall * AMP;
        let d = 0;
        for (const l of lobes) {
          const ax = Math.abs((cx - l.x) * l.ix);
          const ay = Math.abs((cy - l.y) * l.iy);
          const dist = isSq ? ax * ax + ay * ay : Math.pow(ax, shape.power) + Math.pow(ay, shape.power);
          d += Math.exp(-1.3 * dist) * l.w;
        }
        d += shape.bridge * Math.exp(-1.1 * (cx * cx + cy * cy * 1.5));
        const cutY = 1.8 * (cy - 0.08);
        d -= shape.cut * Math.exp(-5 * (cx * cx + cutY * cutY));
        d *= 1 + Math.sin(5.5 * cx + 1.9 * st.phase) * shape.ripple * AMP * 0.28;
        return smooth(0.13, 0.93, d);
      };

      const cell = width / 56;
      const rows = Math.ceil(height / cell);
      const paths = new Map();
      for (let r = 0; r < rows; r++) {
        const py = cell * (r + 0.23);
        const sy = py / height;
        const fadeY = smooth(0, 0.16, sy) * smooth(1, 0.78, sy);
        if (fadeY <= 0) continue;
        for (let c = 0; c < 56; c++) {
          const px = cell * (c + 0.23);
          const sx = px / width;
          const fadeX = smooth(0, 0.08, sx) * smooth(1, 0.92, sx);
          if (fadeX <= 0) continue;
          const grainHash = Math.abs(43758.5453 * Math.sin(12.9898 * c + 78.233 * r)) % 1;
          const nx = 3.18 * (sx - 0.5) * (1 - 0.08 * st.scatter) + Math.sin(5 * sy + st.phase) * st.scatter * 0.12;
          const ny = 2.42 * (sy - 0.46) * (1 + 0.06 * st.scatter) + Math.sin(4 * sx - 0.8 * st.phase) * st.scatter * 0.08;
          const v = evalField(nx, ny) * (1 - shape.grain * grainHash);
          if (v < 0.018) continue;

          const ux = 1122 * sx, uy = 615 * sy;
          const shimmer = 0.5 + 0.5 * Math.sin(0.008 * ux - 0.004 * uy - 1.9 * st.phase);
          const alpha = smooth(0.015, 0.38, v) * (0.59 + 0.39 * v) * fadeY * fadeX;
          const rad = 0.4 * cell * Math.pow(v, 0.66) * (1 + 0.0385 * Math.sin(1.7 * st.phase + 0.006 * ux));
          const jx = px + 1.61 * Math.sin(0.9 * st.phase + 0.009 * uy) * width / 1122;
          const jy = py + 1.61 * Math.cos(0.7 * st.phase + 0.009 * ux) * height / 615;
          const shade = theme.dark ? 0.74 + 0.18 * v + 0.18 * shimmer : 0.42 + 0.18 * (1 - shimmer);
          const aKey = Math.min(63, Math.round(alpha * BUCKETS));
          if (!aKey) continue;
          const key = Math.min(63, Math.round(shade * BUCKETS)) * BUCKETS + aKey;
          let path = paths.get(key);
          if (!path) { path = new Path2D(); paths.set(key, path); }
          path.moveTo(jx + rad, jy);
          path.arc(jx, jy, rad, 0, Math.PI * 2);
        }
      }
      for (const [k, p] of paths) {
        ctx.fillStyle = getColor(tint, k);
        ctx.fill(p);
      }
      paintedOnce = true;
      if (!policy.staticOnly && !policy.paused) {
        rafId = requestAnimationFrame(frame);
      }
    }
    resize();

    return { setMood, setScattered, resize, wake, refreshTheme };
  }

  function getMood(id) {
    return MOODS.find((m) => m.id === id) || MOODS[0];
  }

  return { MOODS, WAVE_MOODS: MOODS, SHAPES, getMood, mount };
})();

if (typeof window !== 'undefined') {
  window.DotifyWaveEngine = DotifyWaveEngine;
  window.WAVE_MOODS = DotifyWaveEngine.MOODS;
}
