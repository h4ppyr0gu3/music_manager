document.addEventListener('DOMContentLoaded', () => {
    'use strict';
    const $ = (id) => document.getElementById(id);

    // ---------------------------------------------------------------- DOM
    const mainScroll = $('main-scroll');
    const viewHeader = $('view-header');
    const viewArt = $('view-art');
    const viewKicker = $('view-kicker');
    const viewTitle = $('view-title');
    const viewSubtitle = $('view-subtitle');
    const viewToolbar = $('view-toolbar');
    const viewActions = $('view-actions');
    const stickyTitle = $('sticky-title');
    const viewBody = $('view-body');
    const searchInput = $('search-input');
    const sortBtn = $('sort-btn');
    const sortLabel = $('sort-label');
    const playViewBtn = $('play-view-btn');
    const shuffleViewBtn = $('shuffle-view-btn');
    const mainNav = $('main-nav');
    const navLoudBadge = $('nav-loud-badge');
    const navExplicitBadge = $('nav-explicit-badge');
    const sidebarPlaylists = $('sidebar-playlists');
    const selectionBar = $('selection-bar');
    const selectionCount = $('selection-count');

    const queuePanel = $('queue-panel');
    const npCard = $('np-card');
    const queueList = $('queue-list');
    const historyList = $('history-list');
    const clearQueueBtn = $('clear-queue-btn');
    const sourceRail = $('source-rail');
    const navScrim = $('nav-scrim');

    const audio = $('audio');
    const nowArt = $('now-art');
    const nowTitle = $('now-title');
    const nowArtist = $('now-artist');
    const playPauseBtn = $('play-pause-btn');
    const iconPlay = $('icon-play');
    const iconPause = $('icon-pause');
    const prevBtn = $('prev-btn');
    const nextBtn = $('next-btn');
    const seekBar = $('seek-bar');
    const timeElapsed = $('time-elapsed');
    const timeTotal = $('time-total');
    const volumeBar = $('volume-bar');
    const muteBtn = $('mute-btn');
    const levelingBtn = $('leveling-btn');
    const levelingDot = $('leveling-dot');
    const toggleQueueBtn = $('toggle-queue-btn');

    // ------------------------------------------------------------- consts
    const RG_REFERENCE = -18;
    const TENDER = ['#c9d05c', '#73cef4', '#ffc24b', '#d3b987', '#8ec07c', '#b3deef', '#f43753'];
    const BASE_BG = '#1a1918';
    const TARGETS = [
        { lufs: -9, label: 'Max' },
        { lufs: -11, label: 'Loud' },
        { lufs: -14, label: 'Normal' },
        { lufs: -19, label: 'Quiet' },
    ];
    // Peaks this far over the ceiling are left to the limiter: they are brief
    // transients, so a few dB of limiting is inaudible and lets quiet songs
    // come all the way up instead of stopping short of the target.
    const LIMITER_ALLOWANCE_DB = 4;
    const ICON = {
        play: '<svg class="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7L8 5Z"/></svg>',
        note: '<svg class="h-1/2 w-1/2 max-h-6 max-w-6" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6Z"/></svg>',
        more: '<svg class="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm6 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm6 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z"/></svg>',
        clock: '<svg class="ml-auto h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16Zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67V7Z"/></svg>',
        close: '<svg class="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>',
        bars: '<svg class="h-1/3 w-1/3" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 10h2v4H3v-4Zm4-3h2v10H7V7Zm4-4h2v18h-2V3Zm4 5h2v8h-2V8Zm4 2h2v4h-2v-4Z"/></svg>',
        back: '<svg class="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z"/></svg>',
    };

    const EXPLICIT_INFO = {
        explicit: { label: 'Explicit', tip: 'Deezer lists this exact recording as explicit' },
        edited: { label: 'Clean edit', tip: 'Deezer marks this recording as the edited (clean) version of an explicit song' },
        clean_alt: { label: 'Maybe clean', tip: 'Not marked explicit, but Deezer has an explicit song with the same title by this artist. Worth a listen: the match can be a compilation or a different song' },
        clean: { label: 'Not explicit', tip: 'Not explicit, and no explicit version was found on Deezer' },
        not_found: { label: 'Not on Deezer', tip: "Deezer doesn't know this file's ISRC" },
        no_isrc: { label: 'No ISRC tag', tip: 'The file has no ISRC tag, so the exact recording cannot be identified' },
    };
    const EXPLICIT_FILTERS = [
        { key: 'flagged', label: 'Clean versions', match: (s) => s === 'edited' || s === 'clean_alt' },
        { key: 'explicit', label: 'Explicit', match: (s) => s === 'explicit' },
        { key: 'clean', label: 'Not explicit', match: (s) => s === 'clean' },
        { key: 'unknown', label: 'Unidentified', match: (s) => s === 'not_found' || s === 'no_isrc' },
        { key: 'unchecked', label: 'Not checked', match: (s) => !s },
    ];
    const deezerUrl = (id) => `https://www.deezer.com/track/${id}`;
    const isFlagged = (t) => t.explicit === 'edited' || t.explicit === 'clean_alt';

    // -------------------------------------------------------------- state
    /** @type {Map<string, any>} */
    const library = new Map();
    let allPaths = [];
    let musicDir = '';
    let defaultPhoneBase = '/storage/emulated/0/Music';
    let playlistNames = [];
    /** @type {Map<string, string[]>} */
    let playlistTracks = new Map();
    /** @type {Map<string, Set<string>>} */
    let playlistIndex = new Map();

    let view = { type: 'songs' };
    const navStack = [];
    let base = [];
    let visible = [];
    let cards = [];
    const sorts = {};
    let selection = new Set();
    let anchorIndex = -1;
    let rowEls = [];
    let rowByPath = new Map();

    let queue = [];
    let history = [];
    let nowPlaying = null;
    const playedSet = new Set();
    const analysisRequested = new Set();
    let seeking = false;
    let loaded = false;
    let explicitJob = { running: false, done: 0, total: 0, errors: 0, seq: 0 };
    let explicitPoll = null;

    const settings = Object.assign(
        { leveling: true, target: -14, preventClipping: true, volume: 80, muted: false },
        JSON.parse(localStorage.getItem('mm.settings') || '{}'),
    );
    const saveSettings = () => localStorage.setItem('mm.settings', JSON.stringify(settings));

    // ------------------------------------------------------------ helpers
    const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
    const T = (p) => library.get(p) || { path: p };
    const norm = (p) => (p ? String(p).replace(/^\.\//, '') : p);
    const basename = (p) => { const s = norm(p) || ''; return s.split(/[/\\]/).pop() || s; };
    const titleOf = (t) => t.title || basename(t.path).replace(/\.mp3$/i, '');
    const artistsOf = (t) => (t.artist ? t.artist.split(/\s*;\s*|\s+\/\s+/).map((s) => s.trim()).filter(Boolean) : []);
    const albumArtistOf = (t) => t.albumartist || artistsOf(t)[0] || 'Unknown artist';
    const albumKeyOf = (t) => `${t.album || ''}\u0000${albumArtistOf(t)}`;
    const encPath = (p) => norm(p).replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/');
    const fileUrl = (p) => '/files/' + encPath(p);
    const artUrl = (p, s) => `/api/art/${encPath(p)}?s=${s}`;
    const minus = (n) => String(n).replace('-', '−');
    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
    const plural = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`;

    function esc(s) {
        return String(s ?? '')
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }
    function formatTime(sec) {
        if (!Number.isFinite(sec) || sec < 0) return '0:00';
        const s = Math.floor(sec % 60);
        const m = Math.floor(sec / 60) % 60;
        const h = Math.floor(sec / 3600);
        return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
    }
    function formatLong(sec) {
        const h = Math.floor(sec / 3600);
        const m = Math.round((sec % 3600) / 60);
        return h ? `${h} hr ${m} min` : `${m} min`;
    }
    function hashColor(name) {
        let h = 0;
        for (const ch of String(name)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
        return TENDER[h % TENDER.length];
    }
    function artTile(path, size, cls, round) {
        const t = T(path);
        const r = round ? 'rounded-full' : 'rounded';
        if (t.has_art) {
            return `<img src="${artUrl(path, size)}" alt="" loading="lazy" decoding="async" class="${cls} ${r} bg-ink-panel object-cover">`;
        }
        return `<span class="${cls} ${r} flex items-center justify-center bg-ink-panel text-mist-mute">${ICON.note}</span>`;
    }

    // -------------------------------------------------------------- toasts
    const toastContainer = $('toast-container');
    function toast(message, opts = {}) {
        const ms = typeof opts.timeoutMs === 'number' ? opts.timeoutMs : 2600;
        const ring = { info: 'ring-ink-border', warning: 'ring-signal-warn/60', error: 'ring-signal-danger/60' }[opts.type || 'info'];
        const el = document.createElement('div');
        el.className = `rise pointer-events-auto flex max-w-md items-center gap-3 rounded-lg bg-mist px-4 py-2.5 text-sm font-semibold text-ink shadow-pop ring-2 ${ring}`;
        if (opts.type === 'error' || opts.type === 'warning') el.className = el.className.replace('bg-mist text-ink', 'bg-ink-panel text-mist');
        el.textContent = message;
        toastContainer.appendChild(el);
        const dismiss = () => {
            el.style.transition = 'opacity .18s, transform .18s';
            el.style.opacity = '0';
            el.style.transform = 'translateY(6px)';
            setTimeout(() => el.remove(), 200);
        };
        if (ms > 0) setTimeout(dismiss, ms);
        return dismiss;
    }

    async function api(url, body) {
        const res = await fetch(url, body === undefined ? undefined : {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || (data && data.error)) throw new Error((data && data.error) || res.statusText);
        return data;
    }

    // ------------------------------------------------------------- confirm
    function confirmDialog({ title, body, ok = 'Confirm', danger = false }) {
        const overlay = $('confirm-overlay');
        $('confirm-title').textContent = title;
        $('confirm-body').textContent = body;
        const okBtn = $('confirm-ok');
        okBtn.textContent = ok;
        okBtn.className = danger ? 'btn-danger' : 'btn-primary';
        overlay.classList.remove('hidden');
        overlay.classList.add('flex');
        okBtn.focus();
        return new Promise((resolve) => {
            const done = (v) => {
                overlay.classList.add('hidden');
                overlay.classList.remove('flex');
                okBtn.onclick = null; $('confirm-cancel').onclick = null; overlay.onclick = null;
                resolve(v);
            };
            okBtn.onclick = () => done(true);
            $('confirm-cancel').onclick = () => done(false);
            overlay.onclick = (e) => { if (e.target === overlay) done(false); };
            overlay.dataset.open = '1';
            overlay._cancel = () => done(false);
        });
    }

    // ------------------------------------------------------------ loading
    async function loadLibrary() {
        const data = await api('/api/library');
        musicDir = data.music_dir || '';
        library.clear();
        for (const t of data.tracks || []) library.set(norm(t.path), { ...t, path: norm(t.path) });
        allPaths = [...library.keys()].sort((a, b) => naturalCmp(T(a), T(b)));
        buildDatalists();
        updateLoudBadge();
        updateExplicitBadge();
    }

    async function loadConfig() {
        const data = await api('/api/config');
        if (data.default_phone_base) defaultPhoneBase = String(data.default_phone_base);
    }

    async function loadPlaylists() {
        playlistNames = await api('/api/playlists');
        const pairs = await Promise.all(playlistNames.map(async (name) => {
            try {
                const tracks = await api(`/api/playlists/${encodeURIComponent(name)}`);
                return [name, (Array.isArray(tracks) ? tracks : []).map(norm)];
            } catch { return [name, []]; }
        }));
        playlistTracks = new Map(pairs);
        const index = new Map();
        for (const [name, tracks] of pairs) {
            for (const t of tracks) {
                if (!index.has(t)) index.set(t, new Set());
                index.get(t).add(name);
            }
        }
        playlistIndex = index;
        renderSidebarPlaylists();
    }

    function buildDatalists() {
        const artists = new Set(), albums = new Set(), genres = new Set();
        for (const t of library.values()) {
            artistsOf(t).forEach((a) => artists.add(a));
            if (t.albumartist) artists.add(t.albumartist);
            if (t.album) albums.add(t.album);
            if (t.genre) genres.add(t.genre);
        }
        const fill = (id, set) => { $(id).innerHTML = [...set].sort(collator.compare).map((v) => `<option value="${esc(v)}">`).join(''); };
        fill('dl-artists', artists); fill('dl-albums', albums); fill('dl-genres', genres);
    }

    // ------------------------------------------------------------ sorting
    function cmpVal(a, b) {
        const an = a == null || a === '', bn = b == null || b === '';
        if (an || bn) return an === bn ? 0 : (an ? 1 : -1);
        return typeof a === 'number' && typeof b === 'number' ? a - b : collator.compare(String(a), String(b));
    }
    function naturalCmp(a, b) {
        return cmpVal(albumArtistOf(a), albumArtistOf(b))
            || cmpVal(a.album, b.album)
            || cmpVal(a.disc, b.disc)
            || cmpVal(a.track, b.track)
            || cmpVal(titleOf(a), titleOf(b));
    }
    const yearNum = (t) => (t.year ? parseInt(t.year, 10) || null : null);
    const SORT_KEYS = {
        title: { label: 'Title', get: titleOf, dir: 1 },
        artist: { label: 'Artist', get: (t) => t.artist, dir: 1 },
        album: { label: 'Album', get: (t) => t.album, dir: 1 },
        year: { label: 'Year', get: yearNum, dir: -1 },
        genre: { label: 'Genre', get: (t) => t.genre, dir: 1 },
        added: { label: 'Date added', get: (t) => t.added, dir: -1 },
        duration: { label: 'Duration', get: (t) => t.duration, dir: 1 },
        loudness: { label: 'Loudness', get: (t) => t.lufs, dir: -1 },
        bitrate: { label: 'Bitrate', get: (t) => t.bitrate, dir: -1 },
    };
    const CARD_SORTS = {
        name: { label: 'Alphabetical', dir: 1 },
        count: { label: 'Most songs', dir: -1 },
    };
    function sortPaths(paths, key, dir) {
        if (!key || key === 'default') return dir === -1 ? [...paths].reverse() : [...paths];
        const get = SORT_KEYS[key].get;
        return paths
            .map((p, i) => ({ p, i, v: get(T(p)) }))
            .sort((a, b) => {
                const an = a.v == null || a.v === '', bn = b.v == null || b.v === '';
                if (an || bn) return an && bn ? a.i - b.i : (an ? 1 : -1);
                return (cmpVal(a.v, b.v) * dir) || (a.i - b.i);
            })
            .map((d) => d.p);
    }
    function sortStateFor(type) {
        if (!sorts[type]) sorts[type] = isCardView(type) ? { key: 'name', dir: 1 } : { key: 'default', dir: 1 };
        return sorts[type];
    }

    // --------------------------------------------------------------- views
    const isCardView = (type) => type === 'artists' || type === 'albums' || type === 'genres';

    function defaultSortLabel() {
        return {
            songs: 'Artist & album', playlist: 'Custom order', artist: 'Newest release', album: 'Track number',
            genre: 'Artist & album', loudness: 'Loudest first', explicit: 'Artist & album',
        }[view.type] || 'Default';
    }

    function computeBase() {
        const tracks = () => allPaths;
        switch (view.type) {
            case 'playlist':
                return [...(playlistTracks.get(view.name) || [])];
            case 'artist':
                return tracks()
                    .filter((p) => { const t = T(p); return artistsOf(t).includes(view.name) || t.albumartist === view.name; })
                    .sort((a, b) => cmpVal(yearNum(T(b)), yearNum(T(a))) || naturalCmp(T(a), T(b)));
            case 'album':
                return tracks()
                    .filter((p) => albumKeyOf(T(p)) === view.key)
                    .sort((a, b) => cmpVal(T(a).disc, T(b).disc) || cmpVal(T(a).track, T(b).track) || cmpVal(titleOf(T(a)), titleOf(T(b))));
            case 'genre':
                return tracks().filter((p) => (T(p).genre || '') === view.name);
            case 'explicit': {
                const f = EXPLICIT_FILTERS.find((x) => x.key === (view.filter || 'flagged')) || EXPLICIT_FILTERS[0];
                return tracks().filter((p) => f.match(T(p).explicit));
            }
            case 'loudness':
                return [...tracks()].sort((a, b) => {
                    const la = T(a).lufs, lb = T(b).lufs;
                    if (la == null || lb == null) return la == null && lb == null ? 0 : (la == null ? 1 : -1);
                    return lb - la;
                });
            default:
                return [...tracks()];
        }
    }

    function matchesSearch(t, q) {
        return [titleOf(t), t.artist, t.album, t.albumartist, t.genre, t.year, t.path]
            .some((v) => v && String(v).toLowerCase().includes(q));
    }

    function computeCards() {
        const groups = new Map();
        const add = (key, name, sub, path, extra) => {
            if (!groups.has(key)) groups.set(key, { key, name, sub, paths: [], art: null, ...extra });
            const g = groups.get(key);
            g.paths.push(path);
            if (!g.art && T(path).has_art) g.art = path;
        };
        for (const p of allPaths) {
            const t = T(p);
            if (view.type === 'artists') {
                const names = new Set(artistsOf(t));
                if (t.albumartist) names.add(t.albumartist);
                if (!names.size) names.add('Unknown artist');
                names.forEach((n) => add(n, n, 'Artist', p, {}));
            } else if (view.type === 'albums') {
                add(albumKeyOf(t), t.album || 'Unknown album', albumArtistOf(t), p, { year: yearNum(t) });
            } else {
                add(t.genre || '', t.genre || 'No genre', '', p, {});
            }
        }
        let list = [...groups.values()];
        const q = searchInput.value.trim().toLowerCase();
        if (q) list = list.filter((g) => g.name.toLowerCase().includes(q) || (g.sub || '').toLowerCase().includes(q));
        const s = sortStateFor(view.type);
        list.sort((a, b) => (s.key === 'count'
            ? (b.paths.length - a.paths.length) * (s.dir === -1 ? 1 : -1) || collator.compare(a.name, b.name)
            : collator.compare(a.name, b.name) * s.dir));
        return list;
    }

    function isReorderable() {
        const s = sortStateFor(view.type);
        return view.type === 'playlist' && s.key === 'default' && s.dir === 1 && !searchInput.value.trim();
    }

    function navigate(next, opts = {}) {
        if (opts.push !== false && !(next.type === view.type && next.name === view.name && next.key === view.key)) {
            if (opts.fromNav) navStack.length = 0;
            else navStack.push({ ...view, scroll: mainScroll.scrollTop });
        }
        view = next;
        selection.clear();
        anchorIndex = -1;
        searchInput.value = '';
        closeMobileChrome();
        renderView();
        mainScroll.scrollTop = opts.scroll || 0;
    }
    function goBack() {
        const prev = navStack.pop();
        if (!prev) return;
        const { scroll, ...v } = prev;
        navigate(v, { push: false, scroll });
    }

    function renderView() {
        closeMenu();
        const cardView = isCardView(view.type);
        if (cardView) {
            cards = computeCards();
            visible = [];
            base = [];
        } else {
            base = computeBase();
            const q = searchInput.value.trim().toLowerCase();
            const filtered = q ? base.filter((p) => matchesSearch(T(p), q)) : base;
            const s = sortStateFor(view.type);
            visible = sortPaths(filtered, s.key, s.dir);
        }
        renderHeader();
        renderToolbar();
        if (cardView) renderCards();
        else renderTracks();
        updateNavActive();
        updateSelectionBar();
    }

    // -------------------------------------------------------------- header
    function setHeaderColor(color) {
        viewHeader.style.background = `linear-gradient(180deg, color-mix(in srgb, ${color} 62%, #121110) 0%, color-mix(in srgb, ${color} 30%, ${BASE_BG}) 100%)`;
        viewBody.style.background = `linear-gradient(180deg, color-mix(in srgb, ${color} 16%, ${BASE_BG}) 0, ${BASE_BG} 15rem)`;
        viewToolbar.dataset.color = color;
        syncToolbarBg();
    }
    function syncToolbarBg() {
        const color = viewToolbar.dataset.color || TENDER[0];
        const stuck = mainScroll.scrollTop > viewHeader.offsetHeight - 8;
        viewToolbar.style.background = stuck
            ? `color-mix(in srgb, ${color} 30%, ${BASE_BG})`
            : `color-mix(in srgb, ${color} 16%, ${BASE_BG})`;
        stickyTitle.style.opacity = stuck ? '1' : '0';
    }

    function averageColor(path) {
        return new Promise((resolve) => {
            const img = new Image();
            img.onload = () => {
                try {
                    const c = document.createElement('canvas');
                    c.width = 8; c.height = 8;
                    const ctx = c.getContext('2d', { willReadFrequently: true });
                    ctx.drawImage(img, 0, 0, 8, 8);
                    const d = ctx.getImageData(0, 0, 8, 8).data;
                    let r = 0, g = 0, b = 0, n = 0;
                    for (let i = 0; i < d.length; i += 4) {
                        const max = Math.max(d[i], d[i + 1], d[i + 2]), min = Math.min(d[i], d[i + 1], d[i + 2]);
                        const w = 1 + (max - min) / 32; // favour saturated pixels
                        r += d[i] * w; g += d[i + 1] * w; b += d[i + 2] * w; n += w;
                    }
                    resolve(`rgb(${Math.round(r / n)}, ${Math.round(g / n)}, ${Math.round(b / n)})`);
                } catch { resolve(null); }
            };
            img.onerror = () => resolve(null);
            img.src = artUrl(path, 64);
        });
    }

    function totalDuration(paths) {
        return paths.reduce((s, p) => s + (T(p).duration || 0), 0);
    }

    function renderHeader() {
        const backBtn = navStack.length
            ? `<button type="button" data-act="back" class="btn-icon absolute left-3 top-3 bg-black/40 text-mist max-[760px]:left-14" title="Back" aria-label="Back">${ICON.back}</button>`
            : '';
        viewHeader.querySelectorAll('[data-act="back"]').forEach((b) => b.remove());
        if (backBtn) viewHeader.insertAdjacentHTML('afterbegin', backBtn);

        let kicker = 'Library', title = 'Songs', color = TENDER[0], art = '', sub = '';
        const count = isCardView(view.type) ? cards.length : base.length;
        const songsLine = (paths) => `${plural(paths.length, 'song')}${paths.length ? `, ${formatLong(totalDuration(paths))}` : ''}`;
        const iconTile = (c, icon) => `<div class="flex h-full w-full items-center justify-center text-ink" style="background:linear-gradient(135deg, ${c}, color-mix(in srgb, ${c} 35%, #121110))">${icon}</div>`;
        const firstArt = (paths) => paths.find((p) => T(p).has_art);

        switch (view.type) {
            case 'songs':
                kicker = 'Library'; title = 'Songs';
                art = iconTile(TENDER[0], ICON.note.replace('h-1/2 w-1/2 max-h-6 max-w-6', 'h-1/3 w-1/3'));
                sub = songsLine(base);
                break;
            case 'playlist': {
                kicker = 'Playlist'; title = view.name; color = hashColor(view.name);
                const arts = [...new Set(base.filter((p) => T(p).has_art).map((p) => T(p).album || p))]
                    .slice(0, 4).map((k) => base.find((p) => (T(p).album || p) === k));
                if (arts.length >= 4) art = `<div class="grid h-full w-full grid-cols-2">${arts.map((p) => `<img src="${artUrl(p, 240)}" class="h-full w-full object-cover" alt="">`).join('')}</div>`;
                else if (arts.length) art = `<img src="${artUrl(arts[0], 480)}" class="h-full w-full object-cover" alt="">`;
                else art = iconTile(color, ICON.note.replace('h-1/2 w-1/2 max-h-6 max-w-6', 'h-1/3 w-1/3'));
                sub = `${songsLine(base)} · synced to phone via Syncthing`;
                break;
            }
            case 'artist': {
                kicker = 'Artist'; title = view.name;
                const a = firstArt(base);
                art = a ? `<img src="${artUrl(a, 480)}" class="h-full w-full rounded-full object-cover" alt="">` : '';
                const albums = new Set(base.map((p) => T(p).album).filter(Boolean));
                sub = `${plural(albums.size, 'album')} · ${songsLine(base)}`;
                color = hashColor(view.name);
                break;
            }
            case 'album': {
                const t0 = T(base[0] || '');
                kicker = 'Album'; title = t0.album || 'Unknown album';
                const a = firstArt(base);
                art = a ? `<img src="${artUrl(a, 480)}" class="h-full w-full object-cover" alt="">` : '';
                sub = `<button type="button" class="font-bold text-mist hover:underline" data-go-artist="${esc(albumArtistOf(t0))}">${esc(albumArtistOf(t0))}</button>${t0.year ? ` · ${esc(t0.year)}` : ''} · ${songsLine(base)}`;
                color = hashColor(title);
                break;
            }
            case 'genre':
                kicker = 'Genre'; title = view.name || 'No genre'; color = hashColor(title);
                art = iconTile(color, ICON.bars);
                sub = songsLine(base);
                break;
            case 'artists': kicker = 'Browse'; title = 'Artists'; color = TENDER[3]; sub = plural(count, 'artist'); break;
            case 'albums': kicker = 'Browse'; title = 'Albums'; color = TENDER[4]; sub = plural(count, 'album'); break;
            case 'genres':
                kicker = 'Browse'; title = 'Genres'; color = TENDER[2];
                sub = `${plural(count, 'genre')} · ${allPaths.filter((p) => !T(p).genre).length.toLocaleString()} songs have no genre tag`;
                break;
            case 'explicit':
                kicker = 'Tools'; title = 'Explicit check'; color = TENDER[2];
                art = iconTile(color, '<span class="text-7xl font-extrabold">E</span>');
                sub = 'Find songs where you have the clean version of an explicit track.';
                break;
            case 'loudness':
                kicker = 'Tools'; title = 'Volume leveling'; color = TENDER[1];
                art = iconTile(color, ICON.bars);
                sub = 'Measure every song and play them back at the same perceived loudness.';
                break;
            default: break;
        }
        if (!loaded) sub = 'Scanning your library…';
        const q = searchInput.value.trim();
        if (q && !isCardView(view.type)) sub = `${plural(visible.length, 'match')} for “${esc(q)}” · ` + sub;

        viewKicker.textContent = kicker;
        viewTitle.textContent = title;
        viewTitle.title = title;
        stickyTitle.textContent = title;
        viewSubtitle.innerHTML = sub;
        viewArt.innerHTML = art;
        viewArt.classList.toggle('sm:flex', Boolean(art));
        viewArt.classList.toggle('rounded-full', view.type === 'artist');
        viewArt.classList.toggle('rounded-md', view.type !== 'artist');
        viewTitle.className = `mt-1 truncate pb-1 font-extrabold tracking-tight ${title.length > 28 ? 'text-3xl lg:text-5xl' : 'text-4xl lg:text-7xl'}`;
        setHeaderColor(color);
        const artPath = view.type === 'album' || view.type === 'artist' ? firstArt(base) : null;
        if (artPath) {
            const token = `${view.type}:${view.name || view.key}`;
            averageColor(artPath).then((c) => {
                if (c && token === `${view.type}:${view.name || view.key}`) setHeaderColor(c);
            });
        }
    }

    function renderToolbar() {
        const cardView = isCardView(view.type);
        playViewBtn.classList.toggle('hidden', cardView);
        shuffleViewBtn.classList.toggle('hidden', cardView);
        playViewBtn.disabled = visible.length === 0;
        shuffleViewBtn.disabled = visible.length === 0;
        const s = sortStateFor(view.type);
        sortLabel.textContent = cardView
            ? CARD_SORTS[s.key].label
            : (s.key === 'default' ? defaultSortLabel() : `${SORT_KEYS[s.key].label} ${s.dir === 1 ? '↑' : '↓'}`);
        viewActions.innerHTML = view.type === 'playlist'
            ? `<button type="button" class="btn-icon" data-act="playlist-menu" title="More options for ${esc(view.name)}" aria-label="More options">${ICON.more.replace('h-4 w-4', 'h-7 w-7')}</button>`
            : '';
        searchInput.placeholder = cardView ? `Search ${view.type}` : 'Search in view';
        updatePlayViewBtn();
    }

    function updatePlayViewBtn() {
        const playingHere = nowPlaying && !audio.paused && visible.includes(nowPlaying);
        playViewBtn.innerHTML = playingHere
            ? '<svg class="h-6 w-6" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 5h4v14H6V5Zm8 0h4v14h-4V5Z"/></svg>'
            : '<svg class="h-6 w-6" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7L8 5Z"/></svg>';
        playViewBtn.title = playingHere ? 'Pause' : 'Play';
        playViewBtn.setAttribute('aria-label', playViewBtn.title);
    }

    function updateNavActive() {
        const map = { artist: 'artists', album: 'albums', genre: 'genres' };
        const active = map[view.type] || view.type;
        mainNav.querySelectorAll('.nav-item').forEach((b) => { b.dataset.active = String(b.dataset.view === active); });
        sidebarPlaylists.querySelectorAll('[data-playlist]').forEach((b) => {
            b.dataset.active = String(view.type === 'playlist' && b.dataset.playlist === view.name);
        });
    }

    // --------------------------------------------------------- track table
    function loudColor(lufs) {
        if (lufs > settings.target + 3) return { text: 'text-signal-warn', bar: 'bg-signal-warn' };
        if (lufs < settings.target - 4) return { text: 'text-signal-cool', bar: 'bg-signal-cool' };
        return { text: 'text-mist-soft', bar: 'bg-mist-soft' };
    }
    function loudCell(t) {
        if (t.lufs == null) {
            if (t.error && t.analyzed) return `<span class="text-[13px] text-signal-danger/80" title="${esc(t.error)}">failed</span>`;
            return '<span class="text-[13px] text-mist-mute" title="Not analyzed yet">—</span>';
        }
        const c = loudColor(t.lufs);
        const pct = clamp(((t.lufs + 30) / 26) * 100, 3, 100);
        const lvl = levelGainDb(t.path);
        const tip = `${t.lufs.toFixed(1)} LUFS integrated · true peak ${t.peak != null ? t.peak.toFixed(1) + ' dBTP' : 'n/a'}${t.lra != null ? ` · range ${t.lra.toFixed(1)} LU` : ''}\nLeveling: ${lvl.db >= 0 ? '+' : ''}${lvl.db.toFixed(1)} dB at ${settings.target} LUFS`;
        return `<div class="flex items-center gap-2" title="${esc(tip)}"><span class="w-8 text-right text-[13px] tabular-nums ${c.text}">${minus(t.lufs.toFixed(1))}</span><span class="relative h-1 flex-1 overflow-hidden rounded-full bg-ink-border"><span class="absolute inset-y-0 left-0 rounded-full ${c.bar}" style="width:${pct}%"></span></span></div>`;
    }

    function explicitBadge(t) {
        if (t.explicit === 'explicit') {
            return `<span class="mr-1.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] bg-mist-soft text-[9px] font-extrabold text-ink" title="${esc(EXPLICIT_INFO.explicit.tip)}">E</span>`;
        }
        if (isFlagged(t)) {
            return `<span class="mr-1.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] bg-signal-warn text-[9px] font-extrabold text-ink" title="${esc(EXPLICIT_INFO[t.explicit].tip)}">C</span>`;
        }
        return '';
    }

    function artistLinks(t) {
        const names = artistsOf(t);
        if (!names.length) return '<span>Unknown artist</span>';
        return names.map((n) => `<span role="link" tabindex="-1" class="cursor-pointer hover:text-mist hover:underline" data-go-artist="${esc(n)}">${esc(n)}</span>`).join(', ');
    }

    function listChips(path) {
        const lists = playlistIndex.get(path);
        if (!lists || !lists.size) return '';
        const names = [...lists];
        const show = names.slice(0, 2).map((n) => `<span class="max-w-[7rem] truncate rounded-full px-2 py-0.5 text-[11px] font-semibold ${view.type === 'playlist' && n === view.name ? 'bg-signal/15 text-signal' : 'bg-ink-panel text-mist-soft'}" data-go-playlist="${esc(n)}">${esc(n)}</span>`).join('');
        return show + (names.length > 2 ? `<span class="rounded-full bg-ink-panel px-2 py-0.5 text-[11px] text-mist-mute" title="${esc(names.slice(2).join(', '))}">+${names.length - 2}</span>` : '');
    }

    function rowHtml(p, i, reorder) {
        const t = T(p);
        const album = t.album
            ? `<span role="link" tabindex="-1" class="cursor-pointer hover:text-mist hover:underline" data-go-album="${esc(albumKeyOf(t))}">${esc(t.album)}</span>`
            : '';
        return `<div class="track-row track-grid group h-14 select-none rounded-md px-4 text-sm transition-colors hover:bg-ink-hover" data-i="${i}" role="row"${reorder ? ' draggable="true"' : ''}>
<div class="flex justify-end text-[15px] tabular-nums text-mist-soft"><span class="idx-num">${i + 1}</span><span class="idx-eq h-3.5 items-end gap-[2px]" aria-hidden="true"><i class="eq-bar h-full"></i><i class="eq-bar h-full"></i><i class="eq-bar h-full"></i></span><button type="button" class="idx-play items-center text-mist" data-act="play" aria-label="Play ${esc(titleOf(t))}">${ICON.play}</button></div>
<div class="flex min-w-0 items-center gap-3">${artTile(p, 80, 'h-10 w-10 shrink-0', false)}<div class="min-w-0"><div class="track-title truncate text-[15px] font-medium text-mist">${esc(titleOf(t))}</div><div class="flex min-w-0 items-center text-[13px] text-mist-soft"><span class="x-badge contents">${explicitBadge(t)}</span><span class="truncate">${artistLinks(t)}${view.type === 'explicit' && t.explicit_alt_id ? ` · <a href="${deezerUrl(t.explicit_alt_id)}" target="_blank" rel="noopener" class="font-semibold text-signal-warn hover:underline" title="${esc(t.explicit_alt_title || '')}">Explicit version on Deezer ↗</a>` : ''}</span></div></div></div>
<div class="col-album truncate text-[13px] text-mist-soft">${album}</div>
<div class="col-genre truncate text-[13px] text-mist-soft">${t.genre ? `<span role="link" tabindex="-1" class="cursor-pointer hover:text-mist hover:underline" data-go-genre="${esc(t.genre)}">${esc(t.genre)}</span>` : ''}</div>
<div class="col-lists min-w-0 gap-1 overflow-hidden">${listChips(p)}</div>
<div class="col-year text-[13px] tabular-nums text-mist-soft">${esc(t.year || '')}</div>
<div class="col-loud">${loudCell(t)}</div>
<div class="text-right text-[13px] tabular-nums text-mist-soft">${formatTime(t.duration)}</div>
<div class="flex justify-end"><button type="button" class="track-more btn-icon p-1.5" data-act="menu" aria-label="More options">${ICON.more}</button></div>
</div>`;
    }

    function headerCell(label, key, cls = '') {
        const s = sortStateFor(view.type);
        const active = s.key === key;
        const arrow = active ? (s.dir === 1 ? '↑' : '↓') : '';
        return `<div class="${cls} min-w-0"><button type="button" data-sort="${key}" class="flex max-w-full items-center gap-1 truncate text-left hover:text-mist ${active ? 'text-signal' : ''}">${label}${arrow ? `<span aria-hidden="true">${arrow}</span>` : ''}</button></div>`;
    }

    function renderTracks() {
        const reorder = isReorderable();
        let html = '';
        if (view.type === 'loudness') html += loudnessPanelHtml();
        if (view.type === 'explicit') html += explicitPanelHtml();
        if (!loaded) {
            viewBody.innerHTML = '<div class="px-6 py-16 text-center text-mist-soft">Scanning your library…</div>';
            rowEls = []; rowByPath = new Map();
            return;
        }
        if (!visible.length) {
            const msg = searchInput.value.trim()
                ? 'No songs match your search.'
                : view.type === 'playlist' ? 'This playlist is empty. Select songs anywhere and choose Add to playlist.'
                    : view.type === 'explicit' ? (allPaths.some((p) => T(p).explicit) ? 'No songs in this group.' : 'Run the check to sort your songs into these groups.')
                        : 'No songs here yet.';
            viewBody.innerHTML = html + `<div class="px-6 py-16 text-center text-mist-soft">${msg}</div>`;
            rowEls = []; rowByPath = new Map();
            return;
        }
        const s = sortStateFor(view.type);
        html += `<div class="sticky top-[4.5rem] z-10 mx-2 mb-2 border-b border-ink-border/70 bg-ink-raised"><div class="track-grid h-9 px-4 text-[13px] font-medium text-mist-soft">
<button type="button" data-sort="default" class="text-right hover:text-mist ${s.key === 'default' ? 'text-signal' : ''}" title="${esc(defaultSortLabel())}">#</button>
${headerCell('Title', 'title')}
${headerCell('Album', 'album', 'col-album')}
${headerCell('Genre', 'genre', 'col-genre')}
<span class="col-lists">Playlists</span>
${headerCell('Year', 'year', 'col-year')}
${headerCell('Loudness', 'loudness', 'col-loud')}
<button type="button" data-sort="duration" class="flex items-center justify-end hover:text-mist ${s.key === 'duration' ? 'text-signal' : ''}" title="Duration" aria-label="Sort by duration">${ICON.clock}</button>
<span></span></div></div><div id="track-rows" class="px-2" role="rowgroup">`;
        html += visible.map((p, i) => rowHtml(p, i, reorder)).join('');
        html += '</div>';
        viewBody.innerHTML = html;
        rowEls = Array.from(viewBody.querySelectorAll('#track-rows > .track-row'));
        rowByPath = new Map();
        rowEls.forEach((el, i) => rowByPath.set(visible[i], el));
        syncRowStates();
    }

    function syncRowStates() {
        const audible = !audio.paused;
        for (let i = 0; i < rowEls.length; i += 1) {
            const p = visible[i];
            const el = rowEls[i];
            el.classList.toggle('selected', selection.has(p));
            const playing = p === nowPlaying;
            el.classList.toggle('playing', playing);
            el.classList.toggle('audible', playing && audible);
        }
    }

    function refreshLoudCells() {
        rowEls.forEach((el, i) => {
            const cell = el.querySelector('.col-loud');
            if (cell) cell.innerHTML = loudCell(T(visible[i]));
        });
    }

    // --------------------------------------------------------------- cards
    function renderCards() {
        const round = view.type === 'artists';
        if (!cards.length) {
            viewBody.innerHTML = '<div class="px-6 py-16 text-center text-mist-soft">Nothing found.</div>';
            return;
        }
        viewBody.innerHTML = `<div class="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-1 px-3 pt-3">${cards.map((c, i) => {
            let tile;
            if (view.type === 'genres') {
                const color = c.key ? hashColor(c.name) : '#57534f';
                tile = `<div class="relative aspect-square w-full overflow-hidden rounded-md p-3" style="background:${color}"><div class="text-xl font-extrabold leading-tight text-ink">${esc(c.name)}</div>${c.art ? `<img src="${artUrl(c.art, 160)}" loading="lazy" alt="" class="absolute -bottom-2 -right-4 h-20 w-20 rotate-[25deg] rounded shadow-pop">` : ''}</div>`;
            } else {
                tile = c.art
                    ? `<img src="${artUrl(c.art, 320)}" loading="lazy" decoding="async" alt="" class="h-full w-full object-cover">`
                    : `<div class="flex h-full w-full items-center justify-center text-mist-mute">${ICON.note}</div>`;
                tile = `<div class="relative aspect-square w-full overflow-hidden ${round ? 'rounded-full' : 'rounded-md'} bg-ink-panel shadow-[0_8px_24px_rgba(0,0,0,0.5)]">${tile}</div>`;
            }
            const sub = view.type === 'albums'
                ? `${c.year ? esc(c.year) + ' · ' : ''}${esc(c.sub)}`
                : plural(c.paths.length, 'song');
            return `<div class="card group relative cursor-pointer" data-card="${i}" role="button" tabindex="0">
<div class="relative">${tile}<button type="button" data-act="play-card" class="card-play absolute bottom-2 right-2 flex h-11 w-11 items-center justify-center rounded-full bg-signal text-ink shadow-[0_8px_16px_rgba(0,0,0,0.4)] hover:scale-105" aria-label="Play ${esc(c.name)}">${ICON.play.replace('h-4 w-4', 'h-5 w-5')}</button></div>
<div class="min-w-0"><div class="truncate text-[15px] font-bold">${esc(c.name)}</div><div class="truncate text-[13px] text-mist-soft">${sub}</div></div></div>`;
        }).join('')}</div>`;
    }

    function openCard(c) {
        if (view.type === 'artists') navigate({ type: 'artist', name: c.name });
        else if (view.type === 'albums') navigate({ type: 'album', key: c.key });
        else navigate({ type: 'genre', name: c.key });
    }

    // ------------------------------------------------------ loudness panel
    function percentile(sorted, q) {
        if (!sorted.length) return null;
        const i = clamp(Math.round((sorted.length - 1) * q), 0, sorted.length - 1);
        return sorted[i];
    }
    function loudStats() {
        const measured = allPaths.map((p) => T(p)).filter((t) => t.lufs != null);
        const values = measured.map((t) => t.lufs).sort((a, b) => a - b);
        const failed = allPaths.filter((p) => T(p).analyzed && T(p).lufs == null).length;
        const needRg = measured.filter((t) => t.rg_gain == null || Math.abs(t.rg_gain - (RG_REFERENCE - t.lufs)) > 0.05).length;
        return {
            total: allPaths.length, analyzed: values.length, failed, needRg, values,
            median: percentile(values, 0.5), p10: percentile(values, 0.1), p90: percentile(values, 0.9),
            min: values[0], max: values[values.length - 1],
        };
    }
    let analysis = { running: false, done: 0, total: 0, errors: 0, seq: 0, current: [] };

    function histogramHtml(values) {
        const lo = -26, hi = -4;
        const buckets = new Array(hi - lo).fill(0);
        values.forEach((v) => { buckets[clamp(Math.floor(v) - lo, 0, buckets.length - 1)] += 1; });
        const max = Math.max(1, ...buckets);
        const targetPos = ((settings.target - lo) / (hi - lo)) * 100;
        const bars = buckets.map((n, i) => {
            const c = loudColor(lo + i + 0.5);
            return `<div class="flex h-full flex-1 items-end" title="${lo + i} to ${lo + i + 1} LUFS: ${n} songs"><div class="w-full rounded-t-sm ${c.bar} ${n ? '' : 'opacity-0'}" style="height:${Math.max(n ? 4 : 0, (n / max) * 100)}%"></div></div>`;
        }).join('');
        const ticks = [-24, -18, -12, -6].map((v) => `<span class="absolute -translate-x-1/2" style="left:${((v - lo) / (hi - lo)) * 100}%">${minus(v)}</span>`).join('');
        return `<div class="relative mt-5"><div class="flex h-28 items-end gap-[3px]">${bars}</div>
<div class="pointer-events-none absolute inset-y-0 w-px bg-signal" style="left:${targetPos}%"><span class="absolute -top-5 -translate-x-1/2 whitespace-nowrap rounded bg-signal px-1.5 text-[10px] font-bold text-ink">target ${minus(settings.target)}</span></div></div>
<div class="relative mt-2 h-4 border-t border-ink-border text-[11px] tabular-nums text-mist-mute">${ticks}<span class="absolute right-0">LUFS</span></div>`;
    }

    function switchHtml(act, on, label) {
        return `<button type="button" role="switch" aria-checked="${on}" data-act="${act}" class="flex w-full items-center justify-between gap-4 py-2 text-left text-sm font-semibold"><span>${label}</span><span class="relative h-5 w-9 shrink-0 rounded-full transition ${on ? 'bg-signal' : 'bg-chrome-edge'}"><span class="absolute top-0.5 h-4 w-4 rounded-full bg-mist transition-all ${on ? 'left-[1.125rem]' : 'left-0.5'}"></span></span></button>`;
    }

    function loudnessPanelHtml() {
        const s = loudStats();
        const pct = s.total ? Math.round((s.analyzed / s.total) * 100) : 0;
        const spread = s.analyzed > 4 ? s.p90 - s.p10 : null;
        const running = analysis.running;
        const remaining = s.total - s.analyzed - s.failed;
        const progress = running && analysis.total
            ? `<div class="mt-4"><div class="flex justify-between text-xs text-mist-soft"><span>Analyzing… ${analysis.done.toLocaleString()} of ${analysis.total.toLocaleString()}</span><span class="tabular-nums">${Math.round((analysis.done / analysis.total) * 100)}%</span></div><div class="mt-1.5 h-1 overflow-hidden rounded-full bg-ink-border"><div class="h-full rounded-full bg-signal transition-[width] duration-700" style="width:${(analysis.done / analysis.total) * 100}%"></div></div>${analysis.current && analysis.current.length ? `<div class="mt-1.5 truncate text-xs text-mist-mute">${esc(basename(analysis.current[0]))}</div>` : ''}</div>`
            : '';
        const analyzeBtn = running
            ? '<button type="button" class="btn-ghost" data-act="cancel-analysis">Stop</button>'
            : `<button type="button" class="btn-primary" data-act="analyze" ${remaining ? '' : 'disabled'}>${remaining ? `Analyze ${plural(remaining, 'song')}` : 'All songs analyzed'}</button>`;
        const story = spread != null
            ? `<p class="mt-1 text-sm text-mist-soft">Your loudest 10% of songs are <b class="text-signal-warn">${spread.toFixed(1)} dB</b> louder than your quietest 10%. Leveling closes that gap.</p>`
            : '<p class="mt-1 text-sm text-mist-soft">Analysis reads each MP3 once with ffmpeg (EBU R128, the same method streaming services use). Results are cached, so it only runs again for new or changed files.</p>';
        const targets = TARGETS.map((tg) => `<button type="button" class="chip" data-act="target" data-target="${tg.lufs}" aria-pressed="${settings.target === tg.lufs}">${tg.label} <span class="ml-1 font-medium opacity-70">${minus(tg.lufs)}</span></button>`).join('');
        return `<section id="loud-panel" class="grid gap-3 px-6 pb-8 pt-2 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
<div class="rounded-lg bg-black/20 p-5">
  <div class="flex flex-wrap items-baseline justify-between gap-2"><h3 class="text-lg font-bold">Your library</h3><span class="text-sm tabular-nums text-mist-soft">${s.analyzed.toLocaleString()} of ${s.total.toLocaleString()} measured · ${pct}%${s.failed ? ` · ${s.failed} failed` : ''}</span></div>
  ${story}
  ${s.analyzed ? histogramHtml(s.values) : ''}
  ${s.analyzed ? `<dl class="mt-5 grid grid-cols-3 gap-3 text-sm"><div><dt class="text-xs text-mist-mute">Quietest</dt><dd class="font-bold tabular-nums text-signal-cool">${minus(s.min.toFixed(1))} LUFS</dd></div><div><dt class="text-xs text-mist-mute">Median</dt><dd class="font-bold tabular-nums">${minus(s.median.toFixed(1))} LUFS</dd></div><div><dt class="text-xs text-mist-mute">Loudest</dt><dd class="font-bold tabular-nums text-signal-warn">${minus(s.max.toFixed(1))} LUFS</dd></div></dl>` : ''}
  ${progress}
  <div class="mt-5 flex flex-wrap gap-2">${analyzeBtn}${!running && s.analyzed ? '<button type="button" class="btn-ghost" data-act="reanalyze">Re-measure everything</button>' : ''}</div>
</div>
<div class="flex flex-col gap-3">
  <div class="rounded-lg bg-black/20 p-5">
    <h3 class="text-lg font-bold">Level playback here</h3>
    <p class="mt-1 text-sm text-mist-soft">Turns each song up or down as it plays. Your files are not changed.</p>
    <div class="mt-3">${switchHtml('toggle-leveling', settings.leveling, 'Volume leveling')}${switchHtml('toggle-clip', settings.preventClipping, 'Limit boosts on very dynamic songs')}</div>
    <div class="mt-2 text-xs font-semibold text-mist-soft">Target loudness</div>
    <div class="mt-2 flex flex-wrap gap-2">${targets}</div>
  </div>
  <div class="rounded-lg bg-black/20 p-5">
    <h3 class="text-lg font-bold">Level on your phone</h3>
    <p class="mt-1 text-sm text-mist-soft">Writes ReplayGain tags (${minus(RG_REFERENCE)} LUFS reference) into the MP3s. The audio itself is untouched. Poweramp, Musicolet, VLC and most Android players read these tags once ReplayGain is switched on in their settings. Syncthing will re-sync each tagged file once.</p>
    <div class="mt-4 flex flex-wrap items-center gap-3"><button type="button" class="btn-ghost" data-act="write-rg" ${s.needRg ? '' : 'disabled'}>${s.needRg ? `Write tags to ${plural(s.needRg, 'song')}` : 'All measured songs tagged'}</button></div>
  </div>
</div>
</section>`;
    }

    function refreshLoudnessPanel() {
        const panel = document.getElementById('loud-panel');
        if (!panel) return;
        const holder = document.createElement('div');
        holder.innerHTML = loudnessPanelHtml();
        panel.replaceWith(holder.firstElementChild);
    }

    function updateLoudBadge() {
        const s = loudStats();
        const remaining = s.total - s.analyzed - s.failed;
        if (analysis.running && analysis.total) {
            navLoudBadge.textContent = `${Math.round((analysis.done / analysis.total) * 100)}%`;
            navLoudBadge.classList.remove('hidden');
        } else if (remaining > 0) {
            navLoudBadge.textContent = remaining.toLocaleString();
            navLoudBadge.title = `${remaining} songs not analyzed`;
            navLoudBadge.classList.remove('hidden');
        } else navLoudBadge.classList.add('hidden');
    }

    // ------------------------------------------------------ explicit check
    function explicitCounts() {
        const c = { total: allPaths.length };
        EXPLICIT_FILTERS.forEach((f) => { c[f.key] = 0; });
        for (const p of allPaths) {
            const st = T(p).explicit;
            const f = EXPLICIT_FILTERS.find((x) => x.match(st));
            if (f) c[f.key] += 1;
        }
        return c;
    }

    function explicitPanelHtml() {
        const c = explicitCounts();
        const active = view.filter || 'flagged';
        const running = explicitJob.running;
        const checked = c.total - c.unchecked;
        const progress = running && explicitJob.total
            ? `<div class="mt-4"><div class="flex justify-between text-xs text-mist-soft"><span>Checking on Deezer… ${explicitJob.done.toLocaleString()} of ${explicitJob.total.toLocaleString()}</span><span class="tabular-nums">${Math.round((explicitJob.done / explicitJob.total) * 100)}%</span></div><div class="mt-1.5 h-1 overflow-hidden rounded-full bg-ink-border"><div class="h-full rounded-full bg-signal transition-[width] duration-700" style="width:${(explicitJob.done / explicitJob.total) * 100}%"></div></div></div>`
            : '';
        const err = explicitJob.errors
            ? `<p class="mt-3 text-xs text-signal-danger">${plural(explicitJob.errors, 'lookup')} failed${explicitJob.last_error ? `: ${esc(explicitJob.last_error)}` : ''}. Those songs stay unchecked; run the check again later.</p>`
            : '';
        const btn = running
            ? '<button type="button" class="btn-ghost" data-act="xcancel">Stop</button>'
            : `<button type="button" class="btn-primary" data-act="xcheck" ${c.unchecked ? '' : 'disabled'}>${c.unchecked ? `Check ${plural(c.unchecked, 'song')} on Deezer` : 'Everything checked'}</button>${checked ? '<button type="button" class="btn-ghost" data-act="xrecheck">Check everything again</button>' : ''}`;
        const chips = EXPLICIT_FILTERS.map((f) => `<button type="button" class="chip" data-act="xfilter" data-filter="${f.key}" aria-pressed="${active === f.key}">${f.label}<span class="ml-1.5 font-medium tabular-nums opacity-70">${c[f.key].toLocaleString()}</span></button>`).join('');
        const flaggedNote = c.flagged
            ? `<p class="mt-1 text-sm text-mist-soft"><b class="text-signal-warn">${plural(c.flagged, 'song')}</b> in your library ${c.flagged === 1 ? 'is a clean version' : 'are clean versions'} of explicit tracks. Each one links to the explicit version on Deezer so you can find it. Select them and use <b class="text-mist">Delete files</b> once you have the explicit copies.</p>`
            : '<p class="mt-1 text-sm text-mist-soft">Your files carry no explicit tag, but most have an ISRC, the code for one exact recording. Clean and explicit versions have different ISRCs, so Deezer can say which one you have.</p>';
        return `<section id="explicit-panel" class="px-6 pb-6 pt-2">
<div class="rounded-lg bg-black/20 p-5">
  <div class="flex flex-wrap items-baseline justify-between gap-2"><h3 class="text-lg font-bold">Clean or explicit?</h3><span class="text-sm tabular-nums text-mist-soft">${checked.toLocaleString()} of ${c.total.toLocaleString()} checked</span></div>
  ${flaggedNote}
  ${progress}${err}
  <div class="mt-4 flex flex-wrap gap-2">${btn}</div>
  <p class="mt-4 text-xs text-mist-mute">Sends each song's ISRC to api.deezer.com, plus artist and title for songs that aren't marked explicit (to search for an explicit version). Nothing else leaves your laptop, and no account is needed.</p>
</div>
<div class="mt-4 flex flex-wrap gap-2">${chips}</div>
</section>`;
    }

    function refreshExplicitPanel() {
        const panel = document.getElementById('explicit-panel');
        if (!panel) return;
        const holder = document.createElement('div');
        holder.innerHTML = explicitPanelHtml();
        panel.replaceWith(holder.firstElementChild);
    }

    function updateExplicitBadge() {
        const flagged = allPaths.filter((p) => isFlagged(T(p))).length;
        if (explicitJob.running && explicitJob.total) {
            navExplicitBadge.textContent = `${Math.round((explicitJob.done / explicitJob.total) * 100)}%`;
            navExplicitBadge.className = 'rounded-full bg-ink px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-mist-soft';
        } else if (flagged) {
            navExplicitBadge.textContent = flagged.toLocaleString();
            navExplicitBadge.title = `${flagged} clean versions found`;
            navExplicitBadge.className = 'rounded-full bg-signal-warn px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-ink';
        } else navExplicitBadge.className = 'hidden';
    }

    async function startExplicitCheck(paths, opts = {}) {
        try {
            const res = await api('/api/explicit/check', { paths: paths || null, force: !!opts.force });
            toast(res.queued ? `Checking ${plural(res.queued, 'song')} on Deezer…` : 'Nothing new to check');
            explicitJob = { ...explicitJob, ...res, seq: explicitJob.seq };
            if (!explicitPoll) explicitPoll = setInterval(pollExplicit, 1500);
            updateExplicitBadge();
            if (view.type === 'explicit') refreshExplicitPanel();
        } catch (e) {
            toast('Could not start the check: ' + e.message, { type: 'error', timeoutMs: 4000 });
        }
    }

    async function pollExplicit() {
        let s;
        try { s = await api(`/api/explicit/status?since=${explicitJob.seq || 0}`); } catch { return; }
        for (const r of s.results || []) {
            if (r.error) continue;
            const p = norm(r.path);
            const t = library.get(p);
            if (!t) continue;
            Object.assign(t, { explicit: r.explicit, deezer_id: r.deezer_id, explicit_alt_id: r.explicit_alt_id, explicit_alt_title: r.explicit_alt_title });
            const row = rowByPath.get(p);
            const slot = row && row.querySelector('.x-badge');
            if (slot) slot.innerHTML = explicitBadge(t);
        }
        explicitJob = s;
        updateExplicitBadge();
        if (view.type === 'explicit') refreshExplicitPanel();
        if (!s.running) {
            clearInterval(explicitPoll);
            explicitPoll = null;
            const flagged = allPaths.filter((p) => isFlagged(T(p))).length;
            if (s.total > 1) toast(`Deezer check done · ${plural(flagged, 'clean version')} found`, { timeoutMs: 4000 });
            if (view.type === 'explicit') {
                const keep = mainScroll.scrollTop;
                renderView();
                mainScroll.scrollTop = keep;
            }
        }
    }

    // ------------------------------------------------------ loudness logic
    function fallbackGain() {
        const vals = allPaths.map((p) => T(p).lufs).filter((v) => v != null).sort((a, b) => a - b);
        const med = percentile(vals, 0.5);
        return med == null ? 0 : settings.target - med;
    }
    let cachedFallback = null;
    function levelGainDb(path) {
        if (!settings.leveling || !path) return { db: 0, src: 'off' };
        const t = T(path);
        let lufs = t.lufs, peak = t.peak, src = 'measured';
        if (lufs == null && t.rg_gain != null) { lufs = RG_REFERENCE - t.rg_gain; peak = null; src = 'tag'; }
        let db;
        if (lufs == null) {
            if (cachedFallback == null) cachedFallback = fallbackGain();
            db = cachedFallback; src = 'estimate';
        } else {
            db = settings.target - lufs;
            if (settings.preventClipping && peak != null) db = Math.min(db, -1 - peak + LIMITER_ALLOWANCE_DB);
        }
        return { db: clamp(db, -24, 12), src };
    }

    async function startAnalysis(paths, opts = {}) {
        try {
            const res = await api('/api/loudness/analyze', { paths: paths || null, priority: !!opts.priority, force: !!opts.force });
            if (!opts.quiet) toast(res.queued ? `Measuring ${plural(res.queued, 'song')}…` : 'Nothing new to measure');
            analysis = { ...analysis, ...res, seq: analysis.seq };
            startPolling();
            if (view.type === 'loudness') refreshLoudnessPanel();
        } catch (e) {
            toast('Could not start analysis: ' + e.message, { type: 'error', timeoutMs: 4000 });
        }
    }

    let pollTimer = null;
    function startPolling() {
        if (pollTimer) return;
        pollTimer = setInterval(pollAnalysis, 1000);
    }
    async function pollAnalysis() {
        let s;
        try { s = await api(`/api/loudness/status?since=${analysis.seq || 0}`); } catch { return; }
        const changed = s.results || [];
        for (const r of changed) {
            const p = norm(r.path);
            const t = library.get(p);
            if (!t) continue;
            Object.assign(t, { lufs: r.lufs, peak: r.peak, lra: r.lra, analyzed: true, error: r.error });
            const row = rowByPath.get(p);
            if (row) {
                const cell = row.querySelector('.col-loud');
                if (cell) cell.innerHTML = loudCell(t);
            }
            if (p === nowPlaying) { applyLeveling(false); renderNowPlaying(); }
        }
        if (changed.length) cachedFallback = null;
        analysis = s;
        updateLoudBadge();
        if (view.type === 'loudness') refreshLoudnessPanel();
        if (!s.running) {
            clearInterval(pollTimer);
            pollTimer = null;
            if (s.total > 2) toast(`Finished measuring ${plural(s.done, 'song')}${s.errors ? ` (${s.errors} failed)` : ''}`);
        }
    }

    async function writeReplayGain(paths) {
        const s = loudStats();
        const n = paths ? paths.length : s.needRg;
        const ok = await confirmDialog({
            title: 'Write ReplayGain tags?',
            body: `This adds REPLAYGAIN_TRACK_GAIN and _PEAK tags to ${plural(n, 'MP3')} so phone players can level them. The audio is not re-encoded. Syncthing will re-sync each changed file once.`,
            ok: 'Write tags',
        });
        if (!ok) return;
        try {
            toast('Writing tags…', { timeoutMs: 1500 });
            const res = await api('/api/loudness/replaygain', { paths: paths || null });
            res.written.forEach((w) => { const t = library.get(norm(w.path)); if (t) t.rg_gain = w.rg_gain; });
            toast(`Tagged ${plural(res.written.length, 'song')}${res.failed.length ? ` · ${res.failed.length} failed` : ''}`, { type: res.failed.length ? 'warning' : 'info' });
            if (view.type === 'loudness') refreshLoudnessPanel();
        } catch (e) {
            toast('Error: ' + e.message, { type: 'error', timeoutMs: 4000 });
        }
    }

    // -------------------------------------------------------- audio graph
    let actx = null, levelNode = null, volNode = null;
    function ensureGraph() {
        if (actx) { if (actx.state === 'suspended') actx.resume(); return; }
        try {
            actx = new AudioContext();
            const src = actx.createMediaElementSource(audio);
            levelNode = actx.createGain();
            const limiter = actx.createDynamicsCompressor();
            limiter.threshold.value = -1.5;
            limiter.knee.value = 0;
            limiter.ratio.value = 20;
            limiter.attack.value = 0.001;
            limiter.release.value = 0.15;
            volNode = actx.createGain();
            src.connect(levelNode).connect(limiter).connect(volNode).connect(actx.destination);
            audio.volume = 1;
        } catch (e) {
            console.warn('Web Audio unavailable, leveling can only turn songs down', e);
            actx = null;
        }
        applyVolume();
        applyLeveling(true);
    }
    const userGain = () => (settings.muted ? 0 : (settings.volume / 100) ** 2);
    function applyVolume() {
        const v = userGain();
        if (volNode) volNode.gain.setTargetAtTime(v, actx.currentTime, 0.015);
        else audio.volume = clamp(v * 10 ** (levelGainDb(nowPlaying).db / 20), 0, 1);
        volumeBar.value = String(settings.volume);
        volumeBar.style.setProperty('--fill', `${settings.muted ? 0 : settings.volume}%`);
        muteBtn.style.opacity = settings.muted ? '0.5' : '1';
        muteBtn.title = settings.muted ? 'Unmute' : 'Mute';
    }
    function applyLeveling(immediate) {
        const { db } = levelGainDb(nowPlaying);
        const lin = 10 ** (db / 20);
        if (levelNode && actx) {
            const g = levelNode.gain;
            g.cancelScheduledValues(actx.currentTime);
            if (immediate) g.setValueAtTime(lin, actx.currentTime);
            else g.setTargetAtTime(lin, actx.currentTime, 0.4);
        } else {
            applyVolume();
        }
        levelingBtn.setAttribute('aria-pressed', String(settings.leveling));
        levelingDot.classList.toggle('hidden', !settings.leveling);
        levelingBtn.title = settings.leveling ? `Volume leveling on (${settings.target} LUFS)` : 'Volume leveling off';
    }
    function setLevelingSettings(patch) {
        Object.assign(settings, patch);
        saveSettings();
        cachedFallback = null;
        applyLeveling(false);
        renderNowPlaying();
        if (view.type === 'loudness') { refreshLoudnessPanel(); refreshLoudCells(); }
    }

    // ------------------------------------------------------------ playback
    function playTrack(path) {
        if (!path) return;
        nowPlaying = norm(path);
        playedSet.add(nowPlaying);
        ensureGraph();
        applyLeveling(true);
        audio.src = fileUrl(nowPlaying);
        audio.play().catch((err) => {
            if (err && (err.name === 'AbortError' || /interrupted/i.test(String(err.message || err)))) return;
            toast('Could not play: ' + (err && err.message ? err.message : String(err)), { type: 'error', timeoutMs: 4000 });
        });
        const t = T(nowPlaying);
        const toMeasure = [nowPlaying, queue[0]].filter((p) => p && T(p).lufs == null && !T(p).analyzed && !analysisRequested.has(p));
        if (toMeasure.length) {
            toMeasure.forEach((p) => analysisRequested.add(p));
            startAnalysis(toMeasure, { priority: true, quiet: true });
        }
        updateMediaSession(t);
        onPlaybackChanged();
    }

    function playNow(tracks) {
        const list = (Array.isArray(tracks) ? tracks : [tracks]).map(norm).filter(Boolean);
        if (!list.length) return;
        if (nowPlaying) history.push(nowPlaying);
        if (list.length > 1) queue = [...list.slice(1), ...queue];
        playTrack(list[0]);
    }
    function playNext(tracks) {
        const list = (Array.isArray(tracks) ? tracks : [tracks]).map(norm).filter(Boolean);
        if (!list.length) return;
        queue = [...list, ...queue];
        toast(list.length === 1 ? 'Playing next' : `${list.length} songs playing next`, { timeoutMs: 1800 });
        if (!nowPlaying) playTrack(queue.shift());
        else renderQueue();
    }
    function addToQueue(tracks) {
        const list = (Array.isArray(tracks) ? tracks : [tracks]).map(norm).filter(Boolean);
        if (!list.length) return;
        queue = [...queue, ...list];
        toast(list.length === 1 ? 'Added to queue' : `Added ${list.length} songs to queue`, { timeoutMs: 1800 });
        if (!nowPlaying) playTrack(queue.shift());
        else renderQueue();
    }
    function pickRandomAutoplay() {
        const pool = allPaths.filter((t) => t !== nowPlaying && !playedSet.has(t));
        const src = pool.length ? pool : allPaths.filter((t) => t !== nowPlaying);
        return src.length ? src[Math.floor(Math.random() * src.length)] : null;
    }
    function advanceNext() {
        if (nowPlaying) history.push(nowPlaying);
        if (queue.length) { playTrack(queue.shift()); return; }
        const random = pickRandomAutoplay();
        if (random) { playTrack(random); return; }
        nowPlaying = null;
        audio.removeAttribute('src');
        audio.load();
        onPlaybackChanged();
    }
    function goPrevious() {
        if (audio.currentTime > 3) { audio.currentTime = 0; return; }
        if (!history.length) return;
        const prev = history.pop();
        if (nowPlaying) queue.unshift(nowPlaying);
        playTrack(prev);
    }
    function playList(paths, shuffle) {
        let list = [...paths];
        if (shuffle) {
            for (let i = list.length - 1; i > 0; i -= 1) {
                const j = Math.floor(Math.random() * (i + 1));
                [list[i], list[j]] = [list[j], list[i]];
            }
        }
        list = list.slice(0, 2000);
        if (nowPlaying) history.push(nowPlaying);
        queue = list.slice(1);
        playTrack(list[0]);
    }

    function onPlaybackChanged() {
        updateTransport();
        syncRowStates();
        renderQueue();
        renderNowPlaying();
        updatePlayViewBtn();
    }

    function updateTransport() {
        const has = Boolean(nowPlaying);
        playPauseBtn.disabled = !has;
        nextBtn.disabled = !(queue.length || allPaths.length);
        prevBtn.disabled = !(history.length || (has && audio.currentTime > 3));
        seekBar.disabled = !has;
        clearQueueBtn.disabled = queue.length === 0;
        iconPlay.classList.toggle('hidden', has && !audio.paused);
        iconPause.classList.toggle('hidden', !has || audio.paused);
        playPauseBtn.title = has && !audio.paused ? 'Pause' : 'Play';
        playPauseBtn.setAttribute('aria-label', playPauseBtn.title);
        if (has) {
            const t = T(nowPlaying);
            nowTitle.textContent = titleOf(t);
            nowArtist.textContent = t.artist || 'Unknown artist';
            nowArt.innerHTML = t.has_art ? `<img src="${artUrl(nowPlaying, 128)}" alt="" class="h-full w-full object-cover">` : ICON.note;
            document.title = `${titleOf(t)} · ${t.artist || 'Unknown artist'}`;
        } else {
            nowTitle.textContent = 'Nothing playing';
            nowArtist.textContent = 'Double-click a song to listen';
            nowArt.innerHTML = ICON.note;
            timeElapsed.textContent = '0:00';
            timeTotal.textContent = '0:00';
            seekBar.value = '0';
            seekBar.style.setProperty('--fill', '0%');
            document.title = 'Music Manager';
        }
    }

    function renderNowPlaying() {
        if (!nowPlaying) {
            npCard.innerHTML = '<div class="flex aspect-square w-full flex-col items-center justify-center gap-3 rounded-lg bg-ink-panel/60 p-6 text-center text-sm text-mist-soft"><span class="flex h-14 w-14 items-center justify-center rounded-full bg-ink text-mist-mute">' + ICON.note + '</span>Double-click any song, or press the green button to play the whole view.</div>';
            return;
        }
        const t = T(nowPlaying);
        const lvl = levelGainDb(nowPlaying);
        const srcLabel = { measured: 'measured', tag: 'from existing ReplayGain tag', estimate: 'estimated, measuring now…', off: '' }[lvl.src];
        const loudRow = t.lufs != null
            ? `<div class="flex justify-between gap-3"><dt class="text-mist-soft">Loudness</dt><dd class="tabular-nums">${minus(t.lufs.toFixed(1))} LUFS</dd></div>`
            : '';
        const lvlRow = settings.leveling
            ? `<div class="flex justify-between gap-3"><dt class="text-mist-soft">Leveling</dt><dd class="text-right tabular-nums"><span class="text-signal">${lvl.db >= 0 ? '+' : minus('-')}${Math.abs(lvl.db).toFixed(1)} dB</span><span class="block text-[11px] text-mist-mute">${srcLabel}</span></dd></div>`
            : '<div class="flex justify-between gap-3"><dt class="text-mist-soft">Leveling</dt><dd class="text-mist-mute">off</dd></div>';
        npCard.innerHTML = `
<div class="aspect-square w-full overflow-hidden rounded-lg bg-ink-panel shadow-pop">${t.has_art ? `<img src="${artUrl(nowPlaying, 640)}" alt="" class="h-full w-full object-cover">` : `<div class="flex h-full w-full items-center justify-center text-mist-mute">${ICON.note}</div>`}</div>
<div class="mt-4 min-w-0"><div class="truncate text-2xl font-extrabold tracking-tight" title="${esc(titleOf(t))}">${esc(titleOf(t))}</div><div class="truncate text-sm text-mist-soft">${artistLinks(t)}</div></div>
<dl class="mt-4 space-y-2 rounded-lg bg-ink-panel/70 p-4 text-[13px]">
${t.album ? `<div class="flex justify-between gap-3"><dt class="text-mist-soft">Album</dt><dd class="min-w-0 truncate text-right"><span role="link" class="cursor-pointer hover:underline" data-go-album="${esc(albumKeyOf(t))}">${esc(t.album)}</span></dd></div>` : ''}
${t.year ? `<div class="flex justify-between gap-3"><dt class="text-mist-soft">Year</dt><dd>${esc(t.year)}</dd></div>` : ''}
${t.bitrate ? `<div class="flex justify-between gap-3"><dt class="text-mist-soft">Quality</dt><dd class="tabular-nums">${t.bitrate} kbps MP3</dd></div>` : ''}
${loudRow}${lvlRow}
${t.explicit ? `<div class="flex justify-between gap-3"><dt class="text-mist-soft">Lyrics</dt><dd class="text-right ${isFlagged(t) ? 'text-signal-warn' : ''}">${esc(EXPLICIT_INFO[t.explicit].label)}${t.explicit_alt_id ? `<a class="block text-[11px] font-semibold hover:underline" href="${deezerUrl(t.explicit_alt_id)}" target="_blank" rel="noopener">Explicit version on Deezer ↗</a>` : ''}</dd></div>` : ''}
</dl>`;
    }

    function queueRowHtml(p, i, kind) {
        const t = T(p);
        return `<div class="group flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 hover:bg-ink-hover" data-${kind}="${i}">
${artTile(p, 80, 'h-10 w-10 shrink-0', false)}
<div class="min-w-0 flex-1"><div class="truncate text-sm font-medium">${esc(titleOf(t))}</div><div class="truncate text-xs text-mist-soft">${esc(t.artist || 'Unknown artist')}</div></div>
${kind === 'q' ? `<button type="button" class="btn-icon p-1 opacity-0 group-hover:opacity-100 focus-visible:opacity-100" data-act="unqueue" aria-label="Remove from queue">${ICON.close}</button>` : ''}
</div>`;
    }
    function renderQueue() {
        const MAX = 60;
        queueList.innerHTML = queue.length
            ? queue.slice(0, MAX).map((p, i) => queueRowHtml(p, i, 'q')).join('') + (queue.length > MAX ? `<div class="px-2 py-2 text-xs text-mist-mute">and ${(queue.length - MAX).toLocaleString()} more</div>` : '')
            : '<div class="px-2 py-3 text-sm text-mist-mute">Queue is empty. When it runs out, a random song from your library plays next.</div>';
        const recent = [...history].reverse().slice(0, 20);
        historyList.innerHTML = recent.length
            ? recent.map((p, i) => queueRowHtml(p, i, 'h')).join('')
            : '<div class="px-2 py-3 text-sm text-mist-mute">Nothing played yet.</div>';
        clearQueueBtn.disabled = queue.length === 0;
        updateTransport();
    }

    function updateMediaSession(t) {
        if (!('mediaSession' in navigator) || !t) return;
        try {
            navigator.mediaSession.metadata = new MediaMetadata({
                title: titleOf(t), artist: t.artist || '', album: t.album || '',
                artwork: t.has_art ? [{ src: artUrl(t.path, 512), sizes: '512x512', type: 'image/jpeg' }] : [],
            });
        } catch { /* ignore */ }
    }
    if ('mediaSession' in navigator) {
        const ms = navigator.mediaSession;
        try {
            ms.setActionHandler('play', () => audio.play());
            ms.setActionHandler('pause', () => audio.pause());
            ms.setActionHandler('nexttrack', () => advanceNext());
            ms.setActionHandler('previoustrack', () => goPrevious());
        } catch { /* ignore */ }
    }

    // ----------------------------------------------------------- selection
    function updateSelectionBar() {
        const n = selection.size;
        selectionBar.classList.toggle('hidden', n === 0);
        selectionBar.classList.toggle('flex', n > 0);
        selectionCount.textContent = `${n.toLocaleString()} selected`;
        $('sel-remove').classList.toggle('hidden', view.type !== 'playlist');
        $('sel-delete').classList.toggle('hidden', view.type === 'playlist');
    }
    function selectedInOrder() {
        const inView = visible.filter((p) => selection.has(p));
        return inView.length === selection.size ? inView : [...selection];
    }
    function setSelection(paths) {
        selection = new Set(paths);
        syncRowStates();
        updateSelectionBar();
    }
    function selectRange(a, b, additive) {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        const range = visible.slice(lo, hi + 1);
        setSelection(additive ? [...selection, ...range] : range);
    }

    // ------------------------------------------------------- context menus
    let menuEl = null;
    function closeMenu() {
        if (menuEl) { menuEl.remove(); menuEl = null; }
    }
    function openMenu(items, x, y) {
        closeMenu();
        const m = document.createElement('div');
        m.className = 'rise fixed z-[70] min-w-[13rem] max-w-[18rem] rounded-md bg-ink-panel p-1 shadow-pop ring-1 ring-ink-border';
        m.setAttribute('role', 'menu');
        items.forEach((it) => {
            if (it === '-') { m.insertAdjacentHTML('beforeend', '<div class="my-1 h-px bg-ink-border"></div>'); return; }
            if (it.heading) { m.insertAdjacentHTML('beforeend', `<div class="truncate px-3 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wider text-mist-mute">${esc(it.heading)}</div>`); return; }
            const b = document.createElement('button');
            b.type = 'button';
            b.className = `menu-item ${it.danger ? 'text-signal-danger' : ''}`;
            b.setAttribute('role', it.checked !== undefined ? 'menuitemradio' : 'menuitem');
            if (it.checked !== undefined) b.setAttribute('aria-checked', String(it.checked));
            b.innerHTML = `<span class="flex-1 truncate">${esc(it.label)}</span>${it.hint ? `<span class="text-xs text-mist-mute">${esc(it.hint)}</span>` : ''}`;
            b.disabled = !!it.disabled;
            b.onclick = (e) => { e.stopPropagation(); closeMenu(); it.run(); };
            m.appendChild(b);
        });
        document.body.appendChild(m);
        const r = m.getBoundingClientRect();
        m.style.left = `${clamp(x, 8, window.innerWidth - r.width - 8)}px`;
        m.style.top = `${y + r.height > window.innerHeight - 8 ? Math.max(8, y - r.height) : y}px`;
        menuEl = m;
        const first = m.querySelector('button:not(:disabled)');
        if (first) first.focus({ preventScroll: true });
    }

    function trackMenu(paths, x, y) {
        const n = paths.length;
        const single = n === 1 ? T(paths[0]) : null;
        const what = n === 1 ? '' : ` ${n} songs`;
        const items = [];
        if (n > 1) items.push({ heading: `${n} songs selected` });
        items.push(
            { label: `Play${what} now`, run: () => playNow(paths) },
            { label: 'Play next', run: () => playNext(paths) },
            { label: 'Add to queue', run: () => addToQueue(paths) },
            '-',
            { label: 'Add to playlist…', run: () => openPlaylistModal('add', paths) },
            { label: 'Edit details…', run: () => openTagEditor(paths) },
        );
        if (single) {
            items.push('-');
            const artists = artistsOf(single);
            artists.slice(0, 3).forEach((a) => items.push({ label: artists.length > 1 ? `Go to ${a}` : 'Go to artist', run: () => navigate({ type: 'artist', name: a }) }));
            if (single.album) items.push({ label: 'Go to album', run: () => navigate({ type: 'album', key: albumKeyOf(single) }) });
        }
        if (single && single.explicit_alt_id) items.push('-', { label: 'Find explicit version on Deezer', run: () => window.open(deezerUrl(single.explicit_alt_id), '_blank', 'noopener') });
        if (single && single.deezer_id) items.push({ label: 'Open this recording on Deezer', run: () => window.open(deezerUrl(single.deezer_id), '_blank', 'noopener') });
        items.push('-', { label: n === 1 && single && single.lufs != null ? 'Measure loudness again' : 'Measure loudness', run: () => startAnalysis(paths, { priority: true, force: true }) });
        items.push({ label: n === 1 ? 'Download leveled MP3' : `Download${what} leveled (zip)`, hint: minus(settings.target), run: () => downloadLeveled(paths) });
        items.push({ label: 'Check clean / explicit on Deezer', run: () => startExplicitCheck(paths, { force: true }) });
        if (view.type === 'playlist') items.push({ label: 'Remove from this playlist', danger: true, run: () => removeFromPlaylist(paths) });
        else items.push({ label: n === 1 ? 'Delete file…' : `Delete ${n} files…`, danger: true, run: () => deleteFiles(paths) });
        openMenu(items, x, y);
    }

    function sortMenu() {
        const r = sortBtn.getBoundingClientRect();
        const s = sortStateFor(view.type);
        const pick = (key, dir) => {
            if (s.key === key) s.dir = -s.dir;
            else { s.key = key; s.dir = dir; }
            renderView();
        };
        let items;
        if (isCardView(view.type)) {
            items = [{ heading: 'Sort by' }, ...Object.entries(CARD_SORTS).map(([k, v]) => ({ label: v.label, checked: s.key === k, run: () => { s.key = k; s.dir = v.dir; renderView(); } }))];
        } else {
            items = [{ heading: 'Sort by' }, { label: defaultSortLabel(), checked: s.key === 'default', run: () => { s.key = 'default'; s.dir = 1; renderView(); } },
                ...Object.entries(SORT_KEYS).map(([k, v]) => ({ label: v.label, hint: s.key === k ? (s.dir === 1 ? '↑' : '↓') : '', checked: s.key === k, run: () => pick(k, v.dir) }))];
        }
        openMenu(items, r.right - 208, r.bottom + 6);
    }

    function playlistMenu(anchor) {
        const r = anchor.getBoundingClientRect();
        const name = view.name;
        openMenu([
            { heading: name },
            { label: 'Shuffle order and save', run: () => shufflePlaylist() },
            { label: 'Save copy / export for phone…', run: () => openPlaylistModal('export', visible, name) },
            { label: 'Write ReplayGain tags for these songs', run: () => writeReplayGain(base) },
            { label: 'Download leveled MP3s (zip)', hint: minus(settings.target), run: () => downloadLeveled(base, name) },
        ], r.left, r.bottom + 6);
    }

    // ------------------------------------------------- leveled downloads
    // The server re-encodes each song at the current target loudness and
    // sends it back; the files in the music folder are never changed.
    let leveledBusy = false;
    async function downloadLeveled(paths, zipName) {
        if (!paths.length) return;
        if (leveledBusy) { toast('Already preparing a download', { type: 'warning' }); return; }
        leveledBusy = true;
        const target = settings.target;
        const dismiss = toast(paths.length === 1
            ? `Leveling “${titleOf(T(paths[0]))}” to ${minus(target)} LUFS…`
            : `Leveling ${plural(paths.length, 'song')} to ${minus(target)} LUFS… this takes a few seconds per song`, { timeoutMs: 0 });
        try {
            const res = paths.length === 1
                ? await fetch(`/api/leveled/${paths[0].split('/').map(encodeURIComponent).join('/')}?target=${target}`)
                : await fetch('/api/leveled-zip', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ paths, target }) });
            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data.error || res.statusText);
            }
            const blob = await res.blob();
            const name = paths.length === 1
                ? paths[0].split('/').pop()
                : `${zipName ? `${zipName} · ` : ''}leveled ${target} LUFS.zip`;
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url; a.download = name;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 60000);
            dismiss();
            toast(`Saved ${name}`);
        } catch (e) {
            dismiss();
            toast(`Could not make leveled copy: ${e.message}`, { type: 'error', timeoutMs: 5000 });
        } finally {
            leveledBusy = false;
        }
    }

    // ---------------------------------------------------- playlist editing
    async function savePlaylist(name, tracks, phoneBase) {
        return api(`/api/playlists/${encodeURIComponent(name)}`, { tracks, phone_base: phoneBase || null });
    }
    async function shufflePlaylist() {
        const list = [...base];
        for (let i = list.length - 1; i > 0; i -= 1) {
            const j = Math.floor(Math.random() * (i + 1));
            [list[i], list[j]] = [list[j], list[i]];
        }
        playlistTracks.set(view.name, list);
        renderView();
        await savePlaylist(view.name, list);
        toast('Playlist shuffled and saved');
    }
    async function removeFromPlaylist(paths) {
        if (view.type !== 'playlist') return;
        const drop = new Set(paths);
        const list = base.filter((p) => !drop.has(p));
        playlistTracks.set(view.name, list);
        selection.clear();
        renderView();
        await savePlaylist(view.name, list);
        toast(`Removed ${plural(paths.length, 'song')} from ${view.name}`);
        await loadPlaylists();
    }
    async function deleteFiles(paths) {
        const n = paths.length;
        const ok = await confirmDialog({
            title: n === 1 ? 'Delete this file?' : `Delete ${n} files?`,
            body: `${n === 1 ? `“${titleOf(T(paths[0]))}”` : `${n} MP3s`} will be permanently deleted from ${musicDir || 'your music folder'}. Syncthing will remove ${n === 1 ? 'it' : 'them'} from your phone too. This cannot be undone.`,
            ok: n === 1 ? 'Delete file' : `Delete ${n} files`,
            danger: true,
        });
        if (!ok) return;
        try {
            const res = await api('/api/files/delete', { tracks: paths });
            if (res.deleted.length) toast(`Deleted ${plural(res.deleted.length, 'song')}`);
            if (res.failed.length) toast(`${plural(res.failed.length, 'file')} could not be deleted`, { type: 'warning', timeoutMs: 4000 });
            const gone = new Set(res.deleted.map(norm));
            queue = queue.filter((p) => !gone.has(p));
            selection.clear();
            await loadLibrary();
            renderView();
            renderQueue();
            loadPlaylists();
        } catch (e) {
            toast('Error: ' + e.message, { type: 'error', timeoutMs: 4000 });
        }
    }

    // drag to reorder (playlist, custom order only)
    let dragPaths = null;
    viewBody.addEventListener('dragstart', (e) => {
        const row = e.target.closest('.track-row');
        if (!row || !isReorderable()) return;
        const p = visible[+row.dataset.i];
        dragPaths = selection.has(p) && selection.size > 1 ? visible.filter((x) => selection.has(x)) : [p];
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', dragPaths.join('\n'));
    });
    viewBody.addEventListener('dragover', (e) => {
        if (!dragPaths) return;
        const row = e.target.closest('.track-row');
        if (!row) return;
        e.preventDefault();
        const r = row.getBoundingClientRect();
        const after = e.clientY > r.top + r.height / 2;
        rowEls.forEach((el) => el.classList.remove('drop-before', 'drop-after'));
        row.classList.add(after ? 'drop-after' : 'drop-before');
    });
    viewBody.addEventListener('drop', async (e) => {
        if (!dragPaths) return;
        const row = e.target.closest('.track-row');
        e.preventDefault();
        rowEls.forEach((el) => el.classList.remove('drop-before', 'drop-after'));
        const moving = dragPaths;
        dragPaths = null;
        if (!row) return;
        const target = visible[+row.dataset.i];
        if (moving.includes(target)) return;
        const r = row.getBoundingClientRect();
        const after = e.clientY > r.top + r.height / 2;
        const rest = base.filter((p) => !moving.includes(p));
        let at = rest.indexOf(target) + (after ? 1 : 0);
        rest.splice(at, 0, ...moving);
        playlistTracks.set(view.name, rest);
        const keep = mainScroll.scrollTop;
        renderView();
        mainScroll.scrollTop = keep;
        await savePlaylist(view.name, rest);
    });
    viewBody.addEventListener('dragend', () => {
        dragPaths = null;
        rowEls.forEach((el) => el.classList.remove('drop-before', 'drop-after'));
    });

    // ------------------------------------------------- view-body interaction
    let dragSel = null;
    let suppressClick = false;

    viewBody.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || e.shiftKey || e.ctrlKey || e.metaKey || isReorderable()) return;
        const row = e.target.closest('.track-row');
        if (!row || e.target.closest('button, a, [role="link"]')) return;
        dragSel = { start: +row.dataset.i, moved: false };
    });
    viewBody.addEventListener('pointermove', (e) => {
        if (!dragSel || !(e.buttons & 1)) return;
        const el = document.elementFromPoint(e.clientX, e.clientY);
        const row = el && el.closest('#track-rows > .track-row');
        if (!row) return;
        const i = +row.dataset.i;
        if (i === dragSel.start && !dragSel.moved) return;
        dragSel.moved = true;
        anchorIndex = dragSel.start;
        selectRange(dragSel.start, i, false);
    });
    window.addEventListener('pointerup', () => {
        if (dragSel && dragSel.moved) {
            suppressClick = true;
            setTimeout(() => { suppressClick = false; }, 0);
        }
        dragSel = null;
    });

    viewBody.addEventListener('click', (e) => {
        if (suppressClick) return;
        const t = e.target;
        if (t.closest('a[href]')) return;
        const act = t.closest('[data-act]');
        const row = t.closest('.track-row');
        const path = row ? visible[+row.dataset.i] : null;

        if (act) {
            const a = act.dataset.act;
            if (a === 'play' && path) { playNow(path); return; }
            if (a === 'menu' && path) {
                const paths = selection.has(path) && selection.size > 1 ? selectedInOrder() : [path];
                const r = act.getBoundingClientRect();
                trackMenu(paths, r.right - 208, r.bottom + 4);
                return;
            }
            if (a === 'play-card') {
                const c = cards[+t.closest('[data-card]').dataset.card];
                if (c) playList(view.type === 'albums' ? c.paths.sort((x, y) => cmpVal(T(x).disc, T(y).disc) || cmpVal(T(x).track, T(y).track)) : c.paths, view.type !== 'albums');
                return;
            }
            if (a === 'analyze') { startAnalysis(null); return; }
            if (a === 'reanalyze') {
                confirmDialog({ title: 'Re-measure every song?', body: `This runs ffmpeg over all ${allPaths.length.toLocaleString()} songs again. Only needed if files were replaced in place.`, ok: 'Re-measure' })
                    .then((ok) => ok && startAnalysis(allPaths, { force: true }));
                return;
            }
            if (a === 'cancel-analysis') { api('/api/loudness/cancel', {}).then((s) => { analysis = { ...analysis, ...s }; }); return; }
            if (a === 'write-rg') { writeReplayGain(null); return; }
            if (a === 'xcheck') { startExplicitCheck(null); return; }
            if (a === 'xcancel') { api('/api/explicit/cancel', {}).then((s) => { explicitJob = { ...explicitJob, ...s }; }); return; }
            if (a === 'xrecheck') {
                confirmDialog({ title: 'Check every song again?', body: `This looks up all ${allPaths.length.toLocaleString()} songs on Deezer again, about 6 minutes per 1,000 songs.`, ok: 'Check again' })
                    .then((ok) => ok && startExplicitCheck(allPaths, { force: true }));
                return;
            }
            if (a === 'xfilter') {
                view.filter = act.dataset.filter;
                selection.clear();
                const keep = mainScroll.scrollTop;
                renderView();
                mainScroll.scrollTop = keep;
                return;
            }
            if (a === 'toggle-leveling') { setLevelingSettings({ leveling: !settings.leveling }); return; }
            if (a === 'toggle-clip') { setLevelingSettings({ preventClipping: !settings.preventClipping }); return; }
            if (a === 'target') { setLevelingSettings({ target: Number(act.dataset.target) }); return; }
        }

        const sortEl = t.closest('[data-sort]');
        if (sortEl) {
            const key = sortEl.dataset.sort;
            const s = sortStateFor(view.type);
            if (s.key === key) s.dir = key === 'default' ? 1 : -s.dir;
            else { s.key = key; s.dir = key === 'default' ? 1 : SORT_KEYS[key].dir; }
            renderView();
            return;
        }
        if (handleGoLinks(t)) return;

        const card = t.closest('[data-card]');
        if (card) { openCard(cards[+card.dataset.card]); return; }

        if (row && path) {
            const i = +row.dataset.i;
            if (e.shiftKey && anchorIndex >= 0) selectRange(anchorIndex, i, e.ctrlKey || e.metaKey);
            else if (e.ctrlKey || e.metaKey) {
                const next = new Set(selection);
                if (next.has(path)) next.delete(path); else next.add(path);
                anchorIndex = i;
                setSelection(next);
            } else {
                anchorIndex = i;
                setSelection([path]);
            }
        }
    });
    viewBody.addEventListener('dblclick', (e) => {
        const row = e.target.closest('.track-row');
        if (!row || e.target.closest('button, a, [role="link"]')) return;
        playNow(visible[+row.dataset.i]);
    });
    viewBody.addEventListener('keydown', (e) => {
        const card = e.target.closest('[data-card]');
        if (card && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openCard(cards[+card.dataset.card]); }
    });
    viewBody.addEventListener('contextmenu', (e) => {
        const row = e.target.closest('.track-row');
        if (!row) return;
        e.preventDefault();
        const path = visible[+row.dataset.i];
        if (!selection.has(path)) { anchorIndex = +row.dataset.i; setSelection([path]); }
        trackMenu(selectedInOrder(), e.clientX, e.clientY);
    });

    function handleGoLinks(t) {
        const artist = t.closest('[data-go-artist]');
        if (artist) { navigate({ type: 'artist', name: artist.dataset.goArtist }); return true; }
        const album = t.closest('[data-go-album]');
        if (album) { navigate({ type: 'album', key: album.dataset.goAlbum }); return true; }
        const genre = t.closest('[data-go-genre]');
        if (genre) { navigate({ type: 'genre', name: genre.dataset.goGenre }); return true; }
        const pl = t.closest('[data-go-playlist]');
        if (pl) { navigate({ type: 'playlist', name: pl.dataset.goPlaylist }); return true; }
        return false;
    }
    viewHeader.addEventListener('click', (e) => {
        if (e.target.closest('[data-act="back"]')) { goBack(); return; }
        handleGoLinks(e.target);
    });
    npCard.addEventListener('click', (e) => handleGoLinks(e.target));
    nowArtist.addEventListener('click', () => {
        if (!nowPlaying) return;
        const a = artistsOf(T(nowPlaying))[0];
        if (a) navigate({ type: 'artist', name: a });
    });
    nowTitle.addEventListener('click', () => {
        if (!nowPlaying) return;
        const t = T(nowPlaying);
        if (t.album) navigate({ type: 'album', key: albumKeyOf(t) });
    });

    queueList.addEventListener('click', (e) => {
        const row = e.target.closest('[data-q]');
        if (!row) return;
        const i = +row.dataset.q;
        if (e.target.closest('[data-act="unqueue"]')) { queue.splice(i, 1); renderQueue(); return; }
        const next = queue.splice(i, 1)[0];
        if (nowPlaying) history.push(nowPlaying);
        playTrack(next);
    });
    historyList.addEventListener('click', (e) => {
        const row = e.target.closest('[data-h]');
        if (!row) return;
        const recent = [...history].reverse();
        playNow(recent[+row.dataset.h]);
    });

    // ------------------------------------------------------------ sidebar
    function renderSidebarPlaylists() {
        if (!playlistNames.length) {
            sidebarPlaylists.innerHTML = '<div class="mx-2 rounded-lg bg-ink-panel/60 p-4 text-sm"><div class="font-bold">Create your first playlist</div><div class="mt-1 text-mist-soft">Select songs, then choose Add to playlist. Each playlist is saved for your laptop and your phone.</div></div>';
            return;
        }
        sidebarPlaylists.innerHTML = playlistNames.map((name) => {
            const tracks = playlistTracks.get(name) || [];
            const artPath = tracks.find((p) => T(p).has_art);
            const tile = artPath
                ? `<img src="${artUrl(artPath, 96)}" alt="" loading="lazy" class="h-12 w-12 shrink-0 rounded object-cover">`
                : `<span class="flex h-12 w-12 shrink-0 items-center justify-center rounded text-ink" style="background:${hashColor(name)}">${ICON.note}</span>`;
            return `<button type="button" data-playlist="${esc(name)}" class="nav-item gap-3 px-2 py-2 font-normal">${tile}<span class="min-w-0"><span class="block truncate text-[15px] font-semibold text-mist">${esc(name)}</span><span class="block truncate text-[13px] text-mist-soft">Playlist · ${plural(tracks.length, 'song')}</span></span></button>`;
        }).join('');
        updateNavActive();
    }
    sidebarPlaylists.addEventListener('click', (e) => {
        const b = e.target.closest('[data-playlist]');
        if (b) navigate({ type: 'playlist', name: b.dataset.playlist }, { fromNav: true });
    });
    mainNav.addEventListener('click', (e) => {
        const b = e.target.closest('[data-view]');
        if (b) navigate({ type: b.dataset.view }, { fromNav: true });
    });
    $('new-playlist-btn').onclick = () => openPlaylistModal('add', selectedInOrder());

    // ---------------------------------------------------- playlist modal
    const modalOverlay = $('modal-overlay');
    const nameInput = $('playlist-name-input');
    const phoneInput = $('phone-base-input');
    const configInput = $('config-path-input');
    let modal = { mode: 'add', paths: [] };

    function openPlaylistModal(mode, paths, name) {
        modal = { mode, paths: paths || [] };
        modalOverlay.classList.remove('hidden');
        modalOverlay.classList.add('flex');
        $('name-group').classList.toggle('hidden', mode === 'config');
        $('existing-list-group').classList.toggle('hidden', mode !== 'add' || !modal.paths.length);
        $('phone-base-group').classList.toggle('hidden', mode !== 'export');
        $('config-group').classList.toggle('hidden', mode !== 'config');
        $('modal-save').textContent = mode === 'add' ? (modal.paths.length ? 'Add' : 'Create') : 'Save';
        if (mode === 'add') {
            $('modal-title').textContent = modal.paths.length ? `Add ${plural(modal.paths.length, 'song')} to playlist` : 'Create playlist';
            nameInput.value = '';
            if (modal.paths.length) fillExistingPlaylists();
            nameInput.focus();
        } else if (mode === 'export') {
            $('modal-title').textContent = 'Save / export playlist';
            nameInput.value = name || '';
            phoneInput.value = defaultPhoneBase;
            nameInput.focus();
        } else {
            $('modal-title').textContent = 'Settings';
            configInput.value = musicDir;
            configInput.focus();
        }
    }
    function closePlaylistModal() {
        modalOverlay.classList.add('hidden');
        modalOverlay.classList.remove('flex');
    }
    function fillExistingPlaylists() {
        const box = $('existing-playlists-container');
        if (!playlistNames.length) { box.innerHTML = '<span class="text-sm text-mist-mute">No playlists yet.</span>'; return; }
        box.innerHTML = playlistNames.map((name) => {
            const set = new Set(playlistTracks.get(name) || []);
            const present = modal.paths.filter((p) => set.has(p)).length;
            const all = present === modal.paths.length;
            const status = all ? '<small class="ml-auto shrink-0 text-signal">Already added</small>'
                : present ? `<small class="ml-auto shrink-0 text-signal-warn">${present}/${modal.paths.length} already in</small>` : '';
            return `<label class="mb-1 flex cursor-pointer items-center gap-2 rounded px-1 py-1 text-sm hover:bg-ink-hover"><input type="checkbox" class="existing-playlist-cb accent-signal" value="${esc(name)}" ${all ? 'checked disabled' : ''}><span class="truncate">${esc(name)}</span>${status}</label>`;
        }).join('');
    }
    $('modal-cancel').onclick = closePlaylistModal;
    modalOverlay.addEventListener('click', (e) => { if (e.target === modalOverlay) closePlaylistModal(); });
    modalOverlay.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type === 'text') $('modal-save').click(); });
    $('modal-save').onclick = async () => {
        try {
            if (modal.mode === 'config') {
                const p = configInput.value.trim();
                if (!p) return;
                await api('/api/config/directory', { path: p });
                closePlaylistModal();
                await loadLibrary();
                await loadPlaylists();
                navigate({ type: 'songs' }, { fromNav: true });
                toast('Music folder changed');
                return;
            }
            const newName = nameInput.value.trim();
            if (modal.mode === 'export') {
                if (!newName) return;
                await savePlaylist(newName, modal.paths, phoneInput.value.trim());
                toast(`Saved “${newName}” for laptop and phone`);
            } else {
                const targets = Array.from(document.querySelectorAll('.existing-playlist-cb:checked:not(:disabled)')).map((cb) => cb.value);
                if (!newName && !targets.length) { nameInput.focus(); return; }
                if (newName) await savePlaylist(newName, modal.paths);
                for (const name of targets) {
                    const cur = await api(`/api/playlists/${encodeURIComponent(name)}`);
                    const set = new Set(cur.map(norm));
                    const merged = [...cur.map(norm), ...modal.paths.filter((p) => !set.has(p))];
                    await savePlaylist(name, merged);
                }
                const names = [newName, ...targets].filter(Boolean);
                toast(modal.paths.length ? `Added to ${names.join(', ')}` : `Created “${newName}”`);
            }
            closePlaylistModal();
            selection.clear();
            await loadPlaylists();
            if (modal.mode === 'add' && newName) navigate({ type: 'playlist', name: newName }, { fromNav: true });
            else renderView();
        } catch (e) {
            toast('Error: ' + e.message, { type: 'error', timeoutMs: 4000 });
        }
    };

    // --------------------------------------------------------- tag editor
    const tagOverlay = $('tag-overlay');
    const tagForm = $('tag-form');
    const TAG_FIELDS = ['title', 'artist', 'albumartist', 'album', 'genre', 'year', 'track', 'disc'];
    let tagPaths = [];
    let tagInitial = {};
    function openTagEditor(paths) {
        tagPaths = [...paths];
        const tracks = tagPaths.map(T);
        const multi = tracks.length > 1;
        tagInitial = {};
        TAG_FIELDS.forEach((f) => {
            const vals = new Set(tracks.map((t) => (f === 'title' && !multi ? titleOf(t) : (t[f] ?? '')).toString()));
            const input = tagForm.elements[f];
            const same = vals.size === 1;
            input.value = same ? [...vals][0] : '';
            input.placeholder = same ? '' : 'Multiple values';
            tagInitial[f] = input.value;
            input.disabled = multi && (f === 'title' || f === 'track');
        });
        $('tag-title').textContent = multi ? `Edit ${tracks.length} songs` : 'Edit details';
        $('tag-sub').textContent = multi ? tracks.slice(0, 3).map(titleOf).join(', ') + (tracks.length > 3 ? '…' : '') : tagPaths[0];
        $('tag-hint').classList.toggle('hidden', !multi);
        const artPath = tagPaths.find((p) => T(p).has_art);
        $('tag-art').innerHTML = artPath ? `<img src="${artUrl(artPath, 160)}" alt="" class="h-full w-full object-cover">` : ICON.note;
        tagOverlay.classList.remove('hidden');
        tagOverlay.classList.add('flex');
        (multi ? tagForm.elements.artist : tagForm.elements.title).focus();
    }
    function closeTagEditor() {
        tagOverlay.classList.add('hidden');
        tagOverlay.classList.remove('flex');
    }
    $('tag-cancel').onclick = closeTagEditor;
    tagOverlay.addEventListener('click', (e) => { if (e.target === tagOverlay) closeTagEditor(); });
    tagForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const multi = tagPaths.length > 1;
        const fields = {};
        TAG_FIELDS.forEach((f) => {
            const input = tagForm.elements[f];
            if (input.disabled) return;
            const v = input.value.trim();
            if (v === tagInitial[f]) return;
            if (multi && !v) return;
            fields[f] = v;
        });
        if (!Object.keys(fields).length) { closeTagEditor(); return; }
        try {
            const res = await api('/api/tags', { paths: tagPaths, fields });
            closeTagEditor();
            toast(`Updated ${plural(res.updated.length, 'song')}${res.failed.length ? ` · ${res.failed.length} failed` : ''}`, { type: res.failed.length ? 'warning' : 'info' });
            const keep = mainScroll.scrollTop;
            await loadLibrary();
            renderView();
            mainScroll.scrollTop = keep;
            if (nowPlaying) { updateTransport(); renderNowPlaying(); }
        } catch (err) {
            toast('Error: ' + err.message, { type: 'error', timeoutMs: 4000 });
        }
    });

    // ------------------------------------------------------ toolbar/events
    let searchTimer = null;
    searchInput.addEventListener('input', () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => { renderView(); }, 120);
    });
    searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { searchInput.value = ''; renderView(); searchInput.blur(); }
    });
    sortBtn.onclick = (e) => { e.stopPropagation(); sortMenu(); };
    viewActions.addEventListener('click', (e) => {
        const b = e.target.closest('[data-act="playlist-menu"]');
        if (b) { e.stopPropagation(); playlistMenu(b); }
    });
    playViewBtn.onclick = () => {
        if (nowPlaying && visible.includes(nowPlaying)) {
            if (audio.paused) audio.play(); else audio.pause();
            return;
        }
        if (visible.length) playList(visible, false);
    };
    shuffleViewBtn.onclick = () => { if (visible.length) playList(visible, true); };
    mainScroll.addEventListener('scroll', syncToolbarBg, { passive: true });

    $('sel-play').onclick = () => playNow(selectedInOrder());
    $('sel-queue').onclick = () => addToQueue(selectedInOrder());
    $('sel-playlist').onclick = () => openPlaylistModal('add', selectedInOrder());
    $('sel-edit').onclick = () => openTagEditor(selectedInOrder());
    $('sel-leveled').onclick = () => downloadLeveled(selectedInOrder());
    $('sel-remove').onclick = () => removeFromPlaylist(selectedInOrder());
    $('sel-delete').onclick = () => deleteFiles(selectedInOrder());
    $('sel-clear').onclick = () => setSelection([]);
    clearQueueBtn.onclick = () => { queue = []; renderQueue(); };
    $('settings-btn').onclick = () => openPlaylistModal('config');

    // mobile drawers + queue toggle
    function closeMobileChrome() {
        queuePanel.classList.remove('open');
        sourceRail.classList.remove('open');
        navScrim.classList.remove('open');
    }
    toggleQueueBtn.onclick = () => {
        if (window.matchMedia('(max-width: 1100px)').matches) {
            const open = !queuePanel.classList.contains('open');
            closeMobileChrome();
            if (open) { queuePanel.classList.add('open'); navScrim.classList.add('open'); }
        } else {
            const hidden = queuePanel.classList.toggle('hidden');
            toggleQueueBtn.setAttribute('aria-pressed', String(!hidden));
        }
    };
    $('close-queue-btn').onclick = () => {
        if (window.matchMedia('(max-width: 1100px)').matches) closeMobileChrome();
        else { queuePanel.classList.add('hidden'); toggleQueueBtn.setAttribute('aria-pressed', 'false'); }
    };
    $('toggle-sources-btn').onclick = () => { closeMobileChrome(); sourceRail.classList.add('open'); navScrim.classList.add('open'); };
    $('close-sources-btn').onclick = closeMobileChrome;
    navScrim.onclick = closeMobileChrome;

    // transport
    playPauseBtn.onclick = () => {
        if (!nowPlaying) return;
        ensureGraph();
        if (audio.paused) audio.play().catch(() => {}); else audio.pause();
    };
    prevBtn.onclick = goPrevious;
    nextBtn.onclick = advanceNext;
    levelingBtn.onclick = () => {
        setLevelingSettings({ leveling: !settings.leveling });
        toast(settings.leveling ? `Volume leveling on · ${settings.target} LUFS` : 'Volume leveling off', { timeoutMs: 1600 });
    };
    muteBtn.onclick = () => { settings.muted = !settings.muted; saveSettings(); applyVolume(); };
    volumeBar.addEventListener('input', () => {
        settings.volume = Number(volumeBar.value);
        settings.muted = false;
        saveSettings();
        applyVolume();
    });

    seekBar.addEventListener('pointerdown', () => { seeking = true; });
    seekBar.addEventListener('change', () => {
        if (nowPlaying && Number.isFinite(audio.duration)) audio.currentTime = (Number(seekBar.value) / 1000) * audio.duration;
        seeking = false;
    });
    seekBar.addEventListener('input', () => {
        seekBar.style.setProperty('--fill', `${Number(seekBar.value) / 10}%`);
        if (Number.isFinite(audio.duration)) timeElapsed.textContent = formatTime((Number(seekBar.value) / 1000) * audio.duration);
    });

    audio.addEventListener('play', onPlaybackChanged);
    audio.addEventListener('pause', onPlaybackChanged);
    audio.addEventListener('timeupdate', () => {
        if (seeking || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
        const v = (audio.currentTime / audio.duration) * 1000;
        seekBar.value = String(Math.floor(v));
        seekBar.style.setProperty('--fill', `${v / 10}%`);
        timeElapsed.textContent = formatTime(audio.currentTime);
        timeTotal.textContent = formatTime(audio.duration);
        prevBtn.disabled = !(history.length || audio.currentTime > 3);
    });
    audio.addEventListener('loadedmetadata', () => { timeTotal.textContent = formatTime(audio.duration); });
    audio.addEventListener('ended', advanceNext);
    audio.addEventListener('error', () => {
        if (!nowPlaying) return;
        toast('Playback failed for this file. Skipping…', { type: 'error', timeoutMs: 3000 });
        setTimeout(advanceNext, 400);
    });

    // keyboard
    document.addEventListener('click', (e) => { if (menuEl && !menuEl.contains(e.target)) closeMenu(); });
    window.addEventListener('resize', closeMenu);
    mainScroll.addEventListener('scroll', closeMenu, { passive: true });
    document.addEventListener('keydown', (e) => {
        const confirmOverlay = $('confirm-overlay');
        if (e.key === 'Escape') {
            if (menuEl) { closeMenu(); return; }
            if (!confirmOverlay.classList.contains('hidden')) { confirmOverlay._cancel && confirmOverlay._cancel(); return; }
            if (!tagOverlay.classList.contains('hidden')) { closeTagEditor(); return; }
            if (!modalOverlay.classList.contains('hidden')) { closePlaylistModal(); return; }
            if (selection.size) { setSelection([]); return; }
            closeMobileChrome();
            return;
        }
        const tag = (e.target && e.target.tagName) || '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if (!modalOverlay.classList.contains('hidden') || !tagOverlay.classList.contains('hidden')) return;
        if (e.code === 'Space' && !e.target.closest('button')) { e.preventDefault(); playPauseBtn.click(); return; }
        if (e.key === '/' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f')) { e.preventDefault(); searchInput.focus(); searchInput.select(); return; }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && visible.length) { e.preventDefault(); setSelection(visible); return; }
        if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); goBack(); return; }
        if (e.key === 'Enter' && selection.size) { playNow(selectedInOrder()); }
    });

    // ---------------------------------------------------------------- boot
    applyVolume();
    applyLeveling(true);
    renderNowPlaying();
    renderQueue();
    renderView();
    (async () => {
        try {
            await Promise.all([loadConfig(), loadLibrary()]);
        } catch (e) {
            viewSubtitle.textContent = 'Could not read the library: ' + e.message;
            return;
        }
        loaded = true;
        renderView();
        loadPlaylists().then(() => { if (!isCardView(view.type)) renderView(); }).catch(() => {});
        try {
            const s = await api('/api/loudness/status?since=999999999');
            analysis = { ...s, seq: s.seq };
            if (s.running) startPolling();
            updateLoudBadge();
        } catch { /* ignore */ }
        try {
            const s = await api('/api/explicit/status?since=999999999');
            explicitJob = s;
            if (s.running && !explicitPoll) explicitPoll = setInterval(pollExplicit, 1500);
            updateExplicitBadge();
        } catch { /* ignore */ }
    })();
});
