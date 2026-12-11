# KidsLibrary — Tauri v2 macOS Music Organizer & Player

## 1. Project Overview & Goal
**KidsLibrary** is a personal, non-commercial macOS desktop application built with **Tauri v2 (Rust + TypeScript/React + Tailwind CSS)**. It enables a parent to:
1. Ingest audio from URLs (YouTube, SoundCloud, Bandcamp via `yt-dlp` + `ffmpeg`) or local folders/files (iTunes `.m4a` purchases, Bandcamp `.flac`/`.mp3` downloads).
2. Automatically normalize metadata (ID3v2.3 / MP4 / FLAC tags) and resize cover art to **500×500 baseline JPEG** (plus writing a `cover.jpg` per album folder) for optimal display on **Shanling M0 Pura / M0 Pro** portable players (1.54" 240×240 screen).
3. Maintain a single, clean folder tree on disk at `~/Music/KidsLibrary/<Album Artist>/<Album>/<01 - Title>.<ext>` so albums can be dragged-and-dropped directly in macOS Finder onto mounted USB players.
4. Browse, search, preview-play audio locally, and inspect/edit metadata in a refined 3-pane macOS desktop interface.

---

## 2. Target Hardware & OS Constraints
- **Host OS:** macOS (Apple Silicon / Intel MacBook).
- **Target Portable Player:** **Shanling M0 Pura** (MTouch OS).
  - Natively supports `MP3`, `M4A/AAC`, `FLAC`, `ALAC`, `WAV`, `OGG` (no forced transcoding needed for local `.m4a` or `.flac` files).
  - Always populate `Album Artist` alongside `Artist` so multi-artist soundtracks/compilations group under one album on MTouch OS.
  - Cover art MUST be resized to `500×500` baseline JPEG (embedded + `cover.jpg` inside each album folder).
- **Managed Media Runtime:**
  - Do not require Homebrew or global CLI installation. On first URL import, download architecture-appropriate `yt-dlp` and FFmpeg executables into `~/Library/Application Support/JukeJamz/bin`.
  - Fetch release metadata and binaries over HTTPS from the configured GitHub projects, verify the release-published SHA-256 digest, install atomically, and keep the tools outside the signed `.app` bundle so they can be updated independently.

---

## 3. UI & UX Specification (Critical Design Rules)
- **Aesthetic:** Refined, tactile macOS desktop utility with subtle vertical satin gradients, hairline top highlights, soft depth shadows, and a glossy cover-art bezel. Avoid heavy 1990s skeuomorphism or overly flat wireframes. Support macOS Light and Dark modes.
- **3-Pane Layout + Bottom Transport Bar:**
  1. **Top Toolbar:** App title, `~/Music/KidsLibrary` path badge, instant search input (`title`, `artist`, `album`, `albumArtist`), primary `+ Add Music` button, and `Reveal in Finder` button (`open -R`).
  2. **Left Sidebar:** Quick filters (`All Tracks`, `Needs Review` with amber count badge, `Recent Imports`), dynamic `Album Artists` filter list, and an M0 Pura readiness status card.
  3. **Center Track Table:** Sortable columns (`#`, `Title`, `Artist`, `Album`, `Format`, `Time`). Displays inline `Needs Review` pill badges on unorganized tracks and animated equalizer bars on the currently playing row. Double-click plays immediately; Spacebar toggles Play/Pause when no input is focused.
  4. **Right Track Inspector (Read-Only by Default):**
     - **Default View Mode:** Displays cover art, title, artist, album, album artist, track number, audio format, duration, and canonical disk path as **clean read-only typography** (NO `<input>` boxes). Includes `Edit Info` and `Reveal in Finder` buttons.
     - **Explicit Edit Mode:** Clicking `Edit Info` swaps the inspector into form inputs (`Title`, `Artist`, `Album Artist`, `Track #`, `Album`, `Needs Review` checkbox, cover art picker/replacer) with a live disk-path preview, `Cancel`, and `Save & Move`.
  5. **Bottom Transport Bar:** Now-playing thumbnail + title/artist, Previous / Play-Pause / Next buttons, scrubbable progress bar with elapsed/total time, and volume slider.

---

## 4. Directory Structure
```text
kids-library/
├── AGENTS.md                       # This specification
├── package.json
├── tailwind.config.js
├── src/
│   ├── main.tsx
│   ├── App.tsx                     # Top-level state, keyboard shortcuts, layout shell
│   ├── types.ts                    # Shared TypeScript interfaces matching Rust structs
│   ├── components/
│   │   ├── Toolbar.tsx             # Search, Add Music modal trigger, Reveal in Finder
│   │   ├── Sidebar.tsx             # Library filters + dynamic Album Artists list
│   │   ├── TrackTable.tsx          # Sortable track table + active equalizer indicator
│   │   ├── TrackInspector.tsx      # Read-only view by default + explicit Edit Info form
│   │   ├── TransportBar.tsx        # HTML5 <audio> controller via convertFileSrc()
│   │   └── AddMusicModal.tsx       # Paste URL (yt-dlp) or import local files/folders
└── src-tauri/
    ├── Cargo.toml
    ├── tauri.conf.json             # Enable assetProtocol for $HOME/Music/KidsLibrary/**
    └── src/
        ├── main.rs                 # AppState setup & Tauri command registration
        ├── db.rs                   # SQLite initialization & Track model
        ├── library.rs              # lofty tag writing, 500x500 cover resize, atomic file moves
        ├── ingest.rs               # yt-dlp URL download + local folder batch import
        └── commands.rs             # #[tauri::command] IPC handlers
```

---

## 5. Backend Architecture & Rust Crates

### `src-tauri/Cargo.toml` Dependencies
```toml
[dependencies]
tauri = { version = "2", features = ["protocol-asset"] }
tauri-plugin-shell = "2"
tauri-plugin-dialog = "2"
serde = { version = "1", features = ["derive"] }
serde_json = "1"
tokio = { version = "1", features = ["full"] }
lofty = "0.21"
image = "0.25"
rusqlite = { version = "0.32", features = ["bundled"] }
dirs = "5"
```

### `src-tauri/tauri.conf.json` Asset Protocol Config
Ensure local audio playback works in WKWebView via `convertFileSrc`:
```json
{
  "app": {
    "security": {
      "csp": "default-src 'self'; media-src 'self' asset: http://asset.localhost; img-src 'self' data: asset: http://asset.localhost",
      "assetProtocol": {
        "enable": true,
        "scope": ["$HOME/Music/KidsLibrary/**"]
      }
    }
  }
}
```

### SQLite Schema (`src-tauri/src/db.rs`)
```sql
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS tracks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    file_path TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    artist TEXT NOT NULL,
    album_artist TEXT NOT NULL,
    album TEXT NOT NULL,
    track_num INTEGER,
    duration_secs INTEGER,
    format TEXT NOT NULL,
    needs_review INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_tracks_album_artist ON tracks(album_artist);
CREATE INDEX IF NOT EXISTS idx_tracks_album ON tracks(album);
CREATE INDEX IF NOT EXISTS idx_tracks_review ON tracks(needs_review);
```

### Core Backend Rules (`library.rs` & `ingest.rs`)
1. **Canonical Path Formatting:**
   - Root: `~/Music/KidsLibrary`
   - Path: `<root>/<sanitized_album_artist>/<sanitized_album>/<01 - sanitized_title>.<ext>` (omit `<01 - >` prefix if `track_num` is `None`).
   - Strip illegal path characters (`/ \ : * ? " < > |`) and trailing dots.
   - When `save_track_tags` moves a file, delete now-empty parent album/artist directories up to `~/Music/KidsLibrary`.
2. **Cover Art Normalization:**
   - Resize any embedded cover or downloaded thumbnail via `image::load_from_memory(bytes)?.thumbnail(500, 500)` and encode as `ImageFormat::Jpeg`.
   - Embed as `PictureType::CoverFront` using `lofty`, and write `<album_dir>/cover.jpg` if not already present.
3. **Messy Title Detection (`needs_review`):**
   - Flag `needs_review = true` on URL imports if `album` is empty/`"Unsorted Downloads"` or if `title` contains noisy YouTube markers (`official video`, `official audio`, `lyrics`, `lyric video`, `hd`, `4k`, `remastered`, `sped up`, `slowed`).
4. **Finder Integration:**
   - `reveal_in_finder(target_path)` executes `Command::new("open").arg("-R").arg(target_path)`.

---

## 6. Step-by-Step Implementation Checklist for Codex
Follow this sequence when generating and verifying the codebase:

- [ ] **Step 1 — Scaffold & Configure:** Initialize Tauri v2 + React + TypeScript + Tailwind CSS, configure `Cargo.toml` and `tauri.conf.json` (`assetProtocol` + `tauri-plugin-dialog`).
- [ ] **Step 2 — SQLite & Library Scanner (`db.rs`, `library.rs`):** Implement `init_db`, startup folder sync (`scan_library_folder` to index existing files in `~/Music/KidsLibrary`), `resize_cover_to_500_jpeg`, and `update_track_and_organize`.
- [ ] **Step 3 — Ingestion Pipeline (`ingest.rs`):** Implement `ingest_from_url` (spawning `yt-dlp` into a temp staging folder, normalizing tags/art, moving to `~/Music/KidsLibrary`) and `import_local_paths` (copying `.mp3`/`.m4a`/`.flac` files/folders into `~/Music/KidsLibrary` while preserving clean tags).
- [ ] **Step 4 — Tauri IPC Commands (`commands.rs`):** Expose `list_tracks`, `save_track_tags`, `ingest_url`, `import_local_files`, `reveal_in_finder`, `get_track_cover_data_url`, and `rescan_library`.
- [ ] **Step 5 — Frontend UI (`src/components/`):**
  - Build the 3-pane layout matching the satin macOS design.
  - Ensure `TrackInspector.tsx` renders **read-only metadata by default** and switches to inputs only when `Edit Info` is clicked.
  - Wire `TransportBar.tsx` to an HTML5 `<audio>` element using `convertFileSrc(track.file_path)` with Spacebar shortcut support.
- [ ] **Step 6 — Verify Build:** Run `cargo check` inside `src-tauri/` and `npm run build` in the root to confirm zero TypeScript or Rust compiler errors.