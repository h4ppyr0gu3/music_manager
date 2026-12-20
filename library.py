"""Library index, tag editing and loudness analysis for Music Manager.

The music folder stays the source of truth. This module keeps a SQLite file
(data/library.sqlite3 in the project by default, never inside the music folder,
so it never syncs to the phone) holding the tags we read, the loudness we
measured and the Deezer explicit check, keyed by absolute file path.
"""

from __future__ import annotations

import hashlib
import io
import json
import os
import re
import sqlite3
import subprocess
import threading
import time
import unicodedata
import urllib.parse
import urllib.request
from collections import deque
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field

from mutagen.id3 import (
    ID3,
    TALB,
    TCON,
    TDRC,
    TIT2,
    TPE1,
    TPE2,
    TPOS,
    TRCK,
    TXXX,
    ID3NoHeaderError,
)
from mutagen.mp3 import MP3

# Everything the app stores lives in one folder: <project>/data by default.
# It stays out of the music folder so Syncthing never copies it to the phone.
DATA_DIR = os.path.abspath(os.environ.get(
    "MUSIC_MANAGER_DATA",
    os.path.join(os.path.dirname(os.path.abspath(__file__)), "data"),
))


def set_data_dir(path: str) -> None:
    global DATA_DIR
    DATA_DIR = os.path.abspath(os.path.expanduser(path))


def db_path() -> str:
    return os.path.join(DATA_DIR, "library.sqlite3")

# ReplayGain 2.0 reference level. Players add REPLAYGAIN_TRACK_GAIN to reach it.
REPLAYGAIN_REFERENCE_LUFS = -18.0

TAG_FIELDS = ("title", "artist", "album", "albumartist", "genre", "year", "track", "disc")

_SCHEMA = """
CREATE TABLE IF NOT EXISTS tracks (
    abspath      TEXT PRIMARY KEY,
    mtime        REAL NOT NULL,
    size         INTEGER NOT NULL,
    title        TEXT,
    artist       TEXT,
    album        TEXT,
    albumartist  TEXT,
    genre        TEXT,
    year         TEXT,
    track        INTEGER,
    disc         INTEGER,
    duration     REAL,
    bitrate      INTEGER,
    sample_rate  INTEGER,
    has_art      INTEGER NOT NULL DEFAULT 0,
    rg_gain      REAL,
    lufs         REAL,
    true_peak    REAL,
    lra          REAL,
    analyzed_at  REAL,
    added_at     REAL,
    error        TEXT
);
"""

# Columns added after the first release; created on startup if missing.
_EXTRA_COLUMNS = {
    "isrc": "TEXT",
    "deezer_id": "INTEGER",
    "explicit_code": "INTEGER",
    "explicit_status": "TEXT",
    "explicit_alt_id": "INTEGER",
    "explicit_alt_title": "TEXT",
    "explicit_checked_at": "REAL",
}
_EXPLICIT_COLS = ("deezer_id", "explicit_code", "explicit_status", "explicit_alt_id",
                  "explicit_alt_title", "explicit_checked_at")


class Library:
    """Thread-safe tag/loudness cache over one music directory."""

    def __init__(self, path: str | None = None) -> None:
        path = path or db_path()
        os.makedirs(os.path.dirname(path), exist_ok=True)
        self._lock = threading.RLock()
        self._db = sqlite3.connect(path, check_same_thread=False)
        self._db.row_factory = sqlite3.Row
        with self._lock:
            self._db.executescript(_SCHEMA)
            have = {r["name"] for r in self._db.execute("PRAGMA table_info(tracks)")}
            missing = [c for c in _EXTRA_COLUMNS if c not in have]
            for col in missing:
                self._db.execute(f"ALTER TABLE tracks ADD COLUMN {col} {_EXTRA_COLUMNS[col]}")
            if "isrc" in missing:
                # Older cache rows never read the ISRC: force one tag re-read.
                self._db.execute("UPDATE tracks SET mtime = -1")
            self._db.commit()

    # ---- scanning -------------------------------------------------------

    def scan(self, music_dir: str) -> list[dict]:
        """Walk music_dir, refresh changed files, return every MP3 as a dict."""
        music_dir = os.path.abspath(music_dir)
        found: dict[str, os.stat_result] = {}
        for root, _dirs, files in os.walk(music_dir):
            for name in files:
                if name.lower().endswith(".mp3"):
                    full = os.path.join(root, name)
                    try:
                        found[full] = os.stat(full)
                    except OSError:
                        continue

        with self._lock:
            prefix = music_dir.rstrip(os.sep) + os.sep
            rows = {
                r["abspath"]: r
                for r in self._db.execute(
                    "SELECT * FROM tracks WHERE abspath LIKE ? ESCAPE '\\'",
                    (_like_escape(prefix) + "%",),
                )
            }

        for full, st in found.items():
            row = rows.get(full)
            if row is not None and row["mtime"] == st.st_mtime and row["size"] == st.st_size:
                continue
            tags = read_tags(full)
            self._upsert(full, st, tags, row, added=row["added_at"] if row else st.st_mtime)

        with self._lock:
            gone = [p for p in rows if p not in found]
            if gone:
                self._db.executemany("DELETE FROM tracks WHERE abspath = ?", [(p,) for p in gone])
            self._db.commit()
            result = self._db.execute(
                "SELECT * FROM tracks WHERE abspath LIKE ? ESCAPE '\\'",
                (_like_escape(prefix) + "%",),
            ).fetchall()

        return [_row_to_track(r, music_dir) for r in result if r["abspath"] in found]

    def _upsert(self, full: str, st: os.stat_result, tags: dict, prev, added: float) -> None:
        """Write fresh tags, carrying over measurements that still describe this file."""
        loud_row = prev if (
            prev is not None
            and prev["lufs"] is not None
            and tags.get("duration") is not None
            and prev["duration"] is not None
            and abs(prev["duration"] - tags["duration"]) < 0.05
        ) else None
        same_recording = prev is not None and prev["isrc"] == tags.get("isrc")
        values = {
            "abspath": full,
            "mtime": st.st_mtime,
            "size": st.st_size,
            **{k: tags.get(k) for k in TAG_FIELDS},
            "duration": tags.get("duration"),
            "bitrate": tags.get("bitrate"),
            "sample_rate": tags.get("sample_rate"),
            "has_art": 1 if tags.get("has_art") else 0,
            "rg_gain": tags.get("rg_gain"),
            "lufs": loud_row["lufs"] if loud_row else None,
            "true_peak": loud_row["true_peak"] if loud_row else None,
            "lra": loud_row["lra"] if loud_row else None,
            "analyzed_at": loud_row["analyzed_at"] if loud_row else None,
            "added_at": added if added is not None else st.st_mtime,
            "error": tags.get("error"),
            "isrc": tags.get("isrc"),
            **{c: (prev[c] if same_recording else None) for c in _EXPLICIT_COLS},
        }
        cols = ", ".join(values)
        marks = ", ".join("?" for _ in values)
        with self._lock:
            self._db.execute(f"INSERT OR REPLACE INTO tracks ({cols}) VALUES ({marks})", tuple(values.values()))

    def get(self, full: str) -> sqlite3.Row | None:
        with self._lock:
            return self._db.execute("SELECT * FROM tracks WHERE abspath = ?", (full,)).fetchone()

    def refresh_file(self, full: str) -> None:
        """Re-read tags after we wrote them, keeping measured loudness."""
        st = os.stat(full)
        row = self.get(full)
        tags = read_tags(full)
        self._upsert(full, st, tags, row, added=row["added_at"] if row else time.time())
        with self._lock:
            self._db.commit()

    def store_loudness(self, full: str, lufs: float | None, peak: float | None, lra: float | None,
                       error: str | None = None) -> None:
        with self._lock:
            self._db.execute(
                "UPDATE tracks SET lufs = ?, true_peak = ?, lra = ?, analyzed_at = ?, error = ? WHERE abspath = ?",
                (lufs, peak, lra, time.time(), error, full),
            )
            self._db.commit()

    def store_explicit(self, full: str, result: dict) -> None:
        with self._lock:
            self._db.execute(
                "UPDATE tracks SET deezer_id = ?, explicit_code = ?, explicit_status = ?, explicit_alt_id = ?, "
                "explicit_alt_title = ?, explicit_checked_at = ? WHERE abspath = ?",
                (result.get("deezer_id"), result.get("code"), result.get("status"), result.get("alt_id"),
                 result.get("alt_title"), time.time(), full),
            )
            self._db.commit()

    def explicit_unchecked(self, music_dir: str) -> list[str]:
        prefix = os.path.abspath(music_dir).rstrip(os.sep) + os.sep
        with self._lock:
            return [
                r["abspath"]
                for r in self._db.execute(
                    "SELECT abspath FROM tracks WHERE explicit_checked_at IS NULL "
                    "AND abspath LIKE ? ESCAPE '\\' ORDER BY abspath",
                    (_like_escape(prefix) + "%",),
                )
            ]

    def unanalyzed(self, music_dir: str) -> list[str]:
        prefix = os.path.abspath(music_dir).rstrip(os.sep) + os.sep
        with self._lock:
            return [
                r["abspath"]
                for r in self._db.execute(
                    "SELECT abspath FROM tracks WHERE lufs IS NULL AND analyzed_at IS NULL "
                    "AND abspath LIKE ? ESCAPE '\\' ORDER BY abspath",
                    (_like_escape(prefix) + "%",),
                )
            ]


def _like_escape(s: str) -> str:
    return s.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _row_to_track(r: sqlite3.Row, music_dir: str) -> dict:
    rel = os.path.relpath(r["abspath"], music_dir).replace(os.sep, "/")
    return {
        "path": rel,
        "title": r["title"],
        "artist": r["artist"],
        "album": r["album"],
        "albumartist": r["albumartist"],
        "genre": r["genre"],
        "year": r["year"],
        "track": r["track"],
        "disc": r["disc"],
        "duration": r["duration"],
        "bitrate": r["bitrate"],
        "has_art": bool(r["has_art"]),
        "rg_gain": r["rg_gain"],
        "lufs": r["lufs"],
        "peak": r["true_peak"],
        "lra": r["lra"],
        "analyzed": r["analyzed_at"] is not None,
        "added": r["added_at"],
        "error": r["error"],
        "isrc": r["isrc"],
        "explicit": r["explicit_status"],
        "deezer_id": r["deezer_id"],
        "explicit_alt_id": r["explicit_alt_id"],
        "explicit_alt_title": r["explicit_alt_title"],
    }


# ---- tags ---------------------------------------------------------------


def _first_text(tags: ID3, key: str) -> str | None:
    frame = tags.get(key)
    if frame is None or not getattr(frame, "text", None):
        return None
    value = str(frame.text[0]).strip()
    return value or None


def _num(value: str | None) -> int | None:
    if not value:
        return None
    m = re.match(r"\s*(\d+)", value)
    return int(m.group(1)) if m else None


def read_tags(full: str) -> dict:
    """Read the ID3 tags and stream info we index. Never raises."""
    out: dict = {}
    try:
        audio = MP3(full)
    except Exception as exc:  # unreadable/corrupt frames: still list the file
        out["error"] = f"unreadable: {exc}"
        try:
            tags = ID3(full)
        except Exception:
            return out
    else:
        out["duration"] = round(audio.info.length, 3) if audio.info else None
        out["bitrate"] = int(audio.info.bitrate / 1000) if audio.info and audio.info.bitrate else None
        out["sample_rate"] = getattr(audio.info, "sample_rate", None)
        tags = audio.tags
        if tags is None:
            return out

    out["title"] = _first_text(tags, "TIT2")
    out["artist"] = _first_text(tags, "TPE1")
    out["album"] = _first_text(tags, "TALB")
    out["albumartist"] = _first_text(tags, "TPE2")
    out["genre"] = _first_text(tags, "TCON")
    year = _first_text(tags, "TDRC") or _first_text(tags, "TYER")
    out["year"] = year[:4] if year else None
    out["track"] = _num(_first_text(tags, "TRCK"))
    out["disc"] = _num(_first_text(tags, "TPOS"))
    out["has_art"] = any(k.startswith("APIC") for k in tags.keys())
    isrc = _first_text(tags, "TSRC")
    if not isrc:
        for frame in tags.getall("TXXX"):
            if frame.desc.lower() == "isrc" and frame.text:
                isrc = str(frame.text[0]).strip()
                break
    if isrc:
        isrc = re.sub(r"[^A-Za-z0-9]", "", isrc).upper()
        out["isrc"] = isrc if len(isrc) == 12 else None
    for frame in tags.getall("TXXX"):
        if frame.desc.lower() == "replaygain_track_gain" and frame.text:
            m = re.match(r"\s*([-+]?\d+(?:\.\d+)?)", str(frame.text[0]))
            if m:
                out["rg_gain"] = float(m.group(1))
    return out


def _load_id3(full: str) -> ID3:
    try:
        return ID3(full)
    except ID3NoHeaderError:
        return ID3()


def _save_id3(tags: ID3, full: str) -> None:
    version = 3 if tags.version and tags.version[1] == 3 else 4
    tags.save(full, v2_version=version)


_FRAME_FOR = {
    "title": TIT2,
    "artist": TPE1,
    "album": TALB,
    "albumartist": TPE2,
    "genre": TCON,
    "year": TDRC,
    "track": TRCK,
    "disc": TPOS,
}


def write_tags(full: str, fields: dict) -> None:
    """Set the given tag fields. An empty string clears the field."""
    tags = _load_id3(full)
    for key, value in fields.items():
        cls = _FRAME_FOR.get(key)
        if cls is None or value is None:
            continue
        frame_id = cls.__name__
        text = str(value).strip()
        tags.delall(frame_id)
        if key == "year":
            tags.delall("TYER")
        if text:
            tags.add(cls(encoding=3, text=[text]))
    _save_id3(tags, full)


def read_art(full: str) -> tuple[bytes, str] | None:
    try:
        tags = ID3(full)
    except Exception:
        return None
    pics = tags.getall("APIC")
    if not pics:
        return None
    front = next((p for p in pics if p.type == 3), pics[0])
    return front.data, (front.mime or "image/jpeg")


def thumbnail(full: str, data: bytes, size: int) -> bytes | None:
    """Small JPEG of the cover, cached on disk next to the library index."""
    try:
        from PIL import Image
    except ImportError:
        return None
    st = os.stat(full)
    key = hashlib.sha1(f"{full}|{st.st_mtime}|{size}".encode()).hexdigest()
    path = os.path.join(DATA_DIR, "thumbs", key[:2], f"{key}.jpg")
    try:
        with open(path, "rb") as fh:
            return fh.read()
    except OSError:
        pass
    try:
        img = Image.open(io.BytesIO(data))
        img = img.convert("RGB")
        img.thumbnail((size, size), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        img.save(buf, "JPEG", quality=85, optimize=True)
    except Exception:
        return None
    out = buf.getvalue()
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "wb") as fh:
        fh.write(out)
    os.replace(tmp, path)
    return out


def write_replaygain(full: str, lufs: float, true_peak_db: float | None) -> float:
    """Write REPLAYGAIN_TRACK_GAIN/PEAK so phone players level the track too."""
    gain = round(REPLAYGAIN_REFERENCE_LUFS - lufs, 2)
    peak = 10 ** ((true_peak_db if true_peak_db is not None else 0.0) / 20)
    tags = _load_id3(full)
    for frame in list(tags.getall("TXXX")):
        if frame.desc.lower() in ("replaygain_track_gain", "replaygain_track_peak", "replaygain_reference_loudness"):
            tags.delall(frame.HashKey)
    tags.add(TXXX(encoding=3, desc="REPLAYGAIN_TRACK_GAIN", text=[f"{gain:+.2f} dB"]))
    tags.add(TXXX(encoding=3, desc="REPLAYGAIN_TRACK_PEAK", text=[f"{peak:.6f}"]))
    tags.add(TXXX(encoding=3, desc="REPLAYGAIN_REFERENCE_LOUDNESS", text=[f"{REPLAYGAIN_REFERENCE_LUFS:.1f} LUFS"]))
    _save_id3(tags, full)
    return gain


# ---- leveled copies -----------------------------------------------------

# A baked copy may lean on the limiter a little harder than live playback:
# up to this many dB of peaks get squashed before the boost is held back.
LEVELED_LIMIT_ALLOWANCE_DB = 6.0
# Sample-peak ceiling for the limiter. A bit under -1 dBTP so MP3 encoding
# overshoot still lands below full scale.
LEVELED_CEILING_DB = -1.5
_RG_DESCS = ("replaygain_track_gain", "replaygain_track_peak", "replaygain_reference_loudness",
             "replaygain_album_gain", "replaygain_album_peak")


def leveled_gain_db(lufs: float, true_peak_db: float | None, target_lufs: float) -> float:
    """Gain that brings a track to target_lufs, capped where limiting would get audible."""
    gain = target_lufs - lufs
    if true_peak_db is not None:
        gain = min(gain, LEVELED_CEILING_DB - true_peak_db + LEVELED_LIMIT_ALLOWANCE_DB)
    return max(-24.0, min(18.0, gain))


def _encode_leveled(full: str, dest: str, gain: float, bitrate: int) -> None:
    """ffmpeg: apply gain, limit peaks, encode MP3 without tags into dest."""
    ceiling = 10 ** (LEVELED_CEILING_DB / 20)
    proc = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostats", "-nostdin", "-y", "-i", full,
         "-map", "0:a:0", "-map_metadata", "-1", "-vn",
         "-af", f"volume={gain:.2f}dB,alimiter=limit={ceiling:.4f}:attack=5:release=50:level=disabled",
         "-c:a", "libmp3lame", "-b:a", f"{bitrate}k", "-id3v2_version", "0", "-write_xing", "1",
         "-f", "mp3", dest],
        capture_output=True, text=True, errors="replace", timeout=900,
    )
    if proc.returncode != 0:
        if os.path.exists(dest):
            os.remove(dest)
        tail = proc.stderr.strip().splitlines()[-1] if proc.stderr.strip() else f"ffmpeg exit {proc.returncode}"
        raise RuntimeError(tail)


def leveled_copy(full: str, lufs: float, true_peak_db: float | None, target_lufs: float,
                 bitrate_kbps: int | None) -> str:
    """Re-encode full at target loudness and return the cached MP3's path.

    The original file is never touched. The copy keeps every ID3 frame of the
    original (cover art included) except ReplayGain, which would undo the change
    on players that honour it. Copies are cached under DATA_DIR/leveled and
    reused until the source file or the target changes.
    """
    st = os.stat(full)
    gain = leveled_gain_db(lufs, true_peak_db, target_lufs)
    key = hashlib.sha1(f"{full}|{st.st_mtime_ns}|{st.st_size}|{gain:.2f}".encode()).hexdigest()
    out_dir = os.path.join(DATA_DIR, "leveled")
    os.makedirs(out_dir, exist_ok=True)
    out = os.path.join(out_dir, key + ".mp3")
    if os.path.exists(out):
        os.utime(out)  # keeps recently used copies at the back of the prune queue
        return out
    bitrate = min(320, max(192, bitrate_kbps or 320))
    tmp = out + ".part.mp3"
    _encode_leveled(full, tmp, gain, bitrate)
    # The limiter shaves loudness off songs with hot peaks, so re-measure and
    # make one correction if the copy came out short of the target.
    try:
        got, _peak, _lra = measure_loudness(tmp)
        shortfall = target_lufs - got
        limit = leveled_gain_db(lufs, true_peak_db, target_lufs) + LEVELED_LIMIT_ALLOWANCE_DB / 2
        if abs(shortfall) > 0.4 and gain + shortfall <= limit:
            gain = max(-24.0, gain + shortfall)
            _encode_leveled(full, tmp, gain, bitrate)
    except RuntimeError:
        pass
    tags = _load_id3(full)
    for frame in list(tags.getall("TXXX")):
        if frame.desc.lower() in _RG_DESCS:
            tags.delall(frame.HashKey)
    tags.add(TXXX(encoding=3, desc="MUSIC_MANAGER_LEVELED", text=[f"{target_lufs:.1f} LUFS ({gain:+.2f} dB)"]))
    _save_id3(tags, tmp)
    os.replace(tmp, out)
    return out


LEVELED_CACHE_MAX_BYTES = 2 * 1024 ** 3


def prune_leveled_cache(max_bytes: int = LEVELED_CACHE_MAX_BYTES, keep: str | None = None) -> None:
    """Delete the least recently made leveled copies once the cache passes max_bytes."""
    folder = os.path.join(DATA_DIR, "leveled")
    try:
        entries = [e for e in os.scandir(folder) if e.is_file() and e.name.endswith(".mp3")
                   and not e.name.endswith(".part.mp3")]
    except FileNotFoundError:
        return
    entries.sort(key=lambda e: e.stat().st_mtime)
    total = sum(e.stat().st_size for e in entries)
    for e in entries:
        if total <= max_bytes:
            break
        if keep and os.path.samefile(e.path, keep):
            continue
        total -= e.stat().st_size
        os.remove(e.path)


# ---- loudness -----------------------------------------------------------

_I_RE = re.compile(r"Integrated loudness:\s*\n\s*I:\s*(-?[\d.]+|-inf)\s*LUFS")
_LRA_RE = re.compile(r"LRA:\s*(-?[\d.]+)\s*LU")
_PEAK_RE = re.compile(r"True peak:\s*\n\s*Peak:\s*(-?[\d.]+|-inf)\s*dBFS")


def measure_loudness(full: str) -> tuple[float, float | None, float | None]:
    """EBU R128 integrated loudness (LUFS), true peak (dBTP) and LRA via ffmpeg."""
    proc = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostats", "-nostdin", "-i", full,
         "-map", "0:a:0", "-af", "ebur128=peak=true", "-f", "null", "-"],
        capture_output=True, text=True, errors="replace", timeout=600,
    )
    err = proc.stderr
    summary = err[err.rfind("Summary:"):] if "Summary:" in err else err
    m = _I_RE.search(summary)
    if not m or m.group(1) == "-inf":
        tail = err.strip().splitlines()[-1] if err.strip() else f"ffmpeg exit {proc.returncode}"
        raise RuntimeError(tail)
    lufs = float(m.group(1))
    pm = _PEAK_RE.search(summary)
    peak = float(pm.group(1)) if pm and pm.group(1) != "-inf" else None
    lm = _LRA_RE.search(summary)
    lra = float(lm.group(1)) if lm else None
    return lufs, peak, lra


@dataclass
class _Result:
    seq: int
    path: str
    lufs: float | None
    peak: float | None
    lra: float | None
    error: str | None


@dataclass
class AnalysisJob:
    """Background loudness analysis with a priority lane for the playing track."""

    library: Library
    workers: int = max(2, min(8, (os.cpu_count() or 4) // 2))
    _pending: deque = field(default_factory=deque)
    _queued: set = field(default_factory=set)
    _lock: threading.Lock = field(default_factory=threading.Lock)
    _results: list = field(default_factory=list)
    _seq: int = 0
    _active: int = 0
    _done: int = 0
    _total: int = 0
    _errors: int = 0
    _running: list = field(default_factory=list)
    _pool: ThreadPoolExecutor | None = None

    def enqueue(self, abspaths: list[str], priority: bool = False) -> int:
        added = 0
        with self._lock:
            if not self._busy():
                self._reset_counts()
            for p in abspaths:
                if p in self._queued:
                    if priority:
                        try:
                            self._pending.remove(p)
                            self._pending.appendleft(p)
                        except ValueError:
                            pass
                    continue
                self._queued.add(p)
                (self._pending.appendleft if priority else self._pending.append)(p)
                added += 1
            self._total += added
            if self._pool is None:
                self._pool = ThreadPoolExecutor(max_workers=self.workers, thread_name_prefix="loudness")
            while self._active < self.workers and self._pending:
                self._active += 1
                self._pool.submit(self._work)
        return added

    def cancel(self) -> None:
        with self._lock:
            for p in self._pending:
                self._queued.discard(p)
            self._total -= len(self._pending)
            self._pending.clear()

    def _busy(self) -> bool:
        return bool(self._pending) or self._active > 0

    def _reset_counts(self) -> None:
        self._done = 0
        self._total = 0
        self._errors = 0

    def _work(self) -> None:
        while True:
            with self._lock:
                if not self._pending:
                    self._active -= 1
                    return
                path = self._pending.popleft()
                self._running.append(path)
            lufs = peak = lra = None
            error = None
            try:
                lufs, peak, lra = measure_loudness(path)
            except Exception as exc:
                error = str(exc)[:300]
            self.library.store_loudness(path, lufs, peak, lra, error)
            with self._lock:
                self._running.remove(path)
                self._queued.discard(path)
                self._done += 1
                if error:
                    self._errors += 1
                self._seq += 1
                self._results.append(_Result(self._seq, path, lufs, peak, lra, error))
                if len(self._results) > 5000:
                    self._results = self._results[-2500:]

    def status(self, since: int, music_dir: str) -> dict:
        with self._lock:
            fresh = [r for r in self._results if r.seq > since]
            return {
                "running": self._busy(),
                "done": self._done,
                "total": self._total,
                "errors": self._errors,
                "current": [os.path.relpath(p, music_dir) for p in self._running],
                "seq": self._seq,
                "results": [
                    {
                        "path": os.path.relpath(r.path, music_dir).replace(os.sep, "/"),
                        "lufs": r.lufs,
                        "peak": r.peak,
                        "lra": r.lra,
                        "error": r.error,
                    }
                    for r in fresh
                    if r.path.startswith(music_dir.rstrip(os.sep) + os.sep)
                ],
            }


# ---- explicit check (Deezer) -------------------------------------------
#
# Deezer's explicit_content_lyrics: 0 not explicit, 1 explicit, 2 unknown,
# 3 edited (a clean version of an explicit song), 4 partially explicit,
# 5 partially unknown, 6 no advice, 7 partially no advice.

DEEZER_API = "https://api.deezer.com"
_USER_AGENT = "music-manager/0.1"


class DeezerError(RuntimeError):
    pass


def _deezer_get(path: str, params: dict | None = None) -> dict:
    url = f"{DEEZER_API}/{path}"
    if params:
        url += "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": _USER_AGENT})
    for attempt in range(4):
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.load(resp)
        err = data.get("error") if isinstance(data, dict) else None
        if not err:
            return data
        if err.get("code") == 4:  # quota: 50 requests per 5 seconds
            time.sleep(5 + attempt * 2)
            continue
        if err.get("code") == 800:  # no data
            return {}
        raise DeezerError(err.get("message") or str(err))
    raise DeezerError("Deezer rate limit")


_VERSION_WORDS = r"clean|edit|edited|radio|explicit|censored|dirty|version|remaster(?:ed)?|mono|stereo"


def _norm_title(title: str) -> str:
    t = unicodedata.normalize("NFKD", title or "").encode("ascii", "ignore").decode().lower()
    t = re.sub(r"[\(\[][^\)\]]*(?:%s)[^\)\]]*[\)\]]" % _VERSION_WORDS, " ", t)
    t = re.sub(r"[\(\[]?\b(?:feat|ft|featuring|with)\b.*$", " ", t)
    t = re.sub(r"\s-\s.*(?:%s).*$" % _VERSION_WORDS, " ", t)
    return re.sub(r"[^a-z0-9]+", "", t)


def _norm_artist(name: str) -> str:
    n = unicodedata.normalize("NFKD", name or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "", n)


def _title_candidates(title: str) -> list[str]:
    """The title as tagged, plus each side of a " - " (e.g. 'PROMISE LAND - GLOCK')."""
    base = re.sub(r"[\(\[].*?[\)\]]", "", title or "").strip() or (title or "")
    out = [base]
    if " - " in base:
        parts = [p.strip() for p in base.split(" - ") if p.strip()]
        out += [parts[-1], parts[0]]
    seen, uniq = set(), []
    for t in out:
        if t and _norm_title(t) and _norm_title(t) not in seen:
            seen.add(_norm_title(t))
            uniq.append(t)
    return uniq


def find_explicit_version(title: str, artist: str, duration: float | None) -> dict | None:
    """Search Deezer for an explicit recording of the same song by the same artist."""
    first_artist = re.split(r"\s*;\s*|\s+/\s+|,\s*|\s+&\s+|\s+feat\.?\s+", artist or "")[0].strip()
    want_a = _norm_artist(first_artist)
    candidates = _title_candidates(title)
    if not candidates or not want_a:
        return None
    wanted = {_norm_title(t) for t in candidates}
    all_artists = _norm_artist(artist)

    def pick(items: list) -> dict | None:
        best = None
        for item in items:
            if not item.get("explicit_lyrics") or _norm_title(item.get("title", "")) not in wanted:
                continue
            a = _norm_artist((item.get("artist") or {}).get("name", ""))
            if not a or not (a in all_artists or want_a in a):
                continue
            gap = abs((item.get("duration") or 0) - duration) if duration else 0
            if best is None or gap < best[0]:
                best = (gap, item)
        return best[1] if best else None

    found = None
    for t in candidates:
        found = pick(_deezer_get("search", {"q": f'artist:"{first_artist}" track:"{t}"', "limit": 25}).get("data", []))
        if found:
            break
    if not found:
        for t in candidates[:2]:
            found = pick(_deezer_get("search", {"q": f"{first_artist} {t}", "limit": 25}).get("data", []))
            if found:
                break
    if not found:
        return None
    album = (found.get("album") or {}).get("title")
    return {"alt_id": found["id"], "alt_title": f"{found.get('title')}" + (f" — {album}" if album else "")}


def check_explicit(isrc: str | None, title: str, artist: str, duration: float | None) -> dict:
    """Classify one file. Statuses:
    explicit      this recording is explicit
    edited        Deezer marks this recording as the edited (clean) version
    clean_alt     not marked explicit, but an explicit version by the same artist exists
    clean         not explicit, and no explicit version was found
    not_found     ISRC unknown to Deezer
    no_isrc       file has no ISRC tag, so the recording cannot be identified
    """
    if not isrc:
        return {"status": "no_isrc"}
    data = _deezer_get(f"track/isrc:{isrc}")
    if not data or not data.get("id"):
        return {"status": "not_found"}
    code = data.get("explicit_content_lyrics")
    out = {"deezer_id": data["id"], "code": code}
    if code in (1, 4) or (code is None and data.get("explicit_lyrics")):
        out["status"] = "explicit"
        return out
    alt = find_explicit_version(title or data.get("title", ""), artist or (data.get("artist") or {}).get("name", ""),
                                duration)
    if code == 3:
        out["status"] = "edited"
    else:
        out["status"] = "clean_alt" if alt else "clean"
    if alt:
        out.update(alt)
    return out


class ExplicitJob:
    """One background worker, paced well under Deezer's 50 requests / 5 s."""

    def __init__(self, library: Library) -> None:
        self.library = library
        self._lock = threading.Lock()
        self._pending: deque = deque()
        self._queued: set = set()
        self._results: list = []
        self._seq = 0
        self._done = self._total = self._errors = 0
        self._current: str | None = None
        self._thread: threading.Thread | None = None
        self._last_error: str | None = None

    def enqueue(self, abspaths: list[str]) -> int:
        with self._lock:
            if not self._busy():
                self._done = self._total = self._errors = 0
                self._last_error = None
            added = 0
            for p in abspaths:
                if p not in self._queued:
                    self._queued.add(p)
                    self._pending.append(p)
                    added += 1
            self._total += added
            if added and (self._thread is None or not self._thread.is_alive()):
                self._thread = threading.Thread(target=self._work, name="explicit-check", daemon=True)
                self._thread.start()
            return added

    def cancel(self) -> None:
        with self._lock:
            self._total -= len(self._pending)
            self._queued.difference_update(self._pending)
            self._pending.clear()

    def _busy(self) -> bool:
        return bool(self._pending) or self._current is not None

    def _work(self) -> None:
        while True:
            with self._lock:
                if not self._pending:
                    self._current = None
                    return
                path = self._pending.popleft()
                self._current = path
            row = self.library.get(path)
            result, error = None, None
            if row is not None:
                started = time.monotonic()
                try:
                    result = check_explicit(row["isrc"], row["title"] or "", row["artist"] or "", row["duration"])
                    self.library.store_explicit(path, result)
                except Exception as exc:  # network trouble: leave unchecked, report it
                    error = str(exc)[:200]
                # ~2 requests per song; stay around 6 requests/second.
                time.sleep(max(0.0, 0.35 - (time.monotonic() - started)))
            with self._lock:
                self._queued.discard(path)
                self._done += 1
                if error:
                    self._errors += 1
                    self._last_error = error
                self._seq += 1
                self._results.append((self._seq, path, result, error))
                if len(self._results) > 5000:
                    self._results = self._results[-2500:]

    def status(self, since: int, music_dir: str) -> dict:
        prefix = music_dir.rstrip(os.sep) + os.sep
        with self._lock:
            return {
                "running": self._busy(),
                "done": self._done,
                "total": self._total,
                "errors": self._errors,
                "last_error": self._last_error,
                "seq": self._seq,
                "results": [
                    {
                        "path": os.path.relpath(p, music_dir).replace(os.sep, "/"),
                        "explicit": (r or {}).get("status"),
                        "deezer_id": (r or {}).get("deezer_id"),
                        "explicit_alt_id": (r or {}).get("alt_id"),
                        "explicit_alt_title": (r or {}).get("alt_title"),
                        "error": e,
                    }
                    for seq, p, r, e in self._results
                    if seq > since and p.startswith(prefix)
                ],
            }
