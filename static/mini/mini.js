/* Music Manager, phone edition.
 *
 * One screen at a time, big rows, long-press for actions, and full keypad
 * control (D-pad, OK, back, number keys) for phones like the DOOV R77.
 *
 * Two seams keep this portable to the Android app:
 *   backend  where the library, playlists, art and audio files come from
 *   player   what actually plays the audio
 * The web versions below talk to the Flask server and an <audio> element.
 * The Android shell can define window.MMBackend / window.MMPlayer with the
 * same methods before this script runs, and nothing else here changes.
 */
(() => {
    'use strict';

    const $ = (id) => document.getElementById(id);
    const RG_REFERENCE = -18;
    const LIMITER_ALLOWANCE_DB = 4; // same rule as the desktop player
    const TARGETS = [-9, -11, -14, -19];
    const TARGET_NAMES = { '-9': 'Max', '-11': 'Loud', '-14': 'Normal', '-19': 'Quiet' };
    const LONG_PRESS_MS = 450;

    // ------------------------------------------------------------- icons
    const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
    const I = {
        song: svg('M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6Z'),
        artist: svg('M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4Z'),
        album: svg('M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 14.5a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9Zm0-5.5a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z'),
        list: svg('M3 6h13v2H3V6Zm0 5h13v2H3v-2Zm0 5h9v2H3v-2Zm15-5v6.13A2.5 2.5 0 1 0 20 19.5V13h2v-2h-4Z'),
        search: svg('M15.5 14h-.79l-.28-.27a6.5 6.5 0 1 0-.7.7l.27.28v.79l5 4.99L20.49 19l-4.99-5Zm-6 0a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9Z'),
        back: svg('M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2Z'),
        down: svg('M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6 1.41-1.41Z'),
        more: svg('M12 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm0 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm0 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z'),
        play: svg('M8 5v14l11-7L8 5Z'),
        pause: svg('M6 5h4v14H6V5Zm8 0h4v14h-4V5Z'),
        prev: svg('M6 6h2v12H6V6Zm3.5 6 8.5 6V6l-8.5 6Z'),
        next: svg('M6 18l8.5-6L6 6v12Zm10-12v12h2V6h-2Z'),
        shuffle: svg('M10.59 9.17 5.41 4 4 5.41l5.17 5.17 1.42-1.41ZM14.5 4l2.04 2.04L4 18.59 5.41 20 17.96 7.46 20 9.5V4h-5.5Zm.33 9.41-1.41 1.41 3.13 3.13L14.5 20H20v-5.5l-2.04 2.04-3.13-3.13Z'),
        queue: svg('M3 6h12v2H3V6Zm0 4h12v2H3v-2Zm0 4h8v2H3v-2Zm14-4v8.13A2.5 2.5 0 1 0 19 20.5V12h3v-2h-5Z'),
        next1: svg('M3 10h11v2H3v-2Zm0-4h11v2H3V6Zm0 8h7v2H3v-2Zm13-1v8l6-4-6-4Z'),
        add: svg('M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2Z'),
        remove: svg('M19 13H5v-2h14v2Z'),
        sort: svg('M3 18h6v-2H3v2ZM3 6v2h18V6H3Zm0 7h12v-2H3v2Z'),
        level: svg('M7 18h2V6H7v12Zm4 4h2V2h-2v20Zm-8-8h2v-4H3v4Zm12 4h2V6h-2v12Zm4-8v4h2v-4h-2Z'),
        gear: svg('M19.14 12.94a7.07 7.07 0 0 0 0-1.88l2.03-1.58a.5.5 0 0 0 .12-.61l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7 7 0 0 0-1.62-.94l-.36-2.54A.5.5 0 0 0 13.9 2h-3.84a.5.5 0 0 0-.49.42l-.36 2.54c-.59.24-1.13.56-1.62.94l-2.39-.96a.5.5 0 0 0-.6.22L2.68 8.48a.5.5 0 0 0 .12.61l2.03 1.58a7.07 7.07 0 0 0 0 1.88l-2.03 1.58a.5.5 0 0 0-.12.61l1.92 3.32c.13.22.39.3.6.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.25.42.49.42h3.84c.24 0 .44-.18.49-.42l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .6-.22l1.92-3.32a.5.5 0 0 0-.12-.61l-2.03-1.58ZM12 15.6a3.6 3.6 0 1 1 0-7.2 3.6 3.6 0 0 1 0 7.2Z'),
        desktop: svg('M21 2H3a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h7v2H8v2h8v-2h-2v-2h7a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2Zm0 14H3V4h18v12Z'),
        check: svg('M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41L9 16.17Z'),
    };

    // ----------------------------------------------------------- backend
    const enc = (p) => String(p).replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/');
    async function getJson(url, body) {
        const res = await fetch(url, body === undefined ? undefined : {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || (data && data.error)) throw new Error((data && data.error) || res.statusText);
        return data;
    }
    /** The computer's address: '' on its own pages, set in Settings inside the Android app. */
    const api = () => ((window.MMConfig && window.MMConfig.computer) || '').replace(/\/+$/, '');
    const WebBackend = {
        async library() { return getJson(`${api()}/api/library`); },
        async playlists() {
            const names = await getJson(`${api()}/api/playlists`);
            const lists = await Promise.all(names.map(async (name) => {
                try { return [name, await getJson(`${api()}/api/playlists/${encodeURIComponent(name)}`)]; }
                catch { return [name, []]; }
            }));
            return lists.map(([name, tracks]) => ({ name, tracks: Array.isArray(tracks) ? tracks : [] }));
        },
        async savePlaylist(name, tracks) { return getJson(`${api()}/api/playlists/${encodeURIComponent(name)}`, { tracks, phone_base: null }); },
        artUrl: (p, size) => `${api()}/api/art/${enc(p)}?s=${size}`,
        fileUrl: (p) => `${api()}/files/${enc(p)}`,
    };
    /** 'computer' streams from the server; 'phone' plays files from a folder on this phone. */
    const sourceKind = () => (localStorage.getItem('mm.source') === 'phone' && window.MMLocal ? 'phone' : 'computer');
    const withTimeout = (promise, ms) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);
    function makeBackend() {
        if (window.MMBackend) return window.MMBackend;
        if (sourceKind() !== 'phone') return WebBackend;
        return window.MMLocal.create({
            laptopLibrary: () => withTimeout(WebBackend.library(), 1500),
            laptopPlaylists: () => WebBackend.playlists(),
            laptopSave: (name, tracks) => WebBackend.savePlaylist(name, tracks),
            folders: window.MMFolders,
        });
    }
    let backend = makeBackend();

    // ------------------------------------------------------------ player
    /** <audio> plus a Web Audio gain stage so quiet songs can be turned up. */
    function WebPlayer() {
        const audio = $('audio');
        let ctx = null, gainNode = null, gainDb = 0;
        const listeners = {};
        const emit = (ev) => (listeners[ev] || []).forEach((fn) => fn());
        ['timeupdate', 'play', 'pause', 'ended', 'loadedmetadata', 'error'].forEach((ev) => audio.addEventListener(ev, () => emit(ev)));

        function graph() {
            if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
            try {
                ctx = new AudioContext();
                const src = ctx.createMediaElementSource(audio);
                gainNode = ctx.createGain();
                const limiter = ctx.createDynamicsCompressor();
                limiter.threshold.value = -1.5; limiter.knee.value = 0; limiter.ratio.value = 20;
                limiter.attack.value = 0.001; limiter.release.value = 0.15;
                src.connect(gainNode).connect(limiter).connect(ctx.destination);
            } catch { ctx = null; }
            setGain(gainDb, true);
        }
        function setGain(db, now) {
            gainDb = db;
            const lin = 10 ** (db / 20);
            if (gainNode) {
                const g = gainNode.gain;
                g.cancelScheduledValues(ctx.currentTime);
                if (now) g.setValueAtTime(lin, ctx.currentTime); else g.setTargetAtTime(lin, ctx.currentTime, 0.4);
            } else {
                audio.volume = Math.min(1, lin); // no Web Audio: can only turn down
            }
        }
        return {
            on(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
            load(path, db, startAt, autoplay) {
                setGain(db, true);
                audio.src = backend.fileUrl(path);
                if (startAt) audio.addEventListener('loadedmetadata', () => { audio.currentTime = startAt; }, { once: true });
                if (autoplay) this.play();
            },
            play() { graph(); return audio.play().catch((e) => { if (e.name !== 'AbortError') toast('Could not play this song'); }); },
            pause() { audio.pause(); },
            seek(sec) { if (Number.isFinite(sec)) audio.currentTime = sec; },
            setGain,
            stop() { audio.pause(); audio.removeAttribute('src'); audio.load(); },
            get paused() { return audio.paused; },
            get time() { return audio.currentTime || 0; },
            get duration() { return Number.isFinite(audio.duration) ? audio.duration : 0; },
        };
    }
    const player = window.MMPlayer || WebPlayer();

    // ------------------------------------------------------------- state
    const library = new Map();
    let allPaths = [];
    let playlists = [];
    let artists = [];
    let albums = [];

    const settings = Object.assign(
        { leveling: true, target: -14, preventClipping: true, miniSort: 'title' },
        JSON.parse(localStorage.getItem('mm.settings') || '{}'),
    );
    const saveSettings = () => {
        // Shared with the desktop page, so merge instead of overwriting its keys.
        const cur = JSON.parse(localStorage.getItem('mm.settings') || '{}');
        localStorage.setItem('mm.settings', JSON.stringify({ ...cur, leveling: settings.leveling, target: settings.target, miniSort: settings.miniSort }));
    };

    let queue = [];
    let history = [];
    let nowPlaying = null;
    let playingFrom = '';
    const played = new Set();

    /** Navigation: tabs at the root, pages pushed on top. */
    const TABS = [
        { id: 'songs', icon: I.song, label: 'Songs' },
        { id: 'artists', icon: I.artist, label: 'Artists' },
        { id: 'albums', icon: I.album, label: 'Albums' },
        { id: 'lists', icon: I.list, label: 'Playlists' },
        { id: 'search', icon: I.search, label: 'Search' },
    ];
    let tab = 'songs';
    const stack = []; // pages above the tab: {type:'artist'|'album'|'playlist'|'queue', ...}
    const scrollMemory = new Map();
    let query = '';

    // ----------------------------------------------------------- helpers
    const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
    const T = (p) => library.get(p) || { path: p };
    const basename = (p) => String(p).split('/').pop();
    const titleOf = (t) => t.title || basename(t.path).replace(/\.mp3$/i, '');
    const artistsOf = (t) => (t.artist ? t.artist.split(/\s*;\s*|\s+\/\s+/).map((s) => s.trim()).filter(Boolean) : []);
    const albumArtistOf = (t) => t.albumartist || artistsOf(t)[0] || 'Unknown artist';
    const albumKeyOf = (t) => `${t.album || ''}\u0000${albumArtistOf(t)}`;
    const plural = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`;
    const minus = (n) => String(n).replace('-', '−');
    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
    const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    function fmt(sec) {
        if (!Number.isFinite(sec) || sec < 0) return '0:00';
        const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
        return `${m}:${String(s).padStart(2, '0')}`;
    }
    /** First letter for jumping: A-Z, or # for digits and symbols. Ignores a leading "The". */
    function letterOf(s) {
        const c = String(s || '').replace(/^the\s+/i, '').normalize('NFD').replace(/[̀-ͯ]/g, '').charAt(0).toUpperCase();
        return c >= 'A' && c <= 'Z' ? c : '#';
    }
    const sortName = (s) => String(s || '').replace(/^the\s+/i, '');
    /** Cover markup. Phone files have their covers read on demand: see fillArt(). */
    function coverHtml(path, size, fallback) {
        const t = path ? T(path) : null;
        if (!t || !t.has_art) return fallback;
        const url = backend.artUrl(path, size);
        if (url) return `<img src="${url}" alt="" loading="lazy" decoding="async">`;
        if (url === null && backend.loadArt) return `<i data-art="${esc(path)}" hidden></i>${fallback}`;
        return fallback;
    }
    function art(path, round) {
        const cls = `art art-40${round ? ' round' : ''}`;
        return `<span class="${cls}">${coverHtml(path, 96, round ? I.artist : I.song)}</span>`;
    }
    /** Swap placeholders inside root for covers read from the phone's files. */
    function fillArt(root) {
        if (!backend.loadArt) return;
        root.querySelectorAll('i[data-art]').forEach((marker) => {
            const box = marker.parentElement;
            const p = marker.dataset.art;
            marker.remove();
            backend.loadArt(p).then((url) => {
                if (url && box.isConnected) box.innerHTML = `<img src="${url}" alt="" decoding="async">`;
            });
        });
    }
    function setCover(el, path, size) {
        el.innerHTML = coverHtml(path, size, I.song);
        fillArt(el);
    }
    function badge(t) {
        if (t.explicit === 'explicit') return '<span class="badge" title="Explicit">E</span>';
        if (t.explicit === 'edited' || t.explicit === 'clean_alt') return '<span class="badge warn" title="Clean version">C</span>';
        return '';
    }

    let toastTimer = 0;
    function toast(msg) {
        const el = $('toast');
        el.textContent = msg;
        el.hidden = false;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => { el.hidden = true; }, 1800);
    }

    // ------------------------------------------------------------ loading
    async function load() {
        $('list').innerHTML = '<div class="empty">Loading your music…</div>';
        try {
            const data = await backend.library((done, total) => {
                $('list').innerHTML = `<div class="empty">Reading song details…<br>${done.toLocaleString()} of ${total.toLocaleString()}<br><br>Only the first time.</div>`;
            });
            for (const t of data.tracks || []) {
                const p = String(t.path).replace(/^\.\//, '');
                library.set(p, { ...t, path: p });
            }
        } catch (e) {
            if (e.needFolder) { folderPrompt(e.remembered); return; }
            $('list').innerHTML = `<div class="empty">Could not load your music.<br>${esc(e.message)}</div>`;
            return;
        }
        if (!library.size) {
            folderPrompt(false, 'No music files found in that folder.');
            return;
        }
        allPaths = [...library.keys()];
        sendLibrary();
        buildIndexes();
        try {
            playlists = (await backend.playlists()).map((pl) => ({
                name: pl.name, tracks: pl.tracks.map((p) => String(p).replace(/^\.\//, '')).filter((p) => library.has(p)),
            }));
        } catch { playlists = []; }
        restoreState();
        render();
    }

    function buildIndexes() {
        const byArtist = new Map();
        const byAlbum = new Map();
        for (const p of allPaths) {
            const t = T(p);
            for (const a of artistsOf(t).length ? artistsOf(t) : ['Unknown artist']) {
                if (!byArtist.has(a)) byArtist.set(a, []);
                byArtist.get(a).push(p);
            }
            if (t.album) {
                const k = albumKeyOf(t);
                if (!byAlbum.has(k)) byAlbum.set(k, { key: k, name: t.album, artist: albumArtistOf(t), paths: [] });
                byAlbum.get(k).paths.push(p);
            }
        }
        artists = [...byArtist].map(([name, paths]) => ({ name, paths, art: paths.find((p) => T(p).has_art) }))
            .sort((a, b) => collator.compare(sortName(a.name), sortName(b.name)));
        albums = [...byAlbum.values()].map((al) => ({ ...al, art: al.paths.find((p) => T(p).has_art) }))
            .sort((a, b) => collator.compare(sortName(a.name), sortName(b.name)));
    }

    function albumOrder(a, b) {
        const ta = T(a), tb = T(b);
        return (ta.disc || 1) - (tb.disc || 1) || (ta.track || 999) - (tb.track || 999) || collator.compare(titleOf(ta), titleOf(tb));
    }
    function sortedSongs() {
        const list = [...allPaths];
        if (settings.miniSort === 'artist') {
            list.sort((a, b) => {
                const ta = T(a), tb = T(b);
                return collator.compare(sortName(albumArtistOf(ta)), sortName(albumArtistOf(tb)))
                    || collator.compare(ta.album || '', tb.album || '') || albumOrder(a, b);
            });
        } else if (settings.miniSort === 'added') {
            list.sort((a, b) => (T(b).added || 0) - (T(a).added || 0));
        } else {
            list.sort((a, b) => collator.compare(sortName(titleOf(T(a))), sortName(titleOf(T(b)))));
        }
        return list;
    }
    const SORTS = { title: 'Title', artist: 'Artist', added: 'Recently added' };

    // ------------------------------------------------------------ screens
    /**
     * Each screen is a title plus a flat list of rows. Row kinds:
     *   bar       shuffle / sort / A-Z buttons
     *   song      a track (p = path, from = the song list it belongs to)
     *   artist, album, playlist, action
     */
    const current = () => (stack.length ? stack[stack.length - 1] : { type: tab });

    function screenModel() {
        const s = current();
        const songRows = (paths, from) => paths.map((p) => ({ k: 'song', p, from }));
        switch (s.type) {
            case 'songs': {
                const paths = sortedSongs();
                const letters = settings.miniSort === 'added' ? null : paths.map((p) => letterOf(settings.miniSort === 'artist' ? albumArtistOf(T(p)) : titleOf(T(p))));
                return { title: 'Songs', rows: [{ k: 'bar', paths, sort: true, letters: !!letters }, ...songRows(paths, 'Songs')], letters: letters && [null, ...letters], context: 'Songs' };
            }
            case 'artists':
                return {
                    title: 'Artists',
                    rows: artists.map((a) => ({ k: 'artist', a })),
                    letters: artists.map((a) => letterOf(a.name)),
                    lettersButton: true,
                };
            case 'albums':
                return {
                    title: 'Albums',
                    rows: albums.map((al) => ({ k: 'album', al })),
                    letters: albums.map((al) => letterOf(al.name)),
                    lettersButton: true,
                };
            case 'lists': {
                const rows = playlists.map((pl) => ({ k: 'playlist', pl }));
                rows.push({ k: 'action', id: 'settings', icon: I.gear, label: 'Settings' });
                return { title: 'Playlists', rows, empty: 'No playlists yet. Make one from the computer, or long-press a song here.' };
            }
            case 'search': {
                const q = query.trim().toLowerCase();
                if (!q) return { title: 'Search', rows: [], search: true, empty: 'Type a song, artist or album.' };
                const words = q.split(/\s+/);
                const hit = (s2) => words.every((w) => s2.includes(w));
                const arts = artists.filter((a) => hit(a.name.toLowerCase())).slice(0, 5);
                const songs = allPaths.filter((p) => {
                    const t = T(p);
                    return hit(`${titleOf(t)} ${t.artist || ''} ${t.album || ''}`.toLowerCase());
                }).sort((a, b) => collator.compare(titleOf(T(a)), titleOf(T(b)))).slice(0, 300);
                const rows = [];
                if (arts.length) rows.push({ k: 'section', label: 'Artists' }, ...arts.map((a) => ({ k: 'artist', a })));
                if (songs.length) rows.push({ k: 'section', label: 'Songs' }, ...songRows(songs, `“${query.trim()}”`));
                return { title: 'Search', rows, search: true, empty: 'No matches.' };
            }
            case 'artist': {
                const a = artists.find((x) => x.name === s.name);
                const paths = a ? [...a.paths].sort((x, y) => collator.compare(T(x).album || '', T(y).album || '') || albumOrder(x, y)) : [];
                return { title: s.name, sub: plural(paths.length, 'song'), back: true, rows: [{ k: 'bar', paths }, ...songRows(paths, s.name)] };
            }
            case 'album': {
                const al = albums.find((x) => x.key === s.key);
                const paths = al ? [...al.paths].sort(albumOrder) : [];
                return { title: al ? al.name : 'Album', sub: al ? al.artist : '', back: true, rows: [{ k: 'bar', paths }, ...songRows(paths, al ? al.name : 'Album')] };
            }
            case 'playlist': {
                const pl = playlists.find((x) => x.name === s.name);
                const paths = pl ? pl.tracks : [];
                return { title: s.name, sub: plural(paths.length, 'song'), back: true, playlist: s.name, rows: paths.length ? [{ k: 'bar', paths }, ...songRows(paths, s.name)] : [], empty: 'This playlist is empty.' };
            }
            case 'queue': {
                const rows = [];
                if (nowPlaying) rows.push({ k: 'section', label: 'Now playing' }, { k: 'song', p: nowPlaying, nowRow: true });
                rows.push({ k: 'section', label: queue.length ? `Next up · ${queue.length}` : 'Next up' });
                queue.forEach((p, qi) => rows.push({ k: 'song', p, qi }));
                if (!queue.length) rows.push({ k: 'section', label: 'Random songs play when the queue is empty' });
                return { title: 'Queue', back: true, rows, isQueue: true };
            }
            default:
                return { title: '', rows: [] };
        }
    }

    // --------------------------------------------------------- rendering
    const listEl = $('list');
    let model = { rows: [] };
    let rowH = 52;
    const pool = new Map(); // index -> element
    let spacer = null;
    let focusIdx = -1;      // keypad focus in the list (-1: nothing focused)
    let topFocus = -1;      // keypad focus in the header (-1: in the list)

    function render(keepScroll) {
        const key = screenKey();
        model = screenModel();
        renderTop();
        rowH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--row')) || 52;
        pool.forEach((el) => el.remove());
        pool.clear();
        listEl.innerHTML = '';
        if (!model.rows.length) {
            listEl.innerHTML = `<div class="empty">${esc(model.empty || 'Nothing here.')}</div>`;
            focusIdx = -1;
            return;
        }
        spacer = document.createElement('div');
        spacer.className = 'list-spacer';
        spacer.style.height = `${model.rows.length * rowH + 8}px`;
        listEl.appendChild(spacer);
        if (!keepScroll) listEl.scrollTop = scrollMemory.get(key) || 0;
        if (focusIdx >= model.rows.length) focusIdx = model.rows.length - 1;
        paint();
    }
    const screenKey = () => { const s = current(); return `${s.type}:${s.name || s.key || ''}`; };

    function paint() {
        if (!spacer) return;
        const h = listEl.clientHeight || 300;
        const first = Math.max(0, Math.floor(listEl.scrollTop / rowH) - 4);
        const last = Math.min(model.rows.length - 1, Math.ceil((listEl.scrollTop + h) / rowH) + 4);
        for (const [i, el] of pool) {
            if (i < first || i > last) { el.remove(); pool.delete(i); }
        }
        for (let i = first; i <= last; i += 1) {
            if (pool.has(i)) continue;
            const el = document.createElement('div');
            el.dataset.i = String(i);
            el.style.top = `${i * rowH}px`;
            fillRow(el, model.rows[i]);
            spacer.appendChild(el);
            pool.set(i, el);
            fillArt(el);
        }
    }

    function fillRow(el, r) {
        el.className = 'row';
        el.setAttribute('role', 'listitem');
        switch (r.k) {
            case 'bar': {
                el.className = 'row bar';
                el.innerHTML = `<button type="button" class="pill go" data-act="shuffle" data-f>${I.shuffle}Shuffle</button>`
                    + `<button type="button" class="pill icon" data-act="playall" data-f aria-label="Play in order">${I.play}</button>`
                    + '<span class="grow"></span>'
                    + (r.sort ? `<button type="button" class="chip-btn" data-act="sort" data-f aria-label="Sort">${I.sort}</button>` : '')
                    + (r.letters ? '<button type="button" class="chip-btn" data-act="letters" data-f aria-label="Jump to letter">A–Z</button>' : '');
                break;
            }
            case 'song': {
                const t = T(r.p);
                const sub = `${badge(t)}${esc(t.artist || 'Unknown artist')}`;
                el.classList.toggle('playing', r.p === nowPlaying);
                el.innerHTML = `<button type="button" class="hit" data-act="open" data-f>${art(r.p)}<span class="hit-text"><span class="t1">${esc(titleOf(t))}</span><span class="t2">${sub}</span></span></button>`
                    + `<button type="button" class="more" data-act="menu" data-f aria-label="More for ${esc(titleOf(t))}">${I.more}</button>`;
                break;
            }
            case 'artist':
                el.innerHTML = `<button type="button" class="hit" data-act="open" data-f>${art(r.a.art, true)}<span class="hit-text"><span class="t1">${esc(r.a.name)}</span><span class="t2">${plural(r.a.paths.length, 'song')}</span></span></button>`;
                break;
            case 'album':
                el.innerHTML = `<button type="button" class="hit" data-act="open" data-f>${art(r.al.art)}<span class="hit-text"><span class="t1">${esc(r.al.name)}</span><span class="t2">${esc(r.al.artist)}</span></span></button>`;
                break;
            case 'playlist':
                el.innerHTML = `<button type="button" class="hit" data-act="open" data-f>${art(r.pl.tracks.find((p) => T(p).has_art))}<span class="hit-text"><span class="t1">${esc(r.pl.name)}</span><span class="t2">${plural(r.pl.tracks.length, 'song')}</span></span></button>`;
                break;
            case 'action':
                el.innerHTML = `<button type="button" class="hit" data-act="open" data-f><span class="art art-40">${r.icon}</span><span class="hit-text"><span class="t1">${esc(r.label)}</span></span></button>`;
                break;
            case 'section':
                el.className = 'section';
                el.textContent = r.label;
                break;
            default:
                break;
        }
    }

    listEl.addEventListener('scroll', () => {
        scrollMemory.set(screenKey(), listEl.scrollTop);
        requestAnimationFrame(paint);
    }, { passive: true });

    function renderTop() {
        const top = $('top');
        top.removeAttribute('role');
        const s = current();
        if (stack.length) {
            const m = model;
            top.innerHTML = `<button type="button" class="icon-btn" data-top="back" data-f aria-label="Back">${I.back}</button>`
                + `<div class="top-title"><span class="t1">${esc(m.title)}</span>${m.sub ? `<span class="t2">${esc(m.sub)}</span>` : ''}</div>`
                + (s.type === 'artist' || s.type === 'album' || s.type === 'playlist' ? `<button type="button" class="icon-btn" data-top="pagemenu" data-f aria-label="More">${I.more}</button>` : '');
            return;
        }
        if (tab === 'search') {
            top.innerHTML = `<button type="button" class="icon-btn" data-top="back" data-f aria-label="Back to songs">${I.back}</button>`
                + `<input id="q" class="search-box" type="search" placeholder="Search" value="${esc(query)}" autocomplete="off" enterkeyhint="search">`;
            const q = $('q');
            q.addEventListener('input', () => { query = q.value; focusIdx = -1; render(); });
            return;
        }
        top.innerHTML = TABS.map((t) =>
            `<button type="button" class="tab" role="tab" data-top="tab" data-tab="${t.id}" data-f aria-label="${t.label}" aria-selected="${t.id === tab}">${t.icon}</button>`).join('');
        top.setAttribute('role', 'tablist');
    }

    // --------------------------------------------------------- navigation
    function go(page) {
        scrollMemory.set(screenKey(), listEl.scrollTop);
        stack.push(page);
        focusIdx = keypadMode ? 0 : -1;
        render();
        listEl.scrollTop = 0;
        if (keypadMode) focusRow(0);
    }
    function setTab(id) {
        if (id === tab && !stack.length) { listEl.scrollTop = 0; return; }
        scrollMemory.set(screenKey(), listEl.scrollTop);
        stack.length = 0;
        tab = id;
        focusIdx = -1;
        render();
        if (id === 'search') setTimeout(() => $('q') && $('q').focus(), 30);
    }
    /** Back button / key. Returns true when something was closed (for the Android shell). */
    function back() {
        if (!$('sheet').hidden) { closeSheet(); return true; }
        if (!$('np').hidden) { closeNowPlaying(); return true; }
        if (stack.length) {
            scrollMemory.delete(screenKey());
            stack.pop();
            render();
            if (keypadMode) focusRow(focusIdx >= 0 ? focusIdx : 0);
            return true;
        }
        if (tab !== 'songs') { setTab('songs'); return true; }
        return false;
    }
    window.mmBack = back;

    function openRow(i) {
        const r = model.rows[i];
        if (!r) return;
        if (r.k === 'song') {
            if (model.isQueue) {
                if (r.nowRow) { openNowPlaying(); return; }
                const p = queue.splice(r.qi, 1)[0];
                if (nowPlaying) history.push(nowPlaying);
                playPath(p);
                render(true);
                return;
            }
            const songs = model.rows.filter((x) => x.k === 'song').map((x) => x.p);
            const at = songs.indexOf(r.p);
            playList(songs.slice(at), r.from || model.title, false);
            return;
        }
        if (r.k === 'artist') go({ type: 'artist', name: r.a.name });
        else if (r.k === 'album') go({ type: 'album', key: r.al.key });
        else if (r.k === 'playlist') go({ type: 'playlist', name: r.pl.name });
        else if (r.k === 'action' && r.id === 'settings') settingsSheet();
    }

    // ---------------------------------------------------------- playback
    function fallbackGain() {
        const vals = allPaths.map((p) => T(p).lufs).filter((v) => v != null).sort((a, b) => a - b);
        return vals.length ? settings.target - vals[Math.floor(vals.length / 2)] : 0;
    }
    let cachedFallback = null;
    function levelGainDb(path) {
        if (!settings.leveling || !path) return 0;
        const t = T(path);
        let lufs = t.lufs, peak = t.peak;
        if (lufs == null && t.rg_gain != null) { lufs = RG_REFERENCE - t.rg_gain; peak = null; }
        let db;
        if (lufs == null) {
            if (cachedFallback == null) cachedFallback = fallbackGain();
            db = cachedFallback;
        } else {
            db = settings.target - lufs;
            if (settings.preventClipping && peak != null) db = Math.min(db, -1 - peak + LIMITER_ALLOWANCE_DB);
        }
        return clamp(db, -24, 12);
    }

    // In the Android app the native player owns the queue (player.ownsQueue): the
    // page hands it the queue and follows the 'track' events it sends back.
    const nativeQueue = Boolean(player.ownsQueue);
    const item = (p) => ({ p, u: backend.fileUrl(p), g: levelGainDb(p), t: titleOf(T(p)), a: T(p).artist || '' });
    const syncQueue = () => { if (nativeQueue && nowPlaying) player.updateQueue(queue.map(item)); };
    const sendLibrary = () => { if (nativeQueue) player.setAll(allPaths.map(item)); };

    function playPath(p, opts = {}) {
        nowPlaying = p;
        played.add(p);
        if (nativeQueue) {
            player.setQueue({
                now: item(p), next: queue.map(item), history: history.slice(-200),
                start: Math.round((opts.startAt || 0) * 1000), autoplay: opts.autoplay !== false,
            });
        } else {
            player.load(p, levelGainDb(p), opts.startAt || 0, opts.autoplay !== false);
            updateMediaSession();
        }
        onTrackChanged();
    }
    /** The native player moved on by itself (song ended, notification, widget, headset). */
    function adoptTrack(p, how) {
        if (how === 'next' || how === 'random') {
            if (nowPlaying) history.push(nowPlaying);
            if (how === 'next' && queue[0] === p) queue.shift();
            if (how === 'random') playingFrom = 'Random songs';
        } else if (how === 'prev') {
            if (nowPlaying) queue.unshift(nowPlaying);
            if (history[history.length - 1] === p) history.pop();
        }
        nowPlaying = p;
        played.add(p);
        onTrackChanged();
    }
    if (nativeQueue) {
        player.on('track', (d) => adoptTrack(d.p, d.how));
        player.on('show', () => openNowPlaying()); // tapped the notification or widget
        player.on('error', (d) => toast(d && d.p ? `Could not play ${basename(d.p)}` : 'Playback error'));
    }
    function playList(paths, from, shuffle) {
        let list = [...paths];
        if (shuffle) {
            for (let i = list.length - 1; i > 0; i -= 1) {
                const j = Math.floor(Math.random() * (i + 1));
                [list[i], list[j]] = [list[j], list[i]];
            }
        }
        if (!list.length) return;
        list = list.slice(0, 2000);
        if (nowPlaying) history.push(nowPlaying);
        history = history.slice(-200);
        queue = list.slice(1);
        playingFrom = from || '';
        playPath(list[0]);
    }
    function next() {
        if (nativeQueue) { player.next(); return; }
        if (nowPlaying) history.push(nowPlaying);
        if (queue.length) { playPath(queue.shift()); return; }
        const pool2 = allPaths.filter((p) => p !== nowPlaying && !played.has(p));
        const src = pool2.length ? pool2 : allPaths.filter((p) => p !== nowPlaying);
        if (!src.length) return;
        playingFrom = 'Random songs';
        playPath(src[Math.floor(Math.random() * src.length)]);
    }
    function prev() {
        if (nativeQueue) { player.prev(); return; }
        if (player.time > 3 || !history.length) { player.seek(0); return; }
        if (nowPlaying) queue.unshift(nowPlaying);
        playPath(history.pop());
    }
    function toggle() {
        if (!nowPlaying) { if (allPaths.length) next(); return; }
        if (player.paused) player.play(); else player.pause();
    }
    function playNextPaths(paths) {
        queue = [...paths, ...queue];
        toast(paths.length === 1 ? 'Playing next' : `${paths.length} songs playing next`);
        if (!nowPlaying) playPath(queue.shift());
        else syncQueue();
        saveState();
    }
    function addToQueue(paths) {
        queue = [...queue, ...paths];
        toast(paths.length === 1 ? 'Added to queue' : `Added ${paths.length} songs to queue`);
        if (!nowPlaying) playPath(queue.shift());
        else syncQueue();
        saveState();
    }

    player.on('ended', next);
    player.on('play', updateTransport);
    player.on('pause', () => { updateTransport(); saveState(); });
    player.on('loadedmetadata', updateTransport);
    let lastSave = 0;
    player.on('timeupdate', () => {
        updateProgress();
        if (Date.now() - lastSave > 5000) { lastSave = Date.now(); saveState(); }
    });

    function onTrackChanged() {
        for (const [i, el] of pool) {
            const r = model.rows[i];
            if (r && r.k === 'song') el.classList.toggle('playing', r.p === nowPlaying);
        }
        if (current().type === 'queue') render(true);
        updateTransport();
        saveState();
    }

    function updateTransport() {
        const mini = $('mini');
        mini.hidden = !nowPlaying;
        const playing = nowPlaying && !player.paused;
        const icon = playing ? I.pause : I.play;
        $('mini-toggle').innerHTML = icon;
        $('mini-toggle').setAttribute('aria-label', playing ? 'Pause' : 'Play');
        const npToggle = document.querySelector('[data-np="toggle"]');
        npToggle.innerHTML = icon;
        npToggle.setAttribute('aria-label', playing ? 'Pause' : 'Play');
        if (!nowPlaying) return;
        const t = T(nowPlaying);
        $('mini-title').textContent = titleOf(t);
        $('mini-artist').innerHTML = `${badge(t)}${esc(t.artist || 'Unknown artist')}`;
        setCover($('mini-art'), nowPlaying, 96);
        if (!$('np').hidden) renderNowPlaying();
        updateProgress();
    }
    function updateProgress() {
        const d = player.duration, c = player.time;
        const pct = d ? (c / d) * 100 : 0;
        $('mini-fill').style.width = `${pct}%`;
        if ($('np').hidden) return;
        const seek = $('np-seek');
        if (!seeking) {
            seek.value = String(Math.round(pct * 10));
            seek.style.setProperty('--fill', `${pct}%`);
            $('np-cur').textContent = fmt(c);
        }
        $('np-dur').textContent = fmt(d || T(nowPlaying).duration);
    }

    // -------------------------------------------------------- now playing
    function openNowPlaying() {
        if (!nowPlaying) return;
        $('np').hidden = false;
        renderNowPlaying();
        updateProgress();
        if (keypadMode) document.querySelector('[data-np="toggle"]').focus();
    }
    function closeNowPlaying() {
        $('np').hidden = true;
        if (keypadMode) focusRow(focusIdx >= 0 ? focusIdx : 0);
    }
    function renderNowPlaying() {
        const t = T(nowPlaying);
        $('np-title').textContent = titleOf(t);
        $('np-artist').innerHTML = `${badge(t)}${esc(t.artist || 'Unknown artist')}`;
        $('np-from').textContent = playingFrom || 'Your library';
        setCover($('np-art'), nowPlaying, 512);
        const lvl = $('np-level');
        lvl.setAttribute('aria-pressed', String(settings.leveling));
        lvl.textContent = settings.leveling ? `${TARGET_NAMES[settings.target] || 'Level'} ${minus(settings.target)}` : 'Level off';
        lvl.setAttribute('aria-label', settings.leveling ? `Volume leveling ${settings.target} LUFS` : 'Volume leveling off');
    }
    document.querySelector('[data-np="close"]').innerHTML = I.down;
    document.querySelector('[data-np="queue"]').innerHTML = I.queue;
    document.querySelector('[data-np="prev"]').innerHTML = I.prev;
    document.querySelector('[data-np="next"]').innerHTML = I.next;

    $('np').addEventListener('click', (e) => {
        const b = e.target.closest('[data-np]');
        if (!b) return;
        const a = b.dataset.np;
        if (a === 'close') closeNowPlaying();
        else if (a === 'queue') { closeNowPlaying(); go({ type: 'queue' }); }
        else if (a === 'prev') prev();
        else if (a === 'next') next();
        else if (a === 'toggle') toggle();
        else if (a === 'level') levelSheet();
    });
    let seeking = false;
    const seekEl = $('np-seek');
    seekEl.addEventListener('input', () => {
        seeking = true;
        const pct = Number(seekEl.value) / 10;
        seekEl.style.setProperty('--fill', `${pct}%`);
        $('np-cur').textContent = fmt((pct / 100) * player.duration);
    });
    seekEl.addEventListener('change', () => {
        player.seek((Number(seekEl.value) / 1000) * player.duration);
        seeking = false;
    });

    // swipe the cover left / right for next / previous
    (() => {
        const el = $('np-art-wrap');
        let x0 = null, y0 = 0;
        el.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
        el.addEventListener('touchend', (e) => {
            if (x0 == null) return;
            const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
            x0 = null;
            if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) { if (dx < 0) next(); else prev(); }
            else if (Math.abs(dy) > 70 && dy > 0) closeNowPlaying();
        });
    })();

    function updateMediaSession() {
        if (nativeQueue || !('mediaSession' in navigator) || !nowPlaying) return;
        const t = T(nowPlaying);
        const set = (src) => {
            try {
                navigator.mediaSession.metadata = new MediaMetadata({
                    title: titleOf(t), artist: t.artist || '', album: t.album || '',
                    artwork: src ? [{ src, sizes: '512x512', type: 'image/jpeg' }] : [],
                });
            } catch { /* not supported */ }
        };
        const url = t.has_art ? backend.artUrl(nowPlaying, 512) : '';
        set(url);
        if (url === null && backend.loadArt) backend.loadArt(nowPlaying).then((u) => { if (T(nowPlaying) === t) set(u); });
    }
    if ('mediaSession' in navigator) {
        const ms = navigator.mediaSession;
        try {
            ms.setActionHandler('play', () => player.play());
            ms.setActionHandler('pause', () => player.pause());
            ms.setActionHandler('nexttrack', next);
            ms.setActionHandler('previoustrack', prev);
        } catch { /* not supported */ }
    }

    // ------------------------------------------------------------ sheets
    let sheetReturnFocus = null;
    /** items: [{icon,label,run,on,danger}] or {html} blocks; head: html for the top. */
    function openSheet(items, head) {
        const sheet = $('sheet');
        sheetReturnFocus = document.activeElement;
        sheet.innerHTML = (head || '') + items.map((it, i) => (it.html != null ? it.html
            : `<button type="button" class="sheet-item${it.on ? ' on' : ''}${it.danger ? ' danger' : ''}" data-si="${i}" data-f role="menuitem">${it.icon || ''}<span>${esc(it.label)}</span></button>`)).join('');
        sheet.hidden = false;
        $('sheet-scrim').hidden = false;
        sheet._items = items;
        sheet.scrollTop = 0;
        if (keypadMode) { const f = sheet.querySelector('[data-f]:not(:disabled)'); if (f) f.focus(); }
    }
    function closeSheet() {
        $('sheet').hidden = true;
        $('sheet-scrim').hidden = true;
        if (keypadMode && sheetReturnFocus && document.contains(sheetReturnFocus)) sheetReturnFocus.focus();
        else if (keypadMode) focusRow(focusIdx);
    }
    $('sheet-scrim').addEventListener('click', closeSheet);
    $('sheet').addEventListener('click', (e) => {
        const b = e.target.closest('[data-si]');
        if (b) {
            const it = $('sheet')._items[Number(b.dataset.si)];
            closeSheet();
            if (it && it.run) it.run();
            return;
        }
        const l = e.target.closest('[data-letter]');
        if (l) { closeSheet(); jumpToLetter(l.dataset.letter); }
    });

    function sheetHead(artPath, title, sub, round) {
        return `<div class="sheet-head">${art(artPath, round)}<span class="hit-text"><span class="t1">${esc(title)}</span><span class="t2">${esc(sub || '')}</span></span></div>`;
    }

    function songSheet(r) {
        const t = T(r.p);
        const items = [
            { icon: I.play, label: 'Play now', run: () => { if (nowPlaying) history.push(nowPlaying); playingFrom = model.title; playPath(r.p); } },
            { icon: I.next1, label: 'Play next', run: () => playNextPaths([r.p]) },
            { icon: I.queue, label: 'Add to queue', run: () => addToQueue([r.p]) },
            { icon: I.add, label: 'Add to playlist…', run: () => playlistPicker([r.p]) },
        ];
        artistsOf(t).slice(0, 2).forEach((a) => items.push({ icon: I.artist, label: `Go to ${a}`, run: () => go({ type: 'artist', name: a }) }));
        if (t.album) items.push({ icon: I.album, label: 'Go to album', run: () => go({ type: 'album', key: albumKeyOf(t) }) });
        if (model.playlist) items.push({ icon: I.remove, label: 'Remove from this playlist', danger: true, run: () => removeFromPlaylist(model.playlist, r.p) });
        if (model.isQueue && r.qi != null) items.push({ icon: I.remove, label: 'Remove from queue', danger: true, run: () => { queue.splice(r.qi, 1); syncQueue(); render(true); saveState(); } });
        openSheet(items, sheetHead(r.p, titleOf(t), t.artist || 'Unknown artist'));
    }
    function groupSheet(paths, title, sub, artPath, round) {
        openSheet([
            { icon: I.play, label: 'Play', run: () => playList(paths, title, false) },
            { icon: I.shuffle, label: 'Shuffle', run: () => playList(paths, title, true) },
            { icon: I.next1, label: 'Play next', run: () => playNextPaths(paths) },
            { icon: I.queue, label: 'Add to queue', run: () => addToQueue(paths) },
            { icon: I.add, label: 'Add to playlist…', run: () => playlistPicker(paths) },
        ], sheetHead(artPath, title, sub, round));
    }
    function rowSheet(i) {
        const r = model.rows[i];
        if (!r) return;
        if (r.k === 'song') songSheet(r);
        else if (r.k === 'artist') groupSheet(r.a.paths, r.a.name, plural(r.a.paths.length, 'song'), r.a.art, true);
        else if (r.k === 'album') groupSheet(r.al.paths, r.al.name, r.al.artist, r.al.art);
        else if (r.k === 'playlist') groupSheet(r.pl.tracks, r.pl.name, plural(r.pl.tracks.length, 'song'), r.pl.tracks.find((p) => T(p).has_art));
    }
    function pageSheet() {
        const songs = model.rows.filter((x) => x.k === 'song').map((x) => x.p);
        groupSheet(songs, model.title, model.sub, songs.find((p) => T(p).has_art), current().type === 'artist');
    }

    function playlistPicker(paths) {
        const items = playlists.map((pl) => ({ icon: I.list, label: pl.name, run: () => addToPlaylist(pl.name, paths) }));
        items.unshift({ icon: I.add, label: 'New playlist…', run: () => {
            const name = (prompt('Playlist name') || '').trim();
            if (!name) return;
            if (!playlists.some((pl) => pl.name === name)) playlists.push({ name, tracks: [] });
            addToPlaylist(name, paths);
        } });
        openSheet(items, `<div class="sheet-head"><span class="hit-text"><span class="t1">Add ${paths.length === 1 ? 'song' : plural(paths.length, 'song')} to</span></span></div>`);
    }
    async function addToPlaylist(name, paths) {
        const pl = playlists.find((x) => x.name === name);
        const have = new Set(pl.tracks);
        const added = paths.filter((p) => !have.has(p));
        if (!added.length) { toast(`Already in ${name}`); return; }
        const tracks = [...pl.tracks, ...added];
        try {
            const res = await backend.savePlaylist(name, tracks);
            pl.tracks = tracks;
            toast(res && res.pending ? `Added to ${name} on this phone` : `Added to ${name}`);
            if (current().type === 'lists' || current().name === name) render(true);
        } catch (e) { toast(`Could not save: ${e.message}`); }
    }
    async function removeFromPlaylist(name, p) {
        const pl = playlists.find((x) => x.name === name);
        const tracks = pl.tracks.filter((x) => x !== p);
        try {
            await backend.savePlaylist(name, tracks);
            pl.tracks = tracks;
            toast(`Removed from ${name}`);
            render(true);
        } catch (e) { toast(`Could not save: ${e.message}`); }
    }

    function sortSheet() {
        openSheet(Object.entries(SORTS).map(([k, label]) => ({
            icon: settings.miniSort === k ? I.check : I.sort, label, on: settings.miniSort === k,
            run: () => { settings.miniSort = k; saveSettings(); scrollMemory.delete(screenKey()); render(); listEl.scrollTop = 0; },
        })), '<div class="sheet-head"><span class="hit-text"><span class="t1">Sort songs by</span></span></div>');
    }

    function lettersSheet() {
        const have = new Set((model.letters || []).filter(Boolean));
        const all = ['#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
        const grid = `<div class="letters">${all.map((c) => `<button type="button" class="letter" data-letter="${c}" data-f ${have.has(c) ? '' : 'disabled'}>${c}</button>`).join('')}</div>`;
        openSheet([{ html: grid }], '<div class="sheet-head"><span class="hit-text"><span class="t1">Jump to</span></span></div>');
    }
    function jumpToLetter(c) {
        const letters = model.letters || [];
        let i = letters.indexOf(c);
        if (i < 0) return;
        listEl.scrollTop = i * rowH;
        paint();
        if (keypadMode) focusRow(i);
        flashLetter(c);
    }
    let flashTimer = 0;
    function flashLetter(c) {
        let el = document.querySelector('.jump');
        if (!el) { el = document.createElement('div'); el.className = 'jump'; document.body.appendChild(el); }
        el.textContent = c;
        el.hidden = false;
        clearTimeout(flashTimer);
        flashTimer = setTimeout(() => { el.hidden = true; }, 700);
    }

    function levelSheet() {
        const items = [{ icon: settings.leveling ? I.check : I.level, label: settings.leveling ? 'Leveling on' : 'Leveling off', on: settings.leveling,
            run: () => { settings.leveling = !settings.leveling; applyLevel(); } }];
        TARGETS.forEach((tg) => items.push({
            icon: settings.leveling && settings.target === tg ? I.check : I.level,
            label: `${TARGET_NAMES[tg]}  ${minus(tg)} LUFS`, on: settings.leveling && settings.target === tg,
            run: () => { settings.leveling = true; settings.target = tg; applyLevel(); },
        }));
        items.push({ html: '<p class="sheet-note">Plays every song at the same loudness. Max is loudest. Your files are not changed.</p>' });
        openSheet(items, '<div class="sheet-head"><span class="hit-text"><span class="t1">Volume leveling</span></span></div>');
    }
    function applyLevel() {
        cachedFallback = null;
        saveSettings();
        if (nowPlaying) player.setGain(levelGainDb(nowPlaying));
        sendLibrary(); // the native player levels songs it picks by itself too
        syncQueue();
        if (!$('np').hidden) renderNowPlaying();
        toast(settings.leveling ? `Leveling ${minus(settings.target)} LUFS` : 'Leveling off');
    }

    // ------------------------------------------------------ music source
    function folderPrompt(remembered, note) {
        $('top').innerHTML = '';
        const name = backend.folderName;
        $('list').innerHTML = `<div class="empty folder-prompt">
            <p>${esc(note || 'Pick the folder on this phone that holds your music, usually Music.')}</p>
            ${remembered && name ? `<button type="button" class="pill go" data-folder="reconnect" data-f>Open ${esc(name)}</button>` : ''}
            <button type="button" class="pill ${remembered && name ? '' : 'go'}" data-folder="pick" data-f>Choose music folder</button>
            <button type="button" class="pill" data-folder="computer" data-f>Stream from the computer</button>
            ${backend.remembers ? '' : '<p class="small">This browser forgets the folder when the page closes. The Android app will remember it.</p>'}
        </div>`;
        const first = $('list').querySelector('[data-f]');
        if (first) first.focus({ preventScroll: true });
    }
    async function reload() {
        player.stop();
        nowPlaying = null;
        queue = []; history = [];
        library.clear(); allPaths = []; playlists = []; artists = []; albums = [];
        cachedFallback = null;
        stack.length = 0; tab = 'songs';
        scrollMemory.clear();
        updateTransport();
        await load();
    }
    async function useFolder(how) {
        if (sourceKind() !== 'phone') {
            localStorage.setItem('mm.source', 'phone');
            backend = makeBackend();
        }
        // the picker must open straight from the tap, before anything else awaits
        const ok = how === 'reconnect' ? await backend.reconnect(true) : await backend.pickFolder();
        if (!ok) { if (!library.size) folderPrompt(how === 'reconnect'); return; }
        toast(`Using ${backend.folderName}`);
        await reload();
    }
    async function useComputer() {
        localStorage.setItem('mm.source', 'computer');
        backend = makeBackend();
        await reload();
    }
    listEl.addEventListener('click', (e) => {
        const b = e.target.closest('[data-folder]');
        if (!b) return;
        const how = b.dataset.folder;
        if (how === 'computer') useComputer(); else useFolder(how);
    });

    function settingsSheet() {
        const phone = sourceKind() === 'phone';
        openSheet([
            { icon: phone ? I.check : I.song, label: phone ? `Phone folder: ${backend.folderName || 'not chosen'}` : 'Play music stored on this phone…', on: phone, run: () => useFolder('pick') },
            ...(phone ? [{ icon: I.desktop, label: 'Stream from the computer instead', run: useComputer }] : []),
            { icon: I.level, label: 'Volume leveling…', run: levelSheet },
            window.MMConfig && window.MMConfig.native
                ? { icon: I.desktop, label: `Computer: ${window.MMConfig.computer || 'not set'}`, run: () => {
                    const v = prompt('Computer address (for loudness and explicit info, and streaming)', window.MMConfig.computer || 'http://192.168.1.77:5000');
                    if (v == null) return;
                    window.MMConfig.computer = v.trim();
                    toast('Saved. Reloading your music…');
                    reload();
                } }
                : { icon: I.desktop, label: 'Switch to desktop view', run: () => { localStorage.setItem('mm.view', 'desktop'); location.href = '/'; } },
            { html: `<p class="sheet-note">Keypad: OK plays or opens · hold OK or press * for options · 0 play/pause · # now playing · 2–9 jump to letters (press again for the next letter) · Back goes back.<br>${plural(allPaths.length, 'song')} ${phone ? `on this phone${backend.laptopOnline ? ', with loudness and explicit info from the computer' : ' (computer not reachable: using the files\' own tags)'}` : 'on the computer'}.</p>` },
        ], '<div class="sheet-head"><span class="hit-text"><span class="t1">Settings</span></span></div>');
    }

    // ------------------------------------------------------- touch input
    let pressTimer = 0, pressRow = null, pressStart = null, longFired = false;
    listEl.addEventListener('pointerdown', (e) => {
        const row = e.target.closest('.row');
        if (!row || e.target.closest('.bar')) return;
        longFired = false;
        pressRow = row;
        pressStart = { x: e.clientX, y: e.clientY };
        pressTimer = setTimeout(() => {
            longFired = true;
            row.classList.remove('pressed');
            if (navigator.vibrate) navigator.vibrate(15);
            rowSheet(Number(row.dataset.i));
        }, LONG_PRESS_MS);
        row.classList.add('pressed');
    });
    const cancelPress = () => { clearTimeout(pressTimer); if (pressRow) pressRow.classList.remove('pressed'); pressRow = null; };
    listEl.addEventListener('pointermove', (e) => {
        if (pressStart && (Math.abs(e.clientX - pressStart.x) > 10 || Math.abs(e.clientY - pressStart.y) > 10)) cancelPress();
    });
    listEl.addEventListener('pointerup', cancelPress);
    listEl.addEventListener('pointercancel', cancelPress);
    listEl.addEventListener('contextmenu', (e) => e.preventDefault());
    listEl.addEventListener('click', (e) => {
        if (longFired) { longFired = false; e.preventDefault(); return; }
        const b = e.target.closest('[data-act]');
        const row = e.target.closest('[data-i]');
        if (!b || !row) return;
        const i = Number(row.dataset.i);
        focusIdx = i;
        const r = model.rows[i];
        switch (b.dataset.act) {
            case 'open': openRow(i); break;
            case 'menu': rowSheet(i); break;
            case 'shuffle': playList(r.paths, model.title, true); break;
            case 'playall': playList(r.paths, model.title, false); break;
            case 'sort': sortSheet(); break;
            case 'letters': lettersSheet(); break;
            default: break;
        }
    });

    $('top').addEventListener('click', (e) => {
        const b = e.target.closest('[data-top]');
        if (!b) return;
        if (b.dataset.top === 'tab') setTab(b.dataset.tab);
        else if (b.dataset.top === 'back') back();
        else if (b.dataset.top === 'pagemenu') pageSheet();
    });
    $('mini-open').addEventListener('click', openNowPlaying);
    $('mini-toggle').addEventListener('click', toggle);

    // ------------------------------------------------------ keypad input
    // D-pad moves a highlight; it only shows once a key has been pressed.
    let keypadMode = false;
    document.addEventListener('pointerdown', () => { keypadMode = false; }, true);

    function focusRow(i, j = 0) {
        if (!model.rows.length) { focusIdx = -1; return; }
        i = clamp(i, 0, model.rows.length - 1);
        // skip section labels
        const dir = i >= focusIdx ? 1 : -1;
        while (model.rows[i] && model.rows[i].k === 'section') i += dir;
        if (!model.rows[i]) { i -= dir; while (model.rows[i] && model.rows[i].k === 'section') i -= dir; }
        if (!model.rows[i]) return;
        focusIdx = i;
        topFocus = -1;
        const y = i * rowH;
        if (y < listEl.scrollTop) listEl.scrollTop = y;
        else if (y + rowH > listEl.scrollTop + listEl.clientHeight) listEl.scrollTop = y + rowH - listEl.clientHeight;
        paint();
        const el = pool.get(i);
        if (!el) return;
        const fs = el.querySelectorAll('[data-f]');
        const target = fs[clamp(j, 0, fs.length - 1)];
        if (target) target.focus({ preventScroll: true });
    }
    function focusTop(j) {
        const fs = [...$('top').querySelectorAll('[data-f], input')];
        if (!fs.length) return;
        topFocus = clamp(j, 0, fs.length - 1);
        fs[topFocus].focus();
    }
    /** Move between the focusable things that share a container, in DOM order. */
    function moveWithin(container, dir) {
        const fs = [...container.querySelectorAll('[data-f]:not(:disabled)')];
        if (!fs.length) return;
        const at = fs.indexOf(document.activeElement);
        const nextEl = fs[at < 0 ? 0 : clamp(at + dir, 0, fs.length - 1)];
        nextEl.focus();
        nextEl.scrollIntoView({ block: 'nearest' });
    }
    function moveLetters(dir2d) {
        const grid = document.querySelector('.letters');
        const fs = [...grid.querySelectorAll('[data-f]')];
        const cols = Math.max(1, Math.round(grid.clientWidth / fs[0].offsetWidth));
        let at = Math.max(0, fs.indexOf(document.activeElement));
        const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[dir2d];
        for (let n = at + step; n >= 0 && n < fs.length; n += step) {
            if (!fs[n].disabled) { at = n; break; }
            if (Math.abs(step) === 1) continue;
        }
        fs[at].focus();
    }

    // T9-style jumping: 2 = A B C, pressing 2 again moves on to the next letter that exists.
    const T9 = { 1: ['#'], 2: ['A', 'B', 'C'], 3: ['D', 'E', 'F'], 4: ['G', 'H', 'I'], 5: ['J', 'K', 'L'], 6: ['M', 'N', 'O'], 7: ['P', 'Q', 'R', 'S'], 8: ['T', 'U', 'V'], 9: ['W', 'X', 'Y', 'Z'] };
    let t9 = { key: null, at: 0, time: 0 };
    function t9Jump(digit) {
        if (!model.letters) return;
        const have = new Set(model.letters.filter(Boolean));
        const options = T9[digit].filter((c) => have.has(c));
        if (!options.length) { flashLetter(T9[digit][0]); return; }
        const again = t9.key === digit && Date.now() - t9.time < 1500;
        t9 = { key: digit, at: again ? (t9.at + 1) % options.length : 0, time: Date.now() };
        jumpToLetter(options[t9.at]);
    }

    let okDownAt = 0, okLongFired = false;
    document.addEventListener('keydown', (e) => {
        const inInput = e.target.tagName === 'INPUT' && e.target.type !== 'range';
        const k = e.key;
        if (inInput) {
            if (k === 'ArrowDown' || k === 'Enter') { e.preventDefault(); e.target.blur(); keypadMode = true; focusRow(0); }
            else if (k === 'Escape') { e.preventDefault(); back(); }
            return;
        }
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter'].includes(k)) keypadMode = true;

        if (k === 'Escape' || k === 'Backspace' || k === 'GoBack' || k === 'BrowserBack') { if (back()) e.preventDefault(); return; }
        if (k === 'MediaPlayPause' || k === '0') { e.preventDefault(); toggle(); return; }
        if (k === 'MediaTrackNext') { next(); return; }
        if (k === 'MediaTrackPrevious') { prev(); return; }

        // sheet open: arrows move inside it
        if (!$('sheet').hidden) {
            if (document.querySelector('.letters') && /^Arrow/.test(k)) { e.preventDefault(); moveLetters(k); return; }
            if (k === 'ArrowDown' || k === 'ArrowRight') { e.preventDefault(); moveWithin($('sheet'), 1); }
            else if (k === 'ArrowUp' || k === 'ArrowLeft') { e.preventDefault(); moveWithin($('sheet'), -1); }
            return;
        }
        // now playing: left/right change song, up/down seek, OK plays/pauses
        if (!$('np').hidden) {
            if (k === 'ArrowLeft') { e.preventDefault(); prev(); }
            else if (k === 'ArrowRight') { e.preventDefault(); next(); }
            else if (k === 'ArrowUp') { e.preventDefault(); player.seek(player.time + 15); }
            else if (k === 'ArrowDown') { e.preventDefault(); player.seek(Math.max(0, player.time - 15)); }
            else if (k === '*' || k === 'ContextMenu') { e.preventDefault(); levelSheet(); }
            else if (k === '#') { e.preventDefault(); closeNowPlaying(); go({ type: 'queue' }); }
            else if (k === 'Enter' && document.activeElement === document.body) { e.preventDefault(); toggle(); }
            return;
        }
        if (k === '#') { e.preventDefault(); openNowPlaying(); return; }
        if (/^[1-9]$/.test(k)) { e.preventDefault(); t9Jump(k); return; }

        if (listEl.querySelector('.folder-prompt') && /^Arrow(Up|Down)$/.test(k)) { e.preventDefault(); moveWithin(listEl, k === 'ArrowDown' ? 1 : -1); return; }
        const inTop = $('top').contains(document.activeElement);
        const row = document.activeElement && document.activeElement.closest && document.activeElement.closest('.row');
        const inMini = $('mini').contains(document.activeElement);
        if (k === 'ArrowDown') {
            e.preventDefault();
            if (inTop) focusRow(Math.max(0, Math.floor(listEl.scrollTop / rowH)));
            else if (inMini) return;
            else if (focusIdx < 0 || !row) focusRow(Math.max(0, Math.ceil(listEl.scrollTop / rowH)));
            else if (focusIdx >= model.rows.length - 1 && nowPlaying) $('mini-open').focus();
            else focusRow(focusIdx + 1);
        } else if (k === 'ArrowUp') {
            e.preventDefault();
            if (inMini) focusRow(focusIdx >= 0 ? focusIdx : 0);
            else if (inTop) return;
            else if (focusIdx <= 0 || !row) focusTop(stack.length ? 0 : TABS.findIndex((t) => t.id === tab));
            else focusRow(focusIdx - 1);
        } else if (k === 'ArrowLeft' || k === 'ArrowRight') {
            const dir = k === 'ArrowLeft' ? -1 : 1;
            if (inTop) { e.preventDefault(); moveWithin($('top'), dir); return; }
            if (inMini) { e.preventDefault(); moveWithin($('mini'), dir); return; }
            if (row) {
                e.preventDefault();
                const fs = [...row.querySelectorAll('[data-f]')];
                const at = fs.indexOf(document.activeElement);
                if (fs.length > 1 && at + dir >= 0 && at + dir < fs.length) fs[at + dir].focus();
                else if (!stack.length && fs.length === 1) {
                    const ti = clamp(TABS.findIndex((t) => t.id === tab) + dir, 0, TABS.length - 2);
                    setTab(TABS[ti].id);
                    focusRow(0);
                }
            }
        } else if (k === '*' || k === 'ContextMenu') {
            e.preventDefault();
            if (focusIdx >= 0 && row) rowSheet(focusIdx);
            else if (stack.length) pageSheet();
        } else if (k === 'Enter' && row) {
            // hold OK for the options sheet; a short press clicks as usual
            if (e.repeat) { e.preventDefault(); return; }
            e.preventDefault();
            okDownAt = Date.now();
            okLongFired = false;
            const startIdx = focusIdx;
            setTimeout(() => {
                if (okDownAt && !okLongFired && focusIdx === startIdx) { okLongFired = true; rowSheet(startIdx); }
            }, 600);
        }
    });
    document.addEventListener('keyup', (e) => {
        if (e.key !== 'Enter' || !okDownAt) return;
        const fired = okLongFired;
        okDownAt = 0;
        if (fired) return;
        const el = document.activeElement;
        if (el && el.closest && el.closest('.row')) el.click();
    });

    // ------------------------------------------------- remembering state
    function saveState() {
        try {
            localStorage.setItem('mm.mini', JSON.stringify({
                tab, queue: queue.slice(0, 500), history: history.slice(-50), nowPlaying, playingFrom, time: player.time,
            }));
        } catch { /* storage full */ }
    }
    function restoreState() {
        let s;
        try { s = JSON.parse(localStorage.getItem('mm.mini') || 'null'); } catch { s = null; }
        if (!s) return;
        if (TABS.some((t) => t.id === s.tab) && s.tab !== 'search') tab = s.tab;
        queue = (s.queue || []).filter((p) => library.has(p));
        history = (s.history || []).filter((p) => library.has(p));
        playingFrom = s.playingFrom || '';
        if (nativeQueue) {
            // the native player may have kept playing (or been moved on by the widget) while the page was closed
            const snap = player.snapshot();
            if (snap.now && library.has(snap.now.p)) {
                nowPlaying = snap.now.p;
                queue = (snap.queue || []).filter((p) => library.has(p));
                history = (snap.history || []).filter((p) => library.has(p));
                updateTransport();
                return;
            }
        }
        if (s.nowPlaying && library.has(s.nowPlaying)) {
            playPath(s.nowPlaying, { startAt: s.time || 0, autoplay: false });
        }
    }
    document.addEventListener('visibilitychange', () => { if (document.hidden) saveState(); });
    window.addEventListener('pagehide', saveState);
    window.addEventListener('resize', () => render(true));

    localStorage.removeItem('mm.view'); // opening this page means you want the phone view
    load();
})();
