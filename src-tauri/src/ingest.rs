use crate::{library, runtime};
use serde::Serialize;
use serde_json::Value;
use std::{
    fs::{self, OpenOptions},
    io::Write,
    path::PathBuf,
    process::Command,
    time::{SystemTime, UNIX_EPOCH},
};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UrlInspection {
    pub kind: String,
    pub title: Option<String>,
    pub entry_count: Option<usize>,
    pub can_download_single: bool,
}

pub fn inspect_url(raw_url: &str) -> Result<UrlInspection, String> {
    let parsed = validate_url(raw_url)?;
    let tools = runtime::ensure_media_tools()?;
    let result = Command::new(&tools.yt_dlp)
        .args([
            "--flat-playlist",
            "--dump-single-json",
            "--no-warnings",
            "--skip-download",
        ])
        .arg(raw_url)
        .output()
        .map_err(|error| error.to_string())?;

    if !result.status.success() {
        let detail = String::from_utf8_lossy(&result.stderr).trim().to_owned();
        append_log("URL inspection failed", raw_url, &detail);
        return Err(command_error(&result.stderr));
    }

    let metadata: Value = serde_json::from_slice(&result.stdout)
        .map_err(|error| format!("Could not read media information: {error}"))?;
    let entries = metadata.get("entries").and_then(Value::as_array);
    let is_playlist =
        metadata.get("_type").and_then(Value::as_str) == Some("playlist") || entries.is_some();
    let title = metadata
        .get("title")
        .and_then(Value::as_str)
        .map(str::to_owned);

    Ok(UrlInspection {
        kind: if is_playlist { "playlist" } else { "track" }.into(),
        title,
        entry_count: entries.map(|items| items.iter().filter(|item| !item.is_null()).count()),
        can_download_single: parsed
            .query_pairs()
            .any(|(key, value)| key == "v" && !value.trim().is_empty()),
    })
}

pub fn from_url(raw_url: &str, playlist: bool) -> Result<usize, String> {
    validate_url(raw_url)?;

    let tools = runtime::ensure_media_tools()?;
    let temp = tempfile::tempdir().map_err(|error| error.to_string())?;
    let output_template = if playlist {
        "%(playlist_index)03d - %(title).150B [%(id)s].%(ext)s"
    } else {
        "%(title).150B [%(id)s].%(ext)s"
    };
    let output = temp.path().join(output_template);
    let mut command = Command::new(&tools.yt_dlp);

    command.args([
        if playlist {
            "--yes-playlist"
        } else {
            "--no-playlist"
        },
        "--extract-audio",
        "--audio-format",
        "mp3",
        "--audio-quality",
        "0",
        "--embed-metadata",
        "--embed-thumbnail",
        "--convert-thumbnails",
        "jpg",
    ]);
    command.arg("--ffmpeg-location").arg(&tools.ffmpeg);

    if playlist {
        command.arg("--ignore-errors");
    }

    let result = command
        .arg("--output")
        .arg(output)
        .arg(raw_url)
        .output()
        .map_err(|error| error.to_string())?;
    let mut imported = 0;

    for entry in fs::read_dir(temp.path())
        .map_err(|error| error.to_string())?
        .filter_map(Result::ok)
    {
        let source = entry.path();
        let is_mp3 = source
            .extension()
            .and_then(|value| value.to_str())
            .is_some_and(|extension| extension.eq_ignore_ascii_case("mp3"));

        if is_mp3 {
            library::place_downloaded_file(&source).map_err(|error| {
                append_log("Downloaded file import failed", raw_url, &error);
                error
            })?;
            imported += 1;
        }
    }

    if imported == 0 {
        let detail = if result.status.success() {
            "yt-dlp finished without creating an MP3 file".to_string()
        } else {
            String::from_utf8_lossy(&result.stderr).trim().to_owned()
        };

        append_log("Media download failed", raw_url, &detail);

        if result.status.success() {
            return Err("No downloadable audio was found at this URL".into());
        }

        return Err(command_error(&result.stderr));
    }

    if !result.status.success() {
        let detail = String::from_utf8_lossy(&result.stderr).trim().to_owned();
        append_log("Playlist completed with skipped entries", raw_url, &detail);
    }

    Ok(imported)
}

pub fn log_path() -> Result<PathBuf, String> {
    let tools = runtime::tools_dir()?;
    let directory = tools
        .parent()
        .ok_or("Could not locate Pomelo support files")?;

    fs::create_dir_all(directory).map_err(|error| error.to_string())?;

    Ok(directory.join("ingest.log"))
}

fn validate_url(raw_url: &str) -> Result<url::Url, String> {
    let parsed = url::Url::parse(raw_url).map_err(|_| "Enter a valid http(s) URL")?;

    if !matches!(parsed.scheme(), "http" | "https") {
        return Err("Only http(s) URLs are supported".into());
    }

    Ok(parsed)
}

fn command_error(stderr: &[u8]) -> String {
    let message = String::from_utf8_lossy(stderr);
    let lines = message
        .lines()
        .filter(|line| !line.trim().is_empty())
        .collect::<Vec<_>>();
    let summary = lines
        .iter()
        .skip(lines.len().saturating_sub(8))
        .copied()
        .collect::<Vec<_>>()
        .join("\n");

    if summary.is_empty() {
        "The media download failed".into()
    } else {
        summary
    }
}

fn append_log(event: &str, raw_url: &str, detail: &str) {
    let Ok(path) = log_path() else {
        return;
    };
    let Ok(mut file) = OpenOptions::new().create(true).append(true).open(path) else {
        return;
    };
    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_secs())
        .unwrap_or_default();

    let _ = writeln!(file, "[{timestamp}] {event}\nURL: {raw_url}\n{detail}\n---");
}
