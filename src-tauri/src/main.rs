#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use reqwest::header::{HeaderMap, HeaderName, HeaderValue};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Mutex;
use std::time::Duration;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Emitter, LogicalSize, Manager, PhysicalPosition, PhysicalSize};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Shortcut, ShortcutState};

struct AppState {
    is_mini: Mutex<bool>,
    saved_size: Mutex<Option<PhysicalSize<u32>>>,
    saved_pos: Mutex<Option<PhysicalPosition<i32>>>,
    http: reqwest::Client,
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

    let mut builder = state
        .http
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
        }
        "maximize" => {
            if window.is_maximized().unwrap_or(false) {
                let _ = window.unmaximize();
            } else {
                let _ = window.maximize();
            }
        }
        "close" => {
            let _ = window.hide();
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
                let _ = window.set_min_size(Some(LogicalSize::new(340.0, 84.0)));
                let _ = window.set_size(LogicalSize::new(376.0, 92.0));
                let _ = window.set_always_on_top(true);
                let _ = window.set_resizable(false);
            } else {
                let _ = window.set_always_on_top(false);
                let _ = window.set_resizable(true);
                let _ = window.set_min_size(Some(LogicalSize::new(900.0, 600.0)));
                if let Some(sz) = *state.saved_size.lock().unwrap() {
                    let _ = window.set_size(sz);
                } else {
                    let _ = window.set_size(LogicalSize::new(1220.0, 800.0));
                }
                if let Some(pos) = *state.saved_pos.lock().unwrap() {
                    let _ = window.set_position(pos);
                }
            }
            return *mini;
        }
        _ => {}
    }
    *state.is_mini.lock().unwrap()
}

fn main() {
    let client = reqwest::Client::builder()
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Nexory/1.0")
        .build()
        .expect("Failed to build reqwest client");

    let sc_play = Shortcut::new(None, Code::MediaPlayPause);
    let sc_next = Shortcut::new(None, Code::MediaTrackNext);
    let sc_prev = Shortcut::new(None, Code::MediaTrackPrevious);

    tauri::Builder::default()
        .manage(AppState {
            is_mini: Mutex::new(false),
            saved_size: Mutex::new(None),
            saved_pos: Mutex::new(None),
            http: client,
        })
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(move |app, shortcut, event| {
                    if event.state() != ShortcutState::Pressed {
                        return;
                    }
                    let key = if shortcut == &sc_play {
                        "toggle"
                    } else if shortcut == &sc_next {
                        "next"
                    } else if shortcut == &sc_prev {
                        "prev"
                    } else {
                        return;
                    };
                    let _ = app.emit("media-key", key);
                })
                .build(),
        )
        .setup(|app| {
            let show_i = MenuItem::with_id(app, "show", "Открыть Nexory", true, None::<&str>)?;
            let play_i = MenuItem::with_id(app, "toggle", "Плей / Пауза", true, None::<&str>)?;
            let next_i = MenuItem::with_id(app, "next", "Следующий трек", true, None::<&str>)?;
            let quit_i = MenuItem::with_id(app, "quit", "Выход", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_i, &play_i, &next_i, &quit_i])?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("Nexory")
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => {
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.show();
                            let _ = w.set_focus();
                        }
                    }
                    "toggle" => {
                        let _ = app.emit("media-key", "toggle");
                    }
                    "next" => {
                        let _ = app.emit("media-key", "next");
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
                            let _ = w.set_focus();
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

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![http_request, win_action])
        .run(tauri::generate_context!())
        .expect("error while running Nexory");
}
