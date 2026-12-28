#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod audio_proxy;
mod db;
mod local_music;
mod system;

use audio_proxy::AudioProxy;
use db::{CachedTrack, Database, DbSnapshot, LocalTrack};
use local_music::StorageStats;
use reqwest::header::{HeaderMap, HeaderName, HeaderValue};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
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
    db: Arc<Database>,
    proxy: AudioProxy,
    discord: DiscordState,
    hotkeys: Mutex<HotkeyMap>,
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
            let text = res.text().await.unwrap_or_default();
            let json = serde_json::from_str::<serde_json::Value>(&text).ok();
            Ok(HttpResponse {
                ok,
                status,
                text,
                json,
                error: None,
            })
        }
        Err(e) => Ok(HttpResponse {
            ok: false,
            status: 0,
            text: String::new(),
            json: None,
            error: Some(e.to_string()),
        }),
    }
}

#[tauri::command]
fn win_action(
    app: tauri::AppHandle,
    window: tauri::WebviewWindow,
    state: tauri::State<'_, AppState>,
    action: String,
) -> bool {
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
            let to_tray = *state.minimize_to_tray.lock().unwrap();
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
            let mut mini = state.is_mini.lock().unwrap();
            *mini = !*mini;
            if *mini {
                if let Ok(sz) = window.outer_size() {
                    *state.saved_size.lock().unwrap() = Some(sz);
                }
                if let Ok(pos) = window.outer_position() {
                    *state.saved_pos.lock().unwrap() = Some(pos);
                }
                let _ = window.unmaximize();
                let _ = window.set_resizable(true);
                let _ = window.set_min_size(Some(LogicalSize::new(200.0, 72.0)));
                let (mw, mh) = state.saved_mini_size.lock().unwrap().unwrap_or((392, 96));
                let _ = window.set_size(LogicalSize::new(mw as f64, mh as f64));
                let _ = window.set_always_on_top(true);
            } else {
                if let (Ok(sz), Ok(sf)) = (window.inner_size(), window.scale_factor()) {
                    let lw = ((sz.width as f64) / sf).round().max(200.0) as u32;
                    let lh = ((sz.height as f64) / sf).round().max(72.0) as u32;
                    *state.saved_mini_size.lock().unwrap() = Some((lw, lh));
                }
                let aot = *state.always_on_top.lock().unwrap();
                let _ = window.set_always_on_top(aot);
                let _ = window.set_resizable(true);
                let _ = window.set_min_size(Some(LogicalSize::new(920.0, 620.0)));
                if let Some(sz) = *state.saved_size.lock().unwrap() {
                    let _ = window.set_size(sz);
                } else {
                    let _ = window.set_size(LogicalSize::new(1240.0, 820.0));
                }
                if let Some(pos) = *state.saved_pos.lock().unwrap() {
                    let _ = window.set_position(pos);
                }
            }
            return *mini;
        }
        "set-mini-layout:wide" | "set-mini-layout:square" | "set-mini-layout:tall" => {
            let (w, h) = match action.as_str() {
                "set-mini-layout:square" => (260u32, 260u32),
                "set-mini-layout:tall" => (260u32, 380u32),
                _ => (392u32, 96u32),
            };
            *state.saved_mini_size.lock().unwrap() = Some((w, h));
            if *state.is_mini.lock().unwrap() {
                let _ = window.set_size(LogicalSize::new(w as f64, h as f64));
            }
        }
        "set-always-on-top:true" | "set-always-on-top:false" => {
            let enabled = action.ends_with(":true");
            *state.always_on_top.lock().unwrap() = enabled;
            if !*state.is_mini.lock().unwrap() {
                let _ = window.set_always_on_top(enabled);
            }
            let _ = app.emit_to("main", "always-on-top", enabled);
            return enabled;
        }
        "get-always-on-top" => {
            return *state.always_on_top.lock().unwrap();
        }
        _ => {}
    }
    *state.is_mini.lock().unwrap()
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
    let new_client = system::build_http_client(Some(&proxy_url))?;
    let mut guard = state.http.write().map_err(|e| e.to_string())?;
    *guard = new_client;
    let _ = state.db.set_kv("proxyUrl", &proxy_url);
    Ok(true)
}

#[tauri::command]
async fn test_proxy(proxy_url: String) -> Result<String, String> {
    let client = system::build_http_client(Some(&proxy_url))?;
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
        return system::hide_overlay(&app);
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
    let _ = app.emit_to("overlay", "overlay-data", payload);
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

fn app_data_dir() -> PathBuf {
    if let Ok(appdata) = std::env::var("APPDATA") {
        return PathBuf::from(appdata).join("Nexory");
    }
    PathBuf::from(".").join("NexoryData")
}

fn main() {
    let data_dir = app_data_dir();
    let db = Arc::new(Database::open(data_dir).expect("Failed to open Nexory SQLite DB"));

    let saved_proxy = db.get_kv("proxyUrl").ok().flatten();
    let http_client = system::build_http_client(saved_proxy.as_deref())
        .or_else(|_| system::build_http_client(None))
        .expect("Failed to build reqwest client");
    let http = Arc::new(RwLock::new(http_client));

    let rt = tokio::runtime::Runtime::new().expect("tokio runtime");
    let proxy = rt
        .block_on(AudioProxy::start(http.clone()))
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
            db,
            proxy,
            discord: DiscordState::new(),
            hotkeys: Mutex::new(HotkeyMap {
                bindings: initial_hotkeys,
            }),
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
                WindowEvent::Resized(_) | WindowEvent::Moved(_) | WindowEvent::Focused(_)
                    if window.label() == "main" =>
                {
                    sync_overlay_follow(window.app_handle());
                }
                _ => {}
            }
        })
        .setup(|app| {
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
            get_file_url,
            get_asset_url,
            db_snapshot,
            db_set_kv,
            pick_audio_files,
            pick_music_folder,
            pick_custom_file,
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
            set_global_hotkeys,
            set_overlay,
            set_overlay_expanded,
            overlay_action,
            overlay_update,
            yandex_oauth_login,
            discord_oauth_login
        ])
        .run(tauri::generate_context!())
        .expect("error while running Nexory");
}
