from flask import Flask, send_from_directory, jsonify, request
import os
import argparse
import xml.etree.ElementTree as ET
from urllib.parse import unquote

# Parse arguments first
parser = argparse.ArgumentParser(description='Music Manager Server')
parser.add_argument('--dir', type=str, default=os.path.dirname(os.path.abspath(__file__)),
                    help='Directory to serve music from')
args = parser.parse_args()

MUSIC_DIR = os.path.abspath(args.dir)

app = Flask(__name__, static_url_path='/static', static_folder='static')

print(f"Server starting. Serving music from: {MUSIC_DIR}")

@app.route('/')
def index():
    return app.send_static_file('index.html')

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

# --- Playlist Management ---

def get_playlist_path(name, device_suffix='laptop'):
    # e.g. "MyJam.laptop.xspf"
    filename = f"{name}.{device_suffix}.xspf"
    return os.path.join(MUSIC_DIR, filename)

@app.route('/api/playlists', methods=['GET'])
def list_playlists():
    playlists = []
    # Scan for *.laptop.xspf files as the "source of truth"
    if os.path.exists(MUSIC_DIR):
        for f in os.listdir(MUSIC_DIR):
            if f.endswith('.laptop.xspf'):
                name = f.replace('.laptop.xspf', '')
                playlists.append(name)
    return jsonify(playlists)

@app.route('/api/playlists/<name>', methods=['GET'])
def get_playlist(name):
    # Always load from the "laptop" version for editing
    path = get_playlist_path(name, 'laptop')
    if not os.path.exists(path):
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
        return jsonify(tracks)
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/playlists/<name>', methods=['POST'])
def save_playlist(name):
    data = request.json
    tracks = data.get('tracks', [])
    phone_base = data.get('phone_base') # Optional: path prefix for phone
    
    # 1. Save Laptop Version (Normal Relative Paths)
    laptop_path = get_playlist_path(name, 'laptop')
    create_xspf(laptop_path, tracks)
    
    # 2. If phone base provided, save Phone Version
    if phone_base:
        phone_tracks = []
        for t in tracks:
            # We assume 'tracks' are relative paths from MUSIC_DIR.
            # We strictly append them to phone_base.
            # Remove leading ./ or / if present to be safe joining
            clean_rel = t.lstrip('./').lstrip('/')
            # E.g. /storage/emulated/0/Music/ + Rock/Song.mp3
            # We use forward slashes for Android/XSPF usually
            phone_full_path = f"{phone_base.rstrip('/')}/{clean_rel}"
            phone_tracks.append(phone_full_path)
            
        phone_path = get_playlist_path(name, 'phone')
        create_xspf(phone_path, phone_tracks)
        
    return jsonify({'status': 'success'})

def create_xspf(filepath, tracks):
    root = ET.Element('playlist', version='1', xmlns='http://xspf.org/ns/0/')
    trackList = ET.SubElement(root, 'trackList')
    for track_path in tracks:
        track = ET.SubElement(trackList, 'track')
        location = ET.SubElement(track, 'location')
        location.text = track_path
    
    tree = ET.ElementTree(root)
    tree.write(filepath, encoding='UTF-8', xml_declaration=True)

# ... existing code ...

@app.route('/api/config', methods=['GET'])
def get_config():
    return jsonify({
        'music_dir': MUSIC_DIR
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

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, debug=True)
