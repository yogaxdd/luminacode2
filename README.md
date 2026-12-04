# LuminaCode v2.4.12.2026

Clone VS Code ringan untuk **Windows**, dibangun dengan **Tauri 2 + Rust**.
Alasan dibuat: Google Antigravity terlalu berat di laptop Windows Yoga (LOQ).
Target: jauh lebih ringan dari Electron — backend Rust + WebView2 bawaan
Windows, bukan Chromium yang dibawa sendiri.

**Versi tampil: `2.4.12.2026`.** Versi mesin di `Cargo.toml` /
`tauri.conf.json` adalah `2.4.12+2026` karena Cargo (semver) menolak
`2.4.12.2026` (empat komponen) — build metadata `+2026` adalah cara
semver yang sah untuk menyimpan angka tahunnya. Di dalam app (menu bar,
welcome page, About) yang tampil tetap `2.4.12.2026` persis seperti
yang diminta.

**Referensi tampilan: [vscode.dev](https://vscode.dev)** (VS Code for the
Web) — tema defaultnya **Dark Modern** — plus source
`microsoft/vscode` (commit `7362e1a`, clone shallow) sebagai referensi
warna/ukuran/ikon. VS Code dipakai sebagai **referensi UI saja**
(layout, ukuran, warna hex, ikon Codicon, tipografi, spacing, label) —
bukan copy-paste kode VS Code (lisensi + berat).

**Bukan** port literal codebase VS Code (itu Electron + jutaan baris kode,
tidak realistis di-port 1:1 ke Rust). Ini clone dari nol: tampilan VS Code,
editor Monaco, fitur yang benar-benar dipakai.

Repo ini: **yogaxdd/luminacode2** — repo terpisah dari repo editor iPad Yoga.
Jangan campur file ke repo itu.

> ⚠️ Jangan tertukar dengan repo **yogaxdd/luminacode** (sudah ada sejak
> 26 Feb 2026, isinya binary VS Code tanpa branding MS). Repo itu
> **jangan ditimpa** — proyek ini memakai repo baru **luminacode2**.

## Fitur v2.4.12.2026 (audit teliti vs vscode.dev + tema Monokai)

Standar kelulusan: buka LuminaCode dan vscode.dev berdampingan, tampilan
harus sulit dibedakan — selain fitur yang memang sengaja dipangkas demi
ringan (lihat "Yang sengaja tidak ada" di bawah).

| Fitur | Status |
|---|---|
| **Tema default = Dark Modern (vscode.dev)**: editor #1F1F1F, sidebar/Activity Bar/title bar/status bar #181818, aksen #0078D4, tombol #0078D4, input #313131 | ✅ |
| **Sistem tema full UI (bisa ditambah tema baru)**: Dark Modern, Dark+ (#1E1E1E / status bar biru #007ACC), Monokai (editor #272822, sidebar #1E1F1C, status bar #414339, token comment #75715E / string #E6DB74 / keyword #F92672 / number #AE81FF / function #A6E22E / type #66D9EF). Ganti tema mengubah SEMUA: sidebar, Activity Bar, panel AI kanan, status bar, tab editor, breadcrumbs, panel bawah, Command Palette, Settings, editor, terminal | ✅ |
| Picker tema di Settings + Command Palette ("Preferences: Color Theme", Ctrl+K Ctrl+T) + menu View | ✅ |
| Menu bar File/Edit/Selection/View/Go/Run/Terminal/Help (30px) + judul jendela "file — folder — LuminaCode" | ✅ |
| Welcome page ala vscode.dev: "LuminaCode — Editing evolved", Start (New File / Open Folder / Open File / Show All Commands), Recent, Color Theme, kolom Walkthroughs | ✅ |
| Explorer: ikon file berwarna per ekstensi + folder kuning, folder dulu lalu file, indent guide, chevron, toolbar ikon (New File / New Folder / Refresh / Collapse All), banner nama folder tebal, empty state "You have not yet opened a folder." + tombol Open Folder | ✅ |
| Tab editor 35px: ikon file, garis atas aksen saat aktif, tombol tutup hanya saat hover/aktif, dot dirty hanya saat ada perubahan belum disimpan | ✅ |
| Search: hasil dikelompokkan per file + jumlah match, kata cocok di-highlight kuning, toggle Aa / ab / .* (regex — didukung Rust via crate `regex`), auto-search saat mengetik | ✅ |
| Source Control: huruf status berwarna per file (M kuning / A hijau / D merah / R hijau / U hijau, dari `git status --porcelain`), nama repo, badge jumlah perubahan di Activity Bar | ✅ |
| Status bar 22px ala VS Code: remote `><`, branch (+n), 0 Problems, model AI, kata/baris/karakter, Spaces: 2, UTF-8, LF, bahasa, Ln/Col, bel — tanpa nama file / Saved / tombol Terminal | ✅ |
| Command Palette 600px: fuzzy matching subsequence ala VS Code | ✅ |
| Run panel: pilih Configuration (Auto/Node/Python/PowerShell/Shell) | ✅ |
| Extensions panel: ada kolom Search (filter built-in) | ✅ |
| Buka file via dialog native (Ctrl+O) — Rust `pick_file` baru | ✅ |

### Yang sengaja tidak ada (demi ringan)
- Extension Marketplace VS Code (butuh extension host + Node) — hanya built-in.
- Akun / sinkronisasi Settings (Accounts panel hanya placeholder).
- Tab `Ports` hanya placeholder ("No forwarded ports."); tidak ada `Debug Console` — terminal PowerShell tetap penuh.
- Title bar native OS tetap dipakai (bukan title bar custom) — menu bar di dalam app meniru layout VS Code.
- Monaco, marked.js, xterm.js tetap dari CDN (butuh internet saat pertama pakai).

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

### Push update ke repo (repo sudah ada: yogaxdd/luminacode2, branch main)

```powershell
git add .
git commit -m "LuminaCode v2.4.12.2026 — ..."
git push origin main
# Buka tab Actions di repo → run "Build Windows Portable" → download
# artifact LuminaCode-windows-portable (ZIP) → ekstrak → jalankan LuminaCode.exe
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

- Build Windows v1.0, v1.1, v1.2 **sudah sukses** di GH Actions
  (exe 11,5 MB, ZIP ~3,96 MB). Build **v2.4.12.2026 masih menunggu**
  run Actions terbaru — termasuk dependensi baru `regex` (crate ringan,
  tanpa system library tambahan) dan dua command baru (`create_dir`,
  `pick_file`).
- Yang sudah terverifikasi di sandbox Linux ini (4 Des): `cargo metadata`
  menerima versi `2.4.12+2026`; `src-tauri/src/main.rs` lolos
  `cargo fmt --check`; `src/main.js` lolos `node --check`; semua ID
  yang dipakai JS ada di HTML; semua `invoke` punya command Rust
  terdaftar; nol emoji di `src/`. `cargo check` di Linux tetap gagal di
  `gdk-sys` (bukan error kode — sandbox Linux tidak punya GTK untuk
  build Tauri Linux; build Windows tidak butuh library itu).
- Koneksi AI ke 9router asli **belum dites** dari app ini (baru pola yang
  sama seperti versi iPad). Tes dengan tombol **Tes Koneksi** di Settings
  setelah install.
- Monaco butuh internet saat pertama buka (CDN jsDelivr) — belum ada
  Monaco offline/bundled.
- Menjalankan exe, dialog folder/file native, terminal PowerShell
  interaktif, git branch/checkout, dan **angka RAM asli** tetap harus
  dites di Windows 11 asli (laptop Yoga) — target idle 100–180 MB
  masih perkiraan.
