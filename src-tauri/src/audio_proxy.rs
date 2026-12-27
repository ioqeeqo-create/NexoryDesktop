use futures_util::StreamExt;
use reqwest::header::{HeaderMap, HeaderName, HeaderValue};
use std::collections::HashMap;
use std::path::Path;
use std::sync::{Arc, Mutex, RwLock};
use tokio::io::{AsyncReadExt, AsyncSeekExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};

#[derive(Clone)]
pub struct StreamEntry {
    pub url: String,
    pub headers: HashMap<String, String>,
}

pub struct AudioProxy {
    pub port: u16,
    streams: Arc<Mutex<HashMap<String, StreamEntry>>>,
}

impl AudioProxy {
    pub async fn start(http: Arc<RwLock<reqwest::Client>>) -> Result<Self, String> {
        let listener = TcpListener::bind("127.0.0.1:0")
            .await
            .map_err(|e| format!("Audio proxy bind failed: {e}"))?;
        let port = listener.local_addr().map_err(|e| e.to_string())?.port();
        let streams = Arc::new(Mutex::new(HashMap::<String, StreamEntry>::new()));
        let streams_bg = streams.clone();
        let http_bg = http.clone();

        tokio::spawn(async move {
            loop {
                if let Ok((sock, _)) = listener.accept().await {
                    let st = streams_bg.clone();
                    let hc = http_bg.clone();
                    tokio::spawn(async move {
                        let _ = handle_conn(sock, st, hc).await;
                    });
                }
            }
        });

        Ok(Self {
            port,
            streams,
        })
    }

    pub fn register_stream(&self, id: String, url: String, headers: HashMap<String, String>) -> String {
        if let Ok(mut map) = self.streams.lock() {
            if map.len() > 128 {
                map.clear();
            }
            map.insert(id.clone(), StreamEntry { url, headers });
        }
        format!("http://127.0.0.1:{}/stream?id={}", self.port, urlencoding::encode(&id))
    }

    pub fn file_url(&self, path: &str) -> String {
        format!(
            "http://127.0.0.1:{}/file?path={}",
            self.port,
            urlencoding::encode(path)
        )
    }

    pub fn asset_url(&self, path: &str) -> String {
        format!(
            "http://127.0.0.1:{}/asset?path={}",
            self.port,
            urlencoding::encode(path)
        )
    }
}

fn mime_for_path(path: &Path) -> &'static str {
    match path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase()
        .as_str()
    {
        "mp3" => "audio/mpeg",
        "flac" => "audio/flac",
        "wav" => "audio/wav",
        "ogg" | "oga" => "audio/ogg",
        "m4a" | "aac" | "mp4" => "audio/mp4",
        "opus" => "audio/opus",
        "jpg" | "jpeg" => "image/jpeg",
        "png" => "image/png",
        "webp" => "image/webp",
        "gif" => "image/gif",
        "ttf" => "font/ttf",
        "otf" => "font/otf",
        "woff" => "font/woff",
        "woff2" => "font/woff2",
        _ => "application/octet-stream",
    }
}

fn parse_query_param(target: &str, key: &str) -> Option<String> {
    let q = target.split_once('?')?.1;
    for pair in q.split('&') {
        if let Some((k, v)) = pair.split_once('=') {
            if k == key {
                return urlencoding::decode(v).ok().map(|s| s.into_owned());
            }
        }
    }
    None
}

fn parse_range(hdr: &str, total: u64) -> Option<(u64, u64)> {
    let s = hdr.trim().strip_prefix("bytes=")?;
    let (a, b) = s.split_once('-')?;
    if total == 0 {
        return None;
    }
    if a.is_empty() {
        let suffix: u64 = b.parse().ok()?;
        let start = total.saturating_sub(suffix);
        return Some((start, total - 1));
    }
    let start: u64 = a.parse().ok()?;
    if start >= total {
        return None;
    }
    let end = if b.is_empty() {
        total - 1
    } else {
        b.parse::<u64>().ok()?.min(total - 1)
    };
    if end < start {
        return None;
    }
    Some((start, end))
}

async fn write_simple(sock: &mut TcpStream, status: &str, body: &[u8]) {
    let hdr = format!(
        "HTTP/1.1 {status}\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Headers: Range, Content-Type\r\nAccess-Control-Allow-Methods: GET, HEAD, OPTIONS\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
        body.len()
    );
    let _ = sock.write_all(hdr.as_bytes()).await;
    if !body.is_empty() {
        let _ = sock.write_all(body).await;
    }
}

async fn handle_conn(
    mut sock: TcpStream,
    streams: Arc<Mutex<HashMap<String, StreamEntry>>>,
    http: Arc<RwLock<reqwest::Client>>,
) -> Result<(), String> {
    let mut buf = vec![0u8; 8192];
    let n = sock.read(&mut buf).await.map_err(|e| e.to_string())?;
    if n == 0 {
        return Ok(());
    }
    let req_str = String::from_utf8_lossy(&buf[..n]);
    let mut lines = req_str.lines();
    let first = lines.next().unwrap_or("");
    let mut parts = first.split_whitespace();
    let method = parts.next().unwrap_or("GET");
    let target = parts.next().unwrap_or("/");

    if method.eq_ignore_ascii_case("OPTIONS") {
        write_simple(&mut sock, "204 No Content", &[]).await;
        return Ok(());
    }

    let mut range_hdr: Option<String> = None;
    for line in lines {
        if let Some((k, v)) = line.split_once(':') {
            if k.trim().eq_ignore_ascii_case("range") {
                range_hdr = Some(v.trim().to_string());
            }
        }
    }

    if target.starts_with("/file?") || target.starts_with("/asset?") {
        let path_str = match parse_query_param(target, "path") {
            Some(p) => p,
            None => {
                write_simple(&mut sock, "400 Bad Request", b"missing path").await;
                return Ok(());
            }
        };
        let path = Path::new(&path_str);
        let meta = match tokio::fs::metadata(path).await {
            Ok(m) if m.is_file() => m,
            _ => {
                write_simple(&mut sock, "404 Not Found", b"not found").await;
                return Ok(());
            }
        };
        let total = meta.len();
        let mime = mime_for_path(path);
        let mut file = tokio::fs::File::open(path).await.map_err(|e| e.to_string())?;

        if let Some(rh) = range_hdr.as_deref() {
            if let Some((start, end)) = parse_range(rh, total) {
                let len = end - start + 1;
                let hdr = format!(
                    "HTTP/1.1 206 Partial Content\r\nContent-Type: {mime}\r\nAccept-Ranges: bytes\r\nContent-Range: bytes {start}-{end}/{total}\r\nContent-Length: {len}\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Expose-Headers: Content-Range, Content-Length, Accept-Ranges\r\nConnection: close\r\n\r\n"
                );
                sock.write_all(hdr.as_bytes()).await.map_err(|e| e.to_string())?;
                if !method.eq_ignore_ascii_case("HEAD") {
                    file.seek(std::io::SeekFrom::Start(start))
                        .await
                        .map_err(|e| e.to_string())?;
                    let mut limited = file.take(len);
                    let _ = tokio::io::copy(&mut limited, &mut sock).await;
                }
                return Ok(());
            }
        }

        let hdr = format!(
            "HTTP/1.1 200 OK\r\nContent-Type: {mime}\r\nAccept-Ranges: bytes\r\nContent-Length: {total}\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Expose-Headers: Content-Range, Content-Length, Accept-Ranges\r\nCache-Control: public, max-age=3600\r\nConnection: close\r\n\r\n"
        );
        sock.write_all(hdr.as_bytes()).await.map_err(|e| e.to_string())?;
        if !method.eq_ignore_ascii_case("HEAD") {
            let _ = tokio::io::copy(&mut file, &mut sock).await;
        }
        return Ok(());
    }

    if target.starts_with("/stream?") {
        let id = match parse_query_param(target, "id") {
            Some(i) => i,
            None => {
                write_simple(&mut sock, "400 Bad Request", b"missing id").await;
                return Ok(());
            }
        };
        let entry = {
            let map = streams.lock().map_err(|e| e.to_string())?;
            map.get(&id).cloned()
        };
        let entry = match entry {
            Some(e) => e,
            None => {
                write_simple(&mut sock, "404 Not Found", b"unknown stream").await;
                return Ok(());
            }
        };

        let client = http.read().map_err(|e| e.to_string())?.clone();
        let mut hmap = HeaderMap::new();
        for (k, v) in &entry.headers {
            if let (Ok(hn), Ok(hv)) = (
                HeaderName::from_bytes(k.as_bytes()),
                HeaderValue::from_str(v),
            ) {
                hmap.insert(hn, hv);
            }
        }
        if let Some(rh) = range_hdr.as_deref() {
            if let Ok(hv) = HeaderValue::from_str(rh) {
                hmap.insert(reqwest::header::RANGE, hv);
            }
        }

        let resp = match client.get(&entry.url).headers(hmap).send().await {
            Ok(r) => r,
            Err(e) => {
                write_simple(&mut sock, "502 Bad Gateway", e.to_string().as_bytes()).await;
                return Ok(());
            }
        };

        let status = resp.status();
        let status_line = format!(
            "{} {}",
            status.as_u16(),
            status.canonical_reason().unwrap_or("OK")
        );
        let ctype = resp
            .headers()
            .get(reqwest::header::CONTENT_TYPE)
            .and_then(|v| v.to_str().ok())
            .unwrap_or("audio/mpeg")
            .to_string();
        let crange = resp
            .headers()
            .get(reqwest::header::CONTENT_RANGE)
            .and_then(|v| v.to_str().ok())
            .map(|s| s.to_string());
        let clen = resp.content_length();

        let mut hdr = format!(
            "HTTP/1.1 {status_line}\r\nContent-Type: {ctype}\r\nAccept-Ranges: bytes\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Expose-Headers: Content-Range, Content-Length, Accept-Ranges\r\nConnection: close\r\n"
        );
        if let Some(cr) = crange {
            hdr.push_str(&format!("Content-Range: {cr}\r\n"));
        }
        if let Some(cl) = clen {
            hdr.push_str(&format!("Content-Length: {cl}\r\n"));
        }
        hdr.push_str("\r\n");

        sock.write_all(hdr.as_bytes()).await.map_err(|e| e.to_string())?;
        if !method.eq_ignore_ascii_case("HEAD") {
            let mut body_stream = resp.bytes_stream();
            while let Some(chunk) = body_stream.next().await {
                match chunk {
                    Ok(bytes) => {
                        if sock.write_all(&bytes).await.is_err() {
                            break;
                        }
                    }
                    Err(_) => break,
                }
            }
        }
        return Ok(());
    }

    write_simple(&mut sock, "404 Not Found", b"not found").await;
    Ok(())
}
