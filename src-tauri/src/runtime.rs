use serde::Deserialize;
use std::{
    fs,
    os::unix::fs::PermissionsExt,
    path::{Path, PathBuf},
    process::Command,
};
use walkdir::WalkDir;

const YT_DLP_RELEASE_API: &str = "https://api.github.com/repos/yt-dlp/yt-dlp/releases/latest";
const FFMPEG_RELEASE_API: &str =
    "https://api.github.com/repos/homebridge/ffmpeg-for-homebridge/releases/latest";

#[derive(Debug, Clone)]
pub struct MediaTools {
    pub yt_dlp: PathBuf,
    pub ffmpeg: PathBuf,
}

#[derive(Debug, Deserialize)]
struct Release {
    tag_name: String,
    assets: Vec<Asset>,
}

#[derive(Debug, Deserialize)]
struct Asset {
    name: String,
    browser_download_url: String,
    digest: Option<String>,
}

pub fn ensure_media_tools() -> Result<MediaTools, String> {
    let directory = tools_dir()?;
    fs::create_dir_all(&directory).map_err(|error| error.to_string())?;
    let yt_dlp = directory.join("yt-dlp");
    let ffmpeg = directory.join("ffmpeg");

    if !is_working(&yt_dlp, "--version") {
        install_yt_dlp(&directory, &yt_dlp)?;
    }
    if !is_working(&ffmpeg, "-version") {
        install_ffmpeg(&directory, &ffmpeg)?;
    }

    Ok(MediaTools { yt_dlp, ffmpeg })
}

pub fn tools_dir() -> Result<PathBuf, String> {
    let application_support =
        dirs::data_dir().ok_or_else(|| "Could not locate Application Support".to_string())?;
    let directory = application_support.join("Pomelo");
    let legacy_directory = application_support.join("JukeJamz");
    if !directory.exists() && legacy_directory.exists() {
        fs::rename(&legacy_directory, &directory).map_err(|error| {
            format!("Could not migrate JukeJamz media tools to Pomelo: {error}")
        })?;
    }
    Ok(directory.join("bin"))
}

fn install_yt_dlp(directory: &Path, destination: &Path) -> Result<(), String> {
    let release = fetch_release(YT_DLP_RELEASE_API)?;
    let asset = release
        .assets
        .iter()
        .find(|asset| asset.name == "yt-dlp_macos")
        .ok_or("The latest yt-dlp release does not contain a macOS build")?;
    let temporary = directory.join("yt-dlp.download");
    download(asset, &temporary)?;
    make_executable(&temporary)?;
    verify_runs(&temporary, "--version", "yt-dlp")?;
    replace(&temporary, destination)?;
    write_version(directory, "yt-dlp.version", &release.tag_name)?;
    Ok(())
}

fn install_ffmpeg(directory: &Path, destination: &Path) -> Result<(), String> {
    let release = fetch_release(FFMPEG_RELEASE_API)?;
    let architecture = if cfg!(target_arch = "aarch64") {
        "arm64"
    } else {
        "x86_64"
    };
    let asset_name = format!("ffmpeg-darwin-{architecture}.tar.gz");
    let asset = release
        .assets
        .iter()
        .find(|asset| asset.name == asset_name)
        .ok_or_else(|| format!("The latest FFmpeg runtime does not contain {asset_name}"))?;
    let archive = directory.join("ffmpeg.download.tar.gz");
    let unpacked = directory.join("ffmpeg-unpacked");
    let _ = fs::remove_dir_all(&unpacked);
    fs::create_dir_all(&unpacked).map_err(|error| error.to_string())?;
    download(asset, &archive)?;
    let output = Command::new("/usr/bin/tar")
        .args(["-xzf"])
        .arg(&archive)
        .arg("-C")
        .arg(&unpacked)
        .output()
        .map_err(|error| error.to_string())?;
    if !output.status.success() {
        return Err(format!(
            "Could not unpack FFmpeg: {}",
            String::from_utf8_lossy(&output.stderr)
        ));
    }
    let binary = WalkDir::new(&unpacked)
        .into_iter()
        .filter_map(Result::ok)
        .find(|entry| entry.file_type().is_file() && entry.file_name() == "ffmpeg")
        .map(|entry| entry.into_path())
        .ok_or("The FFmpeg archive did not contain an ffmpeg executable")?;
    make_executable(&binary)?;
    verify_runs(&binary, "-version", "FFmpeg")?;
    let staged = directory.join("ffmpeg.staged");
    fs::copy(&binary, &staged).map_err(|error| error.to_string())?;
    make_executable(&staged)?;
    replace(&staged, destination)?;
    let _ = fs::remove_file(archive);
    let _ = fs::remove_dir_all(unpacked);
    write_version(directory, "ffmpeg.version", &release.tag_name)?;
    Ok(())
}

fn fetch_release(url: &str) -> Result<Release, String> {
    let output = Command::new("/usr/bin/curl")
        .args([
            "--fail",
            "--silent",
            "--show-error",
            "--location",
            "--connect-timeout",
            "15",
            "--max-time",
            "60",
            "--header",
            "Accept: application/vnd.github+json",
            "--user-agent",
            "Pomelo",
        ])
        .arg(url)
        .output()
        .map_err(|error| error.to_string())?;
    if !output.status.success() {
        return Err(format!(
            "Could not check media tools: {}",
            String::from_utf8_lossy(&output.stderr).trim()
        ));
    }
    serde_json::from_slice(&output.stdout)
        .map_err(|error| format!("Invalid release information: {error}"))
}

fn download(asset: &Asset, destination: &Path) -> Result<(), String> {
    let _ = fs::remove_file(destination);
    let output = Command::new("/usr/bin/curl")
        .args([
            "--fail",
            "--show-error",
            "--location",
            "--connect-timeout",
            "20",
            "--retry",
            "2",
            "--output",
        ])
        .arg(destination)
        .arg(&asset.browser_download_url)
        .output()
        .map_err(|error| error.to_string())?;
    if !output.status.success() {
        let _ = fs::remove_file(destination);
        return Err(format!(
            "Could not download {}: {}",
            asset.name,
            String::from_utf8_lossy(&output.stderr).trim()
        ));
    }
    verify_digest(destination, asset.digest.as_deref())
}

fn verify_digest(path: &Path, digest: Option<&str>) -> Result<(), String> {
    let expected = digest
        .and_then(|value| value.strip_prefix("sha256:"))
        .ok_or("The release did not provide a SHA-256 checksum")?;
    let output = Command::new("/usr/bin/shasum")
        .args(["-a", "256"])
        .arg(path)
        .output()
        .map_err(|error| error.to_string())?;
    let actual = String::from_utf8_lossy(&output.stdout)
        .split_whitespace()
        .next()
        .unwrap_or("")
        .to_string();
    if !output.status.success() || actual != expected {
        let _ = fs::remove_file(path);
        return Err("Media tool checksum verification failed".into());
    }
    Ok(())
}

fn verify_runs(path: &Path, argument: &str, label: &str) -> Result<(), String> {
    let output = Command::new(path)
        .arg(argument)
        .output()
        .map_err(|error| format!("Could not start {label}: {error}"))?;
    if output.status.success() {
        Ok(())
    } else {
        Err(format!(
            "The downloaded {label} runtime could not run on this Mac"
        ))
    }
}
fn is_working(path: &Path, argument: &str) -> bool {
    path.is_file()
        && Command::new(path)
            .arg(argument)
            .output()
            .map(|output| output.status.success())
            .unwrap_or(false)
}
fn make_executable(path: &Path) -> Result<(), String> {
    let mut permissions = fs::metadata(path)
        .map_err(|error| error.to_string())?
        .permissions();
    permissions.set_mode(0o755);
    fs::set_permissions(path, permissions).map_err(|error| error.to_string())
}
fn replace(source: &Path, destination: &Path) -> Result<(), String> {
    let _ = fs::remove_file(destination);
    fs::rename(source, destination).map_err(|error| error.to_string())
}
fn write_version(directory: &Path, name: &str, version: &str) -> Result<(), String> {
    fs::write(directory.join(name), version).map_err(|error| error.to_string())
}
