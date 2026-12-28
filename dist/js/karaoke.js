// ===== NEXORY KARAOKE & 5-STYLE VISUALIZER ENGINE (1:1 DOTIFY PARITY) =====
(() => {
  'use strict';

  const STYLE_TAG_ID = 'nexory-karaoke-runtime-css';
  const USER_SCROLL_COOLDOWN_MS = 2600;
  const FINISH_DURATION_MS = 560;
  const HOLD_MIN_DURATION_SEC = 0.5;
  const SPRING_STIFFNESS = 8.5;
  const LOOKAHEAD_SEC = 0.08;

  let deps = {
    onSeekSec: null,
    onPushOverlay: null,
    onCopyLine: null,
    getFrequencyBars: null,
  };

  const state = {
    activeLyrics: null,
    activeLyricIdx: -1,
    activeLyricText: '',
    lyricNodes: [],
    lyricScrollTarget: null,
    lyricUserScrollUntil: 0,
    lastData: null,
    lastSyncMode: 'words',
    lastContextLineText: '',
    finishTimers: new Set(),
    boundBox: null,
    visBuffers: new WeakMap(),
    visPeaks: new WeakMap(),
    visPhase: 0,
  };

  function getBox() {
    return document.getElementById('fp-lyrics-box');
  }

  function getFullPlayer() {
    return document.getElementById('full-player');
  }

  function escHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function ensureRuntimeStyles() {
    if (typeof document === 'undefined' || document.getElementById(STYLE_TAG_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_TAG_ID;
    style.textContent = `
      @keyframes lyrics-word-finish {
        0% {
          filter: brightness(1.18) drop-shadow(0 0 10px rgba(255, 255, 255, 0.52));
          text-shadow: 0 0 16px rgba(255, 255, 255, 0.48);
        }
        100% {
          filter: brightness(1) drop-shadow(0 0 0 rgba(255, 255, 255, 0));
          text-shadow: 0 0 0 rgba(255, 255, 255, 0);
        }
      }
      @keyframes lyrics-word-hold-pulse {
        0%, 100% { filter: brightness(1.06); text-shadow: 0 0 12px rgba(255, 255, 255, 0.24); }
        50% { filter: brightness(1.18); text-shadow: 0 0 20px rgba(255, 255, 255, 0.44); }
      }
      .lyric-word.lyrics-word-finish {
        animation: lyrics-word-finish 560ms cubic-bezier(0.25, 0.6, 0.3, 1) both;
      }
      .lyric-word[data-lyric-hold="true"] {
        animation: lyrics-word-hold-pulse 900ms ease-in-out infinite;
      }
      .full-player[data-ly-sync="lines"] .lw-fill,
      #fp-lyrics-box[data-ly-sync="lines"] .lw-fill {
        display: none !important;
      }
      .full-player[data-ly-sync="lines"] .lw-base,
      #fp-lyrics-box[data-ly-sync="lines"] .lw-base {
        color: inherit !important;
      }
      .lyrics-footer-hint {
        margin-top: 28px;
        padding: 8px 10px 4px;
        font-size: 12px;
        font-weight: 500;
        color: rgba(255, 255, 255, 0.34);
        letter-spacing: 0.01em;
        pointer-events: none;
        user-select: none;
      }
      .full-player[data-fp-view="lyrics"] .lyrics-footer-hint {
        text-align: center;
      }
      @media (prefers-reduced-motion: reduce) {
        .lyric-word.lyrics-word-finish,
        .lyric-word[data-lyric-hold="true"] {
          animation: none !important;
        }
      }
    `;
    document.head.appendChild(style);
  }

  // Parse raw LRC (both enhanced <mm:ss.xx>word and standard [mm:ss.xx]line)
  function parseLrc(raw) {
    const rawLines = [];
    for (const row of String(raw || '').split('\n')) {
      const m = row.trim().match(/^\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)$/);
      if (!m) continue;
      const ms = Number((m[3] || '0').padEnd(3, '0').slice(0, 3));
      const lineTime = Number(m[1]) * 60 + Number(m[2]) + ms / 1000;
      const body = m[4].trim();
      if (!body) continue;

      const wordTagRe = /<(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?>\s*([^<]+)/g;
      const tagged = [];
      let wm;
      while ((wm = wordTagRe.exec(body)) !== null) {
        const wms = Number((wm[3] || '0').padEnd(3, '0').slice(0, 3));
        const wt = Number(wm[1]) * 60 + Number(wm[2]) + wms / 1000;
        const txt = wm[4].trim();
        if (txt) tagged.push({ text: txt, time: wt, duration: 0 });
      }
      const cleanText = tagged.length
        ? tagged.map((w) => w.text).join(' ')
        : body.replace(/<\d{1,2}:\d{2}(?:\.\d{1,3})?>/g, '').trim();
      if (!cleanText) continue;
      rawLines.push({ time: lineTime, text: cleanText, taggedWords: tagged.length ? tagged : null });
    }
    rawLines.sort((a, b) => a.time - b.time);

    const out = [];
    if (rawLines.length && rawLines[0].time >= 4.2) {
      out.push({ isInterlude: true, time: 0.4, endTime: rawLines[0].time - 0.15, text: '', words: [] });
    }
    for (let i = 0; i < rawLines.length; i++) {
      const line = rawLines[i];
      const next = rawLines[i + 1];
      const words = buildWeightedWords(line.text, line.time, next?.time ?? null, line.taggedWords);
      const lastW = words[words.length - 1];
      const endTime = lastW ? lastW.time + lastW.duration : line.time + 2.6;
      const isEntirelyParen = /^\(.*\)$/.test(line.text.trim());
      out.push({ time: line.time, endTime, text: line.text, words, isEntirelyParen, isInterlude: false });
      if (next && next.time - endTime >= 4.6) {
        out.push({ isInterlude: true, time: endTime + 0.35, endTime: next.time - 0.2, text: '', words: [] });
      }
    }
    return out;
  }

  function buildWeightedWords(text, lineTime, nextTime, taggedWords = null) {
    const gap = nextTime != null ? Math.max(0.5, nextTime - lineTime) : 3.6;
    if (taggedWords && taggedWords.length) {
      let inParen = false;
      return taggedWords.map((w, i) => {
        const s = String(w.text || '').trim();
        if (s.startsWith('(') || s.startsWith('（')) inParen = true;
        const isParen = inParen;
        if (/[)）][.,!?;:—"']*$/.test(s)) inParen = false;
        const nextWt = taggedWords[i + 1]?.time ?? (lineTime + Math.min(gap, 5.5));
        return {
          text: w.text,
          time: Number.isFinite(w.time) ? w.time : lineTime,
          duration: Math.max(0.14, Math.min(2.4, (nextWt - w.time) || 0.3)),
          isParen,
        };
      });
    }

    const tokens = String(text || '').split(/\s+/).filter(Boolean);
    if (!tokens.length) return [];
    const weights = tokens.map((tok) => {
      let w = Math.max(2, tok.replace(/[^a-zA-Zа-яА-ЯёЁ0-9]/g, '').length);
      if (/[,;:—–-]$/.test(tok)) w += 2.2;
      if (/[.!?…]$/.test(tok)) w += 3.0;
      return w;
    });
    const totalW = weights.reduce((a, b) => a + b, 0) || 1;
    const estSpan = Math.min(gap * 0.9, Math.max(0.9, Math.min(gap, totalW * 0.082 + tokens.length * 0.08)));
    let cursor = lineTime;
    let inParen = false;
    return tokens.map((tok, i) => {
      if (tok.startsWith('(') || tok.startsWith('（')) inParen = true;
      const isParen = inParen;
      if (/[)）][.,!?;:—"']*$/.test(tok)) inParen = false;
      const dur = Math.max(0.14, estSpan * (weights[i] / totalW));
      const word = { text: tok, time: cursor, duration: dur, isParen };
      cursor += dur;
      return word;
    });
  }

  function normalizeSyncedLines(rawSynced) {
    if (!Array.isArray(rawSynced) || !rawSynced.length) return [];
    const hasInterludes = rawSynced.some((l) => l && l.isInterlude);
    const sorted = rawSynced.map((l) => {
      const t = Number.isFinite(l.time) ? l.time : (Number.isFinite(l.t) ? l.t : 0);
      return { ...l, time: t };
    });
    if (!hasInterludes) {
      sorted.sort((a, b) => a.time - b.time);
    }

    const out = [];
    if (!hasInterludes && sorted.length && sorted[0].time >= 4.2) {
      out.push({ isInterlude: true, time: 0.4, endTime: sorted[0].time - 0.15, text: '', words: [] });
    }

    for (let i = 0; i < sorted.length; i++) {
      const l = sorted[i];
      if (l.isInterlude) {
        out.push({
          isInterlude: true,
          time: l.time,
          endTime: Number.isFinite(l.endTime) ? l.endTime : l.time + 3.0,
          text: '',
          words: [],
        });
        continue;
      }

      const nextNonInterlude = sorted.slice(i + 1).find((x) => !x.isInterlude);
      const nextT = nextNonInterlude ? nextNonInterlude.time : null;
      let words = Array.isArray(l.words) && l.words.length
        ? l.words.map((w) => ({
            text: w.text,
            time: Number.isFinite(w.time) ? w.time : (Number.isFinite(w.t) ? w.t : l.time),
            duration: Math.max(0.14, Number(w.duration) || 0.3),
            isParen: Boolean(w.isParen),
          }))
        : buildWeightedWords(l.text || '', l.time, nextT, null);

      const lastW = words[words.length - 1];
      const endTime = Number.isFinite(l.endTime)
        ? l.endTime
        : (lastW ? lastW.time + lastW.duration : l.time + 2.6);
      const trimmed = String(l.text || '').trim();
      const isEntirelyParen = typeof l.isEntirelyParen === 'boolean'
        ? l.isEntirelyParen
        : /^\(.*\)$/.test(trimmed);

      out.push({
        time: l.time,
        endTime,
        text: l.text || '',
        words,
        isEntirelyParen,
        isInterlude: false,
      });

      if (!hasInterludes && nextNonInterlude && nextNonInterlude.time - endTime >= 4.6) {
        out.push({ isInterlude: true, time: endTime + 0.35, endTime: nextNonInterlude.time - 0.2, text: '', words: [] });
      }
    }
    return out;
  }

  function resolveCfg(cfg = {}) {
    return {
      syncMode: cfg.lyricsSyncMode === 'lines' ? 'lines' : 'words',
      style: cfg.lyricsStyle || cfg.lyricsTextStyle || 'blur',
      size: cfg.lyricsSize || cfg.lyricsFontSize || 'md',
      anim: cfg.lyricsAnim || cfg.lyricsAnimStyle || 'default',
      offsetMs: Math.max(-2000, Math.min(2000, Number(cfg.lyricsOffsetMs) || 0)),
    };
  }

  function applyLyricsAttributes(cfg) {
    const c = resolveCfg(cfg);
    const fp = getFullPlayer();
    const box = getBox();
    if (fp) {
      fp.setAttribute('data-ly-style', c.style);
      fp.setAttribute('data-ly-size', c.size);
      fp.setAttribute('data-ly-anim', c.anim);
      fp.setAttribute('data-ly-sync', c.syncMode);
    }
    if (box) {
      box.setAttribute('data-ly-sync', c.syncMode);
    }
    return c;
  }

  function clearFinishTimers() {
    for (const timer of state.finishTimers) {
      clearTimeout(timer);
    }
    state.finishTimers.clear();
  }

  function triggerWordFinish(wObj) {
    if (!wObj || !wObj.el) return;
    wObj.el.classList.remove('lyrics-word-finish');
    // Force reflow only if needed so consecutive triggers replay cleanly
    void wObj.el.offsetWidth;
    wObj.el.classList.add('lyrics-word-finish');
    if (wObj.finishTimer) clearTimeout(wObj.finishTimer);
    const timer = setTimeout(() => {
      state.finishTimers.delete(timer);
      wObj.finishTimer = null;
      wObj.el.classList.remove('lyrics-word-finish');
    }, FINISH_DURATION_MS);
    wObj.finishTimer = timer;
    state.finishTimers.add(timer);
  }

  function resetWordStyles(wObj) {
    if (!wObj || !wObj.el) return;
    if (wObj.finishTimer) {
      clearTimeout(wObj.finishTimer);
      state.finishTimers.delete(wObj.finishTimer);
      wObj.finishTimer = null;
    }
    wObj.wasDone = false;
    wObj.el.style.transform = '';
    wObj.el.style.opacity = '';
    wObj.el.style.filter = '';
    wObj.el.removeAttribute('data-lyric-hold');
    wObj.el.classList.remove('done', 'lyrics-word-finish');
    if (wObj.fill) {
      wObj.fill.style.maskImage = '';
      wObj.fill.style.webkitMaskImage = '';
    }
  }

  function getOffsetRelativeTop(el, container) {
    let top = 0;
    let cur = el;
    while (cur && cur !== container) {
      top += cur.offsetTop;
      cur = cur.offsetParent;
    }
    if (cur === container) return top;
    return el.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop;
  }

  function bindBoxEvents() {
    const box = getBox();
    if (!box || state.boundBox === box) return;
    state.boundBox = box;

    box.addEventListener('wheel', () => {
      state.lyricUserScrollUntil = performance.now() + USER_SCROLL_COOLDOWN_MS;
    }, { passive: true });

    box.addEventListener('click', (e) => {
      const copyBtn = e.target.closest('[data-lyric-copy]');
      if (copyBtn) {
        e.stopPropagation();
        const txt = copyBtn.dataset.lyricCopy || state.lastContextLineText || state.activeLyricText;
        if (txt && typeof deps.onCopyLine === 'function') deps.onCopyLine(txt);
        return;
      }
      const lineEl = e.target.closest('.lyric-line, .lyric-interlude');
      if (!lineEl) return;
      const sec = Number(lineEl.dataset.ltime);
      if (Number.isFinite(sec)) {
        state.lyricUserScrollUntil = 0;
        if (typeof deps.onSeekSec === 'function') deps.onSeekSec(sec);
      }
    });

    box.addEventListener('contextmenu', (e) => {
      const lineEl = e.target.closest('.lyric-line');
      if (lineEl) {
        state.lastContextLineText = (lineEl.dataset.ltext || lineEl.textContent || '').trim();
      } else {
        state.lastContextLineText = state.activeLyricText || '';
      }
    });
  }

  // ===== PUBLIC API: init(deps) =====
  function init(newDeps = {}) {
    ensureRuntimeStyles();
    deps = {
      onSeekSec: typeof newDeps.onSeekSec === 'function' ? newDeps.onSeekSec : deps.onSeekSec,
      onPushOverlay: typeof newDeps.onPushOverlay === 'function' ? newDeps.onPushOverlay : deps.onPushOverlay,
      onCopyLine: typeof newDeps.onCopyLine === 'function' ? newDeps.onCopyLine : deps.onCopyLine,
      getFrequencyBars: typeof newDeps.getFrequencyBars === 'function' ? newDeps.getFrequencyBars : deps.getFrequencyBars,
    };
    bindBoxEvents();
  }

  // ===== PUBLIC API: reset() =====
  function reset() {
    clearFinishTimers();
    for (const node of state.lyricNodes) {
      node.words.forEach(resetWordStyles);
    }
    state.activeLyrics = null;
    state.activeLyricIdx = -1;
    state.activeLyricText = '';
    state.lyricNodes = [];
    state.lyricScrollTarget = null;
    state.lyricUserScrollUntil = 0;
    state.lastData = null;
    state.lastContextLineText = '';
    const box = getBox();
    if (box) box.scrollTop = 0;
  }

  // ===== PUBLIC API: renderLyrics(data, cfg) =====
  function renderLyrics(data, cfg = {}) {
    ensureRuntimeStyles();
    bindBoxEvents();
    clearFinishTimers();

    const box = getBox();
    if (!box) return;

    const c = applyLyricsAttributes(cfg);
    state.lastData = data || null;
    state.lastSyncMode = c.syncMode;
    state.activeLyricIdx = -1;
    state.activeLyricText = '';
    state.lyricNodes = [];
    state.lyricScrollTarget = null;
    state.lyricUserScrollUntil = 0;
    box.scrollTop = 0;

    if (data?.loading) {
      state.activeLyrics = null;
      box.innerHTML = `<div class="lyrics-empty">Ищем текст песни...</div>`;
      return;
    }

    let synced = [];
    if (Array.isArray(data?.synced) && data.synced.length) {
      synced = normalizeSyncedLines(data.synced);
    } else if (typeof data?.syncedLyrics === 'string' && data.syncedLyrics.trim()) {
      synced = parseLrc(data.syncedLyrics);
    } else if (typeof data?.lrc === 'string' && data.lrc.trim()) {
      synced = parseLrc(data.lrc);
    }

    const plain = String(data?.plain || data?.plainLyrics || '').trim();
    state.activeLyrics = { synced, plain };

    if (synced.length) {
      const linesHtml = synced.map((l, i) => {
        if (l.isInterlude) {
          return `<div class="lyric-interlude" data-lidx="${i}" data-ltime="${l.time}"><span class="lyric-interlude-dot"></span><span class="lyric-interlude-dot"></span><span class="lyric-interlude-dot"></span></div>`;
        }
        const innerHtml = c.syncMode === 'words'
          ? ((l.words || []).map((w, wi) => {
              const sep = wi < l.words.length - 1 ? ' ' : '';
              return `<span class="lyric-word${w.isParen ? ' paren' : ''}" data-wi="${wi}"><span class="lw-base">${escHtml(w.text)}</span><span class="lw-fill" aria-hidden="true">${escHtml(w.text)}</span></span>${sep}`;
            }).join('') || escHtml(l.text))
          : escHtml(l.text);

        return `<div class="lyric-line${l.isEntirelyParen ? ' entirely-paren' : ''}" data-lidx="${i}" data-ltime="${l.time}" data-ltext="${escHtml(l.text)}" data-dist="3" style="--dist:3">${innerHtml}</div>`;
      }).join('');

      box.innerHTML = `${linesHtml}<div class="lyrics-footer-hint">Нажмите ПКМ по тексту для настроек</div>`;

      const rowEls = Array.from(box.querySelectorAll('.lyric-line, .lyric-interlude'));
      state.lyricNodes = rowEls.map((el, i) => ({
        el,
        item: synced[i],
        words: Array.from(el.querySelectorAll('.lyric-word')).map((wEl) => ({
          el: wEl,
          fill: wEl.querySelector('.lw-fill'),
          wasDone: false,
          finishTimer: null,
        })),
        dots: Array.from(el.querySelectorAll('.lyric-interlude-dot')),
      }));
      return;
    }

    if (plain) {
      box.innerHTML = `<div class="lyrics-plain">${escHtml(plain)}</div><div class="lyrics-footer-hint">Нажмите ПКМ по тексту для настроек</div>`;
      return;
    }

    box.innerHTML = `<div class="lyrics-empty">Текст для этого трека не найден</div>`;
  }

  // ===== PUBLIC API: syncTick(smoothTime, dt, cfg) =====
  function syncTick(smoothTime, dt = 0.016, cfg = {}) {
    const c = applyLyricsAttributes(cfg);

    // If syncMode ('words' <-> 'lines') changed live without re-rendering, rebuild cleanly
    if (state.lastData && state.lastSyncMode !== c.syncMode && state.activeLyrics?.synced?.length) {
      renderLyrics(state.lastData, cfg);
    }

    const lines = state.activeLyrics?.synced;
    if (!lines || !lines.length) return;

    const box = getBox();
    const t = (Number(smoothTime) || 0) + LOOKAHEAD_SEC + c.offsetMs / 1000;

    let idx = -1;
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (l.isInterlude) {
        if (t >= l.time && t < l.endTime) {
          idx = i;
          break;
        }
      } else if (t >= l.time) {
        idx = i;
      } else {
        break;
      }
    }

    const lineChanged = idx !== state.activeLyricIdx;
    if (lineChanged) {
      const prevIdx = state.activeLyricIdx;
      const isJump = prevIdx < 0 || Math.abs(idx - prevIdx) > 1;
      if (prevIdx >= 0 && state.lyricNodes[prevIdx]) {
        state.lyricNodes[prevIdx].words.forEach(resetWordStyles);
      }
      state.activeLyricIdx = idx;

      const curItem = idx >= 0 ? lines[idx] : null;
      const nextText = curItem && !curItem.isInterlude ? curItem.text : '';
      if (nextText !== state.activeLyricText) {
        state.activeLyricText = nextText;
        if (typeof deps.onPushOverlay === 'function') {
          deps.onPushOverlay(false);
        }
      }

      if (state.lyricNodes.length) {
        state.lyricNodes.forEach((n, i) => {
          const isAct = i === idx;
          const dist = idx < 0 ? 1 : Math.abs(i - idx);
          n.el.classList.toggle('active', isAct);
          n.el.classList.toggle('past', idx >= 0 && i < idx);
          n.el.setAttribute('data-dist', String(Math.min(3, dist)));
          n.el.style.setProperty('--dist', String(Math.min(6, dist)));
        });

        if (idx >= 0 && state.lyricNodes[idx] && box) {
          const el = state.lyricNodes[idx].el;
          const relTop = getOffsetRelativeTop(el, box);
          state.lyricScrollTarget = Math.max(0, relTop - box.clientHeight * 0.42 + el.offsetHeight * 0.5);
          if (isJump && performance.now() > state.lyricUserScrollUntil && dt === 0) {
            box.scrollTop = state.lyricScrollTarget;
          }
        }
      }
    }

    // Critically-damped spring scroll centering active line in #fp-lyrics-box
    if (box && state.lyricScrollTarget != null && performance.now() > state.lyricUserScrollUntil) {
      const diff = state.lyricScrollTarget - box.scrollTop;
      if (Math.abs(diff) > 0.5) {
        const safeDt = Math.min(0.05, Math.max(0.001, Number(dt) || 0.016));
        box.scrollTop += diff * (1 - Math.exp(-safeDt * SPRING_STIFFNESS));
      } else if (diff !== 0) {
        box.scrollTop = state.lyricScrollTarget;
      }
    }

    if (idx < 0 || !state.lyricNodes[idx]) return;
    const activeNode = state.lyricNodes[idx];
    const item = activeNode.item;

    // 1. Instrumental Interlude Dots (• • •)
    if (item.isInterlude) {
      const span = Math.max(0.2, item.endTime - item.time);
      const u = Math.max(0, Math.min(1, (t - item.time) / span));
      activeNode.dots.forEach((dot, di) => {
        const segStart = di / 3;
        const local = Math.max(0, Math.min(1, (u - segStart) * 3));
        const pulse = local > 0 && local < 1 ? Math.sin(local * Math.PI) : 0;
        const op = 0.24 + local * 0.76;
        const sc = 0.8 + local * 0.24 + pulse * 0.16;
        dot.style.opacity = op.toFixed(3);
        dot.style.transform = `scale(${sc.toFixed(3)})`;
        dot.style.boxShadow = local > 0.15
          ? `0 0 ${Math.round(12 * local)}px rgba(255,255,255,${(0.45 * local).toFixed(2)})`
          : 'none';
      });
      return;
    }

    // 2. Clean Line-Level Highlight Mode ('lines')
    if (c.syncMode === 'lines') {
      return;
    }

    // 3. Per-Word 60fps Karaoke Mode ('words')
    const anim = c.anim;
    const words = item.words || [];
    const allowFinishAnim = !lineChanged || dt > 0;

    for (let wi = 0; wi < activeNode.words.length; wi++) {
      const wObj = activeNode.words[wi];
      const w = words[wi];
      if (!w) continue;
      const dur = Math.max(0.14, w.duration || 0.3);
      const rawP = (t - w.time) / dur;
      const p = Math.max(0, Math.min(1, rawP));
      const isPast = rawP >= 1;
      const isCur = rawP > 0 && rawP < 1;
      const isParen = Boolean(w.isParen);

      // Hold-glow attribute on sustained words (duration >= 0.5s) without vertical bounce
      const allowHoldGlow = anim === 'default' || anim === 'wave' || anim === 'bounce';
      if (isCur && allowHoldGlow && dur >= HOLD_MIN_DURATION_SEC) {
        wObj.el.setAttribute('data-lyric-hold', 'true');
      } else {
        wObj.el.removeAttribute('data-lyric-hold');
      }

      // Transition from active -> done triggers 560ms .lyrics-word-finish glow fade
      if (isPast && !wObj.wasDone) {
        wObj.wasDone = true;
        if (allowFinishAnim) {
          triggerWordFinish(wObj);
        }
      } else if (!isPast && wObj.wasDone) {
        wObj.wasDone = false;
        wObj.el.classList.remove('lyrics-word-finish');
      }

      if (anim === 'default') {
        wObj.el.classList.toggle('done', isPast);
        if (wObj.fill && !isPast) {
          const edge = 0.45;
          const pct = (100 * p).toFixed(2);
          const leftOff = ((p - 1) * edge).toFixed(3);
          const rightOff = (p * edge).toFixed(3);
          const mask = p <= 0
            ? 'linear-gradient(to right, black 0%, transparent 0%)'
            : `linear-gradient(to right, black calc(${pct}% + ${leftOff}em), transparent calc(${pct}% + ${rightOff}em))`;
          wObj.fill.style.webkitMaskImage = mask;
          wObj.fill.style.maskImage = mask;
        }
        const bloom = isCur ? 1 + Math.sin(p * Math.PI) * (dur >= HOLD_MIN_DURATION_SEC ? 0.16 : 0.10) : 1;
        wObj.el.style.transform = '';
        wObj.el.style.filter = bloom > 1.005 ? `brightness(${bloom.toFixed(3)})` : '';
        wObj.el.style.opacity = '';
      } else {
        // 8 Named Word Animations: wave, bounce, flip3d, blur, float, drift, zoom, fade
        wObj.el.classList.add('done');
        const op = isPast
          ? (isParen ? 0.88 : 1)
          : (isCur ? (isParen ? 0.35 + 0.65 * p : 0.48 + 0.52 * p) : (isParen ? 0.36 : 0.46));
        wObj.el.style.opacity = op.toFixed(3);
        const bloom = isCur
          ? `brightness(${(1 + Math.sin(p * Math.PI) * (dur >= HOLD_MIN_DURATION_SEC ? 0.16 : 0.12)).toFixed(3)})`
          : '';

        if (anim === 'wave') {
          const y = isCur ? -4.2 * Math.sin(p * Math.PI) : 0;
          wObj.el.style.transform = `translateY(${y.toFixed(2)}px)`;
          wObj.el.style.filter = bloom;
        } else if (anim === 'bounce') {
          const sc = isPast ? 1 : (isCur ? 0.92 + 0.08 * p + Math.sin(p * Math.PI) * 0.05 : 0.92);
          const y = isPast ? 0 : (isCur ? -3.0 * (1 - p) : 0);
          wObj.el.style.transform = `scale(${sc.toFixed(3)}) translateY(${y.toFixed(2)}px)`;
          wObj.el.style.filter = bloom;
        } else if (anim === 'flip3d') {
          const deg = isPast ? 0 : (isCur ? 46 * (1 - p) : 46);
          wObj.el.style.transform = `perspective(420px) rotateX(${deg.toFixed(1)}deg)`;
          wObj.el.style.filter = bloom;
        } else if (anim === 'blur') {
          const bl = isPast ? 0 : (isCur ? (p > 0.95 ? 0 : 3.8 * (1 - p)) : 3.4);
          wObj.el.style.transform = '';
          wObj.el.style.filter = bl > 0.05 ? `blur(${bl.toFixed(2)}px)` : bloom;
        } else if (anim === 'float') {
          const y = isPast ? 0 : (isCur ? 5.5 * (1 - p) : 5.5);
          wObj.el.style.transform = `translateY(${y.toFixed(2)}px)`;
          wObj.el.style.filter = bloom;
        } else if (anim === 'drift') {
          const sk = isPast ? 0 : (isCur ? -6.5 * (1 - p) : -6.5);
          const sc = isPast ? 1 : (isCur ? 0.95 + 0.05 * p : 0.95);
          wObj.el.style.transform = `skewX(${sk.toFixed(2)}deg) scale(${sc.toFixed(3)})`;
          wObj.el.style.filter = bloom;
        } else if (anim === 'zoom') {
          const sc = isPast ? 1 : (isCur ? 0.86 + 0.14 * p : 0.86);
          wObj.el.style.transform = `scale(${sc.toFixed(3)})`;
          wObj.el.style.filter = bloom;
        } else {
          // fade
          wObj.el.style.transform = '';
          wObj.el.style.filter = bloom;
        }
      }
    }
  }

  // ===== 5-STYLE VISUALIZER ENGINE ('bars' | 'wave' | 'spectrum' | 'dots' | 'ring') =====
  function resolveCanvasColor(canvas, alpha = 1) {
    if (canvas.closest && canvas.closest('.full-player')) {
      return `rgba(255, 255, 255, ${alpha})`;
    }
    try {
      const raw = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim();
      if (raw) {
        if (raw.startsWith('#') || raw.startsWith('rgb')) {
          return raw;
        }
        return raw.includes(',')
          ? `hsla(${raw}, ${alpha})`
          : `hsl(${raw} / ${alpha})`;
      }
    } catch {}
    return `rgba(255, 255, 255, ${alpha})`;
  }

  function getSmoothedBars(canvas, count, playing, now) {
    let buf = state.visBuffers.get(canvas);
    if (!buf || buf.length !== count) {
      buf = new Float32Array(count);
      state.visBuffers.set(canvas, buf);
    }

    const raw = playing && typeof deps.getFrequencyBars === 'function'
      ? deps.getFrequencyBars(count)
      : null;

    state.visPhase = (Number(now) || performance.now()) * 0.0025;

    for (let i = 0; i < count; i++) {
      let target = 0;
      if (playing) {
        if (raw && raw.length) {
          const rIdx = Math.min(raw.length - 1, Math.floor((i / count) * raw.length));
          const val = Math.max(0, Math.min(1, Number(raw[rIdx]) || 0));
          target = Math.pow(val, 1.18);
        } else {
          // Gentle alive fallback if audio graph isn't initialized yet while playing
          target = 0.16 + 0.12 * Math.sin(state.visPhase * 1.4 + i * 0.35);
        }
        buf[i] += (target - buf[i]) * (target > buf[i] ? 0.38 : 0.16);
      } else {
        // Smooth decay to zero when paused
        buf[i] *= 0.86;
        if (buf[i] < 0.004) buf[i] = 0;
      }
    }
    return buf;
  }

  function getSmoothedPeaks(canvas, bars) {
    let peaks = state.visPeaks.get(canvas);
    if (!peaks || peaks.length !== bars.length) {
      peaks = new Float32Array(bars.length);
      state.visPeaks.set(canvas, peaks);
    }
    for (let i = 0; i < bars.length; i++) {
      if (bars[i] >= peaks[i]) peaks[i] = bars[i];
      else peaks[i] = Math.max(0, peaks[i] - 0.012);
    }
    return peaks;
  }

  function fillRoundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, w, h, r);
    } else {
      ctx.rect(x, y, w, h);
    }
    ctx.fill();
  }

  function drawVisualizer(canvas, cfg = {}, activeAudio = null, now = performance.now()) {
    if (!canvas) return;
    const placement = cfg.visPlacement || cfg.visualizer?.placement || (cfg.fpVisualizer === false ? 'off' : 'strip');
    const style = cfg.visStyle || cfg.visualizer?.style || 'bars';

    const dpr = window.devicePixelRatio || 1;
    const hasDomBox = Boolean(canvas.clientWidth && canvas.clientHeight);
    const w = hasDomBox ? canvas.clientWidth : (canvas.width || 0);
    const h = hasDomBox ? canvas.clientHeight : (canvas.height || 0);
    if (w < 8 || h < 8) return;

    if (hasDomBox) {
      const pw = Math.round(w * dpr);
      const ph = Math.round(h * dpr);
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(hasDomBox ? dpr : 1, 0, 0, hasDomBox ? dpr : 1, 0, 0);
    ctx.clearRect(0, 0, w, h);

    if (placement === 'off') return;

    const isDedicatedStripOrCover = canvas.id === 'fp-vis-canvas' || canvas.id === 'np-vis-canvas';
    const isSliderCanvas = canvas.dataset?.visRole === 'slider'
      || canvas.id === 'fp-seek-canvas'
      || canvas.id === 'np-seek-canvas'
      || (placement === 'slider' && !isDedicatedStripOrCover);

    if (placement === 'slider' && isDedicatedStripOrCover) return;

    const playing = Boolean(activeAudio && !activeAudio.paused);
    const dur = activeAudio?.duration || 0;
    const pct = dur > 0 ? Math.max(0, Math.min(1, (activeAudio.currentTime || 0) / dur)) : 1;

    const count = style === 'wave'
      ? 72
      : (style === 'ring' ? 64 : Math.max(24, Math.min(64, Math.round(w / 7.5))));
    const bars = getSmoothedBars(canvas, count, playing, now);

    // Slider placement mode: progress-aware rendering around center line
    if (isSliderCanvas) {
      const mid = h / 2;
      const splitX = w * pct;
      const activeCol = resolveCanvasColor(canvas, 0.95);
      const mutedCol = resolveCanvasColor(canvas, 0.24);

      if (style === 'wave') {
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        for (let pass = 0; pass < 2; pass++) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(pass === 0 ? 0 : splitX, 0, pass === 0 ? splitX : w - splitX, h);
          ctx.clip();
          ctx.strokeStyle = pass === 0 ? activeCol : mutedCol;
          ctx.beginPath();
          for (let i = 0; i < count; i++) {
            const x = (i / (count - 1)) * w;
            const env = Math.sin((i / (count - 1)) * Math.PI);
            const y = mid + Math.sin(i * 0.45 - state.visPhase * 2) * (2 + bars[i] * (h * 0.36) * env);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
          ctx.restore();
        }
        return;
      }

      if (style === 'dots') {
        const step = w / count;
        const rBase = Math.max(1.4, Math.min(3.0, step * 0.26));
        for (let i = 0; i < count; i++) {
          const x = i * step + step * 0.5;
          const amp = bars[i];
          const r = rBase + amp * 2.1;
          ctx.fillStyle = x <= splitX ? activeCol : mutedCol;
          ctx.beginPath();
          ctx.arc(x, mid, r, 0, Math.PI * 2);
          ctx.fill();
        }
        return;
      }

      const step = w / count;
      const bw = Math.max(1.8, Math.min(3.4, step * 0.5));
      for (let i = 0; i < count; i++) {
        const x = i * step + (step - bw) * 0.5;
        const bh = Math.max(3, 3 + bars[i] * (h - 5));
        ctx.fillStyle = x <= splitX ? activeCol : mutedCol;
        fillRoundRect(ctx, x, mid - bh * 0.5, bw, bh, bw * 0.5);
      }
      return;
    }

    // Strip or Cover Visualizer Styles
    const isCover = placement === 'cover' || Math.abs(w - h) < Math.min(w, h) * 0.35;
    const baseAlpha = isCover ? 0.84 : 0.9;

    if (style === 'bars') {
      const padX = Math.max(4, w * 0.02);
      const innerW = w - padX * 2;
      const step = innerW / count;
      const bw = Math.max(2, step * 0.56);
      const maxH = h * (isCover ? 0.42 : 0.9);
      const grad = ctx.createLinearGradient(0, h - maxH, 0, h);
      grad.addColorStop(0, resolveCanvasColor(canvas, baseAlpha));
      grad.addColorStop(1, resolveCanvasColor(canvas, baseAlpha * 0.32));
      ctx.fillStyle = grad;

      for (let i = 0; i < count; i++) {
        const bh = Math.max(2.5, bars[i] * maxH);
        const x = padX + i * step + (step - bw) * 0.5;
        fillRoundRect(ctx, x, h - bh, bw, bh, [Math.min(4, bw * 0.5), Math.min(4, bw * 0.5), 0, 0]);
      }
      return;
    }

    if (style === 'wave') {
      const maxH = h * (isCover ? 0.42 : 0.82);
      const pts = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        const prev = bars[Math.max(0, i - 1)];
        const next = bars[Math.min(count - 1, i + 1)];
        pts[i] = ((prev + bars[i] * 2 + next) / 4) * maxH;
      }

      const grad = ctx.createLinearGradient(0, h - maxH, 0, h);
      grad.addColorStop(0, resolveCanvasColor(canvas, baseAlpha * 0.58));
      grad.addColorStop(1, resolveCanvasColor(canvas, 0.04));

      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, h - Math.max(2, pts[0]));
      for (let i = 0; i < count - 1; i++) {
        const x0 = (i / (count - 1)) * w;
        const y0 = h - Math.max(2, pts[i]);
        const x1 = ((i + 1) / (count - 1)) * w;
        const y1 = h - Math.max(2, pts[i + 1]);
        const mx = (x0 + x1) * 0.5;
        const my = (y0 + y1) * 0.5;
        ctx.quadraticCurveTo(x0, y0, mx, my);
      }
      ctx.lineTo(w, h - Math.max(2, pts[count - 1]));
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.beginPath();
      for (let i = 0; i < count - 1; i++) {
        const x0 = (i / (count - 1)) * w;
        const y0 = h - Math.max(2, pts[i]);
        const x1 = ((i + 1) / (count - 1)) * w;
        const y1 = h - Math.max(2, pts[i + 1]);
        const mx = (x0 + x1) * 0.5;
        const my = (y0 + y1) * 0.5;
        if (i === 0) ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(x0, y0, mx, my);
      }
      ctx.lineTo(w, h - Math.max(2, pts[count - 1]));
      ctx.strokeStyle = resolveCanvasColor(canvas, baseAlpha);
      ctx.lineWidth = 2;
      ctx.stroke();
      return;
    }

    if (style === 'spectrum') {
      const peaks = getSmoothedPeaks(canvas, bars);
      const padX = Math.max(4, w * 0.02);
      const innerW = w - padX * 2;
      const step = innerW / count;
      const bw = Math.max(1.5, step * 0.45);
      const mid = h * 0.5;
      const maxHalf = h * (isCover ? 0.36 : 0.46);

      for (let i = 0; i < count; i++) {
        const x = padX + i * step + (step - bw) * 0.5;
        const amp = Math.max(0.03, bars[i]) * maxHalf;
        ctx.fillStyle = resolveCanvasColor(canvas, 0.28 + bars[i] * 0.68);
        fillRoundRect(ctx, x, mid - amp, bw, amp * 2, bw * 0.5);

        const pAmp = peaks[i] * maxHalf;
        if (pAmp > 3) {
          ctx.fillStyle = resolveCanvasColor(canvas, 0.92);
          fillRoundRect(ctx, x, mid - pAmp - 2.5, bw, 2, 1);
          fillRoundRect(ctx, x, mid + pAmp + 0.5, bw, 2, 1);
        }
      }
      return;
    }

    if (style === 'dots') {
      const padX = Math.max(6, w * 0.03);
      const innerW = w - padX * 2;
      const step = innerW / count;
      const mid = isCover ? h * 0.72 : h * 0.52;
      const maxLift = h * (isCover ? 0.32 : 0.42);
      const rBase = Math.max(1.6, Math.min(3.6, step * 0.24));

      for (let i = 0; i < count; i++) {
        const x = padX + i * step + step * 0.5;
        const amp = bars[i];
        const yTop = mid - amp * maxLift;
        const r = rBase + amp * 2.4;

        ctx.fillStyle = resolveCanvasColor(canvas, 0.32 + amp * 0.68);
        ctx.beginPath();
        ctx.arc(x, yTop, r, 0, Math.PI * 2);
        ctx.fill();

        if (amp > 0.28) {
          ctx.fillStyle = resolveCanvasColor(canvas, amp * 0.36);
          ctx.beginPath();
          ctx.arc(x, mid + amp * maxLift * 0.45, r * 0.72, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      return;
    }

    if (style === 'ring') {
      const cx = w * 0.5;
      const cy = h * 0.5;
      const minDim = Math.min(w, h);
      const bass = (bars[0] + bars[1] + bars[2] + bars[3]) * 0.25;
      const baseR = minDim * (isCover ? 0.28 : 0.30) + bass * (minDim * 0.05);
      const maxSpike = minDim * (isCover ? 0.17 : 0.18);

      ctx.strokeStyle = resolveCanvasColor(canvas, 0.22 + bass * 0.28);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(2, (Math.PI * 2 * baseR) / count * 0.44);
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 - Math.PI * 0.5;
        const len = Math.max(2, bars[i] * maxSpike);
        const x1 = cx + Math.cos(angle) * (baseR + 2);
        const y1 = cy + Math.sin(angle) * (baseR + 2);
        const x2 = cx + Math.cos(angle) * (baseR + 2 + len);
        const y2 = cy + Math.sin(angle) * (baseR + 2 + len);
        ctx.strokeStyle = resolveCanvasColor(canvas, 0.35 + bars[i] * 0.65);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    }
  }

  window.NexoryKaraoke = {
    init,
    renderLyrics,
    syncTick,
    drawVisualizer,
    reset,
    parseLrc,
    getActiveLineText: () => state.activeLyricText,
    getContextLineText: () => state.lastContextLineText || state.activeLyricText,
  };
})();
