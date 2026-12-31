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
    pub async fn start(
        http: Arc<RwLock<reqwest::Client>>,
        http_nopool: Arc<RwLock<reqwest::Client>>,
    ) -> Result<Self, String> {
        let listener = TcpListener::bind("127.0.0.1:0")
            .await
            .map_err(|e| format!("Audio proxy bind failed: {e}"))?;
        let port = listener.local_addr().map_err(|e| e.to_string())?.port();
        let streams = Arc::new(Mutex::new(HashMap::<String, StreamEntry>::new()));
        let img_cache = Arc::new(Mutex::new(HashMap::<String, (String, Vec<u8>)>::new()));
        let streams_bg = streams.clone();
        let img_cache_bg = img_cache.clone();
        let http_bg = http.clone();
        let nopool_bg = http_nopool.clone();

        tokio::spawn(async move {
            loop {
                if let Ok((sock, _)) = listener.accept().await {
                    let _ = sock.set_nodelay(true);
                    let st = streams_bg.clone();
                    let ic = img_cache_bg.clone();
                    let hc = http_bg.clone();
                    let np = nopool_bg.clone();
                    tokio::spawn(async move {
                        let _ = handle_conn(sock, st, ic, hc, np, port).await;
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

    pub fn register_hls(&self, id: String, url: String, headers: HashMap<String, String>) -> String {
        if let Ok(mut map) = self.streams.lock() {
            if map.len() > 128 {
                map.clear();
            }
            map.insert(id.clone(), StreamEntry { url, headers });
        }
        format!("http://127.0.0.1:{}/hls?id={}", self.port, urlencoding::encode(&id))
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

fn resolve_hls_uri(base: &str, raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.starts_with("http://") || trimmed.starts_with("https://") {
        return trimmed.to_string();
    }
    if let Ok(base_url) = reqwest::Url::parse(base) {
        if let Ok(joined) = base_url.join(trimmed) {
            return joined.to_string();
        }
    }
    trimmed.to_string()
}

fn rewrite_m3u8(manifest: &str, base_url: &str, port: u16) -> String {
    let mut out = String::with_capacity(manifest.len() + 512);
    for line in manifest.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            out.push('\n');
            continue;
        }
        if trimmed.starts_with('#') {
            // Rewrite URI="..." inside #EXT-X-MAP or #EXT-X-KEY
            if let Some(pos) = line.find("URI=\"") {
                let before = &line[..pos + 5];
                let rest = &line[pos + 5..];
                if let Some(end_q) = rest.find('"') {
                    let orig_uri = &rest[..end_q];
                    let after = &rest[end_q..];
                    let abs = resolve_hls_uri(base_url, orig_uri);
                    let proxied = format!(
                        "http://127.0.0.1:{port}/hls-seg?u={}",
                        urlencoding::encode(&abs)
                    );
                    out.push_str(before);
                    out.push_str(&proxied);
                    out.push_str(after);
                    out.push('\n');
                    continue;
                }
            }
            out.push_str(line);
            out.push('\n');
        } else {
            let abs = resolve_hls_uri(base_url, trimmed);
            out.push_str(&format!(
                "http://127.0.0.1:{port}/hls-seg?u={}\n",
                urlencoding::encode(&abs)
            ));
        }
    }
    out
}

async fn fetch_range_chunk(
    client: &reqwest::Client,
    url: &str,
    start: u64,
    end: u64,
) -> Result<(u16, Option<u64>, String, Vec<u8>), String> {
    let range_val = format!("bytes={start}-{end}");
    for attempt in 0..3 {
        // Fresh HTTP/1.1 TCP connection per 12KB chunk (Connection: close + no pool)
        // prevents per-TCP-socket 16KB ISP DPI stalls on CloudFront/SoundCloud media.
        let req = client
            .get(url)
            .header(reqwest::header::RANGE, &range_val)
            .header(reqwest::header::CONNECTION, "close")
            .header(
                reqwest::header::USER_AGENT,
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
            )
            .timeout(std::time::Duration::from_secs(4));
        match req.send().await {
            Ok(resp) => {
                let status = resp.status().as_u16();
                let ctype = resp
                    .headers()
                    .get(reqwest::header::CONTENT_TYPE)
                    .and_then(|v| v.to_str().ok())
                    .unwrap_or("audio/mp4")
                    .to_string();
                let total = resp
                    .headers()
                    .get(reqwest::header::CONTENT_RANGE)
                    .and_then(|v| v.to_str().ok())
                    .and_then(|s| s.rsplit_once('/'))
                    .and_then(|(_, tot)| tot.trim().parse::<u64>().ok());
                if let Ok(bytes) = resp.bytes().await {
                    return Ok((status, total, ctype, bytes.to_vec()));
                }
            }
            Err(e) if attempt == 2 => return Err(e.to_string()),
            Err(_) => {}
        }
    }
    Err("chunk fetch failed".to_string())
}

async fn fetch_segment_chunked(
    client: &reqwest::Client,
    url: &str,
) -> Result<(String, Vec<u8>), String> {
    const CHUNK: u64 = 12288; // 12 KB chunks cleanly avoid 16 KB ISP DPI stalls on CloudFront/SoundCloud!
    let (status, total_opt, ctype, first_bytes) =
        fetch_range_chunk(client, url, 0, CHUNK - 1).await?;

    if status == 200 || total_opt.is_none() {
        return Ok((ctype, first_bytes));
    }
    let total = total_opt.unwrap_or(first_bytes.len() as u64);
    if (first_bytes.len() as u64) >= total {
        return Ok((ctype, first_bytes));
    }

    let mut ranges: Vec<(u64, u64)> = Vec::new();
    let mut off = first_bytes.len() as u64;
    while off < total {
        let end = (off + CHUNK - 1).min(total - 1);
        ranges.push((off, end));
        off = end + 1;
    }

    let mut out = Vec::with_capacity(total as usize);
    out.extend_from_slice(&first_bytes);

    // Download remaining 12KB chunks in parallel batches of 14 (~1 single wave per 10s segment)
    for batch in ranges.chunks(14) {
        let futs = batch
            .iter()
            .map(|&(s, e)| fetch_range_chunk(client, url, s, e));
        let results = futures_util::future::join_all(futs).await;
        for res in results {
            let (_, _, _, data) = res?;
            out.extend_from_slice(&data);
        }
    }

    Ok((ctype, out))
}

async fn handle_conn(
    mut sock: TcpStream,
    streams: Arc<Mutex<HashMap<String, StreamEntry>>>,
    img_cache: Arc<Mutex<HashMap<String, (String, Vec<u8>)>>>,
    http: Arc<RwLock<reqwest::Client>>,
    http_nopool: Arc<RwLock<reqwest::Client>>,
    port: u16,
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

    if target.starts_with("/hls?") {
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
                write_simple(&mut sock, "404 Not Found", b"unknown hls stream").await;
                return Ok(());
            }
        };
        let client = http_nopool.read().map_err(|e| e.to_string())?.clone();
        // Use chunked fetch if manifest itself is >16KB (long tracks / podcasts)
        let text = match client
            .get(&entry.url)
            .header(reqwest::header::CONNECTION, "close")
            .header(
                reqwest::header::USER_AGENT,
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
            )
            .timeout(std::time::Duration::from_secs(7))
            .send()
            .await
        {
            Ok(r) => match r.text().await {
                Ok(t) if !t.is_empty() => t,
                _ => match fetch_segment_chunked(&client, &entry.url).await {
                    Ok((_, b)) => String::from_utf8_lossy(&b).to_string(),
                    Err(e) => {
                        write_simple(&mut sock, "502 Bad Gateway", e.as_bytes()).await;
                        return Ok(());
                    }
                },
            },
            Err(_) => match fetch_segment_chunked(&client, &entry.url).await {
                Ok((_, b)) => String::from_utf8_lossy(&b).to_string(),
                Err(e) => {
                    write_simple(&mut sock, "502 Bad Gateway", e.as_bytes()).await;
                    return Ok(());
                }
            },
        };
        let rewritten = rewrite_m3u8(&text, &entry.url, port);
        let body = rewritten.as_bytes();
        let hdr = format!(
            "HTTP/1.1 200 OK\r\nContent-Type: application/vnd.apple.mpegurl\r\nContent-Length: {}\r\nAccess-Control-Allow-Origin: *\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n",
            body.len()
        );
        let _ = sock.write_all(hdr.as_bytes()).await;
        if !method.eq_ignore_ascii_case("HEAD") {
            let _ = sock.write_all(body).await;
        }
        return Ok(());
    }

    if target.starts_with("/hls-seg?") {
        let seg_url = match parse_query_param(target, "u") {
            Some(u) if u.starts_with("http://") || u.starts_with("https://") => u,
            _ => {
                write_simple(&mut sock, "400 Bad Request", b"missing url").await;
                return Ok(());
            }
        };
        let client = http_nopool.read().map_err(|e| e.to_string())?.clone();
        match fetch_segment_chunked(&client, &seg_url).await {
            Ok((ctype, bytes)) => {
                let hdr = format!(
                    "HTTP/1.1 200 OK\r\nContent-Type: {ctype}\r\nContent-Length: {}\r\nAccess-Control-Allow-Origin: *\r\nCache-Control: public, max-age=300\r\nConnection: close\r\n\r\n",
                    bytes.len()
                );
                let _ = sock.write_all(hdr.as_bytes()).await;
                if !method.eq_ignore_ascii_case("HEAD") {
                    let _ = sock.write_all(&bytes).await;
                }
            }
            Err(e) => {
                write_simple(&mut sock, "502 Bad Gateway", e.as_bytes()).await;
            }
        }
        return Ok(());
    }

    if target.starts_with("/img?") {
        let img_url = match parse_query_param(target, "u") {
            Some(u) if u.starts_with("http://") || u.starts_with("https://") => u,
            _ => {
                write_simple(&mut sock, "400 Bad Request", b"missing url").await;
                return Ok(());
            }
        };
        // Instant hit from in-memory image cache (drop MutexGuard before .await!)
        let cached_img = img_cache
            .lock()
            .ok()
            .and_then(|guard| guard.get(&img_url).cloned());
        if let Some((ctype, bytes)) = cached_img {
            let hdr = format!(
                "HTTP/1.1 200 OK\r\nContent-Type: {ctype}\r\nContent-Length: {}\r\nAccess-Control-Allow-Origin: *\r\nCache-Control: public, max-age=86400\r\nConnection: close\r\n\r\n",
                bytes.len()
            );
            let _ = sock.write_all(hdr.as_bytes()).await;
            if !method.eq_ignore_ascii_case("HEAD") {
                let _ = sock.write_all(&bytes).await;
            }
            return Ok(());
        }

        let client = http_nopool.read().map_err(|e| e.to_string())?.clone();
        // SoundCloud sndcdn.com hosts are SNI-blocked on RU ISPs -> fetch crisp 500x500 WebP via wsrv.nl
        // using 12KB fresh-TCP Range chunks so even >16KB covers never stall.
        let primary_url = if img_url.contains("sndcdn.com/") {
            format!(
                "https://wsrv.nl/?url={}&w=500&h=500&fit=cover&output=webp&q=82",
                urlencoding::encode(&img_url)
            )
        } else {
            img_url.clone()
        };

        let fetched = match fetch_segment_chunked(&client, &primary_url).await {
            Ok(ok) => Ok(ok),
            Err(_) if primary_url != img_url => fetch_segment_chunked(&client, &img_url).await,
            Err(e) => Err(e),
        };

        match fetched {
            Ok((ctype, bytes)) => {
                if !bytes.is_empty() && bytes.len() <= 2 * 1024 * 1024 {
                    if let Ok(mut guard) = img_cache.lock() {
                        if guard.len() >= 160 {
                            guard.clear();
                        }
                        guard.insert(img_url, (ctype.clone(), bytes.clone()));
                    }
                }
                let hdr = format!(
                    "HTTP/1.1 200 OK\r\nContent-Type: {ctype}\r\nContent-Length: {}\r\nAccess-Control-Allow-Origin: *\r\nCache-Control: public, max-age=86400\r\nConnection: close\r\n\r\n",
                    bytes.len()
                );
                let _ = sock.write_all(hdr.as_bytes()).await;
                if !method.eq_ignore_ascii_case("HEAD") {
                    let _ = sock.write_all(&bytes).await;
                }
            }
            Err(e) => {
                write_simple(&mut sock, "502 Bad Gateway", e.as_bytes()).await;
            }
        }
        return Ok(());
    }

    write_simple(&mut sock, "404 Not Found", b"not found").await;
    Ok(())
}
