mod cleanup;
mod commands;
mod db;
mod ingest;
mod library;
mod musicbrainz;
mod runtime;

use rusqlite::Connection;
use std::{
    fs,
    path::{Path, PathBuf},
    sync::{atomic::AtomicBool, Arc, Mutex},
};
use tauri::Manager;

pub struct AppState {
    db: Arc<Mutex<Connection>>,
    musicbrainz: Arc<musicbrainz::MusicBrainzClient>,
    cleanup_job: Arc<Mutex<Option<(String, Arc<AtomicBool>)>>>,
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_shell::init())
        .setup(|app| {
            let data_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
            let database_path = migrate_database(&data_dir)?;
            let connection = db::init(&database_path)?;
            let musicbrainz = musicbrainz::MusicBrainzClient::new()?;
            let _ = library::scan(&connection);
            app.manage(AppState {
                db: Arc::new(Mutex::new(connection)),
                musicbrainz: Arc::new(musicbrainz),
                cleanup_job: Arc::new(Mutex::new(None)),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::list_tracks,
            commands::get_track_cover,
            commands::rescan_library,
            commands::save_track_tags,
            commands::delete_track,
            commands::import_local_files,
            commands::replace_album_cover,
            commands::find_music_cleanup_suggestions,
            commands::cancel_music_cleanup,
            commands::apply_music_cleanup,
            commands::inspect_url,
            commands::ingest_url,
            commands::reveal_ingest_log,
            commands::reveal_in_finder
        ])
        .run(tauri::generate_context!())
        .expect("error while running Pomelo");
}

fn migrate_database(data_dir: &Path) -> Result<PathBuf, String> {
    fs::create_dir_all(data_dir).map_err(|error| error.to_string())?;
    let destination = data_dir.join("pomelo.sqlite3");
    if destination.exists() {
        return Ok(destination);
    }

    let mut candidates = vec![data_dir.join("jukejamz.sqlite3")];
    if let Some(application_support) = dirs::data_dir() {
        candidates.push(
            application_support
                .join("com.jukejamz.app")
                .join("jukejamz.sqlite3"),
        );
    }
    if let Some(source) = candidates.into_iter().find(|path| path.is_file()) {
        fs::copy(source, &destination).map_err(|error| {
            format!("Could not migrate the JukeJamz database to Pomelo: {error}")
        })?;
    }
    Ok(destination)
}
