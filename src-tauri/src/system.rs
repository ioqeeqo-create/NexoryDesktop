use serde::{Deserialize, Serialize};
use std::fs::{File, OpenOptions};
use std::io::{ErrorKind, Read, Write};
use std::sync::{LazyLock, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{Emitter, LogicalPosition, LogicalSize, Manager, WebviewUrl, WebviewWindowBuilder};
use winreg::enums::*;
use winreg::RegKey;

struct RawDiscordIpc {
    pipe: File,
    username: String,
}

impl RawDiscordIpc {
    fn write_frame(&mut self, opcode: u32, json_body: &str) -> std::io::Result<()> {
        let bytes = json_body.as_bytes();
        let mut buf = Vec::with_capacity(8 + bytes.len());
        buf.extend_from_slice(&opcode.to_le_bytes());
        buf.extend_from_slice(&(bytes.len() as u32).to_le_bytes());
        buf.extend_from_slice(bytes);
        self.pipe.write_all(&buf)?;
        self.pipe.flush()
    }

    fn read_frame(&mut self) -> std::io::Result<(u32, String)> {
        let mut hdr = [0u8; 8];
        self.pipe.read_exact(&mut hdr)?;
        let op = u32::from_le_bytes([hdr[0], hdr[1], hdr[2], hdr[3]]);
        let len = u32::from_le_bytes([hdr[4], hdr[5], hdr[6], hdr[7]]) as usize;
        if len > 1024 * 1024 {
            return Err(std::io::Error::new(ErrorKind::InvalidData, "frame too large"));
        }
        let mut body = vec![0u8; len];
        self.pipe.read_exact(&mut body)?;
        Ok((op, String::from_utf8_lossy(&body).to_string()))
    }

    fn connect(client_id: &str) -> Result<Self, &'static str> {
        let mut saw_perm_denied = false;
        let mut opened: Option<File> = None;
        for i in 0..10 {
            let path = format!(r"\\.\pipe\discord-ipc-{i}");
            match OpenOptions::new().read(true).write(true).open(&path) {
                Ok(f) => {
                    opened = Some(f);
                    break;
                }
                Err(e) => {
                    if e.kind() == ErrorKind::PermissionDenied || e.raw_os_error() == Some(5) {
                        saw_perm_denied = true;
                    }
                }
            }
        }
        let Some(pipe) = opened else {
            return Err(if saw_perm_denied { "admin_required" } else { "not_running" });
        };

        let mut ipc = RawDiscordIpc {
            pipe,
            username: String::new(),
        };
        let hs = serde_json::json!({ "v": 1, "client_id": client_id.trim() }).to_string();
        if ipc.write_frame(0, &hs).is_err() {
            return Err("not_running");
        }
        let Ok((op, body)) = ipc.read_frame() else {
            return Err("invalid_id");
        };
        if op == 2 {
            return Err("invalid_id");
        }
        if let Ok(v) = serde_json::from_str::<serde_json::Value>(&body) {
            if v["evt"].as_str() == Some("ERROR") {
                return Err("invalid_id");
            }
            let uname = v["data"]["user"]["global_name"]
                .as_str()
                .filter(|s| !s.trim().is_empty())
                .or_else(|| v["data"]["user"]["username"].as_str())
                .unwrap_or("")
                .to_string();
            ipc.username = uname;
        }
        Ok(ipc)
    }

    fn send_activity(&mut self, activity_val: serde_json::Value) -> std::io::Result<()> {
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_nanos().to_string())
            .unwrap_or_else(|_| "1".into());
        let payload = serde_json::json!({
            "cmd": "SET_ACTIVITY",
            "args": {
                "pid": std::process::id(),
                "activity": activity_val,
            },
            "nonce": nonce,
        })
        .to_string();
        self.write_frame(1, &payload)?;
        let _ = self.read_frame()?;
        Ok(())
    }
}

pub struct DiscordState {
    client: Mutex<Option<(String, RawDiscordIpc)>>,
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
        let cid = client_id.trim();
        if !enabled || cid.is_empty() {
            if let Some((_, mut c)) = guard.take() {
                let _ = c.send_activity(serde_json::Value::Null);
            }
            return Ok("disabled".into());
        }

        let need_new = match guard.as_ref() {
            Some((id, _)) => id != cid,
            None => true,
        };
        if need_new {
            guard.take();
            match RawDiscordIpc::connect(cid) {
                Ok(c) => {
                    *guard = Some((cid.to_string(), c));
                }
                Err(code) => return Ok(code.into()),
            }
        }

        let Some((_, ref mut c)) = *guard else {
            return Ok("not_running".into());
        };

        let uname = c.username.clone();
        if title.trim().is_empty() {
            let _ = c.send_activity(serde_json::Value::Null);
            return Ok(if uname.is_empty() { "connected".into() } else { format!("connected:{uname}") });
        }

        let details_str = if title.chars().count() < 2 {
            format!("{title} ")
        } else {
            title.chars().take(128).collect::<String>()
        };
        let raw_state = if playing {
            artist.to_string()
        } else {
            format!("{artist} · Пауза")
        };
        let state_str = if raw_state.trim().chars().count() < 2 {
            "Nexory".to_string()
        } else {
            raw_state.chars().take(128).collect::<String>()
        };

        let mut act = serde_json::json!({
            "type": 2,
            "details": details_str,
            "state": state_str,
        });

        if let Some(img) = cover_url.filter(|u| u.starts_with("https://") || u.starts_with("http://")) {
            act["assets"] = serde_json::json!({
                "large_image": img,
                "large_text": "Nexory",
            });
        }

        if playing && duration_sec > 1.0 {
            let now = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|d| d.as_secs() as i64)
                .unwrap_or(0);
            let start = now - (elapsed_sec.max(0.0) as i64);
            let end = start + (duration_sec.max(1.0) as i64);
            act["timestamps"] = serde_json::json!({
                "start": start,
                "end": end,
            });
        }

        if c.send_activity(act.clone()).is_err() {
            // Reconnect once if Discord restarted
            guard.take();
            match RawDiscordIpc::connect(cid) {
                Ok(mut fresh) => {
                    let fresh_name = fresh.username.clone();
                    let _ = fresh.send_activity(act);
                    *guard = Some((cid.to_string(), fresh));
                    return Ok(if fresh_name.is_empty() {
                        "connected".into()
                    } else {
                        format!("connected:{fresh_name}")
                    });
                }
                Err(code) => return Ok(code.into()),
            }
        }

        Ok(if uname.is_empty() { "connected".into() } else { format!("connected:{uname}") })
    }
}

#[cfg(target_os = "windows")]
pub fn disable_dwm_border(window: &tauri::WebviewWindow) {
    let _ = window.set_shadow(false);
    if let Ok(hwnd) = window.hwnd() {
        #[link(name = "dwmapi")]
        extern "system" {
            fn DwmSetWindowAttribute(
                hwnd: isize,
                dw_attribute: u32,
                pv_attribute: *const std::ffi::c_void,
                cb_attribute: u32,
            ) -> i32;
        }
        unsafe {
            // DWMWA_BORDER_COLOR (34) = DWMWA_COLOR_NONE (0xFFFFFFFE) removes 1px DWM frame on Win11
            let color_none: u32 = 0xFFFFFFFE;
            let _ = DwmSetWindowAttribute(
                hwnd.0 as isize,
                34,
                &color_none as *const u32 as *const std::ffi::c_void,
                std::mem::size_of::<u32>() as u32,
            );
        }
    }
}

#[cfg(not(target_os = "windows"))]
pub fn disable_dwm_border(_window: &tauri::WebviewWindow) {}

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

pub fn build_http_nopool_client(proxy_url: Option<&str>) -> Result<reqwest::Client, String> {
    let mut b = reqwest::Client::builder()
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36")
        .http1_only()
        .pool_max_idle_per_host(0)
        .connect_timeout(Duration::from_secs(8));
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
    #[serde(default)]
    pub enabled: Option<bool>,
    #[serde(default)]
    pub mode: String, // disabled | card | island | docked | fullscreen
    #[serde(default = "default_pos")]
    pub position: String, // top-left | top-center | top-right | left-center | center | right-center | bottom-left | bottom-center | bottom-right
    #[serde(default = "default_opacity")]
    pub opacity: f64,
    #[serde(default = "default_size")]
    pub size: f64, // scale 0.5..1.5
    #[serde(default, alias = "width")]
    pub w: Option<f64>,
    #[serde(default, alias = "height")]
    pub h: Option<f64>,
    #[serde(default = "default_border")]
    pub border: String, // default | pill
    #[serde(default)]
    pub follow: bool,
}

impl OverlayConfig {
    pub fn effective_mode(&self) -> &str {
        if self.enabled == Some(false) {
            return "disabled";
        }
        match self.mode.trim() {
            "disabled" => "disabled",
            "card" => "card",
            "island" => "island",
            "docked" => "docked",
            "fullscreen" => "fullscreen",
            "" => {
                if self.enabled == Some(true) {
                    "card"
                } else {
                    "disabled"
                }
            }
            _ => "card",
        }
    }

    pub fn is_active(&self) -> bool {
        self.effective_mode() != "disabled"
    }
}

fn default_pos() -> String {
    "top-right".into()
}
fn default_opacity() -> f64 {
    0.88
}
fn default_size() -> f64 {
    1.0
}
fn default_border() -> String {
    "default".into()
}

fn compute_overlay_geometry(
    cfg: &OverlayConfig,
    expanded: bool,
    mon: Option<&tauri::Monitor>,
) -> (f64, f64, f64, f64) {
    let mode = cfg.effective_mode();
    let scale = if cfg.size.is_finite() && cfg.size > 0.0 {
        cfg.size.clamp(0.5, 1.5)
    } else {
        1.0
    };

    let (mon_x, _mon_y, sw, wa_x, wa_y, wa_w, wa_h) = if let Some(m) = mon {
        let sf = m.scale_factor();
        let sw = (m.size().width as f64) / sf;
        let sh = (m.size().height as f64) / sf;
        let mon_x = (m.position().x as f64) / sf;
        let mon_y = (m.position().y as f64) / sf;
        let wa = m.work_area();
        let wa_x = (wa.position.x as f64) / sf;
        let wa_y = (wa.position.y as f64) / sf;
        let wa_w = (wa.size.width as f64) / sf;
        let wa_h = (wa.size.height as f64) / sf;
        let wa_w = if wa_w > 0.0 { wa_w } else { sw };
        let wa_h = if wa_h > 0.0 { wa_h } else { (sh - 48.0).max(200.0) };
        (mon_x, mon_y, sw, wa_x, wa_y, wa_w, wa_h)
    } else {
        (0.0, 0.0, 1920.0, 0.0, 0.0, 1920.0, 1032.0)
    };

    let pad_win = if mode == "fullscreen" { 0.0 } else { (24.0 * scale).round() };
    let (w, h) = match mode {
        "island" => {
            let (bw, bh) = if expanded { (324.0, 140.0) } else { (254.0, 52.0) };
            ((bw * scale + pad_win).round(), (bh * scale + pad_win).round())
        }
        "docked" => ((324.0 * scale + pad_win).round(), (48.0 * scale + pad_win).round()),
        "fullscreen" => (sw.round(), (72.0 * scale).round()),
        _ => {
            let bw = cfg.w.filter(|v| v.is_finite() && *v > 0.0).unwrap_or(344.0).clamp(220.0, 600.0);
            let bh = cfg.h.filter(|v| v.is_finite() && *v > 0.0).unwrap_or(72.0).clamp(44.0, 180.0);
            ((bw * scale + pad_win).round(), (bh * scale + pad_win).round())
        }
    };

    let pos = cfg.position.as_str();
    let (x, y) = match mode {
        "fullscreen" => {
            let y = match pos {
                "bottom-left" | "bottom-center" | "bottom-right" => wa_y + wa_h - h,
                "left-center" | "center" | "right-center" => wa_y + (wa_h - h) / 2.0,
                _ => wa_y,
            };
            (mon_x, y)
        }
        "docked" => match pos {
            "top-left" => (wa_x + 18.0, wa_y),
            "top-center" => (wa_x + (wa_w - w) / 2.0, wa_y),
            "top-right" => (wa_x + wa_w - w - 18.0, wa_y),
            "left-center" => (wa_x, wa_y + (wa_h - h) / 2.0),
            "center" => (wa_x + (wa_w - w) / 2.0, wa_y + (wa_h - h) / 2.0),
            "right-center" => (wa_x + wa_w - w, wa_y + (wa_h - h) / 2.0),
            "bottom-left" => (wa_x + 18.0, wa_y + wa_h - h),
            "bottom-center" => (wa_x + (wa_w - w) / 2.0, wa_y + wa_h - h),
            "bottom-right" => (wa_x + wa_w - w - 18.0, wa_y + wa_h - h),
            _ => (wa_x + wa_w - w - 18.0, wa_y),
        },
        _ => {
            let pad = 18.0;
            let x = match pos {
                "top-left" | "left-center" | "bottom-left" => wa_x + pad,
                "top-center" | "center" | "bottom-center" => wa_x + (wa_w - w) / 2.0,
                _ => wa_x + wa_w - w - pad,
            };
            let y = match pos {
                "top-left" | "top-center" | "top-right" => wa_y + pad,
                "left-center" | "center" | "right-center" => wa_y + (wa_h - h) / 2.0,
                "bottom-left" | "bottom-center" | "bottom-right" => wa_y + wa_h - h - pad,
                _ => wa_y + pad,
            };
            (x, y)
        }
    };

    (w, h, x.round(), y.round())
}

static OVERLAY_OP_LOCK: LazyLock<Mutex<()>> = LazyLock::new(|| Mutex::new(()));

pub fn hide_overlay(app: &tauri::AppHandle) -> Result<(), String> {
    let _guard = OVERLAY_OP_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(w) = app.get_webview_window("overlay") {
        let _ = app.emit_to("overlay", "overlay-state-changed", serde_json::json!({ "active": false }));
        let _ = w.hide();
    }
    Ok(())
}

pub fn destroy_overlay(app: &tauri::AppHandle) -> Result<(), String> {
    let _guard = OVERLAY_OP_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(w) = app.get_webview_window("overlay") {
        let _ = app.emit_to("overlay", "overlay-state-changed", serde_json::json!({ "active": false }));
        let _ = w.hide();
        let _ = w.close();
    }
    Ok(())
}

pub fn apply_overlay(app: &tauri::AppHandle, cfg: &OverlayConfig) -> Result<(), String> {
    if !cfg.is_active() {
        return destroy_overlay(app);
    }

    let _guard = OVERLAY_OP_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let mode = cfg.effective_mode();
    let scale = if cfg.size.is_finite() && cfg.size > 0.0 {
        cfg.size.clamp(0.5, 1.5)
    } else {
        1.0
    };

    let mon = app.primary_monitor().ok().flatten();
    let (w, h, x, y) = compute_overlay_geometry(cfg, false, mon.as_ref());

    let win = if let Some(existing) = app.get_webview_window("overlay") {
        existing
    } else {
        WebviewWindowBuilder::new(app, "overlay", WebviewUrl::App("overlay.html".into()))
            .title("Nexory Overlay")
            .inner_size(w, h)
            .position(x, y)
            .decorations(false)
            .transparent(true)
            .shadow(false)
            .background_color(tauri::window::Color(0, 0, 0, 0))
            .always_on_top(true)
            .skip_taskbar(true)
            .resizable(false)
            .focused(false)
            .visible(false)
            .build()
            .map_err(|e| e.to_string())?
    };

    let _ = win.set_shadow(false);
    let _ = win.set_size(LogicalSize::new(w, h));
    let _ = win.set_position(LogicalPosition::new(x, y));
    let _ = win.set_always_on_top(true);
    let _ = win.set_ignore_cursor_events(mode != "island");

    if !win.is_visible().unwrap_or(false) {
        let _ = win.show();
    }
    let _ = app.emit_to("overlay", "overlay-state-changed", serde_json::json!({ "active": true }));
    let _ = app.emit_to(
        "overlay",
        "overlay-data",
        serde_json::json!({
            "opacity": cfg.opacity,
            "mode": mode,
            "position": cfg.position,
            "size": scale,
            "border": cfg.border,
        }),
    );
    Ok(())
}

pub fn set_overlay_expanded(
    app: &tauri::AppHandle,
    cfg: &OverlayConfig,
    expanded: bool,
) -> Result<(), String> {
    if cfg.effective_mode() != "island" {
        return Ok(());
    }
    let _guard = OVERLAY_OP_LOCK.lock().map_err(|e| e.to_string())?;
    let Some(win) = app.get_webview_window("overlay") else {
        return Ok(());
    };
    let mon = win
        .primary_monitor()
        .ok()
        .flatten()
        .or_else(|| app.primary_monitor().ok().flatten());
    let (w, h, x, y) = compute_overlay_geometry(cfg, expanded, mon.as_ref());
    let _ = win.set_size(LogicalSize::new(w, h));
    let _ = win.set_position(LogicalPosition::new(x, y));
    Ok(())
}
