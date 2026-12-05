// LuminaCode v0.1 — backend Rust (Tauri 2)
// JANGAN hardcode API key / IP 9router di sini — semuanya diisi user
// di Settings (disimpan lokal di mesin user, localStorage).

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;
use tauri::Emitter;
use tauri_plugin_dialog::DialogExt;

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
    fs::write(&path, content).map_err(|e| format!("Gagal simpan file: {e}"))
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
use std::io::{Read, Write};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Mutex, OnceLock};

struct TermSession {
    writer: Box<dyn Write + Send>,
    master: Box<dyn portable_pty::MasterPty + Send>,
    child: Box<dyn portable_pty::Child + Send>,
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
    std::thread::spawn(move || {
        let mut buf = [0u8; 4096];
        loop {
            match reader.read(&mut buf) {
                Ok(0) | Err(_) => break,
                Ok(n) => {
                    let text = String::from_utf8_lossy(&buf[..n]).to_string();
                    if app2
                        .emit("term-output", TermOutput { id, text })
                        .is_err()
                    {
                        break;
                    }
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
            },
        );
    }
    Ok(id)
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

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            list_dir,
            read_text_file,
            write_text_file,
            create_dir,
            pick_folder,
            pick_file,
            pick_save,
            read_binary_file,
            new_window,
            get_models,
            ai_chat,
            term_start,
            term_write,
            term_resize,
            term_kill,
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
