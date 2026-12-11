use crate::{db::Track, library, runtime};
use rusqlite::Connection;
use std::{fs, path::{Path, PathBuf}, process::Command};

pub fn from_url(conn: &Connection, raw_url: &str) -> Result<Vec<Track>, String> {
    let parsed = url::Url::parse(raw_url).map_err(|_| "Enter a valid http(s) URL")?;
    if !matches!(parsed.scheme(), "http" | "https") { return Err("Only http(s) URLs are supported".into()); }
    let tools = runtime::ensure_media_tools()?;
    let temp = tempfile::tempdir().map_err(|e| e.to_string())?;
    let output = temp.path().join("%(title).150B.%(ext)s");
    let result = Command::new(&tools.yt_dlp)
        .args(["--no-playlist", "--extract-audio", "--audio-format", "mp3", "--audio-quality", "0", "--embed-metadata", "--embed-thumbnail", "--convert-thumbnails", "jpg", "--ffmpeg-location"])
        .arg(&tools.ffmpeg)
        .arg("--output")
        .arg(output)
        .arg(raw_url)
        .output().map_err(|e| e.to_string())?;
    if !result.status.success() { return Err(String::from_utf8_lossy(&result.stderr).trim().to_string()); }
    let destination = library::library_root()?.join("Unsorted Downloads").join("Unsorted Downloads");
    fs::create_dir_all(&destination).map_err(|e| e.to_string())?;
    for entry in fs::read_dir(temp.path()).map_err(|e| e.to_string())?.filter_map(Result::ok) {
        let source = entry.path();
        if source.extension().and_then(|v| v.to_str()).is_some_and(|ext| ext.eq_ignore_ascii_case("mp3")) {
            let target = unique_path(&destination.join(source.file_name().unwrap_or_default()));
            fs::rename(source, target).map_err(|e| e.to_string())?;
        }
    }
    library::scan(conn)
}

fn unique_path(path: &Path) -> PathBuf { if !path.exists() { return path.into(); } let parent = path.parent().unwrap_or(Path::new(".")); let stem = path.file_stem().and_then(|v| v.to_str()).unwrap_or("download"); for n in 2..1000 { let candidate = parent.join(format!("{} {}.mp3", stem, n)); if !candidate.exists() { return candidate; } } path.into() }
