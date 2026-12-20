# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The owner of a personal MP3 collection, sitting at a laptop, curating that library and its playlists so the same music and lists are usable on their Android phone.

## Product Purpose

Music Manager is a local library and playlist editor for a personal MP3 collection. It exists so the owner can search, select, and shape playlists on the laptop and have those playlists arrive on the phone without re-building them there.

Success is a current, playable set of playlists on both machines, plus being able to listen to tracks in the browser while curating. Playback in the browser supports that editing job; it does not replace the phone’s own player.

## Positioning

The product’s mechanism is dual-device XSPF written for Syncthing. Each save produces a laptop playlist with paths relative to the music folder and a phone playlist with absolute Android paths, using versioned filenames so the previous revision is deleted and the removal syncs. A generic playlist app that only writes one local list cannot truthfully claim that contract.

## Operating Context

The owner runs a local Flask app (default `http://127.0.0.1:5000`; `--host 0.0.0.0` to expose it, `--debug` for auto-reload) against a chosen music directory (default `~/Music`). That directory is the shared Syncthing folder: MP3s and XSPF playlists live there together. The laptop UI is the editor; Syncthing is the transport; the phone consumes the phone-path XSPF copies in whatever player is already on the device.

## Capabilities and Constraints

Confirmed today:

- Browse all MP3s in the chosen directory; search the current view; select by click or drag; select or clear all visible rows.
- Create playlists, add selected tracks to new or existing playlists, remove tracks from a playlist, reorder by drag, shuffle a playlist.
- On save, write both laptop and phone XSPF copies. Laptop locations are relative to the music directory; phone locations are absolute under a configurable phone base (default `/storage/emulated/0/Music`).
- Playlist files are versioned as `{name}.{laptop|phone}.{NNNN}.xspf`. Saving writes the next revision and deletes the previous file (including legacy `{name}.{device}.xspf`) so Syncthing propagates removal.
- Missing tracks are pruned from a playlist when it is loaded.
- The music directory can be changed at runtime.
- Selected MP3s can be permanently deleted from disk, with an explicit confirm step.
- Tags (title, artist, album, album artist, genre, year, track, disc) and embedded covers are indexed into a cache at `~/.cache/music_manager/` (outside the Syncthing folder). Browse by Songs, Artists, Albums, Genres; sort by any metadata column or loudness; search across tags.
- Tags can be edited for one or many songs (bulk edits only change fields that are filled in).
- Volume leveling: ffmpeg measures EBU R128 integrated loudness and true peak per song (cached). In-browser playback applies gain toward a target (Loud −11 / Normal −14 / Quiet −19 LUFS) with clipping protection. For the phone, the owner can explicitly write ReplayGain 2.0 track tags (−18 LUFS reference) into the MP3s; audio data is never re-encoded.
- Explicit check: on request, each song's ISRC (plus artist/title for non-explicit ones) is looked up on Deezer's public API to label it explicit, a clean edit, or clean while an explicit version exists, with a link to that explicit version. Results are cached; only those three fields leave the laptop.

Confirmed as product job:

- Play tracks in the browser while managing the library and playlists.
- An independent listen queue, separate from playlists. Playlists remain the Syncthing artifacts; the queue is for listening.
- Queue grammar modeled on Spotify / YouTube Music: Play now, Play next (insert after the current track), and Add to queue (append).
- After a track ends, autoplay picks another track at random. Previous walks a history of what already played, not the library order.
- The queue is session-only: it dies on refresh and is never written as XSPF.

Constraints that stay:

- Local MP3 files only; not other formats, not a streaming catalog.
- Single-user local Flask app; not a hosted or multi-user service.
- The music folder on disk is the source of truth.
- UI is styled with Tailwind CSS only — no new hand-written stylesheets as the design system.

## Brand Commitments

The product is named Music Manager. Playback interaction and visual craft sit alongside Spotify and YouTube Music: queue, play next, history, autoplay, and the category-standard player chrome (left library, dense track list, independent up-next, persistent now-playing bar), executed at full craft without irony.

## Evidence on Hand

Real content is the owner’s own MP3s and playlists in the configured music directory. The repository has no sample catalog, artist list, testimonials, or marketing assets. Future work must not invent a library, reviews, or social proof.

## Product Principles

1. The laptop is the editor; the phone is a destination for the same library and playlists.
2. Dual versioned XSPF is the contract with Syncthing, not an implementation detail to paper over.
3. Destructive file deletion stays explicit and confirmed.
4. In-browser playback exists to make curation faster, not to become a streaming product.
5. Stay local and single-user; the music folder remains the source of truth.
