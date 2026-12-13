use crate::{
    cleanup,
    db::{Track, TrackUpdate},
    ingest, library, AppState,
};
use serde::Serialize;
use std::{
    path::PathBuf,
    process::Command,
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc,
    },
};
use tauri::{Emitter, State};

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct MusicCleanupProgress {
    job_id: String,
    stage: String,
    message: String,
    completed: usize,
    total: usize,
}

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
    let track_id = update.id;
    let track = library::update_and_organize(&db, update)?;
    crate::db::clear_musicbrainz_match(&db, track_id)?;
    Ok(track)
}
#[tauri::command]
pub fn import_local_files(
    state: State<AppState>,
    paths: Vec<String>,
) -> Result<Vec<Track>, String> {
    let db = state.db.lock().map_err(|_| "Database lock failed")?;
    library::import_files(&db, paths)
}
#[tauri::command]
pub fn delete_track(state: State<AppState>, track_id: i64) -> Result<Vec<Track>, String> {
    let db = state.db.lock().map_err(|_| "Database lock failed")?;
    library::delete_track(&db, track_id)
}
#[tauri::command]
pub fn replace_album_cover(
    state: State<AppState>,
    track_id: i64,
    image_path: String,
) -> Result<Vec<Track>, String> {
    let db = state.db.lock().map_err(|_| "Database lock failed")?;
    library::replace_album_cover(&db, track_id, image_path)
}
#[tauri::command]
pub async fn find_music_cleanup_suggestions(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    track_ids: Vec<i64>,
    job_id: String,
    hints: Option<cleanup::MatchingHints>,
) -> Result<cleanup::CleanupPlan, String> {
    let database = Arc::clone(&state.db);
    let musicbrainz = Arc::clone(&state.musicbrainz);
    let cleanup_job = Arc::clone(&state.cleanup_job);
    let cancelled = Arc::new(AtomicBool::new(false));

    {
        let mut active = cleanup_job.lock().map_err(|_| "Cleanup job lock failed")?;
        if let Some((_, previous)) = active.replace((job_id.clone(), Arc::clone(&cancelled))) {
            previous.store(true, Ordering::Relaxed);
        }
    }

    tauri::async_runtime::spawn_blocking(move || {
        let result = (|| {
            let (targets, library, musicbrainz_matches) = {
                let db = database.lock().map_err(|_| "Database lock failed")?;
                let library = crate::db::list(&db)?;
                let musicbrainz_matches = crate::db::list_musicbrainz_matches(&db)?;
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

                (targets, library, musicbrainz_matches)
            };

            let progress_job_id = job_id.clone();
            let progress = |stage: &str, message: &str, completed: usize, total: usize| {
                let _ = app.emit(
                    "music-cleanup-progress",
                    MusicCleanupProgress {
                        job_id: progress_job_id.clone(),
                        stage: stage.to_string(),
                        message: message.to_string(),
                        completed,
                        total,
                    },
                );
            };

            cleanup::find_suggestions(
                &musicbrainz,
                targets,
                &library,
                &musicbrainz_matches,
                &cancelled,
                hints.unwrap_or_default(),
                &progress,
            )
        })();

        let mut active = cleanup_job.lock().map_err(|_| "Cleanup job lock failed")?;
        if active
            .as_ref()
            .is_some_and(|(active_id, _)| active_id == &job_id)
        {
            *active = None;
        }
        result
    })
    .await
    .map_err(|error| format!("MusicBrainz matching task failed: {error}"))?
}

#[tauri::command]
pub fn cancel_music_cleanup(state: State<AppState>, job_id: String) -> Result<(), String> {
    let active = state
        .cleanup_job
        .lock()
        .map_err(|_| "Cleanup job lock failed")?;

    if let Some((active_id, cancelled)) = active.as_ref() {
        if active_id == &job_id {
            cancelled.store(true, Ordering::Relaxed);
        }
    }

    Ok(())
}

#[tauri::command]
pub async fn apply_music_cleanup(
    state: State<'_, AppState>,
    request: cleanup::ApplyCleanupRequest,
) -> Result<cleanup::ApplyCleanupResult, String> {
    let database = std::sync::Arc::clone(&state.db);
    let musicbrainz = std::sync::Arc::clone(&state.musicbrainz);

    tauri::async_runtime::spawn_blocking(move || {
        let mut db = database.lock().map_err(|_| "Database lock failed")?;
        cleanup::apply_changes(&mut db, &musicbrainz, request)
    })
    .await
    .map_err(|error| format!("Cleanup task failed: {error}"))?
}

#[tauri::command]
pub async fn inspect_url(url: String) -> Result<ingest::UrlInspection, String> {
    tauri::async_runtime::spawn_blocking(move || ingest::inspect_url(&url))
        .await
        .map_err(|error| format!("Inspection task failed: {error}"))?
}
#[tauri::command]
pub async fn ingest_url(
    state: State<'_, AppState>,
    url: String,
    playlist: bool,
) -> Result<Vec<Track>, String> {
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
    Command::new("open")
        .arg(path)
        .spawn()
        .map_err(|error| error.to_string())?;
    Ok(())
}
#[tauri::command]
pub fn reveal_in_finder(target_path: Option<String>) -> Result<(), String> {
    let path = target_path
        .map(PathBuf::from)
        .unwrap_or(library::library_root()?);
    let mut command = Command::new("open");
    if path.is_file() {
        command.arg("-R");
    }
    command.arg(path).spawn().map_err(|e| e.to_string())?;
    Ok(())
}
