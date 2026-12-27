window.NexoryMiniPlayer = (() => {
  'use strict';

  const FALLBACK_ART = 'assets/images/nexory-icon.png';
  const STYLE_ID = 'nexory-miniplayer-styles';
  const DEFAULT_TINT = 'rgba(255, 255, 255, 0.06)';
  const DEFAULT_PROG_TINT = 'rgba(255, 255, 255, 0.22)';
  const MAX_TINT_CACHE = 64;

  const state = {
    deps: {},
    initialized: false,
    layout: 'wide',
    playing: false,
    repeat: 'off',
    shuffle: false,
    curSec: 0,
    durSec: 0,
    scrubbing: false,
    lastTrackKey: '',
    tintCache: new Map(),
    tintReqSeq: 0,
    resizeBound: false,
    dockTooltipAbort: null,
  };

  function el(id) {
    return document.getElementById(id);
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function fmtTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const whole = Math.floor(sec);
    const m = Math.floor(whole / 60);
    const s = whole % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function detectLayout(w, h) {
    if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return 'wide';
    if (w > h * 1.8) return 'wide';
    if (h > w * 1.15) return 'tall';
    return 'square';
  }

  function injectStyles() {
    if (el(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      /* ===== Nexory 3-Layout Mini-Player & Dock Seek Tooltip ===== */
      #mini-window {
        position: fixed;
        inset: 0;
        z-index: 95;
        overflow: hidden;
        background: hsl(var(--card, 0 0% 5%));
        color: var(--text-primary, #fafafa);
        box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.1);
        user-select: none;
        -webkit-user-select: none;
        transition: border-radius 220ms cubic-bezier(0.22, 1, 0.36, 1), background-color 300ms ease;
      }
      #mini-window [data-no-drag],
      #mini-window .mini-seek,
      #mini-window .mini-ctrls,
      #mini-window .mini-hover-actions,
      #mini-window button {
        -webkit-app-region: no-drag;
      }

      .mini-bg-tint {
        position: absolute;
        inset: 0;
        z-index: 0;
        background: var(--mini-tint, ${DEFAULT_TINT});
        pointer-events: none;
        transition: background-color 360ms ease;
      }
      .mini-bg-prog {
        position: absolute;
        top: 0;
        bottom: 0;
        left: 0;
        width: 0%;
        z-index: 1;
        background: var(--mini-tint-prog, ${DEFAULT_PROG_TINT});
        pointer-events: none;
        transition: width 220ms linear, background-color 360ms ease, opacity 220ms ease;
      }
      .mini-scrim {
        display: none;
        position: absolute;
        inset: 0;
        z-index: 3;
        pointer-events: none;
        background: linear-gradient(
          to top,
          rgba(0, 0, 0, 0.92) 0%,
          rgba(0, 0, 0, 0.45) 48%,
          rgba(0, 0, 0, 0.04) 100%
        );
      }

      .mini-cover-box {
        position: relative;
        z-index: 2;
        overflow: hidden;
        flex-shrink: 0;
        background: hsl(var(--secondary, 0 0% 8%));
        pointer-events: none;
      }
      .mini-cover-box img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }

      .mini-body {
        position: relative;
        z-index: 5;
        min-width: 0;
      }
      .mini-meta {
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: 2px;
        min-width: 0;
        pointer-events: none;
      }
      #mini-title {
        font-size: 13.5px;
        font-weight: 600;
        line-height: 1.25;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      #mini-artist {
        font-size: 11.5px;
        line-height: 1.25;
        color: var(--text-secondary, rgba(255, 255, 255, 0.68));
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      @keyframes mini-track-slide {
        0% { opacity: 0; transform: translateY(4px); }
        100% { opacity: 1; transform: translateY(0); }
      }
      .mini-meta.animate-in #mini-title,
      .mini-meta.animate-in #mini-artist {
        animation: mini-track-slide 280ms cubic-bezier(0.22, 1, 0.36, 1) both;
      }

      .mini-controls-area {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 4px;
      }
      .mini-ctrls {
        display: flex;
        align-items: center;
        gap: 2px;
      }
      .mini-ctrl-btn {
        position: relative;
        width: 28px;
        height: 28px;
        border-radius: 999px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        color: hsl(var(--foreground, 0 0% 98%) / 0.68);
        transition: color 140ms ease, background-color 140ms ease, transform 120ms ease, opacity 140ms ease;
      }
      .mini-ctrl-btn:hover {
        color: var(--text-primary, #fff);
        background: rgba(255, 255, 255, 0.1);
      }
      .mini-ctrl-btn:active {
        transform: scale(0.88);
      }
      .mini-ctrl-btn.active {
        color: hsl(var(--primary, 0 0% 100%));
      }
      .mini-ctrl-btn.play-main {
        width: 32px;
        height: 32px;
        color: var(--text-primary, #fff);
      }
      .mini-ctrl-btn.play-main .ico {
        width: 17px;
        height: 17px;
      }
      .mini-ctrl-btn .ico-sm {
        width: 14px;
        height: 14px;
      }
      .mini-repeat-one {
        position: absolute;
        top: 2px;
        right: 2px;
        min-width: 11px;
        height: 11px;
        padding: 0 2px;
        border-radius: 999px;
        background: hsl(var(--primary, 0 0% 100%));
        color: hsl(var(--primary-foreground, 0 0% 0%));
        font-size: 8px;
        font-weight: 800;
        line-height: 11px;
        text-align: center;
        opacity: 0;
        transform: scale(0.6);
        pointer-events: none;
        transition: opacity 140ms ease, transform 140ms ease;
      }
      .mini-ctrl-btn[data-repeat="one"] .mini-repeat-one {
        opacity: 1;
        transform: scale(1);
      }

      /* Interactive Seekbar */
      .mini-seek-row {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .mini-time {
        display: none;
        font-size: 10.5px;
        font-variant-numeric: tabular-nums;
        color: var(--text-tertiary, rgba(255, 255, 255, 0.48));
        min-width: 28px;
        pointer-events: none;
      }
      .mini-time.right {
        text-align: right;
      }
      .mini-seek {
        position: relative;
        flex: 1;
        height: 14px;
        display: flex;
        align-items: center;
        cursor: pointer;
        touch-action: none;
      }
      .mini-seek-track {
        width: 100%;
        height: 4px;
        border-radius: 999px;
        overflow: hidden;
        background: hsl(var(--foreground, 0 0% 98%) / 0.14);
        transition: height 140ms ease, background-color 140ms ease;
      }
      .mini-seek:hover .mini-seek-track,
      #mini-window.scrubbing .mini-seek-track {
        height: 6px;
        background: hsl(var(--foreground, 0 0% 98%) / 0.24);
      }
      #mini-progress-fill {
        height: 100%;
        width: 0%;
        border-radius: 999px;
        background: var(--mini-tint-fill, hsl(var(--primary, 0 0% 100%)));
        pointer-events: none;
      }

      /* Hover Top-Right Layout Preset & Expand Quick Actions */
      .mini-hover-actions {
        position: absolute;
        top: 6px;
        right: 12px;
        z-index: 30;
        display: flex;
        align-items: center;
        gap: 2px;
        padding: 3px;
        border-radius: 999px;
        background: rgba(12, 12, 16, 0.78);
        border: 1px solid rgba(255, 255, 255, 0.14);
        backdrop-filter: blur(14px);
        opacity: 0;
        transform: translateY(-4px);
        pointer-events: none;
        transition: opacity 180ms ease, transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
      }
      #mini-window:hover .mini-hover-actions,
      #mini-window:focus-within .mini-hover-actions {
        opacity: 1;
        transform: translateY(0);
        pointer-events: auto;
      }
      .mini-act-btn {
        width: 22px;
        height: 20px;
        border-radius: 999px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        color: rgba(255, 255, 255, 0.68);
        transition: color 130ms ease, background-color 130ms ease, transform 110ms ease;
      }
      .mini-act-btn:hover {
        color: #fff;
        background: rgba(255, 255, 255, 0.14);
      }
      .mini-act-btn.active {
        background: #fff;
        color: #09090b;
      }
      .mini-act-btn:active {
        transform: scale(0.9);
      }

      /* ===== LAYOUT 1: WIDE (Horizontal Pill) ===== */
      #mini-window[data-layout="wide"] {
        border-radius: 999px;
        padding: 0 16px;
        gap: 12px;
        align-items: center;
      }
      #mini-window[data-layout="wide"] .mini-bg-prog {
        opacity: 1;
      }
      #mini-window[data-layout="wide"] .mini-cover-box {
        width: 46px;
        height: 46px;
        border-radius: 8px;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35);
      }
      #mini-window[data-layout="wide"] .mini-body {
        flex: 1;
        display: flex;
        align-items: center;
        gap: 12px;
        pointer-events: none;
      }
      #mini-window[data-layout="wide"] .mini-controls-area {
        flex-shrink: 0;
        pointer-events: auto;
        transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
      }
      #mini-window[data-layout="wide"]:hover .mini-controls-area {
        transform: translateY(6px);
      }
      #mini-window[data-layout="wide"] .mini-seek-row {
        width: 172px;
      }
      #mini-window[data-layout="wide"] .mini-hover-actions {
        top: 5px;
        right: 18px;
      }
      @media (max-width: 330px) {
        #mini-window[data-layout="wide"] { padding: 0 10px; gap: 8px; }
        #mini-window[data-layout="wide"] .mini-cover-box { width: 38px; height: 38px; }
        #mini-window[data-layout="wide"] [data-mini-ctrl="repeat"],
        #mini-window[data-layout="wide"] [data-mini-ctrl="shuffle"] { display: none; }
        #mini-window[data-layout="wide"] .mini-seek-row { width: 96px; }
      }
      @media (max-width: 245px) {
        #mini-window[data-layout="wide"] .mini-meta { display: none; }
      }

      /* ===== LAYOUT 2: SQUARE (Full-Bleed Cover + Hover Reveal) ===== */
      #mini-window[data-layout="square"] {
        border-radius: 24px;
        padding: 0;
        gap: 0;
        background: #000;
      }
      #mini-window[data-layout="square"] .mini-bg-tint {
        display: none;
      }
      #mini-window[data-layout="square"] .mini-bg-prog {
        z-index: 2;
        opacity: 0.22;
      }
      #mini-window[data-layout="square"] .mini-scrim {
        display: block;
      }
      #mini-window[data-layout="square"] .mini-cover-box {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        border-radius: inherit;
        opacity: 0.92;
      }
      #mini-window[data-layout="square"] .mini-body {
        position: absolute;
        inset: 0;
        pointer-events: none;
      }
      #mini-window[data-layout="square"] .mini-meta {
        position: absolute;
        left: 16px;
        right: 16px;
        bottom: 20px;
        transition: bottom 260ms cubic-bezier(0.22, 1, 0.36, 1);
      }
      #mini-window[data-layout="square"] #mini-title {
        color: #fff;
        font-size: 16px;
        font-weight: 700;
        text-shadow: 0 2px 10px rgba(0, 0, 0, 0.5);
      }
      #mini-window[data-layout="square"] #mini-artist {
        color: rgba(255, 255, 255, 0.82);
        font-size: 13px;
      }
      #mini-window[data-layout="square"]:hover .mini-meta,
      #mini-window[data-layout="square"].scrubbing .mini-meta {
        bottom: 72px;
      }
      #mini-window[data-layout="square"] .mini-controls-area {
        position: absolute;
        inset: 0;
        pointer-events: none;
      }
      #mini-window[data-layout="square"] .mini-ctrls {
        position: absolute;
        left: 12px;
        right: 12px;
        bottom: 18px;
        justify-content: center;
        gap: 8px;
        opacity: 0;
        pointer-events: none;
        transition: opacity 220ms ease;
      }
      #mini-window[data-layout="square"] .mini-ctrl-btn {
        color: rgba(255, 255, 255, 0.78);
        width: 32px;
        height: 32px;
      }
      #mini-window[data-layout="square"] .mini-ctrl-btn:hover,
      #mini-window[data-layout="square"] .mini-ctrl-btn.active {
        color: #fff;
      }
      #mini-window[data-layout="square"] .mini-ctrl-btn.play-main {
        width: 38px;
        height: 38px;
        color: #fff;
      }
      #mini-window[data-layout="square"] .mini-ctrl-btn.play-main .ico {
        width: 21px;
        height: 21px;
      }
      #mini-window[data-layout="square"] .mini-seek-row {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        padding-top: 8px;
        opacity: 0;
        pointer-events: none;
        transition: opacity 220ms ease;
      }
      #mini-window[data-layout="square"] .mini-seek {
        height: 12px;
        align-items: flex-end;
      }
      #mini-window[data-layout="square"] .mini-seek-track {
        border-radius: 0;
        height: 4px;
        background: rgba(255, 255, 255, 0.22);
      }
      #mini-window[data-layout="square"] .mini-seek:hover .mini-seek-track,
      #mini-window[data-layout="square"].scrubbing .mini-seek-track {
        height: 6px;
      }
      #mini-window[data-layout="square"] #mini-progress-fill {
        border-radius: 0;
      }
      #mini-window[data-layout="square"]:hover .mini-ctrls,
      #mini-window[data-layout="square"].scrubbing .mini-ctrls,
      #mini-window[data-layout="square"]:hover .mini-seek-row,
      #mini-window[data-layout="square"].scrubbing .mini-seek-row {
        opacity: 1;
        pointer-events: auto;
      }
      #mini-window[data-layout="square"] .mini-hover-actions {
        top: 10px;
        right: 10px;
      }

      /* ===== LAYOUT 3: TALL (Cover on Top + Meta + Seekbar w/ m:ss + Full Transport) ===== */
      #mini-window[data-layout="tall"] {
        flex-direction: column;
        align-items: stretch;
        padding: 0;
        gap: 0;
        border-radius: 24px;
      }
      #mini-window[data-layout="tall"] .mini-bg-prog {
        opacity: 0.22;
      }
      #mini-window[data-layout="tall"] .mini-cover-box {
        flex: 1;
        min-height: 0;
        margin: 12px 12px 0;
        border-radius: 14px;
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.36);
      }
      #mini-window[data-layout="tall"] .mini-body {
        flex-shrink: 0;
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 12px 16px 14px;
      }
      #mini-window[data-layout="tall"] #mini-title {
        font-size: 15.5px;
        font-weight: 600;
      }
      #mini-window[data-layout="tall"] #mini-artist {
        font-size: 12.5px;
      }
      #mini-window[data-layout="tall"] .mini-controls-area {
        flex-direction: column-reverse;
        align-items: stretch;
        gap: 8px;
      }
      #mini-window[data-layout="tall"] .mini-seek-row {
        width: 100%;
      }
      #mini-window[data-layout="tall"] .mini-time {
        display: inline-block;
      }
      #mini-window[data-layout="tall"] .mini-ctrls {
        justify-content: space-between;
      }
      #mini-window[data-layout="tall"] .mini-ctrl-btn {
        width: 34px;
        height: 34px;
      }
      #mini-window[data-layout="tall"] .mini-ctrl-btn.play-main {
        width: 40px;
        height: 40px;
      }
      #mini-window[data-layout="tall"] .mini-ctrl-btn.play-main .ico {
        width: 21px;
        height: 21px;
      }
      #mini-window[data-layout="tall"] .mini-hover-actions {
        top: 18px;
        right: 18px;
      }

      /* ===== Dock Hover Seek Tooltip ===== */
      #dock-seek-tooltip {
        position: fixed;
        z-index: 105;
        padding: 4px 8px;
        border-radius: 7px;
        background: hsl(var(--popover, 0 0% 6%) / 0.96);
        border: 1px solid var(--border-default, rgba(255, 255, 255, 0.14));
        backdrop-filter: blur(16px);
        color: var(--text-primary, #fff);
        font-size: 11.5px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        line-height: 1.2;
        white-space: nowrap;
        pointer-events: none;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.48);
        opacity: 0;
        transform: translate(-50%, 4px);
        transition: opacity 120ms ease, transform 120ms ease;
      }
      #dock-seek-tooltip.visible {
        opacity: 1;
        transform: translate(-50%, 0);
      }
    `;
    document.head.appendChild(style);
  }

  function renderMiniWindowDom() {
    const win = el('mini-window');
    if (!win) return;

    const existingTitle = el('mini-title')?.textContent || 'Nexory';
    const existingArtist = el('mini-artist')?.textContent || '—';
    const existingCover = el('mini-cover-img')?.getAttribute('src') || FALLBACK_ART;

    win.innerHTML = `
      <div class="mini-bg-tint" id="mini-bg-tint"></div>
      <div class="mini-bg-prog" id="mini-bg-prog"></div>
      <div class="mini-scrim"></div>
      <div class="mini-cover-box">
        <img id="mini-cover-img" src="${existingCover.replace(/"/g, '&quot;')}" alt="" />
      </div>
      <div class="mini-hover-actions" data-no-drag="true">
        <button class="mini-act-btn" type="button" data-mini-layout="wide" data-no-drag="true" title="Широкий (Wide)">
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">
            <rect x="1.5" y="5" width="13" height="6" rx="3"/>
          </svg>
        </button>
        <button class="mini-act-btn" type="button" data-mini-layout="square" data-no-drag="true" title="Квадратный (Square)">
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">
            <rect x="3" y="3" width="10" height="10" rx="2.5"/>
          </svg>
        </button>
        <button class="mini-act-btn" type="button" data-mini-layout="tall" data-no-drag="true" title="Вертикальный (Tall)">
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">
            <rect x="4.5" y="1.5" width="7" height="13" rx="2.2"/>
          </svg>
        </button>
        <button class="mini-act-btn" id="mini-expand" type="button" data-mini-action="expand" data-no-drag="true" title="Вернуться в полное окно">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" stroke-linecap="round"/>
          </svg>
        </button>
      </div>
      <div class="mini-body">
        <div class="mini-meta" id="mini-meta">
          <div class="mini-title" id="mini-title"></div>
          <div class="mini-artist" id="mini-artist"></div>
        </div>
        <div class="mini-controls-area" data-no-drag="true">
          <div class="mini-ctrls" data-no-drag="true">
            <button class="mini-ctrl-btn" id="mini-repeat" type="button" data-mini-ctrl="repeat" data-repeat="off" data-no-drag="true" title="Повтор">
              <span class="ico ico-sm ico-repeat"></span>
              <span class="mini-repeat-one">1</span>
            </button>
            <button class="mini-ctrl-btn" id="mini-prev" type="button" data-mini-ctrl="prev" data-no-drag="true" title="Предыдущий">
              <span class="ico ico-sm ico-prev"></span>
            </button>
            <button class="mini-ctrl-btn play-main" id="mini-play" type="button" data-mini-ctrl="play" data-no-drag="true" title="Плей / Пауза">
              <span class="ico ico-play" id="mini-play-ico"></span>
            </button>
            <button class="mini-ctrl-btn" id="mini-next" type="button" data-mini-ctrl="next" data-no-drag="true" title="Следующий">
              <span class="ico ico-sm ico-next"></span>
            </button>
            <button class="mini-ctrl-btn" id="mini-shuffle" type="button" data-mini-ctrl="shuffle" data-no-drag="true" title="Вперемешку">
              <span class="ico ico-sm ico-shuffle"></span>
            </button>
          </div>
          <div class="mini-seek-row" data-no-drag="true">
            <span class="mini-time" id="mini-cur-time">0:00</span>
            <div class="mini-seek" id="mini-seek" data-no-drag="true">
              <div class="mini-seek-track">
                <div class="mini-progress-fill" id="mini-progress-fill"></div>
              </div>
            </div>
            <span class="mini-time right" id="mini-dur-time">0:00</span>
          </div>
        </div>
      </div>
    `;

    el('mini-title').textContent = existingTitle;
    el('mini-artist').textContent = existingArtist;

    const coverImg = el('mini-cover-img');
    coverImg.onerror = () => {
      if (coverImg.getAttribute('src') !== FALLBACK_ART) {
        coverImg.src = FALLBACK_ART;
      }
    };

    bindMiniWindowEvents(win);
  }

  function bindMiniWindowEvents(win) {
    const preventDragMouseDown = (e) => {
      if (e.button === 0 && e.target.closest('[data-no-drag], .mini-seek, .mini-ctrls, .mini-hover-actions, button')) {
        e.stopPropagation();
      }
    };
    win.addEventListener('mousedown', preventDragMouseDown, true);

    const bindCtrl = (selector, handler) => {
      const btn = win.querySelector(selector);
      if (!btn) return;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (typeof handler === 'function') handler();
      });
    };

    bindCtrl('[data-mini-ctrl="play"]', () => state.deps.onPlayPause?.());
    bindCtrl('[data-mini-ctrl="next"]', () => state.deps.onNext?.());
    bindCtrl('[data-mini-ctrl="prev"]', () => state.deps.onPrev?.());
    bindCtrl('[data-mini-ctrl="repeat"]', () => state.deps.onCycleRepeat?.());
    bindCtrl('[data-mini-ctrl="shuffle"]', () => state.deps.onToggleShuffle?.());
    bindCtrl('[data-mini-action="expand"]', () => state.deps.onExpand?.());

    win.querySelectorAll('[data-mini-layout]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const mode = btn.dataset.miniLayout;
        if (!mode) return;
        if (typeof state.deps.onSetMiniLayout === 'function') {
          state.deps.onSetMiniLayout(mode);
        } else {
          win.setAttribute('data-layout', mode);
          state.layout = mode;
          syncLayoutButtons();
        }
      });
    });

    const seekEl = win.querySelector('.mini-seek');
    if (seekEl) {
      let rafId = 0;
      let pendingPct = null;

      const calcPct = (clientX) => {
        const rect = seekEl.getBoundingClientRect();
        if (!rect.width) return 0;
        return clamp((clientX - rect.left) / rect.width, 0, 1);
      };

      const applyVisualPct = (pct) => {
        const pctStr = `${(pct * 100).toFixed(3)}%`;
        const fill = el('mini-progress-fill');
        const bgProg = el('mini-bg-prog');
        if (fill) fill.style.width = pctStr;
        if (bgProg) bgProg.style.width = pctStr;
        if (state.durSec > 0 && el('mini-cur-time')) {
          el('mini-cur-time').textContent = fmtTime(pct * state.durSec);
        }
      };

      const flushSeek = () => {
        rafId = 0;
        if (pendingPct === null) return;
        const pct = pendingPct;
        pendingPct = null;
        state.deps.onSeekPct?.(pct);
      };

      seekEl.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        state.scrubbing = true;
        win.classList.add('scrubbing');
        try { seekEl.setPointerCapture(e.pointerId); } catch {}
        const pct = calcPct(e.clientX);
        applyVisualPct(pct);
        pendingPct = pct;
        flushSeek();
      });

      seekEl.addEventListener('pointermove', (e) => {
        if (!state.scrubbing) return;
        e.preventDefault();
        const pct = calcPct(e.clientX);
        applyVisualPct(pct);
        pendingPct = pct;
        if (!rafId) rafId = requestAnimationFrame(flushSeek);
      });

      const endScrub = (e) => {
        if (!state.scrubbing) return;
        state.scrubbing = false;
        win.classList.remove('scrubbing');
        try { seekEl.releasePointerCapture(e.pointerId); } catch {}
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        if (pendingPct !== null) flushSeek();
      };

      seekEl.addEventListener('pointerup', endScrub);
      seekEl.addEventListener('pointercancel', endScrub);
    }
  }

  function syncLayoutButtons() {
    const win = el('mini-window');
    if (!win) return;
    win.querySelectorAll('[data-mini-layout]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.miniLayout === state.layout);
    });
  }

  function updateLayout() {
    const win = el('mini-window');
    if (!win) return state.layout;
    const w = win.clientWidth || window.innerWidth || 0;
    const h = win.clientHeight || window.innerHeight || 0;
    const layout = detectLayout(w, h);
    state.layout = layout;
    win.setAttribute('data-layout', layout);
    syncLayoutButtons();
    return layout;
  }

  function applyTintColors(rgb) {
    const win = el('mini-window');
    if (!win) return;
    if (!rgb) {
      win.style.setProperty('--mini-tint', DEFAULT_TINT);
      win.style.setProperty('--mini-tint-prog', DEFAULT_PROG_TINT);
      win.style.removeProperty('--mini-tint-fill');
      return;
    }
    const [r, g, b] = rgb;
    win.style.setProperty('--mini-tint', `rgba(${r}, ${g}, ${b}, 0.14)`);
    win.style.setProperty('--mini-tint-prog', `rgba(${r}, ${g}, ${b}, 0.36)`);
    win.style.setProperty('--mini-tint-fill', `rgb(${r}, ${g}, ${b})`);
  }

  function cacheTint(key, rgb) {
    if (state.tintCache.size >= MAX_TINT_CACHE) {
      const oldest = state.tintCache.keys().next().value;
      if (oldest !== undefined) state.tintCache.delete(oldest);
    }
    state.tintCache.set(key, rgb);
  }

  function fallbackRgbFromString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const hue = ((h >>> 0) % 360) / 360;
    const sat = 0.48;
    const lig = 0.56;
    const q = lig < 0.5 ? lig * (1 + sat) : lig + sat - lig * sat;
    const p = 2 * lig - q;
    const hue2rgb = (t) => {
      let x = t;
      if (x < 0) x += 1;
      if (x > 1) x -= 1;
      if (x < 1 / 6) return p + (q - p) * 6 * x;
      if (x < 1 / 2) return q;
      if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
      return p;
    };
    return [
      Math.round(hue2rgb(hue + 1 / 3) * 255),
      Math.round(hue2rgb(hue) * 255),
      Math.round(hue2rgb(hue - 1 / 3) * 255),
    ];
  }

  function extractCoverTint(coverUrl, fallbackSeed) {
    if (!coverUrl || coverUrl === FALLBACK_ART) {
      applyTintColors(null);
      return;
    }
    if (state.tintCache.has(coverUrl)) {
      applyTintColors(state.tintCache.get(coverUrl));
      return;
    }

    const seq = ++state.tintReqSeq;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (seq !== state.tintReqSeq) return;
      try {
        const size = 16;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) throw new Error('no-ctx');
        ctx.drawImage(img, 0, 0, size, size);
        const data = ctx.getImageData(0, 0, size, size).data;

        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let wSum = 0;

        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 128) continue;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const lum = (max + min) / 2;
          if (lum < 22 || lum > 235) continue;
          const sat = max === 0 ? 0 : (max - min) / max;
          const weight = 0.25 + sat * 1.8;
          rSum += r * weight;
          gSum += g * weight;
          bSum += b * weight;
          wSum += weight;
        }

        const rgb = wSum > 0
          ? [
              clamp(Math.round(rSum / wSum), 32, 235),
              clamp(Math.round(gSum / wSum), 32, 235),
              clamp(Math.round(bSum / wSum), 32, 235),
            ]
          : fallbackRgbFromString(fallbackSeed || coverUrl);

        cacheTint(coverUrl, rgb);
        applyTintColors(rgb);
      } catch {
        const rgb = fallbackRgbFromString(fallbackSeed || coverUrl);
        cacheTint(coverUrl, rgb);
        applyTintColors(rgb);
      }
    };
    img.onerror = () => {
      if (seq !== state.tintReqSeq) return;
      applyTintColors(null);
    };
    img.src = coverUrl;
  }

  function syncTrack(track) {
    const titleEl = el('mini-title');
    const artistEl = el('mini-artist');
    const coverImg = el('mini-cover-img');
    const metaEl = el('mini-meta');

    if (!track) {
      if (titleEl) titleEl.textContent = 'Nexory';
      if (artistEl) artistEl.textContent = '—';
      if (coverImg) coverImg.src = FALLBACK_ART;
      state.lastTrackKey = '';
      applyTintColors(null);
      return;
    }

    const nextTitle = track.title || 'Без названия';
    const nextArtist = track.artist || '—';
    const nextCover = track.cover || FALLBACK_ART;
    const key = `${track.source || ''}:${track.id || nextTitle}:${nextArtist}`;

    if (titleEl) titleEl.textContent = nextTitle;
    if (artistEl) artistEl.textContent = nextArtist;
    if (coverImg && coverImg.getAttribute('src') !== nextCover) {
      coverImg.src = nextCover;
    }

    if (metaEl && key !== state.lastTrackKey) {
      state.lastTrackKey = key;
      metaEl.classList.remove('animate-in');
      void metaEl.offsetWidth;
      metaEl.classList.add('animate-in');
    }

    extractCoverTint(nextCover, `${nextTitle}|${nextArtist}`);
  }

  function syncPlayState(playing) {
    state.playing = Boolean(playing);
    const win = el('mini-window');
    const ico = el('mini-play-ico');
    const btn = el('mini-play');
    if (win) win.classList.toggle('playing', state.playing);
    if (ico) ico.className = state.playing ? 'ico ico-pause' : 'ico ico-play';
    if (btn) btn.title = state.playing ? 'Пауза' : 'Воспроизвести';
  }

  function syncModes(repeat, shuffle) {
    const normRepeat = repeat === 'all' || repeat === 'one' ? repeat : 'off';
    state.repeat = normRepeat;
    state.shuffle = Boolean(shuffle);

    const repeatBtn = el('mini-repeat');
    if (repeatBtn) {
      repeatBtn.setAttribute('data-repeat', normRepeat);
      repeatBtn.classList.toggle('active', normRepeat !== 'off');
      repeatBtn.title = normRepeat === 'one'
        ? 'Повтор трека'
        : (normRepeat === 'all' ? 'Повтор очереди' : 'Повтор');
    }

    const shuffleBtn = el('mini-shuffle');
    if (shuffleBtn) {
      shuffleBtn.classList.toggle('active', state.shuffle);
    }
  }

  function updateProgress(cur, dur) {
    state.curSec = Number.isFinite(cur) && cur >= 0 ? cur : 0;
    state.durSec = Number.isFinite(dur) && dur > 0 ? dur : 0;

    if (!state.scrubbing) {
      const pct = state.durSec > 0 ? clamp((state.curSec / state.durSec) * 100, 0, 100) : 0;
      const pctStr = `${pct.toFixed(3)}%`;
      const fill = el('mini-progress-fill');
      const bgProg = el('mini-bg-prog');
      if (fill) fill.style.width = pctStr;
      if (bgProg) bgProg.style.width = pctStr;
      if (el('mini-cur-time')) el('mini-cur-time').textContent = fmtTime(state.curSec);
    }
    if (el('mini-dur-time')) el('mini-dur-time').textContent = fmtTime(state.durSec);
  }

  function ensureDockTooltip() {
    let tip = el('dock-seek-tooltip');
    if (!tip) {
      tip = document.createElement('div');
      tip.id = 'dock-seek-tooltip';
      tip.textContent = '0:00';
      document.body.appendChild(tip);
    } else if (tip.parentElement !== document.body) {
      document.body.appendChild(tip);
    }
    return tip;
  }

  function bindDockTooltip(dockEl, hitEl, getDur) {
    injectStyles();
    if (state.dockTooltipAbort) {
      state.dockTooltipAbort.abort();
      state.dockTooltipAbort = null;
    }
    if (!dockEl && !hitEl) return;

    const ac = new AbortController();
    state.dockTooltipAbort = ac;
    const tip = ensureDockTooltip();

    const readDur = () => {
      if (typeof getDur !== 'function') return 0;
      const d = Number(getDur());
      return Number.isFinite(d) && d > 0 ? d : 0;
    };

    const isBgSeekEnabled = () => (
      document.documentElement.getAttribute('data-mini-prog-bg') === 'true'
    );

    const hideTip = () => {
      tip.classList.remove('visible');
    };

    const showTipAt = (clientX, rect, anchorRect) => {
      const dur = readDur();
      if (dur <= 0 || !rect.width) {
        hideTip();
        return;
      }
      const pct = clamp((clientX - rect.left) / rect.width, 0, 1);
      tip.textContent = fmtTime(pct * dur);

      const safeX = clamp(clientX, 26, Math.max(26, window.innerWidth - 26));
      const isTopDock = document.documentElement.getAttribute('data-mini-pos') === 'top';
      tip.style.left = `${Math.round(safeX)}px`;

      if (isTopDock) {
        tip.style.top = `${Math.round(anchorRect.bottom + 8)}px`;
        tip.style.bottom = 'auto';
      } else {
        const y = Math.max(8, anchorRect.top - 32);
        tip.style.top = `${Math.round(y)}px`;
        tip.style.bottom = 'auto';
      }
      tip.classList.add('visible');
    };

    if (hitEl) {
      const onHitMove = (e) => {
        const anchor = dockEl ? dockEl.getBoundingClientRect() : hitEl.getBoundingClientRect();
        showTipAt(e.clientX, hitEl.getBoundingClientRect(), anchor);
      };
      hitEl.addEventListener('mousemove', onHitMove, { signal: ac.signal });
      hitEl.addEventListener('pointermove', onHitMove, { signal: ac.signal });
      hitEl.addEventListener('mouseleave', hideTip, { signal: ac.signal });
    }

    if (dockEl) {
      const onDockMove = (e) => {
        if (hitEl && e.target.closest(`#${hitEl.id || 'dock-progress-hit'}, .dock-progress-hit`)) return;
        if (!isBgSeekEnabled()) {
          hideTip();
          return;
        }
        if (e.target.closest('button, input, .dock-track-meta, .dock-right-pill, .dock-left-actions')) {
          hideTip();
          return;
        }
        const rect = dockEl.getBoundingClientRect();
        showTipAt(e.clientX, rect, rect);
      };
      dockEl.addEventListener('mousemove', onDockMove, { signal: ac.signal });
      dockEl.addEventListener('mouseleave', hideTip, { signal: ac.signal });
    }

    window.addEventListener('blur', hideTip, { signal: ac.signal });
  }

  function init(deps = {}) {
    state.deps = deps || {};
    injectStyles();
    renderMiniWindowDom();

    if (!state.resizeBound) {
      state.resizeBound = true;
      window.addEventListener('resize', () => {
        updateLayout();
      });
    }

    updateLayout();
    syncPlayState(state.playing);
    syncModes(state.repeat, state.shuffle);
    updateProgress(state.curSec, state.durSec);
    state.initialized = true;
  }

  return {
    init,
    syncTrack,
    syncPlayState,
    syncModes,
    updateProgress,
    updateLayout,
    bindDockTooltip,
  };
})();
