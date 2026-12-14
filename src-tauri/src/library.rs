use crate::db::{self, Track, TrackUpdate};
use base64::{engine::general_purpose::STANDARD, Engine as _};
use image::{codecs::jpeg::JpegEncoder, imageops::FilterType};
use lofty::{
    config::WriteOptions,
    picture::{MimeType, Picture, PictureType},
    prelude::*,
    probe::Probe,
    tag::{ItemKey, Tag},
};
use rusqlite::Connection;
use std::{
    fs,
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};
use walkdir::WalkDir;

const AUDIO_EXTENSIONS: &[&str] = &["mp3", "m4a", "flac", "wav", "ogg", "aac"];

pub fn library_root() -> Result<PathBuf, String> {
    let music = dirs::audio_dir()
        .or_else(|| dirs::home_dir().map(|home| home.join("Music")))
        .ok_or("Could not find your Music folder")?;
    let root = music.join("Pomelo");
    let legacy_root = music.join("JukeJamz");
    if !root.exists() && legacy_root.exists() {
        fs::rename(&legacy_root, &root).map_err(|error| {
            format!("Could not migrate the JukeJamz library to Pomelo: {error}")
        })?;
    }
    fs::create_dir_all(&root).map_err(|e| e.to_string())?;
    Ok(root)
}

pub fn scan(conn: &Connection) -> Result<Vec<Track>, String> {
    let root = library_root()?;
    if let Some(music) = root.parent() {
        db::migrate_path_prefix(conn, &music.join("JukeJamz"), &root)?;
    }
    migrate_legacy_unsorted(&root)?;
    for entry in WalkDir::new(&root)
        .into_iter()
        .filter_map(Result::ok)
        .filter(|entry| entry.file_type().is_file())
    {
        let path = entry.path();
        if is_audio(path) {
            let track = inspect(path)?;
            db::upsert(conn, &track)?;
            ensure_cover_jpg(path);
        }
    }
    db::remove_missing(conn)?;
    db::list(conn)
}

pub fn track_cover_data_url(conn: &Connection, track_id: i64) -> Result<Option<String>, String> {
    let track = db::by_id(conn, track_id)?;
    let path = PathBuf::from(&track.file_path);
    let organized_album = has_required_credits(&track.artist, &track.album_artist)
        && track.album != "Unsorted Tracks";
    let jpeg = if organized_album {
        path.parent()
            .and_then(|album_dir| fs::read(album_dir.join("cover.jpg")).ok())
            .or_else(|| embedded_cover_jpeg(&path))
    } else {
        embedded_cover_jpeg(&path)
    };
    Ok(jpeg.map(|bytes| jpeg_data_url(&bytes)))
}

pub fn inspect(path: &Path) -> Result<Track, String> {
    let extension = path
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or("audio")
        .to_lowercase();
    let stem = path
        .file_stem()
        .and_then(|value| value.to_str())
        .unwrap_or("Untitled");
    let is_unsorted = path
        .components()
        .any(|component| component.as_os_str() == "Unsorted Tracks");
    let mut title = stem
        .trim_start_matches(|c: char| c.is_ascii_digit() || c == ' ' || c == '-')
        .to_string();
    let mut artist = if is_unsorted {
        String::new()
    } else {
        "Unknown Artist".to_string()
    };
    let mut album_artist = if is_unsorted {
        String::new()
    } else {
        path.parent()
            .and_then(Path::parent)
            .and_then(Path::file_name)
            .and_then(|value| value.to_str())
            .unwrap_or("Unknown Artist")
            .to_string()
    };
    let mut album = if is_unsorted {
        "Unsorted Tracks".to_string()
    } else {
        path.parent()
            .and_then(Path::file_name)
            .and_then(|value| value.to_str())
            .unwrap_or("Unknown Album")
            .to_string()
    };
    let mut track_num = None;
    let mut duration_secs = 0;
    let mut bitrate_kbps = None;

    if let Ok(tagged) = Probe::open(path).and_then(|probe| probe.read()) {
        duration_secs = tagged.properties().duration().as_secs();
        bitrate_kbps = tagged
            .properties()
            .audio_bitrate()
            .filter(|bitrate| *bitrate > 0);
        if let Some(tag) = tagged.primary_tag().or_else(|| tagged.first_tag()) {
            title = tag
                .title()
                .map(|value| value.to_string())
                .filter(|value| !value.is_empty())
                .unwrap_or(title);
            artist = tag
                .artist()
                .map(|value| value.to_string())
                .filter(|value| !value.is_empty())
                .unwrap_or(artist);
            if !is_unsorted {
                album = tag
                    .album()
                    .map(|value| value.to_string())
                    .filter(|value| !value.is_empty())
                    .unwrap_or(album);
            }
            album_artist = tag
                .get_string(&ItemKey::AlbumArtist)
                .filter(|value| !value.is_empty())
                .unwrap_or(&album_artist)
                .to_string();
            track_num = tag.track();
        }
    }
    let updated_at = fs::metadata(path)
        .ok()
        .and_then(|meta| meta.modified().ok())
        .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
        .map(|duration| duration.as_secs() as i64)
        .unwrap_or_else(now);
    Ok(Track {
        id: 0,
        file_path: path.to_string_lossy().into_owned(),
        title,
        artist,
        album_artist,
        album,
        track_num,
        duration_secs,
        format: bitrate_kbps
            .map(|bitrate| format!("{} {bitrate}k", extension.to_uppercase()))
            .unwrap_or_else(|| extension.to_uppercase()),
        tags: vec![],
        imported_at: updated_at,
        updated_at,
        cover_data_url: None,
    })
}

pub fn planned_path(track: &Track, update: &TrackUpdate) -> Result<PathBuf, String> {
    let mut planned = track.clone();
    planned.title = update.title.clone();
    planned.artist = update.artist.clone();
    planned.album_artist = update.album_artist.clone();
    planned.album = update.album.clone();
    planned.track_num = update.track_num;
    let extension = Path::new(&track.file_path)
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or("mp3");
    if has_required_credits(&planned.artist, &planned.album_artist) {
        canonical_path(&planned, extension)
    } else {
        unsorted_path(&planned, extension)
    }
}

pub fn update_and_organize(conn: &Connection, update: TrackUpdate) -> Result<Track, String> {
    let mut track = db::by_id(conn, update.id)?;
    let old_path = PathBuf::from(&track.file_path);
    write_tags(&old_path, &update)?;
    track.title = update.title;
    track.artist = update.artist;
    track.album_artist = update.album_artist;
    track.album = update.album;
    track.track_num = update.track_num;
    track.tags = update.tags;
    let extension = old_path
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or("mp3");
    let new_path = if has_required_credits(&track.artist, &track.album_artist) {
        canonical_path(&track, extension)?
    } else {
        unsorted_path(&track, extension)?
    };
    if new_path != old_path {
        if let Some(parent) = new_path.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        if new_path.exists() {
            return Err(format!("A file already exists at {}", new_path.display()));
        }
        fs::rename(&old_path, &new_path).map_err(|e| e.to_string())?;
        cleanup_empty_parents(old_path.parent());
    }
    track.file_path = new_path.to_string_lossy().into_owned();
    track.updated_at = now();
    db::apply_update(conn, &track)?;
    ensure_cover_jpg(&new_path);
    db::by_id(conn, track.id)
}

pub fn delete_track(conn: &Connection, track_id: i64) -> Result<Vec<Track>, String> {
    let track = db::by_id(conn, track_id)?;
    let path = PathBuf::from(&track.file_path);
    let root = library_root()?
        .canonicalize()
        .map_err(|error| error.to_string())?;
    let managed_path = if path.exists() {
        path.canonicalize().map_err(|error| error.to_string())?
    } else {
        path
    };
    if !managed_path.starts_with(&root) {
        return Err("Refusing to delete a file outside the Pomelo library".into());
    }

    if managed_path.exists() {
        fs::remove_file(&managed_path)
            .map_err(|error| format!("Could not delete track: {error}"))?;
    }

    db::delete(conn, track_id)?;
    if let Some(album_dir) = managed_path.parent() {
        let has_audio = fs::read_dir(album_dir).ok().is_some_and(|entries| {
            entries
                .filter_map(Result::ok)
                .any(|entry| entry.path().is_file() && is_audio(&entry.path()))
        });
        if !has_audio {
            let _ = fs::remove_file(album_dir.join("cover.jpg"));
        }
        cleanup_empty_parents(Some(album_dir));
    }
    db::list(conn)
}

pub fn replace_album_cover(
    conn: &Connection,
    track_id: i64,
    image_path: String,
) -> Result<Vec<Track>, String> {
    let bytes = fs::read(&image_path)
        .map_err(|error| format!("Could not read artwork at {image_path}: {error}"))?;
    replace_album_cover_bytes(conn, track_id, &bytes)
}

pub fn replace_album_cover_bytes(
    conn: &Connection,
    track_id: i64,
    image_bytes: &[u8],
) -> Result<Vec<Track>, String> {
    let track = db::by_id(conn, track_id)?;
    let track_path = PathBuf::from(&track.file_path);
    let album_dir = track_path
        .parent()
        .ok_or("Track has no album folder")?
        .to_path_buf();
    let jpeg = normalize_cover_bytes(image_bytes)?;
    let organized_album = has_required_credits(&track.artist, &track.album_artist)
        && track.album != "Unsorted Tracks";

    let targets = if organized_album {
        fs::read_dir(&album_dir)
            .map_err(|error| error.to_string())?
            .filter_map(Result::ok)
            .map(|entry| entry.path())
            .filter(|path| path.is_file() && is_audio(path))
            .collect::<Vec<_>>()
    } else {
        vec![track_path]
    };

    if organized_album {
        fs::write(album_dir.join("cover.jpg"), &jpeg).map_err(|error| error.to_string())?;
    }

    let mut embed_errors = Vec::new();
    for target in targets {
        if let Err(error) = embed_cover(&target, &jpeg) {
            embed_errors.push(format!("{}: {error}", target.display()));
        }
    }

    if !organized_album && !embed_errors.is_empty() {
        return Err(format!(
            "Could not embed artwork: {}",
            embed_errors.join("; ")
        ));
    }

    db::list(conn)
}

pub fn import_files(conn: &Connection, paths: Vec<String>) -> Result<Vec<Track>, String> {
    for raw in paths {
        let source = PathBuf::from(raw);
        if source.is_file() && is_audio(&source) {
            place_imported_file(&source, false)?;
        }
    }
    scan(conn)
}

pub fn place_downloaded_file(source: &Path) -> Result<PathBuf, String> {
    place_imported_file(source, true)
}

fn place_imported_file(source: &Path, move_source: bool) -> Result<PathBuf, String> {
    let destination = if has_artist_and_album_artist(source) {
        let track = inspect(source)?;
        let extension = source
            .extension()
            .and_then(|value| value.to_str())
            .unwrap_or("mp3");
        unique_path(&canonical_path(&track, extension)?)
    } else {
        let folder = library_root()?
            .join("Unsorted Tracks")
            .join("Unsorted Tracks");
        fs::create_dir_all(&folder).map_err(|error| error.to_string())?;
        unique_path(&folder.join(source.file_name().ok_or("Invalid file name")?))
    };
    if let Some(parent) = destination.parent() {
        fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }
    if move_source {
        fs::rename(source, &destination).map_err(|error| error.to_string())?;
    } else {
        fs::copy(source, &destination).map_err(|error| error.to_string())?;
    }
    Ok(destination)
}

fn has_required_credits(artist: &str, album_artist: &str) -> bool {
    !artist.trim().is_empty() && !album_artist.trim().is_empty()
}

fn has_artist_and_album_artist(path: &Path) -> bool {
    let Ok(tagged) = Probe::open(path).and_then(|probe| probe.read()) else {
        return false;
    };
    let Some(tag) = tagged.primary_tag().or_else(|| tagged.first_tag()) else {
        return false;
    };
    let has_artist = tag.artist().is_some_and(|value| !value.trim().is_empty());
    let has_album_artist = tag
        .get_string(&ItemKey::AlbumArtist)
        .is_some_and(|value| !value.trim().is_empty());
    has_artist && has_album_artist
}

fn migrate_legacy_unsorted(root: &Path) -> Result<(), String> {
    let legacy = root.join("Unsorted Downloads");
    if !legacy.exists() {
        return Ok(());
    }
    let destination = root.join("Unsorted Tracks").join("Unsorted Tracks");
    fs::create_dir_all(&destination).map_err(|error| error.to_string())?;
    for entry in WalkDir::new(&legacy)
        .into_iter()
        .filter_map(Result::ok)
        .filter(|entry| entry.file_type().is_file())
    {
        if is_audio(entry.path()) {
            let target = unique_path(&destination.join(entry.file_name()));
            fs::rename(entry.path(), target).map_err(|error| error.to_string())?;
        }
    }
    fs::remove_dir_all(legacy).map_err(|error| error.to_string())?;
    Ok(())
}

fn write_tags(path: &Path, update: &TrackUpdate) -> Result<(), String> {
    let mut tagged = Probe::open(path)
        .and_then(|probe| probe.read())
        .map_err(|e| e.to_string())?;
    if tagged.primary_tag().is_none() {
        let tag_type = tagged.primary_tag_type();
        tagged.insert_tag(Tag::new(tag_type));
    }
    let tag = tagged
        .primary_tag_mut()
        .ok_or("This audio format does not support editable tags")?;
    tag.set_title(update.title.clone());
    tag.set_artist(update.artist.clone());
    tag.set_album(update.album.clone());
    if let Some(number) = update.track_num {
        tag.set_track(number);
    } else {
        tag.remove_key(&ItemKey::TrackNumber);
    }
    tag.insert_text(ItemKey::AlbumArtist, update.album_artist.clone());
    tag.save_to_path(path, WriteOptions::new())
        .map_err(|e| e.to_string())
}

fn unsorted_path(track: &Track, extension: &str) -> Result<PathBuf, String> {
    let prefix = track
        .track_num
        .map(|number| format!("{:02} - ", number))
        .unwrap_or_default();
    Ok(library_root()?
        .join("Unsorted Tracks")
        .join("Unsorted Tracks")
        .join(format!(
            "{}{}.{}",
            prefix,
            sanitize(&track.title, "Untitled"),
            extension.to_lowercase()
        )))
}

fn canonical_path(track: &Track, extension: &str) -> Result<PathBuf, String> {
    let prefix = track
        .track_num
        .map(|number| format!("{:02} - ", number))
        .unwrap_or_default();
    Ok(library_root()?
        .join(sanitize(&track.album_artist, "Unknown Artist"))
        .join(sanitize(&track.album, "Unknown Album"))
        .join(format!(
            "{}{}.{}",
            prefix,
            sanitize(&track.title, "Untitled"),
            extension.to_lowercase()
        )))
}

fn sanitize(value: &str, fallback: &str) -> String {
    let cleaned = value
        .chars()
        .map(|c| if "/\\:*?\"<>|".contains(c) { '-' } else { c })
        .collect::<String>()
        .trim()
        .trim_end_matches('.')
        .to_string();
    if cleaned.is_empty() {
        fallback.into()
    } else {
        cleaned
    }
}
fn is_audio(path: &Path) -> bool {
    path.extension()
        .and_then(|value| value.to_str())
        .map(|ext| AUDIO_EXTENSIONS.contains(&ext.to_lowercase().as_str()))
        .unwrap_or(false)
}
fn unique_path(path: &Path) -> PathBuf {
    if !path.exists() {
        return path.to_path_buf();
    }
    let parent = path.parent().unwrap_or(Path::new("."));
    let stem = path.file_stem().and_then(|v| v.to_str()).unwrap_or("track");
    let ext = path.extension().and_then(|v| v.to_str()).unwrap_or("mp3");
    for n in 2..1000 {
        let candidate = parent.join(format!("{} {}.{}", stem, n, ext));
        if !candidate.exists() {
            return candidate;
        }
    }
    path.to_path_buf()
}
fn cleanup_empty_parents(start: Option<&Path>) {
    let Ok(root) = library_root() else {
        return;
    };
    let mut current = start.map(Path::to_path_buf);
    while let Some(path) = current {
        if path == root || !path.starts_with(&root) {
            break;
        }
        if fs::read_dir(&path)
            .ok()
            .and_then(|mut entries| entries.next())
            .is_none()
        {
            let _ = fs::remove_dir(&path);
            current = path.parent().map(Path::to_path_buf);
        } else {
            break;
        }
    }
}
fn embedded_cover_jpeg(path: &Path) -> Option<Vec<u8>> {
    let tagged = Probe::open(path).and_then(|probe| probe.read()).ok()?;
    let tag = tagged.primary_tag().or_else(|| tagged.first_tag())?;
    let picture = tag
        .get_picture_type(PictureType::CoverFront)
        .or_else(|| tag.pictures().first())?;
    normalize_cover_bytes(picture.data()).ok()
}

fn normalize_cover_bytes(bytes: &[u8]) -> Result<Vec<u8>, String> {
    let image = image::load_from_memory(bytes)
        .map_err(|error| format!("Could not open artwork: {error}"))?;
    encode_cover_jpeg(image)
}

fn encode_cover_jpeg(image: image::DynamicImage) -> Result<Vec<u8>, String> {
    let resized = image.resize_to_fill(500, 500, FilterType::Lanczos3);
    let mut bytes = Vec::new();
    JpegEncoder::new_with_quality(&mut bytes, 90)
        .encode_image(&resized)
        .map_err(|error| error.to_string())?;
    Ok(bytes)
}

fn jpeg_data_url(bytes: &[u8]) -> String {
    format!("data:image/jpeg;base64,{}", STANDARD.encode(bytes))
}

fn embed_cover(path: &Path, jpeg: &[u8]) -> Result<(), String> {
    let mut tagged = Probe::open(path)
        .and_then(|probe| probe.read())
        .map_err(|error| error.to_string())?;
    if tagged.primary_tag().is_none() {
        let tag_type = tagged.primary_tag_type();
        tagged.insert_tag(Tag::new(tag_type));
    }
    let tag = tagged
        .primary_tag_mut()
        .ok_or("This audio format does not support embedded artwork")?;
    tag.remove_picture_type(PictureType::CoverFront);
    tag.push_picture(Picture::new_unchecked(
        PictureType::CoverFront,
        Some(MimeType::Jpeg),
        None,
        jpeg.to_vec(),
    ));
    tag.save_to_path(path, WriteOptions::new())
        .map_err(|error| error.to_string())
}

fn ensure_cover_jpg(path: &Path) {
    if path
        .components()
        .any(|component| component.as_os_str() == "Unsorted Tracks")
    {
        return;
    }
    let Some(album_dir) = path.parent() else {
        return;
    };
    let cover_path = album_dir.join("cover.jpg");
    if cover_path.exists() {
        return;
    }
    let Some(jpeg) = embedded_cover_jpeg(path) else {
        return;
    };
    let _ = fs::write(cover_path, jpeg);
}
fn now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|value| value.as_secs() as i64)
        .unwrap_or(0)
}
