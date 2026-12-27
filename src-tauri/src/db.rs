use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Mutex;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalTrack {
    pub id: String,
    pub path: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub duration_ms: u64,
    pub cover_path: Option<String>,
    pub format: String,
    pub size_bytes: u64,
    pub added_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CachedTrack {
    pub track_key: String,
    pub file_path: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub cover: Option<String>,
    pub duration_ms: u64,
    pub source: String,
    pub size_bytes: u64,
    pub cached_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DbSnapshot {
    pub kv: HashMap<String, String>,
    pub local_tracks: Vec<LocalTrack>,
    pub local_folders: Vec<String>,
    pub cached_tracks: Vec<CachedTrack>,
}

pub struct Database {
    conn: Mutex<Connection>,
    pub data_dir: PathBuf,
}

impl Database {
    pub fn open(data_dir: PathBuf) -> Result<Self, String> {
        std::fs::create_dir_all(&data_dir).map_err(|e| e.to_string())?;
        let db_path = data_dir.join("nexory.db");
        let conn = Connection::open(&db_path).map_err(|e| e.to_string())?;
        conn.execute_batch(
            "
            PRAGMA journal_mode = WAL;
            CREATE TABLE IF NOT EXISTS kv (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS local_tracks (
                id TEXT PRIMARY KEY,
                path TEXT UNIQUE NOT NULL,
                title TEXT NOT NULL,
                artist TEXT NOT NULL,
                album TEXT NOT NULL,
                duration_ms INTEGER NOT NULL DEFAULT 0,
                cover_path TEXT,
                format TEXT NOT NULL DEFAULT '',
                size_bytes INTEGER NOT NULL DEFAULT 0,
                added_at INTEGER NOT NULL DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS local_folders (
                path TEXT PRIMARY KEY,
                added_at INTEGER NOT NULL DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS cached_tracks (
                track_key TEXT PRIMARY KEY,
                file_path TEXT NOT NULL,
                title TEXT NOT NULL,
                artist TEXT NOT NULL,
                album TEXT NOT NULL DEFAULT '',
                cover TEXT,
                duration_ms INTEGER NOT NULL DEFAULT 0,
                source TEXT NOT NULL DEFAULT '',
                size_bytes INTEGER NOT NULL DEFAULT 0,
                cached_at INTEGER NOT NULL DEFAULT 0
            );
            ",
        )
        .map_err(|e| e.to_string())?;

        Ok(Self {
            conn: Mutex::new(conn),
            data_dir,
        })
    }

    pub fn set_kv(&self, key: &str, value: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO kv (key, value) VALUES (?1, ?2)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            params![key, value],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn get_kv(&self, key: &str) -> Result<Option<String>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare("SELECT value FROM kv WHERE key = ?1")
            .map_err(|e| e.to_string())?;
        let mut rows = stmt.query(params![key]).map_err(|e| e.to_string())?;
        if let Some(row) = rows.next().map_err(|e| e.to_string())? {
            let v: String = row.get(0).map_err(|e| e.to_string())?;
            return Ok(Some(v));
        }
        Ok(None)
    }

    pub fn upsert_local_track(&self, t: &LocalTrack) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO local_tracks
             (id, path, title, artist, album, duration_ms, cover_path, format, size_bytes, added_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
             ON CONFLICT(path) DO UPDATE SET
                title = excluded.title,
                artist = excluded.artist,
                album = excluded.album,
                duration_ms = excluded.duration_ms,
                cover_path = excluded.cover_path,
                format = excluded.format,
                size_bytes = excluded.size_bytes",
            params![
                t.id,
                t.path,
                t.title,
                t.artist,
                t.album,
                t.duration_ms as i64,
                t.cover_path,
                t.format,
                t.size_bytes as i64,
                t.added_at
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn add_local_folder(&self, path: &str, added_at: i64) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT OR IGNORE INTO local_folders (path, added_at) VALUES (?1, ?2)",
            params![path, added_at],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn remove_local_folder(&self, path: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM local_folders WHERE path = ?1", params![path])
            .map_err(|e| e.to_string())?;
        let prefix = format!("{}%", path);
        conn.execute("DELETE FROM local_tracks WHERE path LIKE ?1", params![prefix])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn remove_local_track(&self, id: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM local_tracks WHERE id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn list_local_tracks(&self) -> Result<Vec<LocalTrack>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare(
                "SELECT id, path, title, artist, album, duration_ms, cover_path, format, size_bytes, added_at
                 FROM local_tracks ORDER BY added_at DESC, title ASC",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |row| {
                Ok(LocalTrack {
                    id: row.get(0)?,
                    path: row.get(1)?,
                    title: row.get(2)?,
                    artist: row.get(3)?,
                    album: row.get(4)?,
                    duration_ms: row.get::<_, i64>(5)?.max(0) as u64,
                    cover_path: row.get(6)?,
                    format: row.get(7)?,
                    size_bytes: row.get::<_, i64>(8)?.max(0) as u64,
                    added_at: row.get(9)?,
                })
            })
            .map_err(|e| e.to_string())?;

        let mut out = Vec::new();
        for r in rows.flatten() {
            if std::path::Path::new(&r.path).exists() {
                out.push(r);
            }
        }
        Ok(out)
    }

    pub fn list_local_folders(&self) -> Result<Vec<String>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare("SELECT path FROM local_folders ORDER BY added_at DESC")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |row| row.get::<_, String>(0))
            .map_err(|e| e.to_string())?;
        Ok(rows.flatten().collect())
    }

    pub fn upsert_cached_track(&self, c: &CachedTrack) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO cached_tracks
             (track_key, file_path, title, artist, album, cover, duration_ms, source, size_bytes, cached_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
             ON CONFLICT(track_key) DO UPDATE SET
                file_path = excluded.file_path,
                size_bytes = excluded.size_bytes,
                cached_at = excluded.cached_at",
            params![
                c.track_key,
                c.file_path,
                c.title,
                c.artist,
                c.album,
                c.cover,
                c.duration_ms as i64,
                c.source,
                c.size_bytes as i64,
                c.cached_at
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn list_cached_tracks(&self) -> Result<Vec<CachedTrack>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare(
                "SELECT track_key, file_path, title, artist, album, cover, duration_ms, source, size_bytes, cached_at
                 FROM cached_tracks ORDER BY cached_at DESC",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |row| {
                Ok(CachedTrack {
                    track_key: row.get(0)?,
                    file_path: row.get(1)?,
                    title: row.get(2)?,
                    artist: row.get(3)?,
                    album: row.get(4)?,
                    cover: row.get(5)?,
                    duration_ms: row.get::<_, i64>(6)?.max(0) as u64,
                    source: row.get(7)?,
                    size_bytes: row.get::<_, i64>(8)?.max(0) as u64,
                    cached_at: row.get(9)?,
                })
            })
            .map_err(|e| e.to_string())?;
        let mut out = Vec::new();
        for r in rows.flatten() {
            if std::path::Path::new(&r.file_path).exists() {
                out.push(r);
            }
        }
        Ok(out)
    }

    pub fn delete_cached_track(&self, track_key: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare("SELECT file_path FROM cached_tracks WHERE track_key = ?1")
            .map_err(|e| e.to_string())?;
        let mut rows = stmt.query(params![track_key]).map_err(|e| e.to_string())?;
        if let Some(row) = rows.next().map_err(|e| e.to_string())? {
            if let Ok(fp) = row.get::<_, String>(0) {
                let _ = std::fs::remove_file(fp);
            }
        }
        drop(rows);
        drop(stmt);
        conn.execute(
            "DELETE FROM cached_tracks WHERE track_key = ?1",
            params![track_key],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn clear_cached_tracks(&self) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM cached_tracks", [])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn snapshot(&self) -> Result<DbSnapshot, String> {
        let kv = {
            let conn = self.conn.lock().map_err(|e| e.to_string())?;
            let mut stmt = conn
                .prepare("SELECT key, value FROM kv")
                .map_err(|e| e.to_string())?;
            let rows = stmt
                .query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)))
                .map_err(|e| e.to_string())?;
            let mut m = HashMap::new();
            for pair in rows.flatten() {
                m.insert(pair.0, pair.1);
            }
            m
        };
        Ok(DbSnapshot {
            kv,
            local_tracks: self.list_local_tracks()?,
            local_folders: self.list_local_folders()?,
            cached_tracks: self.list_cached_tracks()?,
        })
    }
}
