mod commands;
mod db;
mod ingest;
mod library;
mod runtime;

use rusqlite::Connection;
use std::sync::{Arc, Mutex};
use tauri::Manager;

pub struct AppState { db: Arc<Mutex<Connection>> }

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_shell::init())
        .setup(|app| {
            let data_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
            let connection = db::init(&data_dir.join("jukejamz.sqlite3"))?;
            let _ = library::scan(&connection);
            app.manage(AppState { db: Arc::new(Mutex::new(connection)) });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![commands::list_tracks, commands::get_track_cover, commands::rescan_library, commands::save_track_tags, commands::delete_track, commands::import_local_files, commands::replace_album_cover, commands::ingest_url, commands::reveal_in_finder])
        .run(tauri::generate_context!())
        .expect("error while running JukeJamz");
}
