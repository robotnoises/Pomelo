use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::path::Path;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Track {
    pub id: i64,
    pub file_path: String,
    pub title: String,
    pub artist: String,
    pub album_artist: String,
    pub album: String,
    pub track_num: Option<u32>,
    pub duration_secs: u64,
    pub format: String,
    pub tags: Vec<String>,
    pub updated_at: i64,
    pub cover_data_url: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrackUpdate {
    pub id: i64,
    pub title: String,
    pub artist: String,
    pub album_artist: String,
    pub album: String,
    pub track_num: Option<u32>,
    pub tags: Vec<String>,
}

pub fn init(path: &Path) -> Result<Connection, String> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let conn = Connection::open(path).map_err(|e| e.to_string())?;
    conn.execute_batch(
        "PRAGMA foreign_keys = ON;
         CREATE TABLE IF NOT EXISTS tracks (
           id INTEGER PRIMARY KEY AUTOINCREMENT,
           file_path TEXT NOT NULL UNIQUE,
           title TEXT NOT NULL,
           artist TEXT NOT NULL,
           album_artist TEXT NOT NULL,
           album TEXT NOT NULL,
           track_num INTEGER,
           duration_secs INTEGER NOT NULL DEFAULT 0,
           format TEXT NOT NULL,
           tags_json TEXT NOT NULL DEFAULT '[]',
           updated_at INTEGER NOT NULL DEFAULT (unixepoch())
         );
         CREATE INDEX IF NOT EXISTS idx_tracks_album_artist ON tracks(album_artist);",
    )
    .map_err(|e| e.to_string())?;
    let has_needs_review = {
        let mut statement = conn
            .prepare("PRAGMA table_info(tracks)")
            .map_err(|e| e.to_string())?;
        let columns = statement
            .query_map([], |row| row.get::<_, String>(1))
            .map_err(|e| e.to_string())?;
        let found = columns
            .filter_map(Result::ok)
            .any(|column| column == "needs_review");
        found
    };
    if has_needs_review {
        conn.execute_batch(
            "DROP INDEX IF EXISTS idx_tracks_review; ALTER TABLE tracks DROP COLUMN needs_review;",
        )
        .map_err(|e| e.to_string())?;
    }
    Ok(conn)
}

pub fn list(conn: &Connection) -> Result<Vec<Track>, String> {
    let mut statement = conn.prepare("SELECT id,file_path,title,artist,album_artist,album,track_num,duration_secs,format,tags_json,updated_at FROM tracks ORDER BY album_artist COLLATE NOCASE, album COLLATE NOCASE, COALESCE(track_num,9999), title COLLATE NOCASE").map_err(|e| e.to_string())?;
    let rows = statement
        .query_map([], |row| {
            let tags_json: String = row.get(9)?;
            Ok(Track {
                id: row.get(0)?,
                file_path: row.get(1)?,
                title: row.get(2)?,
                artist: row.get(3)?,
                album_artist: row.get(4)?,
                album: row.get(5)?,
                track_num: row.get(6)?,
                duration_secs: row.get(7)?,
                format: row.get(8)?,
                tags: serde_json::from_str(&tags_json).unwrap_or_default(),
                updated_at: row.get(10)?,
                cover_data_url: None,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())
}

pub fn upsert(conn: &Connection, track: &Track) -> Result<(), String> {
    conn.execute("INSERT INTO tracks (file_path,title,artist,album_artist,album,track_num,duration_secs,format,tags_json,updated_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,unixepoch()) ON CONFLICT(file_path) DO UPDATE SET title=excluded.title,artist=excluded.artist,album_artist=excluded.album_artist,album=excluded.album,track_num=excluded.track_num,duration_secs=excluded.duration_secs,format=excluded.format", params![track.file_path, track.title, track.artist, track.album_artist, track.album, track.track_num, track.duration_secs, track.format, serde_json::to_string(&track.tags).unwrap_or_else(|_| "[]".into())]).map_err(|e| e.to_string())?;
    Ok(())
}

pub fn by_id(conn: &Connection, id: i64) -> Result<Track, String> {
    list(conn)?
        .into_iter()
        .find(|track| track.id == id)
        .ok_or_else(|| "Track not found".into())
}

pub fn apply_update(conn: &Connection, track: &Track) -> Result<(), String> {
    conn.execute("UPDATE tracks SET file_path=?1,title=?2,artist=?3,album_artist=?4,album=?5,track_num=?6,tags_json=?7,updated_at=unixepoch() WHERE id=?8", params![track.file_path,track.title,track.artist,track.album_artist,track.album,track.track_num,serde_json::to_string(&track.tags).unwrap_or_else(|_| "[]".into()),track.id]).map_err(|e| e.to_string())?;
    Ok(())
}

pub fn delete(conn: &Connection, id: i64) -> Result<(), String> {
    conn.execute("DELETE FROM tracks WHERE id=?1", [id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn migrate_path_prefix(
    conn: &Connection,
    old_root: &Path,
    new_root: &Path,
) -> Result<(), String> {
    let old = old_root.to_string_lossy();
    let new = new_root.to_string_lossy();
    let pattern = format!("{}%", old);
    conn.execute(
        "UPDATE tracks SET file_path = ?1 || substr(file_path, length(?2) + 1) WHERE file_path LIKE ?3",
        params![new.as_ref(), old.as_ref(), pattern],
    ).map_err(|error| error.to_string())?;
    Ok(())
}

pub fn remove_missing(conn: &Connection) -> Result<(), String> {
    let paths: Vec<(i64, String)> = {
        let mut statement = conn
            .prepare("SELECT id,file_path FROM tracks")
            .map_err(|e| e.to_string())?;
        let rows = statement
            .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))
            .map_err(|e| e.to_string())?;
        rows.filter_map(Result::ok).collect()
    };
    for (id, path) in paths {
        if !Path::new(&path).exists() {
            conn.execute("DELETE FROM tracks WHERE id=?1", [id])
                .map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}
