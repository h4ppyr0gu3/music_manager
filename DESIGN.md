---
name: Music Manager
description: Near-black streaming-player chrome for a local MP3 library editor with an independent session queue.
colors:
  ink: "#121110"
  ink-raised: "#1a1918"
  ink-panel: "#252321"
  ink-hover: "#2e2c2a"
  ink-border: "#3a3735"
  chrome-edge: "#57534f"
  mist: "#eeeeee"
  mist-soft: "#b5aea4"
  mist-mute: "#7d776f"
  signal: "#c9d05c"
  signal-deep: "#8f9636"
  signal-danger: "#f43753"
  signal-warn: "#ffc24b"
  signal-cool: "#73cef4"
typography:
  display:
    fontFamily: "Manrope, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 800
    lineHeight: 1.25
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Manrope, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 800
    lineHeight: 1.25
    letterSpacing: "-0.025em"
  body:
    fontFamily: "Manrope, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "normal"
  label:
    fontFamily: "Manrope, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "0.05em"
rounded:
  sm: "4px"
  md: "6px"
  lg: "8px"
  xl: "12px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
components:
  button-primary:
    backgroundColor: "{colors.signal}"
    textColor: "{colors.ink}"
    rounded: "{rounded.full}"
    padding: "0 14px"
    height: "36px"
    typography: "{typography.body}"
  button-primary-hover:
    backgroundColor: "{colors.signal}"
    textColor: "{colors.ink}"
    rounded: "{rounded.full}"
    padding: "0 14px"
    height: "36px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.mist}"
    rounded: "{rounded.full}"
    padding: "0 14px"
    height: "36px"
  button-danger:
    backgroundColor: "rgba(244, 55, 83, 0.1)"
    textColor: "{colors.signal-danger}"
    rounded: "{rounded.full}"
    padding: "0 14px"
    height: "36px"
  button-play-pause:
    backgroundColor: "{colors.mist}"
    textColor: "{colors.ink}"
    rounded: "{rounded.full}"
    size: "40px"
    height: "40px"
    width: "40px"
  search-pill:
    backgroundColor: "{colors.ink-panel}"
    textColor: "{colors.mist}"
    rounded: "{rounded.full}"
    padding: "0 16px 0 40px"
    height: "40px"
    typography: "{typography.body}"
  field:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.mist}"
    rounded: "{rounded.lg}"
    padding: "0 14px"
    height: "40px"
    typography: "{typography.body}"
  panel:
    backgroundColor: "{colors.ink-raised}"
    textColor: "{colors.mist}"
    rounded: "{rounded.lg}"
  player-bar:
    backgroundColor: "{colors.ink-panel}"
    textColor: "{colors.mist}"
    height: "auto"
  sidebar-item:
    backgroundColor: "transparent"
    textColor: "{colors.mist-soft}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
    typography: "{typography.body}"
  sidebar-item-active:
    backgroundColor: "{colors.ink-hover}"
    textColor: "{colors.mist}"
    rounded: "{rounded.md}"
    padding: "10px 12px"
  track-row:
    backgroundColor: "transparent"
    textColor: "{colors.mist}"
    rounded: "{rounded.md}"
    padding: "8px"
  track-row-selected:
    backgroundColor: "rgba(201, 208, 92, 0.15)"
    textColor: "{colors.mist}"
    rounded: "{rounded.md}"
  chip-signal:
    backgroundColor: "rgba(201, 208, 92, 0.15)"
    textColor: "{colors.signal}"
    rounded: "{rounded.full}"
    padding: "2px 8px"
  chip-muted:
    backgroundColor: "{colors.ink-panel}"
    textColor: "{colors.mist-soft}"
    rounded: "{rounded.full}"
    padding: "2px 8px"
  modal:
    backgroundColor: "{colors.ink-panel}"
    textColor: "{colors.mist}"
    rounded: "{rounded.xl}"
    padding: "20px"
    width: "28rem"
---

# Design System: Music Manager

## Overview

**Creative North Star: "The Streaming Library Chrome"**

Music Manager looks and behaves like a desktop streaming player—Spotify / YouTube Music craft—applied to a local MP3 library editor. The UI is a three-pane listen-and-curate shell: source rail, dense track table, independent Up Next, and a sticky bottom now-playing bar. Surfaces sit near black; type is white-to-mist Manrope; the only loud accent is signal green for play and primary commits.

Personality is dense, utilitarian, and category-fluent: pill actions, tight track rows, tabular numbers, and tonal panel stacking instead of decorative chrome. There is no crate, vinyl, or hi-fi metaphor. Album photography is absent; the live art tile becomes a signal-green gradient only while audio is playing.

**Key Characteristics:**
- Near-black tonal stack (`ink` → `ink-raised` → `ink-panel` → `ink-hover`)
- Single geometric sans (Manrope) across display, body, and labels
- Signal green reserved for play, selection glow, focus, and primary buttons
- Pill CTAs and pill search; softer radii on panels and rows
- Elevated sticky player bar as the primary transport surface
- Independent session queue panel, never merged with durable playlists

## Colors

Accents come from the owner's Tender terminal/Neovim colour scheme (jacoborus/tender, `base0E` lime `#c9d05c`, red `#f43753`, yellow `#ffc24b`, cyan `#73cef4`); neutrals are Spotify-dark, warmed slightly toward Tender's `#32302f` grey. View headers take a gradient from the album/artist cover's average colour, or a Tender hue hashed from the playlist/genre name.

A dark streaming palette: deep blacks for structure, soft mist for type hierarchy, and a single bright green for “now / do.”

### Primary
- **Signal Green** (`signal`): Play emphasis, primary buttons, seek accent, focus rings, playing track titles, selection wash, and the live art gradient. Use sparingly so transport and commit stay legible.
- **Signal Deep** (`signal-deep`): Darker green stop in the live art gradient; not a second brand accent for UI chrome.

### Secondary
- **Danger Rose** (`signal-danger`): Destructive actions only (delete / remove). Appears as tinted pill fill plus rose text and a soft rose inset edge.
- **Warn Amber** (`signal-warn`): Toast warning rings; not a general accent.

### Neutral
- **Ink** (`ink`): App canvas / body background; also empty art tile and inset field wells.
- **Ink Raised** (`ink-raised`): Primary content panels (source rail, track table, queue).
- **Ink Panel** (`ink-panel`): Player bar, modal surface, search field fill, muted chips.
- **Ink Hover** (`ink-hover`): Row / nav hover and active sidebar fill.
- **Ink Border** (`ink-border`): Hairline dividers and inset field rings.
- **Chrome Edge** (`chrome-edge`): Ghost-button inset stroke and scrollbar thumb.
- **Mist** (`mist`): Primary text and the solid play/pause control.
- **Mist Soft** (`mist-soft`): Secondary text and idle icon buttons.
- **Mist Mute** (`mist-mute`): Tertiary labels, placeholders, times, empty states.

### Named Rules
**The Signal Rarity Rule.** Signal green is for play state, primary commit, focus, and selection only—never as a decorative wash across panels.

**The Danger Is Rose Rule.** Destructive controls use danger rose pills; never restyle delete as signal green or ghost.

## Typography

**Display Font:** Manrope (with ui-sans-serif / system-ui fallbacks)
**Body Font:** Manrope (same stack)
**Label/Mono Font:** Manrope with tabular nums (`tnum`) for indexes and timecodes

**Character:** One geometric sans at streaming density—extrabold for view titles, semibold/medium for rows, bold uppercase micro-labels for section rails.

### Hierarchy
- **Display** (800, 1.5rem / `text-2xl`, tight tracking): Center view title (“All Songs”, playlist name).
- **Title** (800, 1rem / `text-base`, tight tracking): Brand lockup in the source rail.
- **Body** (500–600, 0.875rem / `text-sm`): Track names, sidebar items, queue rows, modal copy.
- **Action** (600–700, 13px): Pill button labels.
- **Label** (700, 11px, uppercase, wider tracking): Section headers (Playlists, Up next, History, column headers).

### Named Rules
**The One Face Rule.** Manrope is the only typeface; do not introduce a second display or serif family.

**The Tabular Time Rule.** Indexes, durations, and seek times stay tabular-nums so dense rows align.

## Layout

Three durable columns inside an 8px padded shell (`gap-2` / `p-2`), sitting above a full-width sticky player bar:

1. **Source rail** — fixed ~15rem (`w-60`), library + playlists.
2. **Track table** — fluid center; sticky column header; dense selectable rows.
3. **Up Next** — fixed ~18rem (`w-72`); queue list + capped history.

Shell panels use `rounded-lg` and `ink-raised`. The player bar is a bottom grid on ≥640px (`sm`): meta | transport+seek | volume. Below 1024px the queue becomes an overlay drawer; below 720px the source rail does too, with a dark scrim.

**Density:** Track rows are `py-2` with a 4-column grid (`# / title / playlists / menu`). Action toolbars wrap; search is a flex-1 pill that can go full-width on small screens.

### Named Rules
**The Queue Independence Rule.** Up Next and History are a session listen surface—never visually merged with playlist editing.

**The Bar Is Primary Transport Rule.** Play/pause, prev/next, and seek live in the sticky bar; the library toolbar’s Play means “play selection now,” not a second transport metaphor.

## Elevation & Depth

Depth is mostly tonal: canvas ink under raised panels under the player panel. True shadows appear only for lift above that stack—the player bar, popovers/drawers, toasts, and the modal.

### Shadow Vocabulary
- **Bar lift** (`0 -8px 24px rgba(0, 0, 0, 0.45)`): Sticky now-playing bar upward cast.
- **Pop lift** (`0 16px 40px rgba(0, 0, 0, 0.55)`): Modal, context menu, mobile drawers, toasts.
- **Live art glow** (`0 0 0 1px rgba(30, 215, 96, 0.35), 0 10px 28px rgba(30, 215, 96, 0.18)`): Playing art tile only.

Scrims: modal `rgba(0,0,0,0.70)`; mobile nav `rgba(0,0,0,0.55)`.

### Named Rules
**The Tonal First Rule.** Default separation is surface step, not drop shadow. Shadows are for floating chrome (bar, modal, menu, drawer).

## Shapes

Form language is streaming-soft: full pills for actions and search; 8px panels; 6px interactive rows; 12px modal/toast; 4px art tile.

- **Pills** (`rounded-full`): Primary / ghost / danger buttons, search field, chips, seek/volume tracks, play/pause.
- **Panels** (`rounded-lg` / 8px): Source rail, main, queue, fields, menus.
- **Rows** (`rounded-md` / 6px): Sidebar items, track rows, queue rows.
- **Overlays** (`rounded-xl` / 12px): Modal card and toasts.
- **Art tile** (`rounded` / 4px): Now-playing artwork square—squarer than action pills.

Inset “ghost” strokes (1px via box-shadow) define ghost buttons and fields instead of heavy borders.

### Named Rules
**The Pill Action Rule.** Commit and filter actions are capsules; content panels stay gently squared.

## Components

### Buttons
- **Shape:** Full pill (36px tall, 14px horizontal padding, 13px type).
- **Primary:** Signal fill, ink text, bold; hover brightens; active scales to 0.97; disabled at 40% opacity.
- **Ghost:** Transparent with chrome-edge inset ring; hover raises to ink-hover and softens the ring.
- **Danger:** Rose text on 10% rose fill with rose inset ring; hover deepens the wash.
- **Icon round:** Soft mist icon buttons (settings, drawers) use circular hit targets with mist-soft → mist on hover.

### Play / Pause
- **Style:** Solid mist circle (40px) with ink glyph; hover scales to 1.05; active to 0.95. Sibling prev/next stay ghost icon rounds in mist-soft.

### Search
- **Style:** Pill on ink-panel, leading mute icon, mist text, mute placeholder; focus ring becomes signal.

### Fields
- **Style:** 40px, 8px radius, ink well, inset ink-border; focus swaps inset ring to signal.

### Chips
- **Signal chip:** Soft signal wash + signal text for “in this playlist” / active membership.
- **Muted chip:** Ink-panel + mist-soft with ink-border ring for other playlist tags.

### Panels / Containers
- **Corner Style:** 8px panels; no card shadows at rest.
- **Background:** ink-raised for columns; ink-panel for bar and modal.
- **Border:** Dividers at ink-border ~60–80% opacity; no ornamental frames.

### Navigation
- **Source items:** 6px radius rows; inactive mist-soft medium; active ink-hover + mist (All Songs uses semibold mist by default when active).
- **Section labels:** 11px bold uppercase mist-mute (“Playlists”).
- **Queue header:** “Up next” as small bold uppercase mist; Clear as mist-soft text control.

### Track Row
- **Style:** Dense 4-column grid, 6px radius, hover ink-hover.
- **Playing:** Title and index go signal; index may become a pulsing signal dot.
- **Selected:** Signal wash at 10%.
- **Overflow menu:** Appears on row hover (fine pointers); panel is ink-panel + pop shadow.

### Now Playing Bar
- **Style:** ink-panel, top hairline, bar shadow; art 48–56px; title semibold sm; meta mist-soft xs.
- **Live art:** When playing, replace mute glyph tile with the signal→deep→forest gradient (`.now-art-live`); idle returns to ink + mute note icon.
- **Seek:** 4px rounded track in ink-border, signal accent, white 12px thumb.

### Modal & Toast
- **Modal:** Centered ink-panel, 12px radius, pop shadow, ink-border ring, Cancel ghost + Save primary.
- **Toast:** Floating ink-raised/95, 12px radius, pop shadow, typed ring (border / warn / danger).

### Named Rules
**The Own Art Rule.** Artwork is only the cover embedded in the owner's MP3s (served as cached thumbnails), never stock photography; tracks without a cover show a mute note tile.

**The Loudness Colour Rule.** Loudness meters use yellow for louder than target, cyan for quieter, soft mist for in range. Green stays reserved for play, primary commit, focus and the leveling target marker.

## Do's and Don'ts

### Do:
- **Do** keep the three-pane + sticky bar chrome as the default desktop composition.
- **Do** reserve signal green for play, primary commit, focus, and selection feedback.
- **Do** use pill buttons and pill search; keep panels at 8px and rows at 6px.
- **Do** treat Up Next as session-only UI, visually separate from playlists.
- **Do** elevate the player bar with `shadow-bar` and keep transport centered in it.

### Don't:
- **Don't** use any imagery other than the covers embedded in the owner's files.
- **Don't** restyle the product as a stereo receiver, crate digger, or vinyl shelf.
- **Don't** use signal green for delete/remove—those stay danger rose.
- **Don't** add a second typeface or purple/glow marketing gradients.
- **Don't** flatten the player into the track table or merge queue rows into playlist rows.
