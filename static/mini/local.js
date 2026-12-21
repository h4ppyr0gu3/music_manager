/* Music Manager, phone edition: play from a folder on the phone itself.
 *
 * Defines window.MMLocal.create(), a backend with the same methods as the
 * web one in mini.js (library, playlists, savePlaylist, fileUrl, artUrl),
 * plus pickFolder() and loadArt().
 *
 * Where song details come from, best first:
 *   1. The computer's library, when it can be reached: same relative paths,
 *      so the loudness measurements and explicit checks carry over.
 *   2. The MP3's own ID3 tags, read here in the browser and cached.
 * Audio and cover art always come from the phone's files.
 *
 * Folder access:
 *   - showDirectoryPicker (Chrome on Android 132+, secure pages only): the
 *     folder is remembered between visits.
 *   - <input webkitdirectory>: works on plain http too, but the browser
 *     forgets the folder, so it is picked again on each visit.
 */
(() => {
    'use strict';

    const AUDIO_RE = /\.(mp3|m4a|aac|flac|ogg|opus|wav)$/i;
    const TAG_CACHE_KEY = 'mm.localTags';
    const LAPTOP_CACHE_KEY = 'mm.laptopLibrary'; // last /api/library seen, for offline launches
    const PENDING_KEY = 'mm.pendingPlaylists'; // playlist edits made offline: { name: [paths] }
    const loadPending = () => { try { return JSON.parse(localStorage.getItem(PENDING_KEY) || '{}'); } catch { return {}; } };
    const savePending = (p) => localStorage.setItem(PENDING_KEY, JSON.stringify(p));
    const TEXT_FRAMES = {
        TIT2: 'title', TPE1: 'artist', TALB: 'album', TPE2: 'albumartist', TCON: 'genre',
        TRCK: 'track', TPOS: 'disc', TYER: 'year', TDRC: 'year', TSRC: 'isrc',
        TT2: 'title', TP1: 'artist', TAL: 'album', TP2: 'albumartist', TCO: 'genre',
        TRK: 'track', TPA: 'disc', TYE: 'year', TRC: 'isrc',
    };

    // ------------------------------------------------------- ID3 reading
    const latin1 = new TextDecoder('latin1');
    const utf8 = new TextDecoder('utf-8');
    const utf16le = new TextDecoder('utf-16le');
    const utf16be = new TextDecoder('utf-16be');
    const syncsafe = (b, i) => ((b[i] & 0x7f) << 21) | ((b[i + 1] & 0x7f) << 14) | ((b[i + 2] & 0x7f) << 7) | (b[i + 3] & 0x7f);
    const be32 = (b, i) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
    const be24 = (b, i) => (b[i] << 16) + (b[i + 1] << 8) + b[i + 2];

    function decodeText(enc, bytes) {
        let s;
        if (enc === 1) {
            if (bytes[0] === 0xfe && bytes[1] === 0xff) s = utf16be.decode(bytes.subarray(2));
            else if (bytes[0] === 0xff && bytes[1] === 0xfe) s = utf16le.decode(bytes.subarray(2));
            else s = utf16le.decode(bytes);
        } else if (enc === 2) s = utf16be.decode(bytes);
        else if (enc === 3) s = utf8.decode(bytes);
        else s = latin1.decode(bytes);
        // ID3v2.4 separates several values with NUL; show them like the desktop does
        return s.split('\u0000').map((x) => x.trim()).filter(Boolean).join('; ');
    }
    /** Index just past a NUL terminator for the given text encoding. */
    function skipString(b, i, enc) {
        if (enc === 1 || enc === 2) {
            for (; i + 1 < b.length; i += 2) if (b[i] === 0 && b[i + 1] === 0) return i + 2;
            return b.length;
        }
        while (i < b.length && b[i] !== 0) i += 1;
        return i + 1;
    }

    /** Reads byte ranges of a File through a small window, so skipping cover art costs nothing. */
    function reader(file) {
        let winStart = 0, win = new Uint8Array(0);
        return async (start, len) => {
            if (start < winStart || start + len > winStart + win.length) {
                winStart = start;
                win = new Uint8Array(await file.slice(start, start + Math.max(len, 65536)).arrayBuffer());
            }
            return win.subarray(start - winStart, start - winStart + len);
        };
    }

    /** Title, artist, album, track numbers, ISRC, ReplayGain and where the cover is. */
    async function readTags(file) {
        const out = {};
        const get = reader(file);
        const head = await get(0, 10);
        if (head.length < 10 || head[0] !== 0x49 || head[1] !== 0x44 || head[2] !== 0x33) return out;
        const ver = head[3];
        if (ver < 2 || ver > 4) return out;
        const end = Math.min(file.size, 10 + syncsafe(head, 6));
        let off = 10;
        if (head[5] & 0x40 && ver >= 3) {
            const ext = await get(10, 4);
            off += ver === 4 ? syncsafe(ext, 0) : be32(ext, 0) + 4;
        }
        const hdr = ver === 2 ? 6 : 10;
        const idLen = ver === 2 ? 3 : 4;
        while (off + hdr <= end) {
            const h = await get(off, hdr);
            if (h[0] === 0) break;
            const id = latin1.decode(h.subarray(0, idLen));
            if (!/^[A-Z0-9]+$/.test(id)) break;
            const size = ver === 2 ? be24(h, 3) : ver === 4 ? syncsafe(h, 4) : be32(h, 4);
            const dataOff = off + hdr;
            if (size <= 0 || dataOff + size > end) break;
            if (id === 'APIC' || id === 'PIC') {
                if (!out.pic) {
                    const b = await get(dataOff, Math.min(size, 1024));
                    const enc = b[0];
                    let i, mime;
                    if (id === 'PIC') { mime = latin1.decode(b.subarray(1, 4)).toLowerCase() === 'png' ? 'image/png' : 'image/jpeg'; i = 5; }
                    else { const m = skipString(b, 1, 0); mime = latin1.decode(b.subarray(1, m - 1)) || 'image/jpeg'; i = m + 1; }
                    i = skipString(b, i, enc);
                    if (i < b.length) out.pic = { off: dataOff + i, len: size - i, mime: mime.includes('/') ? mime : `image/${mime}` };
                }
            } else if (TEXT_FRAMES[id] || id === 'TXXX' || id === 'TXX') {
                const b = await get(dataOff, Math.min(size, 4096));
                if (id === 'TXXX' || id === 'TXX') {
                    const split = skipString(b, 1, b[0]);
                    const desc = decodeText(b[0], b.subarray(1, Math.max(1, split - (b[0] === 1 || b[0] === 2 ? 2 : 1)))).toUpperCase();
                    if (desc === 'REPLAYGAIN_TRACK_GAIN') {
                        const v = parseFloat(decodeText(b[0], b.subarray(split)));
                        if (Number.isFinite(v)) out.rg_gain = v;
                    }
                } else {
                    const v = decodeText(b[0], b.subarray(1));
                    if (v && out[TEXT_FRAMES[id]] == null) out[TEXT_FRAMES[id]] = v;
                }
            }
            off = dataOff + size;
        }
        for (const k of ['track', 'disc']) if (out[k] != null) out[k] = parseInt(out[k], 10) || null;
        if (out.year) out.year = String(out.year).slice(0, 4);
        return out;
    }

    // -------------------------------------------------- folder handles
    // A picked directory handle can be kept in IndexedDB so the folder is remembered.
    function idb(mode, fn) {
        return new Promise((resolve, reject) => {
            const open = indexedDB.open('mm-local', 1);
            open.onupgradeneeded = () => open.result.createObjectStore('kv');
            open.onerror = () => reject(open.error);
            open.onsuccess = () => {
                const tx = open.result.transaction('kv', mode);
                const req = fn(tx.objectStore('kv'));
                tx.oncomplete = () => resolve(req && req.result);
                tx.onerror = () => reject(tx.error);
            };
        });
    }
    const saveHandle = (h) => idb('readwrite', (s) => s.put(h, 'root')).catch(() => {});
    const loadHandle = () => idb('readonly', (s) => s.get('root')).catch(() => null);

    async function walk(dir, prefix, out) {
        for await (const entry of dir.values()) {
            if (entry.name.startsWith('.')) continue; // .stversions, .stfolder, .thumbnails
            if (entry.kind === 'directory') await walk(entry, `${prefix}${entry.name}/`, out);
            else if (/\.(mp3|m4a|aac|flac|ogg|opus|wav|xspf)$/i.test(entry.name)) out.push({ path: prefix + entry.name, file: await entry.getFile() });
        }
        return out;
    }
    function fromInput(fileList) {
        const out = [];
        for (const f of fileList) {
            const rel = f.webkitRelativePath || f.name;
            const parts = rel.split('/');
            if (parts.length > 1) parts.shift(); // drop the picked folder's own name
            if (parts.some((p) => p.startsWith('.'))) continue;
            out.push({ path: parts.join('/'), file: f });
        }
        return out;
    }
    function inputPick() {
        return new Promise((resolve) => {
            const input = document.createElement('input');
            input.type = 'file';
            input.multiple = true;
            input.webkitdirectory = true;
            input.accept = 'audio/*,.xspf';
            input.style.display = 'none';
            input.addEventListener('change', () => { resolve(input.files && input.files.length ? fromInput(input.files) : null); input.remove(); });
            input.addEventListener('cancel', () => { resolve(null); input.remove(); });
            document.body.appendChild(input);
            input.click();
        });
    }

    // --------------------------------------------------------- backend
    function create({ laptopLibrary, laptopPlaylists, laptopSave, folders }) {
        let entries = null;           // [{path, file}]
        let files = new Map();        // path -> File
        let folderName = '';
        let laptopOnline = false;
        let tagCache = {};
        try { tagCache = JSON.parse(localStorage.getItem(TAG_CACHE_KEY) || '{}'); } catch { tagCache = {}; }
        let cacheDirty = false;
        const flushCache = () => {
            if (!cacheDirty) return;
            cacheDirty = false;
            try { localStorage.setItem(TAG_CACHE_KEY, JSON.stringify(tagCache)); } catch { /* storage full: re-read next time */ }
        };
        const cacheKey = (p, f) => `${p}|${f.size}|${f.lastModified}`;
        async function tagsFor(p) {
            const f = files.get(p);
            if (!f) return {};
            const k = cacheKey(p, f);
            if (!tagCache[k]) {
                try { tagCache[k] = await readTags(f); } catch { tagCache[k] = {}; }
                cacheDirty = true;
            }
            return tagCache[k];
        }

        function setEntries(list, name) {
            entries = list;
            folderName = name || folderName;
            files = new Map(list.map((e) => [e.path, e.file]));
            localStorage.setItem('mm.localFolder', folderName);
        }

        const artUrls = new Map();
        let currentUrl = null;

        return {
            kind: 'phone',
            get folderName() { return folderName || localStorage.getItem('mm.localFolder') || ''; },
            get laptopOnline() { return laptopOnline; },
            get remembers() { return folders ? folders.remembers : 'showDirectoryPicker' in window; },

            /** Ask for the music folder. Must run inside a tap or key press. */
            async pickFolder() {
                if (folders) {
                    const r = await folders.pick();
                    if (!r) return false;
                    setEntries(r.entries, r.name);
                    return true;
                }
                if ('showDirectoryPicker' in window) {
                    try {
                        const h = await window.showDirectoryPicker({ id: 'music', mode: 'read' });
                        setEntries(await walk(h, '', []), h.name);
                        await saveHandle(h);
                        return true;
                    } catch (e) {
                        if (e && e.name === 'AbortError') return false;
                        // fall through to the input picker
                    }
                }
                const list = await inputPick();
                if (!list) return false;
                const first = list[0] && list[0].file.webkitRelativePath;
                setEntries(list, first ? first.split('/')[0] : 'Selected files');
                return true;
            },

            /** Re-open a remembered folder. With needPrompt it may ask for permission (needs a tap). */
            async reconnect(needPrompt) {
                if (folders) {
                    const r = await folders.reconnect(needPrompt);
                    if (!r) return false;
                    setEntries(r.entries, r.name);
                    return true;
                }
                const h = await loadHandle();
                if (!h || !h.queryPermission) return false;
                let state = await h.queryPermission({ mode: 'read' });
                if (state !== 'granted' && needPrompt) state = await h.requestPermission({ mode: 'read' });
                if (state !== 'granted') return false;
                setEntries(await walk(h, '', []), h.name);
                return true;
            },

            async library(onProgress) {
                if (!entries && !(await this.reconnect(false))) {
                    const err = new Error('Choose the folder your music is in');
                    err.needFolder = true;
                    err.remembered = folders ? Boolean(folders.name) : Boolean(await loadHandle());
                    throw err;
                }
                const audio = entries.filter((e) => AUDIO_RE.test(e.path));
                let remote = new Map();
                // The computer's loudness and explicit data, or the last copy of it when offline.
                let known = null;
                try {
                    known = (await laptopLibrary()).tracks || [];
                    laptopOnline = true;
                    try { localStorage.setItem(LAPTOP_CACHE_KEY, JSON.stringify(known)); }
                    catch { /* storage full: offline launches just lose this extra info */ }
                } catch {
                    laptopOnline = false;
                    try { known = JSON.parse(localStorage.getItem(LAPTOP_CACHE_KEY) || 'null'); }
                    catch { known = null; }
                }
                remote = new Map((known || []).map((t) => [String(t.path).replace(/^\.\//, ''), t]));
                const byName = new Map();
                for (const [p, t] of remote) byName.set(p.split('/').pop(), t);

                const tracks = [];
                let done = 0;
                const todo = [];
                for (const { path, file } of audio) {
                    const match = remote.get(path) || byName.get(path.split('/').pop());
                    if (match && Math.abs((match.size || file.size) - file.size) < 1) {
                        tracks.push({ ...match, path, has_art: match.has_art, uri: file.uri || null });
                    } else {
                        todo.push({ path, file });
                    }
                }
                // Songs the computer doesn't know: read their tags here, a few at a time.
                let i = 0;
                const worker = async () => {
                    while (i < todo.length) {
                        const { path } = todo[i++];
                        const tg = await tagsFor(path);
                        tracks.push({
                            path, title: tg.title || null, artist: tg.artist || null, album: tg.album || null,
                            albumartist: tg.albumartist || null, genre: tg.genre || null, year: tg.year || null,
                            track: tg.track || null, disc: tg.disc || null, isrc: tg.isrc || null,
                            rg_gain: tg.rg_gain ?? null, lufs: null, peak: null, has_art: Boolean(tg.pic),
                            added: files.get(path).lastModified / 1000, uri: files.get(path).uri || null,
                        });
                        done += 1;
                        if (onProgress && done % 25 === 0) onProgress(done, todo.length);
                    }
                };
                await Promise.all([worker(), worker(), worker(), worker()]);
                flushCache();
                return { tracks, local: true };
            },

            async playlists() {
                const pending = loadPending();
                if (laptopOnline) {
                    // Hand over edits made while offline, then the computer's copy is the truth.
                    for (const [name, tracks] of Object.entries(pending)) {
                        try { await laptopSave(name, tracks); delete pending[name]; } catch { break; }
                    }
                    savePending(pending);
                    if (!Object.keys(pending).length) {
                        try { return await laptopPlaylists(); } catch { /* use the synced files */ }
                    }
                }
                // The computer saves "<name>.laptop.NNNN.xspf" next to the music with
                // relative paths; Syncthing brings them here. Newest revision wins.
                const latest = new Map();
                for (const e of entries || []) {
                    const m = /(?:^|\/)([^/]+)\.laptop(?:\.(\d+))?\.xspf$/i.exec(e.path);
                    if (!m) continue;
                    const rev = m[2] ? Number(m[2]) : -1;
                    if (!latest.has(m[1]) || latest.get(m[1]).rev < rev) latest.set(m[1], { rev, file: e.file });
                }
                const out = [];
                for (const [name, { file }] of latest) {
                    try {
                        const doc = new DOMParser().parseFromString(await file.text(), 'application/xml');
                        const tracks = [...doc.getElementsByTagName('location')].map((l) => l.textContent.trim().replace(/^\.\//, ''));
                        out.push({ name, tracks });
                    } catch { /* unreadable playlist */ }
                }
                for (const [name, tracks] of Object.entries(pending)) {
                    const pl = out.find((x) => x.name === name);
                    if (pl) pl.tracks = tracks; else out.push({ name, tracks });
                }
                return out.sort((a, b) => a.name.localeCompare(b.name));
            },

            /** Saves on the computer when it's reachable, otherwise on the phone until it is. */
            async savePlaylist(name, tracks) {
                if (laptopOnline) {
                    try { return await laptopSave(name, tracks); } catch { laptopOnline = false; }
                }
                const pending = loadPending();
                pending[name] = tracks;
                savePending(pending);
                return { pending: true };
            },

            fileUrl(p) {
                const f = files.get(p);
                if (f && f.uri) return f.uri; // the Android app plays the file itself
                if (currentUrl) URL.revokeObjectURL(currentUrl);
                currentUrl = f ? URL.createObjectURL(f) : '';
                return currentUrl;
            },
            /** Cover URL if already known; otherwise null (use loadArt). */
            artUrl(p) { return artUrls.has(p) ? artUrls.get(p) : null; },
            async loadArt(p) {
                if (artUrls.has(p)) return artUrls.get(p);
                const tg = await tagsFor(p);
                const f = files.get(p);
                let url = '';
                if (tg.pic && f) {
                    const part = f.slice(tg.pic.off, tg.pic.off + tg.pic.len, tg.pic.mime);
                    url = part.url || URL.createObjectURL(part);
                }
                artUrls.set(p, url);
                setTimeout(flushCache, 2000);
                return url;
            },
        };
    }

    window.MMLocal = { create, readTags };
})();
