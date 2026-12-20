/* Music Manager, phone edition: the Android app's side of the page.
 *
 * Runs only inside the Android app (window.MMNativeBridge exists there).
 * Sets up three things the rest of the page already knows how to use:
 *   window.MMConfig   computer address and "this is the app"
 *   window.MMFolders  the phone's music folder through Android's folder picker
 *   window.MMPlayer   the native player, which owns the queue so music keeps
 *                     playing with the screen off and the widget works
 */
(() => {
    'use strict';
    const B = window.MMNativeBridge;
    if (!B) return;

    const cfg = JSON.parse(B.config());
    window.MMConfig = {
        native: true,
        version: cfg.version,
        get computer() { return localStorage.getItem('mm.computer') ?? cfg.computer ?? ''; },
        set computer(v) { localStorage.setItem('mm.computer', v || ''); },
    };
    if (!localStorage.getItem('mm.source')) localStorage.setItem('mm.source', 'phone');

    // ------------------------------------------------ events from Android
    const listeners = {};
    const pending = new Map();
    let seq = 0;
    const on = (name, fn) => (listeners[name] = listeners[name] || []).push(fn);
    const fire = (name, data) => (listeners[name] || []).forEach((fn) => fn(data));
    window.__mmEvent = (name, data) => {
        if (name === 'cb') {
            const p = pending.get(data.id);
            pending.delete(data.id);
            if (p) { if (data.error) p.reject(new Error(data.error)); else p.resolve(data.result); }
            return;
        }
        fire(name, data);
    };
    const call = (method, arg) => new Promise((resolve, reject) => {
        const id = ++seq;
        pending.set(id, { resolve, reject });
        B.async(method, JSON.stringify(arg ?? null), id);
    });

    // ---------------------------------------------------- music folder
    /** A song on the phone, shaped like a browser File for local.js. */
    class NativeFile {
        constructor(e) {
            this.path = e.p;
            this.name = e.p.split('/').pop();
            this.size = e.s;
            this.lastModified = e.m;
            this.uri = e.u;
        }
        slice(start = 0, end = this.size, type = '') {
            const n = Math.max(0, Math.min(end, this.size) - start);
            const url = `/local/range?p=${encodeURIComponent(this.path)}&o=${start}&n=${n}${type ? `&t=${encodeURIComponent(type)}` : ''}`;
            return {
                url, size: n,
                arrayBuffer: () => fetch(url).then((r) => r.arrayBuffer()),
                text: () => fetch(url).then((r) => r.text()),
            };
        }
        text() { return this.slice().text(); }
    }
    async function listFolder() {
        const rows = await call('list');
        return rows.map((e) => ({ path: e.p, file: new NativeFile(e) }));
    }
    let folderName = cfg.folder || '';
    window.MMFolders = {
        remembers: true,
        get name() { return folderName; },
        pick() {
            return new Promise((resolve) => {
                const done = async (r) => {
                    listeners.folder = (listeners.folder || []).filter((f) => f !== done);
                    if (!r.ok) { resolve(null); return; }
                    folderName = r.name;
                    try { resolve({ name: r.name, entries: await listFolder() }); }
                    catch { resolve(null); }
                };
                on('folder', done);
                B.pickFolder();
            });
        },
        async reconnect() {
            if (!folderName) return null;
            try { return { name: folderName, entries: await listFolder() }; }
            catch { return null; }
        },
    };

    // ------------------------------------------------------- the player
    const state = { playing: false, pos: 0, dur: 0 };
    on('state', (s) => {
        const was = state.playing;
        Object.assign(state, s);
        fire('timeupdate');
        if (was !== state.playing) fire(state.playing ? 'play' : 'pause');
    });
    window.MMPlayer = {
        ownsQueue: true,
        on,
        setAll: (items) => B.setAll(JSON.stringify(items)),
        setQueue: (q) => B.setQueue(JSON.stringify(q)),
        updateQueue: (items) => B.updateQueue(JSON.stringify(items)),
        snapshot: () => JSON.parse(B.snapshot() || '{}'),
        toggle: () => B.toggle(),
        play: () => B.play(),
        pause: () => B.pause(),
        next: () => B.next(),
        prev: () => B.prev(),
        seek: (sec) => { state.pos = sec * 1000; B.seek(sec * 1000); },
        setGain: (db) => B.setGain(db),
        stop: () => B.pause(),
        load() { /* the native player is driven by setQueue */ },
        get paused() { return !state.playing; },
        get time() { return state.pos / 1000; },
        get duration() { return state.dur / 1000; },
    };
})();
