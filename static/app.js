document.addEventListener('DOMContentLoaded', () => {
    // --- UI References ---
    const playlistContainer = document.getElementById('playlist-container');
    const songsList = document.getElementById('songs-list');
    const sidebarPlaylists = document.getElementById('sidebar-playlists');
    const navAllSongs = document.getElementById('nav-all-songs');
    const createBtn = document.getElementById('create-playlist-btn');
    const exportBtn = document.getElementById('export-btn');
    const settingsBtn = document.getElementById('settings-btn');

    // Toolbar
    const viewTitle = document.getElementById('view-title');
    const searchInput = document.getElementById('search-input');
    const selectAllBtn = document.getElementById('select-all-btn');
    const shuffleBtn = document.getElementById('shuffle-btn');
    const deleteBtn = document.getElementById('delete-btn');
    const removeBtn = document.getElementById('remove-btn');

    // Modal
    const modalOverlay = document.getElementById('modal-overlay');
    const modalTitle = document.getElementById('modal-title');

    // Groups
    const nameGroup = document.getElementById('name-group');
    const configGroup = document.getElementById('config-group');
    const phoneGroup = document.getElementById('phone-base-group');
    const createSection = document.getElementById('create-section');
    const existingListGroup = document.getElementById('existing-list-group');

    // Inputs
    const nameInput = document.getElementById('playlist-name-input');
    const phoneInput = document.getElementById('phone-base-input');
    const configInput = document.getElementById('config-path-input');

    const saveBtn = document.getElementById('modal-save');
    const cancelBtn = document.getElementById('modal-cancel');

    // --- Notifications ---
    const toastContainer = document.createElement('div');
    toastContainer.id = 'toast-container';
    document.body.appendChild(toastContainer);

    function showToast(message, options) {
        const opts = options || {};
        const timeoutMs = typeof opts.timeoutMs === 'number' ? opts.timeoutMs : 2500;
        const type = opts.type || 'info';

        const el = document.createElement('div');
        el.className = `toast toast-${type}`;

        const msg = document.createElement('div');
        msg.className = 'toast-message';
        msg.textContent = message;

        const close = document.createElement('button');
        close.type = 'button';
        close.className = 'toast-close';
        close.textContent = '×';

        let removed = false;
        const remove = () => {
            if (removed) return;
            removed = true;
            el.classList.add('toast-hide');
            window.setTimeout(() => {
                if (el.parentNode) el.parentNode.removeChild(el);
            }, 180);
        };

        close.onclick = remove;
        el.appendChild(msg);
        el.appendChild(close);
        toastContainer.appendChild(el);

        if (timeoutMs > 0) {
            window.setTimeout(remove, timeoutMs);
        }
    }

    // --- State ---
    let currentMode = 'all'; // 'all' or 'playlist'
    let currentPlaylistName = '';
    let allSongs = [];
    let currentViewSongs = []; // songs currently shown (filtered or playlist)
    let currentBaseSongs = []; // unfiltered base list for current view
    let selectedSongs = new Set(); // paths of checked songs
    let currentTrackIndex = -1;

    let currentMusicDir = '';
    let defaultPhoneBase = '/storage/emulated/0/Music';

    let playlistSongIndex = new Map(); // songPath -> Set(playlistName)

    // Drag-to-select (All Songs only)
    let isDragSelecting = false;
    let dragTouched = new Set();
    let suppressNextRowClick = false;

    // Drag State
    let draggedItemIndex = -1;

    let deleteConfirmUntilMs = 0;

    // --- Init ---
    loadConfig();
    loadAllFiles();
    loadPlaylistsList();

    if (deleteBtn && currentMode === 'all') {
        deleteBtn.style.display = 'inline-flex';
    }

    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        if (!modalOverlay || modalOverlay.style.display !== 'flex') return;
        e.preventDefault();
        closeModal();
    });

    if (searchInput) {
        searchInput.addEventListener('input', () => applyFilter());
        searchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                if (searchInput.value) {
                    searchInput.value = '';
                    applyFilter();
                }
                searchInput.blur();
            }

            if (e.key === 'Enter') {
                e.preventDefault();
                if (selectedSongs.size === 0) {
                    showToast('Please select at least one song to add to a playlist.', { type: 'warning', timeoutMs: 3000 });
                    return;
                }
                openModal({ type: 'add' });
            }
        });
    }

    if (configInput) {
        configInput.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter') return;
            if (modalMode !== 'config') return;
            if (!modalOverlay || modalOverlay.style.display !== 'flex') return;
            e.preventDefault();
            if (saveBtn) saveBtn.click();
        });
    }

    if (selectAllBtn) {
        selectAllBtn.onclick = () => {
            if (currentViewSongs.length === 0) return;
            const allVisibleSelected = currentViewSongs.every(t => selectedSongs.has(t));
            if (allVisibleSelected) {
                currentViewSongs.forEach(t => selectedSongs.delete(t));
            } else {
                currentViewSongs.forEach(t => selectedSongs.add(t));
            }
            renderMainView();
        };
    }

    if (deleteBtn) {
        deleteBtn.onclick = async () => {
            if (currentMode !== 'all') return;
            const count = selectedSongs.size;
            if (count === 0) return;

            const now = Date.now();
            if (now > deleteConfirmUntilMs) {
                deleteConfirmUntilMs = now + 5000;
                showToast(`Delete ${count} song${count === 1 ? '' : 's'}? Click Delete again to confirm.`, { type: 'warning', timeoutMs: 4500 });
                return;
            }

            deleteConfirmUntilMs = 0;
            const tracks = Array.from(selectedSongs);
            try {
                const res = await fetch('/api/files/delete', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ tracks })
                });
                const data = await res.json();
                if (!res.ok || (data && data.error)) {
                    showToast('Error: ' + ((data && data.error) ? data.error : res.statusText), { type: 'error', timeoutMs: 4000 });
                    return;
                }

                const deletedCount = (data && Array.isArray(data.deleted)) ? data.deleted.length : 0;
                const failedCount = (data && Array.isArray(data.failed)) ? data.failed.length : 0;
                if (deletedCount > 0) {
                    showToast(`Deleted ${deletedCount} song${deletedCount === 1 ? '' : 's'}.`, { type: 'info', timeoutMs: 2500 });
                }
                if (failedCount > 0) {
                    showToast(`${failedCount} file${failedCount === 1 ? '' : 's'} could not be deleted.`, { type: 'warning', timeoutMs: 4000 });
                }

                selectedSongs.clear();
                await loadAllFiles();
                currentBaseSongs = allSongs;
                applyFilter();
                buildPlaylistSongIndex();
            } catch (e) {
                showToast('Error: ' + String(e), { type: 'error', timeoutMs: 4000 });
            }
        };
    }

    if (songsList) {
        songsList.addEventListener('pointerdown', (e) => {
            if (currentMode !== 'all') return;
            if (e.button !== 0) return;

            const item = e.target.closest('.playlist-item');
            if (!item || !songsList.contains(item)) return;

            const track = item.dataset.track;
            if (!track) return;

            isDragSelecting = true;
            dragTouched = new Set();
            suppressNextRowClick = true;

            // Apply to initial item.
            applyDragSelectToItem(item);

            try {
                item.setPointerCapture(e.pointerId);
            } catch (_) {
                // ignore
            }

            e.preventDefault();
        });

        songsList.addEventListener('pointermove', (e) => {
            if (!isDragSelecting) return;
            if (currentMode !== 'all') return;

            const el = document.elementFromPoint(e.clientX, e.clientY);
            const item = el ? el.closest('.playlist-item') : null;
            if (!item || !songsList.contains(item)) return;
            applyDragSelectToItem(item);
        });

        const stopDragSelect = () => {
            if (!isDragSelecting) return;
            isDragSelecting = false;
            dragTouched = new Set();
            updateSelectionActions();
            updateSelectAllLabel();

            // A click event will fire after pointerup; avoid double-toggling.
            window.setTimeout(() => {
                suppressNextRowClick = false;
            }, 0);
        };

        songsList.addEventListener('pointerup', stopDragSelect);
        songsList.addEventListener('pointercancel', stopDragSelect);
        songsList.addEventListener('pointerleave', (e) => {
            if (!isDragSelecting) return;
            // Don't force stop on leave (helps when pointer goes over badges etc.), but if no buttons pressed, stop.
            if (e.buttons === 0) stopDragSelect();
        });
    }

    function applyDragSelectToItem(item) {
        const track = item.dataset.track;
        if (!track) return;
        if (dragTouched.has(track)) return;
        dragTouched.add(track);

        // Toggle per-item so a single drag can both select and deselect.
        if (selectedSongs.has(track)) {
            selectedSongs.delete(track);
            item.classList.remove('selected');
        } else {
            selectedSongs.add(track);
            item.classList.add('selected');
        }
    }

    if (shuffleBtn) {
        shuffleBtn.onclick = async () => {
            if (currentMode !== 'playlist' || !currentPlaylistName) return;
            const shuffled = [...currentBaseSongs];
            for (let i = shuffled.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
            }
            currentBaseSongs = shuffled;
            applyFilter();
            await savePlaylistReq(currentPlaylistName, currentBaseSongs, null);
        };
    }

    if (removeBtn) {
        removeBtn.onclick = async () => {
            if (currentMode !== 'playlist' || !currentPlaylistName) return;
            if (selectedSongs.size === 0) return;
            const toRemove = new Set(Array.from(selectedSongs));
            const nextTracks = currentBaseSongs.filter(t => !toRemove.has(t));
            selectedSongs.clear();
            currentBaseSongs = nextTracks;
            applyFilter();
            await savePlaylistReq(currentPlaylistName, currentBaseSongs, null);
            await buildPlaylistSongIndex();
        };
    }

    function loadConfig() {
        fetch('/api/config')
            .then(res => res.json())
            .then(data => {
                currentMusicDir = (data && data.music_dir) ? String(data.music_dir) : '';
                if (data && data.default_phone_base) {
                    defaultPhoneBase = String(data.default_phone_base);
                }
                console.log('Serving from:', data.music_dir);
            });
    }

    // --- Data Loading ---
    function loadAllFiles() {
        return fetch('/api/files')
            .then(res => res.json())
            .then(files => {
                allSongs = files;
                if (currentMode === 'all') {
                    currentBaseSongs = allSongs;
                    applyFilter();
                }
                return files;
            });
    }

    function loadPlaylistsList() {
        fetch('/api/playlists')
            .then(res => res.json())
            .then(names => {
                sidebarPlaylists.innerHTML = '';
                names.forEach(name => {
                    const el = document.createElement('div');
                    el.className = 'sidebar-item';
                    el.innerHTML = `<span class="material-icons">queue_music</span> ${name}`;
                    el.onclick = () => switchToPlaylist(name);
                    if (currentMode === 'playlist' && currentPlaylistName === name) {
                        el.classList.add('active');
                    }
                    sidebarPlaylists.appendChild(el);
                });
                buildPlaylistSongIndex(names);
            });
    }

    function normalizeTrackPath(p) {
        if (!p) return p;
        return String(p).replace(/^\.\//, '');
    }

    async function buildPlaylistSongIndex(names) {
        try {
            const playlistNames = names || await fetch('/api/playlists').then(r => r.json());
            const pairs = await Promise.all(
                playlistNames.map(async (name) => {
                    const tracks = await fetch(`/api/playlists/${name}`).then(r => r.json());
                    return [name, Array.isArray(tracks) ? tracks : []];
                })
            );

            const index = new Map();
            for (const [name, tracks] of pairs) {
                for (const t of tracks) {
                    const key = normalizeTrackPath(t);
                    if (!index.has(key)) index.set(key, new Set());
                    index.get(key).add(name);
                }
            }
            playlistSongIndex = index;
            if (currentMode === 'all') {
                renderMainView();
            }
        } catch (e) {
            console.warn('Failed to build playlist index', e);
        }
    }

    function switchToPlaylist(name) {
        currentMode = 'playlist';
        currentPlaylistName = name;
        navAllSongs.classList.remove('active');
        // Update sidebar active state
        Array.from(sidebarPlaylists.children).forEach(child => {
            child.classList.toggle('active', child.innerText.includes(name));
        });

        // Show export button when in playlist mode
        exportBtn.style.display = 'inline-block';

        if (shuffleBtn) shuffleBtn.style.display = 'inline-flex';
        if (deleteBtn) deleteBtn.style.display = 'none';
        if (removeBtn) removeBtn.style.display = 'inline-flex';
        if (selectAllBtn) selectAllBtn.style.display = 'inline-flex';

        fetch(`/api/playlists/${name}`)
            .then(res => res.json())
            .then(tracks => {
                currentBaseSongs = Array.isArray(tracks) ? tracks : [];
                selectedSongs.clear();
                applyFilter();
                updateSelectionActions();
                updateSelectAllLabel();
            });
    }

    navAllSongs.onclick = () => {
        currentMode = 'all';
        currentPlaylistName = '';
        navAllSongs.classList.add('active');
        Array.from(sidebarPlaylists.children).forEach(c => c.classList.remove('active'));
        exportBtn.style.display = 'none';

        if (shuffleBtn) shuffleBtn.style.display = 'none';
        if (removeBtn) removeBtn.style.display = 'none';
        if (deleteBtn) deleteBtn.style.display = 'inline-flex';
        if (selectAllBtn) selectAllBtn.style.display = 'inline-flex';

        loadAllFiles();
        selectedSongs.clear();
        currentBaseSongs = allSongs;
        applyFilter();
        updateSelectionActions();
        updateSelectAllLabel();
    };

    function updateViewTitle() {
        if (!viewTitle) return;
        if (currentMode === 'playlist' && currentPlaylistName) {
            const total = currentBaseSongs.length;
            const visible = currentViewSongs.length;
            const q = (searchInput ? searchInput.value : '').trim();
            const countLabel = total === 1 ? 'song' : 'songs';
            if (q && visible !== total) {
                viewTitle.textContent = `${currentPlaylistName} · ${visible} of ${total} ${countLabel}`;
            } else {
                viewTitle.textContent = `${currentPlaylistName} · ${total} ${countLabel}`;
            }
        } else {
            viewTitle.textContent = 'All Songs';
        }
    }

    function applyFilter() {
        const q = (searchInput ? searchInput.value : '').trim().toLowerCase();
        if (!q) {
            currentViewSongs = [...currentBaseSongs];
        } else {
            currentViewSongs = currentBaseSongs.filter(s => s.toLowerCase().includes(q));
        }
        updateViewTitle();
        renderMainView();
    }

    // --- Rendering ---
    function renderMainView() {
        if (!songsList) return;
        songsList.innerHTML = '';
        if (currentViewSongs.length === 0) {
            songsList.innerHTML = '<div class="empty-state">No songs found.</div>';
            updateSelectionActions();
            updateSelectAllLabel();
            return;
        }

        currentViewSongs.forEach((track, index) => {
            const div = document.createElement('div');
            div.className = 'playlist-item';
            div.draggable = (currentMode === 'playlist');
            div.dataset.track = track;
            div.classList.toggle('selected', selectedSongs.has(track));

            // Drag Handlers
            div.ondragstart = (e) => handleDragStart(e, index);
            div.ondragover = (e) => handleDragOver(e);
            div.ondrop = (e) => handleDrop(e, index);

            if (index === currentTrackIndex && ((currentMode === 'all' && !currentPlaylistName) || (currentMode === 'playlist'))) {
                div.classList.add('playing');
            }

            const rowMain = document.createElement('div');
            rowMain.className = 'row-main';

            // Drag Handle
            if (currentMode === 'playlist') {
                const dragHandle = document.createElement('span');
                dragHandle.className = 'material-icons drag-handle';
                dragHandle.textContent = 'drag_indicator';
                rowMain.appendChild(dragHandle);
            }

            const nameSpan = document.createElement('div');
            nameSpan.className = 'track-name';
            nameSpan.textContent = track;

            rowMain.appendChild(nameSpan);
            div.appendChild(rowMain);

            const rowMeta = document.createElement('div');
            rowMeta.className = 'row-meta';

            if (currentMode === 'playlist' && currentPlaylistName) {
                const b = document.createElement('span');
                b.className = 'badge primary';
                b.textContent = currentPlaylistName;
                rowMeta.appendChild(b);
            } else {
                const playlists = playlistSongIndex.get(normalizeTrackPath(track));
                if (playlists && playlists.size > 0) {
                    const show = Array.from(playlists).slice(0, 3);
                    show.forEach(p => {
                        const b = document.createElement('span');
                        b.className = 'badge';
                        b.textContent = p;
                        rowMeta.appendChild(b);
                    });
                    if (playlists.size > show.length) {
                        const more = document.createElement('span');
                        more.className = 'badge';
                        more.textContent = `+${playlists.size - show.length}`;
                        rowMeta.appendChild(more);
                    }
                }
            }

            div.appendChild(rowMeta);

            div.onclick = (e) => {
                const isDragHandle = e.target && e.target.classList && e.target.classList.contains('drag-handle');

                if (isDragHandle) return;
                if (isDragSelecting) return;
                if (suppressNextRowClick) return;
                toggleSelection(track);
                renderMainView();
            };

            songsList.appendChild(div);
        });

        updateSelectionActions();
        updateSelectAllLabel();
    }

    // --- Drag & Drop ---
    function handleDragStart(e, index) {
        draggedItemIndex = index;
        e.dataTransfer.effectAllowed = 'move';
    }

    function handleDragOver(e) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
    }

    function handleDrop(e, targetIndex) {
        e.preventDefault();
        if (draggedItemIndex === targetIndex) return;

        // When filtered, currentViewSongs is a subset of currentBaseSongs.
        // Reorder by mapping the visible indices back to the base list.
        const draggedTrack = currentViewSongs[draggedItemIndex];
        const targetTrack = currentViewSongs[targetIndex];
        if (!draggedTrack || !targetTrack) return;

        const from = currentBaseSongs.indexOf(draggedTrack);
        const to = currentBaseSongs.indexOf(targetTrack);
        if (from === -1 || to === -1) return;

        const item = currentBaseSongs.splice(from, 1)[0];
        currentBaseSongs.splice(to, 0, item);

        applyFilter();

        if (currentMode === 'playlist' && currentPlaylistName) {
            savePlaylistReq(currentPlaylistName, currentBaseSongs, null);
        }
    }

    function toggleSelection(track) {
        if (selectedSongs.has(track)) {
            selectedSongs.delete(track);
        } else {
            selectedSongs.add(track);
        }
    }

    function updateSelectionActions() {
        if (removeBtn) {
            if (currentMode !== 'playlist' || !currentPlaylistName) {
                removeBtn.disabled = true;
                removeBtn.style.opacity = '0.6';
            } else {
                removeBtn.disabled = selectedSongs.size === 0;
                removeBtn.style.opacity = selectedSongs.size === 0 ? '0.6' : '1';
            }
        }

        if (deleteBtn) {
            if (currentMode !== 'all') {
                deleteBtn.disabled = true;
                deleteBtn.style.opacity = '0.6';
            } else {
                deleteBtn.disabled = selectedSongs.size === 0;
                deleteBtn.style.opacity = selectedSongs.size === 0 ? '0.6' : '1';
            }
        }
    }

    function updateSelectAllLabel() {
        if (!selectAllBtn) return;
        if (currentViewSongs.length === 0) {
            selectAllBtn.disabled = true;
            selectAllBtn.style.opacity = '0.6';
            return;
        }
        selectAllBtn.disabled = false;
        selectAllBtn.style.opacity = '1';
        const allVisibleSelected = currentViewSongs.every(t => selectedSongs.has(t));
        const label = allVisibleSelected ? 'Clear' : 'Select all';
        const icon = selectAllBtn.querySelector('.material-icons');
        selectAllBtn.textContent = '';
        if (icon) selectAllBtn.appendChild(icon);
        selectAllBtn.appendChild(document.createTextNode(' ' + label));
    }

    // --- Modal Logic ---
    createBtn.onclick = () => {
        if (selectedSongs.size === 0) {
            showToast('Please select at least one song to add to a playlist.', { type: 'warning', timeoutMs: 3000 });
            return;
        }
        openModal({ type: 'add' });
    };

    exportBtn.onclick = () => {
        if (!currentPlaylistName) return;
        openModal({ type: 'export', name: currentPlaylistName });
    };

    settingsBtn.onclick = () => {
        openModal({ type: 'config' });
    };

    let modalMode = 'add';

    function openModal(options) {
        modalMode = options.type;
        modalOverlay.style.display = 'flex';

        // Reset Views
        nameGroup.style.display = 'none';
        phoneGroup.style.display = 'none';
        configGroup.style.display = 'none';
        if (createSection) createSection.style.display = 'none';
        if (existingListGroup) existingListGroup.style.display = 'none';

        if (modalMode === 'add') {
            modalTitle.textContent = 'Add to Playlist';
            if (createSection) createSection.style.display = 'block';
            nameGroup.style.display = 'block';
            nameInput.value = '';

            if (existingListGroup) existingListGroup.style.display = 'block';
            loadExistingPlaylistsForModal();

        } else if (modalMode === 'export') {
            modalTitle.textContent = 'Save / Export Playlist';
            if (createSection) createSection.style.display = 'block';
            nameGroup.style.display = 'block';
            phoneGroup.style.display = 'block';
            nameInput.value = options.name;
            phoneInput.value = defaultPhoneBase;
        } else if (modalMode === 'config') {
            modalTitle.textContent = 'Settings';
            configGroup.style.display = 'block';
            if (configInput) configInput.value = currentMusicDir || '';
        }
    }

    function loadExistingPlaylistsForModal() {
        const container = document.getElementById('existing-playlists-container');
        if (!container) return;
        container.innerHTML = 'Loading...';

        // Fetch list of names first
        fetch('/api/playlists')
            .then(res => res.json())
            .then(names => {
                container.innerHTML = '';
                if (names.length === 0) {
                    container.innerHTML = '<small style="color:#888">No existing playlists.</small>';
                    return;
                }

                names.forEach(name => {
                    const row = document.createElement('div');
                    row.style.marginBottom = '5px';

                    const label = document.createElement('label');
                    label.style.display = 'flex';
                    label.style.alignItems = 'center';
                    label.style.cursor = 'pointer';

                    const cb = document.createElement('input');
                    cb.type = 'checkbox';
                    cb.className = 'existing-playlist-cb';
                    cb.value = name;
                    cb.style.marginRight = '8px';

                    const span = document.createElement('span');
                    span.textContent = name;

                    const statusSpan = document.createElement('small');
                    statusSpan.style.marginLeft = '10px';
                    statusSpan.style.color = '#888';
                    statusSpan.textContent = 'Checking...';

                    label.appendChild(cb);
                    label.appendChild(span);
                    label.appendChild(statusSpan);
                    row.appendChild(label);
                    container.appendChild(row);

                    // Check logic
                    fetch(`/api/playlists/${name}`)
                        .then(r => r.json())
                        .then(tracks => {
                            const trackSet = new Set(tracks);
                            let presentCount = 0;
                            let totalSelected = selectedSongs.size;

                            selectedSongs.forEach(s => {
                                // Strip leading ./ if present in check
                                if (trackSet.has(s) || trackSet.has(s.replace(/^\.\//, ''))) presentCount++;
                            });

                            if (presentCount === totalSelected && totalSelected > 0) {
                                statusSpan.textContent = '(All selected added)';
                                statusSpan.style.color = '#4caf50';
                                cb.disabled = true;
                                cb.checked = true;
                            } else if (presentCount > 0) {
                                statusSpan.textContent = `(${presentCount}/${totalSelected} added)`;
                                statusSpan.style.color = '#ff9800';
                            } else {
                                statusSpan.textContent = '';
                            }
                        });
                });
            });
    }

    function closeModal() {
        modalOverlay.style.display = 'none';
    }

    cancelBtn.onclick = closeModal;

    saveBtn.onclick = async () => {
        if (modalMode === 'config') {
            const newPath = configInput.value.trim();
            if (!newPath) return;
            fetch('/api/config/directory', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ path: newPath })
            })
                .then(res => res.json())
                .then(data => {
                    if (data.error) showToast('Error: ' + data.error, { type: 'error', timeoutMs: 4000 });
                    else {
                        closeModal();
                        currentMode = 'all';
                        currentPlaylistName = '';
                        loadAllFiles();
                        loadPlaylistsList();
                    }
                });
            return;
        }

        const newName = nameInput.value.trim();
        const phoneBase = phoneInput.value.trim();

        let tracksToSave = [];

        if (modalMode === 'export') {
            if (!newName) return;
            // Use current songs for export (could be reordered view)
            await savePlaylistReq(newName, currentViewSongs, phoneBase);
        } else if (modalMode === 'add') {
            const itemsToAdd = Array.from(selectedSongs);

            // 1. Create New if Name provided
            if (newName) {
                await savePlaylistReq(newName, itemsToAdd, null);
            }

            // 2. Add to Existing Checked
            const checkboxes = document.querySelectorAll('.existing-playlist-cb:checked:not(:disabled)');
            for (let cb of checkboxes) {
                const playlistName = cb.value;
                const res = await fetch(`/api/playlists/${playlistName}`);
                const currentTracks = await res.json();

                const currentSet = new Set(currentTracks);
                itemsToAdd.forEach(track => {
                    // Check exact match and relative/absolute edge cases
                    if (!currentSet.has(track)) currentTracks.push(track);
                });

                await savePlaylistReq(playlistName, currentTracks, null);
            }
        }

        closeModal();
        loadPlaylistsList();
        selectedSongs.clear();

        // Keep playlist badges in sync for All Songs view.
        buildPlaylistSongIndex();

        if (modalMode === 'add' && newName) {
            switchToPlaylist(newName);
        } else {
            // refresh view
            if (currentMode === 'all') renderMainView();
            else if (currentPlaylistName) switchToPlaylist(currentPlaylistName);
        }
    };

    function savePlaylistReq(name, tracks, phoneBase) {
        return fetch(`/api/playlists/${name}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                tracks: tracks,
                phone_base: phoneBase
            })
        })
            .then(res => res.json());
    }
});
