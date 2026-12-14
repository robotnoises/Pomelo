# Pomelo

Pomelo is a macOS desktop music player and organizer for downloaded music. It keeps a clean library at `~/Music/Pomelo`, edits embedded metadata, supports reusable tags, and imports audio from local files or URLs.

## Current features

- Three-pane desktop library with search, artist/tag filters, and a track inspector
- Local playback controls and keyboard play/pause (`Space`)
- Metadata editing for title, artist, album artist, album, and track number
- App-level tags and an `Unsorted Tracks` intake folder for incomplete metadata
- Automatic file organization: `<Album Artist>/<Album>/<01 - Title>.<ext>`
- Local MP3, M4A, FLAC, WAV, OGG, and AAC imports
- YouTube/URL audio import through a private, app-managed `yt-dlp` and FFmpeg runtime
- Embedded cover extraction and album-level cover replacement using normalized 500×500 JPEG artwork
- Finder integration and a SQLite library index

## Requirements

- macOS 11+
- Node.js 20+
- Rust 1.86+

No Homebrew packages are required. On the first URL import, Pomelo downloads architecture-appropriate media tools into `~/Library/Application Support/Pomelo/bin`. Release downloads are fetched over HTTPS from GitHub and verified against the SHA-256 digest published by the release API.

## Run

```bash
npm install
npm run tauri:dev
```

The web-only UI preview can be opened with `npm run dev`. It uses sample tracks because filesystem and audio import features require Tauri.

The reusable shadcn-style component library and composed application screens are available in Storybook:

```bash
npm run storybook
```

Component primitives live in `src/components/ui`, with stories colocated alongside them. Full application and pane stories live in `src/stories/Pomelo.stories.tsx`.

## Verify

```bash
npm run build
npm run build-storybook
cd src-tauri && cargo check
```

## Versioning and releases

Pomelo uses conventional commit subjects and Git tags as its release history. Run the **Build release** workflow from GitHub Actions to calculate a version, build the macOS app, create a `vX.Y.Z` tag, and publish the DMG in a GitHub release.

- `feat:` increments the minor version.
- `type!:` or a `BREAKING CHANGE:` footer increments the major version.
- Any other untagged commit increments the patch version.
- If no version tag exists yet, the first release uses the version declared in the repository (`0.2.0`).

`npm run tauri:build` uses the same calculation for local application builds. It temporarily applies the calculated version to the npm, Cargo, and Tauri manifests, then restores the tracked files after the build. Use `npm run version:calculate` to inspect the next version without building.

## Library safety

Pomelo copies local imports into its own library. Metadata edits can rename and move the managed copy. URL downloads should only be used for audio you have permission to download.

## Managed media tools

- `yt-dlp` is downloaded from the official `yt-dlp/yt-dlp` GitHub release.
- FFmpeg is downloaded from the macOS builds published by `homebridge/ffmpeg-for-homebridge`.
- Both downloads are SHA-256 verified before installation.
- The tools are private to Pomelo and do not modify your shell or system PATH.
- Deleting `~/Library/Application Support/Pomelo/bin` removes them; Pomelo will reinstall them when needed.
