from flask import Flask, send_from_directory, send_file, jsonify, request, Response
from concurrent.futures import ThreadPoolExecutor
import tempfile
import zipfile
import os
import argparse
import xml.etree.ElementTree as ET
import re

import library as lib

# Parse arguments first
parser = argparse.ArgumentParser(description='Music Manager Server')
parser.add_argument('--dir', type=str, default=os.path.join(os.path.expanduser('~'), 'Music'),
                    help='Directory to serve music from')
parser.add_argument('--host', type=str, default='127.0.0.1',
                    help='Interface to listen on (use 0.0.0.0 to reach it from other devices)')
parser.add_argument('--port', type=int, default=5000)
parser.add_argument('--data-dir', type=str, default=None,
                    help='Folder for the SQLite database and cover thumbnails (default: ./data next to server.py)')
parser.add_argument('--debug', action='store_true',
                    help='Flask debug mode with auto-reload (never combine with a public --host)')
args, _unknown = parser.parse_known_args()

MUSIC_DIR = os.path.abspath(args.dir)
DEFAULT_LAPTOP_MUSIC_DIR = os.path.join(os.path.expanduser('~'), 'Music')
DEFAULT_PHONE_BASE = '/storage/emulated/0/Music'

app = Flask(__name__, static_url_path='/static', static_folder='static')

if args.data_dir:
    lib.set_data_dir(args.data_dir)
LIBRARY = lib.Library()
ANALYSIS = lib.AnalysisJob(LIBRARY)
EXPLICIT = lib.ExplicitJob(LIBRARY)

print(f"Server starting. Serving music from: {MUSIC_DIR}")
print(f"Library database: {lib.db_path()}")


# The Android app's page lives at this origin (a name Android reserves for
# app-bundled pages). Only it may call the API from another origin, so ordinary
# websites open on this computer still can't reach the delete or tag endpoints.
ANDROID_APP_ORIGIN = 'https://appassets.androidplatform.net'


@app.after_request
def allow_android_app(resp):
    if request.headers.get('Origin') == ANDROID_APP_ORIGIN:
        resp.headers['Access-Control-Allow-Origin'] = ANDROID_APP_ORIGIN
        resp.headers['Access-Control-Allow-Methods'] = 'GET, POST'
        resp.headers['Access-Control-Allow-Headers'] = 'Content-Type'
        resp.headers['Vary'] = 'Origin'
        if request.headers.get('Access-Control-Request-Private-Network'):
            resp.headers['Access-Control-Allow-Private-Network'] = 'true'
    return resp


def safe_abspath(rel):
    """Resolve a track path relative to MUSIC_DIR, refusing anything outside it."""
    if not isinstance(rel, str):
        return None
    rel = rel.strip().lstrip('/')
    if rel.startswith('./'):
        rel = rel[2:]
    if not rel:
        return None
    base_real = os.path.realpath(MUSIC_DIR)
    target = os.path.realpath(os.path.join(MUSIC_DIR, rel))
    if not target.startswith(base_real + os.sep):
        return None
    return os.path.join(os.path.abspath(MUSIC_DIR), os.path.relpath(target, base_real))

@app.route('/')
def index():
    return app.send_static_file('index.html')



@app.route('/favicon.ico')
def favicon():
    return app.send_static_file('favicon-32.png')


@app.route('/<any("favicon.svg", "favicon-32.png", "apple-touch-icon.png", "icon-192.png"):name>')
def root_icon(name):
    """Icons at the site root, where the phone page (and the Android app) look for them."""
    return app.send_static_file(name)

@app.route('/mini/')
def mini_index():
    """Phone interface for small touch screens (also what the Android app bundles)."""
    return app.send_static_file('mini/index.html')


@app.route('/mini/<path:filename>')
def mini_asset(filename):
    return send_from_directory(os.path.join(app.static_folder, 'mini'), filename)

@app.route('/files/<path:filename>')
def serve_music_file(filename):
    # Distinct route for music files to avoid collision with static or other routes
    return send_from_directory(MUSIC_DIR, filename)

@app.route('/api/files')
def list_files():
    files = []
    for root, dirs, filenames in os.walk(MUSIC_DIR):
        for filename in filenames:
            if filename.lower().endswith('.mp3'):
                # Return paths relative to MUSIC_DIR
                rel_path = os.path.relpath(os.path.join(root, filename), MUSIC_DIR)
                files.append(rel_path)
    files.sort()
    return jsonify(files)

@app.route('/api/library')
def get_library():
    tracks = LIBRARY.scan(MUSIC_DIR)
    tracks.sort(key=lambda t: t['path'].lower())
    return jsonify({'music_dir': MUSIC_DIR, 'tracks': tracks,
                    'replaygain_reference': lib.REPLAYGAIN_REFERENCE_LUFS})


@app.route('/api/art/<path:rel>')
def get_art(rel):
    full = safe_abspath(rel)
    if not full or not os.path.isfile(full):
        return ('', 404)
    art = lib.read_art(full)
    if not art:
        return ('', 404)
    data, mime = art
    size = request.args.get('s', type=int)
    etag = f'"{int(os.stat(full).st_mtime)}-{len(data)}-{size or 0}"'
    headers = {'Cache-Control': 'private, max-age=86400', 'ETag': etag}
    if request.headers.get('If-None-Match') == etag:
        return Response(status=304, headers=headers)
    if size:
        thumb = lib.thumbnail(full, data, max(32, min(size, 640)))
        if thumb:
            return Response(thumb, mimetype='image/jpeg', headers=headers)
    return Response(data, mimetype=mime, headers=headers)


@app.route('/api/tags', methods=['POST'])
def update_tags():
    data = request.json or {}
    paths = data.get('paths') or []
    fields = data.get('fields') or {}
    if not isinstance(paths, list) or not isinstance(fields, dict):
        return jsonify({'error': 'paths must be a list and fields an object'}), 400
    fields = {k: v for k, v in fields.items() if k in lib.TAG_FIELDS and v is not None}
    if not fields:
        return jsonify({'error': 'nothing to change'}), 400
    updated, failed = [], []
    for rel in paths:
        full = safe_abspath(rel)
        if not full or not os.path.isfile(full):
            failed.append({'track': rel, 'error': 'not found'})
            continue
        try:
            lib.write_tags(full, fields)
            LIBRARY.refresh_file(full)
            updated.append(rel)
        except Exception as e:
            failed.append({'track': rel, 'error': str(e)})
    return jsonify({'updated': updated, 'failed': failed})


@app.route('/api/loudness/analyze', methods=['POST'])
def analyze_loudness():
    data = request.json or {}
    paths = data.get('paths')
    priority = bool(data.get('priority'))
    if paths:
        targets = [p for p in (safe_abspath(r) for r in paths) if p and os.path.isfile(p)]
        if not data.get('force'):
            targets = [p for p in targets if (row := LIBRARY.get(p)) is None or row['analyzed_at'] is None]
    else:
        LIBRARY.scan(MUSIC_DIR)
        targets = LIBRARY.unanalyzed(MUSIC_DIR)
    added = ANALYSIS.enqueue(targets, priority=priority)
    return jsonify({'queued': added, **ANALYSIS.status(10**12, MUSIC_DIR)})


@app.route('/api/loudness/status')
def loudness_status():
    since = request.args.get('since', default=0, type=int)
    return jsonify(ANALYSIS.status(since, MUSIC_DIR))


@app.route('/api/loudness/cancel', methods=['POST'])
def cancel_loudness():
    ANALYSIS.cancel()
    return jsonify(ANALYSIS.status(10**12, MUSIC_DIR))


@app.route('/api/loudness/replaygain', methods=['POST'])
def write_replaygain():
    """Write ReplayGain tags (audio untouched) so phone players level tracks too."""
    data = request.json or {}
    paths = data.get('paths')
    if paths:
        fulls = [p for p in (safe_abspath(r) for r in paths) if p]
    else:
        fulls = [os.path.join(MUSIC_DIR, t['path']) for t in LIBRARY.scan(MUSIC_DIR)]
    written, skipped, failed = [], 0, []
    for full in fulls:
        row = LIBRARY.get(full)
        if row is None or row['lufs'] is None:
            skipped += 1
            continue
        rel = os.path.relpath(full, MUSIC_DIR).replace(os.sep, '/')
        try:
            gain = lib.write_replaygain(full, row['lufs'], row['true_peak'])
            LIBRARY.refresh_file(full)
            written.append({'path': rel, 'rg_gain': gain})
        except Exception as e:
            failed.append({'track': rel, 'error': str(e)})
    return jsonify({'written': written, 'skipped': skipped, 'failed': failed,
                    'reference': lib.REPLAYGAIN_REFERENCE_LUFS})


def _target_arg(value):
    """Target loudness from the request, kept to a sane range."""
    try:
        return max(-24.0, min(-6.0, float(value)))
    except (TypeError, ValueError):
        return -14.0


def _render_leveled(full, target):
    """Leveled copy of one track, measuring it first if it was never measured."""
    row = LIBRARY.get(full)
    if row is None or row['lufs'] is None:
        lufs, peak, lra = lib.measure_loudness(full)
        LIBRARY.store_loudness(full, lufs, peak, lra)
        row = LIBRARY.get(full)
    return lib.leveled_copy(full, row['lufs'], row['true_peak'], target, row['bitrate'])


@app.route('/api/leveled/<path:rel>')
def download_leveled(rel):
    """One track re-encoded at the target loudness, as a download. The original is untouched."""
    full = safe_abspath(rel)
    if not full or not os.path.isfile(full):
        return jsonify({'error': 'Not found'}), 404
    try:
        out = _render_leveled(full, _target_arg(request.args.get('target')))
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    lib.prune_leveled_cache(keep=out)
    return send_file(out, mimetype='audio/mpeg', as_attachment=True,
                     download_name=os.path.basename(full))


@app.route('/api/leveled-zip', methods=['POST'])
def download_leveled_zip():
    """Several tracks re-encoded at the target loudness, zipped together."""
    data = request.json or {}
    target = _target_arg(data.get('target'))
    fulls = [p for p in (safe_abspath(r) for r in (data.get('paths') or [])) if p and os.path.isfile(p)]
    if not fulls:
        return jsonify({'error': 'No songs given'}), 400
    with ThreadPoolExecutor(max_workers=max(1, min(4, os.cpu_count() or 1))) as pool:
        results = list(pool.map(lambda f: _try_render(f, target), fulls))
    failed = [os.path.basename(f) for f, out in zip(fulls, results) if out is None]
    tmp = tempfile.NamedTemporaryFile(prefix='leveled-', suffix='.zip', dir=lib.DATA_DIR, delete=False)
    used = set()
    with zipfile.ZipFile(tmp, 'w', compression=zipfile.ZIP_STORED) as zf:
        for full, out in zip(fulls, results):
            if out is None:
                continue
            name = base = os.path.basename(full)
            n = 2
            while name.lower() in used:
                stem, ext = os.path.splitext(base)
                name, n = f"{stem} ({n}){ext}", n + 1
            used.add(name.lower())
            zf.write(out, name)
        if failed:
            zf.writestr('FAILED.txt', '\n'.join(failed) + '\n')
    tmp.close()
    # Open, then unlink: the open handle keeps the data readable while it
    # streams, and nothing is left behind in the data folder afterwards.
    fh = open(tmp.name, 'rb')
    os.remove(tmp.name)
    lib.prune_leveled_cache()
    return send_file(fh, mimetype='application/zip', as_attachment=True,
                     download_name=f"leveled {target:g} LUFS.zip")


def _try_render(full, target):
    try:
        return _render_leveled(full, target)
    except Exception as e:
        print(f"Leveled copy failed for {full}: {e}")
        return None


@app.route('/api/explicit/check', methods=['POST'])
def check_explicit():
    """Look songs up on Deezer by ISRC. Only ISRC, artist and title leave this machine."""
    data = request.json or {}
    paths = data.get('paths')
    LIBRARY.scan(MUSIC_DIR)
    if paths:
        targets = [p for p in (safe_abspath(r) for r in paths) if p and os.path.isfile(p)]
        if not data.get('force'):
            targets = [p for p in targets if (row := LIBRARY.get(p)) is None or row['explicit_checked_at'] is None]
    else:
        targets = LIBRARY.explicit_unchecked(MUSIC_DIR)
    added = EXPLICIT.enqueue(targets)
    return jsonify({'queued': added, **EXPLICIT.status(10**12, MUSIC_DIR)})


@app.route('/api/explicit/status')
def explicit_status():
    since = request.args.get('since', default=0, type=int)
    return jsonify(EXPLICIT.status(since, MUSIC_DIR))


@app.route('/api/explicit/cancel', methods=['POST'])
def cancel_explicit():
    EXPLICIT.cancel()
    return jsonify(EXPLICIT.status(10**12, MUSIC_DIR))


@app.route('/api/files/delete', methods=['POST'])
def delete_files():
    data = request.json or {}
    tracks = data.get('tracks', [])
    if not isinstance(tracks, list):
        return jsonify({'error': 'tracks must be a list'}), 400

    base_real = os.path.realpath(MUSIC_DIR)
    deleted = []
    failed = []

    for t in tracks:
        if not isinstance(t, str):
            failed.append({'track': t, 'error': 'invalid track'})
            continue
        rel = t.strip().lstrip('/')
        if rel.startswith('./'):
            rel = rel[2:]
        if not rel:
            failed.append({'track': t, 'error': 'empty path'})
            continue

        target = os.path.realpath(os.path.join(MUSIC_DIR, rel))
        if not (target == base_real or target.startswith(base_real + os.sep)):
            failed.append({'track': t, 'error': 'path outside music directory'})
            continue

        if not os.path.exists(target):
            failed.append({'track': t, 'error': 'not found'})
            continue
        if not os.path.isfile(target):
            failed.append({'track': t, 'error': 'not a file'})
            continue

        try:
            os.remove(target)
            deleted.append(t)
        except Exception as e:
            failed.append({'track': t, 'error': str(e)})

    return jsonify({'deleted': deleted, 'failed': failed})

# --- Playlist Management ---

_PLAYLIST_RE = re.compile(r"^(?P<name>.+)\.(?P<device>laptop|phone)\.(?P<rev>\d+)\.xspf$")

def get_playlist_path(name, device_suffix='laptop'):
    # Legacy path (kept for backwards compatibility)
    filename = f"{name}.{device_suffix}.xspf"
    return os.path.join(MUSIC_DIR, filename)

def get_versioned_playlist_path(name, device_suffix, rev):
    filename = f"{name}.{device_suffix}.{int(rev):04d}.xspf"
    return os.path.join(MUSIC_DIR, filename)

def _list_playlist_files():
    if not os.path.exists(MUSIC_DIR):
        return []
    try:
        return os.listdir(MUSIC_DIR)
    except Exception:
        return []

def resolve_latest_playlist(name, device_suffix='laptop'):
    latest_rev = None
    latest_path = None

    # 1) Prefer versioned files
    for f in _list_playlist_files():
        m = _PLAYLIST_RE.match(f)
        if not m:
            continue
        if m.group('device') != device_suffix:
            continue
        if m.group('name') != name:
            continue
        rev = int(m.group('rev'))
        if latest_rev is None or rev > latest_rev:
            latest_rev = rev
            latest_path = os.path.join(MUSIC_DIR, f)

    if latest_path is not None:
        return latest_path, latest_rev

    # 2) Fall back to legacy filename
    legacy_path = get_playlist_path(name, device_suffix)
    if os.path.exists(legacy_path):
        return legacy_path, None
    return None, None

def _location_to_local_path(location_text):
    if location_text is None:
        return None
    p = str(location_text).strip()
    if not p:
        return None

    # Stored paths are expected to be relative to MUSIC_DIR (laptop playlists)
    # but support absolute paths defensively.
    if p.startswith('./'):
        p = p[2:]
    if os.path.isabs(p):
        return p
    return os.path.join(MUSIC_DIR, p)

def prune_missing_tracks(tracks):
    kept = []
    removed = []
    for t in tracks:
        local_path = _location_to_local_path(t)
        if local_path and os.path.exists(local_path):
            kept.append(t)
        else:
            removed.append(t)
    return kept, removed

def resolve_phone_base(phone_base):
    if phone_base is None:
        return DEFAULT_PHONE_BASE
    value = str(phone_base).strip()
    return value if value else DEFAULT_PHONE_BASE

def write_new_playlist_revision(name, device_suffix, tracks):
    current_path, current_rev = resolve_latest_playlist(name, device_suffix)
    next_rev = 0 if current_rev is None else (int(current_rev) + 1)
    new_path = get_versioned_playlist_path(name, device_suffix, next_rev)
    create_xspf(new_path, tracks)

    # Delete the previous revision (or legacy file) so Syncthing will propagate removal.
    if current_path and os.path.exists(current_path) and os.path.abspath(current_path) != os.path.abspath(new_path):
        try:
            os.remove(current_path)
        except Exception:
            pass

    return new_path, next_rev

@app.route('/api/playlists', methods=['GET'])
def list_playlists():
    latest_by_name = {}
    legacy_names = set()

    for f in _list_playlist_files():
        m = _PLAYLIST_RE.match(f)
        if m and m.group('device') == 'laptop':
            name = m.group('name')
            rev = int(m.group('rev'))
            prev = latest_by_name.get(name)
            if prev is None or rev > prev:
                latest_by_name[name] = rev
            continue

        if f.endswith('.laptop.xspf'):
            legacy_names.add(f.replace('.laptop.xspf', ''))

    # If a name has versioned revisions, ignore legacy for that name.
    names = set(latest_by_name.keys()) | (legacy_names - set(latest_by_name.keys()))
    playlists = sorted(names)
    return jsonify(playlists)

@app.route('/api/playlists/<name>', methods=['GET'])
def get_playlist(name):
    # Always load from the "laptop" version for editing
    path, _rev = resolve_latest_playlist(name, 'laptop')
    if not path or not os.path.exists(path):
        return jsonify([])
    
    try:
        tree = ET.parse(path)
        root = tree.getroot()
        ns = {'xspf': 'http://xspf.org/ns/0/'}
        tracks = []
        for track in root.findall('.//xspf:track', ns):
            location = track.find('xspf:location', ns)
            if location is not None:
                tracks.append(location.text)
        kept, removed = prune_missing_tracks(tracks)
        if removed:
            # Persist cleanup by writing a new revision and deleting the previous one.
            write_new_playlist_revision(name, 'laptop', kept)
        return jsonify(kept)
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/playlists/<name>', methods=['POST'])
def save_playlist(name):
    data = request.json
    tracks = data.get('tracks', [])
    phone_base = resolve_phone_base(data.get('phone_base'))

    # 1. Save Laptop Version (Normal Relative Paths)
    write_new_playlist_revision(name, 'laptop', tracks)

    # 2. Save Phone Version (absolute paths under phone_base)
    phone_tracks = []
    for t in tracks:
        # We assume 'tracks' are relative paths from MUSIC_DIR.
        # Remove leading ./ or / if present to be safe joining
        clean_rel = t.lstrip('./').lstrip('/')
        phone_full_path = f"{phone_base.rstrip('/')}/{clean_rel}"
        phone_tracks.append(phone_full_path)

    write_new_playlist_revision(name, 'phone', phone_tracks)
        
    return jsonify({'status': 'success'})

def create_xspf(filepath, tracks):
    root = ET.Element('playlist', version='1', xmlns='http://xspf.org/ns/0/')
    trackList = ET.SubElement(root, 'trackList')
    for track_path in tracks:
        track = ET.SubElement(trackList, 'track')
        location = ET.SubElement(track, 'location')
        location.text = track_path

    ET.indent(root, space='  ')
    tree = ET.ElementTree(root)
    tree.write(filepath, encoding='UTF-8', xml_declaration=True)

# ... existing code ...

@app.route('/api/config', methods=['GET'])
def get_config():
    return jsonify({
        'music_dir': MUSIC_DIR,
        'default_laptop_music_dir': DEFAULT_LAPTOP_MUSIC_DIR,
        'default_phone_base': DEFAULT_PHONE_BASE,
    })

@app.route('/api/config/directory', methods=['POST'])
def update_directory():
    global MUSIC_DIR
    data = request.json
    new_dir = data.get('path')
    if not new_dir:
        return jsonify({'error': 'Path required'}), 400
    
    # Resolve absolute path
    new_dir = os.path.abspath(os.path.expanduser(new_dir))
    
    if not os.path.exists(new_dir):
        return jsonify({'error': 'Directory does not exist'}), 400
    
    MUSIC_DIR = new_dir
    print(f"Music directory changed to: {MUSIC_DIR}")
    return jsonify({'status': 'success', 'path': MUSIC_DIR})

def main() -> None:
    app.run(host=args.host, port=args.port, debug=args.debug, threaded=True)


if __name__ == '__main__':
    main()
