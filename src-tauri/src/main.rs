#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod audio_proxy;
mod db;
mod local_music;
mod system;

use audio_proxy::AudioProxy;
use db::{CachedTrack, Database, DbSnapshot, LocalTrack};
use futures_util::StreamExt;
use local_music::StorageStats;
use reqwest::header::{HeaderMap, HeaderName, HeaderValue};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::os::windows::process::CommandExt;
use std::path::PathBuf;
use std::sync::{Arc, Mutex, RwLock};
use std::time::Duration;
use system::{DiscordState, OverlayConfig};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{DragDropEvent, Emitter, LogicalSize, Manager, PhysicalPosition, PhysicalSize, WindowEvent};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

struct HotkeyMap {
    bindings: HashMap<u32, String>, // shortcut.id() -> action name
}

struct AppState {
    is_mini: Mutex<bool>,
    minimize_to_tray: Mutex<bool>,
    saved_size: Mutex<Option<PhysicalSize<u32>>>,
    saved_pos: Mutex<Option<PhysicalPosition<i32>>>,
    saved_mini_size: Mutex<Option<(u32, u32)>>,
    always_on_top: Mutex<bool>,
    overlay_follow: Mutex<bool>,
    last_overlay_cfg: Mutex<Option<OverlayConfig>>,
    http: Arc<RwLock<reqwest::Client>>,
    http_nopool: Arc<RwLock<reqwest::Client>>,
    db: Arc<Database>,
    proxy: AudioProxy,
    discord: DiscordState,
    hotkeys: Mutex<HotkeyMap>,
    gpu_accel_disabled: bool,
}

fn sync_overlay_follow_now(app: &tauri::AppHandle) {
    let Some(st) = app.try_state::<AppState>() else {
        return;
    };
    if !*st.overlay_follow.lock().unwrap() {
        return;
    }
    let Some(latest_cfg) = st.last_overlay_cfg.lock().unwrap().clone() else {
        return;
    };
    if !latest_cfg.is_active() {
        let _ = system::hide_overlay(app);
        return;
    }
    let Some(main_win) = app.get_webview_window("main") else {
        return;
    };
    let minimized = main_win.is_minimized().unwrap_or(false);
    let visible = main_win.is_visible().unwrap_or(true);
    let is_ov_vis = app
        .get_webview_window("overlay")
        .and_then(|w| w.is_visible().ok())
        .unwrap_or(false);
    let should_show = minimized || !visible;
    if should_show && !is_ov_vis {
        let _ = system::apply_overlay(app, &latest_cfg);
        let _ = app.emit_to("main", "overlay-request-sync", true);
    } else if !should_show && is_ov_vis {
        let _ = system::hide_overlay(app);
    }
}

fn sync_overlay_follow(app: &tauri::AppHandle) {
    let Some(state) = app.try_state::<AppState>() else {
        return;
    };
    if !*state.overlay_follow.lock().unwrap() {
        return;
    }
    let app_handle = app.clone();
    tauri::async_runtime::spawn(async move {
        // Windows updates HWND iconic/minimized state asynchronously after minimize/tray events
        tokio::time::sleep(Duration::from_millis(140)).await;
        sync_overlay_follow_now(&app_handle);
        tokio::time::sleep(Duration::from_millis(260)).await;
        sync_overlay_follow_now(&app_handle);
    });
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct HttpRequestOpts {
    url: String,
    #[serde(default = "default_get")]
    method: String,
    #[serde(default)]
    headers: HashMap<String, String>,
    body: Option<String>,
    #[serde(default = "default_timeout")]
    timeout_ms: u64,
}

fn default_get() -> String {
    "GET".to_string()
}

fn default_timeout() -> u64 {
    20000
}

#[derive(Serialize)]
struct HttpResponse {
    ok: bool,
    status: u16,
    url: String,
    text: String,
    json: Option<serde_json::Value>,
    error: Option<String>,
}

#[tauri::command]
async fn http_request(
    state: tauri::State<'_, AppState>,
    opts: HttpRequestOpts,
) -> Result<HttpResponse, String> {
    let client = state.http.read().map_err(|e| e.to_string())?.clone();
    let method = opts
        .method
        .to_uppercase()
        .parse::<reqwest::Method>()
        .unwrap_or(reqwest::Method::GET);

    let mut header_map = HeaderMap::new();
    for (k, v) in &opts.headers {
        if let (Ok(name), Ok(val)) = (
            HeaderName::from_bytes(k.as_bytes()),
            HeaderValue::from_str(v),
        ) {
            header_map.insert(name, val);
        }
    }

    let mut builder = client
        .request(method, &opts.url)
        .headers(header_map)
        .timeout(Duration::from_millis(opts.timeout_ms.clamp(2000, 60000)));

    if let Some(body) = opts.body {
        builder = builder.body(body);
    }

    match builder.send().await {
        Ok(res) => {
            let status = res.status().as_u16();
            let ok = res.status().is_success();
            let final_url = res.url().to_string();
            let text = res.text().await.unwrap_or_default();
            let json = serde_json::from_str::<serde_json::Value>(&text).ok();
            Ok(HttpResponse {
                ok,
                status,
                url: final_url,
                text,
                json,
                error: None,
            })
        }
        Err(e) => Ok(HttpResponse {
            ok: false,
            status: 0,
            url: String::new(),
            text: String::new(),
            json: None,
            error: Some(e.to_string()),
        }),
    }
}

#[tauri::command]
async fn win_action(
    app: tauri::AppHandle,
    window: tauri::WebviewWindow,
    state: tauri::State<'_, AppState>,
    action: String,
) -> Result<bool, String> {
    match action.as_str() {
        "minimize" => {
            let _ = window.minimize();
            sync_overlay_follow(&app);
        }
        "maximize" => {
            if window.is_maximized().unwrap_or(false) {
                let _ = window.unmaximize();
            } else {
                let _ = window.maximize();
            }
        }
        "close" => {
            let to_tray = state.minimize_to_tray.lock().map(|g| *g).unwrap_or(true);
            if to_tray {
                let _ = window.hide();
                sync_overlay_follow(&app);
            } else {
                app.exit(0);
            }
        }
        "quit" => {
            app.exit(0);
        }
        "start-drag" => {
            let _ = window.start_dragging();
        }
        "toggle-mini" => {
            let enter_mini = {
                let mut mini = state.is_mini.lock().unwrap_or_else(|e| e.into_inner());
                *mini = !*mini;
                *mini
            };
            if enter_mini {
                let was_max = window.is_maximized().unwrap_or(false);
                if !was_max {
                    if let Ok(sz) = window.outer_size() {
                        if let Ok(mut g) = state.saved_size.lock() {
                            *g = Some(sz);
                        }
                    }
                    if let Ok(pos) = window.outer_position() {
                        if let Ok(mut g) = state.saved_pos.lock() {
                            *g = Some(pos);
                        }
                    }
                } else {
                    let _ = window.unmaximize();
                    tokio::time::sleep(Duration::from_millis(65)).await;
                }
                let (mw, mh) = state
                    .saved_mini_size
                    .lock()
                    .ok()
                    .and_then(|g| *g)
                    .unwrap_or((392, 96));
                let _ = window.set_resizable(true);
                let _ = window.set_min_size(Some(LogicalSize::new(200.0, 72.0)));
                let _ = window.set_size(LogicalSize::new(mw.clamp(200, 640) as f64, mh.clamp(72, 480) as f64));
                let _ = window.set_always_on_top(true);
            } else {
                if let (Ok(sz), Ok(sf)) = (window.inner_size(), window.scale_factor()) {
                    if sf > 0.0 {
                        let lw = ((sz.width as f64) / sf).round().clamp(200.0, 640.0) as u32;
                        let lh = ((sz.height as f64) / sf).round().clamp(72.0, 480.0) as u32;
                        if let Ok(mut g) = state.saved_mini_size.lock() {
                            *g = Some((lw, lh));
                        }
                    }
                }
                let aot = state.always_on_top.lock().map(|g| *g).unwrap_or(false);
                let saved_sz = state.saved_size.lock().ok().and_then(|g| *g);
                let saved_pos = state.saved_pos.lock().ok().and_then(|g| *g);
                let _ = window.set_always_on_top(aot);
                let _ = window.set_resizable(true);
                let _ = window.set_min_size(Some(LogicalSize::new(900.0, 600.0)));
                if let Some(sz) = saved_sz {
                    let _ = window.set_size(sz);
                } else {
                    let _ = window.set_size(LogicalSize::new(1220.0, 800.0));
                }
                if let Some(pos) = saved_pos {
                    let _ = window.set_position(pos);
                }
            }
            return Ok(enter_mini);
        }
        "set-mini-layout:wide" | "set-mini-layout:square" | "set-mini-layout:tall" => {
            let (w, h) = match action.as_str() {
                "set-mini-layout:square" => (260u32, 260u32),
                "set-mini-layout:tall" => (260u32, 380u32),
                _ => (392u32, 96u32),
            };
            if let Ok(mut g) = state.saved_mini_size.lock() {
                *g = Some((w, h));
            }
            let is_mini_now = state.is_mini.lock().map(|g| *g).unwrap_or(false);
            if is_mini_now {
                let _ = window.set_size(LogicalSize::new(w as f64, h as f64));
            }
        }
        "set-always-on-top:true" | "set-always-on-top:false" => {
            let enabled = action.ends_with(":true");
            if let Ok(mut g) = state.always_on_top.lock() {
                *g = enabled;
            }
            let is_mini_now = state.is_mini.lock().map(|g| *g).unwrap_or(false);
            if !is_mini_now {
                let _ = window.set_always_on_top(enabled);
            }
            let _ = app.emit_to("main", "always-on-top", enabled);
            return Ok(enabled);
        }
        "get-always-on-top" => {
            return Ok(state.always_on_top.lock().map(|g| *g).unwrap_or(false));
        }
        _ => {}
    }
    Ok(state.is_mini.lock().map(|g| *g).unwrap_or(false))
}

#[tauri::command]
fn set_tray_behavior(state: tauri::State<'_, AppState>, minimize_to_tray: bool) {
    *state.minimize_to_tray.lock().unwrap() = minimize_to_tray;
}

// ===== AUDIO PROXY COMMANDS =====
#[tauri::command]
fn get_proxy_port(state: tauri::State<'_, AppState>) -> u16 {
    state.proxy.port
}

#[tauri::command]
fn register_stream_url(
    state: tauri::State<'_, AppState>,
    id: String,
    url: String,
    headers: Option<HashMap<String, String>>,
) -> String {
    state
        .proxy
        .register_stream(id, url, headers.unwrap_or_default())
}

#[tauri::command]
fn register_hls_url(
    state: tauri::State<'_, AppState>,
    id: String,
    url: String,
    headers: Option<HashMap<String, String>>,
) -> String {
    state
        .proxy
        .register_hls(id, url, headers.unwrap_or_default())
}

#[tauri::command]
fn get_file_url(state: tauri::State<'_, AppState>, path: String) -> String {
    state.proxy.file_url(&path)
}

#[tauri::command]
fn get_asset_url(state: tauri::State<'_, AppState>, path: String) -> String {
    state.proxy.asset_url(&path)
}

// ===== SQLITE DB COMMANDS =====
#[tauri::command]
fn db_snapshot(state: tauri::State<'_, AppState>) -> Result<DbSnapshot, String> {
    state.db.snapshot()
}

#[tauri::command]
fn db_set_kv(state: tauri::State<'_, AppState>, key: String, value: String) -> Result<(), String> {
    state.db.set_kv(&key, &value)
}

// ===== LOCAL AUDIO & CACHE COMMANDS =====
#[tauri::command]
async fn pick_audio_files(state: tauri::State<'_, AppState>) -> Result<Vec<LocalTrack>, String> {
    let db = state.db.clone();
    tokio::task::spawn_blocking(move || {
        let picked = rfd::FileDialog::new()
            .set_title("Выбрать аудиофайлы")
            .add_filter("Аудио", &["mp3", "flac", "wav", "ogg", "m4a", "aac", "opus"])
            .pick_files();
        let Some(files) = picked else {
            return Ok(Vec::new());
        };
        let paths: Vec<String> = files
            .into_iter()
            .map(|p| p.to_string_lossy().to_string())
            .collect();
        local_music::scan_paths(&db, paths)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn pick_music_folder(state: tauri::State<'_, AppState>) -> Result<Vec<LocalTrack>, String> {
    let db = state.db.clone();
    tokio::task::spawn_blocking(move || {
        let picked = rfd::FileDialog::new()
            .set_title("Выбрать папку с музыкой")
            .pick_folder();
        let Some(dir) = picked else {
            return Ok(Vec::new());
        };
        local_music::scan_paths(&db, vec![dir.to_string_lossy().to_string()])
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn pick_custom_file(title: String, extensions: Vec<String>) -> Result<Option<String>, String> {
    tokio::task::spawn_blocking(move || {
        let ext_refs: Vec<&str> = extensions.iter().map(|s| s.as_str()).collect();
        let picked = rfd::FileDialog::new()
            .set_title(&title)
            .add_filter(&title, &ext_refs)
            .pick_file();
        Ok(picked.map(|p| p.to_string_lossy().to_string()))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn pick_custom_files(title: String, extensions: Vec<String>) -> Result<Vec<String>, String> {
    tokio::task::spawn_blocking(move || {
        let ext_refs: Vec<&str> = extensions.iter().map(|s| s.as_str()).collect();
        let picked = rfd::FileDialog::new()
            .set_title(&title)
            .add_filter(&title, &ext_refs)
            .pick_files();
        Ok(picked
            .unwrap_or_default()
            .into_iter()
            .map(|p| p.to_string_lossy().to_string())
            .collect())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn read_text_file(path: String) -> Result<String, String> {
    tokio::task::spawn_blocking(move || {
        let meta = std::fs::metadata(&path).map_err(|e| format!("Файл не найден: {e}"))?;
        if meta.len() > 64 * 1024 * 1024 {
            return Err("Файл слишком большой (>64 МБ)".into());
        }
        std::fs::read_to_string(&path).map_err(|e| format!("Ошибка чтения файла: {e}"))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
fn file_exists(path: String) -> bool {
    std::path::Path::new(&path).is_file()
}

#[tauri::command]
async fn save_preset_media(id: String, data_url: String) -> Result<String, String> {
    tokio::task::spawn_blocking(move || {
        use base64::Engine as _;
        let Some((header, b64)) = data_url.split_once(',') else {
            return Err("Некорректный data URL".into());
        };
        let lower = header.to_lowercase();
        let ext = if lower.contains("image/gif") {
            "gif"
        } else if lower.contains("image/png") {
            "png"
        } else if lower.contains("image/webp") {
            "webp"
        } else if lower.contains("image/avif") {
            "avif"
        } else {
            "jpg"
        };
        let clean_b64: String = b64.chars().filter(|c| !c.is_whitespace()).collect();
        let bytes = base64::engine::general_purpose::STANDARD
            .decode(clean_b64.as_bytes())
            .map_err(|e| format!("Ошибка base64: {e}"))?;
        let dir = app_data_dir().join("presets");
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let safe_id: String = id
            .chars()
            .map(|c| if c.is_ascii_alphanumeric() || c == '_' || c == '-' { c } else { '_' })
            .take(48)
            .collect();
        let fname = format!("{}.{}", if safe_id.is_empty() { "preset_media".into() } else { safe_id }, ext);
        let out_path = dir.join(fname);
        std::fs::write(&out_path, bytes).map_err(|e| format!("Ошибка записи медиа: {e}"))?;
        Ok(out_path.to_string_lossy().to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn export_text_file(default_name: String, ext: String, content: String) -> Result<Option<String>, String> {
    tokio::task::spawn_blocking(move || {
        let picked = rfd::FileDialog::new()
            .set_file_name(&default_name)
            .add_filter(&ext, &[ext.as_str()])
            .save_file();
        if let Some(p) = picked {
            std::fs::write(&p, content.as_bytes()).map_err(|e| format!("Ошибка сохранения: {e}"))?;
            Ok(Some(p.to_string_lossy().to_string()))
        } else {
            Ok(None)
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn scan_local_paths(
    state: tauri::State<'_, AppState>,
    paths: Vec<String>,
) -> Result<Vec<LocalTrack>, String> {
    let db = state.db.clone();
    tokio::task::spawn_blocking(move || local_music::scan_paths(&db, paths))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
fn remove_local_folder(state: tauri::State<'_, AppState>, path: String) -> Result<(), String> {
    state.db.remove_local_folder(&path)
}

#[tauri::command]
fn remove_local_track(state: tauri::State<'_, AppState>, id: String) -> Result<(), String> {
    state.db.remove_local_track(&id)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CacheTrackReq {
    track_key: String,
    url: String,
    title: String,
    artist: String,
    #[serde(default)]
    album: String,
    cover: Option<String>,
    #[serde(default)]
    duration_ms: u64,
    #[serde(default)]
    source: String,
}

#[tauri::command]
async fn cache_track(
    state: tauri::State<'_, AppState>,
    req: CacheTrackReq,
) -> Result<CachedTrack, String> {
    let client = state.http.read().map_err(|e| e.to_string())?.clone();
    local_music::download_to_cache(
        &state.db,
        &client,
        req.track_key,
        req.url,
        req.title,
        req.artist,
        req.album,
        req.cover,
        req.duration_ms,
        req.source,
    )
    .await
}

#[tauri::command]
fn delete_cached_track(state: tauri::State<'_, AppState>, track_key: String) -> Result<(), String> {
    state.db.delete_cached_track(&track_key)
}

#[tauri::command]
fn get_storage_stats(state: tauri::State<'_, AppState>) -> Result<StorageStats, String> {
    local_music::get_storage_stats(&state.db)
}

#[tauri::command]
fn clear_cache(state: tauri::State<'_, AppState>) -> Result<(), String> {
    local_music::clear_cache(&state.db)
}

// ===== SYSTEM INTEGRATIONS =====
#[tauri::command]
fn set_autostart(enabled: bool) -> Result<bool, String> {
    system::set_autostart(enabled)
}

#[tauri::command]
fn get_autostart() -> bool {
    system::get_autostart()
}

#[tauri::command]
fn set_proxy(state: tauri::State<'_, AppState>, proxy_url: String) -> Result<bool, String> {
    let norm = system::normalize_proxy_url(&proxy_url);
    let new_client = system::build_http_client(Some(&norm))?;
    let new_nopool = system::build_http_nopool_client(Some(&norm))?;
    {
        let mut guard = state.http.write().map_err(|e| e.to_string())?;
        *guard = new_client;
    }
    {
        let mut guard = state.http_nopool.write().map_err(|e| e.to_string())?;
        *guard = new_nopool;
    }
    let _ = state.db.set_kv("proxyUrl", &norm);
    Ok(true)
}

#[tauri::command]
async fn test_proxy(proxy_url: String) -> Result<String, String> {
    let norm = system::normalize_proxy_url(&proxy_url);
    let client = system::build_http_client(Some(&norm))?;
    let r = client
        .get("https://api.ipify.org?format=json")
        .timeout(Duration::from_secs(10))
        .send()
        .await
        .map_err(|e| format!("Ошибка соединения: {e}"))?;
    let txt = r.text().await.unwrap_or_default();
    Ok(txt)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct DiscordUpdateReq {
    enabled: bool,
    #[serde(default)]
    client_id: String,
    #[serde(default)]
    title: String,
    #[serde(default)]
    artist: String,
    cover_url: Option<String>,
    #[serde(default)]
    playing: bool,
    #[serde(default)]
    elapsed_sec: f64,
    #[serde(default)]
    duration_sec: f64,
}

#[tauri::command]
async fn relaunch_as_admin(app: tauri::AppHandle) -> Result<(), String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let exe_esc = ps_escape(&exe.to_string_lossy());
    const CREATE_NO_WINDOW: u32 = 0x08000000;
    let status = std::process::Command::new("powershell.exe")
        .args([
            "-NoProfile",
            "-WindowStyle",
            "Hidden",
            "-Command",
            &format!("Start-Process -FilePath '{exe_esc}' -Verb RunAs"),
        ])
        .creation_flags(CREATE_NO_WINDOW)
        .status()
        .map_err(|e| e.to_string())?;
    if !status.success() {
        return Err("Запуск от имени администратора отменён".into());
    }
    let app_exit = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_millis(220)).await;
        app_exit.exit(0);
    });
    Ok(())
}

#[tauri::command]
async fn discord_update(state: tauri::State<'_, AppState>, req: DiscordUpdateReq) -> Result<String, String> {
    state.discord.update(
        req.enabled,
        &req.client_id,
        &req.title,
        &req.artist,
        req.cover_url.as_deref(),
        req.playing,
        req.elapsed_sec,
        req.duration_sec,
    )
}

fn parse_shortcut_str(raw: &str) -> Option<Shortcut> {
    let parts: Vec<String> = raw
        .split('+')
        .map(|s| s.trim().to_lowercase())
        .filter(|s| !s.is_empty())
        .collect();
    if parts.is_empty() {
        return None;
    }
    let mut mods = Modifiers::empty();
    let mut code: Option<Code> = None;
    for p in parts {
        match p.as_str() {
            "ctrl" | "control" => mods |= Modifiers::CONTROL,
            "alt" => mods |= Modifiers::ALT,
            "shift" => mods |= Modifiers::SHIFT,
            "super" | "meta" | "win" => mods |= Modifiers::SUPER,
            "mediaplaypause" => code = Some(Code::MediaPlayPause),
            "mediatracknext" => code = Some(Code::MediaTrackNext),
            "mediatrackprevious" => code = Some(Code::MediaTrackPrevious),
            "space" => code = Some(Code::Space),
            "arrowleft" | "left" => code = Some(Code::ArrowLeft),
            "arrowright" | "right" => code = Some(Code::ArrowRight),
            "arrowup" | "up" => code = Some(Code::ArrowUp),
            "arrowdown" | "down" => code = Some(Code::ArrowDown),
            "comma" | "," => code = Some(Code::Comma),
            "period" | "." => code = Some(Code::Period),
            "slash" | "/" => code = Some(Code::Slash),
            "minus" | "-" => code = Some(Code::Minus),
            "equal" | "=" => code = Some(Code::Equal),
            "bracketleft" | "[" => code = Some(Code::BracketLeft),
            "bracketright" | "]" => code = Some(Code::BracketRight),
            "f1" => code = Some(Code::F1),
            "f2" => code = Some(Code::F2),
            "f3" => code = Some(Code::F3),
            "f4" => code = Some(Code::F4),
            "f5" => code = Some(Code::F5),
            "f6" => code = Some(Code::F6),
            "f7" => code = Some(Code::F7),
            "f8" => code = Some(Code::F8),
            "f9" => code = Some(Code::F9),
            "f10" => code = Some(Code::F10),
            "f11" => code = Some(Code::F11),
            "f12" => code = Some(Code::F12),
            s if s.starts_with("key") && s.len() == 4 => {
                code = match s.chars().nth(3).unwrap() {
                    'a' => Some(Code::KeyA),
                    'b' => Some(Code::KeyB),
                    'c' => Some(Code::KeyC),
                    'd' => Some(Code::KeyD),
                    'e' => Some(Code::KeyE),
                    'f' => Some(Code::KeyF),
                    'g' => Some(Code::KeyG),
                    'h' => Some(Code::KeyH),
                    'i' => Some(Code::KeyI),
                    'j' => Some(Code::KeyJ),
                    'k' => Some(Code::KeyK),
                    'l' => Some(Code::KeyL),
                    'm' => Some(Code::KeyM),
                    'n' => Some(Code::KeyN),
                    'o' => Some(Code::KeyO),
                    'p' => Some(Code::KeyP),
                    'q' => Some(Code::KeyQ),
                    'r' => Some(Code::KeyR),
                    's' => Some(Code::KeyS),
                    't' => Some(Code::KeyT),
                    'u' => Some(Code::KeyU),
                    'v' => Some(Code::KeyV),
                    'w' => Some(Code::KeyW),
                    'x' => Some(Code::KeyX),
                    'y' => Some(Code::KeyY),
                    'z' => Some(Code::KeyZ),
                    _ => None,
                };
            }
            s if s.starts_with("digit") && s.len() == 6 => {
                code = match s.chars().nth(5).unwrap() {
                    '0' => Some(Code::Digit0),
                    '1' => Some(Code::Digit1),
                    '2' => Some(Code::Digit2),
                    '3' => Some(Code::Digit3),
                    '4' => Some(Code::Digit4),
                    '5' => Some(Code::Digit5),
                    '6' => Some(Code::Digit6),
                    '7' => Some(Code::Digit7),
                    '8' => Some(Code::Digit8),
                    '9' => Some(Code::Digit9),
                    _ => None,
                };
            }
            s if s.len() == 1 => {
                let ch = s.chars().next().unwrap();
                code = match ch {
                    'a' => Some(Code::KeyA),
                    'b' => Some(Code::KeyB),
                    'c' => Some(Code::KeyC),
                    'd' => Some(Code::KeyD),
                    'e' => Some(Code::KeyE),
                    'f' => Some(Code::KeyF),
                    'g' => Some(Code::KeyG),
                    'h' => Some(Code::KeyH),
                    'i' => Some(Code::KeyI),
                    'j' => Some(Code::KeyJ),
                    'k' => Some(Code::KeyK),
                    'l' => Some(Code::KeyL),
                    'm' => Some(Code::KeyM),
                    'n' => Some(Code::KeyN),
                    'o' => Some(Code::KeyO),
                    'p' => Some(Code::KeyP),
                    'q' => Some(Code::KeyQ),
                    'r' => Some(Code::KeyR),
                    's' => Some(Code::KeyS),
                    't' => Some(Code::KeyT),
                    'u' => Some(Code::KeyU),
                    'v' => Some(Code::KeyV),
                    'w' => Some(Code::KeyW),
                    'x' => Some(Code::KeyX),
                    'y' => Some(Code::KeyY),
                    'z' => Some(Code::KeyZ),
                    '0' => Some(Code::Digit0),
                    '1' => Some(Code::Digit1),
                    '2' => Some(Code::Digit2),
                    '3' => Some(Code::Digit3),
                    '4' => Some(Code::Digit4),
                    '5' => Some(Code::Digit5),
                    '6' => Some(Code::Digit6),
                    '7' => Some(Code::Digit7),
                    '8' => Some(Code::Digit8),
                    '9' => Some(Code::Digit9),
                    _ => None,
                };
            }
            _ => {}
        }
    }
    let c = code?;
    Some(Shortcut::new(if mods.is_empty() { None } else { Some(mods) }, c))
}

#[tauri::command]
fn set_global_hotkeys(
    app: tauri::AppHandle,
    state: tauri::State<'_, AppState>,
    bindings: HashMap<String, String>, // action ("toggle","next","prev") -> shortcut string
) -> Result<(), String> {
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();
    let mut map = state.hotkeys.lock().map_err(|e| e.to_string())?;
    map.bindings.clear();

    // Always keep hardware media keys working
    for (act, sc) in [
        ("toggle", Shortcut::new(None, Code::MediaPlayPause)),
        ("next", Shortcut::new(None, Code::MediaTrackNext)),
        ("prev", Shortcut::new(None, Code::MediaTrackPrevious)),
    ] {
        if gs.register(sc).is_ok() {
            map.bindings.insert(sc.id(), act.to_string());
        }
    }

    for (act, combo) in bindings {
        if let Some(sc) = parse_shortcut_str(&combo) {
            if gs.register(sc).is_ok() {
                map.bindings.insert(sc.id(), act);
            }
        }
    }
    Ok(())
}

#[tauri::command]
async fn set_overlay(
    app: tauri::AppHandle,
    state: tauri::State<'_, AppState>,
    cfg: OverlayConfig,
) -> Result<(), String> {
    *state.overlay_follow.lock().unwrap() = cfg.follow;
    *state.last_overlay_cfg.lock().unwrap() = Some(cfg.clone());

    if !cfg.is_active() {
        return system::destroy_overlay(&app);
    }

    if cfg.follow {
        if let Some(main_win) = app.get_webview_window("main") {
            let minimized = main_win.is_minimized().unwrap_or(false);
            let visible = main_win.is_visible().unwrap_or(true);
            if !minimized && visible {
                return system::hide_overlay(&app);
            }
        }
    }

    system::apply_overlay(&app, &cfg)
}

#[tauri::command]
async fn set_overlay_expanded(
    app: tauri::AppHandle,
    state: tauri::State<'_, AppState>,
    expanded: bool,
) -> Result<(), String> {
    let cfg_opt = state.last_overlay_cfg.lock().unwrap().clone();
    let Some(cfg) = cfg_opt else {
        return Ok(());
    };
    system::set_overlay_expanded(&app, &cfg, expanded)
}

#[tauri::command]
fn overlay_action(app: tauri::AppHandle, action: String, value: Option<f64>) {
    let _ = app.emit_to(
        "main",
        "overlay-action",
        serde_json::json!({
            "action": action,
            "value": value,
        }),
    );
}

#[tauri::command]
fn overlay_update(app: tauri::AppHandle, payload: serde_json::Value) {
    if let Some(w) = app.get_webview_window("overlay") {
        if w.is_visible().unwrap_or(false) {
            let _ = app.emit_to("overlay", "overlay-data", payload);
        }
    }
}

#[tauri::command]
fn get_gpu_accel_state(state: tauri::State<'_, AppState>) -> bool {
    state.gpu_accel_disabled
}

#[tauri::command]
fn relaunch_app(app: tauri::AppHandle) -> Result<(), String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    const CREATE_NO_WINDOW: u32 = 0x08000000;
    std::process::Command::new(&exe)
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
        .map_err(|e| format!("Не удалось перезапустить Nexory: {e}"))?;
    let app_exit = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_millis(160)).await;
        app_exit.exit(0);
    });
    Ok(())
}

fn extract_yandex_token(u: &tauri::Url) -> Option<String> {
    let mut sources: Vec<&str> = Vec::new();
    if let Some(f) = u.fragment() {
        sources.push(f);
    }
    if let Some(q) = u.query() {
        sources.push(q);
    }
    for s in sources {
        for pair in s.split('&') {
            if let Some(val) = pair.strip_prefix("access_token=") {
                let decoded = urlencoding::decode(val)
                    .map(|c| c.into_owned())
                    .unwrap_or_else(|_| val.to_string());
                let clean = decoded.trim().to_string();
                if clean.len() > 10 {
                    return Some(clean);
                }
            }
        }
    }
    None
}

fn extract_discord_app_id(u: &tauri::Url) -> Option<String> {
    if let Some(q) = u.query() {
        for pair in q.split('&') {
            if let Some(val) = pair.strip_prefix("app_id=") {
                let clean = val.trim();
                if clean.len() >= 17 && clean.len() <= 21 && clean.chars().all(|c| c.is_ascii_digit()) {
                    return Some(clean.to_string());
                }
            }
        }
    }
    let path = u.path();
    if let Some(rest) = path.strip_prefix("/developers/applications/") {
        let seg = rest.split('/').next().unwrap_or("");
        if seg.len() >= 17 && seg.len() <= 21 && seg.chars().all(|c| c.is_ascii_digit()) {
            return Some(seg.to_string());
        }
    }
    None
}

#[tauri::command]
async fn yandex_oauth_login(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(existing) = app.get_webview_window("yandex-auth") {
        let _ = existing.close();
        tokio::time::sleep(Duration::from_millis(120)).await;
    }
    let auth_url = "https://oauth.yandex.ru/authorize?response_type=token&client_id=23cabbbdc6cd418abb4b39c32c41195d"
        .parse::<tauri::Url>()
        .map_err(|e| e.to_string())?;

    let init_js = r#"
        (function() {
            var done = false;
            function check() {
                if (done) return;
                try {
                    var href = String(window.location.href || '');
                    var m = href.match(/[?#&]access_token=([^&#]+)/);
                    if (m && m[1] && m[1].length > 10) {
                        done = true;
                        window.location.replace('https://nexory.local/yandex-oauth-done?access_token=' + encodeURIComponent(m[1]));
                    }
                } catch (e) {}
            }
            check();
            setInterval(check, 300);
        })();
    "#;

    let app_nav = app.clone();
    let app_load = app.clone();
    let win = tauri::WebviewWindowBuilder::new(
        &app,
        "yandex-auth",
        tauri::WebviewUrl::External(auth_url),
    )
    .title("Вход в Яндекс Музыку")
    .inner_size(480.0, 700.0)
    .center()
    .resizable(true)
    .initialization_script(init_js)
    .on_navigation(move |nav_url| {
        if let Some(tok) = extract_yandex_token(nav_url) {
            let _ = app_nav.emit_to("main", "yandex-oauth-token", tok);
            let app_close = app_nav.clone();
            tauri::async_runtime::spawn(async move {
                tokio::time::sleep(Duration::from_millis(60)).await;
                if let Some(w) = app_close.get_webview_window("yandex-auth") {
                    let _ = w.close();
                }
            });
            return false;
        }
        true
    })
    .on_page_load(move |window, payload| {
        if let Some(tok) = extract_yandex_token(payload.url()) {
            let _ = app_load.emit_to("main", "yandex-oauth-token", tok);
            let _ = window.close();
        }
    })
    .build()
    .map_err(|e| e.to_string())?;

    let _ = win.set_focus();
    Ok(())
}

#[tauri::command]
async fn vk_oauth_login(
    app: tauri::AppHandle,
    state: tauri::State<'_, AppState>,
) -> Result<(), String> {
    if let Some(existing) = app.get_webview_window("vk-auth") {
        let _ = existing.close();
        tokio::time::sleep(Duration::from_millis(120)).await;
    }
    let auth_url = "https://oauth.vk.com/authorize?client_id=2685278&scope=audio,offline&redirect_uri=https://oauth.vk.com/blank.html&display=page&response_type=token&v=5.131"
        .parse::<tauri::Url>()
        .map_err(|e| e.to_string())?;

    let saved_proxy = get_saved_proxy(&state.db);
    let effective_proxy = match saved_proxy.as_deref() {
        Some(p) => system::ensure_webview_proxy_url(p).await,
        None => None,
    };
    let auth_dir = auth_webview_data_dir(effective_proxy.as_ref().map(|u| u.as_str()));

    let init_js = r#"
        (function() {
            var done = false;
            function injectHint() {
                if (!document.body || document.getElementById('nx-vk-oauth-hint')) return;
                var d = document.createElement('div');
                d.id = 'nx-vk-oauth-hint';
                d.style.cssText = 'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:999999;background:#0077FF;color:#fff;padding:10px 18px;border-radius:999px;font:600 12.5px/1.35 system-ui,-apple-system,sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.48);pointer-events:none;max-width:92vw;text-align:center;';
                d.textContent = 'Nexory: Войдите в VK и нажмите «Разрешить» — токен подхватится автоматически';
                document.body.appendChild(d);
            }
            function check() {
                if (done) return;
                try {
                    injectHint();
                    var href = String(window.location.href || '');
                    var m = href.match(/[?#&]access_token=([^&#]+)/);
                    if (m && m[1] && m[1].length > 16) {
                        done = true;
                        window.location.replace('https://nexory.local/vk-oauth-done?access_token=' + encodeURIComponent(m[1]));
                    }
                } catch (e) {}
            }
            check();
            setInterval(check, 300);
        })();
    "#;

    let app_nav = app.clone();
    let app_load = app.clone();
    let mut builder = tauri::WebviewWindowBuilder::new(
        &app,
        "vk-auth",
        tauri::WebviewUrl::External(auth_url),
    )
    .title("Вход в VK Музыку")
    .inner_size(500.0, 720.0)
    .center()
    .resizable(true)
    .data_directory(auth_dir)
    .additional_browser_args("--disable-quic")
    .initialization_script(init_js)
    .on_navigation(move |nav_url| {
        if let Some(tok) = extract_yandex_token(nav_url) {
            let _ = app_nav.emit_to("main", "vk-oauth-token", tok);
            let app_close = app_nav.clone();
            tauri::async_runtime::spawn(async move {
                tokio::time::sleep(Duration::from_millis(60)).await;
                if let Some(w) = app_close.get_webview_window("vk-auth") {
                    let _ = w.close();
                }
            });
            return false;
        }
        true
    })
    .on_page_load(move |window, payload| {
        if let Some(tok) = extract_yandex_token(payload.url()) {
            let _ = app_load.emit_to("main", "vk-oauth-token", tok);
            let _ = window.close();
        }
    });

    if let Some(p_url) = effective_proxy {
        builder = builder.proxy_url(p_url);
    }

    let win = builder.build().map_err(|e| e.to_string())?;
    let _ = win.set_focus();
    Ok(())
}

#[tauri::command]
async fn deezer_oauth_login(
    app: tauri::AppHandle,
    state: tauri::State<'_, AppState>,
) -> Result<(), String> {
    if let Some(existing) = app.get_webview_window("deezer-auth") {
        let _ = existing.close();
        tokio::time::sleep(Duration::from_millis(120)).await;
    }
    // Use /en/login/ directly so Deezer does NOT redirect to the /ru/ geo-block page!
    let login_url = "https://account.deezer.com/en/login/"
        .parse::<tauri::Url>()
        .map_err(|e| e.to_string())?;
    let cookie_url_main = "https://www.deezer.com/"
        .parse::<tauri::Url>()
        .map_err(|e| e.to_string())?;
    let cookie_url_acc = "https://account.deezer.com/"
        .parse::<tauri::Url>()
        .map_err(|e| e.to_string())?;

    let saved_proxy = get_saved_proxy(&state.db);
    let effective_proxy = match saved_proxy.as_deref() {
        Some(p) => system::ensure_webview_proxy_url(p).await,
        None => None,
    };
    let auth_dir = auth_webview_data_dir(effective_proxy.as_ref().map(|u| u.as_str()));

    let init_js = r#"
        (function() {
            function injectHint() {
                if (!document.body) return;
                var d = document.getElementById('nx-dz-oauth-hint');
                if (!d) {
                    d = document.createElement('div');
                    d.id = 'nx-dz-oauth-hint';
                    d.style.cssText = 'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:999999;background:#8B5CF6;color:#fff;padding:10px 18px;border-radius:999px;font:600 12.5px/1.35 system-ui,-apple-system,sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.48);pointer-events:none;max-width:92vw;text-align:center;';
                    document.body.appendChild(d);
                }
                var txt = (document.body.innerText || '').toLowerCase();
                if (txt.indexOf('not yet available in your country') !== -1 || txt.indexOf('недоступен в вашей стране') !== -1) {
                    d.style.background = '#ea580c';
                    d.textContent = 'Deezer ограничил вход с РФ IP — включи VPN/прокси в Настройках или вставь ARL вручную. Поиск Deezer работает и без входа!';
                } else {
                    d.style.background = '#8B5CF6';
                    d.textContent = 'Nexory: Войдите в аккаунт Deezer — сессия (ARL) подхватится автоматически';
                }
            }
            injectHint();
            setInterval(injectHint, 900);
        })();
    "#;

    let mut builder = tauri::WebviewWindowBuilder::new(
        &app,
        "deezer-auth",
        tauri::WebviewUrl::External(login_url),
    )
    .title("Вход в Deezer")
    .inner_size(500.0, 720.0)
    .center()
    .resizable(true)
    .data_directory(auth_dir)
    .additional_browser_args("--disable-quic")
    .initialization_script(init_js);

    if let Some(p_url) = effective_proxy {
        builder = builder.proxy_url(p_url);
    }

    let win = builder.build().map_err(|e| e.to_string())?;
    let _ = win.set_focus();

    // Poll HttpOnly `arl` cookie from both www.deezer.com and account.deezer.com!
    let app_poll = app.clone();
    tauri::async_runtime::spawn(async move {
        for _ in 0..450 {
            tokio::time::sleep(Duration::from_millis(650)).await;
            let Some(w) = app_poll.get_webview_window("deezer-auth") else {
                break;
            };
            let mut found_arl: Option<String> = None;
            for u in [&cookie_url_main, &cookie_url_acc] {
                if let Ok(cookies) = w.cookies_for_url(u.clone()) {
                    if let Some(c) = cookies.iter().find(|c| c.name() == "arl" && c.value().trim().len() >= 60) {
                        found_arl = Some(c.value().trim().to_string());
                        break;
                    }
                }
            }
            if let Some(arl) = found_arl {
                let _ = app_poll.emit_to("main", "deezer-arl-token", arl);
                tokio::time::sleep(Duration::from_millis(120)).await;
                let _ = w.close();
                break;
            }
        }
    });

    Ok(())
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SpotifySessionPayload {
    sp_dc: String,
    access_token: String,
    expires_at: u64,
    client_id: String,
}

fn parse_spotify_session_url(u: &tauri::Url) -> Option<(String, u64, String)> {
    if u.host_str() != Some("nexory.local") || u.path() != "/spotify-session-done" {
        return None;
    }
    let mut tok = String::new();
    let mut exp: u64 = 0;
    let mut cid = String::new();
    if let Some(q) = u.query() {
        for pair in q.split('&') {
            if let Some(v) = pair.strip_prefix("access_token=") {
                tok = urlencoding::decode(v).map(|c| c.into_owned()).unwrap_or_else(|_| v.to_string());
            } else if let Some(v) = pair.strip_prefix("expires_at=") {
                exp = v.parse::<u64>().unwrap_or(0);
            } else if let Some(v) = pair.strip_prefix("client_id=") {
                cid = urlencoding::decode(v).map(|c| c.into_owned()).unwrap_or_else(|_| v.to_string());
            }
        }
    }
    let clean = tok.trim().to_string();
    if clean.len() > 20 {
        Some((clean, exp, cid.trim().to_string()))
    } else {
        None
    }
}

fn spotify_capture_init_js(show_hint: bool) -> String {
    let hint_code = if show_hint {
        r#"
            function injectHint() {
                if (!document.body) return;
                var d = document.getElementById('nx-sp-oauth-hint');
                if (!d) {
                    d = document.createElement('div');
                    d.id = 'nx-sp-oauth-hint';
                    d.style.cssText = 'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:999999;background:#1ED760;color:#08160d;padding:10px 18px;border-radius:999px;font:700 12.5px/1.35 system-ui,-apple-system,sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.48);pointer-events:none;max-width:92vw;text-align:center;';
                    document.body.appendChild(d);
                }
                var href = String(window.location.href || '').toLowerCase();
                var txt = (document.body.innerText || '').toLowerCase();
                if (href.indexOf('why-not-available') !== -1 || txt.indexOf('not available in your country') !== -1 || txt.indexOf('недоступен в вашей стране') !== -1) {
                    d.style.background = '#ea580c';
                    d.style.color = '#fff';
                    d.textContent = 'Spotify ограничил вход с РФ IP — включи VPN или прокси в Настройках → Прокси (или введи Client ID:Secret — работает без VPN!)';
                } else {
                    d.style.background = '#1ED760';
                    d.style.color = '#08160d';
                    d.textContent = 'Nexory: Войдите в аккаунт Spotify — сессия подхватится автоматически';
                }
            }
            injectHint();
            setInterval(injectHint, 850);
        "#
    } else {
        ""
    };

    format!(
        r#"
        (function() {{
            var sentTok = '';
            function reportSession(tok, exp, cid, isAnon) {{
                if (!tok || typeof tok !== 'string' || tok.length < 24) return;
                if (isAnon === true) return;
                if (sentTok === tok) return;
                sentTok = tok;
                var q = 'access_token=' + encodeURIComponent(tok)
                    + '&expires_at=' + encodeURIComponent(String(Number(exp || 0) || (Date.now() + 3300000)))
                    + '&client_id=' + encodeURIComponent(String(cid || ''));
                try {{ window.location.href = 'https://nexory.local/spotify-session-done?' + q; }} catch (e) {{}}
            }}
            function tryObj(d) {{
                if (!d || typeof d !== 'object') return;
                if (d.accessToken && d.isAnonymous === false) {{
                    reportSession(d.accessToken, d.accessTokenExpirationTimestampMs, d.clientId, false);
                }} else if (d.access_token && d.isAnonymous !== true) {{
                    reportSession(d.access_token, Date.now() + Number(d.expires_in || 3600) * 1000, d.client_id || '', false);
                }}
            }}
            var origFetch = window.fetch;
            if (typeof origFetch === 'function') {{
                window.fetch = function() {{
                    var args = arguments;
                    var u = '';
                    try {{ u = typeof args[0] === 'string' ? args[0] : (args[0] && args[0].url ? args[0].url : ''); }} catch (e) {{}}
                    var p = origFetch.apply(this, args);
                    if (u && (u.indexOf('/api/token') !== -1 || u.indexOf('get_access_token') !== -1)) {{
                        p.then(function(res) {{
                            try {{ res.clone().json().then(tryObj).catch(function(){{}}); }} catch (e) {{}}
                        }}).catch(function(){{}});
                    }}
                    return p;
                }};
            }}
            try {{
                var origOpen = XMLHttpRequest.prototype.open;
                var origSend = XMLHttpRequest.prototype.send;
                XMLHttpRequest.prototype.open = function(m, u) {{
                    this.__nxUrl = String(u || '');
                    return origOpen.apply(this, arguments);
                }};
                XMLHttpRequest.prototype.send = function() {{
                    var self = this;
                    if (self.__nxUrl && (self.__nxUrl.indexOf('/api/token') !== -1 || self.__nxUrl.indexOf('get_access_token') !== -1)) {{
                        self.addEventListener('load', function() {{
                            try {{ tryObj(JSON.parse(self.responseText)); }} catch (e) {{}}
                        }});
                    }}
                    return origSend.apply(this, arguments);
                }};
            }} catch (e) {{}}
            function scanDom() {{
                try {{
                    var el = document.getElementById('session');
                    if (el && el.textContent) tryObj(JSON.parse(el.textContent));
                }} catch (e) {{}}
            }}
            scanDom();
            setInterval(scanDom, 700);
            {hint_code}
        }})();
    "#
    )
}

fn get_saved_proxy(db: &Database) -> Option<String> {
    if let Ok(Some(v)) = db.get_kv("proxyUrl") {
        let t = v.trim().to_string();
        if !t.is_empty() {
            return Some(t);
        }
    }
    if let Ok(Some(raw)) = db.get_kv("config") {
        if let Ok(val) = serde_json::from_str::<serde_json::Value>(&raw) {
            if let Some(p) = val.get("proxyUrl").and_then(|s| s.as_str()) {
                let t = p.trim().to_string();
                if !t.is_empty() {
                    return Some(t);
                }
            }
        }
    }
    None
}

fn auth_webview_data_dir(proxy: Option<&str>) -> PathBuf {
    let base = app_data_dir().join("auth-webview");
    let sub = match proxy.map(|s| s.trim()).filter(|s| !s.is_empty()) {
        Some(p) => {
            let mut h: u64 = 14695981039346656037;
            for b in p.as_bytes() {
                h ^= *b as u64;
                h = h.wrapping_mul(1099511628211);
            }
            base.join(format!("proxy-{h:016x}"))
        }
        None => base.join("direct"),
    };
    let _ = std::fs::create_dir_all(&sub);
    sub
}

fn parse_spotify_action_url(u: &tauri::Url) -> Option<String> {
    if u.host_str() != Some("nexory.local") || u.path() != "/spotify-action" {
        return None;
    }
    if let Some(q) = u.query() {
        for pair in q.split('&') {
            if let Some(v) = pair.strip_prefix("act=") {
                return Some(v.trim().to_string());
            }
        }
    }
    None
}

#[tauri::command]
async fn spotify_oauth_login(
    app: tauri::AppHandle,
    state: tauri::State<'_, AppState>,
) -> Result<(), String> {
    open_spotify_oauth_window(app, state.db.clone(), state.http.clone()).await
}

async fn open_spotify_oauth_window(
    app: tauri::AppHandle,
    db: Arc<Database>,
    http_lock: Arc<RwLock<reqwest::Client>>,
) -> Result<(), String> {
    if let Some(existing) = app.get_webview_window("spotify-auth") {
        let _ = existing.close();
        tokio::time::sleep(Duration::from_millis(120)).await;
    }
    // 1:1 Dotify Spotify cookie + web-player session login flow
    let login_url = "https://accounts.spotify.com/en/login?continue=https:%2F%2Fopen.spotify.com%2F"
        .parse::<tauri::Url>()
        .map_err(|e| e.to_string())?;
    let cookie_url_open = "https://open.spotify.com/"
        .parse::<tauri::Url>()
        .map_err(|e| e.to_string())?;
    let cookie_url_acc = "https://accounts.spotify.com/"
        .parse::<tauri::Url>()
        .map_err(|e| e.to_string())?;

    let saved_proxy = get_saved_proxy(&db);
    let effective_proxy = match saved_proxy.as_deref() {
        Some(p) => system::ensure_webview_proxy_url(p).await,
        None => None,
    };
    let auth_dir = auth_webview_data_dir(effective_proxy.as_ref().map(|u| u.as_str()));

    // Fast geo-block probe via reqwest (using configured proxy if set) so Russian IPs without VPN/proxy
    // never land on www.spotify.com's ERR_SSL_PROTOCOL_ERROR screen and get a clean Nexory help screen instead!
    let mut is_geo_blocked = false;
    let probe_client = http_lock.read().ok().map(|g| g.clone());
    if let Some(client) = probe_client {
        if let Ok(resp) = client
            .get("https://accounts.spotify.com/en/login")
            .timeout(Duration::from_secs(4))
            .send()
            .await
        {
            let final_u = resp.url().as_str().to_lowercase();
            if final_u.contains("why-not-available") {
                is_geo_blocked = true;
            }
        }
    }

    let captured = Arc::new(Mutex::new(SpotifySessionPayload::default()));
    let cap_nav = captured.clone();
    let app_nav = app.clone();

    let start_url = if is_geo_blocked {
        tauri::WebviewUrl::App("spotify-geo.html".into())
    } else {
        tauri::WebviewUrl::External(login_url)
    };

    let mut builder = tauri::WebviewWindowBuilder::new(
        &app,
        "spotify-auth",
        start_url,
    )
    .title("Вход в Spotify")
    .inner_size(500.0, 720.0)
    .center()
    .resizable(true)
    .data_directory(auth_dir)
    .additional_browser_args("--disable-quic")
    .initialization_script(&spotify_capture_init_js(!is_geo_blocked))
    .on_navigation(move |nav_url| {
        if let Some((tok, exp, cid)) = parse_spotify_session_url(nav_url) {
            if let Ok(mut g) = cap_nav.lock() {
                g.access_token = tok;
                g.expires_at = exp;
                g.client_id = cid;
            }
            return false;
        }
        if let Some(act) = parse_spotify_action_url(nav_url) {
            let app_act = app_nav.clone();
            tauri::async_runtime::spawn(async move {
                if let Some(w) = app_act.get_webview_window("spotify-auth") {
                    let _ = w.close();
                }
                let _ = app_act.emit_to("main", "spotify-auth-action", act);
            });
            return false;
        }
        if nav_url.as_str().to_lowercase().contains("why-not-available") {
            let app_geo = app_nav.clone();
            tauri::async_runtime::spawn(async move {
                if let Some(w) = app_geo.get_webview_window("spotify-auth") {
                    if let Ok(u) = "http://tauri.localhost/spotify-geo.html".parse::<tauri::Url>() {
                        let _ = w.navigate(u);
                    }
                }
            });
            return false;
        }
        true
    });

    if let Some(p_url) = effective_proxy {
        builder = builder.proxy_url(p_url);
    }

    let win = builder.build().map_err(|e| e.to_string())?;
    let _ = win.set_focus();

    if is_geo_blocked {
        return Ok(());
    }

    let app_poll = app.clone();
    let cap_poll = captured.clone();
    tauri::async_runtime::spawn(async move {
        let mut sp_dc_seen_ticks: u32 = 0;
        for _ in 0..500 {
            tokio::time::sleep(Duration::from_millis(550)).await;
            let Some(w) = app_poll.get_webview_window("spotify-auth") else {
                break;
            };
            let mut found_sp_dc: Option<String> = None;
            for u in [&cookie_url_open, &cookie_url_acc] {
                if let Ok(cookies) = w.cookies_for_url(u.clone()) {
                    if let Some(c) = cookies.iter().find(|c| c.name() == "sp_dc" && c.value().trim().len() >= 24) {
                        found_sp_dc = Some(c.value().trim().to_string());
                        break;
                    }
                }
            }
            let payload = {
                let mut g = cap_poll.lock().unwrap_or_else(|e| e.into_inner());
                if let Some(dc) = found_sp_dc {
                    g.sp_dc = dc;
                }
                g.clone()
            };

            let has_tok = !payload.access_token.is_empty();
            let has_dc = !payload.sp_dc.is_empty();
            if has_dc {
                sp_dc_seen_ticks += 1;
            }
            // Emit immediately once we have accessToken (ideally with sp_dc), or after ~4.5s if only sp_dc arrived
            if (has_tok && has_dc) || (has_tok && sp_dc_seen_ticks >= 2) || (has_dc && sp_dc_seen_ticks >= 9) {
                let _ = app_poll.emit_to("main", "spotify-oauth-session", payload);
                tokio::time::sleep(Duration::from_millis(120)).await;
                let _ = w.close();
                break;
            }
        }
    });

    Ok(())
}

#[tauri::command]
async fn spotify_refresh_session(
    app: tauri::AppHandle,
    state: tauri::State<'_, AppState>,
) -> Result<SpotifySessionPayload, String> {
    if let Some(existing) = app.get_webview_window("spotify-refresh") {
        let _ = existing.close();
        tokio::time::sleep(Duration::from_millis(80)).await;
    }
    let open_url = "https://open.spotify.com/"
        .parse::<tauri::Url>()
        .map_err(|e| e.to_string())?;
    let cookie_url_open = open_url.clone();

    let saved_proxy = get_saved_proxy(&state.db);
    let effective_proxy = match saved_proxy.as_deref() {
        Some(p) => system::ensure_webview_proxy_url(p).await,
        None => None,
    };
    let auth_dir = auth_webview_data_dir(effective_proxy.as_ref().map(|u| u.as_str()));

    let captured = Arc::new(Mutex::new(SpotifySessionPayload::default()));
    let cap_nav = captured.clone();

    let mut builder = tauri::WebviewWindowBuilder::new(
        &app,
        "spotify-refresh",
        tauri::WebviewUrl::External(open_url),
    )
    .title("Nexory Spotify Sync")
    .inner_size(640.0, 480.0)
    .visible(false)
    .skip_taskbar(true)
    .focused(false)
    .data_directory(auth_dir)
    .additional_browser_args("--disable-quic")
    .initialization_script(&spotify_capture_init_js(false))
    .on_navigation(move |nav_url| {
        if let Some((tok, exp, cid)) = parse_spotify_session_url(nav_url) {
            if let Ok(mut g) = cap_nav.lock() {
                g.access_token = tok;
                g.expires_at = exp;
                g.client_id = cid;
            }
            return false;
        }
        true
    });

    if let Some(p_url) = effective_proxy {
        builder = builder.proxy_url(p_url);
    }

    let win = builder.build().map_err(|e| e.to_string())?;

    let mut result = SpotifySessionPayload::default();
    for _ in 0..26 {
        tokio::time::sleep(Duration::from_millis(450)).await;
        if let Ok(cookies) = win.cookies_for_url(cookie_url_open.clone()) {
            if let Some(c) = cookies.iter().find(|c| c.name() == "sp_dc" && c.value().trim().len() >= 24) {
                if let Ok(mut g) = captured.lock() {
                    g.sp_dc = c.value().trim().to_string();
                }
            }
        }
        let snap = captured.lock().unwrap_or_else(|e| e.into_inner()).clone();
        if !snap.access_token.is_empty() {
            result = snap;
            break;
        }
    }
    let _ = win.close();
    if result.access_token.is_empty() {
        Err("Не удалось автоматически обновить сессию Spotify — нажми «Войти через Spotify» или проверь VPN/прокси".into())
    } else {
        Ok(result)
    }
}

#[tauri::command]
async fn discord_oauth_login(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(existing) = app.get_webview_window("discord-auth") {
        let _ = existing.close();
        tokio::time::sleep(Duration::from_millis(120)).await;
    }
    let portal_url = "https://discord.com/developers/applications"
        .parse::<tauri::Url>()
        .map_err(|e| e.to_string())?;

    let init_js = r#"
        (function() {
            var sent = false;
            function injectHint() {
                if (document.getElementById('nx-dc-oauth-hint') || !document.body) return;
                var d = document.createElement('div');
                d.id = 'nx-dc-oauth-hint';
                d.style.cssText = 'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:999999;background:#5865F2;color:#fff;padding:10px 18px;border-radius:999px;font:600 13px/1.35 system-ui,-apple-system,sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.48);pointer-events:none;max-width:92vw;text-align:center;';
                d.textContent = 'Nexory: Войдите в Discord и откройте любое приложение (или нажмите New Application → Nexory) — ID подхватится сам';
                document.body.appendChild(d);
            }
            function check() {
                if (sent) return;
                try {
                    injectHint();
                    var p = String(window.location.pathname || '');
                    var m = p.match(/\/developers\/applications\/(\d{17,21})(?:\/|$)/);
                    if (m && m[1]) {
                        sent = true;
                        window.location.replace('https://nexory.local/discord-app-done?app_id=' + encodeURIComponent(m[1]));
                    }
                } catch (e) {}
            }
            check();
            setInterval(check, 350);
        })();
    "#;

    let app_nav = app.clone();
    let app_load = app.clone();
    let win = tauri::WebviewWindowBuilder::new(
        &app,
        "discord-auth",
        tauri::WebviewUrl::External(portal_url),
    )
    .title("Подключение Discord — Nexory")
    .inner_size(980.0, 720.0)
    .center()
    .resizable(true)
    .initialization_script(init_js)
    .on_navigation(move |nav_url| {
        if let Some(app_id) = extract_discord_app_id(nav_url) {
            let _ = app_nav.emit_to("main", "discord-app-id", app_id);
            let app_close = app_nav.clone();
            tauri::async_runtime::spawn(async move {
                tokio::time::sleep(Duration::from_millis(60)).await;
                if let Some(w) = app_close.get_webview_window("discord-auth") {
                    let _ = w.close();
                }
            });
            return false;
        }
        true
    })
    .on_page_load(move |window, payload| {
        if let Some(app_id) = extract_discord_app_id(payload.url()) {
            let _ = app_load.emit_to("main", "discord-app-id", app_id);
            let _ = window.close();
        }
    })
    .build()
    .map_err(|e| e.to_string())?;

    let _ = win.set_focus();
    Ok(())
}

// ===== AUTO-UPDATER (GitHub Releases: Portable & NSIS 1-click self-update) =====
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct UpdateCheckResult {
    current_version: String,
    latest_version: String,
    has_update: bool,
    notes: String,
    release_url: String,
    setup_url: String,
    portable_url: String,
    is_portable: bool,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct UpdateProgressEvent {
    stage: String,
    pct: u32,
    downloaded_mb: f64,
    total_mb: f64,
}

fn parse_semver(raw: &str) -> (u32, u32, u32) {
    let clean = raw.trim().trim_start_matches(|c| c == 'v' || c == 'V');
    let main_part = clean.split('-').next().unwrap_or(clean);
    let mut it = main_part.split('.');
    let major = it.next().and_then(|s| s.parse::<u32>().ok()).unwrap_or(0);
    let minor = it.next().and_then(|s| s.parse::<u32>().ok()).unwrap_or(0);
    let patch = it.next().and_then(|s| s.parse::<u32>().ok()).unwrap_or(0);
    (major, minor, patch)
}

fn detect_is_portable() -> bool {
    let Ok(exe) = std::env::current_exe() else {
        return true;
    };
    let Some(dir) = exe.parent() else {
        return true;
    };
    !dir.join("uninstall.exe").exists()
}

#[tauri::command]
async fn check_app_update(state: tauri::State<'_, AppState>) -> Result<UpdateCheckResult, String> {
    let current = env!("CARGO_PKG_VERSION").to_string();
    let client = state
        .http
        .read()
        .map_err(|_| "http lock error".to_string())?
        .clone();

    let resp = client
        .get("https://api.github.com/repos/ioqeeqo-create/NexoryDesktop/releases/latest")
        .header("Accept", "application/vnd.github+json")
        .header("User-Agent", format!("NexoryDesktop/{current}"))
        .timeout(Duration::from_secs(12))
        .send()
        .await
        .map_err(|e| format!("Ошибка проверки обновлений: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("GitHub API HTTP {}", resp.status().as_u16()));
    }

    let body_text = resp
        .text()
        .await
        .map_err(|e| format!("Ошибка чтения ответа: {e}"))?;
    let val: serde_json::Value = serde_json::from_str(&body_text)
        .map_err(|e| format!("Ошибка разбора ответа: {e}"))?;

    let raw_tag = val["tag_name"].as_str().unwrap_or("").trim();
    let latest = raw_tag.trim_start_matches(|c| c == 'v' || c == 'V').to_string();
    let notes = val["body"].as_str().unwrap_or("").to_string();
    let release_url = val["html_url"]
        .as_str()
        .unwrap_or("https://github.com/ioqeeqo-create/NexoryDesktop/releases/latest")
        .to_string();

    let mut setup_url = String::new();
    let mut portable_url = String::new();
    if let Some(assets) = val["assets"].as_array() {
        for a in assets {
            let name = a["name"].as_str().unwrap_or("").to_lowercase();
            let dl = a["browser_download_url"].as_str().unwrap_or("").to_string();
            if dl.is_empty() {
                continue;
            }
            if name.ends_with(".exe") && (setup_url.is_empty() || name.contains("setup")) {
                setup_url = dl;
            } else if name.ends_with(".zip") && (portable_url.is_empty() || name.contains("portable")) {
                portable_url = dl;
            }
        }
    }

    let has_update = !latest.is_empty() && parse_semver(&latest) > parse_semver(&current);
    let is_portable = detect_is_portable();

    Ok(UpdateCheckResult {
        current_version: current,
        latest_version: latest,
        has_update,
        notes,
        release_url,
        setup_url,
        portable_url,
        is_portable,
    })
}

fn ps_escape(s: &str) -> String {
    s.replace('\'', "''")
}

#[tauri::command]
async fn install_app_update(
    app: tauri::AppHandle,
    state: tauri::State<'_, AppState>,
    download_url: String,
    is_portable: bool,
) -> Result<(), String> {
    let url_clean = download_url.trim().to_string();
    if !url_clean.starts_with("https://github.com/ioqeeqo-create/NexoryDesktop/")
        && !url_clean.starts_with("https://objects.githubusercontent.com/")
        && !url_clean.starts_with("https://release-assets.githubusercontent.com/")
    {
        return Err("Недопустимый источник обновления".into());
    }

    let current_exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let current_exe_str = current_exe.to_string_lossy().to_string();

    let tmp_dir = std::env::temp_dir().join("NexoryUpdate");
    let _ = std::fs::remove_dir_all(&tmp_dir);
    std::fs::create_dir_all(&tmp_dir).map_err(|e| format!("Не удалось создать папку обновления: {e}"))?;

    let is_zip = is_portable && url_clean.to_lowercase().ends_with(".zip");
    let file_path = tmp_dir.join(if is_zip { "Nexory-Portable.zip" } else { "Nexory-Setup.exe" });

    let client = state
        .http
        .read()
        .map_err(|_| "http lock error".to_string())?
        .clone();

    let _ = app.emit_to(
        "main",
        "update-progress",
        UpdateProgressEvent {
            stage: "downloading".into(),
            pct: 0,
            downloaded_mb: 0.0,
            total_mb: 0.0,
        },
    );

    let resp = client
        .get(&url_clean)
        .header("User-Agent", format!("NexoryDesktop/{}", env!("CARGO_PKG_VERSION")))
        .timeout(Duration::from_secs(300))
        .send()
        .await
        .map_err(|e| format!("Ошибка загрузки обновления: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("Сервер вернул HTTP {}", resp.status().as_u16()));
    }

    let total_bytes = resp.content_length().unwrap_or(0);
    let mut file = tokio::fs::File::create(&file_path)
        .await
        .map_err(|e| format!("Ошибка записи файла: {e}"))?;
    let mut stream = resp.bytes_stream();
    let mut downloaded: u64 = 0;
    let mut last_pct: u32 = 0;

    use tokio::io::AsyncWriteExt;
    while let Some(chunk) = stream.next().await {
        let data = chunk.map_err(|e| format!("Обрыв загрузки: {e}"))?;
        file.write_all(&data)
            .await
            .map_err(|e| format!("Ошибка записи на диск: {e}"))?;
        downloaded += data.len() as u64;
        let pct = if total_bytes > 0 {
            ((downloaded as f64 / total_bytes as f64) * 100.0).min(100.0) as u32
        } else {
            0
        };
        if pct >= last_pct + 2 || pct == 100 {
            last_pct = pct;
            let _ = app.emit_to(
                "main",
                "update-progress",
                UpdateProgressEvent {
                    stage: "downloading".into(),
                    pct,
                    downloaded_mb: (downloaded as f64) / (1024.0 * 1024.0),
                    total_mb: (total_bytes as f64) / (1024.0 * 1024.0),
                },
            );
        }
    }
    file.flush().await.map_err(|e| e.to_string())?;
    drop(file);

    let _ = app.emit_to(
        "main",
        "update-progress",
        UpdateProgressEvent {
            stage: "installing".into(),
            pct: 100,
            downloaded_mb: (downloaded as f64) / (1024.0 * 1024.0),
            total_mb: (total_bytes as f64) / (1024.0 * 1024.0),
        },
    );

    let pid = std::process::id();
    let script_path = tmp_dir.join("apply_update.ps1");
    let script = if is_zip {
        let ext_dir = tmp_dir.join("extracted");
        format!(
            "$ErrorActionPreference = 'SilentlyContinue'\r\n\
             Wait-Process -Id {pid} -Timeout 25\r\n\
             Start-Sleep -Milliseconds 400\r\n\
             Expand-Archive -Path '{zip}' -DestinationPath '{ext}' -Force\r\n\
             $newExe = Get-ChildItem -Path '{ext}' -Filter '*.exe' -Recurse | Select-Object -First 1\r\n\
             if ($newExe) {{ Copy-Item -Path $newExe.FullName -Destination '{exe}' -Force }}\r\n\
             Start-Process -FilePath '{exe}'\r\n\
             Start-Sleep -Seconds 2\r\n\
             Remove-Item -Path '{tmp}' -Recurse -Force\r\n",
            pid = pid,
            zip = ps_escape(&file_path.to_string_lossy()),
            ext = ps_escape(&ext_dir.to_string_lossy()),
            exe = ps_escape(&current_exe_str),
            tmp = ps_escape(&tmp_dir.to_string_lossy()),
        )
    } else {
        format!(
            "$ErrorActionPreference = 'SilentlyContinue'\r\n\
             Wait-Process -Id {pid} -Timeout 25\r\n\
             Start-Sleep -Milliseconds 350\r\n\
             Start-Process -FilePath '{setup}' -ArgumentList '/S' -Wait\r\n\
             Start-Sleep -Milliseconds 400\r\n\
             if (Test-Path '{exe}') {{ Start-Process -FilePath '{exe}' }}\r\n\
             Start-Sleep -Seconds 2\r\n\
             Remove-Item -Path '{tmp}' -Recurse -Force\r\n",
            pid = pid,
            setup = ps_escape(&file_path.to_string_lossy()),
            exe = ps_escape(&current_exe_str),
            tmp = ps_escape(&tmp_dir.to_string_lossy()),
        )
    };

    std::fs::write(&script_path, script.as_bytes())
        .map_err(|e| format!("Не удалось подготовить скрипт установки: {e}"))?;

    const CREATE_NO_WINDOW: u32 = 0x08000000;
    std::process::Command::new("powershell.exe")
        .args([
            "-NoProfile",
            "-ExecutionPolicy",
            "Bypass",
            "-WindowStyle",
            "Hidden",
            "-File",
            &script_path.to_string_lossy(),
        ])
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
        .map_err(|e| format!("Не удалось запустить установщик: {e}"))?;

    let app_exit = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_millis(280)).await;
        app_exit.exit(0);
    });

    Ok(())
}

fn app_data_dir() -> PathBuf {
    if let Ok(appdata) = std::env::var("APPDATA") {
        return PathBuf::from(appdata).join("Nexory");
    }
    PathBuf::from(".").join("NexoryData")
}

fn main() {
    let data_dir = app_data_dir();
    let db = Arc::new(Database::open(data_dir).expect("Failed to open Nexory SQLite DB"));

    // Apply WebView2 flags (--disable-quic avoids ERR_SSL_PROTOCOL_ERROR on RU ISPs/DPI; optional 0% GPU mode)
    let gpu_accel_disabled = db
        .get_kv("config")
        .ok()
        .flatten()
        .and_then(|raw| serde_json::from_str::<serde_json::Value>(&raw).ok())
        .and_then(|v| v.get("optDisableGpuAccel").and_then(|b| b.as_bool()))
        .unwrap_or(false);
    let mut extra_wv_args = vec!["--disable-quic"];
    if gpu_accel_disabled {
        extra_wv_args.push("--disable-gpu");
        extra_wv_args.push("--disable-gpu-compositing");
    }
    let existing = std::env::var("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS").unwrap_or_default();
    let next_args = if existing.trim().is_empty() {
        extra_wv_args.join(" ")
    } else {
        format!("{} {}", existing.trim(), extra_wv_args.join(" "))
    };
    std::env::set_var("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS", next_args);

    let saved_proxy = get_saved_proxy(&db);
    let http_client = system::build_http_client(saved_proxy.as_deref())
        .or_else(|_| system::build_http_client(None))
        .expect("Failed to build reqwest client");
    let http_nopool_client = system::build_http_nopool_client(saved_proxy.as_deref())
        .or_else(|_| system::build_http_nopool_client(None))
        .expect("Failed to build reqwest nopool client");
    let http = Arc::new(RwLock::new(http_client));
    let http_nopool = Arc::new(RwLock::new(http_nopool_client));

    let rt = tokio::runtime::Runtime::new().expect("tokio runtime");
    let proxy = rt
        .block_on(AudioProxy::start(http.clone(), http_nopool.clone()))
        .expect("Failed to start local audio proxy");
    // Keep runtime alive in background thread so TcpListener keeps serving
    std::thread::spawn(move || {
        rt.block_on(std::future::pending::<()>());
    });

    let mut initial_hotkeys = HashMap::new();
    let sc_play = Shortcut::new(None, Code::MediaPlayPause);
    let sc_next = Shortcut::new(None, Code::MediaTrackNext);
    let sc_prev = Shortcut::new(None, Code::MediaTrackPrevious);
    initial_hotkeys.insert(sc_play.id(), "toggle".to_string());
    initial_hotkeys.insert(sc_next.id(), "next".to_string());
    initial_hotkeys.insert(sc_prev.id(), "prev".to_string());

    tauri::Builder::default()
        .manage(AppState {
            is_mini: Mutex::new(false),
            minimize_to_tray: Mutex::new(true),
            saved_size: Mutex::new(None),
            saved_pos: Mutex::new(None),
            saved_mini_size: Mutex::new(None),
            always_on_top: Mutex::new(false),
            overlay_follow: Mutex::new(false),
            last_overlay_cfg: Mutex::new(None),
            http,
            http_nopool,
            db,
            proxy,
            discord: DiscordState::new(),
            hotkeys: Mutex::new(HotkeyMap {
                bindings: initial_hotkeys,
            }),
            gpu_accel_disabled,
        })
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(move |app, shortcut, event| {
                    if event.state() != ShortcutState::Pressed {
                        return;
                    }
                    if let Some(st) = app.try_state::<AppState>() {
                        if let Ok(hk) = st.hotkeys.lock() {
                            if let Some(act) = hk.bindings.get(&shortcut.id()) {
                                let _ = app.emit("media-key", act.clone());
                            }
                        }
                    }
                })
                .build(),
        )
        .on_window_event(|window, event| {
            match event {
                WindowEvent::DragDrop(DragDropEvent::Drop { paths, .. }) => {
                    let list: Vec<String> = paths
                        .iter()
                        .map(|p| p.to_string_lossy().to_string())
                        .collect();
                    let _ = window.emit("files-dropped", list);
                }
                WindowEvent::Focused(focused) if window.label() == "main" => {
                    let _ = window.emit("win-focus", *focused);
                    sync_overlay_follow(window.app_handle());
                }
                WindowEvent::Resized(_) | WindowEvent::Moved(_)
                    if window.label() == "main" =>
                {
                    sync_overlay_follow(window.app_handle());
                }
                _ => {}
            }
        })
        .setup(|app| {
            if let Some(main_win) = app.get_webview_window("main") {
                system::disable_dwm_border(&main_win);
            }
            let show_i = MenuItem::with_id(app, "show", "Открыть Nexory", true, None::<&str>)?;
            let play_i = MenuItem::with_id(app, "toggle", "Плей / Пауза", true, None::<&str>)?;
            let next_i = MenuItem::with_id(app, "next", "Следующий трек", true, None::<&str>)?;
            let prev_i = MenuItem::with_id(app, "prev", "Предыдущий трек", true, None::<&str>)?;
            let quit_i = MenuItem::with_id(app, "quit", "Выход", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_i, &play_i, &next_i, &prev_i, &quit_i])?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("Nexory")
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => {
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.show();
                            let _ = w.unminimize();
                            let _ = w.set_focus();
                            sync_overlay_follow(app);
                        }
                    }
                    "toggle" => {
                        let _ = app.emit("media-key", "toggle");
                    }
                    "next" => {
                        let _ = app.emit("media-key", "next");
                    }
                    "prev" => {
                        let _ = app.emit("tray-action", "prev");
                    }
                    "quit" => {
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.show();
                            let _ = w.unminimize();
                            let _ = w.set_focus();
                            sync_overlay_follow(app);
                        }
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }
            let _ = tray_builder.build(app)?;

            let gs = app.global_shortcut();
            let _ = gs.register(Shortcut::new(None, Code::MediaPlayPause));
            let _ = gs.register(Shortcut::new(None, Code::MediaTrackNext));
            let _ = gs.register(Shortcut::new(None, Code::MediaTrackPrevious));

            // Reliable lightweight watcher for overlay_follow (catches Win+D, taskbar minimize, tray hide)
            let watch_app = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                loop {
                    tokio::time::sleep(Duration::from_millis(500)).await;
                    sync_overlay_follow_now(&watch_app);
                }
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            http_request,
            win_action,
            set_tray_behavior,
            get_proxy_port,
            register_stream_url,
            register_hls_url,
            get_file_url,
            get_asset_url,
            db_snapshot,
            db_set_kv,
            pick_audio_files,
            pick_music_folder,
            pick_custom_file,
            pick_custom_files,
            read_text_file,
            file_exists,
            save_preset_media,
            export_text_file,
            scan_local_paths,
            remove_local_folder,
            remove_local_track,
            cache_track,
            delete_cached_track,
            get_storage_stats,
            clear_cache,
            set_autostart,
            get_autostart,
            set_proxy,
            test_proxy,
            discord_update,
            relaunch_as_admin,
            set_global_hotkeys,
            set_overlay,
            set_overlay_expanded,
            overlay_action,
            overlay_update,
            get_gpu_accel_state,
            relaunch_app,
            yandex_oauth_login,
            vk_oauth_login,
            deezer_oauth_login,
            spotify_oauth_login,
            spotify_refresh_session,
            discord_oauth_login,
            check_app_update,
            install_app_update
        ])
        .run(tauri::generate_context!())
        .expect("error while running Nexory");
}
