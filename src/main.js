/* LuminaCode 2.4.12.2026 — frontend (Tauri 2 + Monaco 0.52.2 via CDN).
   Referensi tampilan: vscode.dev (VS Code for the Web, tema default
   Dark Modern) + source microsoft/vscode (commit 7362e1a) — dipakai
   sebagai REFERENSI UI saja (layout, ukuran, warna, ikon, label),
   bukan copy kode VS Code.
   Pola Monaco + AI diadaptasi dari versi iPad (monaco.html,
   NineRouterService.swift) — ditulis ulang untuk web/Tauri, bukan copy Swift.
   TIDAK ADA API key / IP hardcode: Settings diisi user, tersimpan lokal. */
'use strict';

// ---------- Tauri invoke ----------
function invoke(cmd, args) {
  if (window.__TAURI__ && window.__TAURI__.core && window.__TAURI__.core.invoke) {
    return window.__TAURI__.core.invoke(cmd, args || {});
  }
  return Promise.reject(new Error('Bukan di dalam app Tauri — jalankan lewat `cargo tauri dev`.'));
}

// ---------- Settings (localStorage, lokal saja) ----------
const SETTINGS_KEY = 'luminacode.settings.v1';
// Model AI HANYA 6 model CodePad (AISettings.swift gptModels) — picker TIDAK
// mengikuti GET /models. GET /models cuma untuk Tes Koneksi.
const GPT_MODELS = [
  { id: 'cx/gpt-5.6-sol', name: 'GPT 5.6 Sol' },
  { id: 'cx/gpt-6-sol', name: 'GPT 6 Sol' },
  { id: 'cx/gpt-6-astra', name: 'GPT 6 Astra' },
  { id: 'cx/gpt-6.1-sol', name: 'GPT 6.1 Sol' },
  { id: 'cx/gpt-6.2-astra', name: 'GPT 6.2 Astra' },
  { id: 'cx/gpt-6.2-sol', name: 'GPT 6.2 Sol' },
];
const DEFAULT_MODEL = 'cx/gpt-6-sol';
function modelName(id) { const m = GPT_MODELS.find((x) => x.id === id); return m ? m.name : (id || '-'); }
const settings = Object.assign({
  baseUrl: '', apiKey: '', model: DEFAULT_MODEL,
  wordWrap: true, minimap: true, fontSize: 14, theme: 'dark-modern',
}, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'));
if (!GPT_MODELS.some((m) => m.id === settings.model)) settings.model = DEFAULT_MODEL;
function saveSettings() { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); }

// ---------- Tema (full UI) ----------
// Referensi: vscode.dev = Dark Modern (default). Dark+ = tema klasik
// VS Code desktop. Monokai = palet Monokai VS Code asli. SEMUA komponen
// UI (sidebar, Activity Bar, panel AI, status bar, tab, breadcrumbs,
// panel bawah, Command Palette, Settings, editor, terminal) memakai
// variabel CSS di styles.css — ganti tema = ganti seluruh interface.
// Tambah tema baru = tambah 1 entri di THEMES + 1 blok [data-theme] di CSS.
const THEMES = {
  'dark-modern': { label: 'Dark Modern', monaco: 'luminacode-dark-modern', termBg: '#1f1f1f', termFg: '#cccccc' },
  'dark-plus': { label: 'Dark+', monaco: 'vs-dark', termBg: '#1e1e1e', termFg: '#d4d4d4' },
  monokai: { label: 'Monokai', monaco: 'luminacode-monokai', termBg: '#272822', termFg: '#f8f8f2' },
};
function themeDef(id) { return THEMES[id] || THEMES['dark-modern']; }
// Migrasi nilai tema lama (v1.x): 'vs-dark' -> 'dark-plus', 'vs' -> 'dark-modern'.
if (settings.theme === 'vs-dark') settings.theme = 'dark-plus';
else if (settings.theme === 'vs' || !THEMES[settings.theme]) settings.theme = 'dark-modern';
let monacoThemesDefined = false;
function defineMonacoThemes() {
  if (monacoThemesDefined || typeof monaco === 'undefined') return;
  monaco.editor.defineTheme('luminacode-dark-modern', {
    base: 'vs-dark', inherit: true, rules: [],
    colors: { 'editor.background': '#1f1f1f', 'editor.foreground': '#cccccc', 'editor.lineHighlightBackground': '#2a2d2e', 'editorLineNumber.foreground': '#858585', 'editorLineNumber.activeForeground': '#c6c6c6', 'editor.selectionBackground': '#264f78', 'editor.inactiveSelectionBackground': '#3a3d41' },
  });
  monaco.editor.defineTheme('luminacode-monokai', {
    base: 'vs-dark', inherit: true,
    rules: [
      { token: 'comment', foreground: '75715e', fontStyle: 'italic' },
      { token: 'string', foreground: 'e6db74' },
      { token: 'keyword', foreground: 'f92672' },
      { token: 'number', foreground: 'ae81ff' },
      { token: 'type', foreground: '66d9ef' },
      { token: 'identifier', foreground: 'f8f8f2' },
      { token: 'delimiter', foreground: 'f8f8f2' },
      { token: 'operator', foreground: 'f92672' },
    ],
    colors: { 'editor.background': '#272822', 'editor.foreground': '#f8f8f2', 'editor.lineHighlightBackground': '#3e3d32', 'editorLineNumber.foreground': '#90908a', 'editorLineNumber.activeForeground': '#f8f8f2', 'editor.selectionBackground': '#878b9180', 'editor.inactiveSelectionBackground': '#3e3d32', 'editorCursor.foreground': '#f8f8f0', 'editorWhitespace.foreground': '#3b3a32' },
  });
  monacoThemesDefined = true;
}
function applyTheme(id) {
  if (!THEMES[id]) id = 'dark-modern';
  settings.theme = id;
  document.documentElement.dataset.theme = id;
  if (monacoReady) { defineMonacoThemes(); monaco.editor.setTheme(themeDef(id).monaco); }
  if (xterm) xterm.options.theme = { background: themeDef(id).termBg, foreground: themeDef(id).termFg };
  saveSettings(); syncSettingsForm();
}

// ---------- State ----------
let rootFolder = localStorage.getItem('luminacode.rootFolder') || '';
let tabs = [];            // {id, path, name, language, dirty, content}
let activeTabId = null;
let editor = null, monacoReady = false, monacoLoading = false, pendingTab = null;
let lastAiAnswer = '';
// v1: Split Editor, Markdown Preview, File History
let editorRight = null, splitOpen = false, rightTabId = null;
let previewOn = false, mdTimer = null, outlineTimer = null;
const histByPath = new Map(); // path -> [{time, source, content}] (memori saja)
// Git — prioritas #1: branch dari .git/HEAD, status via git CLI.
let gitState = null; // {branch, branches, changed, ahead, behind, git_available}
// Terminal v1.1: PTY interaktif persisten (portable-pty/ConPTY) + xterm.js.
// Riwayat perintah ditangani shell-nya sendiri (PSReadLine PowerShell).
let termStarted = false, xterm = null, xtermLoading = null, termUnlisten = null, termExited = false;
const chatHistory = [];   // {role, content} — dikirim ke 9router

const $ = (id) => document.getElementById(id);
const LANG_FROM_EXT = { swift: 'swift', js: 'javascript', mjs: 'javascript', ts: 'typescript', jsx: 'javascript', tsx: 'typescript', json: 'json', html: 'html', htm: 'html', css: 'css', scss: 'scss', py: 'python', md: 'markdown', markdown: 'markdown', sh: 'shell', ps1: 'powershell', xml: 'xml', yaml: 'yaml', yml: 'yaml', c: 'c', cpp: 'cpp', h: 'cpp', rs: 'rust', go: 'go', java: 'java', kt: 'kotlin', sql: 'sql', txt: 'plaintext', toml: 'ini', ini: 'ini' };
function langFor(path) {
  const ext = (path.split('.').pop() || '').toLowerCase();
  return LANG_FROM_EXT[ext] || 'plaintext';
}
function fileName(p) { return p.split(/[\\/]/).pop(); }

// ---------- Ikon file (gaya Seti/Codicon, inline SVG, tanpa emoji) ----------
const FILE_ICONS = { js: '#f7df1e', ts: '#3178c6', jsx: '#61dafb', tsx: '#61dafb', json: '#cbcb41', html: '#e44d26', css: '#42a5f5', scss: '#cd6799', py: '#3776ab', md: '#519aba', rs: '#dea584', go: '#00add8', java: '#e76f00', kt: '#7f52ff', c: '#5555ff', cpp: '#649ad2', h: '#649ad2', sh: '#4eaa25', ps1: '#012456', xml: '#e37933', yaml: '#cb171e', yml: '#cb171e', sql: '#e38c00', swift: '#f05138', txt: '#8a8a8a', toml: '#9c4221', ini: '#9c4221' };
function fileIconSvg(name, isDir) {
  if (isDir) return '<svg class="file-ico" viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 4.5a1 1 0 0 1 1-1h3l1.5 2h6.5a1 1 0 0 1 1 1V13a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1z" fill="#dcb67a"/></svg>';
  const ext = (name.split('.').pop() || '').toLowerCase();
  const color = FILE_ICONS[ext] || '#8a8a8a';
  return '<svg class="file-ico" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 1.5h5.5L12 5v9.5H3z" fill="' + color + '" opacity=".9"/><path d="M8.5 1.5V5H12" fill="#1e1e1e" opacity=".35"/></svg>';
}
function activeTab() { return tabs.find((t) => t.id === activeTabId) || null; }

// ---------- Monaco ----------
function initMonaco() {
  if (typeof require === 'undefined') { $('editor-fallback').classList.remove('hidden'); return; }
  require.config({ paths: { vs: 'https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min/vs' } });
  require(['vs/editor/editor.main'], function () {
    defineMonacoThemes();
    editor = monaco.editor.create($('editor'), {
      value: '', language: 'plaintext', theme: themeDef(settings.theme).monaco,
      automaticLayout: true, minimap: { enabled: settings.minimap },
      fontSize: settings.fontSize, wordWrap: settings.wordWrap ? 'on' : 'off',
      tabSize: 2, scrollBeyondLastLine: false, renderLineHighlight: 'all',
    });
    monacoReady = true;
    bindEditorChanges(editor, 'left');
    if (splitOpen && !editorRight) ensureRightEditor();
    if (pendingTab) { const t = pendingTab; pendingTab = null; showTab(t); }
  }, function () { monacoLoading = false; $('editor-fallback').classList.remove('hidden'); });
}
function applyEditorOptions() {
  if (!editor) return;
  editor.updateOptions({ wordWrap: settings.wordWrap ? 'on' : 'off', minimap: { enabled: settings.minimap }, fontSize: settings.fontSize });
  if (editorRight) editorRight.updateOptions({ wordWrap: settings.wordWrap ? 'on' : 'off', minimap: { enabled: settings.minimap }, fontSize: settings.fontSize });
  monaco.editor.setTheme(themeDef(settings.theme).monaco);
}

function bindEditorChanges(ed, pane) {
  ed.onDidChangeModelContent(() => {
    const tb = pane === 'left' ? activeTab() : tabs.find((x) => x.id === rightTabId);
    if (!tb) return;
    const v = ed.getModel().getValue();
    tb.draft = v; tb.dirty = (v !== tb.content); renderTabs(); renderStatus();
    if (pane === 'left') { scheduleOutline(); if (previewOn) scheduleMdPreview(); }
  });
  if (pane === 'left') {
    ed.onDidChangeCursorPosition((e) => {
      $('st-pos').textContent = 'Ln ' + e.position.lineNumber + ', Col ' + e.position.column;
    });
  }
}
function tabForPane(pane) { return pane === 'left' ? activeTab() : tabs.find((x) => x.id === rightTabId) || null; }
function showTabInPane(tb, pane) {
  const ed = pane === 'left' ? editor : editorRight;
  if (!ed || !tb) return;
  const model = ed.getModel();
  if (model) { model.setValue(tb.draft != null ? tb.draft : tb.content); monaco.editor.setModelLanguage(model, tb.language); }
}
function ensureRightEditor() {
  if (editorRight || !monacoReady) return;
  editorRight = monaco.editor.create($('editor-right'), {
    value: '', language: 'plaintext', theme: themeDef(settings.theme).monaco,
    automaticLayout: true, minimap: { enabled: settings.minimap },
    fontSize: settings.fontSize, wordWrap: settings.wordWrap ? 'on' : 'off',
    tabSize: 2, scrollBeyondLastLine: false, renderLineHighlight: 'all',
  });
  bindEditorChanges(editorRight, 'right');
  applyEditorOptions();
}
function renderSplitTabs() {
  const bar = $('split-tabbar'); if (!bar) return; bar.innerHTML = '';
  if (!splitOpen) return;
  tabs.filter((x) => x.id !== activeTabId).forEach((tb) => {
    const el = document.createElement('div');
    el.className = 'tab' + (tb.id === rightTabId ? ' active' : '');
    el.innerHTML = fileIconSvg(tb.name) + '<span>' + escapeHtml(tb.name) + '</span>' + (tb.dirty ? '<span class="dirty" title="Unsaved changes"></span>' : '');
    el.onclick = () => { rightTabId = tb.id; showTabInPane(tb, 'right'); renderSplitTabs(); };
    bar.appendChild(el);
  });
  const close = document.createElement('div');
  close.className = 'tab'; close.textContent = '× Tutup Split'; close.title = 'Tutup Split Editor';
  close.onclick = closeSplit; bar.appendChild(close);
  $('split-empty').style.display = rightTabId ? 'none' : 'flex';
}
function openSplit() {
  if (!tabs.length) { alert('Buka file dulu.'); return; }
  if (tabs.length < 2) { alert('Butuh minimal 2 file terbuka — split menampilkan file yang BERBEDA dari tab kiri.'); return; }
  splitOpen = true;
  $('main').classList.add('split-open');
  $('split-pane').classList.remove('hidden');
  ensureRightEditor();
  if (!rightTabId || rightTabId === activeTabId) {
    const other = tabs.find((x) => x.id !== activeTabId);
    rightTabId = other ? other.id : null;
  }
  renderSplitTabs();
  const rt = tabs.find((x) => x.id === rightTabId);
  if (rt) showTabInPane(rt, 'right');
}
function closeSplit() {
  splitOpen = false; rightTabId = null;
  $('main').classList.remove('split-open');
  $('split-pane').classList.add('hidden');
}
function toggleSplit() { splitOpen ? closeSplit() : openSplit(); }
async function saveAllTabs() {
  for (const tb of tabs) {
    if (!tb.dirty) continue;
    const v = tb.draft != null ? tb.draft : tb.content;
    try { await invoke('write_text_file', { path: tb.path, content: v }); tb.content = v; tb.dirty = false; tb.draft = null; }
    catch (e) { alert('Gagal simpan ' + tb.name + ':\n' + e); return; }
  }
  renderTabs(); renderStatus(); refreshGitInfo();
}

// ---------- Markdown Preview (v1) ----------
function updateMdButton() {
  const tb = activeTab();
  $('btn-md-preview').classList.toggle('hidden', !(tb && tb.language === 'markdown'));
  if (!(tb && tb.language === 'markdown')) { previewOn = false; $('md-preview').classList.add('hidden'); }
}
function scheduleMdPreview() { clearTimeout(mdTimer); mdTimer = setTimeout(updateMdPreview, 300); }
let markedLoading = null;
function loadMarked() {
  if (window.marked) return Promise.resolve();
  if (markedLoading) return markedLoading;
  markedLoading = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/marked@15.0.12/marked.min.js';
    s.onload = () => res(); s.onerror = () => rej(new Error('gagal load marked.js'));
    document.head.appendChild(s);
  });
  return markedLoading;
}
async function updateMdPreview() {
  const tb = activeTab(); const box = $('md-preview');
  if (!tb || !previewOn) return;
  const txt = tb.draft != null ? tb.draft : tb.content;
  if (!window.marked) {
    box.textContent = 'Memuat marked.js…';
    try { await loadMarked(); } catch (e) { box.textContent = 'marked.js gagal dimuat (butuh internet — CDN jsDelivr).'; return; }
  }
  try { box.innerHTML = marked.parse(txt); } catch (e) { box.textContent = 'Gagal render Markdown: ' + e; }
}
function toggleMdPreview() {
  const tb = activeTab();
  if (!tb || tb.language !== 'markdown') { alert('Preview hanya untuk file Markdown (.md).'); return; }
  previewOn = !previewOn;
  $('md-preview').classList.toggle('hidden', !previewOn);
  if (previewOn) updateMdPreview();
}

// ---------- Outline (v1) ----------
function scheduleOutline() { clearTimeout(outlineTimer); outlineTimer = setTimeout(renderOutline, 250); }
function computeOutline(text, lang) {
  const out = []; const lines = text.split('\n');
  if (lang === 'markdown') {
    lines.forEach((ln, i) => { const m = ln.match(/^(#{1,6})\s+(.+)/); if (m) out.push({ line: i + 1, kind: 'h' + m[1].length, name: m[2].trim() }); });
    return out;
  }
  lines.forEach((ln, i) => {
    let m;
    if ((m = ln.match(/^\s*(?:export\s+)?(?:async\s+)?function\s+([\w$]+)/))) out.push({ line: i + 1, kind: 'fn', name: m[1] });
    else if ((m = ln.match(/^\s*(?:export\s+)?class\s+([\w$]+)/))) out.push({ line: i + 1, kind: 'class', name: m[1] });
    else if ((m = ln.match(/^\s*(?:export\s+)?(?:const|let|var)\s+([\w$]+)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[^\s=]+)\s*=>/))) out.push({ line: i + 1, kind: 'fn', name: m[1] });
    else if ((m = ln.match(/^\s*(?:def|class)\s+([\w$]+)/))) out.push({ line: i + 1, kind: ln.trim().startsWith('def') ? 'fn' : 'class', name: m[1] });
    else if ((m = ln.match(/^\s*(?:pub\s+)?(fn|struct|enum|impl|trait)\s+([\w$]+)/))) out.push({ line: i + 1, kind: m[1], name: m[2] });
  });
  return out;
}
function renderOutline() {
  const list = $('outline-list'); if (!list) return;
  const tb = activeTab();
  if (!tb) { list.innerHTML = '<div class="hint" style="padding:8px">Buka file dulu.</div>'; return; }
  const txt = tb.draft != null ? tb.draft : tb.content;
  const items = computeOutline(txt, tb.language);
  list.innerHTML = '';
  if (!items.length) { list.innerHTML = '<div class="hint" style="padding:8px">Tidak ada simbol di file ini.</div>'; return; }
  items.forEach((it) => {
    const el = document.createElement('div');
    el.className = 'outline-item';
    el.innerHTML = '<span class="k">' + escapeHtml(it.kind) + '</span>' + escapeHtml(it.name);
    el.onclick = () => window.goToLine(it.line);
    list.appendChild(el);
  });
}

// ---------- Search in Files (v1) ----------
// Search ala VS Code: hasil dikelompokkan per file, kata cocok di-highlight,
// toggle Aa (case) / ab (whole word) / .* (regex), auto-search saat mengetik.
let searchTimer = null;
const searchState = { caseSensitive: false, wholeWord: false, regex: false };
function escapeRegExp(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
async function doSearch() {
  const q = $('search-input').value;
  if (!q.trim()) { $('search-status').textContent = 'Ketik kata kunci dulu.'; $('search-results').innerHTML = ''; return; }
  if (!rootFolder) { $('search-status').textContent = 'Buka folder dulu.'; return; }
  $('search-status').textContent = 'Mencari…';
  try {
    const res = await invoke('search_in_files', { root: rootFolder, query: q, caseSensitive: searchState.caseSensitive, wholeWord: searchState.wholeWord, regex: searchState.regex });
    const box = $('search-results'); box.innerHTML = '';
    $('search-status').textContent = res.length + ' hasil di ' + new Set(res.map((m) => m.path)).size + ' file' + (res.length >= 500 ? ' (dibatasi 500)' : '');
    let pattern = null;
    try { pattern = new RegExp(searchState.regex ? q : escapeRegExp(q), searchState.caseSensitive ? 'g' : 'gi'); } catch (e) { pattern = null; }
    const byFile = {};
    res.forEach((m) => { (byFile[m.path] = byFile[m.path] || []).push(m); });
    Object.keys(byFile).sort().forEach((path) => {
      const ms = byFile[path];
      const head = document.createElement('div');
      head.className = 'search-file-head';
      head.innerHTML = escapeHtml(path.replace(rootFolder, '').replace(/^[/\\]/, '')) + '<span class="cnt">' + ms.length + '</span>';
      head.onclick = () => openFile(path);
      box.appendChild(head);
      ms.forEach((m) => {
        const el = document.createElement('div');
        el.className = 'search-hit';
        let tHtml = escapeHtml(m.text);
        if (pattern) { pattern.lastIndex = 0; tHtml = tHtml.replace(pattern, (x) => '<mark>' + escapeHtml(x) + '</mark>'); }
        el.innerHTML = '<div class="f">' + m.line + '</div><div class="t">' + tHtml + '</div>';
        el.onclick = async () => { await openFile(m.path); window.goToLine(m.line); };
        box.appendChild(el);
      });
    });
  } catch (e) { $('search-status').textContent = 'Gagal: ' + e; }
}

// ---------- File History (v1) ----------
function takeSnapshot(tb, source) {
  if (!tb) return;
  const content = tb.draft != null ? tb.draft : tb.content;
  if (content.length > 100000) return;
  const arr = histByPath.get(tb.path) || [];
  arr.unshift({ time: new Date(), source, content });
  while (arr.length > 10) arr.pop();
  histByPath.set(tb.path, arr);
  // RAM: total snapshot dibatasi 20 file — file terlama dibuang seluruhnya.
  while (histByPath.size > 20) histByPath.delete(histByPath.keys().next().value);
}
function openHistory() {
  const tb = activeTab();
  if (!tb) { alert('Buka file dulu.'); return; }
  $('history-filename').textContent = tb.name;
  const list = $('history-list'); list.innerHTML = '';
  const arr = histByPath.get(tb.path) || [];
  if (!arr.length) list.innerHTML = '<div class="hint">Belum ada snapshot untuk file ini. Snapshot dibuat otomatis sebelum Apply AI.</div>';
  arr.forEach((s) => {
    const el = document.createElement('div');
    el.className = 'cmd';
    el.innerHTML = '<span>' + escapeHtml(s.time.toLocaleTimeString()) + ' · ' + escapeHtml(s.source) + ' · ' + s.content.length + ' karakter</span>';
    const b = document.createElement('button'); b.textContent = 'Pulihkan';
    b.onclick = () => {
      takeSnapshot(tb, 'Sebelum pulihkan');
      tb.draft = s.content; tb.dirty = (s.content !== tb.content);
      showTab(tb); renderTabs(); renderStatus();
      $('history-modal').classList.add('hidden');
    };
    el.appendChild(b); list.appendChild(el);
  });
  $('history-modal').classList.remove('hidden');
}

function showTab(t) {
  $('editor-empty').style.display = 'none';
  // RAM: Monaco TIDAK di-load saat startup — baru saat file pertama dibuka.
  if (!monacoReady) { if (!monacoLoading) { monacoLoading = true; initMonaco(); } pendingTab = t; return; }
  showTabInPane(t, 'left');
  editor.focus();
  $('crumbs').textContent = (rootFolder ? rootFolder + ' › ' : '') + t.path.replace(rootFolder, '').replace(/^[/\\]/, '').split(/[\\/]/).join(' › ');
  // Aturan Split (pelajaran v1.5 versi iPad): kanan TIDAK BOLEH sama dengan kiri.
  if (splitOpen && rightTabId === t.id) {
    const other = tabs.find((x) => x.id !== t.id);
    rightTabId = other ? other.id : null;
    renderSplitTabs();
    if (other) showTabInPane(other, 'right');
  }
  updateMdButton(); scheduleOutline();
  if (previewOn) updateMdPreview();
  renderStatus();
}
window.goToLine = function (line) {
  if (!editor) return;
  const max = editor.getModel().getLineCount();
  line = Math.min(Math.max(1, line | 0), max);
  editor.revealLineInCenter(line); editor.setPosition({ lineNumber: line, column: 1 }); editor.focus();
};
function insertTextAtCursor(text) {
  if (!editor) return;
  const pos = editor.getPosition();
  editor.executeEdits('ai-apply', [{ range: new monaco.Range(pos.lineNumber, pos.column, pos.lineNumber, pos.column), text }]);
  editor.focus();
}

// ---------- Tabs ----------
function renderTabs() {
  const bar = $('tabbar'); bar.innerHTML = '';
  tabs.forEach((t) => {
    const el = document.createElement('div');
    el.className = 'tab' + (t.id === activeTabId ? ' active' : '');
    el.innerHTML = fileIconSvg(t.name) + '<span>' + escapeHtml(t.name) + '</span>' + (t.dirty ? '<span class="dirty" title="Unsaved changes"></span>' : '<span class="dirty" style="visibility:hidden"></span>') + '<span class="close" title="Tutup">×</span>';
    el.onclick = (e) => {
      if (e.target.classList.contains('close')) { closeTab(t.id); return; }
      activeTabId = t.id; showTab(t); renderTabs();
    };
    bar.appendChild(el);
  });
  renderSplitTabs();
}
function escapeHtml(s) { return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

async function openFile(path) {
  let existing = tabs.find((t) => t.path === path);
  if (existing) { activeTabId = existing.id; showTab(existing); renderTabs(); return; }
  let content;
  try { content = await invoke('read_text_file', { path }); }
  catch (e) { alert('Tidak bisa buka file:\n' + e); return; }
  const t = { id: 'tab-' + Date.now() + '-' + Math.floor(Math.random() * 1e6), path, name: fileName(path), language: langFor(path), dirty: false, content, draft: null };
  tabs.push(t); activeTabId = t.id; showTab(t); renderTabs(); renderStatus();
}
async function saveActiveTab() {
  const t = activeTab(); if (!t || !editor) return;
  const v = t.draft != null ? t.draft : editor.getModel().getValue();
  try {
    await invoke('write_text_file', { path: t.path, content: v });
    t.content = v; t.dirty = false; t.draft = null; renderTabs(); renderStatus(); refreshGitInfo();
  } catch (e) { alert('Gagal simpan:\n' + e); }
}
async function closeTab(id) {
  const t = tabs.find((x) => x.id === id); if (!t) return;
  if (t.dirty) {
    const v = (t.id === activeTabId && editor) ? editor.getModel().getValue() : t.content;
    if (v !== t.content && !confirm('Simpan perubahan di ' + t.name + ' dulu? (OK = simpan, Batal = buang)')) {
      // buang
    } else if (v !== t.content) {
      try { await invoke('write_text_file', { path: t.path, content: v }); } catch (e) { alert('Gagal simpan:\n' + e); return; }
    }
  }
  tabs = tabs.filter((x) => x.id !== id);
  if (rightTabId === id) {
    rightTabId = null;
    if (splitOpen) {
      const other = tabs.find((x) => x.id !== activeTabId);
      if (other) { rightTabId = other.id; showTabInPane(other, 'right'); }
      renderSplitTabs();
    }
  }
  if (activeTabId === id) {
    activeTabId = tabs.length ? tabs[tabs.length - 1].id : null;
    const next = activeTab();
    if (next) showTab(next); else { $('editor-empty').style.display = 'flex'; $('crumbs').textContent = 'Tidak ada file terbuka'; }
  }
  renderTabs(); renderStatus();
}
function renderStatus() {
  const t = activeTab();
  $('st-lang').textContent = t ? t.language : 'Plain Text';
  $('st-model').textContent = 'Model: ' + modelName(settings.model);
  const txt = t ? (t.draft != null ? t.draft : t.content) : '';
  const words = txt.trim() ? txt.trim().split(/\s+/).length : 0;
  $('st-words').textContent = t ? (words + ' kata · ' + txt.split('\n').length + ' baris · ' + txt.length + ' karakter') : '';
  if (!t) $('st-pos').textContent = 'Ln 1, Col 1';
  $('st-errors').textContent = '0 Problems';
  // Judul jendela ala VS Code: "file — folder — LuminaCode".
  const title = (t ? t.name + (t.dirty ? ' ●' : '') + ' — ' : '') + (rootFolder ? fileName(rootFolder) + ' — ' : '') + 'LuminaCode';
  document.title = title;
  const wt = $('window-title'); if (wt) wt.textContent = title;
}

// ---------- Git ----------
async function refreshGitInfo() {
  if (!rootFolder) { $('st-branch-text').textContent = '-'; $('scm-repo').textContent = 'No repository'; return; }
  $('scm-repo').textContent = 'Repository: ' + rootFolder;
  try {
    gitState = await invoke('git_info', { root: rootFolder });
    const b = $('st-branch');
    const n = gitState.changed.length;
    $('st-branch-text').textContent = gitState.branch + (n ? ' +' + n : '');
    b.classList.toggle('has-changes', n > 0);
    const actScm = document.querySelector('.act[data-panel="scm"]');
    if (actScm) {
      let badge = actScm.querySelector('.act-badge');
      if (n > 0) { if (!badge) { badge = document.createElement('span'); badge.className = 'act-badge'; actScm.appendChild(badge); } badge.textContent = String(n); }
      else if (badge) badge.remove();
    }
    const ab = [];
    if (gitState.ahead) ab.push(gitState.ahead + ' ahead');
    if (gitState.behind) ab.push(gitState.behind + ' behind');
    b.title = 'Branch: ' + gitState.branch
      + (n ? '\n' + n + ' file berubah: ' + gitState.changed.slice(0, 5).join(', ') + (n > 5 ? '…' : '') : '\nTidak ada perubahan')
      + (ab.length ? '\n' + ab.join(', ') : '')
      + (gitState.git_available ? '' : '\n(git CLI tidak ditemukan — status dari CLI tidak tersedia)')
      + '\nKlik untuk ganti branch';
  } catch (e) { $('st-branch-text').textContent = '?'; $('st-branch').title = 'Gagal baca git: ' + e; }
  renderScm();
}
function openBranchPicker() {
  if (!rootFolder) { alert('Buka folder dulu.'); return; }
  if (!gitState) { refreshGitInfo().then(openBranchPicker); return; }
  const list = $('branch-list'); list.innerHTML = '';
  const st = $('branch-status');
  const n = gitState.changed.length;
  st.textContent = 'Branch aktif: ' + gitState.branch
    + '\n' + (n ? n + ' file berubah:\n' + gitState.changed.slice(0, 10).join('\n') + (n > 10 ? '\n…' : '') : 'Tidak ada perubahan.')
    + ((gitState.ahead || gitState.behind) ? '\n' + (gitState.ahead ? gitState.ahead + ' ahead ' : '') + (gitState.behind ? gitState.behind + ' behind' : '') : '')
    + (gitState.git_available ? '' : '\n(git CLI tidak ditemukan — checkout butuh git.)');
  if (!gitState.branches.length) { list.innerHTML = '<div class="cmd">Tidak ada branch lokal (bukan repo git?)</div>'; }
  gitState.branches.forEach((br) => {
    const el = document.createElement('div');
    el.className = 'cmd' + (br === gitState.branch ? ' current' : '');
    el.textContent = (br === gitState.branch ? '● ' : '') + br;
    el.onclick = async () => { await doCheckout(br); };
    list.appendChild(el);
  });
  $('branch-modal').classList.remove('hidden');
}
async function doCheckout(br) {
  if (br === gitState.branch) { $('branch-modal').classList.add('hidden'); return; }
  if (tabs.some((x) => x.dirty) && !confirm('Ada tab belum disimpan. Checkout akan me-reload semua tab dari disk dan perubahan belum disimpan akan hilang. Lanjut?')) return;
  try {
    await invoke('checkout_branch', { root: rootFolder, branch: br });
    $('branch-modal').classList.add('hidden');
    await reloadAllTabsFromDisk();
    await refreshGitInfo();
  } catch (e) { alert('Checkout gagal:\n' + e); }
}
async function reloadAllTabsFromDisk() {
  for (const tb of tabs) {
    try { const c = await invoke('read_text_file', { path: tb.path }); tb.content = c; tb.draft = null; tb.dirty = false; }
    catch (e) { /* file mungkin dihapus di branch baru — biarkan tab apa adanya */ }
  }
  const t = activeTab();
  if (t) showTab(t);
  renderTabs(); renderStatus();
  if (rootFolder) { const tree = $('tree'); tree.innerHTML = ''; await loadTree(tree, rootFolder, 0); }
}

// ---------- Explorer ----------
async function loadTree(container, path, depth) {
  let entries;
  try { entries = await invoke('list_dir', { path }); }
  catch (e) { container.innerHTML = '<div class="tree-item">Gagal baca folder: ' + escapeHtml(String(e)) + '</div>'; return; }
  entries.sort((a, b) => (a.is_dir === b.is_dir ? a.name.localeCompare(b.name) : (a.is_dir ? -1 : 1)));
  entries.forEach((en) => {
    const el = document.createElement('div');
    el.className = 'tree-item ' + (en.is_dir ? 'dir' : 'file');
    el.innerHTML = (en.is_dir ? '<span class="chev">▸</span>' : '<span class="chev"></span>') + fileIconSvg(en.name, en.is_dir) + '<span>' + escapeHtml(en.name) + '</span>';
    el.title = en.path;
    el.onclick = async () => {
      if (en.is_dir) {
        const kids = el.nextSibling;
        if (kids && kids.classList && kids.classList.contains('tree-children')) { kids.remove(); el.querySelector('.chev').textContent = '▸'; return; }
        el.querySelector('.chev').textContent = '▾';
        const wrap = document.createElement('div'); wrap.className = 'tree-children';
        el.after(wrap); await loadTree(wrap, en.path, depth + 1);
      } else { document.querySelectorAll('.tree-item.file.active').forEach((x) => x.classList.remove('active')); el.classList.add('active'); openFile(en.path); }
    };
    container.appendChild(el);
  });
}
async function setRootFolder(path) {
  rootFolder = path; localStorage.setItem('luminacode.rootFolder', path);
  refreshGitInfo();
  if (termStarted && xterm) termWrite('cd "' + path.replace(/"/g, '') + '"\r');
  $('folder-name').textContent = path.split(/[\\/]/).filter(Boolean).pop() || path;
  $('folder-chev').textContent = '▾';
  $('explorer-empty').classList.add('hidden');
  const tree = $('tree'); tree.innerHTML = '';
  await loadTree(tree, path, 0);
}
async function openFolderFlow() {
  // Buka folder HARUS pakai dialog native (pick_folder) — jangan pernah
  // suruh user ketik path manual.
  try {
    const picked = await invoke('pick_folder');
    if (picked) setRootFolder(picked);
    // Dibatalkan = diam saja, jangan prompt apa pun.
  } catch (e) { logOutput('Gagal buka dialog folder: ' + e); }
}

// ---------- Command Palette + Go to Line ----------
const COMMANDS = [
  { id: 'save', label: 'Simpan File (Ctrl+S)', run: saveActiveTab },
  { id: 'open-folder', label: 'Buka Folder…', run: openFolderFlow },
  { id: 'goto', label: 'Go to Line… (Ctrl+G)', run: openGoToLine },
  { id: 'wrap', label: 'Toggle Word Wrap', run: () => { settings.wordWrap = !settings.wordWrap; saveSettings(); applyEditorOptions(); syncSettingsForm(); } },
  { id: 'minimap', label: 'Toggle Minimap', run: () => { settings.minimap = !settings.minimap; saveSettings(); applyEditorOptions(); syncSettingsForm(); } },
  { id: 'theme', label: 'Preferences: Color Theme', run: () => openPalette('Color Theme') },
  { id: 'theme-dark-modern', label: 'Color Theme: Dark Modern (vscode.dev)', run: () => applyTheme('dark-modern') },
  { id: 'theme-dark-plus', label: 'Color Theme: Dark+', run: () => applyTheme('dark-plus') },
  { id: 'theme-monokai', label: 'Color Theme: Monokai', run: () => applyTheme('monokai') },
  { id: 'format', label: 'Format Document', run: () => { if (editor) editor.getAction('editor.action.formatDocument')?.run(); } },
  { id: 'new-file', label: 'File Baru (di folder aktif)', run: createNewFile },
  { id: 'ai', label: 'Buka Panel AI', run: () => showPanel('ai') },
  { id: 'scm', label: 'Buka Panel Source Control', run: () => showPanel('scm') },
  { id: 'commit', label: 'Git Commit (dari kotak Message)', run: doCommit },
  { id: 'runfile', label: 'Run File Aktif', run: runActiveFile },
  { id: 'termrestart', label: 'Restart Terminal', run: restartTerminal },
  { id: 'terminal', label: 'Toggle Terminal (Ctrl+`)', run: toggleTerminal },
  { id: 'settings', label: 'Buka Settings', run: () => showPanel('settings') },
  { id: 'split', label: 'Split Editor Right', run: toggleSplit },
  { id: 'mdpreview', label: 'Toggle Markdown Preview', run: toggleMdPreview },
  { id: 'history', label: 'Lihat Riwayat File', run: openHistory },
  { id: 'saveall', label: 'Simpan Semua File', run: saveAllTabs },
  { id: 'searchfiles', label: 'Cari di File…', run: () => { showPanel('search'); $('search-input').focus(); } },
];
function openPalette(q0) {
  $('palette').classList.remove('hidden');
  const input = $('palette-input'); input.value = q0 || ''; renderPaletteList(input.value);
  input.focus();
}
function fuzzyScore(label, q) {
  // Subsequence match ala VS Code: huruf query harus muncul berurutan.
  let li = 0, score = 0, last = -1;
  const l = label.toLowerCase(), qq = q.toLowerCase();
  for (let i = 0; i < qq.length; i++) {
    const idx = l.indexOf(qq[i], li);
    if (idx === -1) return -1;
    if (idx === last + 1) score += 2; else score += 1;
    if (idx === 0 || l[idx - 1] === ' ' || l[idx - 1] === ':') score += 1;
    last = idx; li = idx + 1;
  }
  return score;
}
function renderPaletteList(q) {
  const list = $('palette-list'); list.innerHTML = '';
  const query = q.trim().replace(/^>/, '').trim();
  const items = COMMANDS.map((c) => ({ c, s: query ? fuzzyScore(c.label, query) : 0 }))
    .filter((x) => !query || x.s >= 0)
    .sort((a, b) => b.s - a.s).map((x) => x.c);
  items.forEach((c, i) => {
    const el = document.createElement('div');
    el.className = 'cmd' + (i === 0 ? ' sel' : ''); el.textContent = c.label;
    el.onclick = () => { closePalette(); c.run(); };
    list.appendChild(el);
  });
  list._items = items;
}
function closePalette() { $('palette').classList.add('hidden'); if (editor) editor.focus(); }
function openGoToLine() {
  if (!activeTab()) { alert('Buka file dulu.'); return; }
  const max = editor ? editor.getModel().getLineCount() : 1;
  $('goto-range').textContent = '(dari 1–' + max + ' baris)';
  $('gotoline').classList.remove('hidden');
  const input = $('goto-input'); input.value = ''; input.max = max; input.focus();
}
function closeGoToLine() { $('gotoline').classList.add('hidden'); if (editor) editor.focus(); }
async function createNewFile() {
  if (!rootFolder) { alert('Buka folder dulu.'); return; }
  const name = prompt('Nama file baru:', 'baru.txt'); if (!name) return;
  const path = rootFolder.replace(/[\\/]$/, '') + '\\' + name;
  try { await invoke('write_text_file', { path, content: '' }); openFile(path); setRootFolder(rootFolder); }
  catch (e) { alert('Gagal buat file:\n' + e); }
}
async function createNewFolder() {
  if (!rootFolder) { alert('Buka folder dulu.'); return; }
  const name = prompt('Nama folder baru:', 'folder-baru'); if (!name) return;
  const path = rootFolder.replace(/[\\/]$/, '') + '\\' + name;
  try { await invoke('create_dir', { path }); setRootFolder(rootFolder); }
  catch (e) { alert('Gagal buat folder:\n' + e); }
}
async function openFileFlow() {
  try { const picked = await invoke('pick_file'); if (picked) openFile(picked); }
  catch (e) { logOutput('Gagal buka dialog file: ' + e); }
}

// ---------- Menu bar (File/Edit/Selection/View/Go/Run/Terminal/Help) ----------
const MENUS = {
  file: [
    ['New File', 'Ctrl+N', createNewFile],
    ['Open Folder…', 'Ctrl+K Ctrl+O', openFolderFlow],
    ['Open File…', 'Ctrl+O', openFileFlow],
    ['—'],
    ['Save', 'Ctrl+S', saveActiveTab],
    ['Save All', null, saveAllTabs],
    ['—'],
    ['Close Tab', null, () => closeTab(activeTabId)],
  ],
  edit: [
    ['Undo', 'Ctrl+Z', () => editor && editor.trigger('menu', 'undo', null)],
    ['Redo', 'Ctrl+Y', () => editor && editor.trigger('menu', 'redo', null)],
    ['—'],
    ['Find', 'Ctrl+F', () => editor && editor.getAction('actions.find')?.run()],
    ['Replace', 'Ctrl+H', () => { showPanel('search'); $('search-input').focus(); }],
  ],
  selection: [
    ['Select All', 'Ctrl+A', () => editor && editor.getAction('editor.action.selectAll')?.run()],
    ['Copy Line Up', 'Shift+Alt+↑', () => editor && editor.getAction('editor.action.copyLinesUpAction')?.run()],
    ['Move Line Down', 'Alt+↓', () => editor && editor.getAction('editor.action.moveLinesDownAction')?.run()],
  ],
  view: [
    ['Command Palette…', 'Ctrl+Shift+P', () => openPalette()],
    ['Explorer', 'Ctrl+Shift+E', () => showPanel('explorer')],
    ['Search', 'Ctrl+Shift+F', () => showPanel('search')],
    ['Source Control', 'Ctrl+Shift+G', () => showPanel('scm')],
    ['Run and Debug', 'Ctrl+Shift+D', () => showPanel('run')],
    ['Extensions', 'Ctrl+Shift+X', () => showPanel('extensions')],
    ['Toggle Terminal', 'Ctrl+`', toggleTerminal],
    ['Toggle Secondary Side Bar', null, () => toggleSecondary()],
    ['—'],
    ['Color Theme: Dark Modern', null, () => applyTheme('dark-modern')],
    ['Color Theme: Dark+', null, () => applyTheme('dark-plus')],
    ['Color Theme: Monokai', null, () => applyTheme('monokai')],
  ],
  go: [
    ['Go to Line…', 'Ctrl+G', openGoToLine],
    ['Go to File…', 'Ctrl+P', () => openPalette()],
  ],
  run: [
    ['Run File', null, runActiveFile],
    ['Start Debugging', 'F5', runActiveFile],
  ],
  terminal: [
    ['New Terminal', 'Ctrl+Shift+`', () => { toggleTerminal(); }],
    ['Toggle Terminal', 'Ctrl+`', toggleTerminal],
    ['Restart Terminal', null, restartTerminal],
  ],
  help: [
    ['Show All Commands', null, () => openPalette()],
    ['About LuminaCode', null, () => alert('LuminaCode 2.4.12.2026\nEditor super ringan gaya VS Code (Tauri + Rust).\nReferensi tampilan: vscode.dev (Dark Modern).\nAI: 9router, 6 model CodePad.')],
  ],
};
let openMenuName = null;
function openMenu(name, btn) {
  const dd = $('menu-dropdown');
  if (openMenuName === name) { closeMenu(); return; }
  openMenuName = name;
  document.querySelectorAll('.menu-item').forEach((b) => b.classList.toggle('open', b.dataset.menu === name));
  dd.innerHTML = '';
  MENUS[name].forEach(([label, kbd, run]) => {
    if (label === '—') { const sep = document.createElement('div'); sep.className = 'menu-sep'; dd.appendChild(sep); return; }
    const row = document.createElement('div');
    row.className = 'menu-row';
    row.innerHTML = '<span>' + escapeHtml(label) + '</span>' + (kbd ? '<span class="kbd">' + escapeHtml(kbd) + '</span>' : '');
    row.onclick = () => { closeMenu(); if (run) run(); };
    dd.appendChild(row);
  });
  const r = btn.getBoundingClientRect();
  dd.style.left = r.left + 'px'; dd.style.top = (r.bottom + 2) + 'px';
  dd.classList.remove('hidden');
}
function closeMenu() { openMenuName = null; $('menu-dropdown').classList.add('hidden'); document.querySelectorAll('.menu-item').forEach((b) => b.classList.remove('open')); }
document.querySelectorAll('.menu-item').forEach((b) => {
  b.onclick = (e) => { e.stopPropagation(); openMenu(b.dataset.menu, b); };
  b.onmouseenter = () => { if (openMenuName && openMenuName !== b.dataset.menu) openMenu(b.dataset.menu, b); };
});
document.addEventListener('click', (e) => { if (openMenuName && !e.target.closest('#menu-dropdown') && !e.target.closest('.menu-item')) closeMenu(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });

// ---------- Panel switching ----------
const LEFT_PANELS = ['explorer', 'search', 'scm', 'run', 'extensions', 'account', 'settings'];
function showPanel(name) {
  if (name === 'ai') { toggleSecondary(true); return; }
  document.querySelectorAll('.act[data-panel]').forEach((b) => b.classList.toggle('active', b.dataset.panel === name));
  LEFT_PANELS.forEach((pn) => { const el = $('panel-' + pn); if (el) el.classList.toggle('hidden', pn !== name); });
  if (name === 'scm') renderScm();
  if (name === 'extensions') renderExtensions();
}
document.querySelectorAll('.act[data-panel]').forEach((b) => b.onclick = () => showPanel(b.dataset.panel));
function toggleSecondary(show) {
  const sb = $('secondary-sidebar');
  const want = typeof show === 'boolean' ? show : sb.classList.contains('hidden');
  sb.classList.toggle('hidden', !want);
  if (want) { const inp = $('ai-input'); if (inp) inp.focus(); }
}

// ---------- Settings form ----------
function fillModelSelect(sel) {
  sel.innerHTML = '';
  GPT_MODELS.forEach((m) => { const o = document.createElement('option'); o.value = m.id; o.textContent = m.name; sel.appendChild(o); });
  sel.value = settings.model;
}
function syncSettingsForm() {
  $('set-baseurl').value = settings.baseUrl;
  $('set-apikey').value = settings.apiKey;
  $('set-wordwrap').checked = settings.wordWrap;
  $('set-minimap').checked = settings.minimap;
  $('set-fontsize').value = String(settings.fontSize);
  $('set-theme').value = settings.theme;
  fillModelSelect($('set-model'));
  fillModelSelect($('ai-model'));
  renderStatus();
}
function readSettingsForm() {
  settings.baseUrl = $('set-baseurl').value.trim();
  settings.apiKey = $('set-apikey').value;
  settings.model = $('set-model').value;
  settings.wordWrap = $('set-wordwrap').checked;
  settings.minimap = $('set-minimap').checked;
  settings.fontSize = parseInt($('set-fontsize').value, 10) || 14;
  settings.theme = $('set-theme').value;
  saveSettings(); applyTheme(settings.theme);
}
async function refreshModels() {
  // v1.1: ini TES KONEKSI saja. Picker model tetap 6 model CodePad —
  // daftar dari GET /models TIDAK dipakai untuk picker.
  readSettingsForm();
  const out = $('set-test-result'); out.textContent = 'Menghubungi 9router...';
  try {
    const models = await invoke('get_models', { baseUrl: settings.baseUrl, apiKey: settings.apiKey });
    out.textContent = 'Koneksi OK — ' + models.length + ' model tersedia di 9router. Picker tetap 6 model CodePad.';
    $('ai-status').textContent = 'Terhubung. Model aktif: ' + modelName(settings.model);
    renderStatus();
  } catch (e) { out.textContent = 'Gagal: ' + e; }
}

// ---------- AI Chat ----------
// v1.2: jawaban AI di-render sebagai Markdown (marked.js, reuse dari
// Markdown Preview) + disanitasi; pesan USER tetap teks polos.
// escapeHtml() sudah ada di atas (baris ~337) — dipakai ulang di sini.
// Sanitasi HTML hasil marked.parse: jawaban AI adalah teks dari model,
// jangan biarkan HTML mentah di dalamnya dieksekusi (script/iframe,
// atribut on*, href javascript:, dll).
function sanitizeAiHtml(html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  const BAD_TAGS = ['script', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'link', 'meta', 'style', 'title', 'base'];
  const walk = (node) => {
    [...node.children].forEach((child) => {
      const tag = child.tagName.toLowerCase();
      if (BAD_TAGS.includes(tag)) { child.remove(); return; }
      [...child.attributes].forEach((a) => {
        const name = a.name.toLowerCase();
        if (name.startsWith('on') || name === 'style' || name === 'srcdoc') child.removeAttribute(a.name);
        else if ((name === 'href' || name === 'src') && /^\s*javascript:/i.test(a.value)) child.removeAttribute(a.name);
      });
      if (tag === 'a') { child.setAttribute('target', '_blank'); child.setAttribute('rel', 'noopener noreferrer'); }
      walk(child);
    });
  };
  walk(tpl.content);
  return tpl.innerHTML;
}
async function renderAiMarkdown(text) {
  try { await loadMarked(); } catch (e) { return escapeHtml(text); }
  let html;
  try { html = marked.parse(text, { breaks: true, gfm: true }); }
  catch (e) { return escapeHtml(text); }
  try { return sanitizeAiHtml(html); }
  catch (e) { return escapeHtml(text); }
}
// Tombol Copy per blok kode di jawaban AI (tanpa emoji).
function addCodeCopyButtons(el) {
  el.querySelectorAll('pre').forEach((pre) => {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'code-copy-btn'; btn.textContent = 'Copy';
    btn.onclick = () => {
      const code = pre.querySelector('code');
      const txt = code ? code.textContent : pre.textContent;
      navigator.clipboard.writeText(txt).then(() => {
        btn.textContent = 'Disalin'; setTimeout(() => { btn.textContent = 'Copy'; }, 1200);
      }).catch(() => { btn.textContent = 'Gagal'; setTimeout(() => { btn.textContent = 'Copy'; }, 1200); });
    };
    pre.appendChild(btn);
  });
}
async function addChatMsg(role, text, isErr) {
  const log = $('chat-log');
  const el = document.createElement('div');
  el.className = 'chat-msg ' + (role === 'user' ? 'user' : 'ai') + (isErr ? ' err' : '');
  if (role === 'ai' && !isErr) {
    el.innerHTML = await renderAiMarkdown(text);
    addCodeCopyButtons(el);
  } else {
    el.textContent = text;
  }
  log.appendChild(el);
  // RAM: DOM log dibatasi 100 pesan terakhir — pesan lama dibuang dari DOM.
  while (log.children.length > 100) log.removeChild(log.firstChild);
  log.scrollTop = log.scrollHeight;
  return el;
}
// v1.2: indikator "Berpikir..." + timer selama menunggu jawaban 9router.
let aiThinkingEl = null, aiThinkingTimer = null, aiThinkingStart = 0, aiPrevStatus = '';
function showThinking() {
  hideThinking();
  aiPrevStatus = $('ai-status').textContent;
  const log = $('chat-log');
  const el = document.createElement('div');
  el.className = 'chat-msg ai thinking';
  el.innerHTML = '<span class="thinking-label">Berpikir</span><span class="thinking-dots"><span>.</span><span>.</span><span>.</span></span><span class="thinking-timer">0 dtk</span>';
  log.appendChild(el); log.scrollTop = log.scrollHeight;
  aiThinkingEl = el; aiThinkingStart = Date.now();
  aiThinkingTimer = setInterval(() => {
    const t = aiThinkingEl && aiThinkingEl.querySelector('.thinking-timer');
    if (t) t.textContent = Math.floor((Date.now() - aiThinkingStart) / 1000) + ' dtk';
  }, 500);
  $('ai-status').textContent = 'Menunggu jawaban...';
}
function hideThinking() {
  if (aiThinkingTimer) { clearInterval(aiThinkingTimer); aiThinkingTimer = null; }
  if (aiThinkingEl) { aiThinkingEl.remove(); aiThinkingEl = null; }
  if (aiPrevStatus) { $('ai-status').textContent = aiPrevStatus; aiPrevStatus = ''; }
}
function trimChatHistory() {
  // RAM: history AI yang dikirim ke 9router dibatasi 20 pesan terakhir.
  // Tanpa batas, chat panjang = memori + token membengkak tanpa henti.
  while (chatHistory.length > 20) chatHistory.shift();
}
function largestCodeBlock(text) {
  const blocks = [...text.matchAll(/```(?:\w*\n)?([\s\S]*?)```/g)].map((m) => m[1]);
  if (!blocks.length) return null;
  return blocks.sort((a, b) => b.length - a.length)[0];
}
let aiBusy = false, aiGen = 0; // aiBusy: cegah kirim ganda; aiGen: buang jawaban basi kalau chat di-reset saat menunggu
async function sendAi() {
  if (aiBusy) return;
  const input = $('ai-input'); const q = input.value.trim(); if (!q) return;
  if (!settings.baseUrl || !settings.model) { await addChatMsg('ai', 'Isi Base URL + pilih Model dulu di Settings, lalu Tes Koneksi.', true); showPanel('settings'); return; }
  input.value = '';
  let full = q;
  const t = activeTab();
  if ($('ai-include-file').checked && t && editor) {
    full = 'File aktif: ' + t.name + ' (' + t.language + ')\n```' + t.language + '\n' + editor.getModel().getValue() + '\n```\n\nPertanyaan: ' + q;
  }
  chatHistory.push({ role: 'user', content: full }); trimChatHistory();
  await addChatMsg('user', q);
  aiBusy = true; const gen = ++aiGen;
  $('btn-ai-send').disabled = true;
  showThinking();
  try {
    const answer = await invoke('ai_chat', { baseUrl: settings.baseUrl, apiKey: settings.apiKey, model: settings.model, messages: chatHistory.slice(-10) });
    if (gen !== aiGen) return; // chat sudah di-reset (+ Baru) selama menunggu — buang jawaban basi
    hideThinking();
    chatHistory.push({ role: 'assistant', content: answer }); trimChatHistory();
    lastAiAnswer = answer;
    await addChatMsg('ai', answer);
    $('btn-ai-apply').disabled = false; $('btn-ai-copy').disabled = false;
  } catch (e) {
    if (gen !== aiGen) return;
    hideThinking();
    await addChatMsg('ai', 'Gagal: ' + e, true);
  } finally {
    if (gen === aiGen) { aiBusy = false; $('btn-ai-send').disabled = false; }
  }
}

// ---------- Terminal v1.1 — xterm.js + PTY persisten ----------
// xterm.js di-load LAZY dari CDN (bukan saat startup, hemat RAM) saat
// panel terminal pertama kali dibuka. Shell PowerShell hidup terus di
// Rust (portable-pty/ConPTY); output masuk lewat event `term-output`.
function loadXterm() {
  if (window.Terminal) return Promise.resolve();
  if (xtermLoading) return xtermLoading;
  xtermLoading = new Promise((res, rej) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = 'https://cdn.jsdelivr.net/npm/xterm@5.3.0/css/xterm.css';
    document.head.appendChild(css);
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/xterm@5.3.0/lib/xterm.js';
    s.onload = () => res(); s.onerror = () => rej(new Error('gagal load xterm.js (butuh internet — CDN jsDelivr)'));
    document.head.appendChild(s);
  });
  return xtermLoading;
}
function termListen() {
  if (termUnlisten) return;
  if (window.__TAURI__ && window.__TAURI__.event && window.__TAURI__.event.listen) {
    window.__TAURI__.event.listen('term-output', (e) => { if (xterm) xterm.write(e.payload); });
    window.__TAURI__.event.listen('term-exited', () => {
      termExited = true; termStarted = false;
      if (xterm) xterm.write('\r\n[terminal keluar — klik Restart untuk membuka PowerShell baru]\r\n');
    }).then((fn) => { termUnlisten = fn; }).catch(() => {});
  }
}
async function ensureTerminal() {
  if (termStarted && xterm) return;
  try { await loadXterm(); } catch (e) { logOutput('Terminal: ' + e.message); return; }
  if (!xterm) {
    xterm = new Terminal({ cursorBlink: true, fontFamily: 'Consolas, "Cascadia Code", monospace', fontSize: 13, theme: { background: themeDef(settings.theme).termBg, foreground: themeDef(settings.theme).termFg } });
    xterm.open($('term-xterm'));
    xterm.onData((d) => { if (termStarted) invoke('term_write', { data: d }).catch(() => {}); });
    xterm.onResize((s) => { if (termStarted) invoke('term_resize', { cols: s.cols, rows: s.rows }).catch(() => {}); });
    new ResizeObserver(() => sizeTerm()).observe($('term-xterm'));
    termListen();
  }
  try {
    await invoke('term_start', { cwd: rootFolder || null });
    termStarted = true; termExited = false;
    sizeTerm();
  } catch (e) { xterm.write('\r\nGagal mulai terminal: ' + e + '\r\n'); }
}
function sizeTerm() {
  if (!xterm) return;
  const el = $('term-xterm'); if (!el || !el.clientWidth) return;
  const cols = Math.max(20, Math.floor(el.clientWidth / 8));
  const rows = Math.max(5, Math.floor(el.clientHeight / 17));
  try { xterm.resize(cols, rows); } catch (e) {}
  if (termStarted) invoke('term_resize', { cols, rows }).catch(() => {});
}
async function termWrite(data) { if (termStarted) { try { await invoke('term_write', { data }); } catch (e) {} } }
function showBottomTab(name) {
  document.querySelectorAll('.ptab[data-ptab]').forEach((b) => b.classList.toggle('active', b.dataset.ptab === name));
  ['problems', 'output', 'terminal', 'ports'].forEach((n) => { const el = $('tab-' + n); if (el) el.classList.toggle('hidden', n !== name); });
  if (name === 'terminal') { setTimeout(sizeTerm, 30); }
}
function toggleTerminal() {
  const panel = $('bottom-panel');
  const willShow = panel.classList.contains('hidden');
  panel.classList.toggle('hidden', !willShow);
  if (willShow) { showBottomTab('terminal'); ensureTerminal(); if (xterm) xterm.focus(); }
}
function restartTerminal() {
  if (xterm) xterm.clear();
  termStarted = false;
  invoke('term_kill').catch(() => {});
  ensureTerminal();
}
function logOutput(text) {
  const box = $('output-log'); if (!box) return;
  box.textContent += text + (String(text).endsWith('\n') ? '' : '\n');
  if (box.textContent.length > 200000) box.textContent = box.textContent.slice(-150000);
  box.scrollTop = box.scrollHeight;
}

// ---------- Source Control (panel baru v1.1) ----------
async function renderScm() {
  const ch = $('scm-changes'); if (!ch) return;
  if (!rootFolder) { ch.innerHTML = '<div class="hint" style="padding:4px">Buka folder dulu.</div>'; $('scm-graph').innerHTML = ''; return; }
  if (!gitState) { ch.innerHTML = '<div class="hint" style="padding:4px">Memuat status git...</div>'; return; }
  const list = gitState.changed || [];
  if (!list.length) { ch.innerHTML = '<div class="hint" style="padding:4px">Tidak ada perubahan.</div>'; }
  else {
    ch.innerHTML = '';
    list.forEach((f, i) => {
      const el = document.createElement('div');
      el.className = 'scm-item';
      const st = (gitState.changed_status && gitState.changed_status[i]) || 'M';
      el.innerHTML = '<span class="st ' + st + '">' + st + '</span>' + escapeHtml(f);
      el.title = f; el.onclick = () => openFile(rootFolder.replace(/[/\\]$/, '') + '/' + f);
      ch.appendChild(el);
    });
  }
  try {
    const log = await invoke('git_log', { root: rootFolder });
    const g = $('scm-graph'); g.innerHTML = '';
    if (!log.length) { g.innerHTML = '<div class="hint" style="padding:4px">Belum ada commit.</div>'; }
    log.forEach((c) => {
      const el = document.createElement('div');
      el.className = 'scm-graph-item';
      el.innerHTML = '<span class="h">' + escapeHtml(c.hash) + '</span><span class="d">' + escapeHtml(c.date) + '</span>' + escapeHtml(c.message);
      el.title = c.author + ' — ' + c.date;
      g.appendChild(el);
    });
  } catch (e) { $('scm-graph').innerHTML = '<div class="hint" style="padding:4px">Gagal baca git log.</div>'; }
}
async function doCommit() {
  const msg = $('scm-message').value.trim();
  if (!msg) { $('scm-status').textContent = 'Isi dulu pesan commit.'; return; }
  if (!rootFolder) { $('scm-status').textContent = 'Buka folder dulu.'; return; }
  $('scm-status').textContent = 'Commit...';
  try {
    const out = await invoke('git_commit', { root: rootFolder, message: msg });
    $('scm-message').value = '';
    $('scm-status').textContent = 'Commit berhasil.';
    logOutput(out);
    await refreshGitInfo();
  } catch (e) { $('scm-status').textContent = 'Gagal: ' + e; }
}

// ---------- Run and Debug + Extensions ----------
function runActiveFile() {
  const tb = activeTab();
  if (!tb) { $('run-status').textContent = 'Buka file dulu.'; return; }
  const p = '"' + tb.path + '"';
  const cfg = $('run-config') ? $('run-config').value : 'auto';
  let cmd = null;
  if (cfg === 'node') cmd = 'node ' + p;
  else if (cfg === 'python') cmd = 'python ' + p;
  else if (cfg === 'powershell') cmd = 'powershell -File ' + p;
  else if (cfg === 'shell') cmd = 'bash ' + p;
  else if (tb.language === 'javascript' || tb.language === 'typescript') cmd = 'node ' + p;
  else if (tb.language === 'python') cmd = 'python ' + p;
  else if (tb.language === 'powershell') cmd = 'powershell -File ' + p;
  else if (tb.language === 'shell') cmd = 'bash ' + p;
  if (!cmd) { $('run-status').textContent = 'Bahasa ' + tb.language + ' belum didukung tombol Run.'; return; }
  $('run-status').textContent = 'Menjalankan: ' + cmd;
  toggleTerminal();
  setTimeout(() => termWrite(cmd + '\r'), 300);
}
function renderExtensions() {
  const box = $('ext-list'); if (!box || box.children.length) return;
  const exts = [
    ['Word Count', 'Hitung kata/baris/karakter di status bar.'],
    ['Markdown Preview', 'Preview .md di panel kanan editor.'],
    ['Format Document', 'Format file aktif (Monaco).'],
    ['Git', 'Branch, status, commit, dan graph — built-in.'],
    ['Search in Files', 'Cari teks di semua file proyek.'],
    ['Terminal', 'PowerShell interaktif (ConPTY + xterm.js).'],
  ];
  exts.forEach(([n, d]) => {
    const el = document.createElement('div');
    el.className = 'ext-item';
    el.innerHTML = '<div class="n">' + escapeHtml(n) + '</div><div class="d">' + escapeHtml(d) + '</div>';
    box.appendChild(el);
  });
}

// ---------- Wire up ----------
$('btn-open-folder').onclick = openFolderFlow;
$('btn-tree-new-file').onclick = createNewFile;
$('btn-tree-new-folder').onclick = createNewFolder;
$('btn-tree-refresh').onclick = () => { if (rootFolder) setRootFolder(rootFolder); };
$('btn-tree-collapse').onclick = () => { document.querySelectorAll('.tree-children').forEach((x) => x.remove()); document.querySelectorAll('.tree-item.dir .chev').forEach((c) => c.textContent = '▸'); };
$('btn-save-settings').onclick = () => { readSettingsForm(); $('set-test-result').textContent = 'Settings tersimpan lokal.'; };
$('btn-test-conn').onclick = refreshModels;
$('btn-ai-send').onclick = sendAi;
$('btn-ai-new').onclick = () => { aiGen++; aiBusy = false; hideThinking(); chatHistory.length = 0; lastAiAnswer = ''; $('chat-log').innerHTML = ''; $('btn-ai-apply').disabled = true; $('btn-ai-copy').disabled = true; $('btn-ai-send').disabled = false; $('ai-input').focus(); };
$('ai-model').onchange = (e) => { settings.model = e.target.value; saveSettings(); syncSettingsForm(); };
$('set-model').onchange = () => { readSettingsForm(); syncSettingsForm(); };
$('btn-split').onclick = toggleSplit;
$('btn-md-preview').onclick = toggleMdPreview;
$('btn-toggle-secondary').onclick = () => toggleSecondary();
function toggleSearchOpt(key, id) { searchState[key] = !searchState[key]; $(id).classList.toggle('on', searchState[key]); doSearch(); }
$('search-case').onclick = () => toggleSearchOpt('caseSensitive', 'search-case');
$('search-word').onclick = () => toggleSearchOpt('wholeWord', 'search-word');
$('search-regex').onclick = () => toggleSearchOpt('regex', 'search-regex');
$('search-input').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(doSearch, 300); });
$('search-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') doSearch(); });
$('btn-history-close').onclick = () => $('history-modal').classList.add('hidden');
$('history-modal').addEventListener('click', (e) => { if (e.target.id === 'history-modal') $('history-modal').classList.add('hidden'); });
$('st-branch').onclick = openBranchPicker;
$('btn-branch-close').onclick = () => $('branch-modal').classList.add('hidden');
$('branch-modal').addEventListener('click', (e) => { if (e.target.id === 'branch-modal') $('branch-modal').classList.add('hidden'); });
$('btn-term-close').onclick = () => $('bottom-panel').classList.add('hidden');
$('btn-term-clear').onclick = () => { if (xterm) xterm.clear(); };
$('btn-term-restart').onclick = restartTerminal;
document.querySelectorAll('.ptab[data-ptab]').forEach((b) => b.onclick = () => showBottomTab(b.dataset.ptab));
$('btn-scm-commit').onclick = doCommit;
$('scm-message').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); doCommit(); } });
$('btn-run-file').onclick = runActiveFile;
$('ext-search').addEventListener('input', (e) => { const q = e.target.value.toLowerCase(); document.querySelectorAll('.ext-item').forEach((el) => { el.style.display = el.textContent.toLowerCase().includes(q) ? '' : 'none'; }); });
$('btn-ai-apply').onclick = () => {
  if (!lastAiAnswer) return;
  takeSnapshot(activeTab(), 'Apply AI');
  const code = largestCodeBlock(lastAiAnswer);
  insertTextAtCursor(code !== null ? code : lastAiAnswer);
};
$('btn-ai-copy').onclick = () => { if (lastAiAnswer) navigator.clipboard.writeText(lastAiAnswer); };
$('ai-input').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendAi(); } });
$('palette-input').addEventListener('input', (e) => renderPaletteList(e.target.value));
$('palette-input').addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closePalette();
  if (e.key === 'Enter') {
    const v = e.target.value.trim();
    if (v.startsWith(':')) { const n = parseInt(v.slice(1), 10); closePalette(); if (!isNaN(n)) window.goToLine(n); return; }
    const items = $('palette-list')._items || [];
    if (items[0]) { closePalette(); items[0].run(); }
  }
});
$('palette').addEventListener('click', (e) => { if (e.target.id === 'palette') closePalette(); });
$('w-new-file').onclick = createNewFile;
$('w-open-folder').onclick = openFolderFlow;
$('w-open-file').onclick = openFileFlow;
$('w-palette').onclick = () => openPalette();
$('w-theme').onclick = () => openPalette('Color Theme');
$('w-walk-start').onclick = () => { openFolderFlow(); };
$('w-walk-keys').onclick = () => openPalette();
$('btn-goto-go').onclick = () => { const n = parseInt($('goto-input').value, 10); closeGoToLine(); if (!isNaN(n)) window.goToLine(n); };
$('btn-goto-cancel').onclick = closeGoToLine;
$('goto-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btn-goto-go').click(); if (e.key === 'Escape') closeGoToLine(); });

let ctrlK = false;
document.addEventListener('keydown', (e) => {
  const mod = e.ctrlKey || e.metaKey;
  if (ctrlK && (e.key === 't' || e.key === 'T')) { e.preventDefault(); ctrlK = false; openPalette('Color Theme'); return; }
  if (ctrlK && (e.key === 'o' || e.key === 'O')) { e.preventDefault(); ctrlK = false; openFolderFlow(); return; }
  if (mod && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); ctrlK = true; setTimeout(() => { ctrlK = false; }, 1200); return; }
  if (mod && e.shiftKey && (e.key === 'P' || e.key === 'p')) { e.preventDefault(); openPalette(); }
  else if (mod && e.shiftKey && (e.key === 'E' || e.key === 'e')) { e.preventDefault(); showPanel('explorer'); }
  else if (mod && e.shiftKey && (e.key === 'F' || e.key === 'f')) { e.preventDefault(); showPanel('search'); $('search-input').focus(); }
  else if (mod && e.shiftKey && (e.key === 'G' || e.key === 'g')) { e.preventDefault(); showPanel('scm'); }
  else if (mod && e.shiftKey && (e.key === 'D' || e.key === 'd')) { e.preventDefault(); showPanel('run'); }
  else if (mod && e.shiftKey && (e.key === 'X' || e.key === 'x')) { e.preventDefault(); showPanel('extensions'); }
  else if (mod && (e.key === 'g' || e.key === 'G')) { e.preventDefault(); openGoToLine(); }
  else if (mod && (e.key === 'o' || e.key === 'O')) { e.preventDefault(); openFileFlow(); }
  else if (mod && (e.key === 's' || e.key === 'S')) { e.preventDefault(); saveActiveTab(); }
  else if (mod && (e.key === 'p' || e.key === 'P')) { e.preventDefault(); openPalette(); }
  else if (mod && e.key === ',') { e.preventDefault(); showPanel('settings'); }
  else if (e.key === '`' && e.ctrlKey) { e.preventDefault(); toggleTerminal(); }
});

// ---------- Init ----------
const APP_VERSION = '2.4.12.2026';
document.documentElement.dataset.theme = settings.theme;
$('welcome-version').textContent = APP_VERSION;
syncSettingsForm();
// initMonaco() TIDAK dipanggil di sini — lazy saat file pertama dibuka (hemat RAM startup).
if (rootFolder) setRootFolder(rootFolder);
if (!settings.baseUrl) $('ai-status').textContent = 'Isi Base URL + API key 9router di Settings dulu.';
