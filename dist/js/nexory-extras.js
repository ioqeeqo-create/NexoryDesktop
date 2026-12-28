// ===== NEXORY EXTRAS: SLEEP TIMER, LYRICS QUOTE STUDIO, LISTENING STATS & SMART BACKUP =====
(() => {
  'use strict';

  const STYLE_ID = 'nexory-extras-styles';
  let deps = {
    getConfig: () => (typeof NexoryStore !== 'undefined' ? NexoryStore.get() : {}),
    patchConfig: (p) => { if (typeof NexoryStore !== 'undefined') NexoryStore.patch(p); },
    getCurrentTrack: () => null,
    getActiveAudio: () => null,
    getLyricsLines: () => [],
    playQueue: () => {},
    toast: () => {},
    applyAppearance: () => {},
    refreshAllViews: () => {},
  };

  // --- Sleep Timer State ---
  const sleepState = {
    mode: 'off', // 'off' | 'timer' | 'end_of_track'
    endAtMs: 0,
    totalSec: 0,
    tickId: null,
    savedVolume: null,
    fading: false,
    lastTrackKey: '',
  };

  // --- Quote Studio State ---
  const quoteState = {
    lines: [],
    selected: new Set(),
    theme: 'glass', // 'glass' | 'neon' | 'vinyl' | 'minimal'
    ratio: '1:1',   // '1:1' | '4:5'
    track: null,
    coverImg: null,
  };

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent = `
      #btn-dock-sleep {
        position: relative;
        width: auto !important;
        min-width: 32px;
        padding: 0 7px;
        gap: 5px;
      }
      #btn-dock-sleep.sleep-active {
        color: #c4b5fd !important;
        background: rgba(139, 92, 246, .18) !important;
        border-radius: 999px;
      }
      .sleep-badge-txt {
        font-family: var(--font-mono, monospace);
        font-size: 11px;
        font-weight: 700;
        letter-spacing: -.01em;
      }
      .sleep-badge-txt:empty { display: none; }

      .nx-ex-backdrop {
        position: fixed;
        inset: 0;
        z-index: 125;
        background: rgba(0, 0, 0, .64);
        backdrop-filter: blur(12px);
        display: none;
        align-items: center;
        justify-content: center;
        padding: 20px;
      }
      .nx-ex-backdrop.open { display: flex; animation: overlay-in .18s ease both; }
      .nx-ex-card {
        width: 100%;
        max-width: 520px;
        max-height: calc(100vh - 40px);
        overflow-y: auto;
        border-radius: 20px;
        background: hsl(var(--card));
        border: 1px solid var(--border-default);
        box-shadow: 0 28px 80px rgba(0, 0, 0, .72);
        padding: 20px 22px;
        display: flex;
        flex-direction: column;
        gap: 16px;
        color: var(--text-primary);
      }
      .nx-ex-card.wide { max-width: 880px; }
      .nx-ex-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }
      .nx-ex-title { font-size: 19px; font-weight: 700; letter-spacing: -.02em; }
      .nx-ex-sub { font-size: 12.5px; color: var(--text-tertiary); margin-top: 2px; }

      .nx-sleep-grid {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 8px;
      }
      .nx-sleep-opt {
        height: 44px;
        border-radius: 12px;
        background: hsl(var(--secondary));
        border: 1.5px solid var(--border-subtle);
        color: var(--text-primary);
        font-size: 13.5px;
        font-weight: 600;
        transition: background .14s ease, border-color .14s ease, transform .12s ease;
      }
      .nx-sleep-opt:hover { background: var(--bg-hover); }
      .nx-sleep-opt.active {
        background: hsl(var(--primary));
        color: hsl(var(--primary-foreground));
        border-color: hsl(var(--primary));
      }
      .nx-sleep-status {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 12px 14px;
        border-radius: 12px;
        background: rgba(139, 92, 246, .12);
        border: 1px solid rgba(139, 92, 246, .28);
        font-size: 13px;
      }

      /* Quote Studio */
      .nx-quote-grid {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 340px;
        gap: 18px;
        align-items: start;
      }
      @media (max-width: 780px) { .nx-quote-grid { grid-template-columns: 1fr; } }
      .nx-quote-lines {
        max-height: 310px;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding-right: 4px;
      }
      .nx-quote-line {
        text-align: left;
        padding: 9px 12px;
        border-radius: 10px;
        background: hsl(var(--secondary));
        border: 1.5px solid transparent;
        color: var(--text-secondary);
        font-size: 13.5px;
        line-height: 1.35;
        transition: background .12s ease, border-color .12s ease, color .12s ease;
      }
      .nx-quote-line:hover { color: var(--text-primary); background: var(--bg-hover); }
      .nx-quote-line.selected {
        background: hsl(var(--primary) / .16);
        border-color: hsl(var(--primary));
        color: var(--text-primary);
        font-weight: 600;
      }
      .nx-quote-canvas-wrap {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 12px;
      }
      #nx-quote-canvas {
        width: 100%;
        max-width: 340px;
        border-radius: 16px;
        box-shadow: 0 18px 48px rgba(0, 0, 0, .55);
        background: #0a0a0e;
      }

      /* Stats Dashboard */
      .nx-kpi-grid {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 10px;
      }
      @media (max-width: 700px) { .nx-kpi-grid { grid-template-columns: repeat(2, 1fr); } }
      .nx-kpi {
        padding: 14px 16px;
        border-radius: 14px;
        background: var(--bg-plate);
        border: 1px solid var(--border-subtle);
      }
      .nx-kpi-val {
        font-family: var(--font-display, var(--font));
        font-size: 24px;
        font-weight: 800;
        letter-spacing: -.03em;
        line-height: 1.1;
      }
      .nx-kpi-lbl { font-size: 11.5px; color: var(--text-tertiary); margin-top: 5px; }

      .nx-src-bar {
        display: flex;
        height: 10px;
        border-radius: 999px;
        overflow: hidden;
        background: hsl(var(--secondary));
        gap: 2px;
      }
      .nx-src-legend {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        font-size: 12px;
        color: var(--text-secondary);
        margin-top: 8px;
      }
      .nx-src-dot { width: 8px; height: 8px; border-radius: 999px; display: inline-block; margin-right: 5px; }

      .nx-stats-cols {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 14px;
      }
      @media (max-width: 720px) { .nx-stats-cols { grid-template-columns: 1fr; } }
      .nx-stats-box {
        padding: 14px 16px;
        border-radius: 14px;
        background: var(--bg-plate);
        border: 1px solid var(--border-subtle);
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .nx-artist-row { display: flex; flex-direction: column; gap: 4px; }
      .nx-artist-top { display: flex; justify-content: space-between; font-size: 13px; font-weight: 600; }
      .nx-artist-bar-bg { height: 6px; border-radius: 999px; background: hsl(var(--foreground) / .08); overflow: hidden; }
      .nx-artist-bar-fill { height: 100%; border-radius: 999px; background: hsl(var(--primary)); }

      .nx-mini-tr {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 6px 8px;
        border-radius: 10px;
        cursor: pointer;
        transition: background .12s ease;
      }
      .nx-mini-tr:hover { background: var(--bg-hover); }
      .nx-mini-tr img { width: 36px; height: 36px; border-radius: 7px; object-fit: cover; background: hsl(var(--secondary)); }
      .nx-mini-tr-info { flex: 1; min-width: 0; }
      .nx-mini-tr-t { font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .nx-mini-tr-a { font-size: 11.5px; color: var(--text-tertiary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    `;
    document.head.appendChild(st);
  }

  // ===== 1. SLEEP TIMER =====
  function updateSleepBadge() {
    const btn = $('btn-dock-sleep');
    const txt = $('dock-sleep-txt');
    if (!btn || !txt) return;
    if (sleepState.mode === 'off') {
      btn.classList.remove('sleep-active');
      txt.textContent = '';
      btn.title = 'Таймер сна';
    } else if (sleepState.mode === 'end_of_track') {
      btn.classList.add('sleep-active');
      txt.textContent = '1 трек';
      btn.title = 'Таймер сна: пауза после этого трека';
    } else {
      const left = Math.max(0, Math.ceil((sleepState.endAtMs - Date.now()) / 1000));
      const m = Math.floor(left / 60);
      const s = String(left % 60).padStart(2, '0');
      btn.classList.add('sleep-active');
      txt.textContent = `${m}:${s}`;
      btn.title = `Таймер сна: осталось ${m}:${s}`;
    }
    const statusEl = $('nx-sleep-status-text');
    if (statusEl) {
      if (sleepState.mode === 'off') statusEl.textContent = 'Таймер выключен';
      else if (sleepState.mode === 'end_of_track') statusEl.textContent = 'Пауза сразу после окончания текущего трека';
      else {
        const left = Math.max(0, Math.ceil((sleepState.endAtMs - Date.now()) / 1000));
        statusEl.textContent = `Осталось ${Math.floor(left / 60)} мин ${String(left % 60).padStart(2, '0')} с (плавное затухание за 10 с)`;
      }
    }
  }

  function clearSleepTimer(silent = false) {
    if (sleepState.tickId) {
      clearInterval(sleepState.tickId);
      sleepState.tickId = null;
    }
    if (sleepState.savedVolume != null) {
      const a = deps.getActiveAudio();
      if (a) a.volume = sleepState.savedVolume;
      sleepState.savedVolume = null;
    }
    sleepState.mode = 'off';
    sleepState.endAtMs = 0;
    sleepState.fading = false;
    updateSleepBadge();
    if (!silent) deps.toast('Таймер сна отключён');
  }

  function finishSleepTimer() {
    const a = deps.getActiveAudio();
    const restoreVol = sleepState.savedVolume != null ? sleepState.savedVolume : (a ? a.volume : 1);
    if (a) {
      try { a.pause(); } catch {}
      setTimeout(() => { try { a.volume = restoreVol; } catch {} }, 120);
    }
    sleepState.savedVolume = null;
    clearSleepTimer(true);
    deps.toast('🌙 Таймер сна: музыка поставлена на паузу');
  }

  function setSleepMinutes(mins) {
    clearSleepTimer(true);
    if (!mins || mins <= 0) {
      deps.toast('Таймер сна отключён');
      return;
    }
    sleepState.mode = 'timer';
    sleepState.totalSec = mins * 60;
    sleepState.endAtMs = Date.now() + mins * 60 * 1000;
    sleepState.fading = false;
    sleepState.tickId = setInterval(() => {
      const remMs = sleepState.endAtMs - Date.now();
      const a = deps.getActiveAudio();
      if (remMs <= 0) {
        finishSleepTimer();
        return;
      }
      if (remMs <= 10000 && a && !a.paused) {
        if (sleepState.savedVolume == null) sleepState.savedVolume = a.volume;
        sleepState.fading = true;
        const factor = Math.max(0.02, remMs / 10000);
        a.volume = Math.max(0, Math.min(1, sleepState.savedVolume * factor));
      }
      updateSleepBadge();
    }, 300);
    updateSleepBadge();
    deps.toast(`🌙 Таймер сна установлен на ${mins} мин`);
  }

  function setSleepEndOfTrack() {
    clearSleepTimer(true);
    const tr = deps.getCurrentTrack();
    sleepState.mode = 'end_of_track';
    sleepState.lastTrackKey = tr ? `${tr.source}:${tr.id}` : '';
    sleepState.tickId = setInterval(() => {
      const cur = deps.getCurrentTrack();
      const k = cur ? `${cur.source}:${cur.id}` : '';
      const a = deps.getActiveAudio();
      if (sleepState.lastTrackKey && k && k !== sleepState.lastTrackKey) {
        finishSleepTimer();
        return;
      }
      if (a && a.duration > 10 && !a.paused) {
        const rem = a.duration - a.currentTime;
        if (rem <= 6 && rem > 0) {
          if (sleepState.savedVolume == null) sleepState.savedVolume = a.volume;
          a.volume = Math.max(0.02, sleepState.savedVolume * (rem / 6));
        }
        if (rem <= 0.35) {
          finishSleepTimer();
        }
      }
      updateSleepBadge();
    }, 300);
    updateSleepBadge();
    deps.toast('🌙 Пауза после завершения текущего трека');
  }

  function openSleepTimer() {
    injectStyles();
    let bd = $('nx-sleep-modal');
    if (!bd) {
      bd = document.createElement('div');
      bd.id = 'nx-sleep-modal';
      bd.className = 'nx-ex-backdrop';
      bd.innerHTML = `
        <div class="nx-ex-card">
          <div class="nx-ex-head">
            <div>
              <div class="nx-ex-title">Таймер сна</div>
              <div class="nx-ex-sub">Плавное затухание громкости за 10 секунд до паузы</div>
            </div>
            <button class="icon-action" id="nx-sleep-close">✕</button>
          </div>
          <div class="nx-sleep-status">
            <span id="nx-sleep-status-text">Таймер выключен</span>
            <button class="btn-secondary" id="nx-sleep-off" style="height:28px;font-size:12px">Выключить</button>
          </div>
          <div class="nx-sleep-grid" id="nx-sleep-presets">
            <button class="nx-sleep-opt" data-smin="10">10 мин</button>
            <button class="nx-sleep-opt" data-smin="15">15 мин</button>
            <button class="nx-sleep-opt" data-smin="30">30 мин</button>
            <button class="nx-sleep-opt" data-smin="45">45 мин</button>
            <button class="nx-sleep-opt" data-smin="60">60 мин</button>
            <button class="nx-sleep-opt" data-smode="eot">После трека</button>
          </div>
        </div>
      `;
      document.body.appendChild(bd);
      bd.addEventListener('click', (e) => { if (e.target === bd) bd.classList.remove('open'); });
      $('nx-sleep-close').onclick = () => bd.classList.remove('open');
      $('nx-sleep-off').onclick = () => { clearSleepTimer(false); bd.classList.remove('open'); };
      $('nx-sleep-presets').onclick = (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.smode === 'eot') setSleepEndOfTrack();
        else if (b.dataset.smin) setSleepMinutes(Number(b.dataset.smin));
        bd.classList.remove('open');
      };
    }
    updateSleepBadge();
    bd.classList.add('open');
  }

  // ===== 2. LYRICS QUOTE CARD STUDIO =====
  function wrapText(ctx, text, maxWidth) {
    const words = String(text || '').split(/\s+/);
    const out = [];
    let cur = '';
    for (const w of words) {
      const test = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(test).width > maxWidth && cur) {
        out.push(cur);
        cur = w;
      } else {
        cur = test;
      }
    }
    if (cur) out.push(cur);
    return out;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
  }

  function renderQuoteCanvas() {
    const canvas = $('nx-quote-canvas');
    if (!canvas) return;
    const W = 1080;
    const H = quoteState.ratio === '4:5' ? 1350 : 1080;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const tr = quoteState.track || {};
    const picked = Array.from(quoteState.selected)
      .sort((a, b) => a - b)
      .map((i) => quoteState.lines[i])
      .filter(Boolean);
    const displayLines = picked.length ? picked : [tr.title || 'Музыка говорит за тебя'];

    // Background
    ctx.fillStyle = '#09090d';
    ctx.fillRect(0, 0, W, H);

    if (quoteState.theme === 'minimal') {
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#121218');
      g.addColorStop(1, '#050507');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    } else if (quoteState.coverImg) {
      ctx.save();
      ctx.filter = quoteState.theme === 'neon' ? 'blur(72px) saturate(2.1) brightness(0.65)' : 'blur(64px) saturate(1.45) brightness(0.48)';
      const scale = Math.max(W / quoteState.coverImg.width, H / quoteState.coverImg.height) * 1.25;
      const dw = quoteState.coverImg.width * scale;
      const dh = quoteState.coverImg.height * scale;
      ctx.drawImage(quoteState.coverImg, (W - dw) / 2, (H - dh) / 2, dw, dh);
      ctx.restore();
    } else {
      const g = ctx.createRadialGradient(W * 0.25, H * 0.2, 40, W * 0.5, H * 0.5, W * 0.9);
      g.addColorStop(0, '#4c1d95');
      g.addColorStop(0.55, '#1e1b4b');
      g.addColorStop(1, '#09090d');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }

    // Subtle dark vignette for crisp readability
    const vig = ctx.createLinearGradient(0, 0, 0, H);
    vig.addColorStop(0, 'rgba(0,0,0,0.22)');
    vig.addColorStop(1, 'rgba(0,0,0,0.62)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    // Glass inner card
    const pad = 76;
    const cardW = W - pad * 2;
    const cardH = H - pad * 2;
    ctx.save();
    roundRectPath(ctx, pad, pad, cardW, cardH, 46);
    ctx.fillStyle = quoteState.theme === 'minimal' ? 'rgba(255,255,255,0.04)' : 'rgba(14,14,20,0.44)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = quoteState.theme === 'neon' ? 'rgba(196,181,253,0.42)' : 'rgba(255,255,255,0.14)';
    ctx.stroke();
    ctx.restore();

    // Header: Cover + Track Info
    const innerX = pad + 64;
    const headerY = pad + 64;
    const covSz = 112;
    ctx.save();
    roundRectPath(ctx, innerX, headerY, covSz, covSz, quoteState.theme === 'vinyl' ? covSz / 2 : 22);
    ctx.clip();
    if (quoteState.coverImg) {
      ctx.drawImage(quoteState.coverImg, innerX, headerY, covSz, covSz);
    } else {
      ctx.fillStyle = '#22222c';
      ctx.fillRect(innerX, headerY, covSz, covSz);
    }
    ctx.restore();

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 38px "YS Display", "YS Text", sans-serif';
    const titleStr = String(tr.title || 'Без названия').slice(0, 34);
    ctx.fillText(titleStr, innerX + covSz + 30, headerY + 52);

    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.font = '500 28px "YS Text", sans-serif';
    const artistStr = String(tr.artist || '—').slice(0, 40);
    ctx.fillText(artistStr, innerX + covSz + 30, headerY + 94);

    // Quote Body (auto-sized)
    const maxTextW = cardW - 128;
    const totalChars = displayLines.join(' ').length;
    const fontSize = totalChars > 130 ? 44 : (totalChars > 80 ? 52 : 62);
    const lineH = Math.round(fontSize * 1.28);
    ctx.font = `800 ${fontSize}px "YS Display", "YS Text", sans-serif`;

    const wrapped = [];
    for (const l of displayLines) {
      wrapped.push(...wrapText(ctx, l, maxTextW));
    }
    const blockH = wrapped.length * lineH;
    const availTop = headerY + covSz + 52;
    const availBottom = pad + cardH - 110;
    let y = availTop + Math.max(0, (availBottom - availTop - blockH) / 2) + fontSize * 0.85;

    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 18;
    for (const wl of wrapped.slice(0, 8)) {
      ctx.fillText(wl, innerX, y);
      y += lineH;
    }
    ctx.shadowBlur = 0;

    // Footer watermark
    ctx.fillStyle = 'rgba(255,255,255,0.46)';
    ctx.font = '600 24px "YS Text", sans-serif';
    ctx.fillText('NEXORY DESKTOP', innerX, pad + cardH - 52);
  }

  function loadQuoteCover(url) {
    quoteState.coverImg = null;
    if (!url) { renderQuoteCanvas(); return; }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => { quoteState.coverImg = img; renderQuoteCanvas(); };
    img.onerror = () => { quoteState.coverImg = null; renderQuoteCanvas(); };
    img.src = url;
  }

  function openQuoteStudio() {
    injectStyles();
    const tr = deps.getCurrentTrack();
    if (!tr) { deps.toast('Сначала включи трек'); return; }
    const lines = deps.getLyricsLines();
    quoteState.track = tr;
    quoteState.lines = lines.length ? lines : [`${tr.title} — ${tr.artist}`];
    quoteState.selected = new Set([0, ...(quoteState.lines.length > 1 ? [1] : [])]);

    let bd = $('nx-quote-modal');
    if (!bd) {
      bd = document.createElement('div');
      bd.id = 'nx-quote-modal';
      bd.className = 'nx-ex-backdrop';
      bd.innerHTML = `
        <div class="nx-ex-card wide">
          <div class="nx-ex-head">
            <div>
              <div class="nx-ex-title">Студия карточки-цитаты</div>
              <div class="nx-ex-sub">Выбери до 4 строк текста — скопируй картинку в буфер или сохрани PNG</div>
            </div>
            <button class="icon-action" id="nx-quote-close">✕</button>
          </div>
          <div class="nx-quote-grid">
            <div style="display:flex;flex-direction:column;gap:12px">
              <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
                <div class="seg-grid" id="nx-quote-themes">
                  <button class="seg-btn active" data-qt="glass">Стекло</button>
                  <button class="seg-btn" data-qt="neon">Неон</button>
                  <button class="seg-btn" data-qt="vinyl">Винил</button>
                  <button class="seg-btn" data-qt="minimal">Минимал</button>
                </div>
                <div class="seg-grid" id="nx-quote-ratio">
                  <button class="seg-btn active" data-qr="1:1">1:1</button>
                  <button class="seg-btn" data-qr="4:5">4:5</button>
                </div>
              </div>
              <div class="nx-quote-lines" id="nx-quote-lines"></div>
            </div>
            <div class="nx-quote-canvas-wrap">
              <canvas id="nx-quote-canvas" width="1080" height="1080"></canvas>
              <div style="display:flex;gap:8px;width:100%">
                <button class="btn-primary-pill" id="nx-quote-copy" style="flex:1">Копировать PNG</button>
                <button class="btn-secondary" id="nx-quote-save" style="flex:1">Скачать PNG</button>
              </div>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(bd);
      bd.addEventListener('click', (e) => { if (e.target === bd) bd.classList.remove('open'); });
      $('nx-quote-close').onclick = () => bd.classList.remove('open');
      $('nx-quote-themes').onclick = (e) => {
        const b = e.target.closest('[data-qt]');
        if (!b) return;
        quoteState.theme = b.dataset.qt;
        Array.from($('nx-quote-themes').children).forEach((x) => x.classList.toggle('active', x === b));
        renderQuoteCanvas();
      };
      $('nx-quote-ratio').onclick = (e) => {
        const b = e.target.closest('[data-qr]');
        if (!b) return;
        quoteState.ratio = b.dataset.qr;
        Array.from($('nx-quote-ratio').children).forEach((x) => x.classList.toggle('active', x === b));
        renderQuoteCanvas();
      };
      $('nx-quote-copy').onclick = async () => {
        const canvas = $('nx-quote-canvas');
        if (!canvas) return;
        try {
          const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
          if (blob && navigator.clipboard && window.ClipboardItem) {
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
            deps.toast('Карточка-цитата скопирована в буфер');
            return;
          }
        } catch {}
        deps.toast('Нажми «Скачать PNG» (буфер недоступен)');
      };
      $('nx-quote-save').onclick = () => {
        const canvas = $('nx-quote-canvas');
        if (!canvas) return;
        const a = document.createElement('a');
        a.download = `nexory-quote-${Date.now()}.png`;
        a.href = canvas.toDataURL('image/png');
        a.click();
        deps.toast('Карточка сохранена в PNG');
      };
    }

    const listEl = $('nx-quote-lines');
    const renderLinesList = () => {
      listEl.innerHTML = quoteState.lines.map((l, idx) => `
        <button type="button" class="nx-quote-line ${quoteState.selected.has(idx) ? 'selected' : ''}" data-qi="${idx}">${esc(l)}</button>
      `).join('');
    };
    listEl.onclick = (e) => {
      const b = e.target.closest('[data-qi]');
      if (!b) return;
      const idx = Number(b.dataset.qi);
      if (quoteState.selected.has(idx)) {
        if (quoteState.selected.size > 1) quoteState.selected.delete(idx);
      } else {
        if (quoteState.selected.size >= 4) {
          const first = quoteState.selected.values().next().value;
          quoteState.selected.delete(first);
        }
        quoteState.selected.add(idx);
      }
      renderLinesList();
      renderQuoteCanvas();
    };
    renderLinesList();
    loadQuoteCover(tr.cover || '');
    bd.classList.add('open');
  }

  // ===== 3. PERSONAL LISTENING STATS («ИТОГИ NEXORY») =====
  function openStatsModal() {
    injectStyles();
    const cfg = deps.getConfig() || {};
    const recent = Array.isArray(cfg.recent) ? cfg.recent : [];
    const likes = Array.isArray(cfg.likes) ? cfg.likes : [];
    const playlists = Array.isArray(cfg.playlists) ? cfg.playlists : [];
    const listenSec = Number(cfg.listenSeconds || 0);
    const hrs = Math.floor(listenSec / 3600);
    const mins = Math.floor((listenSec % 3600) / 60);
    const timeLabel = hrs > 0 ? `${hrs} ч ${mins} м` : `${mins} мин`;

    // Source distribution
    const allPool = [...recent, ...likes];
    const srcCounts = { yandex: 0, vk: 0, soundcloud: 0, local: 0 };
    for (const t of allPool) {
      const s = t?.source || 'local';
      if (s in srcCounts) srcCounts[s]++;
      else srcCounts.local++;
    }
    const srcTotal = Math.max(1, Object.values(srcCounts).reduce((a, b) => a + b, 0));

    // Top artists
    const artistMap = new Map();
    for (const t of [...recent, ...likes]) {
      const name = String(t?.artist || '').split(',')[0].trim();
      if (!name || name === '—') continue;
      artistMap.set(name, (artistMap.get(name) || 0) + 1);
    }
    const topArtists = Array.from(artistMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
    const maxArt = topArtists[0]?.[1] || 1;

    // Forgotten favorites (liked tracks not in last 15 recent)
    const recent15 = new Set(recent.slice(0, 15).map((t) => `${t.source}:${t.id}`));
    const forgotten = likes.filter((t) => !recent15.has(`${t.source}:${t.id}`)).slice(0, 5);

    let bd = $('nx-stats-modal');
    if (!bd) {
      bd = document.createElement('div');
      bd.id = 'nx-stats-modal';
      bd.className = 'nx-ex-backdrop';
      bd.innerHTML = `<div class="nx-ex-card wide" id="nx-stats-body"></div>`;
      document.body.appendChild(bd);
      bd.addEventListener('click', (e) => { if (e.target === bd) bd.classList.remove('open'); });
    }

    const body = $('nx-stats-body');
    body.innerHTML = `
      <div class="nx-ex-head">
        <div>
          <div class="nx-ex-title">Итоги Nexory</div>
          <div class="nx-ex-sub">Твоя локальная статистика прослушиваний без облаков и слежки</div>
        </div>
        <button class="icon-action" id="nx-stats-close">✕</button>
      </div>

      <div class="nx-kpi-grid">
        <div class="nx-kpi"><div class="nx-kpi-val">${esc(timeLabel)}</div><div class="nx-kpi-lbl">В эфире</div></div>
        <div class="nx-kpi"><div class="nx-kpi-val">${recent.length}</div><div class="nx-kpi-lbl">Недавних треков</div></div>
        <div class="nx-kpi"><div class="nx-kpi-val">${likes.length}</div><div class="nx-kpi-lbl">В «Любимых»</div></div>
        <div class="nx-kpi"><div class="nx-kpi-val">${playlists.length}</div><div class="nx-kpi-lbl">Плейлистов</div></div>
      </div>

      <div class="nx-stats-box">
        <div style="font-size:13px;font-weight:700">Источники музыки</div>
        <div class="nx-src-bar">
          ${srcCounts.yandex ? `<div style="width:${(srcCounts.yandex / srcTotal * 100).toFixed(1)}%;background:#facc15"></div>` : ''}
          ${srcCounts.vk ? `<div style="width:${(srcCounts.vk / srcTotal * 100).toFixed(1)}%;background:#3b82f6"></div>` : ''}
          ${srcCounts.soundcloud ? `<div style="width:${(srcCounts.soundcloud / srcTotal * 100).toFixed(1)}%;background:#f97316"></div>` : ''}
          ${srcCounts.local ? `<div style="width:${(srcCounts.local / srcTotal * 100).toFixed(1)}%;background:#34d399"></div>` : ''}
        </div>
        <div class="nx-src-legend">
          <span><i class="nx-src-dot" style="background:#facc15"></i>Яндекс: ${srcCounts.yandex}</span>
          <span><i class="nx-src-dot" style="background:#3b82f6"></i>VK: ${srcCounts.vk}</span>
          <span><i class="nx-src-dot" style="background:#f97316"></i>SoundCloud: ${srcCounts.soundcloud}</span>
          <span><i class="nx-src-dot" style="background:#34d399"></i>Локальные: ${srcCounts.local}</span>
        </div>
      </div>

      <div class="nx-stats-cols">
        <div class="nx-stats-box">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span style="font-size:13.5px;font-weight:700">Топ исполнителей</span>
            ${recent.length ? `<button class="btn-secondary" id="nx-stats-play-mix" style="height:26px;font-size:11.5px">▶ Мой микс</button>` : ''}
          </div>
          ${topArtists.length ? topArtists.map(([name, cnt]) => `
            <div class="nx-artist-row">
              <div class="nx-artist-top"><span>${esc(name)}</span><span style="color:var(--text-tertiary)">${cnt}</span></div>
              <div class="nx-artist-bar-bg"><div class="nx-artist-bar-fill" style="width:${Math.round(cnt / maxArt * 100)}%"></div></div>
            </div>
          `).join('') : '<div style="font-size:12.5px;color:var(--text-tertiary)">Послушай несколько треков, чтобы увидеть топ</div>'}
        </div>

        <div class="nx-stats-box">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span style="font-size:13.5px;font-weight:700">Забытые любимые</span>
            ${forgotten.length ? `<button class="btn-secondary" id="nx-stats-play-forgotten" style="height:26px;font-size:11.5px">▶ Вспомнить</button>` : ''}
          </div>
          ${forgotten.length ? forgotten.map((t, idx) => `
            <div class="nx-mini-tr" data-fidx="${idx}">
              <img src="${esc(t.cover || 'assets/images/nexory-icon.png')}" alt="" />
              <div class="nx-mini-tr-info">
                <div class="nx-mini-tr-t">${esc(t.title)}</div>
                <div class="nx-mini-tr-a">${esc(t.artist)}</div>
              </div>
            </div>
          `).join('') : '<div style="font-size:12.5px;color:var(--text-tertiary)">Ставь лайки трекам — здесь появятся те, что давно не включались</div>'}
        </div>
      </div>
    `;

    $('nx-stats-close').onclick = () => bd.classList.remove('open');
    if ($('nx-stats-play-mix')) {
      $('nx-stats-play-mix').onclick = () => {
        deps.playQueue(recent.slice(0, 25), 0, false, 'Мой микс');
        bd.classList.remove('open');
      };
    }
    if ($('nx-stats-play-forgotten')) {
      $('nx-stats-play-forgotten').onclick = () => {
        deps.playQueue(forgotten, 0, false, 'Забытые любимые');
        bd.classList.remove('open');
      };
    }
    body.querySelectorAll('[data-fidx]').forEach((el) => {
      el.onclick = () => {
        const i = Number(el.dataset.fidx);
        if (forgotten[i]) {
          deps.playQueue(forgotten, i, false, 'Забытые любимые');
          bd.classList.remove('open');
        }
      };
    });

    bd.classList.add('open');
  }

  // ===== 4. SMART PROFILE BACKUP / RESTORE (ZERO TOKENS LEAKED) =====
  function exportBackup() {
    const cfg = { ...(deps.getConfig() || {}) };
    // Strip credentials so backup file is safe to store/share
    delete cfg.yandexToken;
    delete cfg.vkToken;
    delete cfg.scClientId;
    delete cfg.gatewaySecret;
    const payload = {
      format: 'nexory-backup-v1',
      exportedAt: new Date().toISOString(),
      config: cfg,
      audioFx: window.AudioFX?.getState ? window.AudioFX.getState() : null,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `nexory-profile-${new Date().toISOString().slice(0, 10)}.nexory-backup.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    deps.toast('Бэкап профиля сохранён (без токенов)');
  }

  function importBackupFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const cfg = parsed.config || parsed;
        if (!cfg || typeof cfg !== 'object') throw new Error('Неверный формат файла');
        // Never overwrite user's live tokens from a backup
        delete cfg.yandexToken;
        delete cfg.vkToken;
        delete cfg.scClientId;
        delete cfg.gatewaySecret;
        deps.patchConfig(cfg);
        deps.applyAppearance();
        deps.refreshAllViews();
        deps.toast('Профиль успешно восстановлен из бэкапа');
      } catch (err) {
        deps.toast(`Ошибка импорта: ${err.message || err}`);
      }
    };
    reader.readAsText(file);
  }

  // ===== INIT =====
  function init(newDeps = {}) {
    deps = { ...deps, ...newDeps };
    injectStyles();

    const sleepBtn = $('btn-dock-sleep');
    if (sleepBtn) sleepBtn.onclick = openSleepTimer;

    const statsBtn = $('rail-stats-btn');
    if (statsBtn) statsBtn.onclick = openStatsModal;

    const quoteBtn = $('btn-ly-quote-card');
    if (quoteBtn) {
      quoteBtn.onclick = () => {
        $('lyrics-ctx-popover')?.classList.remove('open');
        openQuoteStudio();
      };
    }

    const expBtn = $('btn-backup-export');
    if (expBtn) expBtn.onclick = exportBackup;

    const impBtn = $('btn-backup-import');
    const impInp = $('file-backup-import');
    if (impBtn && impInp) {
      impBtn.onclick = () => impInp.click();
      impInp.onchange = () => {
        if (impInp.files?.[0]) importBackupFile(impInp.files[0]);
        impInp.value = '';
      };
    }
  }

  window.NexoryExtras = {
    init,
    openSleepTimer,
    openQuoteStudio,
    openStatsModal,
    exportBackup,
  };
})();
