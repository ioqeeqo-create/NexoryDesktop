use crate::db::{CachedTrack, Database, LocalTrack};
use lofty::config::ParseOptions;
use lofty::file::{AudioFile, TaggedFileExt};
use lofty::probe::Probe;
use lofty::tag::Accessor;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use walkdir::WalkDir;

const AUDIO_EXTS: &[&str] = &["mp3", "flac", "wav", "ogg", "m4a", "aac", "opus"];

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageStats {
    pub cache_bytes: u64,
    pub cache_count: usize,
    pub covers_bytes: u64,
    pub local_count: usize,
    pub local_bytes: u64,
    pub data_dir: String,
}

fn now_ts() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

fn sha_hex(input: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(input.as_bytes());
    let digest = hasher.finalize();
    digest.iter().take(12).map(|b| format!("{:02x}", b)).collect()
}

pub fn is_audio_file(p: &Path) -> bool {
    p.extension()
        .and_then(|e| e.to_str())
        .map(|e| AUDIO_EXTS.contains(&e.to_lowercase().as_str()))
        .unwrap_or(false)
}

pub fn parse_audio_file(path: &Path, covers_dir: &Path) -> Result<LocalTrack, String> {
    let meta = std::fs::metadata(path).map_err(|e| e.to_string())?;
    let path_str = path.to_string_lossy().to_string();
    let id = format!("loc_{}", sha_hex(&path_str));
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_uppercase();

    let fallback_title = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("Unknown Track")
        .to_string();

    let mut title = fallback_title;
    let mut artist = "Локальный файл".to_string();
    let mut album = String::new();
    let mut duration_ms = 0u64;
    let mut cover_path: Option<String> = None;

    if let Ok(probe) = Probe::open(path) {
        if let Ok(tagged) = probe.options(ParseOptions::new()).read() {
            duration_ms = tagged.properties().duration().as_millis() as u64;
            if let Some(tag) = tagged.primary_tag().or_else(|| tagged.first_tag()) {
                if let Some(t) = tag.title() {
                    let s = t.trim();
                    if !s.is_empty() {
                        title = s.to_string();
                    }
                }
                if let Some(a) = tag.artist() {
                    let s = a.trim();
                    if !s.is_empty() {
                        artist = s.to_string();
                    }
                }
                if let Some(al) = tag.album() {
                    let s = al.trim();
                    if !s.is_empty() {
                        album = s.to_string();
                    }
                }
                if let Some(pic) = tag.pictures().first() {
                    let _ = std::fs::create_dir_all(covers_dir);
                    let ext_img = match pic.mime_type().map(|m| m.as_str()) {
                        Some("image/png") => "png",
                        Some("image/webp") => "webp",
                        Some("image/gif") => "gif",
                        _ => "jpg",
                    };
                    let cp = covers_dir.join(format!("{}.{}", id, ext_img));
                    if std::fs::write(&cp, pic.data()).is_ok() {
                        cover_path = Some(cp.to_string_lossy().to_string());
                    }
                }
            }
        }
    }

    // Parse "Artist - Title" from filename if artist tag was absent
    if artist == "Локальный файл" {
        if let Some((a, t)) = title.split_once(" - ") {
            if !a.trim().is_empty() && !t.trim().is_empty() {
                artist = a.trim().to_string();
                title = t.trim().to_string();
            }
        }
    }

    Ok(LocalTrack {
        id,
        path: path_str,
        title,
        artist,
        album,
        duration_ms,
        cover_path,
        format: ext,
        size_bytes: meta.len(),
        added_at: now_ts(),
    })
}

pub fn scan_paths(db: &Database, paths: Vec<String>) -> Result<Vec<LocalTrack>, String> {
    let covers_dir = db.data_dir.join("covers");
    let mut added = Vec::new();
    let ts = now_ts();

    for raw in paths {
        let p = PathBuf::from(&raw);
        if p.is_dir() {
            let _ = db.add_local_folder(&raw, ts);
            for entry in WalkDir::new(&p).into_iter().flatten() {
                let ep = entry.path();
                if ep.is_file() && is_audio_file(ep) {
                    if let Ok(tr) = parse_audio_file(ep, &covers_dir) {
                        if db.upsert_local_track(&tr).is_ok() {
                            added.push(tr);
                        }
                    }
                }
            }
        } else if p.is_file() && is_audio_file(&p) {
            if let Ok(tr) = parse_audio_file(&p, &covers_dir) {
                if db.upsert_local_track(&tr).is_ok() {
                    added.push(tr);
                }
            }
        }
    }
    Ok(added)
}

pub async fn download_to_cache(
    db: &Database,
    client: &reqwest::Client,
    track_key: String,
    url: String,
    title: String,
    artist: String,
    album: String,
    cover: Option<String>,
    duration_ms: u64,
    source: String,
) -> Result<CachedTrack, String> {
    let cache_dir = db.data_dir.join("cache");
    std::fs::create_dir_all(&cache_dir).map_err(|e| e.to_string())?;
    let file_name = format!("{}.mp3", sha_hex(&track_key));
    let dest = cache_dir.join(file_name);

    let resp = client.get(&url).send().await.map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Err(format!("HTTP {}", resp.status().as_u16()));
    }
    let bytes = resp.bytes().await.map_err(|e| e.to_string())?;
    tokio::fs::write(&dest, &bytes)
        .await
        .map_err(|e| e.to_string())?;

    let ct = CachedTrack {
        track_key,
        file_path: dest.to_string_lossy().to_string(),
        title,
        artist,
        album,
        cover,
        duration_ms,
        source,
        size_bytes: bytes.len() as u64,
        cached_at: now_ts(),
    };
    db.upsert_cached_track(&ct)?;
    Ok(ct)
}

fn dir_size(dir: &Path) -> u64 {
    if !dir.exists() {
        return 0;
    }
    WalkDir::new(dir)
        .into_iter()
        .flatten()
        .filter_map(|e| e.metadata().ok())
        .filter(|m| m.is_file())
        .map(|m| m.len())
        .sum()
}

pub fn get_storage_stats(db: &Database) -> Result<StorageStats, String> {
    let cached = db.list_cached_tracks()?;
    let local = db.list_local_tracks()?;
    let cache_bytes = dir_size(&db.data_dir.join("cache"));
    let covers_bytes = dir_size(&db.data_dir.join("covers"));
    let local_bytes: u64 = local.iter().map(|t| t.size_bytes).sum();

    Ok(StorageStats {
        cache_bytes,
        cache_count: cached.len(),
        covers_bytes,
        local_count: local.len(),
        local_bytes,
        data_dir: db.data_dir.to_string_lossy().to_string(),
    })
}

pub fn clear_cache(db: &Database) -> Result<(), String> {
    let cache_dir = db.data_dir.join("cache");
    if cache_dir.exists() {
        let _ = std::fs::remove_dir_all(&cache_dir);
    }
    db.clear_cached_tracks()?;
    Ok(())
}
