# JukeJamz implementation notes

- Product name: **JukeJamz**.
- Managed library root: `~/Music/JukeJamz`.
- Stack: Tauri v2, Rust, React, TypeScript, Tailwind/PostCSS, SQLite.
- Keep the track inspector read-only until the user explicitly chooses Edit Info.
- Preserve the three-pane layout and bottom transport.
- Album Artist is required because the Shanling M0 Pura groups albums by it.
- Canonical managed path: `<Album Artist>/<Album>/<01 - Title>.<ext>`.
- URL ingestion uses app-managed `yt-dlp` and FFmpeg executables in `~/Library/Application Support/JukeJamz/bin`.
- Download only from the configured GitHub release APIs and verify each published SHA-256 digest before installation.
- Only download media the user has permission to use.
- Before finishing changes, run `npm run build` and `cargo check` in `src-tauri`.
