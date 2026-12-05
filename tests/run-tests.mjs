#!/usr/bin/env node
/* Tes jsdom untuk LuminaCode v2.6 — bukti otomatis untuk bug yang diperbaiki:
   1) Markdown jawaban AI ke-render (marked asli) — tidak pernah mentah.
   2) Fallback Markdown bawaan bekerja saat marked tidak tersedia.
   3) Tutup tab terakhir mengosongkan editor + Outline + breadcrumbs + status bar.
   4) Ctrl+W menutup tab aktif (dan mengosongkan editor kalau itu tab terakhir).
   5) Ctrl+L membuka panel AI Chat.
   6) Model picker: setModel() mengubah label tombol, chip header, status bar.
   7) computeLineDiff (dipakai fallback diff Apply AI).
   8) Empty state ala Antigravity + sapaan AI ada di DOM.
   9) Conversations tersimpan ke localStorage.
   10) Lampiran chat (chip) tampil.
   11) Quick Open tanpa folder menampilkan petunjuk jujur.
   Jalan: node run-tests.mjs  (butuh jsdom di tests/node_modules)
*/
import pkg from 'jsdom';
const { JSDOM } = pkg;
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');

// jsdom default: subresource (CSS/CDN) TIDAK dimuat — marked.js vendor
// di-eval manual di bawah (seperti yang di-load eager di app).

const html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
const dom = new JSDOM(html, {
  url: 'http://localhost/',
  runScripts: 'outside-only',
  pretendToBeVisual: true,
});
const { window } = dom;
const { document } = window;

// --- Mock Tauri ---
let termIdSeq = 0;
const invokeCalls = [];   // v2.6.1: urutan command yang dipanggil (untuk tes)
const listenCalls = [];    // v2.6.1: event yang di-listen (untuk tes terminal)
let aiChatScript = [];   // v2.7: jawaban AI yang di-script per tes (ai_chat)
let lastAiChatMessages = null; // v2.7: pesan terakhir yang dikirim ke ai_chat
let failTermStart = false; // v2.7: kalau true, term_start melempar (tes regresi)
let discordCalls = []; // v2.7.1: argumen discord_rpc_update per pemanggilan
window.__TAURI__ = {
  core: {
    invoke: async (cmd, args) => {
      invokeCalls.push(cmd);
      if (cmd === 'term_start') { if (failTermStart) throw new Error('PTY gagal start (tes)'); return ++termIdSeq; }
      if (cmd === 'term_kill' || cmd === 'term_write' || cmd === 'term_resize') return 'ok';
      if (cmd === 'term_poll') return 'PS C:\\test> '; // replay buffer (v2.6.1)
      if (cmd === 'live_preview_start') return 8123;
      if (cmd === 'live_preview_stop' || cmd === 'live_preview_status') return cmd === 'live_preview_status' ? { running: false, port: null } : 'ok';
      if (cmd === 'win_minimize' || cmd === 'win_close') return undefined;
      if (cmd === 'win_maximize_toggle') return true;
      if (cmd === 'win_is_maximized') return false;
      if (cmd === 'ai_chat') {
        lastAiChatMessages = args && args.messages ? args.messages : null;
        const r = aiChatScript.shift();
        if (r === undefined) throw new Error('ai_chat dipanggil tanpa script (tes)');
        return r;
      }
      if (cmd === 'read_text_file') return 'class ReconScanner:\n    pass\n';
      if (cmd === 'write_text_file') return undefined;
      if (cmd === 'pick_save') return null;
      // v2.7.1: klasifikasi path untuk drag & drop OS + Discord RPC.
      if (cmd === 'stat_path') {
        const sp = (args && args.path) || '';
        if (sp === '/tmp/dropfolder') return { is_dir: true, is_file: false };
        return { is_dir: false, is_file: true };
      }
      if (cmd === 'discord_rpc_update') { discordCalls.push(args || {}); return undefined; }
      if (cmd === 'git_info') return { branch: 'main', changed: [], ahead: 0, behind: 0, git_available: true, branches: ['main'] };
      if (cmd === 'list_dir') {
        const p = (args && args.path) || '';
        if (p === '/tmp/dropfolder') return [
          { name: 'README.md', path: '/tmp/dropfolder/README.md', is_dir: false },
          { name: 'src', path: '/tmp/dropfolder/src', is_dir: true },
        ];
        if (p === '/tmp/dropfolder/src') return [
          { name: 'app.py', path: '/tmp/dropfolder/src/app.py', is_dir: false },
        ];
        if (p === '/tmp/test') return [
          { name: 'README.md', path: '/tmp/test/README.md', is_dir: false },
          { name: 'src', path: '/tmp/test/src', is_dir: true },
          { name: '.git', path: '/tmp/test/.git', is_dir: true },
        ];
        if (p === '/tmp/test/src') return [
          { name: 'main.py', path: '/tmp/test/src/main.py', is_dir: false },
        ];
        return [];
      }
      throw new Error('invoke tak dikenal di tes: ' + cmd);
    },
  },
  event: { listen: async (ev) => { listenCalls.push(ev); return () => {}; } },
  window: {
    getCurrentWindow: () => ({
      minimize: async () => {}, maximize: async () => {}, unmaximize: async () => {},
      isMaximized: async () => false, close: async () => {},
    }),
  },
};
window.alert = () => {};
window.confirm = () => true;
window.prompt = () => null;

// --- Monaco tiruan ---
function makeFakeModel(initial) {
  let value = initial || '';
  return {
    getValue: () => value,
    setValue: (v) => { value = v; },
    getLineCount: () => value.split('\n').length,
    getOffsetAt: (pos) => value.split('\n').slice(0, pos.lineNumber - 1).join('\n').length + (pos.column - 1),
    uri: { toString: () => 'file:///tmp/test.py' },
  };
}
const fakeModel = makeFakeModel('');
const fakeEditor = {
  getModel: () => fakeModel,
  getPosition: () => ({ lineNumber: 1, column: 1 }),
  setPosition: () => {}, revealLineInCenter: () => {}, focus: () => {},
  getAction: () => null, addCommand: () => {}, trigger: () => {}, updateOptions: () => {},
  onDidChangeModelContent: () => ({ dispose: () => {} }),
  onDidChangeCursorPosition: () => ({ dispose: () => {} }),
  executeEdits: () => {},
};
const fakeMonaco = {
  editor: {
    setModelLanguage: () => {}, getModelMarkers: () => [],
    MarkerSeverity: { Error: 8, Warning: 4 },
    createModel: (v) => makeFakeModel(v),
    createDiffEditor: () => ({ setModel: () => {}, getModel: () => null }),
    defineTheme: () => {}, setTheme: () => {},
  },
  languages: { CompletionItemKind: { Snippet: 1, Function: 2 }, CompletionItemInsertTextRule: { InsertAsSnippet: 4 }, registerCompletionItemProvider: () => ({ dispose: () => {} }), registerSignatureHelpProvider: () => ({ dispose: () => {} }) },
  KeyMod: { CtrlCmd: 2048, Shift: 1024, Alt: 512 },
  KeyCode: { KeyS: 49, KeyW: 54, KeyL: 46, KeyD: 32, KeyF: 36, KeyH: 39, KeyA: 31 },
  Range: class {},
};

// marked.js ASLI (vendor) dulu, baru main.js — seperti di app.
window.eval(fs.readFileSync(path.join(SRC, 'vendor', 'marked.min.js'), 'utf8'));
window.eval(fs.readFileSync(path.join(SRC, 'main.js'), 'utf8'));
const T = window.__lcTest;
assert.ok(T, '__lcTest hook ada');
T.setMonacoMock(fakeEditor, fakeMonaco);

const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));
let passed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { console.error('  FAIL ' + name + '\n      ' + e.message); process.exitCode = 1; }
}

console.log('LuminaCode v2.7.1 — tes jsdom');

// 1) Markdown jawaban AI ke-render dengan marked asli
await test('Markdown AI: **tebal** dan `kode` ke-render (marked asli)', async () => {
  const out = await T.renderAiMarkdown('Pakai **VulnHunter** dengan `--target` ya.');
  assert.ok(out.includes('<strong>VulnHunter</strong>'), 'bold hilang: ' + out);
  assert.ok(out.includes('<code>--target</code>'), 'code hilang: ' + out);
  assert.ok(!out.includes('**VulnHunter**'), 'markdown mentah masih tampil');
});

// 2) Fallback Markdown bawaan (tanpa marked) tetap me-render
await test('Fallback Markdown: tebal/kode/list/heading ke-render tanpa marked', async () => {
  const out = T.fallbackMarkdown('**tebal** dan `kode`\n\n- satu\n- dua\n\n# Judul');
  assert.ok(out.includes('<strong>tebal</strong>'), out);
  assert.ok(out.includes('<code>kode</code>'), out);
  assert.ok(out.includes('<li>satu</li>') && out.includes('<li>dua</li>'), out);
  assert.ok(out.includes('<h1>Judul</h1>'), out);
});

// 3) renderAiMarkdown pakai fallback saat marked dihapus
await test('Markdown AI: tetap ke-render saat window.marked dihapus (fallback)', async () => {
  delete window.marked;
  const out = await T.renderAiMarkdown('**VulnHunter** dan `--target`');
  assert.ok(out.includes('<strong>VulnHunter</strong>'), 'fallback gagal: ' + out);
  assert.ok(out.includes('<code>--target</code>'), 'fallback gagal: ' + out);
  // pulihkan marked untuk tes berikutnya
  window.eval(fs.readFileSync(path.join(SRC, 'vendor', 'marked.min.js'), 'utf8'));
});

// 4) Tutup tab terakhir -> editor kosong, outline/breadcrumb/statusbar reset
await test('Tutup tab terakhir: editor kosong + Welcome tampil', async () => {
  const tab = T.openTestTab('recon.py', 'class ReconScanner:\n    pass\n');
  assert.strictEqual(fakeModel.getValue(), 'class ReconScanner:\n    pass\n');
  await T.closeTab(tab.id);
  await tick();
  assert.strictEqual(T.tabs.length, 0, 'tab masih ada');
  assert.strictEqual(fakeModel.getValue(), '', 'model Monaco masih berisi kode file yang ditutup!');
  assert.strictEqual(document.getElementById('editor-empty').style.display, 'flex', 'empty state tidak tampil');
  assert.strictEqual(document.getElementById('crumbs').textContent, 'Welcome');
  assert.ok(document.getElementById('outline-list').textContent.includes('Buka file dulu'), 'Outline masih menampilkan simbol file lama');
  assert.strictEqual(document.getElementById('st-words').textContent, '', 'status bar kata tidak di-reset');
  assert.strictEqual(document.getElementById('st-lang').textContent, '', 'status bar bahasa tidak di-reset');
});

// 5) Ctrl+W menutup tab aktif; kalau tab terakhir -> editor kosong
await test('Ctrl+W menutup tab aktif (tab terakhir -> editor kosong)', async () => {
  T.openTestTab('a.py', 'print(1)\n');
  T.openTestTab('b.py', 'print(2)\n');
  assert.strictEqual(T.tabs.length, 2);
  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'w', ctrlKey: true, bubbles: true }));
  await tick();
  assert.strictEqual(T.tabs.length, 1, 'Ctrl+W tidak menutup tab');
  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'w', ctrlKey: true, bubbles: true }));
  await tick();
  assert.strictEqual(T.tabs.length, 0, 'Ctrl+W kedua tidak menutup tab terakhir');
  assert.strictEqual(fakeModel.getValue(), '', 'editor masih berisi kode setelah Ctrl+W tab terakhir');
});

// 6) Ctrl+L membuka panel AI
await test('Ctrl+L membuka panel AI Chat', async () => {
  document.getElementById('secondary-sidebar').classList.add('hidden');
  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'l', ctrlKey: true, bubbles: true }));
  await tick();
  assert.ok(!document.getElementById('secondary-sidebar').classList.contains('hidden'), 'panel AI tetap tersembunyi');
});

// 7) Model picker: setModel mengubah 3 tempat sekaligus
await test('Model picker: setModel mengubah tombol, chip header, status bar', async () => {
  T.setModel('cx/gpt-6.2-sol');
  assert.strictEqual(document.getElementById('ai-model-btn-label').textContent, 'GPT 6.2 Sol');
  assert.strictEqual(document.getElementById('ai-model-chip').textContent, 'GPT 6.2 Sol');
  assert.strictEqual(document.getElementById('st-model').textContent, 'Model: GPT 6.2 Sol');
  const saved = JSON.parse(window.localStorage.getItem('luminacode.settings.v1'));
  assert.strictEqual(saved.model, 'cx/gpt-6.2-sol');
});

// 8) computeLineDiff
await test('computeLineDiff: baris -/+ terdeteksi', async () => {
  const d = T.computeLineDiff('a\nb\nc', 'a\nx\nc');
  assert.ok(d.some((r) => r.type === '-' && r.text === 'b'), JSON.stringify(d));
  assert.ok(d.some((r) => r.type === '+' && r.text === 'x'), JSON.stringify(d));
  assert.ok(d.some((r) => r.type === ' ' && r.text === 'a'), JSON.stringify(d));
});

// 9) Empty state ala Antigravity + sapaan AI
await test('Empty state: logo + "Code with Agent" + Ctrl+L; sapaan AI "Good to see you, YOGA"', async () => {
  assert.ok(document.getElementById('empty-logo').innerHTML.includes('<svg'), 'logo empty state hilang');
  const cta = document.getElementById('empty-agent-cta');
  assert.ok(cta.textContent.includes('Code with Agent'), cta.textContent);
  assert.ok(cta.textContent.includes('Ctrl + L'), cta.textContent);
  assert.ok(document.querySelector('.ai-greet-title').textContent.includes('Good to see you, YOGA'));
  assert.ok(document.getElementById('app-logo').innerHTML.includes('<svg'), 'logo title bar hilang');
  assert.ok(document.getElementById('ai-logo').innerHTML.includes('<svg'), 'logo panel AI hilang');
});

// 10) Conversations tersimpan
await test('Conversations: chat tersimpan ke localStorage', async () => {
  T.pushChatMessage('user', 'hello world test percakapan');
  T.pushChatMessage('assistant', 'hai juga');
  T.saveCurrentChat();
  const saved = JSON.parse(window.localStorage.getItem('luminacode.chats.v1'));
  assert.ok(Array.isArray(saved) && saved.length >= 1, 'chat tidak tersimpan');
  assert.ok(saved[0].title.includes('hello world test'), 'judul chat salah: ' + saved[0].title);
});

// 11) Lampiran chat tampil sebagai chip
await test('Lampiran chat: chip muncul di atas input', async () => {
  T.addAttachment({ name: 'recon.py', path: '/tmp/recon.py', content: 'x' });
  assert.strictEqual(T.aiAttachments.length, 1);
  assert.ok(document.getElementById('ai-attachments').textContent.includes('recon.py'));
});

// 12) Quick Open tanpa folder: petunjuk jujur
await test('Quick Open tanpa folder: tampil petunjuk (bukan daftar kosong diam-diam)', async () => {
  T.renderQuickOpenList('');
  assert.ok(document.getElementById('quickopen-list').textContent.includes('Buka folder dulu'));
});

// ---------- v2.6.1 hotfix ----------
// xterm tiruan + ResizeObserver tiruan (untuk tes terminal).
class FakeTerminal {
  constructor() { this.written = ''; this.element = document.createElement('div'); }
  open() {}
  focus() {}
  onData() {}
  onResize() {}
  resize() {}
  dispose() {}
  write(d) { this.written += String(d); }
  clear() { this.written = ''; }
}
window.Terminal = FakeTerminal;
window.ResizeObserver = class { constructor() {} observe() {} unobserve() {} disconnect() {} };

// 13) Tabel di fallbackMarkdown
await test('v2.6.1 Tabel Markdown: fallback me-render | Bagian | Fungsi | jadi <table>', async () => {
  const out = T.fallbackMarkdown('| Bagian | Fungsi |\n|---|---|\n| `dns_lookup()` | Ambil record DNS |\n| `run()` | Jalankan paralel |');
  assert.ok(out.includes('<table>'), 'tidak ada <table>: ' + out);
  assert.ok(out.includes('<th>Bagian</th>') && out.includes('<th>Fungsi</th>'), 'header salah: ' + out);
  assert.ok(out.includes('<code>dns_lookup()</code>'), 'isi sel tidak ke-render: ' + out);
  assert.ok(!out.includes('| Bagian |'), 'tabel mentah masih tampil');
});

// 14) Ikon file: width/height 16 eksplisit
await test('v2.6.1 Ikon file: fileIconSvg punya width/height 16 (tidak raksasa)', async () => {
  const svg = T.fileIconSvg('main.py');
  assert.ok(svg.includes('width="16"') && svg.includes('height="16"'), 'atribut ukuran hilang: ' + svg);
  const dir = T.fileIconSvg('src', true);
  assert.ok(dir.includes('width="16"') && dir.includes('height="16"'), 'ikon folder hilang ukuran: ' + dir);
});

// 15) Quick Open: ArrowDown + Enter membuka file terpilih
await test('v2.6.1 Quick Open: ArrowDown + Enter membuka file terpilih (bukan items[0])', async () => {
  T.workspaceFiles.push({ path: '/tmp/aaa.py', name: 'aaa.py' });
  T.workspaceFiles.push({ path: '/tmp/bbb.py', name: 'bbb.py' });
  T.renderQuickOpenList('py');
  const list = document.getElementById('quickopen-list');
  assert.strictEqual(list._sel, 0, 'pilihan awal bukan 0');
  const input = document.getElementById('quickopen-input');
  input.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
  assert.strictEqual(list._sel, 1, 'ArrowDown tidak menggeser pilihan');
  assert.ok(list.children[1].classList.contains('sel'), 'class sel tidak pindah');
  input.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await tick();
  const active = T.tabs.find((x) => x.id === T.activeTabId);
  assert.ok(active && active.path === '/tmp/bbb.py', 'Enter membuka file yang salah: ' + (active && active.path));
  await T.closeTab(T.activeTabId);
  T.workspaceFiles.length = 0; // bersihkan supaya tes lain tidak terpengaruh
});

// 16) Resizer panel AI: elemen ada, lebar di-clamp + tersimpan
await test('v2.6.1 Resizer AI: handle ada, lebar di-clamp 250-600 dan tersimpan', async () => {
  assert.ok(document.getElementById('ai-resizer'), 'elemen #ai-resizer tidak ada di DOM');
  assert.strictEqual(T.applyAiWidth(400), 400);
  assert.strictEqual(document.getElementById('secondary-sidebar').style.width, '400px');
  assert.strictEqual(T.applyAiWidth(100), 250, 'clamp bawah 250 tidak jalan');
  assert.ok(T.applyAiWidth(9999) <= 600, 'clamp atas 600 tidak jalan');
  assert.strictEqual(T.applyAiWidth(320), 320);
  assert.strictEqual(window.localStorage.getItem('luminacode.aiWidth'), '320');
  T.applyAiWidth(300); // kembalikan ke default
});

// 17) Terminal: listener SEBELUM term_start + prompt awal via term_poll
await test('v2.6.1 Terminal: listener terdaftar sebelum term_start; prompt awal via term_poll', async () => {
  ['term-xterm', 'term-xterm-2'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      Object.defineProperty(el, 'clientWidth', { value: 800, configurable: true });
      Object.defineProperty(el, 'clientHeight', { value: 400, configurable: true });
    }
  });
  invokeCalls.length = 0; listenCalls.length = 0;
  const t = await T.createTerminal('powershell');
  assert.ok(t, 'createTerminal gagal');
  assert.ok(listenCalls.includes('term-output'), 'listener term-output tidak terdaftar: ' + listenCalls.join(','));
  assert.ok(invokeCalls.includes('term_start'), 'term_start tidak dipanggil');
  assert.ok(invokeCalls.includes('term_poll'), 'term_poll tidak dipanggil (replay tidak diambil)');
  assert.ok(t.replayed, 'flag replayed tidak di-set');
  assert.ok(t.xterm.written.includes('PS C:\\test>'), 'prompt awal dari replay tidak tertulis ke xterm: ' + JSON.stringify(t.xterm.written));
  await T.killTerminal(t.id);
});

// 18) Live Preview: start buka tab iframe, stop tampil pesan berhenti
await test('v2.6.1 Live Preview: start buka tab iframe; stop tampil pesan berhenti', async () => {
  T.setTestRootFolder('/tmp/test');
  await T.startLivePreview();
  assert.ok(T.livePreview.running, 'live preview tidak jalan');
  assert.strictEqual(T.livePreview.port, 8123);
  const tab = T.tabs.find((x) => x.preview === 'live');
  assert.ok(tab, 'tab Live Preview tidak dibuat');
  assert.ok(document.getElementById('file-preview').innerHTML.includes('<iframe'), 'iframe preview tidak ada');
  assert.ok(document.getElementById('file-preview').innerHTML.includes('127.0.0.1:8123'), 'URL preview salah');
  await T.stopLivePreview();
  assert.ok(!T.livePreview.running, 'live preview masih jalan setelah stop');
  assert.ok(document.getElementById('file-preview').innerHTML.includes('berhenti'), 'pesan berhenti tidak tampil');
  await T.closeTab(tab.id);
  T.setTestRootFolder('');
});

// 19) Window controls: winCmd memanggil command Rust
await test('v2.6.1 Window controls: winCmd memanggil command Rust win_minimize', async () => {
  invokeCalls.length = 0;
  const ok = await T.winCmd('win_minimize');
  assert.ok(ok, 'winCmd gagal');
  assert.ok(invokeCalls.includes('win_minimize'), 'command Rust win_minimize tidak dipanggil: ' + invokeCalls.join(','));
});

// ---------- v2.7 Agent Mode + RUN + regresi terminal ----------

// 20) Struktur folder: tree terkirim, .git di-skip, system prompt berisi protokol READ
await test('v2.7 Agent tree: buildFolderTree berisi README/src/main.py, .git di-skip; system prompt tawarkan READ', async () => {
  T.setTestRootFolder('/tmp/test');
  const tree = await T.buildFolderTree('/tmp/test');
  assert.ok(tree.text.includes('README.md'), 'README hilang: ' + tree.text);
  assert.ok(tree.text.includes('src/'), 'folder src hilang: ' + tree.text);
  assert.ok(tree.text.includes('main.py'), 'main.py hilang: ' + tree.text);
  assert.ok(!tree.text.includes('.git'), '.git ikut terkirim ke AI: ' + tree.text);
  assert.strictEqual(tree.entries, 3, 'jumlah entri salah: ' + tree.entries);
  const sys = T.buildAgentSystemPrompt(tree.text, true);
  assert.ok(sys.includes('[READ:'), 'system prompt tidak menjelaskan [READ:]');
  assert.ok(sys.includes('JANGAN PERNAH meminta user mengirim tangkapan layar'), 'system prompt masih membiarkan jawaban "kirim ls -la"');
  assert.ok(sys.includes('[RUN:'), 'system prompt tidak menjelaskan [RUN:]');
  T.setTestRootFolder('');
});

// 21) Path traversal ditolak
await test('v2.7 Agent path: ../, path absolut, dan drive letter ditolak; path relatif valid lolos', async () => {
  T.setTestRootFolder('/tmp/test');
  assert.strictEqual(T.resolveAgentPath('../evil.py'), null, '../ lolos!');
  assert.strictEqual(T.resolveAgentPath('a/../../evil.py'), null, '.. di tengah lolos!');
  assert.strictEqual(T.resolveAgentPath('/etc/passwd'), null, 'path absolut lolos!');
  assert.strictEqual(T.resolveAgentPath('C:\\Windows\\x.py'), null, 'drive letter lolos!');
  assert.strictEqual(T.resolveAgentPath('src/main.py'), '/tmp/test/src/main.py', 'path relatif valid ditolak');
  T.setTestRootFolder('');
});

// 22) Loop READ end-to-end: "ini folder isinya apa aja?" dijawab dari tree + isi file
await test('v2.7 Agent loop READ: AI minta file, isi file kembali, jawaban final tanpa blok READ', async () => {
  T.setTestRootFolder('/tmp/test');
  document.getElementById('ai-agent-mode').checked = true;
  document.getElementById('ai-include-tree').checked = true;
  T.settings.baseUrl = 'https://9router.test/v1';
  T.settings.model = 'cx/gpt-6-sol';
  document.getElementById('ai-input').value = 'ini folder isinya apa aja?';
  aiChatScript = [
    'Folder ini berisi README dan src. [READ: README.md]',
    'Folder ini berisi README.md (penjelasan project) dan src/main.py (entry point).',
  ];
  invokeCalls.length = 0;
  await T.sendAi();
  await tick(100);
  assert.ok(invokeCalls.includes('read_text_file'), 'read_text_file tidak dipanggil — loop READ tidak jalan');
  assert.ok(lastAiChatMessages && lastAiChatMessages.some((m) => m.content && m.content.includes('ReconScanner')), 'isi file tidak dikirim balik ke AI');
  const last = T.chatHistory[T.chatHistory.length - 1];
  assert.strictEqual(last.role, 'assistant');
  assert.ok(last.content.includes('README.md'), 'jawaban final hilang: ' + last.content);
  assert.ok(!last.content.includes('[READ:'), 'blok [READ:] masih tampil di jawaban final');
  assert.ok(!last.content.includes('ls -la') && !last.content.includes('tangkapan layar'), 'jawaban masih minta ls / screenshot');
  T.setTestRootFolder('');
});

// 23) Toggle Agent Mode OFF mematikan loop
await test('v2.7 Agent OFF: toggle mati → AI tidak membaca file; system prompt tidak tawarkan READ', async () => {
  T.setTestRootFolder('/tmp/test');
  document.getElementById('ai-agent-mode').checked = false;
  document.getElementById('ai-input').value = 'apa isi README?';
  aiChatScript = ['Saya butuh isi file. [READ: README.md]'];
  invokeCalls.length = 0;
  await T.sendAi();
  await tick(100);
  assert.ok(!invokeCalls.includes('read_text_file'), 'loop READ jalan padahal Agent Mode OFF');
  const last = T.chatHistory[T.chatHistory.length - 1];
  assert.ok(!last.content.includes('[READ:'), 'blok READ bocor ke jawaban');
  assert.ok(!T.buildAgentSystemPrompt('x', false).includes('[READ:'), 'system prompt OFF masih menawarkan READ');
  document.getElementById('ai-agent-mode').checked = true;
  T.setTestRootFolder('');
});

// 24) Klasifikasi perintah RUN
await test('v2.7 RUN klasifikasi: baca-saja / konfirmasi / berbahaya', async () => {
  const c = T.classifyAgentCommand;
  assert.strictEqual(c('ls'), 'readonly');
  assert.strictEqual(c('dir'), 'readonly');
  assert.strictEqual(c('git status'), 'readonly');
  assert.strictEqual(c('git log --oneline'), 'readonly');
  assert.strictEqual(c('cat main.py'), 'readonly');
  assert.strictEqual(c('python --version'), 'readonly');
  assert.strictEqual(c('python main.py'), 'confirm');
  assert.strictEqual(c('npm install'), 'confirm');
  assert.strictEqual(c('git push'), 'confirm');
  assert.strictEqual(c('ls; rm -rf x'), 'confirm', 'chaining harus konfirmasi, bukan auto');
  assert.strictEqual(c('rm -rf dist'), 'danger');
  assert.strictEqual(c('del file.txt'), 'danger');
  assert.strictEqual(c('format C:'), 'danger');
});

// 25) RUN auto-allow: git status jalan tanpa dialog, hasil kembali ke AI
await test('v2.7 RUN auto: git status jalan tanpa dialog, hasil kembali ke AI', async () => {
  T.setTestRootFolder('/tmp/test');
  document.getElementById('ai-agent-mode').checked = true;
  T.settings.autoAllowReadOnly = true;
  document.getElementById('ai-input').value = 'cek git status';
  const ran = [];
  T.setAgentRunner(async (cmd) => { ran.push(cmd); return { ok: true, output: 'On branch main\nnothing to commit' }; });
  aiChatScript = [
    'Saya cek dulu. [RUN: git status]',
    'Repo bersih, branch main, tidak ada perubahan.',
  ];
  await T.sendAi();
  await tick(100);
  assert.deepStrictEqual(ran, ['git status'], 'runner tidak dipanggil dengan git status: ' + JSON.stringify(ran));
  assert.ok(!document.querySelector('.agent-confirm'), 'dialog konfirmasi muncul padahal perintah baca saja');
  assert.ok(lastAiChatMessages.some((m) => m.content && m.content.includes('On branch main')), 'hasil perintah tidak dikirim balik ke AI');
  const last = T.chatHistory[T.chatHistory.length - 1];
  assert.ok(last.content.includes('Repo bersih'), 'jawaban final salah: ' + last.content);
  assert.ok(!last.content.includes('[RUN:'), 'blok RUN bocor ke jawaban');
  T.setAgentRunner(null);
  T.setTestRootFolder('');
});

// 26) RUN berbahaya: dialog muncul, Tolak → perintah tidak jalan, AI diberi tahu
await test('v2.7 RUN berbahaya: dialog muncul, Tolak → perintah tidak jalan, AI diberi tahu', async () => {
  T.setTestRootFolder('/tmp/test');
  document.getElementById('ai-agent-mode').checked = true;
  T.settings.autoAllowReadOnly = true;
  document.getElementById('ai-input').value = 'hapus folder dist';
  const ran = [];
  T.setAgentRunner(async (cmd) => { ran.push(cmd); return { ok: true, output: 'deleted' }; });
  aiChatScript = [
    'Saya hapus dulu. [RUN: rm -rf dist]',
    'Baik, saya tidak menghapusnya. Folder dist tetap ada.',
  ];
  const p = T.sendAi();
  await tick(150);
  const dlg = document.querySelector('.agent-confirm.danger');
  assert.ok(dlg, 'dialog konfirmasi berbahaya tidak muncul');
  assert.ok(dlg.textContent.includes('rm -rf dist'), 'perintah tidak tampil di dialog');
  document.querySelector('.agent-confirm .agent-deny').click();
  await p;
  await tick(100);
  assert.deepStrictEqual(ran, [], 'perintah berbahaya JALAN padahal ditolak!');
  assert.ok(lastAiChatMessages.some((m) => m.content && m.content.includes('DITOLAK')), 'penolakan tidak dikirim balik ke AI');
  const last = T.chatHistory[T.chatHistory.length - 1];
  assert.ok(last.content.includes('tidak menghapus'), 'jawaban final salah: ' + last.content);
  T.setAgentRunner(null);
  T.setTestRootFolder('');
});

// 27) Regresi terminal: event Tauri hilang → status error jelas, bukan panel kosong
await test('v2.7 Terminal regresi: event Tauri hilang → status error jelas, bukan panel kosong', async () => {
  const savedEvent = window.__TAURI__.event;
  window.__TAURI__.event = undefined;
  T.setTermEventMissing(false);
  document.getElementById('bottom-panel').classList.add('hidden');
  T.toggleTerminal();
  await tick(150);
  assert.ok(T.termEventMissing, 'flag termEventMissing tidak di-set');
  const st = document.getElementById('term-status');
  assert.ok(!st.classList.contains('hidden'), 'status error tersembunyi');
  assert.ok(st.textContent.includes('tidak tersedia'), 'pesan error tidak jelas: ' + st.textContent);
  window.__TAURI__.event = savedEvent;
  T.setTermEventMissing(false);
  const created = T.terminals[T.terminals.length - 1];
  if (created) await T.killTerminal(created.id);
});

// 28) Regresi terminal: Ctrl+` saat panel terbuka di tab lain → pindah ke Terminal (bukan menutup)
await test('v2.7 Terminal regresi: Ctrl+` saat panel terbuka di tab lain → pindah ke Terminal (bukan menutup)', async () => {
  const panel = document.getElementById('bottom-panel');
  panel.classList.remove('hidden');
  document.querySelector('.ptab[data-ptab="problems"]').click();
  await tick(50);
  assert.ok(document.querySelector('.ptab[data-ptab="problems"]').classList.contains('active'), 'tab Problems tidak aktif');
  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: '`', ctrlKey: true, bubbles: true }));
  await tick(150);
  assert.ok(!panel.classList.contains('hidden'), 'panel malah tertutup — Ctrl+` menutup panel');
  assert.ok(document.querySelector('.ptab[data-ptab="terminal"]').classList.contains('active'), 'tab Terminal tidak aktif setelah Ctrl+`');
  const live = T.terminals.find((x) => x.alive);
  if (live) await T.killTerminal(live.id);
});

// 29) Regresi terminal: term_start gagal → null + status error; ensureTerminal tidak throw
await test('v2.7 Terminal regresi: term_start gagal → null + status error; ensureTerminal tidak throw', async () => {
  failTermStart = true;
  invokeCalls.length = 0;
  const t = await T.createTerminal('powershell');
  assert.strictEqual(t, null, 'createTerminal mengembalikan terminal padahal term_start gagal');
  const st = document.getElementById('term-status');
  assert.ok(!st.classList.contains('hidden'), 'status error tersembunyi');
  assert.ok(st.textContent.includes('Gagal mulai terminal'), 'pesan error tidak jelas: ' + st.textContent);
  let threw = false, res = 'unset';
  try { res = await T.ensureTerminal(); } catch (e) { threw = true; }
  assert.ok(!threw, 'ensureTerminal throw — pemanggil tanpa await akan gagal diam-diam');
  assert.strictEqual(res, null, 'ensureTerminal harus mengembalikan null saat gagal');
  failTermStart = false;
});

// 30) v2.7.1 OS drop folder -> buka sebagai workspace (rootFolder berubah, tree terisi)
await test('v2.7.1 OS drop folder: buka sebagai workspace', async () => {
  await T.handleOsDrop(['/tmp/dropfolder'], null);
  assert.strictEqual(T.rootFolder, '/tmp/dropfolder', 'rootFolder tidak berubah jadi folder yang di-drop');
  const items = document.querySelectorAll('#tree .tree-item');
  assert.ok(items.length >= 2, 'tree Explorer tidak terisi setelah drop folder');
});

// 31) v2.7.1 OS drop file -> buka di tab editor
await test('v2.7.1 OS drop file: buka di tab editor', async () => {
  const before = T.tabs.length;
  await T.handleOsDrop(['/tmp/dropfolder/README.md'], null);
  assert.strictEqual(T.tabs.length, before + 1, 'tab baru tidak dibuka untuk file yang di-drop');
  assert.ok(T.tabs.some((t) => t.path === '/tmp/dropfolder/README.md'), 'tab file yang di-drop tidak ditemukan');
});

// 32) v2.7.1 Overlay drop: enter tampil + label folder, leave hilang
await test('v2.7.1 Overlay drop: enter tampil (label folder), leave hilang', async () => {
  await T.osDropEnter(['/tmp/dropfolder']);
  const ov = document.getElementById('os-drop-overlay');
  assert.ok(!ov.classList.contains('hidden'), 'overlay tidak tampil saat drag masuk');
  assert.strictEqual(document.getElementById('os-drop-label').textContent, 'Drop folder to open', 'label overlay bukan folder: ' + document.getElementById('os-drop-label').textContent);
  T.osDropLeave();
  assert.ok(ov.classList.contains('hidden'), 'overlay tidak hilang setelah drag pergi');
});

// 33) v2.7.1 OS drop di atas panel AI -> diabaikan (lampiran chat yang urus)
await test('v2.7.1 OS drop di atas panel AI: diabaikan', async () => {
  const panel = document.getElementById('panel-ai');
  const orig = panel.getBoundingClientRect;
  panel.getBoundingClientRect = () => ({ left: 0, top: 0, right: 500, bottom: 500, width: 500, height: 500 });
  const before = T.tabs.length;
  await T.handleOsDrop(['/tmp/dropfolder/README.md'], [100, 100]);
  assert.strictEqual(T.tabs.length, before, 'file di atas panel AI malah dibuka sebagai tab');
  panel.getBoundingClientRect = orig;
});

// 34) v2.7.1 Discord OFF -> tidak ada update RPC yang aktif
await test('v2.7.1 Discord OFF: tidak ada update RPC aktif', async () => {
  T.setTestDiscord(false, '');
  discordCalls.length = 0;
  await T.updateDiscordPresence();
  assert.ok(!discordCalls.some((c) => c.enabled === true), 'RPC aktif padahal toggle OFF');
});

// 35) v2.7.1 Discord ON + ganti file -> update presence detail file/project benar
await test('v2.7.1 Discord ON: update presence "Editing main.py" + "di test"', async () => {
  T.setTestDiscord(true, '123456789');
  T.setTestRootFolder('/tmp/test');
  discordCalls.length = 0;
  T.openTestTab('main.py', 'print(1)');
  await tick();
  assert.ok(discordCalls.length >= 1, 'discord_rpc_update tidak dipanggil');
  const last = discordCalls[discordCalls.length - 1];
  assert.strictEqual(last.enabled, true, 'enabled bukan true');
  assert.strictEqual(last.clientId, '123456789', 'clientId tidak diteruskan');
  assert.strictEqual(last.details, 'Editing main.py', 'details salah: ' + last.details);
  assert.strictEqual(last.state, 'di test', 'state salah: ' + last.state);
  assert.ok(typeof last.start === 'number' && last.start > 0, 'start timestamp tidak ada');
  T.setTestDiscord(false, '');
});

console.log(`\n${passed} tes lolos${process.exitCode ? ' (ADA YANG GAGAL)' : ''}`);
// main.js memasang setInterval (retry Discord RPC 60 dtk) — tanpa ini
// proses Node tidak pernah keluar sendiri setelah tes selesai.
await new Promise((r) => setTimeout(r, 50));
process.exit(process.exitCode ? 1 : 0);
