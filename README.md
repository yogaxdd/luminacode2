# LuminaCode v2.8.2.12.2026

Clone VS Code ringan untuk **Windows**, dibangun dengan **Tauri 2 + Rust**.
Alasan dibuat: Google Antigravity terlalu berat di laptop Windows Yoga (LOQ).
Target: jauh lebih ringan dari Electron — backend Rust + WebView2 bawaan
Windows, bukan Chromium yang dibawa sendiri.

**Versi tampil: `2.8.2.12.2026`.** Versi mesin di `Cargo.toml` /
`tauri.conf.json` adalah `2.8.2+2026` karena Cargo (semver) menolak
`2.8.2.12.2026` (empat komponen) — build metadata `+2026` adalah cara
semver yang sah untuk menyimpan angka tahunnya. Di dalam app (menu bar,
welcome page, About) yang tampil tetap `2.8.2.12.2026` persis seperti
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



## Tes otomatis (untuk pengembang)

Tes jsdom di `tests/` membuktikan perbaikan bug v2.6 tanpa butuh Windows:

```
cd tests && npm install && node run-tests.mjs   # 84 tes
# + node mcp-protocol-test.mjs  (7 tes protokol MCP, server tes sungguhan)
# + cargo test --offline (di src-tauri, modul mcp.rs — butuh node untuk server tes)
```

Mencakup: Markdown AI ke-render (marked asli + fallback bawaan),
tutup tab terakhir mengosongkan editor, Ctrl+W, Ctrl+L, model picker,
diff, empty state, Conversations, lampiran, Quick Open, **Agent Mode
(tree folder, loop READ, traversal ditolak, toggle OFF), RUN terminal
(klasifikasi, auto-allow, konfirmasi berbahaya), dan regresi terminal
(event hilang, Ctrl+`, term_start gagal)**, plus v2.8: **Recent modal,
IntelliSense keyword, New File inline, F2 Rename, context menu Explorer,
drag tab ke folder, Ctrl+Shift+`, Discord default, MCP, Auto-apply AI
(ON/OFF + Urungkan)**.

## Yang baru di v2.8.2.12.2026

Lihat [CHANGELOG.md](CHANGELOG.md) untuk daftar lengkap. Ringkasnya:

- **Terminal BISA DIBUKA (hotfix P0, temuan QA Linux)**: akar penyebab terbukti — loader Monaco mendefinisikan AMD `define`, UMD `xterm.js` mendaftar sebagai modul AMD sehingga `window.Terminal` tidak pernah ter-set. Sekarang xterm/marked dimuat lewat `loadUmdScript()` (eksekusi sinkron dengan `define` di-shadow) — terminal dan Markdown `marked.js` kebal dari tabrakan AMD.
- **App tetap boot kalau CDN Monaco tidak terjangkau**: tag `<script>` CDN sinkron dihapus; loader dimuat dinamis + timeout; `waitSeconds: 10` supaya error benar-benar muncul; overlay boot-error tidak lagi sticky.
- **Command Palette**: ArrowDown/ArrowUp + Enter menjalankan item terpilih (sebelumnya selalu items[0]).
- **Keamanan (audit, SECURITY-AUDIT.md)**: sanitizer AI diperkuat, perintah eksfiltrasi (`curl`/`wget`/`certutil`/kode Python `urllib`/`requests`) selalu minta izin + merah, file secret (`.env`/`*.pem`/credentials) tidak terkirim ke AI tanpa konfirmasi, peringatan `http://` bukan-localhost di Settings, Live Preview anti-traversal teruji, DevTools tidak bisa dibuka di build release.

## Yang baru di v2.8.1.12.2026

Lihat [CHANGELOG.md](CHANGELOG.md) untuk daftar lengkap. Ringkasnya:

- **Auto-apply BENAR-BENAR jalan (hotfix v2.8)**: format edit `[EDIT:]` SEARCH/REPLACE + `[REWRITE:]` tulis ulang seluruh file — pola tempel-blok-di-kursor v2.8 DIHAPUS TOTAL. Kasus "ubah jadi bahasa Indonesia" di file berkomentar Cina kini mengganti SELURUH file (grep Cina = 0), bukan nempel terjemahan di atas. Jawaban AI tanpa format edit → app minta AI mengulang (1 ronde), kalau tetap gagal user diberi tahu jelas — tidak diam.
- **Panel AI dirapikan**: blok kode dibungkus `.code-block` (tidak meluber keluar panel, scroll hanya di dalam blok), tombol Copy di header (tidak menumpuk kode), blok >25 baris ter-collapse; typewriter dioptimasi (requestAnimationFrame + scroll hanya saat di bawah).
- **Hemat token (studi opencode)**: file aktif dipotong 20.000 karakter + pemberitahuan; `[READ: file offset=… limit=…]`, `[GREP: pola]`, `[GLOB: **/*.py]`; riwayat lama di-dedup (tidak kirim ulang file yang sama); compaction ringan >60 ribu token; bar "Konteks terkirim: ~N token" di panel AI; REWRITE tidak lengkap (`# ...` / sisa sama) DITOLAK.
- **Mode Hemat Token (toggle) DITUNDA ke v2.9** — belum masuk v2.8.1 (lihat CHANGELOG).

## Yang baru di v2.8.12.2026

Lihat [CHANGELOG.md](CHANGELOG.md) untuk daftar lengkap. Ringkasnya:

- **Auto-apply perubahan AI (default ON)**: perubahan kode dari AI langsung masuk ke file tanpa klik Apply, dengan garis hijau/merah di editor + bar "AI mengubah <file> — Urungkan / Lihat diff". Toggle di panel AI / Settings → AI Agent. Hanya file di dalam folder project; pertanyaan biasa tidak pernah auto-apply.
- **Discord Rich Presence ON + Client ID bawaan `1578783680875466833`** (Application "LuminaCode" milik Yoga).
- **Explorer ala VS Code**: F2 Rename inline, New File/Folder inline tanpa popup `prompt()`, context menu lengkap (Open to the Side, Reveal in File Explorer, Open in Integrated Terminal, Cut/Copy/Paste, Copy Path, Rename, Delete, Add to AI Chat), drag tab editor ke folder.
- **Recent Projects (Ctrl+R) diperbaiki**: ikon folder raksasa (tanpa width/height + tanpa CSS `.folder-ico`) kini 16px; baris nama + path, keyboard ArrowUp/Down + Enter.
- **IntelliSense muncul & cepat**: kata kunci per bahasa (`from`, `import`, `def`, `const`, ...), filter prefix, `tabCompletion: 'on'` (Tab menerima saran), delay 10ms.
- **Ctrl+Shift+` diperbaiki**: akar masalah `e.key` = `'~'` saat Shift ditekan — kini pakai `e.code === 'Backquote'` (sama untuk Ctrl+Shift+5).
- **MCP stdio**: Settings → MCP Servers — server MCP (command + args + env) di-`initialize` + `tools/list`; Agent Mode memanggil tool lewat `[MCP: server.tool {...}]` (selalu minta izin). HTTP/SSE belum di v2.8.

## Yang baru di v2.7.1.12.2026

Lihat [CHANGELOG.md](CHANGELOG.md) untuk daftar lengkap. Ringkasnya:

- **Drag & Drop dari File Explorer (Windows)**: drag folder dari Explorer ke LuminaCode = folder itu dibuka sebagai workspace; drag file (mis. `.md`, `.py`, `.js`) ke kolom editor = file dibuka di tab baru (termasuk preview gambar/video). Overlay "Drop folder/files to open" muncul saat drag masuk jendela. Drop di atas panel AI tetap melampirkan file ke chat (tidak rusak).
- **Discord Rich Presence**: status Discord menampilkan "Editing main.py" + "di VulnHunter" + waktu mulai sesi. Toggle ON/OFF di Settings (default OFF) + kolom Discord Client ID (dibuat di discord.com/developers → New Application → copy Application ID). Kalau Client ID kosong atau Discord tidak jalan, RPC mati diam-diam tanpa error.
- AI Agent v2.7 tetap ada (tree folder, loop READ, RUN terminal dengan izin).

## Yang baru di v2.7.12.2026

Lihat [CHANGELOG.md](CHANGELOG.md) untuk daftar lengkap. Ringkasnya:

- **AI Agent ala opencode**: AI otomatis melihat struktur folder yang
  dibuka (toggle "Sertakan struktur folder"), bisa membaca file lewat
  `[READ: ...]` (Agent Mode, maks 5 ronde), mengubah file lewat diff
  Accept/Reject, dan menjalankan perintah terminal lewat `[RUN: ...]`
  dengan konfirmasi user (perintah baca saja auto-jalan kalau toggle
  ON; perintah berbahaya selalu minta izin + ditandai merah). @folder
  mention melampirkan struktur folder sebagai chip.
- **Regresi terminal diperbaiki**: semua kegagalan terminal kini tampil
  sebagai teks error jelas di panel + Output (bukan panel kosong);
  Ctrl+` ala VS Code (pindah ke tab terminal, bukan menutup panel);
  thread reader Rust tidak lagi mati saat emit gagal.
- **Bug diperbaiki**: Markdown jawaban AI tidak pernah tampil mentah lagi
  (marked.js eager + probe + renderer fallback bawaan); model picker baru
  (menu gelap, model aktif jelas di header AI + status bar); terminal
  diperbaiki (race kill/start, status error terlihat, tombol berfungsi);
  Problems/Output/Debug Console nyata; **title bar kustom** (menu sebaris
  judul + tombol window sendiri); tutup tab terakhir benar-benar
  mengosongkan editor + **Ctrl+W**; empty state ala Antigravity
  (logo tengah, "Code with Agent", **Ctrl+L** buka AI Chat).
- **AI Chat ala Antigravity**: sapaan "Good to see you, YOGA", logo
  LuminaCode sendiri, typewriter, Conversations (Rename/Pin/Archive/Copy/
  Fork/Delete), Apply dengan preview diff (Accept/Reject), drag & drop file,
  @ mention, / perintah.
- **Menu + shortcut VS Code lengkap** (Untitled Ctrl+N, New Window
  Ctrl+Shift+N, Quick Open Ctrl+P, Recent Projects Ctrl+R, dan lain-lain).
  Debugging breakpoint belum didukung (menu tampil disabled, jujur).
- **Terminal multi-sesi** (maks 4): daftar di kanan, profil PowerShell/cmd/
  Git Bash, Split, Rename, Change Color.
- **Extensions Open VSX**: browse/search; yang bisa di-install hanya theme
  pack dan snippet pack (extension VS Code lain butuh extension host).
- **Preview gambar/video/audio** langsung di tab editor.
- **Ringan dijaga**: exe ~13 MB, RAM idle target 100–180 MB, tanpa
  Electron, tanpa language server. Monaco masih CDN (bundling ~5 MB).

## Instalasi (Windows 11)

1. Download `LuminaCode-v2.8.1.12.2026-windows-portable.zip` dari
   [Releases](../../releases) (atau dari artifact CI).
2. Ekstrak, jalankan `LuminaCode.exe` — tanpa install, tanpa admin.
3. Syarat: WebView2 (sudah bawaan Windows 11).
4. AI: isi Base URL + API key 9router di Settings (Ctrl+,), lalu Tes Koneksi.

## Perbandingan ringan

| | LuminaCode | Antigravity / VS Code |
|---|---|---|
| Mesin | Tauri 2 + Rust + WebView2 bawaan Windows | Electron (Chromium sendiri) |
| RAM idle (Task Manager) | ~9–180 MB (target) | ~1 GB (Antigravity di laptop Yoga) |
| Ukuran exe | ~13 MB | ratusan MB |
| IntelliSense | Provider Monaco (tanpa language server) | Language server terpisah |
| Extension VS Code | Hanya theme/snippet pack (Open VSX) | Penuh (extension host) |
| Debugging breakpoint | Belum didukung | Didukung |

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

## Changelog v2.5.12.2026 (yang BENAR-BENAR jadi — semua diverifikasi kodenya)

| Fitur | Status |
|---|---|
| **IntelliSense (BARU, prioritas utama)**: autocomplete pintar di Monaco — snippet + API umum per bahasa (JS/TS: console/document/fetch/Array/String; Python: print/len/range/open; Rust: println!/vec!/match; HTML/CSS/Java/Go/C/C++/shell/PowerShell) + kata dari SEMUA file terbuka (`wordBasedSuggestions: allDocuments`) + tampilan parameter fungsi saat manggil fungsi (signature help: console.log, fetch, setTimeout, JSON.parse, print, len, range, open, …). Sepenuhnya provider Monaco di frontend — **tanpa language server terpisah, tanpa proses/RAM tambahan** | ✅ |
| **Toggle IntelliSense di Settings (ON default, tersimpan lokal)**: OFF = provider di-dispose + `quickSuggestions`/`wordBasedSuggestions` dimatikan — beban benar-benar nol, bukan cuma saran disembunyikan | ✅ |
| **Ctrl+S terverifikasi**: menulis ke disk via command Rust `write_text_file` (bukan cuma `dirty=false`) — dipanggil dari 3 jalur (document keydown, `editor.addCommand` Monaco, menu File > Save), dot dirty hilang + status bar flash "Tersimpan"/"Gagal simpan". **Ctrl+Shift+S = Save All** (baru, tanpa konflik shortcut lain) | ✅ |
| **Ikon file berwarna per ekstensi di SEMUA tempat nama file tampil**: tab editor, split tab, breadcrumbs (file terakhir berikon), hasil Search (kepala file), Recent di Welcome, daftar SCM Changes, judul File History — sistem ikon SVG yang sama seperti Explorer v2.4 (tanpa emoji) | ✅ |
| **Find & Replace di editor**: Ctrl+F = find widget bawaan Monaco, Ctrl+H = Find/Replace bawaan Monaco (juga di menu Edit + Command Palette) | ✅ |
| **Zoom font editor**: Ctrl+= / Ctrl+- / Ctrl+0 reset (8–30, tersimpan, berlaku kiri + kanan) + menu View + Command Palette | ✅ |
| **Tema baru full UI**: One Dark Pro (#282C34, aksen #528BFF), Solarized Dark (#002B36, aksen #268BD2), Light+ (terang, tema `vs` Monaco) — total 6 tema; semua komponen ikut berubah termasuk Monaco theme + terminal. Picker di Settings + Command Palette + menu View | ✅ |
| **Git per file**: Stage (+) / Unstage (−) / Discard (×, pakai confirm) per file, seksi "Staged Changes" vs "Changes" + Stage All; **diff sederhana** (klik nama file → modal diff hijau/merah, klik baris hijau = lompat ke baris itu). Command Rust baru: `git_stage_file`, `git_unstage_file`, `git_discard_file`, `git_diff_file` (path divalidasi relatif-di-dalam-repo). Commit menghormati staged: kalau ada yang di-stage, commit hanya yang staged; kalau tidak ada, stage semua dulu seperti sebelumnya | ✅ |
| **Terminal**: tombol **+ New** (Ctrl+Shift+`) dan **Kill** — New = matikan sesi lama + buka sesi baru; pilihan shell **PowerShell / cmd** (dropdown, tersimpan, `term_start` terima argumen `shell` whitelist) | ✅ |
| **Go to Symbol (Ctrl+Shift+O)**: modal daftar simbol dari Outline file aktif, filter sambil ketik, Enter/klik = lompat ke baris | ✅ |
| **Breadcrumbs bisa diklik**: klik folder = expand folder itu di Explorer; file terakhir berikon | ✅ |
| **Command Palette diperluas** (35+ perintah): tema, toggle word wrap/minimap, zoom, new/kill terminal, toggle sidebar/panel/AI, save all, close all, go to symbol, zen mode, keyboard shortcuts, toggle auto-save & IntelliSense, welcome page | ✅ |
| **Keyboard Shortcuts (Ctrl+K Ctrl+S)**: modal daftar semua shortcut, juga dari menu Help + kartu Welcome | ✅ |
| **Auto Save**: toggle di Settings (tersimpan lokal) — simpan otomatis 1 detik setelah berhenti mengetik; indikator "AutoSave" di status bar + flash "AutoSave: tersimpan" | ✅ |
| **Recent folders di Welcome**: tersimpan di localStorage (maks 5), berikon folder, klik = buka lagi | ✅ |
| **Zen Mode (Ctrl+K Z)**: sembunyikan sidebar + Activity Bar + panel bawah + panel AI; toggle lagi untuk kembali | ✅ |
| **Status bar Problems**: jumlah Error/Warning file aktif dari marker Monaco (bukan lagi "0 Problems" statis); klik = buka panel Problems dengan daftar + lompat ke baris | ✅ |
| **Tab "Welcome" yang bisa ditutup**: tab Welcome di tab bar dengan tombol × (tersimpan di localStorage); buka lagi via File > Welcome Page / Command Palette | ✅ |
| **Format Document per bahasa**: formatter BAWAAN Monaco (Shift+Alt+F + menu Edit + palette) — JS/TS/JSON/CSS/HTML via language service Monaco, bukan formatter buatan sendiri | ✅ |
| **marked.js + xterm.js di-bundle LOKAL** (`src/vendor/`, total ~328 KB): Markdown Preview + terminal tidak lagi butuh internet; CDN jsDelivr hanya fallback kalau file lokal gagal. **Monaco tetap CDN** (bundling ~5 MB, berisiko + bikin exe membengkak — lihat v2.6) | ✅ |
| **Ringan dijaga**: exe v2.4 12,97 MB → v2.5 diperkirakan ~13,3 MB (+vendor 328 KB, tanpa dependensi Rust baru). IntelliSense OFF = nol beban. Tanpa Electron, tanpa language server, tanpa proses baru | ✅ |

### Scope v2.6 (sengaja TIDAK masuk v2.5 — dicatat jujur, bukan diklaim jadi)
- **Custom title bar** ala VS Code (`decorations: false` + title bar sendiri): berisiko merusak drag jendela + tombol minimize/maximize/close di Windows; butuh pengujian Windows asli — skip di v2.5, title bar native tetap dipakai.
- **Monaco offline/bundled**: bundling Monaco (~5 MB) bikin exe membengkak jauh dari janji ringan; tetap CDN di v2.5.
- **Language server full** (IntelliSense kelas VS Code asli): butuh proses server per bahasa = RAM membengkak — bertentangan dengan janji ringan. IntelliSense v2.5 (provider Monaco) adalah batas yang disengaja.

### Yang sengaja tidak ada (demi ringan)
- Extension Marketplace VS Code (butuh extension host + Node) — hanya built-in.
- Akun / sinkronisasi Settings (Accounts panel hanya placeholder).
- Tab `Ports` hanya placeholder ("No forwarded ports."); tidak ada `Debug Console` — terminal PowerShell tetap penuh.
- Title bar native OS tetap dipakai (bukan title bar custom) — menu bar di dalam app meniru layout VS Code. Custom title bar masuk scope v2.6 (butuh tes Windows asli).
- Monaco tetap dari CDN (butuh internet saat pertama buka file) — marked.js + xterm.js SUDAH lokal sejak v2.5.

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
├── src/index.html + styles.css + main.js   — UI VS Code, Monaco (CDN)
├── src/vendor/marked.min.js + xterm.js/css — Markdown + terminal, BUNDLED LOKAL (v2.5)
├── src-tauri/src/main.rs                    — Rust: fs (list_dir/read/write),
│                                              dialog pilih folder,
│                                              client 9router (reqwest, rustls),
│                                              git per file (stage/unstage/discard/diff),
│                                              terminal PTY (powershell/cmd)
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
git commit -m "LuminaCode v2.5.12.2026 — ..."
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
- **marked.js + xterm.js lokal (v2.5).** Sejak v2.5 keduanya di-bundle di
  `src/vendor/` (~328 KB) — Markdown Preview dan terminal tidak butuh
  internet lagi. Monaco masih CDN (bundling ~5 MB ditolak demi size).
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
- v2.5: klik nama file di Changes = lihat diff (hijau/merah, klik baris hijau = lompat ke baris itu); tombol `+` = stage, `−` = unstage, `×` = discard (pakai confirm). Commit memakai yang sudah di-stage kalau ada; kalau tidak ada yang di-stage, semua perubahan di-stage dulu.

## Yang belum terverifikasi

- Build Windows v1.0, v1.1, v1.2 **sudah sukses** di GH Actions
  (exe 11,5 MB, ZIP ~3,96 MB). Build **v2.4.12.2026 sudah sukses**
  (run 47367484456, exe 12,97 MB, ZIP 4,5 MB). Build **v2.5.12.2026
  masih menunggu** run Actions terbaru — tanpa dependensi Rust baru
  (hanya 4 command git + argumen `shell` di `term_start`), jadi risiko
  gagal build rendah; vendor JS lokal (~328 KB) ikut ter-embed di exe.
- Yang sudah terverifikasi di sandbox Linux ini (4–5 Des): `node --check`
  `src/main.js` lolos; semua ID yang dipakai JS ada di HTML (kecuali
  `btn-stage-all` yang dibuat dinamis di JS — memang begitu); semua
  `invoke` punya command Rust terdaftar; nol emoji di `src/` (yang ada
  hanya glyph geometris lama `● ▸ ▾` untuk dot dirty + chevron, sudah
  ada sejak v1); versi tampil `2.5.12.2026` konsisten di app +
  `2.5.12+2026` di Cargo/tauri.conf. `cargo check` di Linux tetap gagal
  di `gdk-sys` (bukan error kode — sandbox Linux tidak punya GTK untuk
  build Tauri Linux; build Windows tidak butuh library itu).
- Koneksi AI ke 9router asli **belum dites** dari app ini (baru pola yang
  sama seperti versi iPad). Tes dengan tombol **Tes Koneksi** di Settings
  setelah install.
- Monaco butuh internet saat pertama buka file (CDN jsDelivr) — belum ada
  Monaco offline/bundled (scope v2.6).
- Menjalankan exe, dialog folder/file native, terminal PowerShell/cmd
  interaktif, git stage/diff, IntelliSense, dan **angka RAM asli** tetap
  harus dites di Windows 11 asli (laptop Yoga) — target idle 100–180 MB
  masih perkiraan; IntelliSense v2.5 diperkirakan menambah <5 MB RAM
  (provider statis di dalam WebView2, tanpa proses baru).
