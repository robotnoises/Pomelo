# Pomelo implementation notes

- Product name: **Pomelo**.
- Managed library root: `~/Music/Pomelo`.
- Stack: Tauri v2, Rust, React, TypeScript, Tailwind/PostCSS, shadcn-style UI primitives, Storybook, SQLite.
- In TypeScript and React code, use a single blank line to separate distinct logical blocks, including setup from effects, one callback or function from the next, guard clauses from subsequent work, and completed control-flow blocks from following statements.
- Keep uninterrupted groups of related imports or similar declarations together without blank lines.
- Compact functions may keep a variable declaration directly beside its return when those two lines form the entire implementation.
- Do not use multiple consecutive blank lines.
- Build only the dark application theme unless the product direction changes explicitly.
- Reusable primitives belong in `src/components/ui`; every new primitive or composed screen should receive Storybook coverage.
- Keep the track inspector read-only until the user explicitly chooses Edit Info.
- Preserve the three-pane layout and bottom transport.
- Album Artist is required because the Shanling M0 Pura groups albums by it.
- Canonical managed path: `<Album Artist>/<Album>/<01 - Title>.<ext>`.
- URL ingestion uses app-managed `yt-dlp` and FFmpeg executables in `~/Library/Application Support/Pomelo/bin`.
- Download only from the configured GitHub release APIs and verify each published SHA-256 digest before installation.
- Only download media the user has permission to use.
- Before finishing changes, run `npm run build`, `npm run build-storybook`, and `cargo check` in `src-tauri`.
