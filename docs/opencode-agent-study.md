# Studi Agent opencode CLI → Spesifikasi untuk LuminaCode

> **Tujuan:** pelajari cara kerja opencode CLI sebagai AI agent, lalu tentukan perilaku konkret yang WAJIB ditiru LuminaCode (v2.8.1, auto-apply).
> **Tanggal studi:** 2026-12-05. **opencode yang diuji:** 1.19.6 (npm `opencode-ai`, binary x86-64 Linux).
> **Status:** studi + spesifikasi SAJA. Tidak ada kode LuminaCode yang diubah kecuali dokumen ini.
> **Lokasi opencode di VM ini:** `~/workspace/opencode-study/npm-global/bin/opencode`
> (instalasi pertama di `/usr/lib/node_modules` HILANG saat service restart — di luar `~` itu ephemeral.
> Instal ulang di `~/workspace` supaya persisten.)
> **Proyek tes:** `~/workspace/opencode-study/test-proj/pro_trials.py` (file Python berisi komentar/docstring berbahasa Cina, meniru kasus user).

---

## 1. Ringkasan eksekutif

Bug user: prompt **"ubah jadi bahasa Indonesia"** pada file Python berkomentar Cina → AI LuminaCode v2.8 **menempel blok terjemahan di ATAS file**, isi Cina di bawahnya tidak berubah. Itu bukan agent — itu tempelan.

opencode tidak pernah bekerja seperti itu. Prinsip intinya:

1. **Baca dulu, edit kemudian.** Agent membaca file target sampai paham isinya, baru mengedit.
2. **Edit = operasi pada file, bukan teks di chat.** Ada tiga operasi tulis: `edit` (ganti potongan persis), `write` (ganti SELURUH isi file), `patch` (multi-file). Tidak ada operasi "tempel blok di kursor".
3. **Perubahan yang menyentuh seluruh isi → tulis ulang seluruh file.** "Terjemahkan seluruh file" = `write`/`REWRITE` dengan isi lengkap hasil terjemahan. Menempel sebagian lalu membiarkan sisanya = salah secara definisi.
4. **Diff hijau/merah adalah tampilan hasil edit, bukan alat editnya.** User melihat apa yang berubah sesudah file ditulis (atau sebelum diterapkan, tergantung izin).
5. **Loop baca → edit → verifikasi.** Sesudah edit, agent membaca ulang / menjalankan perintah (`git diff`, tes, dsb.) untuk memastikan hasilnya benar, lalu melapor.
6. **Tidak ada instruksi manual.** Agent tidak pernah menjawab "ganti baris 12 jadi …" dan menyuruh user menyalin. Kalau ia tidak bisa menerapkan edit, ia memperbaiki format editnya dan mencoba lagi.

---

## 2. Apa yang berhasil diuji langsung vs apa yang hanya dari dokumentasi

### 2.1 Diuji langsung di VM ini (dengan bukti)

| # | Uji | Hasil / bukti |
|---|-----|---------------|
| 1 | Install opencode | `npm install -g opencode-ai` → **1.19.6** jalan (`opencode --version` → `1.19.6`). Binary ELF x86-64. |
| 2 | Perintah & struktur CLI | `opencode --help`: `run`, `serve`, `web`, `attach`, `providers/auth`, `models`, `agent`, `mcp`, `session`, `export/import`, `acp`, `debug`, `stats`. Flag penting: `--model provider/model`, `--agent`, `--auto` (auto-approve, ditandai "dangerous!"), `--prompt`, `--continue/--session`. |
| 3 | File tes kasus user | `~/workspace/opencode-study/test-proj/pro_trials.py` dibuat: docstring + komentar + string Cina (`没有找到免费试用`, `免费试用 (持续时间最短优先)`, `把月数转成中文标签`, dsb.). `grep -c` memastikan 10 baris mengandung karakter Cina sebelum uji. |
| 4 | `opencode run` headless dengan prompt persis kasus user | **GAGAL BERJALAN — bukan karena bug, tapi karena tidak ada model.** Dua kali percobaan: percobaan 1 mati karena service restart di tengah jalan; percobaan 2 (setelah instal ulang) menggantung 120 detik sampai `timeout` membunuh (exit 124), tanpa output apa pun. Log `~/.local/share/opencode/log/opencode.log` menunjukkan: instance dibuat, `all LSPs are disabled`, `all formatters are disabled`, `Failed to fetch models.dev — TimeoutError`, session dibuat dengan `model=undefined`, lalu `event connected` dan tidak ada kemajuan lagi — opencode menunggu model yang tidak pernah terkonfigurasi. |
| 5 | File tes tetap utuh sesudah percobaan | `grep -c "试用" pro_trials.py` tetap **5** sesudah percobaan — tidak ada perubahan apa pun (benar: tidak ada model yang bekerja). |
| 6 | Pencarian kunci API | **Tidak ada kunci model apa pun di sandbox ini.** Tidak ada listener 9router (`localhost:20128` kosong), tidak ada Ollama, tidak ada `OPENAI_API_KEY`/`ANTHROPIC_API_KEY` di env, tidak ada kunci di repo LuminaCode (by design — `src/main.js:8` dan `src-tauri/src/main.rs:2`: "TIDAK ADA API key / IP hardcode: Settings diisi user"). `~/.config/opencode/` kosong sebelum uji. |
| 7 | Upaya model lokal (Ollama) | **DIBLOKIR — tidak dijalankan.** Script install Ollama sempat diunduh ke `/tmp`, lalu hasil exec itu kena execution-risk check dari runtime dan file-nya dihapus tanpa dieksekusi. Instalasi Ollama + unduh model kecil adalah SATU-SATUNYA jalan yang tersisa untuk tes end-to-end di sandbox ini — perlu keputusan eksplisit parent/user untuk melanjutkan. |

### 2.2 Hanya dari dokumentasi resmi (tidak bisa diuji langsung tanpa model)

- Semua detail tool (`read`/`edit`/`write`/`patch`/`glob`/`grep`/`shell`/…), format `patch`, dan aturan permission: dari **https://opencode.ai/docs/tools** dan **https://opencode.ai/docs/permissions** (dibaca 2026-12-05).
- Mekanisme compaction & prompt caching: dari **https://opencode.ai/docs/compaction** + riset komunitas (kenhuangus/agent-memory-harness) + dokumentasi Claude Code (lihat §6).
- Perilaku TUI (tampilan diff, prompt izin interaktif) dan loop agent multi-ronde: dari dokumentasi + struktur perintah — **belum pernah dilihat hidup-hidup** di VM ini karena tidak ada model.

**Konsekuensi jujur:** semua klaim "opencode akan melakukan X pada prompt Y" di dokumen ini adalah **inferensi dari spesifikasi tool + docs**, bukan observasi run yang sukses. Yang TERBUKTI langsung hanyalah: instalasi, CLI, kebutuhan model, dan fakta bahwa tanpa model opencode tidak melakukan apa pun pada file (aman: tidak ada edit liar).

---

## 3. Cara kerja agent opencode (yang harus ditiru)

### 3.1 Loop agent

```
prompt user
  → model memutuskan alat (tool call), BUKAN menjawab teks dulu
  → read / glob / grep untuk memahami (boleh beberapa kali, paralel)
  → edit / write / patch untuk mengubah file
  → shell untuk verifikasi (git diff, jalankan tes, baca ulang hasil)
  → kalau verifikasi gagal → perbaiki, ulangi (loop)
  → jawaban final: ringkasan perubahan, BUKAN dump kode
```

Poin kunci: **jawaban final bukan tempat kode berada**. Kode berada di file, hasil editnya. Model hanya melapor ("mengubah X di file Y: …"). LuminaCode v2.8 melakukan kebalikannya — kode hasil ada di chat, file tidak berubah — itu akar bugnya.

### 3.2 Tool baca: tidak pernah "kirim seluruh file" secara membabi buta

| Tool | Perilaku (docs resmi) | Batas |
|------|----------------------|-------|
| `read` | Baca file atau listing direktori (non-rekursif). `offset` + `limit` untuk paging. Hasil berisi **nomor baris**. | **2.000 baris dan 50 KiB per halaman.** Baris dipotong setelah 2.000 karakter. Gambar/PDF (≤20 MiB) diteruskan ke model; binary lain gagal. |
| `glob` | Cari path dari pola (`**/*.ts`). | Default maks 100 file, timeout 30 dtk. |
| `grep` | Cari isi file (regex, atau literal). Mengembalikan path + nomor baris + preview. | Default maks 100 baris cocok, timeout 30 dtk. |
| `edit` | Ganti teks di file yang sudah ada. `oldString` harus cocok **persis satu kali**, kecuali `replaceAll: true`. | Untuk perubahan fokus. Sesudah tulis, opencode boleh menjalankan formatter. |
| `write` | Buat atau **ganti seluruh** file dari `path` + `content`. Membuat direktori induk bila perlu. | Untuk file baru / perubahan menyeluruh. JANGAN dipakai bila hanya sebagian berubah. |
| `patch` | Satu patch multi-file: `*** Add File`, `*** Update File`, `*** Delete File`. | **Hanya untuk model GPT yang didukung**; model lain menerima `edit` + `write`. Permission `edit` untuk setiap path yang tersentuh. |
| `shell` | Jalankan perintah di shell user. `workdir` terpisah (jangan `cd` di dalam perintah), `timeout` (default 2 menit foreground), `background: true` untuk proses panjang. | Output besar dipotong; output lengkap disimpan di managed file. |
| `question` | Jeda eksekusi, tanya user dengan pilihan. | Permission `question` resource `*`. |
| `subagent` | Jalankan subagent (explore/plan/…) di background, hasil kembali sebagai pesan. | Kedalaman nesting default 1. |

**Pola pencarian yang benar (Claude Code melakukan hal yang sama):** `grep`/`glob` dulu untuk menemukan lokasi → `read` hanya bagian yang relevan (offset/limit) → `edit` potongan itu. File utuh hanya dibaca bila memang dibutuhkan (mis. rewrite seluruh file).

### 3.3 Permission: kapan minta izin, kapan auto

- Aturan: `{ action, resource, effect }`, effect `allow` / `deny` / `ask`. **Aturan terakhir yang cocok menang.** Bila tidak ada aturan yang cocok → default **`ask`**.
- Base policy semua agent: **allow semua**, kecuali baca `*.env` → `ask`.
- Agent bawaan: `build` boleh bertanya; `plan` **menolak semua edit** kecuali di bawah `~/.opencode/plan`; `explore` hanya boleh shell/read/glob/grep/web (read-only); `title`/`summary` menolak semua aksi.
- Saat `ask`: user memilih **Allow once** / **Allow always** (disimpan sebagai aturan allow project-scoped, tidak pernah mengalahkan `deny`) / **Reject** (menolak semua request izin yang tertunda di sesi itu).
- `edit` (termasuk `write` dan `patch`) memakai resource = **path target**. Artinya izin bersifat **per file**, bukan "boleh edit apa saja".
- Opsi CLI `--auto`: auto-approve semua yang tidak eksplisit di-deny — didokumentasikan sebagai **dangerous**.

**Yang harus ditiru LuminaCode:** izin per aksi dan per file (bukan satu toggle global buta); perintah baca-saja boleh auto; perintah berbahaya selalu konfirmasi; `plan`/mode baca-saja menolak edit di level policy, bukan sekadar di system prompt.

### 3.4 Diff hijau/merah: tampilan, bukan mekanisme

Di opencode, diff adalah **cara menyajikan perubahan yang sudah (atau akan) diterapkan** — model tidak "mengirim diff" sebagai jawaban. Alurnya: tool `edit`/`write` menulis file → TUI menampilkan diff per hunk (baris hapus merah, baris tambah hijau) → user bisa meninjau / undo. **Diff tidak pernah menjadi pengganti penulisan file.**

---

## 4. Bedah bug "ubah jadi bahasa Indonesia"

### 4.1 Yang terjadi di LuminaCode v2.8

Prompt user: *"ubah jadi bahasa Indonesia"* (konteks: file Python berkomentar Cina).

Yang dilakukan v2.8: mengambil **blok kode terbesar** dari jawaban AI lalu **menempelkannya di posisi kursor / atas file**. Hasil: terjemahan menumpuk di atas, isi Cina di bawah tetap ada. File menjadi duplikat isi yang rusak.

### 4.2 Kenapa pendekatan "blok kode terbesar ditempel" PASTI gagal untuk kasus ini

1. **Tidak ada identitas target.** Blok kode di chat tidak menyatakan file mana yang diubah, apalagi baris mana. Tempel di kursor = tebak posisi — selalu salah untuk edit yang menyentuh seluruh file.
2. **Tidak ada semantik hapus.** Menempel hanya bisa MENAMBAH teks. Menerjemahkan seluruh file adalah operasi **ganti seluruh isi** — teks lama harus hilang. Operasi tambah tidak bisa mengekspresikan "hapus yang lama".
3. **Model tidak diberi format edit.** Tanpa format edit yang ditetapkan, model bebas menjawab dengan blok kode biasa + penjelasan — dan app menebak-nebak maksudnya. Tebakan app ("blok terbesar = isi file baru") salah untuk jawaban yang berisi beberapa potongan (fungsi A, fungsi B, instruksi "ganti di main()").
4. **Tidak ada baca-dulu.** v2.8 menerapkan blok tanpa memastikan model sudah membaca isi file yang sebenarnya. Model menebak isi dari konteks parsial → potongan `search` (kalau pun ada) tidak cocok persis → edit gagal diam-diam atau salah sasaran.
5. **Tidak ada verifikasi.** Sesudah tempel, tidak ada yang memeriksa: apakah Cina masih ada? (`grep` Cina → masih 10 baris.) Agent opencode selalu memverifikasi (baca ulang / `git diff` / jalankan ulang).

### 4.3 Format edit yang benar untuk kasus ini

Kasus "terjemahkan SELURUH file" menyentuh **100% isi file** → operasi yang benar adalah **tulis ulang seluruh file** (`write` di opencode), bukan patch per potongan.

**Urutan yang benar (wajib):**

```
1. [READ: pro_trials.py]            → baca SELURUH file (bukan sebagian)
2. Model menyusun SELURUH isi baru   → setiap komentar/docstring/string
                                       Cina diganti Indonesia; kode TIDAK
                                       diubah (nama fungsi, logika, string
                                       format %s tetap)
3. [REWRITE: pro_trials.py] + isi lengkap baru
4. App: tulis file (atomic: tulis ke temp lalu ganti),
   snapshot dulu untuk Urungkan
5. App (atau model via [RUN: ...]): verifikasi —
   grep karakter Cina di file → harus 0 (kecuali yang memang
   harus dipertahankan, mis. data literal); bila masih ada,
   model memperbaiki dan mengirim REWRITE lagi (maks 2x)
6. Tampilkan diff hijau/merah + bar "AI mengubah pro_trials.py — Urungkan"
7. Jawaban final: ringkasan singkat ("menerjemahkan 10 komentar/docstring,
   kode tidak diubah"), TANPA dump seluruh isi file ke chat
```

**Contoh konkret blok REWRITE untuk kasus ini** (format yang harus dipakai system prompt LuminaCode):

```
[REWRITE: pro_trials.py]
```python
# -*- coding: utf-8 -*-
"""Perkakas pengaktif trial Pro

Penggunaan:
    python pro_trials.py          # pemeriksaan lingkungan + pemindaian + buka kasir
    python pro_trials.py --scan   # hanya pemindaian, tanpa membuka kasir
"""

import argparse
import os


def months_label(m):
    """Ubah jumlah bulan menjadi label, mis. 3 bulan / 1 tahun 2 bulan."""
    if m <= 0:
        return "?"
    if abs(m - round(m)) < 0.01:
        n = int(round(m))
        if n % 12 == 0 and n >= 12:
            return f"{n // 12} tahun"
        return f"{n} bulan"
    return f"{m:.1f}".replace(".", ",") + " bulan"


def print_trials(trials):
    """Cetak daftar trial."""
    if not trials:
        print("    Tidak ada uji coba gratis yang ditemukan.")
        return
    print("\n[2/3] Uji coba gratis (durasi terpendek dulu):")
    print("    %-3s %-32s %-16s %s" % ("No.", "SKU", "Durasi", "Deskripsi"))
    for i, t in enumerate(trials, 1):
        print("    %-3d %-32s %-16s %s"
              % (i, t["product"], t["offerId"], months_label(t["months"])))


def main():
    """Titik masuk utama: uraikan argumen lalu jalankan pemindaian."""
    ap = argparse.ArgumentParser(description="Pemeriksaan lingkungan dan pemindaian trial gratis")
    ap.add_argument("--scan", action="store_true", help="hanya pemindaian, tanpa membuka kasir")
    args = ap.parse_args()
    print("Mulai memindai...")
    print_trials([])


if __name__ == "__main__":
    main()
```
```

**Aturan yang mengikat untuk REWRITE:**

- Isi blok HARUS lengkap dari baris pertama sampai terakhir — bukan cuplikan.
- App mengganti SELURUH isi file dengan isi blok (bukan menempel).
- Kalau blok tidak lengkap (model memotong dengan komentar seperti `# ... sisa sama ...`), app MENOLAK dan meminta model mengirim ulang yang lengkap — jangan pernah menebak sisa isi.
- Untuk perubahan LOKAL (satu fungsi, satu baris), pakai format EDIT (search/replace) — JANGAN rewrite seluruh file:

```
[EDIT: pro_trials.py]
```search
    if not trials:
        print("    没有找到免费试用。")
        return
```
```replace
    if not trials:
        print("    Tidak ada uji coba gratis yang ditemukan.")
        return
```
```

Aturan EDIT: blok `search` harus **persis sama** dengan isi file (termasuk spasi/indentasi) dan hanya muncul **SATU kali**; kalau tidak ditemukan persis → gagal dengan alasan jelas → model membaca ulang file dan mencoba lagi, JANGAN menempel. `replaceAll` hanya bila user eksplisit minta ganti semua kemunculan.

### 4.4 Catatan: v2.8.1 sudah bergerak ke arah ini

Pemeriksaan kode repo (2026-12-05) menunjukkan agen v2.8.1 SUDAH menambahkan parser `[EDIT: …]` / `[REWRITE: …]`, menghapus total jalur tempel-di-kursor, dan melarang instruksi manual di system prompt (`buildAgentSystemPrompt`, `main.js` ~l.3028–3100, ~l.3395–3420). Spesifikasi ini **menguatkan dan mengunci** arah itu — jangan sampai ada jalan pintas "tempel blok terbesar" yang hidup kembali di jalur mana pun (termasuk fallback).

---

## 5. Lima perilaku opencode terpenting yang harus ditiru (urut prioritas)

### Prioritas 1 — Edit adalah operasi file, bukan tempelan teks chat
Tidak ada jalur kode yang menyisipkan blok kode jawaban AI ke dalam file. Hanya ada: EDIT (search/replace persis) dan REWRITE (ganti seluruh isi). Blok kode biasa di jawaban final TIDAK PERNAH diterapkan ke file. Ini memperbaiki bug user secara langsung.

### Prioritas 2 — Baca seluruh file dulu sebelum rewrite; patch presisi untuk perubahan lokal
Aturan pemilihan: perubahan menyentuh >~50% isi / "ubah semua X" / "terjemahkan seluruh file" → READ seluruh file → REWRITE lengkap. Perubahan lokal → EDIT dengan `search` persis (satu kemunculan). Model dilarang mengedit file yang belum dibacanya. Ini mencegah potongan search yang tidak cocok dan terjemahan setengah-setengah.

### Prioritas 3 — Loop baca → edit → verifikasi, dengan perbaikan sendiri
Sesudah edit, agent memverifikasi hasilnya (baca ulang bagian yang diubah; atau `[RUN: …]` seperti `git diff --stat` / grep pola lama → harus 0). Kalau verifikasi gagal, agent memperbaiki format/isinya dan mencoba lagi (maks 2–3x), JANGAN menyuruh user memperbaiki manual dan JANGAN diam. Setiap ronde verifikasi dicatat di Output.

### Prioritas 4 — Diff hijau/merah sesudah tulis + Urungkan yang bisa diandalkan
Sesudah file ditulis: tampilkan diff (tambah = hijau, hapus = merah di gutter + hover isi yang dihapus) + bar "AI mengubah <file> — Urungkan / Lihat diff". Snapshot isi sebelum edit diambil DULU (File History) sehingga Urungkan mengembalikan isi persis. Auto-apply ON = tulis langsung + tampilkan diff; Auto-apply OFF = tampilkan diff dulu sebagai preview + Accept/Reject per blok. Diff adalah LAPORAN, bukan pengganti penulisan.

### Prioritas 5 — Izin per aksi dan per file; larang instruksi manual di system prompt
- READ bebas (di dalam project). EDIT/REWRITE: auto bila Auto-apply ON, kalau tidak minta Accept/Reject. RUN: perintah baca-saja auto (bila toggle aktif), sisanya Izinkan/Tolak, perintah berbahaya selalu konfirmasi + merah.
- System prompt harus memuat larangan eksplisit: "DILARANG menjawab dengan instruksi manual seperti 'ganti X di main()' … Kalau user minta ubah kode, kamu HARUS mengirim perubahanmu dalam format [EDIT:]/[REWRITE:]". (v2.8.1 sudah memuat ini — pertahankan.)
- Jawaban final = ringkasan perubahan, bukan dump kode. Jangan kirim ulang seluruh isi file ke chat sesudah rewrite.

---

## 6. Hemat token / konteks (jawaban atas pertanyaan user)

Pertanyaan user: *"Saat nge-prompt di folder/file tertentu, apakah agent mengirim FULL source code ke model? Takut boros token."*

### 6.1 Bagaimana opencode membangun konteks

**Tidak pernah mengirim satu file utuh secara otomatis.** opencode tidak punya konsep "file aktif yang otomatis terkirim". Model hanya mendapat isi file lewat **hasil tool** — dan tool itu punya batas keras:

- `read`: maks **2.000 baris / 50 KiB per halaman**, dengan `offset`/`limit` — model membaca per chunk, halaman demi halaman. File 500 KB tidak pernah terkirim sekaligus; model harus meminta halaman 2, 3, dst. secara eksplisit.
- `grep`/`glob`: mengembalikan **yang relevan saja** (path + nomor baris + preview, maks 100 hasil) — model mencari dulu, baru membaca. Ini alat anti-boros utamanya.
- **Tidak ada pengiriman folder utuh.** Struktur folder hanya diketahui lewat `read` direktori (listing non-rekursif, satu level) atau `glob`. Model tidak pernah menerima dump isi semua file di folder.
- **Ringkasan/compaction untuk percakapan panjang** (otomatis, default ON): saat mendekati batas konteks, opencode (a) **memangkas output tool lama** — hanya 40.000 token terakhir output tool yang dipertahankan, sisanya dibuang; (b) **meringkas** percakapan lama lewat satu panggilan LLM khusus (maks 4.096 token output) dengan template terstruktur (Goal, Constraints, Progress, Key Decisions, Next Steps, Critical Context, Relevant Files); (c) menyimpan **~15.000 token percakapan terbaru verbatim** di samping ringkasan. Pemicu: estimasi token (heuristik **chars/4**) melewati `context_window − buffer`, buffer default **15% (min 16k token)**. Compaction latar (background) menulis ringkasan lebih awal supaya tidak menunggu.
- **Prompt caching:** prefix yang sama di setiap request (system prompt, definisi tool, memory project) di-cache oleh provider — token cache-read jauh lebih murah daripada memproses ulang (di Anthropic ~5–7% harga input biasa). Cache pecah bila: ganti model, tambah server MCP, jeda terlalu lama, atau compaction berjalan (sebagian cache harus dibangun ulang). **Catatan: caching mengurangi BIAYA dan LATENSI, bukan ukuran jendela konteks** — 15k token system prompt tetap memakan 15k token ruang konteks di setiap request.

**Claude Code (dari dokumentasi publik) — pola yang sama, lebih berlapis:**
- **Reaktif, bukan proaktif:** `grep`/`glob` dulu untuk menemukan lokasi → `read` hanya yang relevan. Tidak ada injeksi file otomatis.
- **Subagent isolation:** investigasi berat dijalankan di subagent dengan jendela konteks sendiri (±200k token); yang kembali ke konteks utama hanya **ringkasan** (~400 token). Ini cara paling efektif memangkas konteks.
- **Compaction 4 lapis:** Snip (buang pesan lama utuh) → Microcompact (ganti hasil tool lama dengan `[Old tool result content cleared]`, struktur panggilan dipertahankan) → Context Collapse (ringkas segmen lama via LLM, mulai 90%) → Autocompact (ringkas seluruh percakapan, terakhir).
- **Perintah visibilitas:** `/context` (grid apa yang memenuhi jendela + saran optimasi) dan `/usage` (biaya sesi) — user bisa MELIHAT ke mana token pergi. `CLAUDE.md` dijaga <200 baris karena ia pajak tetap setiap request. Jeda antar tugas: `/clear` (mulai sesi baru) lebih murah daripada membawa seluruh riwayat.

### 6.2 Penilaian jujur: LuminaCode v2.7/v2.8 saat ini

Angka-angka ini **diverifikasi dari source** (`src/main.js`): `AGENT_TREE_MAX_ENTRIES = 200` (l.2957), `AGENT_TREE_MAX_DEPTH = 4` (l.2958), `AGENT_READ_MAX_FILES_PER_ROUND = 5` (l.2959), `AGENT_MAX_ROUNDS = 5` (l.2960), `AGENT_READ_MAX_BYTES = 100000` (l.2961), `AGENT_TOTAL_READ_BUDGET = 200000` (l.2962), history `chatHistory` maks 20 pesan (l.2916–2919) tapi yang dikirim `slice(-10)` (l.3658), output RUN dipotong 20 KB (l.3257, l.3302), lampiran file ditolak bila >100 KB (l.3983), `@path` dipotong 50.000 karakter.

**Perkiraan token memakai heuristik opencode sendiri (chars ÷ 4):**

| Komponen (per prompt user) | Ukuran | Perkiraan token |
|---|---|---|
| System prompt agent (termasuk aturan READ/RUN/MCP) | ~9–10 KB | ~2.500 |
| Struktur folder (maks 200 entri, kedalaman 4) | ~4–6 KB | ~1.000–1.500 |
| **File aktif — DIKIRIM UTUH, TANPA POTONG** (`editor.getModel().getValue()`, l.~3636) | file 10 KB → ~2.500; file 100 KB → **~25.000**; file 200 KB → **~50.000** | **paling boros #1** |
| Riwayat (10 pesan terakhir; tiap pesan user lama bisa berisi salinan utuh file aktif + tiap jawaban AI bisa berisi blok kode besar) | 15–60 KB | ~4.000–15.000 (dan isinya sering **duplikat file yang sama berkali-kali**) |
| Agent loop READ (maks 200 KB total per pesan, 100 KB/file) | s.d. 200 KB | s.d. **~50.000** |
| **Total realistis** (file 10 KB, 1–2 READ) | | **~10.000–30.000 token / prompt** |
| **Total kasus terburuk** (file besar + riwayat panjang + 5 ronde READ) | | **~200.000–300.000 token / prompt** |

**Tiga sumber pemborosan terbesar, berurutan:**

1. **File aktif dikirim utuh + tanpa batas + diulang di riwayat.** Ini yang paling boros. Tidak ada `slice`, tidak ada peringatan. File 100 KB = ~25 ribu token SEKALI kirim — dan karena tiap pesan user lama tersimpan di `chatHistory` beserta salinan file-nya, 10 pesan riwayat bisa mengandung **file yang sama 5–10 kali**. Satu file besar yang sama dibayar berulang-ulang di setiap prompt.
2. **Loop agent mengirim ulang seluruh konteks yang terakumulasi di setiap ronde.** Ronde 2 mengirim ulang hasil READ ronde 1 + konteks awal; ronde 5 mengirim ulang semuanya lagi. Tanpa prompt caching (9router adalah proxy OpenAI-compatible lokal — dukungan caching-nya **tidak diketahui / tidak diandalkan**), biaya ronde bersifat kumulatif, bukan inkremental. 200 KB budget READ bisa berubah menjadi ~500 KB token-terkirim kumulatif dalam satu prompt.
3. **Tidak ada compaction, tidak ada alat cari.** Riwayat hanya dipotong keras pada 20 pesan (konteks lama hilang mendadak, tanpa ringkasan). Dan karena tidak ada tool `grep`/`glob`, model yang butuh satu baris di file besar hanya bisa meminta READ **seluruh file** (100 KB) — tidak ada cara murah untuk menemukan lokasi dulu.

Yang TIDAK boros: struktur folder 200 entri (~1–1,5k token) itu murah dan memang berguna; system prompt ~2,5k token itu wajar.

### 6.3 Rekomendasi konkret untuk LuminaCode

1. **Batasi file aktif yang dikirim (segera, mudah).** Potong isi file aktif pada mis. **20.000 karakter (~5.000 token)** saat toggle ON, kirim sisanya hanya bila model meminta lewat `[READ: …]` per chunk. Kalau terpotong, beri tahu model DAN user secara eksplisit: `"[file dipotong: menampilkan 20.000 karakter pertama dari 132.000 — minta bagian lain lewat READ]"`. Jangan pernah mengirim file >50 KB utuh tanpa sepengetahuan user.
2. **Baca file per chunk (offset/limit) + tool grep/cari.** Tambah `[READ: file.py offset=120 limit=80]` dan `[GREP: pola di folder/file]` (+ `[GLOB: **/*.py]`). Ini SATU-SATUNYA cara model bisa bekerja di file besar tanpa menelan seluruh isinya. Prioritas: GREP dulu (murah), READ chunk yang relevan, REWRITE/EDIT hanya bagian itu.
3. **Kirim ringkasan struktur dulu, isi belakangan.** Sudah benar (tree dulu). Pertahankan — dan JANGAN menambahkan "isi semua file" sebagai konteks default dalam kondisi apa pun.
4. **Jangan kirim ulang file yang sama di riwayat.** Saat membangun `apiMessages`, ganti isi file aktif pada pesan-pesan LAMA dengan penanda singkat (`"[isi file pro_trials.py — lihat pesan terbaru]"`) — hanya pesan terbaru yang membawa isi penuh. Ini memangkas duplikasi terbesar dengan satu perubahan kecil.
5. **Compaction ringan (tanpa LLM dulu).** Bila riwayat melewati ambang (mis. estimasi >60.000 token): buang hasil READ/RUN lama (ganti dengan `"[hasil baca file X — sudah diterapkan/diringkas]"`), pertahankan 4–6 pesan terakhir verbatim. Ringkasan via LLM (seperti opencode) bisa menyusul bila 9router mendukung — jangan membangunnya sebelum ada kebutuhan nyata.
6. **Mode Hemat Token (toggle di Settings → AI Agent, default OFF).** Saat ON: file aktif TIDAK dikirim otomatis (model harus `[READ:]` dulu); tree dipersingkat (maks 100 entri, kedalaman 3); READ dibatasi 20 KB/file dan total 50 KB/pesan; riwayat yang dikirim maks 4 pesan. Untuk pertanyaan singkat dan file besar, ini memangkas token per prompt hingga ~70–80%.
7. **Tampilkan pemakaian token (transparansi ala `/context` Claude Code).** Satu baris kecil di panel AI: `"Konteks terkirim: ~12.400 token (file aktif 2.500 · tree 1.200 · riwayat 6.700 · READ 2.000)"`. Estimasi chars÷4 sudah cukup — user yang takut boros butuh MELIHAT angkanya, bukan menebak. Ini juga yang membuat toggle-togle di atas bisa dievaluasi.

### 6.4 Klarifikasi: Hermes itu MODEL, bukan agent harness

**Hermes = keluarga MODEL open-weight dari Nous Research** (Hermes 3 di atas Llama 3.1; Hermes 4 di atas Llama 3.1/Qwen3; Hermes 4.3 di atas Seed-OSS-36B; ukuran 3B–405B; format ChatML + `<tool_call>` untuk function calling). Model adalah "otak" — ia menerima teks dan mengembalikan teks/tool-call.

**Hemat/boros token ditentukan oleh HARNESS-nya** — opencode, Claude Code, Codex, LuminaCode, dan sejenisnya — yaitu kode yang memutuskan: file apa yang dibaca, seberapa banyak yang dikirim, kapan meringkas, dan kapan meminta tool. Model yang sama (mis. Hermes 4 70B) bisa boros di harness yang mengirim file utuh berkali-kali, dan hemat di harness yang memakai grep + chunk + compaction. Sebaliknya, model yang bagus dalam tool-calling (Hermes memang dilatih khusus untuk itu) **secara tidak langsung** menghemat token karena butuh ronde percobaan lebih sedikit — tapi itu efek kedua, bukan penentu utama.

Catatan nama yang membingungkan: Nous Research juga merilis **"Hermes Agent"** (awal 2026) — sebuah framework agent open-source. Itu produk BERBEDA dari keluarga model Hermes, walau namanya sama. Jadi kalau user berkata "kaya Hermes gitu", yang perlu dipastikan: yang dimaksud **model Hermes** (otak) atau **Hermes Agent** (harness)? Untuk LuminaCode, yang relevan ditiru adalah perilaku **harness** (opencode/Codex/agy-cli) — model apa pun yang dipakai di belakangnya (termasuk Hermes bila 9router menyediakannya) akan mengikuti aturan harness itu.

---

## 7. Tambahan untuk system prompt LuminaCode (contoh blok yang harus ada)

Ini contoh teks yang sudah sejalan dengan `buildAgentSystemPrompt` v2.8.1 — dipertahankan + ditambah penekanan anti-tempel dan aturan pemilihan EDIT vs REWRITE:

```
Kamu adalah agent coding, bukan penjawab biasa. Kamu MENGUBAH file, user tidak.

ATURAN EDIT (wajib):
1. Sebelum mengedit file apa pun, baca dulu file itu lewat [READ: path].
   Jangan menebak isinya.
2. Perubahan LOKAL (satu fungsi / beberapa baris) → format [EDIT: file]
   dengan blok search (PERSIS seperti di file, satu kemunculan) dan replace.
3. Perubahan MENYELURUH ("ubah semua …", "terjemahkan seluruh file",
   "rapikan seluruh file") → baca SELURUH file, lalu kirim SELURUH isi
   baru lewat [REWRITE: file]. Isi blok harus LENGKAP dari baris pertama
   sampai terakhir. JANGAN PERNAH menempel blok baru di atas isi lama.
4. DILARANG menjawab dengan instruksi manual ("ganti X di main()",
   "ubah baris 12 jadi …") dan DILARANG menyuruh user menyalin kode.
   Kalau editmu gagal diterapkan, perbaiki formatnya dan kirim ulang.
5. Sesudah edit, verifikasi: baca ulang bagian yang diubah, atau jalankan
   perintah pemeriksaan ([RUN: …]). Laporkan hasilnya dengan singkat.
6. Jawaban final = ringkasan perubahan. Jangan kirim ulang seluruh isi
   file ke chat.

HEMAT KONTEKS:
- Jangan minta READ file utuh bila hanya butuh satu bagian — minta
  [READ: file offset=… limit=…] atau [GREP: pola] dulu.
- Jangan meminta file yang sama dua kali.
```

---

## 8. Checklist penerimaan untuk agen v2.8.1 (definisi "selesai")

- [ ] Prompt "ubah semua bahasa Cina di file ini jadi bahasa Indonesia" pada file tes di atas → file berubah SELURUHNYA (grep karakter Cina = 0), tanpa duplikasi, tanpa penempelan di atas.
- [ ] Perubahan lokal (satu fungsi) → hanya fungsi itu yang berubah, sisa file identik (bandingkan `git diff` / diff baris).
- [ ] Jawaban AI tidak pernah berisi instruksi manual ("ganti di main()…") saat Auto-apply ON.
- [ ] Diff hijau/merah tampil + Urungkan mengembalikan isi persis (tes jsdom + tes manual di Windows).
- [ ] Edit gagal (search tidak cocok) → model mencoba lagi dengan format benar, BUKAN diam dan BUKAN menempel.
- [ ] File >100 KB: file aktif terpotong dengan pemberitahuan (bukan dikirim utuh diam-diam) — bila rekomendasi §6.3 no.1 diimplementasikan.
- [ ] Bar pemakaian token tampil di panel AI (bila rekomendasi §6.3 no.7 diimplementasikan).

---

## Sumber

- opencode.ai/docs (Intro, Tools, Permissions, Compaction) — dibaca 2026-12-05.
- `opencode --help` dan log `~/.local/share/opencode/log/opencode.log` (opencode 1.19.6, VM ini).
- Claude Code context management — code.claude.com/docs (via riset komunitas: markalston.net, ssdnodes.com, zyte.com).
- Nous Hermes — NousResearch (Hugging Face), fast.io, safeguard.sh, hivebook.wiki.
- Kode LuminaCode: `~/workspace/luminacode2/src/main.js` (konstanta AGENT_*, `buildAgentSystemPrompt`, `sendAi`, `trimChatHistory`, `attachFileByPath`).
