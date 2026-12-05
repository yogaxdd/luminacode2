// LuminaCode v2.8 — MCP (Model Context Protocol), transport stdio.
// Server MCP dijalankan sebagai child process (command + args + env dari
// Settings), bicara JSON-RPC 2.0 newline-delimited lewat stdin/stdout:
//   initialize -> notifications/initialized -> tools/list -> tools/call
// Sesi disimpan di registry global (id server -> child + reader thread);
// server yang gagal connect mengembalikan Err (status error di Settings),
// BUKAN crash. HTTP/SSE BELUM didukung di v2.8 (stdio dulu).
// Ringan: tanpa runtime Node baru, tanpa dependensi tambahan — hanya
// std::process + serde_json yang sudah ada.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Write};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::{mpsc, Mutex, OnceLock};
use std::time::Duration;

const MCP_TIMEOUT_SECS: u64 = 20;

#[derive(Debug, Clone, Deserialize)]
pub struct McpServerConfig {
    pub id: String,
    pub name: String,
    pub command: String,
    #[serde(default)]
    pub args: Vec<String>,
    #[serde(default)]
    pub env: HashMap<String, String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct McpToolInfo {
    pub name: String,
    pub description: String,
    #[serde(rename = "inputSchema")]
    pub input_schema: Value,
}

#[derive(Debug, Clone, Serialize)]
pub struct McpConnectResult {
    pub server_id: String,
    pub tools: Vec<McpToolInfo>,
}

#[derive(Debug, Clone, Serialize)]
pub struct McpStatusResult {
    pub connected: bool,
    pub tools: Vec<McpToolInfo>,
}

struct Session {
    stdin: ChildStdin,
    next_id: u64,
    rx: mpsc::Receiver<String>,
    child: Child,
    tools: Vec<McpToolInfo>,
}

static SESSIONS: OnceLock<Mutex<HashMap<String, Session>>> = OnceLock::new();

fn sessions() -> &'static Mutex<HashMap<String, Session>> {
    SESSIONS.get_or_init(|| Mutex::new(HashMap::new()))
}

fn send_notification(sess: &mut Session, method: &str) -> Result<(), String> {
    let line = serde_json::to_string(&json!({"jsonrpc": "2.0", "method": method}))
        .map_err(|e| format!("Gagal encode JSON-RPC: {e}"))?;
    sess.stdin
        .write_all(line.as_bytes())
        .and_then(|_| sess.stdin.write_all(b"\n"))
        .and_then(|_| sess.stdin.flush())
        .map_err(|e| format!("Gagal tulis ke server MCP: {e}"))
}

fn send_request(sess: &mut Session, method: &str, params: Value) -> Result<Value, String> {
    let id = sess.next_id;
    sess.next_id += 1;
    let line = serde_json::to_string(&json!({"jsonrpc": "2.0", "id": id, "method": method, "params": params}))
        .map_err(|e| format!("Gagal encode JSON-RPC: {e}"))?;
    sess.stdin
        .write_all(line.as_bytes())
        .and_then(|_| sess.stdin.write_all(b"\n"))
        .and_then(|_| sess.stdin.flush())
        .map_err(|e| format!("Gagal tulis ke server MCP: {e}"))?;
    let deadline = std::time::Instant::now() + Duration::from_secs(MCP_TIMEOUT_SECS);
    loop {
        let remain = deadline.saturating_duration_since(std::time::Instant::now());
        if remain.is_zero() {
            return Err(format!(
                "Timeout {MCP_TIMEOUT_SECS} dtk menunggu jawaban server MCP ({method})."
            ));
        }
        let line = match sess.rx.recv_timeout(remain) {
            Ok(l) => l,
            Err(mpsc::RecvTimeoutError::Timeout) => {
                return Err(format!(
                    "Timeout {MCP_TIMEOUT_SECS} dtk menunggu jawaban server MCP ({method})."
                ))
            }
            Err(mpsc::RecvTimeoutError::Disconnected) => {
                return Err("Server MCP mati (stdout tertutup).".into())
            }
        };
        let v: Value = match serde_json::from_str(&line) {
            Ok(v) => v,
            Err(_) => continue, // baris bukan JSON — lewati
        };
        if v.get("id").and_then(|i| i.as_u64()) == Some(id) {
            if let Some(err) = v.get("error") {
                let msg = err
                    .get("message")
                    .and_then(|m| m.as_str())
                    .unwrap_or("tidak diketahui");
                return Err(format!("Server MCP error: {msg}"));
            }
            return Ok(v.get("result").cloned().unwrap_or(Value::Null));
        }
        // Notifikasi / request dari server ke client — abaikan.
    }
}

pub fn connect_mcp(cfg: McpServerConfig) -> Result<McpConnectResult, String> {
    if cfg.id.trim().is_empty() {
        return Err("ID server MCP kosong.".into());
    }
    if cfg.command.trim().is_empty() {
        return Err("Command server MCP kosong.".into());
    }
    disconnect_mcp(&cfg.id);
    let mut child = Command::new(&cfg.command)
        .args(&cfg.args)
        .envs(&cfg.env)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| format!("Gagal menjalankan server MCP '{}': {e}", cfg.command))?;
    let stdin = child
        .stdin
        .take()
        .ok_or("Server MCP tidak memberi stdin.".to_string())?;
    let stdout = child
        .stdout
        .take()
        .ok_or("Server MCP tidak memberi stdout.".to_string())?;
    let (tx, rx) = mpsc::channel::<String>();
    let mut reader = BufReader::new(stdout);
    std::thread::spawn(move || loop {
        let mut line = String::new();
        match reader.read_line(&mut line) {
            Ok(0) => break, // EOF — server mati
            Ok(_) => {
                let t = line.trim();
                if !t.is_empty() && tx.send(t.to_string()).is_err() {
                    break;
                }
            }
            Err(_) => break,
        }
    });
    let mut sess = Session {
        stdin,
        next_id: 1,
        rx,
        child,
        tools: Vec::new(),
    };
    let res: Result<Vec<McpToolInfo>, String> = (|| {
        send_request(
            &mut sess,
            "initialize",
            json!({
                "protocolVersion": "2024-11-05",
                "capabilities": {},
                "clientInfo": {"name": "LuminaCode", "version": "2.8.12.2026"}
            }),
        )?;
        send_notification(&mut sess, "notifications/initialized")?;
        let tools_res = send_request(&mut sess, "tools/list", json!({}))?;
        let mut tools = Vec::new();
        if let Some(arr) = tools_res.get("tools").and_then(|t| t.as_array()) {
            for t in arr {
                tools.push(McpToolInfo {
                    name: t
                        .get("name")
                        .and_then(|n| n.as_str())
                        .unwrap_or("")
                        .to_string(),
                    description: t
                        .get("description")
                        .and_then(|d| d.as_str())
                        .unwrap_or("")
                        .to_string(),
                    input_schema: t.get("inputSchema").cloned().unwrap_or(json!({})),
                });
            }
        }
        Ok(tools)
    })();
    match res {
        Ok(tools) => {
            sess.tools = tools.clone();
            sessions()
                .lock()
                .map_err(|e| format!("Lock MCP: {e}"))?
                .insert(cfg.id.clone(), sess);
            Ok(McpConnectResult {
                server_id: cfg.id,
                tools,
            })
        }
        Err(e) => {
            let _ = sess.child.kill();
            let _ = sess.child.wait();
            Err(e)
        }
    }
}

pub fn call_mcp(server_id: &str, tool: &str, arguments: Value) -> Result<Value, String> {
    let mut map = sessions()
        .lock()
        .map_err(|e| format!("Lock MCP: {e}"))?;
    let res = {
        let sess = map.get_mut(server_id).ok_or_else(|| {
            format!("Server MCP '{server_id}' belum terhubung — klik Connect dulu di Settings → MCP Servers.")
        })?;
        send_request(
            sess,
            "tools/call",
            json!({"name": tool, "arguments": arguments}),
        )
    };
    match res {
        Ok(v) => Ok(v),
        Err(e) => {
            // Server kemungkinan mati — hapus sesi supaya status jadi
            // error, bukan nyangkut "terhubung".
            if let Some(mut dead) = map.remove(server_id) {
                let _ = dead.child.kill();
                let _ = dead.child.wait();
            }
            Err(e)
        }
    }
}

pub fn disconnect_mcp(server_id: &str) {
    if let Ok(mut map) = sessions().lock() {
        if let Some(mut sess) = map.remove(server_id) {
            let _ = sess.child.kill();
            let _ = sess.child.wait();
        }
    }
}

pub fn status_mcp(server_id: &str) -> McpStatusResult {
    if let Ok(map) = sessions().lock() {
        if let Some(sess) = map.get(server_id) {
            return McpStatusResult {
                connected: true,
                tools: sess.tools.clone(),
            };
        }
    }
    McpStatusResult {
        connected: false,
        tools: Vec::new(),
    }
}

// --- Thin Tauri wrappers (logika di atas supaya bisa di-unit-test) ---
#[tauri::command]
pub fn mcp_connect(server: McpServerConfig) -> Result<McpConnectResult, String> {
    connect_mcp(server)
}

#[tauri::command]
pub fn mcp_call(server_id: String, tool: String, arguments: Value) -> Result<Value, String> {
    call_mcp(&server_id, &tool, arguments)
}

#[tauri::command]
pub fn mcp_disconnect(server_id: String) {
    disconnect_mcp(&server_id);
}

#[tauri::command]
pub fn mcp_status(server_id: String) -> McpStatusResult {
    status_mcp(&server_id)
}

#[cfg(test)]
mod tests {
    use super::*;

    // Tes sungguhan melawan server MCP nyata (Node, stdio JSON-RPC):
    // tests/mcp-test-server.mjs — implementasi initialize, tools/list
    // (echo, add), dan tools/call. cwd saat `cargo test` = src-tauri.
    #[test]
    fn mcp_stdio_tools_list_and_call() {
        let cfg = McpServerConfig {
            id: "test".into(),
            name: "Test".into(),
            command: "node".into(),
            args: vec!["../../tests/mcp-test-server.mjs".into()],
            env: HashMap::new(),
        };
        let res = connect_mcp(cfg).expect("mcp_connect gagal");
        assert!(
            res.tools.iter().any(|t| t.name == "echo"),
            "tool echo tidak ada: {:?}",
            res.tools.iter().map(|t| &t.name).collect::<Vec<_>>()
        );
        assert!(res.tools.iter().any(|t| t.name == "add"));
        let out = call_mcp("test", "echo", json!({"text": "halo"}))
            .expect("mcp_call echo gagal");
        let txt = out
            .get("content")
            .and_then(|c| c.get(0))
            .and_then(|c| c.get("text"))
            .and_then(|t| t.as_str())
            .unwrap_or("");
        assert!(txt.contains("halo"), "echo salah: {out}");
        let sum = call_mcp("test", "add", json!({"a": 2, "b": 3})).expect("mcp_call add gagal");
        let sum_txt = sum
            .get("content")
            .and_then(|c| c.get(0))
            .and_then(|c| c.get("text"))
            .and_then(|t| t.as_str())
            .unwrap_or("");
        assert_eq!(sum_txt, "5", "add salah: {sum}");
        disconnect_mcp("test");
        assert!(!status_mcp("test").connected, "masih connected setelah disconnect");
    }

    #[test]
    fn mcp_connect_command_tidak_ada_gagal_bukan_crash() {
        let cfg = McpServerConfig {
            id: "bad".into(),
            name: "Bad".into(),
            command: "perintah-yang-tidak-ada-xyz".into(),
            args: vec![],
            env: HashMap::new(),
        };
        assert!(connect_mcp(cfg).is_err(), "command tidak ada harus Err");
        assert!(!status_mcp("bad").connected);
    }
}
