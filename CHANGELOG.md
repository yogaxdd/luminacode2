# Changelog LuminaCode

## v2.8.12.2026 (2026-12-05)

Discord RPC jalan dengan Client ID bawaan + **Auto-apply perubahan AI** (tanpa klik Apply) + Explorer ala VS Code (F2 Rename, New File/Folder inline, context menu lengkap, drag tab ke folder) + IntelliSense yang akhirnya muncul + Ctrl+Shift+` diperbaiki + dukungan MCP stdio.

### Discord Rich Presence — Client ID bawaan
- **Client ID default `1578783680875466833`** (Application "LuminaCode" milik Yoga, dari Discord Developer Portal — OAuth2 page) sudah terisi di Settings, dan **RPC aktif secara default (toggle ON)** karena user sudah meminta RPC jalan. User tetap bisa mengubah Client ID / mematikan toggle di Settings. Client ID bukan secret (tampil publik di portal) — aman di-hardcode sebagai default. **Client Secret tidak pernah ditulis ke mana pun.**
- Instalasi lama yang menyimpan Client ID kosong (default v2.7.1) otomatis diisi default baru saat upgrade; toggle yang sengaja dimatikan user tidak diubah.

### Auto-apply perubahan AI (tanpa klik Apply)
- **Toggle "Auto-apply perubahan AI" di panel AI / Settings → AI Agent (default ON).** Saat ON, blok kode terbesar dari jawaban AI langsung ditulis ke file aktif (jalur tulis yang sama dengan Apply/Ctrl+S) — tanpa klik Apply. Saat OFF, perilaku lama (tombol Apply + preview diff merah/hijau + Accept/Reject per blok).
- **Diff inline di editor**: baris yang ditambah diberi dekorasi hijau (latar + gutter), baris yang dihapus ditampilkan sebagai garis merah di gutter + hover berisi teks yang dihapus (pakai dekorasi Monaco — isi file tidak diubah jadi berantakan, diff hanya tampilan).
- **Bar "AI mengubah <file> — Urungkan / Lihat diff"** di atas editor. **Urungkan** mengembalikan isi file persis seperti sebelum edit AI (selain Ctrl+Z biasa); **Lihat diff** membuka modal diff merah/hijau perubahan itu.
- **Keamanan**: auto-apply hanya untuk file di DALAM folder project yang sedang dibuka (file di luar project dilewati + dicatat di Output); hanya jalan kalau prompt user bermaksud mengubah kode (kata kerja ubah/perbaiki/buat/tambah/hapus/...) — pertanyaan biasa (apa/kenapa/jelaskan) tidak pernah auto-apply; snapshot diambil dulu (File History) sebelum edit; setiap auto-apply tercatat di Output ("AI mengubah X: +n/−n baris"). Mekanisme yang sama dengan tombol Apply (blok disisipkan di posisi kursor), hanya saja otomatis.

### Explorer ala VS Code
- **F2 Rename**: klik file di Explorer lalu F2 → input rename inline di dalam baris tree (Enter konfirmasi, Esc batal); Rename juga ada di context menu. Rename memakai command Rust baru `move_path`; kalau file sedang terbuka di tab, tab ikut pindah path-nya (termasuk file di dalam folder yang di-rename).
- **New File / New Folder tanpa popup**: `prompt()` untuk buat file/folder DIHAPUS — kini input inline di dalam tree (baris input muncul di folder yang dipilih, ketik nama, Enter buat, Esc batal; nama diakhiri `/` = folder). Folder tujuan = folder yang dipilih di tree, kalau tidak ada = root project.
- **Context menu klik kanan (lengkap)**: Open, Open to the Side (split editor kanan), Reveal in File Explorer (command Rust baru), Open in Integrated Terminal (terminal + `cd` ke folder file), Cut, Copy, Paste, Copy Path, Copy Relative Path, Rename (F2), Delete (konfirmasi, tab yang terbuka ikut ditutup), Add to AI Chat (Ctrl+I). Command Rust baru: `move_path` (rename/pindah, fallback salin+hapus lintas drive), `copy_path` (rekursif), `delete_path` (rekursif), `reveal_in_explorer`.
- **Drag & drop tab editor → folder Explorer**: seret tab ke folder di tree kiri (atau ke banner folder = root) → file dipindah (move) ke folder itu, tree + tab ter-update, indikator drop muncul di folder target saat drag. Drag & drop dari File Explorer Windows (v2.7.1) dan drop ke panel AI tidak rusak.

### Recent Projects (Ctrl+R) — ikon raksasa diperbaiki
- **Akar masalah** (dari pembacaan kode): `folderIconSvg()` TIDAK punya atribut width/height DAN tidak ada aturan CSS `.folder-ico` (hanya `.welcome-row .folder-ico` yang berskop sempit) — jadi SVG di modal Recent membesar mengikuti konten dan menutupi layar. Bug yang sama dengan ikon Quick Open di v2.6.1 (BUG 5), tapi di fungsi ikon yang berbeda sehingga lolos.
- **Perbaikan**: width/height 16 eksplisit di `folderIconSvg()` + aturan CSS `.folder-ico { 16px }`. Modal juga ditulis ulang: ukuran wajar (max ~600px, `.palette-box` yang sudah ada), tiap baris berisi ikon 16px + NAMA folder (tebal) + path lengkap (dim, ellipsis), klik/Enter membuka, ArrowUp/Down menggeser pilihan, Esc menutup.

### IntelliSense — akhirnya muncul & cepat
- **Diagnosis dari pembacaan kode** (bukan tebakan): (1) Provider HANYA berisi snippet pemanggilan fungsi (`console.log`, `print`, ...) — TIDAK ADA kata kunci bahasa sama sekali. Mengetik `from` / `import` / `def` / `const` tidak cocok dengan snippet apa pun, dan `wordBasedSuggestions` hanya menawarkan kata yang SUDAH ADA di file terbuka — file baru/kosong = NOL saran, widget tidak pernah muncul, Tab tidak menerima apa pun. (2) Tab tidak menerima saran karena `tabCompletion` Monaco default `'off'` — Tab hanya bekerja kalau widget saran sedang terbuka. (3) Provider mengembalikan SELURUH daftar snippet tanpa filter prefix di setiap keystroke.
- **Perbaikan**: daftar kata kunci per bahasa (Python/JS/TS/Rust/Java/Go/C/C++/shell/PowerShell — termasuk snippet `from … import …`, `import … from …`), provider memfilter berdasarkan prefix yang diketik, `tabCompletion: 'on'` (Tab menerima saran terbaik walau widget belum terbuka), `quickSuggestionsDelay: 10ms` (saran muncul <~300ms setelah ketik). Provider tetap terdaftar per bahasa seperti sebelumnya (bukan karena "belum terdaftar" — pendaftarannya sudah benar; yang hilang adalah isinya).

### Terminal baru (Ctrl+Shift+`)
- **Akar masalah**: dengan Shift, `e.key` = `'~'` (bukan `` ` ``) di layout US, jadi cabang lama (`e.key === '`'`) TIDAK PERNAH cocok — shortcut tidak pernah sampai ke `newTerminal()`. Hal yang sama menimpa Ctrl+Shift+5 (`e.key` = `'%'`).
- **Perbaikan**: shortcut kini memakai `e.code === 'Backquote'` / `'Digit5'` (+ fallback `e.key` lama supaya tetap jalan). Menu Terminal + tooltip tombol "+ New" sudah menyebut Ctrl+Shift+` dan memang sudah benar — yang rusak hanya penanganan keydown-nya.

### MCP (Model Context Protocol) — stdio
- **Settings → MCP Servers**: tambah server MCP stdio (command + args + env). App menjalankan server sebagai child process Rust, melakukan `initialize` + `tools/list`, dan Agent Mode bisa memanggil tool lewat format yang sama dengan `[RUN: ...]` — AI meminta `[MCP: nama-server.nama-tool {...json...}]`, app menjalankan `tools/call` (selalu minta izin Izinkan/Tolak dulu, seperti RUN confirm) dan mengembalikan hasilnya ke AI. Blok `[MCP: ...]` tidak pernah tampil di jawaban final. System prompt memberitahu AI tool apa saja yang terhubung.
- **Server gagal connect tampil status error di Settings (bukan crash)** — connect ulang otomatis saat startup untuk server yang tersimpan.
- **HTTP/SSE BELUM masuk di v2.8** — hanya stdio. Transport HTTP/SSE butuh client SSE + handshake Streamable HTTP yang terlalu besar untuk rilis ini; direncanakan v2.9. UI Settings menyebut ini secara jujur.
- **Tes sungguhan**: `tests/mcp-test-server.mjs` (server MCP Node asli: initialize, tools/list `echo`+`add`, tools/call) dites DUA arah — client Node (`tests/mcp-protocol-test.mjs`, 7 tes) dan client Rust (`cargo test` modul `mcp.rs`, 2 tes: tools/list + tools/call echo/add + connect command-tidak-ada gagal bukan crash). Tanpa dependensi baru — hanya `std::process` + `serde_json` yang sudah ada, tanpa runtime Node baru.

### Tes
- **47 tes jsdom lolos** (35 lama + 12 baru v2.8): modal Ctrl+R tampil wajar + keyboard, IntelliSense keyword `from` + tabCompletion, new file inline tanpa `prompt()`, rename F2, context menu lengkap, drag tab ke folder, Ctrl+Shift+` buka terminal baru (+ Ctrl+Shift+5 split), RPC aktif dengan Client ID bawaan, MCP parse/connect/agent-loop + connect gagal, auto-apply ON (tulis + dekorasi hijau + Urungkan) dan OFF (menunggu Apply).
- **7 tes protokol MCP (Node) + 2 tes Rust (`cargo test` modul mcp.rs)** lolos melawan server MCP tes sungguhan.
- **Belum terverifikasi**: tes di Windows 11 asli (lihat "Yang harus dites user" di bawah) — jsdom + `cargo test` tidak menggantikan tes di mesin Yoga.

### Yang harus dites user (Windows 11 asli)
1. Discord: jalankan LuminaCode + Discord desktop → status "Editing <file>" + "di <folder>" muncul di profil Discord; matikan toggle di Settings → status hilang.
2. Auto-apply: prompt "perbaiki fungsi X" → kode berubah sendiri di editor + garis hijau + bar Urungkan; klik Urungkan → isi kembali seperti semula.
3. Explorer: F2 rename file yang sedang terbuka (tab ikut ganti nama); klik kanan → menu lengkap; drag tab ke folder lain (file pindah di disk); New File tanpa popup.
4. IntelliSense: ketik `from` di file Python kosong → saran `from … import …` muncul cepat, Tab menerima.
5. Ctrl+Shift+` → terminal baru muncul; Ctrl+Shift+5 → split terminal.
6. MCP: tambah server MCP stdio asli (mis. server MCP Node lokal) di Settings → status "Terhubung — N tool"; suruh AI memanggil tool-nya → dialog izin muncul → hasil kembali ke AI.

## v2.7.1.12.2026 (2026-12-05)

Drag & Drop dari File Explorer Windows (ala VS Code) + Discord Rich Presence.

### Drag & Drop dari File Explorer
- **Drop folder dari Explorer → buka sebagai workspace**: drag folder dari Windows File Explorer ke jendela LuminaCode (area mana pun, terutama kolom editor) → folder itu dibuka sebagai folder project (tree Explorer terisi, judul jendela berubah, Recent bertambah, terminal cwd pindah kalau ada terminal aktif) — sama seperti Open Folder, tanpa dialog.
- **Drop file dari Explorer → buka di tab editor**: drag satu file (`.md`, `.py`, `.js`, `.txt`, gambar, video, dll.) ke kolom editor → file dibuka di tab baru (memakai jalur buka file yang sudah ada, termasuk preview gambar/video). Drop beberapa file sekaligus → semuanya dibuka sebagai tab (maks 10).
- **Overlay ala VS Code**: saat drag dari luar masuk ke jendela, muncul overlay "Drop folder to open" / "Drop files to open" di kolom editor; hilang saat drag pergi / setelah drop.
- **Tidak merusak yang sudah ada**: drag file dari Explorer panel LuminaCode sendiri tetap jalan; drop file di atas panel AI tetap melampirkan file ke chat (bukan membuka tab).
- **Implementasi**: event drag-drop Tauri di Rust (`on_drag_drop_event` → `os-drag-*` ke frontend) + command baru `stat_path` (bedakan folder vs file). Path dengan spasi/karakter khusus jalan; hanya path lokal yang diterima.

### Discord Rich Presence
- **Status Discord saat ngoding**: "Editing main.py" + "di VulnHunter" + waktu mulai sesi (elapsed), update saat ganti file aktif / ganti folder project.
- **Toggle ON/OFF di Settings (default OFF)**, tersimpan lokal. Saat OFF atau Discord desktop tidak jalan, RPC mati diam-diam tanpa error/crash (tidak ada popup).
- **Client ID**: kolom "Discord Client ID" di Settings (kosong secara default) + petunjuk cara membuatnya (discord.com/developers → New Application → copy Application ID → paste → nyalakan toggle). Kalau Client ID kosong, RPC tidak aktif (tampil hint, bukan error). Client ID TIDAK di-hardcode dan tidak ditulis di log/CHANGELOG.
- **Ringan**: crate `discord-rich-presence` lewat IPC lokal; satu thread worker + throttle connect 10 detik; kalau Discord tidak ada, tidak ada overhead.

### Tes
- 35 tes jsdom lolos (29 lama + 6 baru v2.7.1): drop folder → workspace, drop file → tab, overlay muncul/hilang + label folder, drop di atas panel AI diabaikan, Discord OFF → tidak ada update aktif, Discord ON + ganti file → detail/state presence benar.


## v2.7.12.2026 (2026-12-05)

AI jadi **Agent coding ala opencode** — bisa melihat folder, membaca file, mengubah file (lewat diff Accept/Reject yang sudah ada), dan menjalankan perintah terminal dengan izin user. Plus perbaikan regresi terminal (terminal tidak bisa kebuka lagi setelah v2.6.1).

### AI Agent
- **Konteks folder otomatis** — saat ada folder yang dibuka di Explorer, AI otomatis mendapat struktur folder itu (rekursif, maks 200 entri, skip `.git` / `node_modules` / `__pycache__` / `.venv` / `dist` / `target`). Toggle "Sertakan struktur folder" di panel AI (default ON) di samping "Sertakan file aktif". Pertanyaan "ini folder isinya apa aja?" kini dijawab dari tree — tidak lagi "kirim ls -la".
- **Agent Mode (loop baca file)** — toggle "Agent Mode" di panel AI (default ON). System prompt memberi tahu AI bahwa ia bisa meminta isi file dengan blok `[READ: path/relatif/file]`; app membaca file lewat command Rust `read_text_file` (maks 100 KB/file, maks 5 file/ronde, maks 5 ronde, total 200 KB), lalu mengirim isinya kembali ke AI. Status "Membaca modules/recon.py..." tampil saat agent sedang membaca. Path traversal (`..`, path absolut) ditolak; file binary tidak dibaca sebagai teks. Agent Mode OFF = perilaku chat lama.
- **Jalankan perintah terminal (`[RUN: perintah]`)** — AI bisa meminta eksekusi perintah di terminal PTY project. Setiap perintah HARUS dikonfirmasi user dulu (tombol Izinkan / Tolak muncul di chat, ala opencode) — kecuali perintah baca saja (`ls`/`dir`, `cat`/`type`, `git status`/`log`/`diff`) yang auto-jalan kalau toggle "Auto-izinkan perintah baca saja" ON (default ON, bisa dimatikan di Settings → AI Agent). Perintah berbahaya (`rm`, `del`, `format`, dsb.) selalu minta konfirmasi dan ditandai merah. Perintah dengan chaining/pipe/redirect (`;`, `|`, `>`, `$()`) tidak pernah auto-jalan. Maks 3 perintah/ronde, timeout 30 dtk, output ditangkap lewat sentinel dan dikirim balik ke AI (maks 20 KB). Semua aksi agent dicatat di Output.
- **Ubah file via diff** — AI mengusulkan perubahan lewat blok kode biasa; user menerapkan lewat tombol Apply (preview diff merah/hijau, Accept/Reject per blok) sebelum ditulis ke disk (sistem v2.6, kini dijelaskan di system prompt agent).
- **@folder mention** — di input AI, `@` kini juga menawarkan folder; pilih folder → strukturnya dilampirkan sebagai chip konteks seperti chip file.
- **Keamanan + ringan** — tidak ada proses/language server baru; semua di frontend + command Rust yang sudah ada. Blok `[READ: ...]` / `[RUN: ...]` adalah protokol internal dan tidak pernah tampil di jawaban final.

### Regresi terminal (prioritas)
- **Terminal tidak bisa kebuka lagi (v2.6.1 → v2.7)** — dari pembacaan kode, penyebab paling mungkin: (1) `new Terminal()` berada di luar try/catch dan `toggleTerminal`/`ensureTerminal` memanggil `createTerminal` tanpa `.catch` — kalau konstruktor xterm throw, panel terbuka kosong tanpa pesan; (2) `termListen()` diam-diam tidak mendaftarkan listener kalau `__TAURI__.event` tidak tersedia; (3) Ctrl+` menutup panel begitu saja kalau panel sudah terbuka di tab lain (mis. Problems), jadi user mengira terminal tidak bisa kebuka; (4) thread reader Rust di `term_start` berhenti permanen kalau `emit("term-output")` error sekali. Perbaikan: semua kegagalan terminal (load xterm, `term_start`, `term_poll`, konstruktor) kini tampil sebagai teks error jelas di panel terminal + dicatat di Output; `ensureTerminal` tidak pernah reject diam-diam; tombol "Buka Terminal"/"+ New" selalu memberi feedback ("Membuka terminal..." → sukses/gagal + alasan); Ctrl+` ala VS Code (panel tertutup atau tab lain aktif → tampilkan terminal; sudah di tab terminal → sembunyikan); thread reader Rust terus membaca walau emit gagal; retry `sizeTermFor` dibatasi (25x) supaya tidak retry selamanya.

### Tes
- 29 tes jsdom lolos (19 lama + 10 baru v2.7): tree terkirim + `.git` di-skip, loop READ end-to-end, traversal ditolak, toggle OFF mematikan loop, klasifikasi RUN (baca-saja/konfirmasi/berbahaya), RUN auto-allow tanpa dialog, RUN berbahaya ditolak user → tidak jalan, event Tauri hilang → status error, Ctrl+` pindah tab (bukan menutup), `term_start` gagal → null + status error.

## v2.6.1.12.2026 (2026-12-05)

Hotfix dari hasil tes user di laptop Windows asli (6 bug, screenshot v2.6).

### Bug yang diperbaiki
- **Tombol Close/Maximize/Minimize tidak bisa (+ layar putih)** — akar
  masalah: seluruh `#menubar` dibungkus `data-tauri-drag-region`, jadi
  hit-test OS menelan semua klik. Drag-region kini hanya di judul +
  spacer; tombol window lewat command Rust baru (`win_minimize`,
  `win_maximize_toggle`, `win_close`, `win_is_maximized`). Boot-watchdog:
  kalau init gagal, tampil overlay error (bukan layar putih).
- **Tabel Markdown jawaban AI tidak ke-render** — `fallbackMarkdown()`
  kini mem-parsing tabel GFM (`| A | B |` + `|---|---|`) jadi
  `<table>`; jalur fallback-lah yang dipakai di mesin user (marked
  tidak ke-load). CSS tabel VS Code sudah ada.
- **Panel AI terlalu sempit** — handle resize di tepi kiri panel AI,
  drag kiri-kanan, clamp 250–600px (maks 50% lebar jendela), lebar
  tersimpan di localStorage dan dipulihkan saat startup.
- **Terminal tidak bisa kebuka** — listener `term-output` kini
  didaftarkan SEBELUM `term_start` (sebelumnya sesudah, prompt awal
  hilang); jaring pengaman replay di Rust: buffer 64 KB per sesi +
  command `term_poll` yang diambil sekali setelah terminal terdaftar.
- **Ctrl+P amburadul** — `fileIconSvg()` kini punya width/height 16
  eksplisit + rule CSS `.file-ico`; Quick Open kini punya indeks
  terpilih (ArrowUp/Down + Enter membuka file yang terpilih, bukan
  selalu items[0]).
- **Extension tidak bisa diklik untuk install** — tombol Install kini
  ada di tiap baris hasil Open VSX (label jujur dari kategori:
  "Install" untuk theme/snippet pack, "Tidak bisa di-install (butuh
  extension host)" untuk lainnya, tetap bisa diklik untuk penjelasan).
  **Live Preview bawaan (baru)**: server HTTP lokal di Rust
  (127.0.0.1:PORT, tanpa dependensi baru) — Start/Stop dari Command
  Palette, tombol status bar, atau panel Extensions; tab preview
  berisi iframe; auto-reload tiap Ctrl+S (versi di-bump di
  `write_text_file`). Pengganti extension Live Preview yang memang
  tidak bisa jalan tanpa extension host.

## v2.6.12.2026 (2026-12-05)

Revisi besar dari hasil tes user di laptop Windows asli (33 screenshot vs
Antigravity). Prinsip tetap: ringan — tanpa Electron, tanpa language server.

### Bug yang diperbaiki (prioritas 1)
- **Markdown jawaban AI tampil mentah** (`**tebal**` / `` `kode` `` harfiah):
  marked.js kini di-load eager saat startup + di-probe; kalau marked tidak
  tersedia, dipakai renderer Markdown bawaan (fallback) — jawaban AI tidak
  pernah lagi tampil mentah. Hasil probe dicatat di Output.
- **Model picker**: ganti `<select>` native (putih/jelek) dengan tombol +
  menu popup ter-style gelap; model aktif tampil di 3 tempat (tombol picker,
  chip header panel AI, status bar). Satu jalur `setModel()` — ganti model
  benar-benar mengubah model yang dipakai `ai_chat`.
- **Terminal**: race `term_kill` tanpa await diperbaiki (kill di-await sebelum
  start); kegagalan load/start kini tampil sebagai teks status di panel
  (bukan panel kosong) + dicatat di Output; sizing di-retry setelah layout.
  Tombol New / Kill / Restart / Clear berfungsi beneran.
- **Problems / Output nyata**: Problems dari marker Monaco (klik = lompat ke
  baris); Output mencatat aktivitas nyata (save, git, AI, terminal, Run).
  Tab baru: Debug Console (log Run).
- **Custom title bar**: menu File/Edit/... kini sebaris dengan judul jendela
  + logo + tombol minimize/maximize/close sendiri (decorations native
  dimatikan, drag region Tauri). Double-click title = maximize.
- **Bug tutup tab terakhir**: konten editor kini dibersihkan saat tab
  terakhir ditutup (model Monaco dikosongkan, Outline + breadcrumbs +
  status bar di-reset) lalu tampil empty state. **Ctrl+W** menutup tab aktif.
- **Empty state ala Antigravity**: logo LuminaCode di tengah, "LuminaCode",
  "Code with Agent" + shortcut **Ctrl+L** (membuka panel AI Chat).

### AI Chat ala Antigravity (prioritas 2)
- Sapaan "Good to see you, YOGA. What's next?" + logo LuminaCode sendiri
  (juga dipakai sebagai ikon app PNG/ICO).
- Model picker di bawah dekat input; animasi AI mengetik (typewriter).
- Conversations: riwayat chat tersimpan lokal (search, Rename, Pin,
  Archive, Copy, Fork, Delete).
- Apply AI dengan preview diff (Monaco diff editor, merah = sebelum,
  hijau = sesudah) + Accept / Reject per jawaban (pilih blok kode).
- Drag & drop file ke chat (chip lampiran), @ mention file, / perintah
  (`/clear`, `/model`, `/file`, `/explain`, `/fix`, `/test`).
- Panel AI bisa dibuka/tutup (Ctrl+L, tombol ×, View menu).

### Menu + shortcut VS Code (prioritas 3)
- Menu lengkap: New Text File (Untitled, Ctrl+N), New Window
  (Ctrl+Shift+N, proses baru), Open Recent, Save As, Revert File, Close
  Folder/Window, Auto Save (checkmark), Cut/Copy/Paste, Find/Replace in
  Files, Toggle Line/Block Comment, Copy/Move Line, Add Cursor, Go to
  Definition (F12) / References (Shift+F12), Next/Previous Problem
  (F8/Shift+F8), Run File, profil terminal, dan lain-lain. Item yang belum
  didukung tampil disabled dengan catatan jujur (mis. Start Debugging F5).
- Shortcut: Ctrl+W, Ctrl+L, Ctrl+N, Ctrl+Shift+N, Ctrl+P/T (Quick Open),
  Ctrl+R (Recent Projects), Ctrl+K S (Save All) vs Ctrl+K Ctrl+S
  (Shortcuts), Ctrl+D, Ctrl+/, Shift+Alt+A, Alt+↑/↓, Shift+Alt+↑/↓,
  Ctrl+Shift+K, Ctrl+Shift+M/U/Y (Problems/Output/Debug Console),
  Ctrl+Shift+5 (Split Terminal), Ctrl+Shift+B (Run), F5 (Run).

### Terminal ala Antigravity (prioritas 4)
- Multi-sesi (maks 4): daftar terminal di sisi kanan, + menu profil
  (PowerShell, cmd, Git Bash), Split Terminal, Rename, Change Color, Kill.
  Git Bash dicari di lokasi standar + PATH (pesan jelas kalau belum install).

### Lainnya (prioritas 5)
- Extensions via Open VSX: browse/search + detail. Jujur soal batas: hanya
  theme pack dan snippet pack yang bisa di-install (theme diterapkan
  sebagai tema LuminaCode, snippet didaftarkan ke Monaco); extension lain
  browse-only.
- Preview gambar (jpg/png/gif/webp/svg), video (mp4/webm), audio, dan info
  file biner lain — langsung di tab editor, tanpa crash.
- Release-ready: LICENSE (MIT), README, CHANGELOG, workflow release
  (tag → build Windows → draft Release dengan ZIP portable).

### Yang TIDAK masuk (jujur)
- Debugging dengan breakpoint (F5): belum ada debug adapter — menu tampil
  disabled dengan penjelasan; jalankan file lewat Run (terminal).
- Extension VS Code asli (butuh extension host): tidak bisa jalan —
  browse-only di panel Extensions.
- Problems workspace-wide: hanya file aktif (marker Monaco) — model Monaco
  dipakai ulang per file, jadi diagnostik file lain tidak tersedia.
- "Move Terminal into Editor Area": belum diimplementasikan.
- Monaco masih dari CDN (bundling ~5 MB, menaikkan ukuran); marked.js +
  xterm.js tetap di-bundle lokal.

## v2.5.12.2026 (2026-12-04)
- IntelliSense (toggle di Settings) + signature help, Ctrl+S tulis ke disk,
  Ctrl+Shift+S Save All, ikon file di mana-mana, Find/Replace, zoom font,
  3 tema baru (One Dark Pro, Solarized Dark, Light+), Git stage/unstage/
  discard + diff, terminal New/Kill + pilih shell, Go to Symbol, Zen Mode,
  Auto Save, Recent folders, status bar Problems dari marker Monaco,
  marked.js + xterm.js di-bundle lokal.

## v2.4.12.2026
- Audit teliti vs vscode.dev + tema Monokai full UI.

## v1.2
- Render Markdown jawaban AI (marked.js + sanitasi), tombol Copy per blok
  kode, indikator "Berpikir..." + timer.

## v1.1
- UI mirip VS Code, terminal PTY persisten (ConPTY + xterm.js).
