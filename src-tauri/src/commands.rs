use crate::{db::{self, Track, TrackUpdate}, ingest, library, AppState};
use std::{path::PathBuf, process::Command};
use tauri::State;

#[tauri::command]
pub fn list_tracks(state: State<AppState>) -> Result<Vec<Track>, String> {
    let db = state.db.lock().map_err(|_| "Database lock failed")?;
    db::list(&db)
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
pub fn ingest_url(state: State<AppState>, url: String) -> Result<Vec<Track>, String> {
    let db = state.db.lock().map_err(|_| "Database lock failed")?;
    ingest::from_url(&db, &url)
}
#[tauri::command]
pub fn reveal_in_finder(target_path: Option<String>) -> Result<(), String> {
    let path = target_path.map(PathBuf::from).unwrap_or(library::library_root()?);
    let mut command = Command::new("open");
    if path.is_file() { command.arg("-R"); }
    command.arg(path).spawn().map_err(|e| e.to_string())?;
    Ok(())
}
