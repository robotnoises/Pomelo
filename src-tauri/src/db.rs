use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::{path::Path, time::UNIX_EPOCH};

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
    pub imported_at: i64,
    pub updated_at: i64,
    pub cover_data_url: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MusicBrainzMatch {
    pub track_id: i64,
    pub recording_id: String,
    pub release_track_id: String,
    pub release_id: String,
    pub release_group_id: String,
}

#[derive(Debug, Clone, Deserialize)]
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
           imported_at INTEGER NOT NULL DEFAULT (unixepoch()),
           updated_at INTEGER NOT NULL DEFAULT (unixepoch())
         );
         CREATE INDEX IF NOT EXISTS idx_tracks_album_artist ON tracks(album_artist);
         CREATE TABLE IF NOT EXISTS track_musicbrainz_matches (
           track_id INTEGER PRIMARY KEY REFERENCES tracks(id) ON DELETE CASCADE,
           recording_id TEXT NOT NULL,
           release_track_id TEXT NOT NULL,
           release_id TEXT NOT NULL,
           release_group_id TEXT NOT NULL,
           matched_at INTEGER NOT NULL DEFAULT (unixepoch())
         );
         CREATE INDEX IF NOT EXISTS idx_track_musicbrainz_release ON track_musicbrainz_matches(release_id);",
    )
    .map_err(|e| e.to_string())?;
    let has_imported_at = {
        let mut statement = conn
            .prepare("PRAGMA table_info(tracks)")
            .map_err(|e| e.to_string())?;
        let columns = statement
            .query_map([], |row| row.get::<_, String>(1))
            .map_err(|e| e.to_string())?;
        let found = columns
            .filter_map(Result::ok)
            .any(|column| column == "imported_at");
        found
    };
    if !has_imported_at {
        conn.execute_batch("ALTER TABLE tracks ADD COLUMN imported_at INTEGER NOT NULL DEFAULT 0;")
            .map_err(|e| e.to_string())?;
        migrate_imported_at(&conn)?;
    }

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

fn migrate_imported_at(conn: &Connection) -> Result<(), String> {
    let tracks = {
        let mut statement = conn
            .prepare("SELECT id,file_path,updated_at FROM tracks")
            .map_err(|error| error.to_string())?;
        let rows = statement
            .query_map([], |row| {
                Ok((
                    row.get::<_, i64>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, i64>(2)?,
                ))
            })
            .map_err(|error| error.to_string())?;

        rows.filter_map(Result::ok).collect::<Vec<_>>()
    };

    for (id, file_path, updated_at) in tracks {
        let imported_at = std::fs::metadata(file_path)
            .ok()
            .and_then(|metadata| metadata.created().ok())
            .and_then(|created| created.duration_since(UNIX_EPOCH).ok())
            .map(|duration| duration.as_secs() as i64)
            .unwrap_or(updated_at);
        conn.execute(
            "UPDATE tracks SET imported_at=?1 WHERE id=?2",
            params![imported_at, id],
        )
        .map_err(|error| error.to_string())?;
    }

    Ok(())
}

pub fn list(conn: &Connection) -> Result<Vec<Track>, String> {
    let mut statement = conn.prepare("SELECT id,file_path,title,artist,album_artist,album,track_num,duration_secs,format,tags_json,imported_at,updated_at FROM tracks ORDER BY album_artist COLLATE NOCASE, album COLLATE NOCASE, COALESCE(track_num,9999), title COLLATE NOCASE").map_err(|e| e.to_string())?;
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
                imported_at: row.get(10)?,
                updated_at: row.get(11)?,
                cover_data_url: None,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())
}

pub fn upsert(conn: &Connection, track: &Track) -> Result<(), String> {
    conn.execute("INSERT INTO tracks (file_path,title,artist,album_artist,album,track_num,duration_secs,format,tags_json,imported_at,updated_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,unixepoch(),unixepoch()) ON CONFLICT(file_path) DO UPDATE SET title=excluded.title,artist=excluded.artist,album_artist=excluded.album_artist,album=excluded.album,track_num=excluded.track_num,duration_secs=excluded.duration_secs,format=excluded.format", params![track.file_path, track.title, track.artist, track.album_artist, track.album, track.track_num, track.duration_secs, track.format, serde_json::to_string(&track.tags).unwrap_or_else(|_| "[]".into())]).map_err(|e| e.to_string())?;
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

pub fn list_musicbrainz_matches(conn: &Connection) -> Result<Vec<MusicBrainzMatch>, String> {
    let mut statement = conn
        .prepare(
            "SELECT track_id,recording_id,release_track_id,release_id,release_group_id FROM track_musicbrainz_matches",
        )
        .map_err(|error| error.to_string())?;
    let rows = statement
        .query_map([], |row| {
            Ok(MusicBrainzMatch {
                track_id: row.get(0)?,
                recording_id: row.get(1)?,
                release_track_id: row.get(2)?,
                release_id: row.get(3)?,
                release_group_id: row.get(4)?,
            })
        })
        .map_err(|error| error.to_string())?;

    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())
}

pub fn upsert_musicbrainz_match(
    conn: &Connection,
    identity: &MusicBrainzMatch,
) -> Result<(), String> {
    conn.execute(
        "INSERT INTO track_musicbrainz_matches (track_id,recording_id,release_track_id,release_id,release_group_id,matched_at) VALUES (?1,?2,?3,?4,?5,unixepoch()) ON CONFLICT(track_id) DO UPDATE SET recording_id=excluded.recording_id,release_track_id=excluded.release_track_id,release_id=excluded.release_id,release_group_id=excluded.release_group_id,matched_at=unixepoch()",
        params![
            identity.track_id,
            identity.recording_id,
            identity.release_track_id,
            identity.release_id,
            identity.release_group_id,
        ],
    )
    .map_err(|error| error.to_string())?;
    Ok(())
}

pub fn clear_musicbrainz_match(conn: &Connection, track_id: i64) -> Result<(), String> {
    conn.execute(
        "DELETE FROM track_musicbrainz_matches WHERE track_id=?1",
        [track_id],
    )
    .map_err(|error| error.to_string())?;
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn migrates_legacy_tracks_with_an_imported_timestamp() {
        let directory = tempfile::tempdir().unwrap();
        let database = directory.path().join("legacy.sqlite3");
        let legacy = Connection::open(&database).unwrap();
        legacy
            .execute_batch(
                "CREATE TABLE tracks (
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
                    updated_at INTEGER NOT NULL DEFAULT 42
                );
                INSERT INTO tracks (
                    file_path,title,artist,album_artist,album,format,updated_at
                ) VALUES (
                    '/missing/legacy.mp3','Legacy','Artist','Artist','Album','MP3',42
                );",
            )
            .unwrap();
        drop(legacy);

        let connection = init(&database).unwrap();
        let migrated = list(&connection).unwrap();

        assert_eq!(migrated[0].imported_at, 42);
    }

    #[test]
    fn metadata_updates_preserve_imported_at() {
        let directory = tempfile::tempdir().unwrap();
        let connection = init(&directory.path().join("library.sqlite3")).unwrap();
        let mut track = Track {
            id: 0,
            file_path: directory
                .path()
                .join("track.mp3")
                .to_string_lossy()
                .into_owned(),
            title: "Everlong".into(),
            artist: "Foo Fighters".into(),
            album_artist: "Foo Fighters".into(),
            album: "The Colour and the Shape".into(),
            track_num: Some(11),
            duration_secs: 250,
            format: "MP3".into(),
            tags: vec![],
            imported_at: 0,
            updated_at: 0,
            cover_data_url: None,
        };
        upsert(&connection, &track).unwrap();
        track = list(&connection).unwrap().remove(0);
        connection
            .execute(
                "UPDATE tracks SET imported_at=123, updated_at=456 WHERE id=?1",
                [track.id],
            )
            .unwrap();
        track.title = "Everlong (remastered)".into();

        apply_update(&connection, &track).unwrap();
        let updated = list(&connection).unwrap().remove(0);

        assert_eq!(updated.imported_at, 123);
        assert_ne!(updated.updated_at, 456);
    }

    #[test]
    fn stores_and_clears_musicbrainz_identity() {
        let directory = tempfile::tempdir().unwrap();
        let connection = init(&directory.path().join("library.sqlite3")).unwrap();
        let track = Track {
            id: 0,
            file_path: directory
                .path()
                .join("track.mp3")
                .to_string_lossy()
                .into_owned(),
            title: "Everlong".into(),
            artist: "Foo Fighters".into(),
            album_artist: "Foo Fighters".into(),
            album: "The Essential Foo Fighters".into(),
            track_num: Some(1),
            duration_secs: 250,
            format: "MP3".into(),
            tags: vec![],
            imported_at: 0,
            updated_at: 0,
            cover_data_url: None,
        };
        upsert(&connection, &track).unwrap();
        let track_id = list(&connection).unwrap()[0].id;
        let identity = MusicBrainzMatch {
            track_id,
            recording_id: "recording".into(),
            release_track_id: "release-track".into(),
            release_id: "release".into(),
            release_group_id: "release-group".into(),
        };

        upsert_musicbrainz_match(&connection, &identity).unwrap();
        let stored = list_musicbrainz_matches(&connection).unwrap();
        assert_eq!(stored.len(), 1);
        assert_eq!(stored[0].release_id, "release");

        clear_musicbrainz_match(&connection, track_id).unwrap();
        assert!(list_musicbrainz_matches(&connection).unwrap().is_empty());
    }
}
