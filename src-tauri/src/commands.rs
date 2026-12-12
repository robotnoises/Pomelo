use crate::{cleanup, db::{Track, TrackUpdate}, ingest, library, AppState};
use std::{path::PathBuf, process::Command};
use tauri::State;

#[tauri::command]
pub fn list_tracks(state: State<AppState>) -> Result<Vec<Track>, String> {
    let db = state.db.lock().map_err(|_| "Database lock failed")?;
    crate::db::list(&db)
}
#[tauri::command]
pub fn get_track_cover(state: State<AppState>, track_id: i64) -> Result<Option<String>, String> {
    let db = state.db.lock().map_err(|_| "Database lock failed")?;
    library::track_cover_data_url(&db, track_id)
}
#[tauri::command]
pub fn rescan_library(state: State<AppState>) -> Result<Vec<Track>, String> {
    let db = state.db.lock().map_err(|_| "Database lock failed")?;
    library::scan(&db)
}
#[tauri::command]
pub fn save_track_tags(state: State<AppState>, update: TrackUpdate) -> Result<Track, String> {
    let db = state.db.lock().map_err(|_| "Database lock failed")?;
    library::update_and_organize(&db, update)
}
#[tauri::command]
pub fn import_local_files(state: State<AppState>, paths: Vec<String>) -> Result<Vec<Track>, String> {
    let db = state.db.lock().map_err(|_| "Database lock failed")?;
    library::import_files(&db, paths)
}
#[tauri::command]
pub fn delete_track(state: State<AppState>, track_id: i64) -> Result<Vec<Track>, String> {
    let db = state.db.lock().map_err(|_| "Database lock failed")?;
    library::delete_track(&db, track_id)
}
#[tauri::command]
pub fn replace_album_cover(state: State<AppState>, track_id: i64, image_path: String) -> Result<Vec<Track>, String> {
    let db = state.db.lock().map_err(|_| "Database lock failed")?;
    library::replace_album_cover(&db, track_id, image_path)
}
#[tauri::command]
pub async fn find_music_cleanup_suggestions(
    state: State<'_, AppState>,
    track_ids: Vec<i64>,
) -> Result<cleanup::CleanupPlan, String> {
    let database = std::sync::Arc::clone(&state.db);
    let musicbrainz = std::sync::Arc::clone(&state.musicbrainz);

    tauri::async_runtime::spawn_blocking(move || {
        let (targets, library) = {
            let db = database.lock().map_err(|_| "Database lock failed")?;
            let library = crate::db::list(&db)?;
            let by_id = library
                .iter()
                .cloned()
                .map(|track| (track.id, track))
                .collect::<std::collections::HashMap<_, _>>();
            let targets = track_ids
                .into_iter()
                .map(|track_id| {
                    by_id
                        .get(&track_id)
                        .cloned()
                        .ok_or_else(|| format!("Track {track_id} was not found"))
                })
                .collect::<Result<Vec<_>, _>>()?;

            (targets, library)
        };

        Ok(cleanup::find_suggestions(&musicbrainz, targets, &library))
    })
    .await
    .map_err(|error| format!("MusicBrainz matching task failed: {error}"))?
}

#[tauri::command]
pub async fn inspect_url(url: String) -> Result<ingest::UrlInspection, String> {
    tauri::async_runtime::spawn_blocking(move || ingest::inspect_url(&url))
        .await
        .map_err(|error| format!("Inspection task failed: {error}"))?
}
#[tauri::command]
pub async fn ingest_url(state: State<'_, AppState>, url: String, playlist: bool) -> Result<Vec<Track>, String> {
    let database = std::sync::Arc::clone(&state.db);
    tauri::async_runtime::spawn_blocking(move || {
        ingest::from_url(&url, playlist)?;
        let db = database.lock().map_err(|_| "Database lock failed")?;
        library::scan(&db)
    })
    .await
    .map_err(|error| format!("Download task failed: {error}"))?
}
#[tauri::command]
pub fn reveal_ingest_log() -> Result<(), String> {
    let path = ingest::log_path()?;
    if !path.exists() {
        std::fs::write(&path, "No ingestion errors have been logged yet.\n")
            .map_err(|error| error.to_string())?;
    }
    Command::new("open").arg(path).spawn().map_err(|error| error.to_string())?;
    Ok(())
}
#[tauri::command]
pub fn reveal_in_finder(target_path: Option<String>) -> Result<(), String> {
    let path = target_path.map(PathBuf::from).unwrap_or(library::library_root()?);
    let mut command = Command::new("open");
    if path.is_file() { command.arg("-R"); }
    command.arg(path).spawn().map_err(|e| e.to_string())?;
    Ok(())
}
