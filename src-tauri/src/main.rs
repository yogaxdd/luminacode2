// LuminaCode v0.1 — backend Rust (Tauri 2)
// JANGAN hardcode API key / IP 9router di sini — semuanya diisi user
// di Settings (disimpan lokal di mesin user, localStorage).

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Read;
use std::net::{TcpListener, TcpStream};
use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;
use tauri::Emitter;
use tauri::Manager;
// v2.7.1: Discord Rich Presence (IPC lokal ke Discord desktop) + event
// drag & drop OS (file/folder dari File Explorer).
use discord_rich_presence::{
    activity::{Activity, Timestamps},
    DiscordIpc, DiscordIpcClient,
};
use tauri::{DragDropEvent, WindowEvent};
use tauri_plugin_dialog::DialogExt;

// v2.8: MCP (Model Context Protocol) — transport stdio, lihat mcp.rs.
mod mcp;

#[derive(Debug, Serialize)]
struct DirEntry {
    name: String,
    path: String,
    is_dir: bool,
    is_file: bool,
}

/// List isi satu folder (satu level, diurutkan: folder dulu lalu file).
/// Dipakai Explorer; folder di-expand lazy dari frontend.
#[tauri::command]
fn list_dir(path: String) -> Result<Vec<DirEntry>, String> {
    let dir = Path::new(&path);
    if !dir.is_dir() {
        return Err(format!("Bukan folder: {path}"));
    }
    let mut out: Vec<DirEntry> = Vec::new();
    let rd = fs::read_dir(dir).map_err(|e| format!("Gagal baca folder {path}: {e}"))?;
    for ent in rd {
        let ent = match ent {
            Ok(e) => e,
            Err(_) => continue,
        };
        let name = ent.file_name().to_string_lossy().to_string();
        // Sembunyikan folder sistem yang bikin Explorer berisik.
        if name == ".git" || name == "node_modules" || name == "target" {
            continue;
        }
        let p = ent.path();
        let md = match ent.metadata() {
            Ok(m) => m,
            Err(_) => continue,
        };
        out.push(DirEntry {
            name,
            path: p.to_string_lossy().to_string(),
            is_dir: md.is_dir(),
            is_file: md.is_file(),
        });
    }
    out.sort_by(|a, b| {
        b.is_dir
            .cmp(&a.is_dir)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });
    Ok(out)
}

/// Jenis satu path (dipakai drag & drop OS): folder atau file.
/// Gagal kalau path tidak ada / tidak bisa dibaca.
#[derive(Debug, Serialize)]
struct PathKind {
    is_dir: bool,
    is_file: bool,
}

#[tauri::command]
fn stat_path(path: String) -> Result<PathKind, String> {
    if path.trim().is_empty() {
        return Err("Path kosong.".to_string());
    }
    let md = fs::metadata(&path).map_err(|e| format!("Path tidak ditemukan: {path} ({e})"))?;
    Ok(PathKind {
        is_dir: md.is_dir(),
        is_file: md.is_file(),
    })
}

/// Baca file sebagai teks UTF-8. File biner ditolak dengan pesan jelas
/// (bukan tab kosong) — pelajaran dari versi iPad v0.3.1.
#[tauri::command]
fn read_text_file(path: String) -> Result<String, String> {
    let bytes = fs::read(&path).map_err(|e| format!("Gagal baca file: {e}"))?;
    if bytes.len() > 5_000_000 {
        return Err("File terlalu besar (>5 MB), tidak dibuka di v0.1.".into());
    }
    // Heuristik biner sederhana: ada NUL di 8 KB pertama.
    if bytes.iter().take(8192).any(|b| *b == 0) {
        return Err("File biner, tidak bisa dibuka sebagai teks.".into());
    }
    String::from_utf8(bytes).map_err(|_| "File bukan teks UTF-8 yang valid.".to_string())
}

#[tauri::command]
fn write_text_file(path: String, content: String) -> Result<(), String> {
    fs::write(&path, content).map_err(|e| format!("Gagal simpan file: {e}"))?;
    // v2.6.1: setiap save menaikkan versi Live Preview → tab preview
    // yang mem-poll /__lumina_version akan auto-reload.
    LIVE_VERSION.fetch_add(1, Ordering::SeqCst);
    Ok(())
}

/// Dialog pilih folder native Windows.
#[tauri::command]
fn pick_folder(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let picked = app.dialog().file().blocking_pick_folder();
    Ok(picked.map(|p| p.to_string()))
}

/// Dialog pilih file (Ctrl+O / Welcome > Open File) — pakai dialog native.
#[tauri::command]
fn pick_file(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let picked = app.dialog().file().blocking_pick_file();
    Ok(picked.map(|p| p.to_string()))
}

/// Dialog simpan file (Save As) — pakai dialog native. Dipakai tab
/// Untitled (Ctrl+N) dan File > Save As.
#[tauri::command]
fn pick_save(app: tauri::AppHandle, default_name: Option<String>) -> Result<Option<String>, String> {
    let mut b = app.dialog().file();
    if let Some(n) = default_name {
        if !n.trim().is_empty() {
            b = b.set_file_name(n);
        }
    }
    let picked = b.blocking_save_file();
    Ok(picked.map(|p| p.to_string()))
}

#[derive(Debug, Serialize)]
struct BinaryFile {
    mime: String,
    size: u64,
    base64: String,
}

fn base64_encode(data: &[u8]) -> String {
    const T: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(data.len() * 4 / 3 + 4);
    for chunk in data.chunks(3) {
        let b = [chunk[0], *chunk.get(1).unwrap_or(&0), *chunk.get(2).unwrap_or(&0)];
        let n = ((b[0] as u32) << 16) | ((b[1] as u32) << 8) | b[2] as u32;
        out.push(T[(n >> 18 & 63) as usize] as char);
        out.push(T[(n >> 12 & 63) as usize] as char);
        out.push(if chunk.len() > 1 { T[(n >> 6 & 63) as usize] as char } else { '=' });
        out.push(if chunk.len() > 2 { T[(n & 63) as usize] as char } else { '=' });
    }
    out
}

fn mime_for(path: &str) -> String {
    let ext = Path::new(path)
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    match ext.as_str() {
        "jpg" | "jpeg" => "image/jpeg",
        "png" => "image/png",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "svg" => "image/svg+xml",
        "bmp" => "image/bmp",
        "ico" => "image/x-icon",
        "mp4" => "video/mp4",
        "webm" => "video/webm",
        "mov" => "video/quicktime",
        "mkv" => "video/x-matroska",
        "avi" => "video/x-msvideo",
        "mp3" => "audio/mpeg",
        "wav" => "audio/wav",
        "ogg" => "audio/ogg",
        _ => "application/octet-stream",
    }
    .to_string()
}

/// Baca file biner (gambar/video/audio) sebagai data URL base64 untuk
/// preview di editor. Dibatasi 20 MB — file lebih besar ditolak jelas.
#[tauri::command]
fn read_binary_file(path: String) -> Result<BinaryFile, String> {
    let bytes = fs::read(&path).map_err(|e| format!("Gagal baca file: {e}"))?;
    if bytes.len() > 20_000_000 {
        return Err("File terlalu besar untuk preview (>20 MB).".into());
    }
    Ok(BinaryFile {
        mime: mime_for(&path),
        size: bytes.len() as u64,
        base64: base64_encode(&bytes),
    })
}

/// Buka jendela LuminaCode kedua sebagai proses baru (File > New Window,
/// Ctrl+Shift+N). Proses baru = state terpisah (terminal, tab, draft);
/// folder yang dibuka di jendela baru diteruskan lewat localStorage
/// `luminacode.openFolderOnce` yang ditulis frontend sebelum memanggil
/// command ini — jendela baru memakainya sekali lalu menghapusnya.
/// Dipilih proses baru (bukan WebviewWindow kedua) karena paling aman:
/// tanpa perubahan capability Tauri, tanpa risiko label window.
#[tauri::command]
fn new_window() -> Result<String, String> {
    let exe = std::env::current_exe().map_err(|e| format!("Gagal cari exe: {e}"))?;
    std::process::Command::new(exe)
        .spawn()
        .map_err(|e| format!("Gagal buka jendela baru: {e}"))?;
    Ok("Jendela LuminaCode baru dibuka.".into())
}

// ---------------------------------------------------------------------------
// v2.6.1 — perintah kontrol jendela via Rust (BUG 1: tombol Close /
// Maximize / Minimize tidak bisa). Akar masalah: title bar kustom
// memakai `data-tauri-drag-region` di seluruh #menubar, jadi di Windows
// hit-test OS (HTCAPTION) menelan semua klik; dan fallback JS
// `window.close()` tidak berbuat apa-apa di WebView. Perintah Rust ini
// memanggil API window Tauri langsung — tidak bergantung pada hit-test
// WebView sama sekali.
// ---------------------------------------------------------------------------
fn main_window(app: &tauri::AppHandle) -> Result<tauri::WebviewWindow, String> {
    app.get_webview_window("main")
        .ok_or_else(|| "Jendela main tidak ditemukan.".to_string())
}

#[tauri::command]
fn win_minimize(app: tauri::AppHandle) -> Result<(), String> {
    main_window(&app)
        .and_then(|w| w.minimize().map_err(|e| format!("Gagal minimize: {e}")))
}

#[tauri::command]
fn win_maximize_toggle(app: tauri::AppHandle) -> Result<bool, String> {
    let w = main_window(&app)?;
    let maxed = w.is_maximized().map_err(|e| format!("Gagal baca state maximize: {e}"))?;
    if maxed {
        w.unmaximize().map_err(|e| format!("Gagal unmaximize: {e}"))?;
    } else {
        w.maximize().map_err(|e| format!("Gagal maximize: {e}"))?;
    }
    Ok(!maxed)
}

#[tauri::command]
fn win_close(app: tauri::AppHandle) -> Result<(), String> {
    main_window(&app).and_then(|w| w.close().map_err(|e| format!("Gagal close: {e}")))
}

#[tauri::command]
fn win_is_maximized(app: tauri::AppHandle) -> Result<bool, String> {
    main_window(&app)
        .and_then(|w| w.is_maximized().map_err(|e| format!("Gagal baca state maximize: {e}")))
}

// ---------------------------------------------------------------------------
// 9router — client OpenAI-compatible, diadaptasi dari pola
// NineRouterService.swift di versi iPad (GET /models,
// POST /chat/completions, header Authorization: Bearer <key>).
// Non-streaming dulu di v0.1.
// ---------------------------------------------------------------------------

#[derive(Debug, Serialize, Deserialize)]
struct ChatMessage {
    role: String,
    content: String,
}

#[derive(Debug, Serialize)]
struct ChatRequest {
    model: String,
    messages: Vec<ChatMessage>,
    stream: bool,
}

#[derive(Debug, Deserialize)]
struct ChatChoice {
    message: Option<ChatMessage>,
}

#[derive(Debug, Deserialize)]
struct ChatResponse {
    choices: Option<Vec<ChatChoice>>,
}

#[derive(Debug, Deserialize)]
struct ModelItem {
    id: String,
}

#[derive(Debug, Deserialize)]
struct ModelsResponse {
    data: Option<Vec<ModelItem>>,
}

fn trim_base(base_url: &str) -> Result<String, String> {
    let b = base_url.trim().trim_end_matches('/');
    if b.is_empty() {
        return Err("Base URL 9router kosong. Isi dulu di Settings.".into());
    }
    if !b.starts_with("http://") && !b.starts_with("https://") {
        return Err("Base URL harus diawali http:// atau https://".into());
    }
    Ok(b.to_string())
}

fn http_client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(120))
        .build()
        .map_err(|e| format!("Gagal bikin HTTP client: {e}"))
}

/// GET {baseURL}/models — untuk mengisi model picker di Settings.
#[tauri::command]
async fn get_models(base_url: String, api_key: String) -> Result<Vec<String>, String> {
    let base = trim_base(&base_url)?;
    let client = http_client()?;
    let mut req = client.get(format!("{base}/models"));
    if !api_key.trim().is_empty() {
        req = req.header("Authorization", format!("Bearer {}", api_key.trim()));
    }
    let resp = req
        .send()
        .await
        .map_err(|e| format!("Gagal konek 9router: {e}"))?;
    let status = resp.status();
    let body = resp.text().await.unwrap_or_default();
    if !status.is_success() {
        return Err(format!(
            "9router HTTP {}: {}",
            status.as_u16(),
            body.chars().take(200).collect::<String>()
        ));
    }
    let decoded: ModelsResponse = serde_json::from_str(&body)
        .map_err(|e| format!("Jawaban /models bukan JSON yang dikenal: {e}"))?;
    let mut ids: Vec<String> = decoded
        .data
        .unwrap_or_default()
        .into_iter()
        .map(|m| m.id)
        .collect();
    ids.sort();
    Ok(ids)
}

/// POST {baseURL}/chat/completions — non-streaming.
#[tauri::command]
async fn ai_chat(
    base_url: String,
    api_key: String,
    model: String,
    messages: Vec<ChatMessage>,
) -> Result<String, String> {
    let base = trim_base(&base_url)?;
    if model.trim().is_empty() {
        return Err("Model belum dipilih. Pilih model dulu di Settings.".into());
    }
    let client = http_client()?;
    let mut req = client.post(format!("{base}/chat/completions"));
    if !api_key.trim().is_empty() {
        req = req.header("Authorization", format!("Bearer {}", api_key.trim()));
    }
    let resp = req
        .json(&ChatRequest {
            model,
            messages,
            stream: false,
        })
        .send()
        .await
        .map_err(|e| format!("Gagal konek 9router: {e}"))?;
    let status = resp.status();
    let body = resp.text().await.unwrap_or_default();
    if !status.is_success() {
        return Err(format!(
            "9router HTTP {}: {}",
            status.as_u16(),
            body.chars().take(200).collect::<String>()
        ));
    }
    let decoded: ChatResponse = serde_json::from_str(&body)
        .map_err(|e| format!("Jawaban chat bukan JSON yang dikenal: {e}"))?;
    let text = decoded
        .choices
        .and_then(|c| c.into_iter().next())
        .and_then(|c| c.message)
        .map(|m| m.content)
        .unwrap_or_default();
    if text.trim().is_empty() {
        return Err("9router mengembalikan jawaban kosong.".into());
    }
    Ok(text)
}

/// Terminal v1.1 — PTY INTERAKTIF PERSISTEN (bukan one-shot cmd /C).
/// portable-pty 0.8.1 (ConPTY di Windows 10+): PowerShell tetap hidup,
/// prompt `PS C:\...>` asli, perintah interaktif, Ctrl+C, clear — seperti
/// terminal VS Code. Output dialirkan ke frontend lewat event `term-output`,
/// input dari frontend lewat `term_write`, resize lewat `term_resize`.
/// v2.6: MULTI-SESI — tiap terminal punya id sendiri (HashMap), jadi panel
/// bisa punya beberapa terminal + split. Event `term-output` membawa
/// {id, text} dan `term-exited` membawa id (u32) supaya frontend tahu
/// sesi mana yang keluar. Profil shell: powershell / cmd / gitbash
/// (Git Bash dicari di lokasi standar, lalu PATH — kalau tidak ada,
/// term_start gagal dengan pesan jelas, bukan panel kosong).
use portable_pty::{native_pty_system, CommandBuilder, PtySize};
use std::collections::HashMap;
use std::io::Write;

struct TermSession {
    writer: Box<dyn Write + Send>,
    master: Box<dyn portable_pty::MasterPty + Send>,
    child: Box<dyn portable_pty::Child + Send>,
    // v2.6.1 (BUG 4): buffer replay — output PTY yang ter-emit SEBELUM
    // listener frontend terdaftar (prompt awal PowerShell) tersimpan di
    // sini (capped 64 KB) dan bisa diambil sekali via `term_poll`.
    // Tanpa ini, prompt awal hilang selamanya karena event Tauri yang
    // datang sebelum `listen()` tidak di-replay.
    replay: Arc<Mutex<Vec<u8>>>,
}

#[derive(Debug, Clone, Serialize)]
struct TermOutput {
    id: u32,
    text: String,
}

static TERM: OnceLock<Mutex<HashMap<u32, TermSession>>> = OnceLock::new();
static TERM_NEXT_ID: AtomicU32 = AtomicU32::new(1);
fn term_state() -> &'static Mutex<HashMap<u32, TermSession>> {
    TERM.get_or_init(|| Mutex::new(HashMap::new()))
}

fn term_kill_locked(map: &mut HashMap<u32, TermSession>, id: u32) {
    if let Some(mut s) = map.remove(&id) {
        let _ = s.child.kill();
        let _ = s.child.wait();
    }
}

fn resolve_shell(shell_name: &str) -> Result<CommandBuilder, String> {
    let name = shell_name.trim().to_lowercase();
    match name.as_str() {
        "cmd" => Ok(CommandBuilder::new("cmd.exe")),
        "gitbash" => {
            #[cfg(target_os = "windows")]
            {
                for p in [
                    "C:\\Program Files\\Git\\bin\\bash.exe",
                    "C:\\Program Files (x86)\\Git\\bin\\bash.exe",
                ] {
                    if Path::new(p).is_file() {
                        let mut c = CommandBuilder::new(p);
                        c.arg("--login");
                        c.arg("-i");
                        return Ok(c);
                    }
                }
                // Fallback: bash.exe dari PATH (mis. Git terpasang di lokasi lain).
                let mut c = CommandBuilder::new("bash.exe");
                c.arg("--login");
                c.arg("-i");
                Ok(c)
            }
            #[cfg(not(target_os = "windows"))]
            {
                let _ = name;
                Ok(CommandBuilder::new("bash"))
            }
        }
        _ => {
            let mut c = CommandBuilder::new("powershell.exe");
            c.arg("-NoLogo");
            Ok(c)
        }
    }
}

#[tauri::command]
fn term_start(app: tauri::AppHandle, cwd: Option<String>, shell: Option<String>) -> Result<u32, String> {
    let shell_name = shell.as_deref().unwrap_or("powershell").trim().to_lowercase();
    let pty_system = native_pty_system();
    let pair = pty_system
        .openpty(PtySize {
            rows: 24,
            cols: 80,
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|e| format!("Gagal buka PTY: {e}"))?;
    // v2.6: nama shell divalidasi whitelist di resolve_shell, bukan
    // string bebas (cegah injeksi perintah).
    let mut cmd = resolve_shell(&shell_name)?;
    if let Some(dir) = &cwd {
        if Path::new(dir).is_dir() {
            cmd.cwd(dir);
        }
    }
    let mut child = pair
        .slave
        .spawn_command(cmd)
        .map_err(|e| {
            if shell_name == "gitbash" {
                format!("Gagal jalankan Git Bash: {e} (Git tidak ditemukan — install Git for Windows dulu, atau pilih PowerShell/cmd)")
            } else {
                format!("Gagal jalankan shell: {e}")
            }
        })?;
    // Sinyal hidup sesi: child dipindah ke state setelah reader jalan.
    let mut reader = pair
        .master
        .try_clone_reader()
        .map_err(|e| format!("Gagal baca PTY: {e}"))?;
    let writer = pair
        .master
        .take_writer()
        .map_err(|e| format!("Gagal tulis PTY: {e}"))?;
    let master = pair.master;
    let id = TERM_NEXT_ID.fetch_add(1, Ordering::SeqCst);
    let app2 = app.clone();
    let replay = Arc::new(Mutex::new(Vec::<u8>::new()));
    let replay2 = replay.clone();
    std::thread::spawn(move || {
        let mut buf = [0u8; 4096];
        loop {
            match reader.read(&mut buf) {
                Ok(0) | Err(_) => break,
                Ok(n) => {
                    // Simpan ke buffer replay (capped 64 KB — buang dari depan).
                    if let Ok(mut rb) = replay2.lock() {
                        rb.extend_from_slice(&buf[..n]);
                        if rb.len() > 65536 {
                            let excess = rb.len() - 65536;
                            rb.drain(..excess);
                        }
                    }
                    let text = String::from_utf8_lossy(&buf[..n]).to_string();
                    // v2.7 (regresi terminal): emit gagal JANGAN menghentikan
                    // thread reader — kalau thread berhenti, terminal mati
                    // total tanpa pesan (prompt awal ada dari replay, tapi
                    // output selanjutnya hilang selamanya). Terus baca;
                    // berhenti hanya saat child keluar (read EOF/error).
                    let _ = app2.emit("term-output", TermOutput { id, text });
                }
            }
        }
        let _ = app2.emit("term-exited", id);
    });
    {
        let mut map = term_state()
            .lock()
            .map_err(|e| format!("Terminal lock: {e}"))?;
        map.insert(
            id,
            TermSession {
                writer,
                master,
                child,
                replay,
            },
        );
    }
    Ok(id)
}

/// v2.6.1 (BUG 4): ambil + kosongkan buffer replay satu sesi terminal.
/// Dipanggil sekali oleh frontend setelah terminal terdaftar di daftar
/// (setelah `term_start` + xterm dibuka) — mengembalikan output yang
/// ter-emit sebelum listener terdaftar, mis. prompt awal PowerShell.
#[tauri::command]
fn term_poll(id: u32) -> Result<String, String> {
    let map = term_state()
        .lock()
        .map_err(|e| format!("Terminal lock: {e}"))?;
    let s = map.get(&id).ok_or("Terminal belum dimulai / sudah dimatikan.")?;
    let bytes = match s.replay.lock() {
        Ok(mut rb) => {
            let out: Vec<u8> = rb.drain(..).collect();
            out
        }
        Err(_) => Vec::new(),
    };
    Ok(String::from_utf8_lossy(&bytes).to_string())
}

#[tauri::command]
fn term_write(id: u32, data: String) -> Result<(), String> {
    let mut map = term_state()
        .lock()
        .map_err(|e| format!("Terminal lock: {e}"))?;
    let s = map.get_mut(&id).ok_or("Terminal belum dimulai / sudah dimatikan.")?;
    s.writer
        .write_all(data.as_bytes())
        .map_err(|e| format!("Gagal tulis ke terminal: {e}"))?;
    s.writer.flush().ok();
    Ok(())
}

#[tauri::command]
fn term_resize(id: u32, cols: u16, rows: u16) -> Result<(), String> {
    let map = term_state()
        .lock()
        .map_err(|e| format!("Terminal lock: {e}"))?;
    let s = map.get(&id).ok_or("Terminal belum dimulai / sudah dimatikan.")?;
    s.master
        .resize(PtySize {
            rows,
            cols,
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|e| format!("Gagal resize PTY: {e}"))
}

#[tauri::command]
fn term_kill(id: u32) -> Result<(), String> {
    let mut map = term_state()
        .lock()
        .map_err(|e| format!("Terminal lock: {e}"))?;
    term_kill_locked(&mut map, id);
    Ok(())
}

// ---------------------------------------------------------------------------
// v1: Search in Files + git branch
// ---------------------------------------------------------------------------

#[derive(Debug, Serialize)]
struct SearchMatch {
    path: String,
    line: usize,
    column: usize,
    text: String,
}

fn is_skipped_dir(name: &str) -> bool {
    matches!(
        name,
        ".git"
            | "node_modules"
            | "target"
            | ".svn"
            | "__pycache__"
            | "dist"
            | "build"
            | ".idea"
            | ".vscode"
    )
}

fn search_dir(
    dir: &Path,
    query: &str,
    case_sensitive: bool,
    whole_word: bool,
    re: Option<&regex::Regex>,
    out: &mut Vec<SearchMatch>,
    cap: usize,
) {
    let rd = match fs::read_dir(dir) {
        Ok(r) => r,
        Err(_) => return,
    };
    let needle = if case_sensitive {
        query.to_string()
    } else {
        query.to_lowercase()
    };
    for ent in rd.flatten() {
        if out.len() >= cap {
            return;
        }
        let name = ent.file_name().to_string_lossy().to_string();
        let path = ent.path();
        let md = match ent.metadata() {
            Ok(m) => m,
            Err(_) => continue,
        };
        if md.is_dir() {
            if !is_skipped_dir(&name) {
                search_dir(&path, query, case_sensitive, whole_word, re, out, cap);
            }
            continue;
        }
        if !md.is_file() || md.len() > 1_000_000 {
            continue;
        }
        let bytes = match fs::read(&path) {
            Ok(b) => b,
            Err(_) => continue,
        };
        if bytes.iter().take(8192).any(|b| *b == 0) {
            continue; // biner
        }
        let text = match String::from_utf8(bytes) {
            Ok(s) => s,
            Err(_) => continue,
        };
        for (i, line) in text.lines().enumerate() {
            if out.len() >= cap {
                return;
            }
            let col_opt = if let Some(rx) = re {
                // Regex: satu match per baris; whole_word sudah dibungkus \b
                // di search_in_files, case via flag regex.
                rx.find(line).map(|m| m.start())
            } else {
                let hay = if case_sensitive {
                    line.to_string()
                } else {
                    line.to_lowercase()
                };
                let mut start = 0usize;
                let mut found: Option<usize> = None;
                while let Some(off) = hay[start..].find(&needle) {
                    let col = start + off;
                    let ok_word = if whole_word {
                        let before_ok = col == 0
                            || !hay.as_bytes()[col - 1].is_ascii_alphanumeric()
                                && hay.as_bytes()[col - 1] != b'_';
                        let end = col + needle.len();
                        let after_ok = end >= hay.len()
                            || !hay.as_bytes()[end].is_ascii_alphanumeric()
                                && hay.as_bytes()[end] != b'_';
                        before_ok && after_ok
                    } else {
                        true
                    };
                    if ok_word {
                        found = Some(col);
                        break;
                    }
                    start = col + 1;
                    if start >= hay.len() {
                        break;
                    }
                }
                found
            };
            if let Some(col) = col_opt {
                out.push(SearchMatch {
                    path: path.to_string_lossy().to_string(),
                    line: i + 1,
                    column: col + 1,
                    text: line.trim().to_string(),
                });
            }
        }
    }
}

/// Cari teks di semua file teks di bawah `root` (rekursif).
/// Opsi: case sensitive, whole word, regex (toggle .* di panel Search).
/// Hasil dibatasi 500 match.
#[tauri::command]
fn search_in_files(
    root: String,
    query: String,
    case_sensitive: bool,
    whole_word: bool,
    regex: bool,
) -> Result<Vec<SearchMatch>, String> {
    if query.trim().is_empty() {
        return Err("Kata kunci pencarian kosong.".into());
    }
    let dir = Path::new(&root);
    if !dir.is_dir() {
        return Err(format!("Bukan folder: {root}"));
    }
    let re = if regex {
        let pat = if whole_word {
            format!(r"\b(?:{query})\b")
        } else {
            query.clone()
        };
        let compiled = regex::RegexBuilder::new(&pat)
            .case_insensitive(!case_sensitive)
            .build()
            .map_err(|e| format!("Regex tidak valid: {e}"))?;
        Some(compiled)
    } else {
        None
    };
    let mut out: Vec<SearchMatch> = Vec::new();
    search_dir(
        dir,
        &query,
        case_sensitive,
        whole_word,
        re.as_ref(),
        &mut out,
        500,
    );
    Ok(out)
}

/// Buat folder (dipakai tombol New Folder di Explorer).
#[tauri::command]
fn create_dir(path: String) -> Result<String, String> {
    let p = path.trim();
    if p.is_empty() {
        return Err("Path folder kosong.".into());
    }
    fs::create_dir_all(p).map_err(|e| format!("Gagal buat folder: {e}"))?;
    Ok(p.to_string())
}

// ---------------------------------------------------------------------------
// v2.8 — Operasi file Explorer: pindah/rename, salin, hapus, reveal.
// Dipakai drag tab -> folder, Cut/Copy/Paste, F2 Rename (inline), Delete.
// ---------------------------------------------------------------------------

/// Pindah / rename file atau folder. fs::rename gagal lintas drive/partisi
/// (Windows) — fallback: salin rekursif lalu hapus sumber.
#[tauri::command]
fn move_path(from: String, to: String) -> Result<String, String> {
    let src = Path::new(&from);
    let dst = Path::new(&to);
    if !src.exists() {
        return Err(format!("Path tidak ditemukan: {from}"));
    }
    if dst.exists() {
        return Err(format!("Tujuan sudah ada: {to}"));
    }
    if let Some(parent) = dst.parent() {
        if !parent.as_os_str().is_empty() && !parent.exists() {
            return Err(format!("Folder tujuan tidak ada: {}", parent.display()));
        }
    }
    match fs::rename(src, dst) {
        Ok(()) => Ok(to),
        Err(_) => {
            // Lintas volume: salin lalu hapus.
            copy_path_inner(src, dst)?;
            delete_path_inner(src)?;
            Ok(to)
        }
    }
}

fn copy_path_inner(src: &Path, dst: &Path) -> Result<(), String> {
    if src.is_dir() {
        fs::create_dir_all(dst).map_err(|e| format!("Gagal salin folder: {e}"))?;
        let rd = fs::read_dir(src).map_err(|e| format!("Gagal baca folder: {e}"))?;
        for en in rd {
            let en = en.map_err(|e| format!("Gagal baca folder: {e}"))?;
            copy_path_inner(&en.path(), &dst.join(en.file_name()))?;
        }
        Ok(())
    } else {
        if let Some(parent) = dst.parent() {
            if !parent.as_os_str().is_empty() {
                fs::create_dir_all(parent).map_err(|e| format!("Gagal buat folder: {e}"))?;
            }
        }
        fs::copy(src, dst).map_err(|e| format!("Gagal salin file: {e}"))?;
        Ok(())
    }
}

/// Salin file atau folder (rekursif) — dipakai Paste setelah Copy.
#[tauri::command]
fn copy_path(from: String, to: String) -> Result<String, String> {
    let src = Path::new(&from);
    let dst = Path::new(&to);
    if !src.exists() {
        return Err(format!("Path tidak ditemukan: {from}"));
    }
    if dst.exists() {
        return Err(format!("Tujuan sudah ada: {to}"));
    }
    copy_path_inner(src, dst)?;
    Ok(to)
}

fn delete_path_inner(p: &Path) -> Result<(), String> {
    if p.is_dir() {
        fs::remove_dir_all(p).map_err(|e| format!("Gagal hapus folder: {e}"))
    } else {
        fs::remove_file(p).map_err(|e| format!("Gagal hapus file: {e}"))
    }
}

/// Hapus file atau folder (rekursif) — dipakai Delete di context menu.
#[tauri::command]
fn delete_path(path: String) -> Result<(), String> {
    let p = Path::new(&path);
    if !p.exists() {
        return Err(format!("Path tidak ditemukan: {path}"));
    }
    delete_path_inner(p)
}

/// Buka lokasi file/folder di File Explorer Windows (pilih file-nya).
#[tauri::command]
fn reveal_in_explorer(path: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .args(["/select,", &path])
            .spawn()
            .map_err(|e| format!("Gagal buka File Explorer: {e}"))?;
        Ok(())
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = path;
        Err("Reveal in File Explorer hanya didukung di Windows.".into())
    }
}

/// Baca cabang git aktif dari `.git/HEAD` di folder proyek.
/// "main" kalau tidak ada .git (fallback jujur, sama seperti versi iPad).
#[tauri::command]
fn get_git_branch(root: String) -> Result<String, String> {
    let head = Path::new(&root).join(".git").join("HEAD");
    let text = match fs::read_to_string(&head) {
        Ok(s) => s,
        Err(_) => return Ok("main".to_string()),
    };
    let text = text.trim();
    if let Some(rest) = text.strip_prefix("ref: refs/heads/") {
        Ok(rest.to_string())
    } else if text.len() >= 7 {
        Ok("detached".to_string())
    } else {
        Ok("main".to_string())
    }
}

// ---------------------------------------------------------------------------
// Git — FITUR PALING PENTING (prioritas user).
// Branch dibaca LANGSUNG dari .git/HEAD (bukan hardcode), seperti v1.4
// versi iPad. Status + checkout memakai CLI `git` kalau tersedia;
// kalau git tidak ter-install, branch tetap tampil (dari HEAD) dan
// status/checkout mengembalikan pesan jelas.
// ---------------------------------------------------------------------------

/// Cari folder .git asli (tahan worktree: .git bisa berupa file
/// "gitdir: <path>").
fn resolve_git_dir(root: &Path) -> Option<std::path::PathBuf> {
    let dotgit = root.join(".git");
    if dotgit.is_dir() {
        return Some(dotgit);
    }
    if let Ok(text) = fs::read_to_string(&dotgit) {
        if let Some(dir) = text.trim().strip_prefix("gitdir:") {
            let dir = dir.trim();
            let p = Path::new(dir);
            let resolved = if p.is_absolute() {
                p.to_path_buf()
            } else {
                root.join(p)
            };
            if resolved.is_dir() {
                return Some(resolved);
            }
        }
    }
    None
}

fn branch_from_head(git_dir: &Path) -> String {
    match fs::read_to_string(git_dir.join("HEAD")) {
        Ok(text) => {
            let text = text.trim();
            if let Some(rest) = text.strip_prefix("ref: refs/heads/") {
                rest.to_string()
            } else if text.len() >= 7 {
                "detached".to_string()
            } else {
                "main".to_string()
            }
        }
        Err(_) => "main".to_string(),
    }
}

fn collect_branches(git_dir: &Path, out: &mut Vec<String>) {
    // 1) refs/heads/** (loose refs, rekursif — nama branch boleh pakai /)
    fn walk(dir: &Path, prefix: &str, out: &mut Vec<String>) {
        if let Ok(rd) = fs::read_dir(dir) {
            for ent in rd.flatten() {
                let name = ent.file_name().to_string_lossy().to_string();
                let path = ent.path();
                if path.is_dir() {
                    walk(&path, &format!("{prefix}{name}/"), out);
                } else {
                    out.push(format!("{prefix}{name}"));
                }
            }
        }
    }
    walk(&git_dir.join("refs").join("heads"), "", out);
    // 2) packed-refs (branch yang sudah di-pack tidak ada file-nya)
    if let Ok(packed) = fs::read_to_string(git_dir.join("packed-refs")) {
        for line in packed.lines() {
            if line.starts_with('#') || line.starts_with('^') {
                continue;
            }
            if let Some(rest) = line.split_once(' ') {
                if let Some(name) = rest.1.strip_prefix("refs/heads/") {
                    let name = name.trim().to_string();
                    if !out.contains(&name) {
                        out.push(name);
                    }
                }
            }
        }
    }
    out.sort();
    out.dedup();
}

fn run_git(root: &Path, args: &[&str]) -> Option<String> {
    let out = std::process::Command::new("git")
        .args(args)
        .current_dir(root)
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    Some(String::from_utf8_lossy(&out.stdout).to_string())
}

#[derive(Debug, Serialize)]
struct GitInfo {
    branch: String,
    branches: Vec<String>,
    changed: Vec<String>,
    /// Huruf status per file di `changed` (sejajar indeks): M/A/D/R/U.
    changed_status: Vec<String>,
    /// v2.5: sejajar `changed` — true kalau file sudah di-stage (kolom X
    /// porcelain bukan spasi dan bukan '?'). Dipakai SCM untuk memisahkan
    /// "Staged Changes" vs "Changes" dan tombol stage/unstage per file.
    changed_staged: Vec<bool>,
    ahead: Option<u32>,
    behind: Option<u32>,
    git_available: bool,
}

/// Satu panggilan untuk status bar + picker branch:
/// branch aktif, daftar branch lokal, file berubah (porcelain),
/// ahead/behind vs upstream (null kalau tidak ada upstream / git tidak ada).
#[tauri::command]
fn git_info(root: String) -> Result<GitInfo, String> {
    let rootp = Path::new(&root);
    let git_dir = match resolve_git_dir(rootp) {
        Some(d) => d,
        None => {
            return Ok(GitInfo {
                branch: "main".to_string(),
                branches: vec![],
                changed: vec![],
                changed_status: vec![],
                changed_staged: vec![],
                ahead: None,
                behind: None,
                git_available: false,
            })
        }
    };
    let branch = branch_from_head(&git_dir);
    let mut branches = Vec::new();
    collect_branches(&git_dir, &mut branches);
    if branches.is_empty() {
        branches.push(branch.clone());
    }
    // Status via CLI git (opsional — gagal = list kosong, bukan error).
    let mut changed: Vec<String> = Vec::new();
    let mut changed_status: Vec<String> = Vec::new();
    let mut changed_staged: Vec<bool> = Vec::new();
    let mut git_available = false;
    if let Some(out) = run_git(rootp, &["status", "--porcelain=v1"]) {
        git_available = true;
        for line in out.lines() {
            if line.len() < 4 {
                continue;
            }
            let xy = &line[..2];
            let staged = xy.as_bytes()[0] != b' ' && xy.as_bytes()[0] != b'?';
            let st = if xy.contains('?') {
                "U"
            } else if xy.contains('A') {
                "A"
            } else if xy.contains('D') {
                "D"
            } else if xy.contains('R') {
                "R"
            } else {
                "M"
            };
            let mut path = line[3..].trim().to_string();
            if let Some((_, new)) = path.split_once(" -> ") {
                path = new.to_string();
            }
            changed.push(path);
            changed_status.push(st.to_string());
            changed_staged.push(staged);
            if changed.len() >= 50 {
                break;
            }
        }
    } else if std::process::Command::new("git")
        .arg("--version")
        .output()
        .is_ok()
    {
        git_available = true;
    }
    let (ahead, behind) = match run_git(
        rootp,
        &["rev-list", "--left-right", "--count", "HEAD...@{upstream}"],
    ) {
        Some(out) => {
            let parts: Vec<&str> = out.trim().split('\t').collect();
            if parts.len() == 2 {
                (parts[0].parse().ok(), parts[1].parse().ok())
            } else {
                (None, None)
            }
        }
        None => (None, None),
    };
    Ok(GitInfo {
        branch,
        branches,
        changed,
        changed_status,
        changed_staged,
        ahead,
        behind,
        git_available,
    })
}

/// Checkout branch lokal. Nama divalidasi ketat (cegah injeksi perintah
/// lewat nama branch). Setelah checkout, frontend me-reload tab + Explorer.
#[tauri::command]
fn checkout_branch(root: String, branch: String) -> Result<String, String> {
    let b = branch.trim();
    if b.is_empty()
        || b == "-"
        || b.contains("..")
        || b.contains(' ')
        || b.starts_with('-')
        || b.contains("--")
    {
        return Err(format!("Nama branch tidak valid: {b}"));
    }
    if !b
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '/' | '-' | '_' | '.'))
    {
        return Err(format!("Nama branch tidak valid: {b}"));
    }
    let rootp = Path::new(&root);
    if resolve_git_dir(rootp).is_none() {
        return Err("Folder ini bukan repo git (tidak ada .git).".into());
    }
    let out = std::process::Command::new("git")
        .args(["checkout", b])
        .current_dir(rootp)
        .output()
        .map_err(|e| format!("git tidak ditemukan / gagal dijalankan: {e}"))?;
    let mut msg = String::from_utf8_lossy(&out.stdout).to_string();
    msg.push_str(&String::from_utf8_lossy(&out.stderr));
    if !out.status.success() {
        return Err(format!("git checkout gagal: {}", msg.trim()));
    }
    Ok(msg.trim().to_string())
}

#[derive(Debug, Serialize)]
struct GitLogEntry {
    hash: String,
    author: String,
    date: String,
    message: String,
}

/// git log --oneline ringkas (30 commit terakhir) untuk panel Source Control > Graph.
#[tauri::command]
fn git_log(root: String) -> Result<Vec<GitLogEntry>, String> {
    let rootp = Path::new(&root);
    if resolve_git_dir(rootp).is_none() {
        return Ok(vec![]);
    }
    let out = match run_git(
        rootp,
        &[
            "log",
            "--format=%H%x1f%an%x1f%ad%x1f%s",
            "--date=short",
            "-30",
        ],
    ) {
        Some(o) => o,
        None => return Ok(vec![]),
    };
    let mut entries = Vec::new();
    for line in out.lines() {
        let parts: Vec<&str> = line.split('\u{1f}').collect();
        if parts.len() != 4 {
            continue;
        }
        entries.push(GitLogEntry {
            hash: parts[0].chars().take(7).collect(),
            author: parts[1].to_string(),
            date: parts[2].to_string(),
            message: parts[3].to_string(),
        });
    }
    Ok(entries)
}

/// Commit dari panel Source Control.
/// v2.5: kalau ada perubahan yang sudah di-stage (tombol + di SCM),
/// commit HANYA yang staged — hormati stage/unstage per file.
/// Kalau tidak ada yang di-stage, stage semua dulu (perilaku lama).
/// Pesan wajib diisi; nama tidak dipakai untuk perintah shell (argumen
/// terpisah, bukan string shell) sehingga aman dari injeksi.
#[tauri::command]
fn git_commit(root: String, message: String) -> Result<String, String> {
    let msg = message.trim();
    if msg.is_empty() {
        return Err("Pesan commit kosong. Isi dulu kotak Message.".into());
    }
    let rootp = Path::new(&root);
    if resolve_git_dir(rootp).is_none() {
        return Err("Folder ini bukan repo git (tidak ada .git).".into());
    }
    // `git diff --cached --quiet` exit 0 = tidak ada staged, 1 = ada staged.
    let has_staged = std::process::Command::new("git")
        .args(["diff", "--cached", "--quiet"])
        .current_dir(rootp)
        .output()
        .map(|o| !o.status.success())
        .unwrap_or(false);
    if !has_staged {
        let add = std::process::Command::new("git")
            .args(["add", "-A"])
            .current_dir(rootp)
            .output()
            .map_err(|e| format!("git tidak ditemukan / gagal dijalankan: {e}"))?;
        if !add.status.success() {
            return Err(format!(
                "git add gagal: {}",
                String::from_utf8_lossy(&add.stderr).trim()
            ));
        }
    }
    let out = std::process::Command::new("git")
        .args(["commit", "-m", msg])
        .current_dir(rootp)
        .output()
        .map_err(|e| format!("git tidak ditemukan / gagal dijalankan: {e}"))?;
    let mut text = String::from_utf8_lossy(&out.stdout).to_string();
    text.push_str(&String::from_utf8_lossy(&out.stderr));
    if !out.status.success() {
        return Err(format!("git commit gagal: {}", text.trim()));
    }
    Ok(text.trim().to_string())
}

/// v2.5: stage / unstage / discard / diff per file.
/// Path HARUS relatif terhadap root repo (tanpa `..`, tanpa absolut,
/// tanpa awalan `-`) — dicegah traversal keluar repo. Argumen dilewatkan
/// terpisah ke `git` (bukan string shell) sehingga aman dari injeksi.
fn validate_repo_rel_path(root: &Path, rel: &str) -> Result<std::path::PathBuf, String> {
    let rel = rel.trim().replace('\\', "/");
    if rel.is_empty()
        || rel.starts_with('/')
        || rel.starts_with('-')
        || rel.split('/').any(|seg| seg == ".." || seg == "." || seg.is_empty())
    {
        return Err(format!("Path file tidak valid: {rel}"));
    }
    let full = root.join(&rel);
    // Canonicalize: file harus benar-benar ada di bawah root.
    let canon_root = root
        .canonicalize()
        .map_err(|_| "Root repo tidak ditemukan.".to_string())?;
    // Untuk discard file terhapus, file mungkin tidak ada — cek parent-nya.
    let probe = if full.exists() {
        full.canonicalize().map_err(|_| format!("File tidak ditemukan: {rel}"))?
    } else {
        match full.parent().map(|p| p.canonicalize()) {
            Some(Ok(p)) => p,
            _ => return Err(format!("File tidak ditemukan: {rel}")),
        }
    };
    if !probe.starts_with(&canon_root) {
        return Err(format!("Path di luar repo: {rel}"));
    }
    Ok(full)
}

fn run_git_checked(root: &Path, args: &[&str]) -> Result<String, String> {
    let out = std::process::Command::new("git")
        .args(args)
        .current_dir(root)
        .output()
        .map_err(|e| format!("git tidak ditemukan / gagal dijalankan: {e}"))?;
    let mut text = String::from_utf8_lossy(&out.stdout).to_string();
    text.push_str(&String::from_utf8_lossy(&out.stderr));
    if !out.status.success() {
        return Err(format!("git gagal: {}", text.trim()));
    }
    Ok(text.trim().to_string())
}

/// git add -- <file> (stage satu file).
#[tauri::command]
fn git_stage_file(root: String, file: String) -> Result<String, String> {
    let rootp = Path::new(&root);
    if resolve_git_dir(rootp).is_none() {
        return Err("Folder ini bukan repo git (tidak ada .git).".into());
    }
    let full = validate_repo_rel_path(rootp, &file)?;
    let rel = full
        .strip_prefix(rootp)
        .unwrap_or(&full)
        .to_string_lossy()
        .to_string();
    run_git_checked(rootp, &["add", "--", &rel])
}

/// git restore --staged -- <file> (unstage satu file).
#[tauri::command]
fn git_unstage_file(root: String, file: String) -> Result<String, String> {
    let rootp = Path::new(&root);
    if resolve_git_dir(rootp).is_none() {
        return Err("Folder ini bukan repo git (tidak ada .git).".into());
    }
    let full = validate_repo_rel_path(rootp, &file)?;
    let rel = full
        .strip_prefix(rootp)
        .unwrap_or(&full)
        .to_string_lossy()
        .to_string();
    run_git_checked(rootp, &["restore", "--staged", "--", &rel])
}

/// git restore -- <file> (buang perubahan kerja satu file, kembalikan ke HEAD).
/// File untracked dihapus dari disk (git clean -f -- <file>) — konfirmasi
/// sudah ditangani frontend sebelum memanggil ini.
#[tauri::command]
fn git_discard_file(root: String, file: String) -> Result<String, String> {
    let rootp = Path::new(&root);
    if resolve_git_dir(rootp).is_none() {
        return Err("Folder ini bukan repo git (tidak ada .git).".into());
    }
    let full = validate_repo_rel_path(rootp, &file)?;
    let rel = full
        .strip_prefix(rootp)
        .unwrap_or(&full)
        .to_string_lossy()
        .to_string();
    let is_tracked = run_git(rootp, &["ls-files", "--error-unmatch", "--", &rel]).is_some();
    if is_tracked {
        run_git_checked(rootp, &["restore", "--", &rel])
    } else {
        run_git_checked(rootp, &["clean", "-f", "--", &rel])
    }
}

#[derive(Debug, Serialize)]
struct GitDiff {
    staged: String,
    unstaged: String,
}

/// git diff -- <file> (unstaged) + git diff --cached -- <file> (staged).
/// File untracked: kedua string kosong — frontend menampilkan catatan.
#[tauri::command]
fn git_diff_file(root: String, file: String) -> Result<GitDiff, String> {
    let rootp = Path::new(&root);
    if resolve_git_dir(rootp).is_none() {
        return Err("Folder ini bukan repo git (tidak ada .git).".into());
    }
    let full = validate_repo_rel_path(rootp, &file)?;
    let rel = full
        .strip_prefix(rootp)
        .unwrap_or(&full)
        .to_string_lossy()
        .to_string();
    let unstaged = run_git(rootp, &["diff", "--", &rel]).unwrap_or_default();
    let staged = run_git(rootp, &["diff", "--cached", "--", &rel]).unwrap_or_default();
    Ok(GitDiff { staged, unstaged })
}

// ---------------------------------------------------------------------------
// v2.6: Extensions via Open VSX — install theme/snippet pack.
// BATAS JUJUR: LuminaCode TIDAK punya extension host VS Code, jadi extension
// VS Code asli (yang butuh API vscode.*) TIDAK BISA jalan. Yang BISA:
//  - theme pack (contributes.themes): warna + tokenColors di-extract lalu
//    diterapkan sebagai tema LuminaCode (frontend mengonversi).
//  - snippet pack (contributes.snippets): snippet JSON di-extract lalu
//    didaftarkan sebagai completion di Monaco (frontend).
// Extension lain: browse-only di panel Extensions, dengan penjelasan.
// Keamanan: URL download HARUS dari host open-vsx.org; VSIX dibatasi 10 MB;
// file di dalam zip dibatasi ukurannya; path zip traversal ("../") ditolak
// (zip crate by_name hanya membaca nama persis yang diminta).
// ---------------------------------------------------------------------------

#[derive(Debug, Serialize)]
struct OvsxTheme {
    label: String,
    theme_type: String,
    colors: serde_json::Value,
    token_colors: serde_json::Value,
}

#[derive(Debug, Serialize)]
struct OvsxSnippets {
    language: String,
    snippets: serde_json::Value,
}

#[derive(Debug, Serialize)]
struct OvsxInstall {
    kind: String, // "theme" | "snippet" | "other"
    name: String,
    themes: Vec<OvsxTheme>,
    snippets: Vec<OvsxSnippets>,
}

fn read_zip_text(
    archive: &mut zip::ZipArchive<std::io::Cursor<Vec<u8>>>,
    name: &str,
    max_bytes: usize,
) -> Option<String> {
    if name.contains("..") {
        return None;
    }
    let mut f = archive.by_name(name).ok()?;
    if f.size() as usize > max_bytes {
        return None;
    }
    let mut s = String::new();
    f.read_to_string(&mut s).ok()?;
    Some(s)
}

#[tauri::command]
async fn install_ovsx_extension(download_url: String) -> Result<OvsxInstall, String> {
    let url = download_url.trim().to_string();
    if !url.starts_with("https://open-vsx.org/api/") {
        return Err("URL download harus dari open-vsx.org.".into());
    }
    if !url.ends_with(".vsix") {
        return Err("URL download bukan file .vsix.".into());
    }
    let client = http_client()?;
    let resp = client
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("Gagal download VSIX: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("Download VSIX HTTP {}.", resp.status().as_u16()));
    }
    let bytes = resp
        .bytes()
        .await
        .map_err(|e| format!("Gagal baca VSIX: {e}"))?
        .to_vec();
    if bytes.len() > 10_000_000 {
        return Err("VSIX terlalu besar (>10 MB).".into());
    }
    let mut archive = zip::ZipArchive::new(std::io::Cursor::new(bytes))
        .map_err(|e| format!("VSIX bukan zip yang valid: {e}"))?;
    let pkg_txt = read_zip_text(&mut archive, "extension/package.json", 500_000)
        .ok_or("package.json tidak ditemukan di VSIX.".to_string())?;
    let pkg: serde_json::Value = serde_json::from_str(&pkg_txt)
        .map_err(|e| format!("package.json bukan JSON: {e}"))?;
    let name = pkg
        .get("displayName")
        .or_else(|| pkg.get("name"))
        .and_then(|v| v.as_str())
        .unwrap_or("extension")
        .to_string();
    let mut out = OvsxInstall {
        kind: "other".to_string(),
        name,
        themes: Vec::new(),
        snippets: Vec::new(),
    };
    let contributes = pkg.get("contributes").cloned().unwrap_or(serde_json::Value::Null);
    // --- themes ---
    if let Some(themes) = contributes.get("themes").and_then(|v| v.as_array()) {
        for t in themes.iter().take(5) {
            let label = t
                .get("label")
                .and_then(|v| v.as_str())
                .unwrap_or("Theme")
                .to_string();
            let path = match t.get("path").and_then(|v| v.as_str()) {
                Some(p) => p.trim_start_matches("./").to_string(),
                None => continue,
            };
            let full = format!("extension/{path}");
            if let Some(txt) = read_zip_text(&mut archive, &full, 500_000) {
                if let Ok(theme_json) = serde_json::from_str::<serde_json::Value>(&txt) {
                    out.themes.push(OvsxTheme {
                        label,
                        theme_type: theme_json
                            .get("type")
                            .and_then(|v| v.as_str())
                            .unwrap_or("dark")
                            .to_string(),
                        colors: theme_json
                            .get("colors")
                            .cloned()
                            .unwrap_or(serde_json::Value::Null),
                        token_colors: theme_json
                            .get("tokenColors")
                            .cloned()
                            .unwrap_or(serde_json::Value::Null),
                    });
                }
            }
        }
    }
    // --- snippets ---
    if let Some(snips) = contributes.get("snippets").and_then(|v| v.as_array()) {
        for s in snips.iter().take(10) {
            let lang = s
                .get("language")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let path = match s.get("path").and_then(|v| v.as_str()) {
                Some(p) => p.trim_start_matches("./").to_string(),
                None => continue,
            };
            if lang.is_empty() {
                continue;
            }
            let full = format!("extension/{path}");
            if let Some(txt) = read_zip_text(&mut archive, &full, 200_000) {
                if let Ok(sn_json) = serde_json::from_str::<serde_json::Value>(&txt) {
                    out.snippets.push(OvsxSnippets {
                        language: lang,
                        snippets: sn_json,
                    });
                }
            }
        }
    }
    out.kind = if !out.themes.is_empty() {
        "theme".to_string()
    } else if !out.snippets.is_empty() {
        "snippet".to_string()
    } else {
        "other".to_string()
    };
    Ok(out)
}

// ---------------------------------------------------------------------------
// v2.6.1 — Live Preview bawaan (BUG 6: user mau install Live Preview dari
// Open VSX, tapi extension itu butuh extension host VS Code sehingga
// tidak bisa jalan di LuminaCode). Pengganti native: server HTTP lokal
// (std::net::TcpListener saja, tanpa dependensi baru) yang melayani file
// dari root project di 127.0.0.1:PORT, dengan auto-reload: file .html
// disuntik script yang mem-poll /__lumina_version tiap 1 detik; versi
// di-bump di write_text_file (setiap Ctrl+S) — simpan file → preview
// reload sendiri. Hanya melayani dalam root project (canonicalize +
// starts_with) — cegah path traversal.
// ---------------------------------------------------------------------------
static LIVE_VERSION: AtomicU64 = AtomicU64::new(0);

struct LivePreviewState {
    port: u16,
    stop: Arc<AtomicBool>,
}
static LIVE_PREVIEW: OnceLock<Mutex<Option<LivePreviewState>>> = OnceLock::new();
fn live_preview_state() -> &'static Mutex<Option<LivePreviewState>> {
    LIVE_PREVIEW.get_or_init(|| Mutex::new(None))
}

#[derive(Debug, Serialize)]
struct LivePreviewStatus {
    running: bool,
    port: Option<u16>,
}

fn live_content_type(ext: &str) -> &'static str {
    match ext {
        "html" | "htm" => "text/html; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "json" => "application/json",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "svg" => "image/svg+xml",
        "webp" => "image/webp",
        "ico" => "image/x-icon",
        "mp4" => "video/mp4",
        "webm" => "video/webm",
        "mp3" => "audio/mpeg",
        "wav" => "audio/wav",
        "txt" | "md" => "text/plain; charset=utf-8",
        "xml" => "application/xml",
        "pdf" => "application/pdf",
        "woff" => "font/woff",
        "woff2" => "font/woff2",
        "ttf" => "font/ttf",
        _ => "application/octet-stream",
    }
}

fn url_decode(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out: Vec<u8> = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let Ok(v) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                out.push(v);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).to_string()
}

fn live_respond(mut stream: TcpStream, status: &str, content_type: &str, body: &[u8]) {
    let header = format!(
        "HTTP/1.1 {status}\r\nContent-Type: {content_type}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
        body.len()
    );
    let _ = stream.write_all(header.as_bytes());
    let _ = stream.write_all(body);
    let _ = stream.flush();
}

/// v2.8.2 (SECURITY): resolusi path Live Preview — pure, teruji.
/// Kembalikan Ok(path kanonik di dalam root) atau Err(status HTTP):
/// 403 = traversal (`..`, absolut, backslash), 404 = tidak ada/bukan file.
/// Pertahanan berlapis: (1) tolak segmen `..` dan backslash SEBELUM
/// canonicalize, (2) canonicalize lalu `starts_with(root)` — symlink di
/// dalam root yang menunjuk ke luar juga tertolak. Root HARUS sudah
/// canonical (live_preview_start melakukan itu); di sini di-canonicalize
/// lagi defensif supaya fungsi ini aman dipanggil dari mana pun.
fn resolve_live_path(root: &Path, raw_path: &str) -> Result<std::path::PathBuf, u16> {
    let canon_root = root.canonicalize().map_err(|_| 404u16)?;
    let decoded = url_decode(raw_path);
    let rel = decoded.trim_start_matches('/').split('?').next().unwrap_or("");
    let mut target = canon_root.clone();
    if !rel.is_empty() {
        for seg in rel.split('/') {
            if seg.is_empty() || seg == "." {
                continue;
            }
            // Backslash adalah pemisah path di Windows — segmen yang
            // mengandungnya (mis. `..%5c..%5csecret`) tidak pernah sah
            // sebagai nama file tunggal; tolak sebelum PathBuf sempat
            // menafsirkannya sebagai pemisah.
            if seg == ".." || seg.contains('\\') {
                return Err(403);
            }
            target.push(seg);
        }
    }
    if target.is_dir() {
        target.push("index.html");
    }
    let canon = target.canonicalize().map_err(|_| 404u16)?;
    if !canon.starts_with(&canon_root) || !canon.is_file() {
        return Err(404);
    }
    Ok(canon)
}

#[cfg(test)]
mod live_preview_tests {
    use super::*;
    use std::fs as test_fs;

    fn setup() -> std::path::PathBuf {
        // Tanpa crate tempdir: pakai folder unik di std::env::temp_dir().
        let base = std::env::temp_dir().join(format!(
            "lumina-lp-test-{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        test_fs::create_dir_all(base.join("sub")).unwrap();
        test_fs::write(base.join("index.html"), "<h1>hi</h1>").unwrap();
        test_fs::write(base.join("sub").join("page.html"), "sub").unwrap();
        test_fs::write(base.join("sub").join("index.html"), "sub-index").unwrap();
        base
    }

    #[test]
    fn traversal_ditolak() {
        let root = setup();
        // `..` mentah, ter-encode sekali, ter-encode sebagai %2f, backslash.
        // Semua harus 403 — penolakan terjadi SEBELUM canonicalize, jadi
        // tidak tergantung apakah file di luar root benar-benar ada.
        for p in [
            "/../lumina-lp-outside.txt",
            "/%2e%2e/lumina-lp-outside.txt",
            "/%2e%2e%2flumina-lp-outside.txt",
            "/..%2flumina-lp-outside.txt",
            "/sub/../../lumina-lp-outside.txt",
            "/..%5clumina-lp-outside.txt",
            "/..\\lumina-lp-outside.txt",
        ] {
            assert_eq!(resolve_live_path(&root, p), Err(403), "lolos: {p}");
        }
        // Symlink di dalam root yang menunjuk ke luar → 404 (bukan 200).
        #[cfg(unix)]
        {
            let outside = std::env::temp_dir().join("lumina-lp-outside-secret.txt");
            test_fs::write(&outside, "rahasia").unwrap();
            std::os::unix::fs::symlink(&outside, root.join("link.html")).unwrap();
            assert_eq!(resolve_live_path(&root, "/link.html"), Err(404));
            let _ = test_fs::remove_file(&outside);
        }
        // File sah tetap bisa diakses; direktori → index.html; query diabaikan.
        assert!(resolve_live_path(&root, "/index.html").is_ok());
        assert!(resolve_live_path(&root, "/sub/page.html").is_ok());
        assert!(resolve_live_path(&root, "/sub/").is_ok());
        assert!(resolve_live_path(&root, "/index.html?x=1").is_ok());
        assert_eq!(resolve_live_path(&root, "/tidak-ada.html"), Err(404));
        let _ = test_fs::remove_dir_all(&root);
    }
}

fn handle_live_conn(mut stream: TcpStream, root: &Path) {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
    let mut buf = [0u8; 16384];
    let n = match stream.read(&mut buf) {
        Ok(n) if n > 0 => n,
        _ => return,
    };
    let req = String::from_utf8_lossy(&buf[..n]).to_string();
    let first = req.lines().next().unwrap_or("");
    let mut parts = first.split_whitespace();
    let method = parts.next().unwrap_or("");
    let raw_path = parts.next().unwrap_or("/");
    if method != "GET" {
        live_respond(stream, "405 Method Not Allowed", "text/plain", b"Method tidak didukung.");
        return;
    }
    // Endpoint versi untuk auto-reload.
    if raw_path == "/__lumina_version" {
        let v = LIVE_VERSION.load(Ordering::SeqCst).to_string();
        live_respond(stream, "200 OK", "text/plain", v.as_bytes());
        return;
    }
    // v2.8.2: resolusi path terpusat di resolve_live_path() (teruji) —
    // traversal -> 403, tidak ada/bukan file -> 404.
    let canon = match resolve_live_path(root, raw_path) {
        Ok(c) => c,
        Err(403) => {
            live_respond(stream, "403 Forbidden", "text/plain", b"Akses di luar root project dilarang.");
            return;
        }
        Err(_) => {
            live_respond(stream, "404 Not Found", "text/plain", b"File tidak ditemukan.");
            return;
        }
    };
    let bytes = match fs::read(&canon) {
        Ok(b) => b,
        Err(_) => {
            live_respond(stream, "404 Not Found", "text/plain", b"File tidak ditemukan.");
            return;
        }
    };
    let ext = canon
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    let ctype = live_content_type(&ext);
    let body: Vec<u8> = if ext == "html" || ext == "htm" {
        // Suntik script auto-reload (poll /__lumina_version tiap 1 detik).
        let mut html = String::from_utf8_lossy(&bytes).to_string();
        let script = "<script>(function(){var v=null;setInterval(async function(){try{var r=await fetch('/__lumina_version');var t=await r.text();if(v===null){v=t;}else if(v!==t){location.reload();}}catch(e){}},1000);})();</script>";
        if let Some(pos) = html.to_lowercase().rfind("</body>") {
            html.insert_str(pos, script);
        } else {
            html.push_str(script);
        }
        html.into_bytes()
    } else {
        bytes
    };
    live_respond(stream, "200 OK", ctype, &body);
}

#[tauri::command]
fn live_preview_start(root: String) -> Result<u16, String> {
    let _ = live_preview_stop();
    let root_path = Path::new(&root)
        .canonicalize()
        .map_err(|e| format!("Folder tidak valid: {e}"))?;
    if !root_path.is_dir() {
        return Err("Folder project tidak ditemukan.".into());
    }
    let listener = TcpListener::bind("127.0.0.1:0")
        .map_err(|e| format!("Gagal bind Live Preview: {e}"))?;
    let port = listener
        .local_addr()
        .map_err(|e| format!("Gagal baca port Live Preview: {e}"))?
        .port();
    listener
        .set_nonblocking(true)
        .map_err(|e| format!("Gagal set nonblocking: {e}"))?;
    let stop = Arc::new(AtomicBool::new(false));
    let stop2 = stop.clone();
    std::thread::spawn(move || loop {
        if stop2.load(Ordering::Relaxed) {
            break;
        }
        match listener.accept() {
            Ok((stream, _)) => {
                let root2 = root_path.clone();
                std::thread::spawn(move || handle_live_conn(stream, &root2));
            }
            Err(ref e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                std::thread::sleep(Duration::from_millis(50));
            }
            Err(_) => break,
        }
    });
    {
        let mut st = live_preview_state()
            .lock()
            .map_err(|e| format!("Live Preview lock: {e}"))?;
        *st = Some(LivePreviewState { port, stop });
    }
    Ok(port)
}

#[tauri::command]
fn live_preview_stop() -> Result<(), String> {
    let mut st = live_preview_state()
        .lock()
        .map_err(|e| format!("Live Preview lock: {e}"))?;
    if let Some(s) = st.take() {
        s.stop.store(true, Ordering::Relaxed);
    }
    Ok(())
}

#[tauri::command]
fn live_preview_status() -> Result<LivePreviewStatus, String> {
    let st = live_preview_state()
        .lock()
        .map_err(|e| format!("Live Preview lock: {e}"))?;
    match &*st {
        Some(s) => Ok(LivePreviewStatus {
            running: true,
            port: Some(s.port),
        }),
        None => Ok(LivePreviewStatus {
            running: false,
            port: None,
        }),
    }
}

// ---------------------------------------------------------------------------
// v2.7.1 — Discord Rich Presence (IPC lokal ke Discord desktop).
// Arsitektur: satu thread worker yang MEMILIKI DiscordIpcClient (client
// tidak pernah dikirim antar-thread, jadi tidak ada masalah Send/Sync).
// Frontend memanggil command `discord_rpc_update` tiap ganti file/folder;
// command hanya mengirim pesan lewat channel (tidak pernah block).
// Kalau Discord tidak jalan / Client ID kosong: connect gagal diam-diam,
// tidak ada popup error, tidak ada overhead (percobaan connect di-throttle
// 10 detik). Client ID TIDAK PERNAH di-hardcode — diisi user di Settings.
// ---------------------------------------------------------------------------
enum DiscordMsg {
    Update {
        enabled: bool,
        client_id: String,
        details: String,
        state: String,
        start: u64,
    },
}

static DISCORD_TX: OnceLock<Mutex<Option<std::sync::mpsc::Sender<DiscordMsg>>>> =
    OnceLock::new();

fn discord_sender() -> Option<std::sync::mpsc::Sender<DiscordMsg>> {
    let cell = DISCORD_TX.get_or_init(|| Mutex::new(None));
    let mut guard = cell.lock().ok()?;
    if guard.is_none() {
        let (tx, rx) = std::sync::mpsc::channel::<DiscordMsg>();
        std::thread::spawn(move || discord_worker(rx));
        *guard = Some(tx.clone());
        return Some(tx);
    }
    guard.clone()
}

fn discord_worker(rx: std::sync::mpsc::Receiver<DiscordMsg>) {
    let mut client: Option<DiscordIpcClient> = None;
    let mut client_id = String::new();
    let mut last_attempt = std::time::Instant::now() - Duration::from_secs(60);
    while let Ok(msg) = rx.recv() {
        // Gabungkan pesan yang menumpuk — hanya yang terbaru yang dipakai.
        let mut msg = msg;
        while let Ok(m) = rx.try_recv() {
            msg = m;
        }
        let DiscordMsg::Update {
            enabled,
            client_id: cid,
            details,
            state,
            start,
        } = msg;
        let cid = cid.trim().to_string();
        if !enabled || cid.is_empty() {
            if let Some(mut c) = client.take() {
                let _ = c.clear_activity();
                let _ = c.close();
            }
            client_id.clear();
            continue;
        }
        if client.is_none() {
            // Discord mungkin belum jalan — throttle percobaan connect
            // (kecuali Client ID baru saja diganti, langsung coba).
            if cid == client_id && last_attempt.elapsed() < Duration::from_secs(10) {
                continue;
            }
            last_attempt = std::time::Instant::now();
            client_id = cid.clone();
            match DiscordIpcClient::new(&cid) {
                Ok(mut c) => {
                    if c.connect().is_ok() {
                        client = Some(c);
                    }
                }
                Err(_) => { /* Client ID tidak valid — diam saja */ }
            }
        } else if cid != client_id {
            // Client ID diganti saat sudah terhubung — reconnect.
            if let Some(mut c) = client.take() {
                let _ = c.close();
            }
            client_id = cid.clone();
            last_attempt = std::time::Instant::now();
            if let Ok(mut c) = DiscordIpcClient::new(&cid) {
                if c.connect().is_ok() {
                    client = Some(c);
                }
            }
        }
        if let Some(c) = client.as_mut() {
            let activity = Activity::new()
                .details(&details)
                .state(&state)
                .timestamps(Timestamps::new().start(start as i64));
            if c.set_activity(activity).is_err() {
                // Koneksi putus (Discord ditutup) — buang client, coba
                // lagi di update berikutnya (throttle 10 detik).
                if let Some(mut c) = client.take() {
                    let _ = c.close();
                }
            }
        }
    }
}

#[tauri::command]
fn discord_rpc_update(
    enabled: bool,
    client_id: String,
    details: String,
    state: String,
    start: u64,
) -> Result<(), String> {
    if let Some(tx) = discord_sender() {
        let _ = tx.send(DiscordMsg::Update {
            enabled,
            client_id,
            details,
            state,
            start,
        });
    }
    Ok(())
}

// ---------------------------------------------------------------------------
// v2.7.1 — Drag & Drop dari File Explorer Windows (OS).
// Tauri 2: `on_drag_drop_event` di jendela main menerima event OS
// (Enter/Over/Drop/Leave) beserta path aslinya — path OS tidak selalu
// tersedia lewat DOM `dataTransfer`, jadi jalur Rust inilah yang dipakai.
// Event diteruskan ke frontend sebagai `os-drag-*` (bukan `tauri://`
// bawaan, supaya tidak ada handler ganda).
// ---------------------------------------------------------------------------
#[derive(Debug, Clone, Serialize)]
struct OsDragPayload {
    paths: Vec<String>,
    position: Option<[f64; 2]>,
}

fn os_drag_paths(paths: &[std::path::PathBuf]) -> Vec<String> {
    paths
        .iter()
        .map(|p| p.to_string_lossy().to_string())
        .collect()
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            if let Some(win) = app.get_webview_window("main") {
                let w = win.clone();
                // Tauri 2: drag-drop OS datang lewat WindowEvent::DragDrop
                // (bukan on_drag_drop_event — method itu tidak ada di
                // WebviewWindow versi ini). Posisi dalam f64 (physical px).
                win.on_window_event(move |event| {
                    let ev = match event {
                        WindowEvent::DragDrop(e) => e,
                        _ => return,
                    };
                    match ev {
                        DragDropEvent::Enter { paths, position } => {
                            let _ = w.emit(
                                "os-drag-enter",
                                OsDragPayload {
                                    paths: os_drag_paths(&paths),
                                    position: Some([position.x, position.y]),
                                },
                            );
                        }
                        DragDropEvent::Over { position } => {
                            let _ = w.emit(
                                "os-drag-over",
                                OsDragPayload {
                                    paths: vec![],
                                    position: Some([position.x, position.y]),
                                },
                            );
                        }
                        DragDropEvent::Drop { paths, position } => {
                            let _ = w.emit(
                                "os-drag-drop",
                                OsDragPayload {
                                    paths: os_drag_paths(&paths),
                                    position: Some([position.x, position.y]),
                                },
                            );
                        }
                        DragDropEvent::Leave => {
                            let _ = w.emit(
                                "os-drag-leave",
                                OsDragPayload {
                                    paths: vec![],
                                    position: None,
                                },
                            );
                        }
                        // DragDropEvent non-exhaustive — varian baru di
                        // Tauri mendatang tidak boleh merusak build.
                        _ => {}
                    }
                });
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_dir,
            stat_path,
            discord_rpc_update,
            read_text_file,
            write_text_file,
            create_dir,
            move_path,
            copy_path,
            delete_path,
            reveal_in_explorer,
            mcp::mcp_connect,
            mcp::mcp_call,
            mcp::mcp_disconnect,
            mcp::mcp_status,
            pick_folder,
            pick_file,
            pick_save,
            read_binary_file,
            new_window,
            win_minimize,
            win_maximize_toggle,
            win_close,
            win_is_maximized,
            get_models,
            ai_chat,
            term_start,
            term_write,
            term_resize,
            term_kill,
            term_poll,
            live_preview_start,
            live_preview_stop,
            live_preview_status,
            install_ovsx_extension,
            git_log,
            git_commit,
            search_in_files,
            get_git_branch,
            git_info,
            checkout_branch,
            git_stage_file,
            git_unstage_file,
            git_discard_file,
            git_diff_file
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
