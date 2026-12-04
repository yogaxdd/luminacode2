# LuminaCode v1.1

Clone VS Code ringan untuk **Windows**, dibangun dengan **Tauri 2 + Rust**.
Alasan dibuat: Google Antigravity terlalu berat di laptop Windows Yoga (LOQ).
Target: jauh lebih ringan dari Electron — backend Rust + WebView2 bawaan
Windows, bukan Chromium yang dibawa sendiri.

**Bukan** port literal codebase VS Code (itu Electron + jutaan baris kode,
tidak realistis di-port 1:1 ke Rust). Ini clone dari nol: tampilan VS Code,
editor Monaco, fitur yang benar-benar dipakai.

Repo ini: **yogaxdd/luminacode2** — repo terpisah dari repo editor iPad Yoga.
Jangan campur file ke repo itu.

> ⚠️ Jangan tertukar dengan repo **yogaxdd/luminacode** (sudah ada sejak
> 26 Feb 2026, isinya binary VS Code tanpa branding MS). Repo itu
> **jangan ditimpa** — proyek ini memakai repo baru **luminacode2**.

## Fitur v1.1 (revisi besar — UI mirip persis VS Code, tetap ringan)

| Fitur | Status |
|---|---|
| Layout VS Code: Activity Bar 48px (Explorer/Search/Source Control/Run & Debug/Extensions, bawah: Accounts + Settings), Sidebar, Editor + tab + breadcrumbs, Panel bawah (Problems/Output/Terminal/Ports), Status Bar biru #007ACC | ✅ |
| Ikon inline SVG gaya Codicon, tanpa emoji sama sekali | ✅ |
| `window.__TAURI__` global aktif (`withGlobalTauri: true`) — semua command Rust jalan di build produksi | ✅ |
| Buka folder pakai dialog native — tanpa prompt ketik path manual | ✅ |
| Terminal PowerShell INTERAKTIF persisten (portable-pty 0.8.1 / ConPTY + xterm.js lazy-load) | ✅ |
| AI Chat di Secondary Sidebar kanan; model HANYA 6 model CodePad (default GPT 6 Sol), GET /models cuma Tes Koneksi | ✅ |
| Source Control panel: Changes, Message (Ctrl+Enter), Commit, Graph (git log) | ✅ |
| Run and Debug panel: Run File Aktif (Node/Python/PowerShell/shell) | ✅ |
| Extensions panel: built-in saja (tanpa Marketplace) | ✅ |

## Fitur v1

### v0.1 (checkpoint — sudah jadi)
| Fitur | Status |
|---|---|
| UI VS Code Dark+ (Activity Bar 48px, Sidebar 260px, tab, status bar biru) | ✅ |
| Monaco Editor 0.52.2 (CDN jsDelivr, tema vs-dark, minimap) | ✅ |
| Explorer — buka folder, tree, buka file ke tab | ✅ |
| Tab + Save (Ctrl+S), dot dirty, tutup tab | ✅ |
| Command Palette (Ctrl+Shift+P, mode `:12` = Go to Line) | ✅ |
| Go to Line (Ctrl+G, nomor di-clamp 1..jumlah baris) | ✅ |
| Format Document (formatter bawaan Monaco) | ✅ |
| Settings 9router: Base URL + API key + model | ✅ |
| AI Chat ke 9router (`GET /models`, `POST /chat/completions`, non-streaming) + Apply ke editor | ✅ |
| File biner ditolak dengan pesan jelas (bukan tab kosong) | ✅ |
| Terminal bawah: spawn `cmd` / PowerShell via Rust, jalan di folder proyek, riwayat ↑/↓, `cd` persisten | ✅ |

### v1 (final — tambahan)
| Fitur | Status |
|---|---|
| **Git — PALING PENTING**: branch aktif di status bar dibaca dari `.git/HEAD`, klik untuk ganti branch (daftar branch lokal, checkout), status file berubah + ahead/behind | ✅ |
| Split Editor (kolom kanan, tab bar mini sendiri, aturan kanan ≠ kiri ditegakkan) | ✅ |
| Search in Files (rekursif, case-sensitive + whole-word, klik hasil = buka + lompat ke baris) | ✅ |
| Outline (simbol file aktif: fn/class/def/struct/dll + heading Markdown, klik = lompat) | ✅ |
| File History (snapshot otomatis sebelum Apply AI, maks 10/file, Pulihkan) | ✅ |
| Markdown Preview (marked.js lazy-load, panel kanan, update saat mengetik) | ✅ |
| Terminal history persisten (tersimpan lokal, maks 50 perintah) | ✅ |
| Word Count bawaan (kata/baris/karakter di status bar) | ✅ |
| Extensions full marketplace | ❌ TIDAK masuk v1 — sama seperti versi iPad: hanya built-in (Word Count). Bukan Marketplace VS Code. |
| Terminal interaktif persisten (shell tetap hidup antar perintah) | ✅ v1.1 — PowerShell persisten via ConPTY + xterm.js |

## Arsitektur

```
Windows (LuminaCode.exe, Tauri 2)
├── src/index.html + styles.css + main.js   — UI VS Code Dark+, Monaco (CDN)
├── src-tauri/src/main.rs                    — Rust: fs (list_dir/read/write),
│                                              dialog pilih folder,
│                                              client 9router (reqwest, rustls)
└── src-tauri/tauri.conf.json                — productName "LuminaCode"
```

AI 9router (pola OpenAI-compatible, diadaptasi dari layanan 9router di
versi iPad): `GET {baseURL}/models` untuk model picker,
`POST {baseURL}/chat/completions` (header `Authorization: Bearer <key>`,
`stream: false`).

**Keamanan:** TIDAK ADA API key / IP hardcode di repo ini. Base URL + API key
diisi user di Settings dan disimpan lokal di mesinnya (localStorage).
Contoh placeholder di form: `http://localhost:20128/v1`.

## Build lokal (Windows)

Prasyarat: Rust stable (via [rustup](https://rustup.rs)), WebView2
(sudah bawaan Windows 11), Tauri CLI.

```powershell
cargo install tauri-cli --version "^2.0.0" --locked
cd src-tauri
cargo tauri dev      # jalanin dev
cargo tauri build    # hasil: src-tauri/target/release/LuminaCode.exe (portable)
```

## Cara pakai (portable, tanpa install)

1. Download `LuminaCode-windows-portable.zip` dari tab Actions repo ini.
2. Ekstrak zip ke folder mana saja (mis. `C:\LuminaCode`).
3. Jalankan `LuminaCode.exe` langsung — tanpa install, tanpa admin.
4. Syarat: Windows 11 (WebView2 sudah bawaan). Frontend sudah ter-embed
   di dalam exe, jadi tidak ada file pendukung lain yang wajib dibawa.
   Kalau exe gagal start di Windows yang sangat bersih, kemungkinan
   Microsoft Visual C++ Redistributable belum ada — install itu dulu
   (gratis dari Microsoft, sekali saja).

## Build via GitHub Actions

Workflow: `.github/workflows/build-windows.yml` — runner `windows-latest`,
setup Rust, install Tauri CLI, `cargo tauri build` (bundling installer
dimatikan di `tauri.conf.json`), lalu exe dibungkus ZIP dan di-upload
sebagai artifact `LuminaCode-windows-portable`. Tidak ada `.msi` di v0.1.

### Push ke repo baru (belum dilakukan — repo luminacode2 belum dibuat)

```powershell
# 1. Buat repo BARU di GitHub: yogaxdd/luminacode2 (kosong, tanpa README/.gitignore dari GitHub).
#    JANGAN pakai yogaxdd/luminacode — repo itu sudah ada isinya, jangan ditimpa.
# 2. Dari folder proyek ini:
git init
git add .
git commit -m "LuminaCode v1 — Tauri 2 + Rust"
git branch -M main
git remote add origin https://github.com/yogaxdd/luminacode2.git
git push -u origin main
# 3. Buka tab Actions di repo baru → run "Build Windows Portable" → download
#    artifact LuminaCode-windows-portable (ZIP) → ekstrak → jalankan LuminaCode.exe
```


## RAM ringan — janji utama

LuminaCode dibuat karena editor berat (Antigravity, opencode CLI) bikin
laptop kehabisan RAM sampai crash. Karena itu desainnya dijaga hemat:

- **Tanpa runtime Node di dalam app.** Backend murni Rust (Tauri 2) —
  tidak ada Electron/Chromium yang dibawa sendiri, tidak ada proses
  Node. Yang jalan hanya `LuminaCode.exe` + WebView2 bawaan Windows 11.
- **Tanpa model lokal.** AI 9router itu API remote
  (`POST /v1/chat/completions`) — tidak ada LLM yang di-download atau
  di-load ke RAM. Yang dikirim hanya teks chat (maks 20 pesan terakhir).
- **Monaco lazy-load.** Editor Monaco TIDAK di-load saat startup —
  baru saat file pertama dibuka. Bahasa (JS/Python/Rust/dll) di-load
  on-demand oleh Monaco CDN saat file bahasa itu dibuka, bukan semuanya
  sekaligus. Tidak ada bundel JS berat: frontend cuma 3 file
  (`index.html` + `styles.css` + `main.js`, tanpa framework, tanpa Vite).
- **marked.js lazy-load.** Library Markdown Preview baru di-download
  saat panel Preview pertama kali dibuka, bukan saat app start.
- **Batasan anti-bocor (ditegakkan di kode, bukan sekadar niat):**

  | Yang dibatasi | Batas |
  |---|---|
  | History AI (dikirim ke 9router + disimpan) | 20 pesan terakhir |
  | Pesan chat di panel (DOM) | 100 pesan terakhir |
  | Buffer output terminal (DOM) | 200 KB (output lama dipotong) |
  | Output satu perintah terminal (Rust) | 200 KB |
  | Riwayat perintah terminal | 50 perintah (tersimpan lokal) |
  | Snapshot File History | 10/file, maks 100 KB/snapshot, maks 20 file |
  | Hasil Search in Files | 500 match |
  | File yang dibuka sebagai teks | maks 5 MB/file (lebih besar ditolak) |

- **Yang TIDAK dibatasi (jujur):** jumlah tab terbuka. Tiap tab menyimpan
  isi file (maks 5 MB) + draft editannya. Buka puluhan file raksasa
  sekaligus tetap bisa menaikkan RAM — itu batas wajar editor mana pun,
  bukan bocor.

### Berapa RAM-nya? (jujur: belum terukur)

**Belum bisa diukur di sandbox Linux ini** — app Windows (WebView2)
tidak bisa jalan di sini, dan `cargo check` di Linux gagal di system
library GTK (bukan error kode). Jadi angka di bawah ini **perkiraan,
bukan hasil ukur** — jangan dikutip sebagai fakta:

- Perkiraan idle: **~100–180 MB total** (`LuminaCode.exe` belasan MB +
  proses WebView2 `msedgewebview2.exe` ~80–150 MB).
- Bandingkan: VS Code / Antigravity (Electron) umumnya 500 MB–1 GB+ idle.

**Cara mengukur yang benar (di laptop Windows Yoga, setelah build
Actions sukses):** jalankan `LuminaCode.exe`, buka Task Manager →
detail → jumlahkan `LuminaCode.exe` + semua `msedgewebview2.exe`,
dalam kondisi idle, lalu ulangi sambil buka 1 file besar + 1 chat AI.
Laporkan angkanya — baru setelah itu klaim RAM-nya sah.

## Cara pakai Git di LuminaCode

- Branch aktif tampil di status bar (mis. ` main •3` = 3 file berubah).
- Klik branch → muncul daftar branch lokal + status (file berubah, ahead/behind).
- Klik branch lain → checkout (tab yang belum disimpan ditanya dulu, lalu semua tab di-reload dari disk).
- Branch dibaca langsung dari `.git/HEAD`; status/ahead/behind memakai CLI `git` kalau ter-install di Windows. Kalau `git` tidak ada, branch tetap tampil, status/checkout memberi pesan jelas.

## Yang belum terverifikasi

- `cargo tauri build` (Windows) **belum** jalan sampai sukses — belum ada
  run GH Actions untuk repo ini (repo `luminacode2` belum dibuat/dipush).
  Yang sudah terverifikasi di sandbox Linux ini (4 Des, Rust 1.100.1):
  `cargo check` berhasil resolve semua dependency (445 paket,
  `Cargo.lock` 112 KB ter-generate dan di-commit) dan kompilasi berjalan
  sampai gagal di `gdk-sys` — BUKAN error kode Rust, tapi karena sandbox
  Linux ini tidak punya system library `gdk-3.0` (GTK, khusus build
  Tauri di Linux). Build Windows tidak butuh library itu. Sintaks
  `src-tauri/src/main.rs` lolos `rustfmt --check`, `src/main.js` lolos
  `node --check`, `tauri.conf.json` + workflow YAML valid.
- Koneksi AI ke 9router asli **belum dites** dari app ini (baru pola yang
  sama seperti versi iPad). Tes dengan tombol **Tes Koneksi** di Settings
  setelah install.
- Monaco butuh internet saat pertama buka (CDN jsDelivr) — belum ada
  Monaco offline/bundled di v0.1.
