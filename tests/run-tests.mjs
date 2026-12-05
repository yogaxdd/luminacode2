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
window.__TAURI__ = {
  core: {
    invoke: async (cmd, args) => {
      if (cmd === 'term_start') return ++termIdSeq;
      if (cmd === 'term_kill' || cmd === 'term_write' || cmd === 'term_resize') return 'ok';
      if (cmd === 'read_text_file') return 'class ReconScanner:\n    pass\n';
      if (cmd === 'write_text_file') return undefined;
      if (cmd === 'pick_save') return null;
      if (cmd === 'list_dir') return [];
      throw new Error('invoke tak dikenal di tes: ' + cmd);
    },
  },
  event: { listen: async () => () => {} },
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

console.log('LuminaCode v2.6 — tes jsdom');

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

console.log(`\n${passed} tes lolos${process.exitCode ? ' (ADA YANG GAGAL)' : ''}`);
