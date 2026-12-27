use discord_rich_presence::{activity, DiscordIpc, DiscordIpcClient};
use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{Emitter, LogicalPosition, LogicalSize, Manager, WebviewUrl, WebviewWindowBuilder};
use winreg::enums::*;
use winreg::RegKey;

pub struct DiscordState {
    client: Mutex<Option<(String, DiscordIpcClient)>>,
}

impl DiscordState {
    pub fn new() -> Self {
        Self {
            client: Mutex::new(None),
        }
    }

    pub fn update(
        &self,
        enabled: bool,
        client_id: &str,
        title: &str,
        artist: &str,
        cover_url: Option<&str>,
        playing: bool,
        elapsed_sec: f64,
        duration_sec: f64,
    ) -> Result<String, String> {
        let mut guard = self.client.lock().map_err(|e| e.to_string())?;
        if !enabled || client_id.trim().is_empty() {
            if let Some((_, mut c)) = guard.take() {
                let _ = c.clear_activity();
                let _ = c.close();
            }
            return Ok("disabled".into());
        }

        let need_new = match guard.as_ref() {
            Some((id, _)) => id != client_id.trim(),
            None => true,
        };
        if need_new {
            if let Some((_, mut old)) = guard.take() {
                let _ = old.close();
            }
            let mut c = DiscordIpcClient::new(client_id.trim()).map_err(|e| e.to_string())?;
            c.connect().map_err(|e| format!("Discord IPC: {e}"))?;
            *guard = Some((client_id.trim().to_string(), c));
        }

        let Some((_, ref mut c)) = *guard else {
            return Ok("not_connected".into());
        };

        if title.trim().is_empty() {
            let _ = c.clear_activity();
            return Ok("cleared".into());
        }

        let details_str = title.to_string();
        let state_str = if playing {
            artist.to_string()
        } else {
            format!("{artist} (Пауза)")
        };

        let mut act = activity::Activity::new()
            .details(&details_str)
            .state(&state_str);

        let cover_owned = cover_url
            .filter(|u| u.starts_with("https://") || u.starts_with("http://"))
            .map(|s| s.to_string());
        if let Some(ref img) = cover_owned {
            act = act.assets(
                activity::Assets::new()
                    .large_image(img)
                    .large_text("Nexory"),
            );
        }

        if playing && duration_sec > 1.0 {
            let now = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|d| d.as_secs() as i64)
                .unwrap_or(0);
            let start = now - (elapsed_sec.max(0.0) as i64);
            let end = start + (duration_sec.max(1.0) as i64);
            act = act.timestamps(activity::Timestamps::new().start(start).end(end));
        }

        if let Err(e) = c.set_activity(act) {
            // Reconnect once if Discord restarted
            let _ = c.reconnect();
            return Err(format!("Discord RPC: {e}"));
        }

        Ok("connected".into())
    }
}

pub fn set_autostart(enabled: bool) -> Result<bool, String> {
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let (key, _) = hkcu
        .create_subkey(r"Software\Microsoft\Windows\CurrentVersion\Run")
        .map_err(|e| e.to_string())?;
    if enabled {
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        let val = format!("\"{}\"", exe.to_string_lossy());
        key.set_value("Nexory", &val).map_err(|e| e.to_string())?;
        Ok(true)
    } else {
        let _ = key.delete_value("Nexory");
        Ok(false)
    }
}

pub fn get_autostart() -> bool {
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    if let Ok(key) = hkcu.open_subkey(r"Software\Microsoft\Windows\CurrentVersion\Run") {
        let v: Result<String, _> = key.get_value("Nexory");
        return v.is_ok();
    }
    false
}

pub fn build_http_client(proxy_url: Option<&str>) -> Result<reqwest::Client, String> {
    let mut b = reqwest::Client::builder()
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Nexory/1.1")
        .connect_timeout(Duration::from_secs(12));
    if let Some(raw) = proxy_url {
        let trimmed = raw.trim();
        if !trimmed.is_empty() {
            let proxy = reqwest::Proxy::all(trimmed).map_err(|e| format!("Некорректный прокси: {e}"))?;
            b = b.proxy(proxy);
        }
    }
    b.build().map_err(|e| e.to_string())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OverlayConfig {
    pub enabled: bool,
    #[serde(default = "default_pos")]
    pub position: String, // top-right | top-left | bottom-right | bottom-left
    #[serde(default = "default_opacity")]
    pub opacity: f64,
    #[serde(default = "default_w")]
    pub width: f64,
    #[serde(default = "default_h")]
    pub height: f64,
}

fn default_pos() -> String {
    "top-right".into()
}
fn default_opacity() -> f64 {
    0.88
}
fn default_w() -> f64 {
    340.0
}
fn default_h() -> f64 {
    64.0
}

pub fn apply_overlay(app: &tauri::AppHandle, cfg: &OverlayConfig) -> Result<(), String> {
    if !cfg.enabled {
        if let Some(w) = app.get_webview_window("overlay") {
            let _ = w.hide();
        }
        return Ok(());
    }

    let w = cfg.width.clamp(240.0, 520.0);
    let h = cfg.height.clamp(48.0, 120.0);

    let win = if let Some(existing) = app.get_webview_window("overlay") {
        existing
    } else {
        WebviewWindowBuilder::new(app, "overlay", WebviewUrl::App("overlay.html".into()))
            .title("Nexory Overlay")
            .inner_size(w, h)
            .decorations(false)
            .transparent(true)
            .always_on_top(true)
            .skip_taskbar(true)
            .resizable(false)
            .focused(false)
            .build()
            .map_err(|e| e.to_string())?
    };

    let _ = win.set_size(LogicalSize::new(w, h));
    let _ = win.set_always_on_top(true);
    let _ = win.set_ignore_cursor_events(true);

    // Position on primary monitor
    if let Ok(Some(mon)) = win.primary_monitor() {
        let sf = mon.scale_factor();
        let sw = (mon.size().width as f64) / sf;
        let sh = (mon.size().height as f64) / sf;
        let pad = 18.0;
        let (x, y) = match cfg.position.as_str() {
            "top-left" => (pad, pad),
            "bottom-left" => (pad, sh - h - 56.0),
            "bottom-right" => (sw - w - pad, sh - h - 56.0),
            _ => (sw - w - pad, pad),
        };
        let _ = win.set_position(LogicalPosition::new(x, y));
    }

    let _ = win.show();
    let _ = app.emit_to(
        "overlay",
        "overlay-data",
        serde_json::json!({ "opacity": cfg.opacity }),
    );
    Ok(())
}
