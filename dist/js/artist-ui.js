// ===== 1:1 DOTIFY ARTIST PAGE & CIRCULAR ARTIST CARDS (reconstructed from model-DekbjEpO.js & main.js) =====
window.NexoryArtistUI = (() => {
  'use strict';

  const FALLBACK_ART = 'assets/images/nexory-icon.png';

  const VERIFIED_SVG = `<svg class="art-verified-ico" viewBox="0 0 24 24" fill="currentColor" aria-label="Подтверждён"><path d="M12 2.25c1.1 0 2.09.56 2.66 1.44 1.04-.31 2.18-.08 2.97.69.77.79 1 1.93.69 2.97.88.57 1.44 1.56 1.44 2.66s-.56 2.09-1.44 2.66c.31 1.04.08 2.18-.69 2.97-.79.77-1.93 1-2.97.69-.57.88-1.56 1.44-2.66 1.44s-2.09-.56-2.66-1.44c-1.04.31-2.18.08-2.97-.69-.77-.79-1-1.93-.69-2.97-.88-.57-1.44-1.56-1.44-2.66s.56-2.09 1.44-2.66c-.31-1.04-.08-2.18.69-2.97.79-.77 1.93-1 2.97-.69C9.91 2.81 10.9 2.25 12 2.25Zm3.53 8.03a.75.75 0 0 0-1.06-1.06l-3.72 3.72-1.47-1.47a.75.75 0 1 0-1.06 1.06l2 2a.75.75 0 0 0 1.06 0l4.25-4.25Z"/></svg>`;
  const QUEUE_ADD_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 6h12M4 12h10M4 18h8M17 15v6M14 18h6"/></svg>`;
  const WAVE_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M3 12h2M7 8v8M11 5v14M15 8v8M19 10v4"/></svg>`;

  let deps = {
    getConfig: () => window.NexoryStore?.get?.() || {},
    patchConfig: (p) => window.NexoryStore?.patch?.(p),
    playQueue: () => {},
    addToQueue: () => {},
    openAlbum: () => {},
    openContextMenu: () => {},
    toggleLike: () => {},
    isLiked: () => false,
    openAddToPlaylist: () => {},
    currentTrackKey: () => '',
    isPlaying: () => false,
    switchView: () => {},
    toast: () => {},
  };

  const state = {
    stack: [], // navigation stack [{ artist, prevView }]
    current: null,
    prevView: 'home',
    loading: false,
    loadSeq: 0,
    expandedTracks: false,
    extraTracks: [],
    loadingExtra: false,
    bioExpanded: false,
  };

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function formatCount(n) {
    const num = Number(n || 0);
    if (!Number.isFinite(num) || num <= 0) return '';
    if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '').replace('.', ',')} млн`;
    if (num >= 10_000) return `${Math.round(num / 1000)} тыс.`;
    if (num >= 1_000) return `${(num / 1000).toFixed(1).replace(/\.0$/, '').replace('.', ',')} тыс.`;
    return String(num);
  }

  function fmtMs(ms) {
    if (!ms || !Number.isFinite(ms)) return '';
    const sec = Math.floor(ms / 1000);
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  }

  function trackKey(t) {
    return t ? `${t.source || 'yandex'}:${t.id}` : '';
  }

  function artistKey(a) {
    if (!a) return '';
    return `${a.source || 'yandex'}:${a.id || a.name || ''}`;
  }

  function isSubscribed(artist) {
    const subs = deps.getConfig().subscribedArtists || [];
    const k = artistKey(artist);
    const nameL = String(artist?.name || '').toLowerCase();
    return subs.some((s) => artistKey(s) === k || (nameL && String(s.name || '').toLowerCase() === nameL));
  }

  function toggleSubscribe(artist) {
    if (!artist || !artist.name) return false;
    const cfg = deps.getConfig();
    const subs = Array.isArray(cfg.subscribedArtists) ? [...cfg.subscribedArtists] : [];
    const k = artistKey(artist);
    const nameL = String(artist.name || '').toLowerCase();
    const idx = subs.findIndex((s) => artistKey(s) === k || String(s.name || '').toLowerCase() === nameL);
    let nowSub = false;
    if (idx >= 0) {
      subs.splice(idx, 1);
      nowSub = false;
      deps.toast(`Отписка от ${artist.name}`);
    } else {
      subs.unshift({
        id: String(artist.id || artist.name),
        source: artist.source || 'yandex',
        name: artist.name,
        avatar: artist.avatar || artist.cover || null,
        cover: artist.avatar || artist.cover || null,
        followers: Number(artist.stats?.followers || artist.followers || 0),
        subscribedAt: Date.now(),
      });
      nowSub = true;
      deps.toast(`Вы подписались на ${artist.name}`);
    }
    deps.patchConfig({ subscribedArtists: subs });
    if (state.current && artistKey(state.current) === k) render();
    return nowSub;
  }

  // ===== 1:1 DOTIFY CIRCULAR ARTIST CARD (used in Search, Related Artists, Library -> Artists) =====
  function renderArtistCardHtml(artist, opts = {}) {
    const img = artist.avatar || artist.cover || '';
    const subText = opts.subtitle != null
      ? opts.subtitle
      : (artist.followers > 0
        ? `${formatCount(artist.followers)} подп.`
        : (artist.trackCount > 0 ? `${artist.trackCount} тр.` : 'Исполнитель'));
    const dataAttrs = [
      `data-dot-artist-id="${esc(artist.id || '')}"`,
      `data-dot-artist-name="${esc(artist.name || '')}"`,
      `data-dot-artist-src="${esc(artist.source || '')}"`,
    ].join(' ');
    const srcBadge = artist.source && artist.source !== 'local'
      ? `<span class="dot-art-src-dot src-${esc(artist.source)}" title="${esc(artist.source.toUpperCase())}"></span>`
      : '';
    return `
      <div class="dot-artist-card ${opts.compact ? 'compact' : ''}" ${dataAttrs} role="button" tabindex="0">
        <div class="dot-artist-avatar-wrap">
          ${img
            ? `<img src="${esc(img)}" loading="lazy" alt="${esc(artist.name || '')}" onerror="this.onerror=null;this.src='${FALLBACK_ART}'" />`
            : `<div class="dot-artist-fallback">${esc((artist.name || '?').trim().charAt(0).toUpperCase() || '?')}</div>`}
          <div class="dot-artist-halfdock" data-no-open="1">
            <button type="button" class="dot-art-dock-btn" data-art-quick="play" title="Слушать">
              <span class="ico ico-xs ico-play"></span>
            </button>
            <button type="button" class="dot-art-dock-btn" data-art-quick="queue" title="В очередь">
              ${QUEUE_ADD_SVG}
            </button>
          </div>
          ${srcBadge}
        </div>
        <div class="dot-artist-name">${esc(artist.name || 'Исполнитель')}</div>
        <div class="dot-artist-sub">${esc(subText)}</div>
      </div>`;
  }

  async function quickActionArtist(ref, action = 'play') {
    try {
      deps.toast(action === 'queue' ? `Добавляем треки ${ref.name || ''} в очередь...` : `Загружаем ${ref.name || 'исполнителя'}...`);
      const info = await window.NexoryApi.getArtistInfo(ref);
      const tracks = info?.popular || [];
      if (!tracks.length) {
        deps.toast('У исполнителя не найдено треков');
        return;
      }
      if (action === 'queue') {
        deps.addToQueue(tracks);
        deps.toast(`Добавлено в очередь: ${tracks.length} тр. (${info.name})`);
      } else {
        deps.playQueue(tracks, 0, false, info.name);
      }
    } catch (e) {
      deps.toast(e?.message || 'Не удалось загрузить исполнителя');
    }
  }

  async function openArtist(ref, { prevView = null, pushHistory = true } = {}) {
    if (!ref || (!ref.id && !ref.name)) return;
    const seq = ++state.loadSeq;
    if (pushHistory && state.current) {
      state.stack.push({ artist: state.current, prevView: state.prevView });
      if (state.stack.length > 20) state.stack.shift();
    } else if (!state.current && prevView) {
      state.prevView = prevView;
    } else if (prevView && prevView !== 'artist') {
      state.prevView = prevView;
    }

    state.loading = true;
    state.expandedTracks = false;
    state.extraTracks = [];
    state.loadingExtra = false;
    state.bioExpanded = false;
    state.current = {
      id: ref.id || ref.name,
      source: ref.source || 'yandex',
      name: ref.name || 'Загрузка...',
      avatar: ref.avatar || ref.cover || null,
      verified: false,
      stats: { listeners: 0, followers: 0 },
      counts: { tracks: 0, albums: 0 },
      description: '',
      genres: [],
      popular: [],
      newReleases: [],
      albums: [],
      feats: [],
      related: [],
      _skeleton: true,
    };

    deps.switchView('artist');
    render();

    try {
      const info = await window.NexoryApi.getArtistInfo(ref);
      if (seq !== state.loadSeq) return;
      state.current = info;
      state.loading = false;
      render();
      const viewEl = $('view-artist');
      if (viewEl) viewEl.scrollTop = 0;
    } catch (e) {
      if (seq !== state.loadSeq) return;
      state.loading = false;
      deps.toast(e?.message || 'Не удалось загрузить страницу артиста');
      goBack();
    }
  }

  function goBack() {
    if (state.stack.length > 0) {
      const prev = state.stack.pop();
      state.current = prev.artist;
      state.prevView = prev.prevView;
      state.expandedTracks = false;
      state.extraTracks = [];
      state.bioExpanded = false;
      render();
      return;
    }
    const backTarget = state.prevView && state.prevView !== 'artist' ? state.prevView : 'home';
    state.current = null;
    deps.switchView(backTarget);
  }

  function getAllShownTracks() {
    if (!state.current) return [];
    const base = state.current.popular || [];
    if (!state.expandedTracks) return base.slice(0, 5);
    const seen = new Set(base.map(trackKey));
    const merged = [...base];
    for (const t of state.extraTracks) {
      const k = trackKey(t);
      if (!seen.has(k)) { seen.add(k); merged.push(t); }
    }
    return merged;
  }

  async function toggleExpandTracks() {
    state.expandedTracks = !state.expandedTracks;
    render();
    const cur = state.current;
    if (state.expandedTracks && cur && cur.source === 'yandex' && !state.extraTracks.length && !state.loadingExtra) {
      state.loadingExtra = true;
      try {
        const more = await window.NexoryApi.yandex.getArtistTracks(cur.id, 0, 50);
        if (state.current === cur && Array.isArray(more)) {
          state.extraTracks = more;
          render();
        }
      } catch {}
      state.loadingExtra = false;
    }
  }

  async function startArtistWave() {
    const cur = state.current;
    if (!cur) return;
    const popular = cur.popular || [];
    if (!popular.length) {
      deps.toast('Нет треков для запуска волны по артисту');
      return;
    }
    deps.toast(`Запускаем вкус по артисту «${cur.name}»...`);
    try {
      const seed = popular[0];
      const sim = await window.NexoryApi.fetchWaveByTrack(seed);
      const combined = [...popular.slice(0, 4), ...(sim || [])];
      const seen = new Set();
      const deduped = combined.filter((t) => {
        const k = trackKey(t);
        if (!k || seen.has(k)) return false;
        seen.add(k);
        return true;
      });
      if (deduped.length) deps.playQueue(deduped, 0, false, `Вкус · ${cur.name}`);
      else deps.playQueue(popular, 0, false, cur.name);
    } catch {
      deps.playQueue(popular, 0, false, cur.name);
    }
  }

  function wireDragRow(row) {
    if (!row || row.dataset.dragBound === '1') return;
    row.dataset.dragBound = '1';
    let down = false, moved = false, startX = 0, startScroll = 0, lastX = 0, lastT = 0, vel = 0, raf = 0;
    let suppressUntil = 0;
    row.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button')) return;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      down = true; moved = false;
      startX = lastX = e.clientX;
      lastT = performance.now();
      startScroll = row.scrollLeft;
      vel = 0;
    });
    row.addEventListener('pointermove', (e) => {
      if (!down) return;
      const dx = e.clientX - startX;
      if (!moved && Math.abs(dx) > 6) {
        moved = true;
        row.classList.add('is-dragging');
        try { row.setPointerCapture(e.pointerId); } catch {}
      }
      if (moved) {
        row.scrollLeft = startScroll - dx;
        const now = performance.now();
        vel = (lastX - e.clientX) / Math.max(1, now - lastT);
        lastX = e.clientX;
        lastT = now;
      }
    });
    const end = (e) => {
      if (!down) return;
      down = false;
      row.classList.remove('is-dragging');
      try { row.releasePointerCapture(e.pointerId); } catch {}
      if (moved) {
        suppressUntil = performance.now() + 170;
        let v = Math.max(-2.4, Math.min(2.4, vel)) * 15;
        const step = () => {
          if (Math.abs(v) < 0.35) { raf = 0; return; }
          row.scrollLeft += v;
          v *= 0.92;
          raf = requestAnimationFrame(step);
        };
        if (Math.abs(v) >= 0.6) raf = requestAnimationFrame(step);
      }
      moved = false;
    };
    row.addEventListener('pointerup', end);
    row.addEventListener('pointercancel', end);
    row.addEventListener('click', (e) => {
      if (performance.now() < suppressUntil) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);
  }

  function renderAlbumCard(al, spotlight = false) {
    return `
      <div class="dot-art-album-card ${spotlight ? 'spotlight' : ''}" data-art-album-id="${esc(al.id)}" data-art-album-src="${esc(al.source || state.current?.source || 'yandex')}" data-art-album-title="${esc(al.title || '')}">
        <div class="dot-art-album-art">
          ${al.cover
            ? `<img src="${esc(al.cover)}" loading="lazy" alt="${esc(al.title || '')}" onerror="this.onerror=null;this.src='${FALLBACK_ART}'" />`
            : `<div class="cover-fallback"><img src="${FALLBACK_ART}" alt="" /></div>`}
          <button type="button" class="dot-art-album-play" data-art-album-play="1" title="Слушать альбом">
            <span class="ico ico-sm ico-play"></span>
          </button>
        </div>
        <div class="dot-art-album-title">${esc(al.title || 'Альбом')}</div>
        <div class="dot-art-album-sub">${esc(al.year || al.releaseDate || (al.type === 'single' ? 'Сингл' : 'Альбом'))}</div>
      </div>`;
  }

  function render() {
    const root = $('view-artist');
    if (!root) return;
    const art = state.current;
    if (!art) {
      root.innerHTML = '';
      return;
    }

    const sub = isSubscribed(art);
    const statsParts = [];
    if (art.stats?.listeners > 0) statsParts.push(`${formatCount(art.stats.listeners)} слушателей`);
    if (art.stats?.followers > 0) statsParts.push(`${formatCount(art.stats.followers)} подписчиков`);
    const statsLine = statsParts.join(' и ');
    const curK = deps.currentTrackKey();
    const playing = deps.isPlaying();

    const shownTracks = getAllShownTracks();
    const totalPopular = (art.popular || []).length;
    const canExpand = totalPopular > 5 || (art.counts?.tracks || 0) > 5;
    const latestRel = (art.newReleases || [])[0] || null;
    const albums = art.albums || [];
    const feats = art.feats || [];
    const related = art.related || [];
    const hasTracks = totalPopular > 0;
    const sourceBadge = art.source === 'deezer' ? 'Deezer'
      : (art.source === 'soundcloud' ? 'SoundCloud'
        : (art.source === 'yandex' ? 'Яндекс Музыка' : (art.source === 'vk' ? 'VK Музыка' : 'Локально')));

    root.innerHTML = `
      <div class="dot-artist-page ${art._skeleton ? 'is-loading' : ''}">
        <!-- 1:1 Dotify Edge-Faded Full-Bleed Hero Banner -->
        <header class="dot-artist-header">
          <section class="dot-artist-hero">
            ${art.avatar
              ? `<img class="dot-artist-hero-img" src="${esc(art.avatar)}" alt="" aria-hidden="true" draggable="false" onerror="this.style.display='none'" />
                 <div class="dot-artist-hero-top-scrim" aria-hidden="true"></div>`
              : `<div class="dot-artist-hero-fallback" aria-hidden="true"><span>${esc((art.name || '?').trim().charAt(0).toUpperCase())}</span></div>`}

            <button type="button" class="dot-artist-back-btn" id="btn-art-back" title="Назад (Esc)">
              <span class="dot-art-back-arrow">‹</span>
              <span>Назад</span>
            </button>

            <div class="dot-artist-hero-content">
              <div class="dot-artist-src-tag src-${esc(art.source || 'yandex')}">${esc(sourceBadge)}</div>
              <h1 class="dot-artist-title-row">
                <span class="dot-artist-title">${esc(art.name)}</span>
                ${art.verified ? VERIFIED_SVG : ''}
              </h1>
              ${statsLine ? `<p class="dot-artist-stats">${esc(statsLine)}</p>` : ''}
            </div>
          </section>

          <!-- 1:1 Dotify Action Bar -->
          <div class="dot-artist-actions">
            <button type="button" class="dot-art-play-pill" id="btn-art-play" ${!hasTracks ? 'disabled' : ''}>
              <span class="ico ico-sm ico-play"></span>
              <span>Слушать</span>
            </button>
            <button type="button" class="dot-art-quiet-pill" id="btn-art-queue" ${!hasTracks ? 'disabled' : ''}>
              ${QUEUE_ADD_SVG}
              <span>В очередь</span>
            </button>
            <button type="button" class="dot-art-quiet-pill ${sub ? 'is-subscribed' : ''}" id="btn-art-sub" aria-pressed="${sub}">
              <span class="ico ico-sm ${sub ? 'ico-heart-bold' : 'ico-heart'}"></span>
              <span>${sub ? 'Вы подписаны' : 'Подписаться'}</span>
            </button>
            <button type="button" class="dot-art-quiet-pill" id="btn-art-wave" ${!hasTracks ? 'disabled' : ''}>
              ${WAVE_SVG}
              <span>Вкус по артисту</span>
            </button>
          </div>
        </header>

        ${art._skeleton ? `
          <div class="dot-artist-loader">
            <div class="dot-art-spinner"></div>
            <span>Загружаем профиль артиста...</span>
          </div>
        ` : `
          <div class="dot-artist-body">
            <!-- 2-Column Top Grid: Popular Tracks + Latest Release ("Новое") -->
            <div class="dot-artist-top-grid ${latestRel && hasTracks ? 'has-new' : ''}">
              ${hasTracks ? `
                <section class="dot-artist-sec">
                  <div class="dot-artist-sec-head">
                    <h2 class="dot-artist-sec-title">${state.expandedTracks ? 'Треки' : 'Популярные'}</h2>
                    ${canExpand ? `<button type="button" class="dot-art-more-btn" id="btn-art-expand">${state.expandedTracks ? 'Свернуть' : 'Все'}</button>` : ''}
                  </div>
                  <div class="dot-artist-tracks" id="art-popular-list">
                    ${shownTracks.map((t, i) => {
                      const active = trackKey(t) === curK;
                      const liked = deps.isLiked(t);
                      return `
                        <div class="dot-art-track-row ${active ? 'active' : ''}" data-art-tr-idx="${i}">
                          <div class="dot-art-rank">${active && playing ? '<span class="playing-bars"><i></i><i></i><i></i></span>' : (i + 1)}</div>
                          <div class="dot-art-tr-cov">
                            ${t.cover ? `<img src="${esc(t.cover)}" loading="lazy" alt="" onerror="this.onerror=null;this.src='${FALLBACK_ART}'" />` : `<div class="cover-fallback"><img src="${FALLBACK_ART}" alt="" /></div>`}
                          </div>
                          <div class="dot-art-tr-meta">
                            <div class="dot-art-tr-title">${esc(t.title)}</div>
                            <div class="dot-art-tr-sub">${esc(t.album || t.artist || '')}</div>
                          </div>
                          ${t.playCount > 0 ? `<div class="dot-art-tr-plays">${esc(formatCount(t.playCount))}</div>` : ''}
                          <div class="dot-art-tr-dur">${fmtMs(t.durationMs)}</div>
                          <div class="dot-art-tr-acts">
                            <button type="button" class="icon-action ${liked ? 'liked' : ''}" data-art-tr-act="like" title="Нравится"><span class="ico ico-sm ${liked ? 'ico-heart-bold' : 'ico-heart'}"></span></button>
                            <button type="button" class="icon-action" data-art-tr-act="add" title="В плейлист">+</button>
                            <button type="button" class="icon-action" data-art-tr-act="menu" title="Ещё">⋯</button>
                          </div>
                        </div>`;
                    }).join('')}
                  </div>
                </section>
              ` : ''}

              ${latestRel ? `
                <section class="dot-artist-sec dot-artist-new-col">
                  <div class="dot-artist-sec-head">
                    <h2 class="dot-artist-sec-title">Новое</h2>
                  </div>
                  ${renderAlbumCard(latestRel, true)}
                </section>
              ` : ''}
            </div>

            ${albums.length ? `
              <section class="dot-artist-sec">
                <div class="dot-artist-sec-head"><h2 class="dot-artist-sec-title">Альбомы</h2></div>
                <div class="dot-artist-hrow" data-art-dragrow="1">
                  ${albums.map((al) => renderAlbumCard(al, false)).join('')}
                </div>
              </section>
            ` : ''}

            ${feats.length ? `
              <section class="dot-artist-sec">
                <div class="dot-artist-sec-head"><h2 class="dot-artist-sec-title">Фиты и сборники</h2></div>
                <div class="dot-artist-hrow" data-art-dragrow="1">
                  ${feats.map((al) => renderAlbumCard(al, false)).join('')}
                </div>
              </section>
            ` : ''}

            ${related.length ? `
              <section class="dot-artist-sec">
                <div class="dot-artist-sec-head"><h2 class="dot-artist-sec-title">Похожие</h2></div>
                <div class="dot-artist-hrow dot-artist-related-row" data-art-dragrow="1">
                  ${related.map((ra) => renderArtistCardHtml(ra)).join('')}
                </div>
              </section>
            ` : ''}

            ${(art.description || (art.genres && art.genres.length)) ? `
              <section class="dot-artist-sec dot-artist-about">
                <div class="dot-artist-sec-head"><h2 class="dot-artist-sec-title">Об артисте</h2></div>
                ${art.description ? `<p class="dot-artist-bio ${state.bioExpanded ? 'expanded' : ''}" id="art-bio-text">${esc(art.description)}</p>` : ''}
                ${art.genres?.length ? `<div class="dot-artist-genres">${esc(art.genres.join(', '))}</div>` : ''}
              </section>
            ` : ''}
          </div>
        `}
      </div>`;

    // Wire events inside #view-artist
    $('btn-art-back')?.addEventListener('click', goBack);
    $('btn-art-play')?.addEventListener('click', () => {
      const all = getAllShownTracks().length ? (state.expandedTracks ? getAllShownTracks() : (art.popular || [])) : [];
      if (all.length) deps.playQueue(all, 0, false, art.name);
    });
    $('btn-art-queue')?.addEventListener('click', () => {
      const all = art.popular || [];
      if (all.length) {
        deps.addToQueue(all);
        deps.toast(`Добавлено в очередь: ${all.length} тр. (${art.name})`);
      }
    });
    $('btn-art-sub')?.addEventListener('click', () => toggleSubscribe(art));
    $('btn-art-wave')?.addEventListener('click', startArtistWave);
    $('btn-art-expand')?.addEventListener('click', toggleExpandTracks);
    $('art-bio-text')?.addEventListener('click', () => {
      state.bioExpanded = !state.bioExpanded;
      $('art-bio-text')?.classList.toggle('expanded', state.bioExpanded);
    });

    const popList = $('art-popular-list');
    if (popList) {
      popList.onclick = (e) => {
        const row = e.target.closest('.dot-art-track-row');
        if (!row) return;
        const idx = Number(row.dataset.artTrIdx);
        const list = getAllShownTracks();
        const tr = list[idx];
        if (!tr) return;
        const actBtn = e.target.closest('[data-art-tr-act]');
        if (actBtn) {
          e.stopPropagation();
          const a = actBtn.dataset.artTrAct;
          if (a === 'like') { deps.toggleLike(tr); render(); }
          else if (a === 'add') deps.openAddToPlaylist(tr);
          else if (a === 'menu') deps.openContextMenu(e, tr);
          return;
        }
        const fullList = state.expandedTracks ? list : (art.popular || list);
        deps.playQueue(fullList, idx, false, art.name);
      };
      popList.addEventListener('contextmenu', (e) => {
        const row = e.target.closest('.dot-art-track-row');
        if (!row) return;
        const tr = getAllShownTracks()[Number(row.dataset.artTrIdx)];
        if (tr) deps.openContextMenu(e, tr);
      });
    }

    root.querySelectorAll('[data-art-dragrow]').forEach(wireDragRow);

    // Album cards click & quick-play
    root.querySelectorAll('.dot-art-album-card').forEach((card) => {
      card.addEventListener('click', async (e) => {
        const id = card.dataset.artAlbumId;
        const src = card.dataset.artAlbumSrc || art.source || 'yandex';
        const title = card.dataset.artAlbumTitle || 'Альбом';
        const quickPlay = Boolean(e.target.closest('[data-art-album-play]'));
        e.stopPropagation();
        await deps.openAlbum({ id, source: src, title, playImmediately: quickPlay });
      });
    });

    // Similar artist circular cards click & half-moon dock
    root.querySelectorAll('.dot-artist-card').forEach((card) => {
      card.addEventListener('click', (e) => {
        const ref = {
          id: card.dataset.dotArtistId || '',
          name: card.dataset.dotArtistName || '',
          source: card.dataset.dotArtistSrc || art.source || '',
        };
        const qBtn = e.target.closest('[data-art-quick]');
        if (qBtn) {
          e.stopPropagation();
          quickActionArtist(ref, qBtn.dataset.artQuick);
          return;
        }
        openArtist(ref, { pushHistory: true });
      });
    });
  }

  function init(customDeps = {}) {
    deps = { ...deps, ...customDeps };
  }

  return {
    init,
    openArtist,
    goBack,
    render,
    renderArtistCardHtml,
    quickActionArtist,
    isSubscribed,
    toggleSubscribe,
    formatCount,
    getCurrent: () => state.current,
  };
})();
