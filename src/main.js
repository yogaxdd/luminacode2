/* LuminaCode 2.5.12.2026 — frontend (Tauri 2 + Monaco 0.52.2 via CDN).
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
  autoSave: false, intellisense: true,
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
  'one-dark-pro': { label: 'One Dark Pro', monaco: 'luminacode-one-dark-pro', termBg: '#282c34', termFg: '#abb2bf' },
  'solarized-dark': { label: 'Solarized Dark', monaco: 'luminacode-solarized-dark', termBg: '#002b36', termFg: '#839496' },
  'light-plus': { label: 'Light+', monaco: 'vs', termBg: '#ffffff', termFg: '#000000' },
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
  monaco.editor.defineTheme('luminacode-one-dark-pro', {
    base: 'vs-dark', inherit: true,
    rules: [
      { token: 'comment', foreground: '5c6370', fontStyle: 'italic' },
      { token: 'string', foreground: '98c379' },
      { token: 'keyword', foreground: 'c678dd' },
      { token: 'number', foreground: 'd19a66' },
      { token: 'type', foreground: 'e5c07b' },
      { token: 'identifier', foreground: 'abb2bf' },
      { token: 'delimiter', foreground: 'abb2bf' },
      { token: 'operator', foreground: '56b6c2' },
    ],
    colors: { 'editor.background': '#282c34', 'editor.foreground': '#abb2bf', 'editor.lineHighlightBackground': '#2c313c', 'editorLineNumber.foreground': '#4b5263', 'editorLineNumber.activeForeground': '#abb2bf', 'editor.selectionBackground': '#3e4451', 'editor.inactiveSelectionBackground': '#3a3f4b', 'editorCursor.foreground': '#528bff', 'editorWhitespace.foreground': '#3b4048' },
  });
  monaco.editor.defineTheme('luminacode-solarized-dark', {
    base: 'vs-dark', inherit: true,
    rules: [
      { token: 'comment', foreground: '586e75', fontStyle: 'italic' },
      { token: 'string', foreground: '2aa198' },
      { token: 'keyword', foreground: '859900' },
      { token: 'number', foreground: 'd33682' },
      { token: 'type', foreground: 'b58900' },
      { token: 'identifier', foreground: '839496' },
      { token: 'delimiter', foreground: '839496' },
      { token: 'operator', foreground: '859900' },
    ],
    colors: { 'editor.background': '#002b36', 'editor.foreground': '#839496', 'editor.lineHighlightBackground': '#073642', 'editorLineNumber.foreground': '#586e75', 'editorLineNumber.activeForeground': '#93a1a1', 'editor.selectionBackground': '#073642', 'editor.inactiveSelectionBackground': '#073642', 'editorCursor.foreground': '#839496', 'editorWhitespace.foreground': '#073642' },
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
// v2.5: Welcome tab, Zen Mode, Auto Save, IntelliSense, Recent Folders, terminal shell.
let welcomeOpen = localStorage.getItem('luminacode.welcomeOpen') !== '0';
let welcomeVisible = false;
let zenMode = false;
let autoSaveTimer = null;
let saveMsgTimer = null;
let intelliDisposables = [];
let termShell = localStorage.getItem('luminacode.termShell') || 'powershell';
const RECENT_KEY = 'luminacode.recentFolders.v1';
function getRecentFolders() {
  try { const v = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; }
  catch (e) { return []; }
}
function addRecentFolder(path) {
  if (!path) return;
  const list = getRecentFolders().filter((x) => x !== path);
  list.unshift(path);
  while (list.length > 5) list.pop();
  localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  renderRecentFolders();
}
function folderIconSvg() {
  return '<svg class="folder-ico" viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 4.5a1 1 0 0 1 1-1h3l1.5 2h6.5a1 1 0 0 1 1 1V13a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1z" fill="#dcb67a"/></svg>';
}
function renderRecentFolders() {
  const box = $('welcome-recent'); if (!box) return;
  const wrap = $('welcome-recent-wrap');
  const list = getRecentFolders();
  box.innerHTML = '';
  if (!list.length) { if (wrap) wrap.style.display = 'none'; return; }
  if (wrap) wrap.style.display = '';
  list.forEach((p) => {
    const el = document.createElement('button');
    el.className = 'welcome-row';
    el.title = p;
    el.innerHTML = folderIconSvg() + '<span>' + escapeHtml(p.split(/[\\/]/).filter(Boolean).pop() || p) + '</span><span class="kbd">' + escapeHtml(p.length > 34 ? '…' + p.slice(-33) : p) + '</span>';
    el.onclick = () => setRootFolder(p);
    box.appendChild(el);
  });
}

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
      quickSuggestions: settings.intellisense,
      wordBasedSuggestions: settings.intellisense ? 'allDocuments' : 'off',
      suggestOnTriggerCharacters: settings.intellisense,
    });
    monacoReady = true;
    bindEditorChanges(editor, 'left');
    // Ctrl+S di DALAM Monaco (jaga-jaga document keydown tidak sampai):
    // langsung panggil save yang sama — tulis ke disk via Rust.
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => saveActiveTab());
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyF, () => { const a = editor.getAction('actions.find'); if (a) a.run(); });
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyH, () => { const a = editor.getAction('editor.action.startFindReplaceAction'); if (a) a.run(); });
    // Problems di status bar dari marker Monaco (error/warning file aktif).
    monaco.editor.onDidChangeMarkers(() => renderStatus());
    applyIntelliSenseSetting();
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

// ---------- IntelliSense v2.5 ----------
// Sepenuhnya di dalam Monaco (completion + signature help provider di
// frontend). TANPA language server terpisah — tanpa proses tambahan,
// tanpa RAM ekstra yang berarti (provider cuma daftar statis + kata dari
// file yang SUDAH terbuka; kata antar-file ditangani opsi bawaan Monaco
// wordBasedSuggestions: 'allDocuments').
// Toggle di Settings mematikan TOTAL: provider di-dispose +
// wordBasedSuggestions/quickSuggestions dimatikan, jadi bebannya
// benar-benar nol, bukan cuma saran disembunyikan.
const INTELLI_LANGS = ['javascript', 'typescript', 'python', 'rust', 'html', 'css', 'json', 'java', 'go', 'c', 'cpp', 'shell', 'powershell', 'plaintext', 'markdown'];
// [label, insertText (snippet), detail, kind: 'fn' | 'snip']
const API_SNIPPETS = {
  javascript: [
    ['console.log', 'console.log(${1:obj});', 'console.log() — tulis ke Output', 'fn'],
    ['console.warn', 'console.warn(${1:obj});', 'console.warn()', 'fn'],
    ['console.error', 'console.error(${1:err});', 'console.error()', 'fn'],
    ['document.querySelector', "document.querySelector('${1:#id}')", 'document.querySelector(selector)', 'fn'],
    ['document.getElementById', "document.getElementById('${1:id}')", 'document.getElementById(id)', 'fn'],
    ['document.querySelectorAll', "document.querySelectorAll('${1:.class}')", 'document.querySelectorAll(selector)', 'fn'],
    ['addEventListener', "addEventListener('${1:click}', (${2:e}) => {\n\t$0\n});", 'addEventListener(type, handler)', 'fn'],
    ['setTimeout', 'setTimeout(() => {\n\t$0\n}, ${1:1000});', 'setTimeout(callback, ms)', 'fn'],
    ['setInterval', 'setInterval(() => {\n\t$0\n}, ${1:1000});', 'setInterval(callback, ms)', 'fn'],
    ['fetch', "fetch('${1:url}').then((r) => r.json()).then((${2:data}) => {\n\t$0\n});", 'fetch(url) — HTTP request', 'fn'],
    ['JSON.parse', 'JSON.parse(${1:text})', 'JSON.parse(text)', 'fn'],
    ['JSON.stringify', 'JSON.stringify(${1:obj})', 'JSON.stringify(value)', 'fn'],
    ['map', '${1:arr}.map((${2:x}) => ${3:x})', 'Array.map(callback)', 'fn'],
    ['filter', '${1:arr}.filter((${2:x}) => ${3:true})', 'Array.filter(callback)', 'fn'],
    ['reduce', '${1:arr}.reduce((${2:acc}, ${3:x}) => ${4:acc}, ${5:0})', 'Array.reduce(callback, initial)', 'fn'],
    ['forEach', '${1:arr}.forEach((${2:x}) => {\n\t$0\n});', 'Array.forEach(callback)', 'fn'],
    ['localStorage.getItem', "localStorage.getItem('${1:key}')", 'localStorage.getItem(key)', 'fn'],
    ['localStorage.setItem', "localStorage.setItem('${1:key}', ${2:value});", 'localStorage.setItem(key, value)', 'fn'],
    ['async function', 'async function ${1:name}(${2}) {\n\t$0\n}', 'async function', 'snip'],
    ['arrow function', 'const ${1:fn} = (${2}) => {\n\t$0\n};', 'Arrow function', 'snip'],
    ['if else', 'if (${1:cond}) {\n\t$0\n} else {\n\t\n}', 'if … else', 'snip'],
    ['for loop', 'for (let ${1:i} = 0; ${1:i} < ${2:len}; ${1:i}++) {\n\t$0\n}', 'for loop', 'snip'],
    ['try catch', 'try {\n\t$0\n} catch (${1:err}) {\n\tconsole.error(${1:err});\n}', 'try … catch', 'snip'],
  ],
  python: [
    ['print', 'print(${1:obj})', 'print(*args)', 'fn'],
    ['len', 'len(${1:obj})', 'len(obj) — panjang', 'fn'],
    ['range', 'range(${1:stop})', 'range(start, stop, step)', 'fn'],
    ['open', "open('${1:file}', '${2:r}')", "open(file, mode='r')", 'fn'],
    ['input', "input('${1:prompt}')", 'input(prompt)', 'fn'],
    ['str', 'str(${1:x})', 'str(x)', 'fn'],
    ['int', 'int(${1:x})', 'int(x)', 'fn'],
    ['list', 'list(${1:iterable})', 'list()', 'fn'],
    ['dict', 'dict(${1:})', 'dict()', 'fn'],
    ['append', '${1:lst}.append(${2:item})', 'list.append(item)', 'fn'],
    ['split', "${1:s}.split('${2: }')", 'str.split(sep)', 'fn'],
    ['def function', 'def ${1:name}(${2}):\n\t$0', 'def function', 'snip'],
    ['class', 'class ${1:Name}:\n\tdef __init__(self${2}):\n\t\t$0', 'class', 'snip'],
    ['for in', 'for ${1:x} in ${2:items}:\n\t$0', 'for … in', 'snip'],
    ['if __name__', "if __name__ == '__main__':\n\t$0", 'if __name__ == "__main__"', 'snip'],
    ['try except', 'try:\n\t$0\nexcept ${1:Exception} as ${2:e}:\n\tprint(${2:e})', 'try … except', 'snip'],
    ['f-string', "f'${1:text} {${2:var}}'", 'f-string', 'snip'],
  ],
  rust: [
    ['println!', 'println!("${1:{}}", ${2:val});', 'println!(format, args)', 'fn'],
    ['vec!', 'vec![${1:1, 2, 3}]', 'vec![...]', 'fn'],
    ['fn', 'fn ${1:name}(${2}) -> ${3:()} {\n\t$0\n}', 'fn', 'snip'],
    ['struct', 'struct ${1:Name} {\n\t${2:field}: ${3:Type},\n}', 'struct', 'snip'],
    ['impl', 'impl ${1:Name} {\n\t$0\n}', 'impl', 'snip'],
    ['match', 'match ${1:x} {\n\t${2:pat} => ${3:val},\n\t_ => ${4:other},\n}', 'match', 'snip'],
    ['let mut', 'let mut ${1:x} = ${2:0};', 'let mut', 'snip'],
    ['for in', 'for ${1:x} in ${2:iter} {\n\t$0\n}', 'for … in', 'snip'],
    ['if let', 'if let ${1:Some(x)} = ${2:opt} {\n\t$0\n}', 'if let', 'snip'],
  ],
  html: [
    ['div', '<div${1: class="${2:}"}>\n\t$0\n</div>', '<div>', 'snip'],
    ['button', '<button id="${1:id}">${2:Klik}</button>', '<button>', 'snip'],
    ['input', '<input type="${1:text}" id="${2:id}" placeholder="${3:}">', '<input>', 'snip'],
    ['a link', '<a href="${1:#}">${2:teks}</a>', '<a href>', 'snip'],
    ['ul li', '<ul>\n\t<li>$0</li>\n</ul>', '<ul><li>', 'snip'],
    ['img', '<img src="${1:img.png}" alt="${2:}">', '<img src alt>', 'snip'],
    ['script', '<script src="${1:app.js}"></script>', '<script src>', 'snip'],
  ],
  css: [
    ['display: flex', 'display: flex;', 'display: flex', 'snip'],
    ['display: grid', 'display: grid;', 'display: grid', 'snip'],
    ['margin', 'margin: ${1:0};', 'margin', 'snip'],
    ['padding', 'padding: ${1:0};', 'padding', 'snip'],
    ['border-radius', 'border-radius: ${1:4}px;', 'border-radius', 'snip'],
    ['position: absolute', 'position: absolute;\n${1:top}: 0;\n${2:left}: 0;', 'position: absolute', 'snip'],
  ],
  java: [
    ['System.out.println', 'System.out.println(${1:obj});', 'System.out.println(x)', 'fn'],
    ['main', 'public static void main(String[] args) {\n\t$0\n}', 'public static void main', 'snip'],
    ['class', 'public class ${1:Name} {\n\t$0\n}', 'class', 'snip'],
    ['for loop', 'for (int ${1:i} = 0; ${1:i} < ${2:n}; ${1:i}++) {\n\t$0\n}', 'for loop', 'snip'],
  ],
  go: [
    ['fmt.Println', 'fmt.Println(${1:obj})', 'fmt.Println(args)', 'fn'],
    ['func main', 'func main() {\n\t$0\n}', 'func main()', 'snip'],
    ['func', 'func ${1:name}(${2}) ${3} {\n\t$0\n}', 'func', 'snip'],
    ['if', 'if ${1:cond} {\n\t$0\n}', 'if', 'snip'],
    ['for', 'for ${1:i} := 0; ${1:i} < ${2:n}; ${1:i}++ {\n\t$0\n}', 'for', 'snip'],
  ],
  c: [
    ['printf', 'printf("${1:%s\\n}", ${2:val});', 'printf(format, ...)', 'fn'],
    ['#include', '#include <${1:stdio.h}>', '#include <...>', 'snip'],
    ['int main', 'int main(void) {\n\t$0\n\treturn 0;\n}', 'int main()', 'snip'],
  ],
  cpp: [
    ['std::cout', 'std::cout << ${1:val} << std::endl;', 'std::cout << ...', 'fn'],
    ['#include', '#include <${1:iostream}>', '#include <...>', 'snip'],
    ['int main', 'int main() {\n\t$0\n\treturn 0;\n}', 'int main()', 'snip'],
  ],
  shell: [
    ['echo', 'echo "${1:text}"', 'echo', 'fn'],
    ['if', 'if [ ${1:cond} ]; then\n\t$0\nfi', 'if … fi', 'snip'],
    ['for', 'for ${1:x} in ${2:list}; do\n\t$0\ndone', 'for … done', 'snip'],
  ],
  powershell: [
    ['Write-Host', 'Write-Host "${1:text}"', 'Write-Host', 'fn'],
    ['Get-ChildItem', 'Get-ChildItem ${1:Path}', 'Get-ChildItem', 'fn'],
    ['if', 'if (${1:cond}) {\n\t$0\n}', 'if', 'snip'],
    ['foreach', 'foreach (${1:$x} in ${2:$items}) {\n\t$0\n}', 'foreach', 'snip'],
  ],
};
// Signature help: tampilkan parameter saat manggil fungsi (tanda kurung).
const SIGNATURES = {
  javascript: {
    'console.log': [{ label: 'console.log(...data: any[]): void', parameters: [{ label: '...data' }] }],
    'console.warn': [{ label: 'console.warn(...data: any[]): void', parameters: [{ label: '...data' }] }],
    'fetch': [{ label: 'fetch(url: string, options?: object): Promise<Response>', parameters: [{ label: 'url: string' }, { label: 'options?: object' }] }],
    'setTimeout': [{ label: 'setTimeout(callback: Function, ms: number): number', parameters: [{ label: 'callback: Function' }, { label: 'ms: number' }] }],
    'setInterval': [{ label: 'setInterval(callback: Function, ms: number): number', parameters: [{ label: 'callback: Function' }, { label: 'ms: number' }] }],
    'JSON.parse': [{ label: 'JSON.parse(text: string): any', parameters: [{ label: 'text: string' }] }],
    'JSON.stringify': [{ label: 'JSON.stringify(value: any): string', parameters: [{ label: 'value: any' }] }],
    'document.querySelector': [{ label: 'document.querySelector(selector: string): Element', parameters: [{ label: 'selector: string' }] }],
    'document.getElementById': [{ label: 'document.getElementById(id: string): Element', parameters: [{ label: 'id: string' }] }],
    'map': [{ label: 'Array.map(callback: (value, index) => any): Array', parameters: [{ label: 'callback' }] }],
    'filter': [{ label: 'Array.filter(callback: (value) => boolean): Array', parameters: [{ label: 'callback' }] }],
    'reduce': [{ label: 'Array.reduce(callback, initialValue): any', parameters: [{ label: 'callback' }, { label: 'initialValue' }] }],
  },
  typescript: {},
  python: {
    'print': [{ label: 'print(*args, sep=" ", end="\\n")', parameters: [{ label: '*args' }, { label: 'sep=" "' }, { label: 'end="\\n"' }] }],
    'len': [{ label: 'len(obj) -> int', parameters: [{ label: 'obj' }] }],
    'range': [{ label: 'range(start, stop, step) -> range', parameters: [{ label: 'start' }, { label: 'stop' }, { label: 'step' }] }],
    'open': [{ label: "open(file, mode='r', encoding=None)", parameters: [{ label: 'file' }, { label: "mode='r'" }, { label: 'encoding=None' }] }],
    'str': [{ label: 'str(object) -> str', parameters: [{ label: 'object' }] }],
    'int': [{ label: 'int(x) -> int', parameters: [{ label: 'x' }] }],
  },
};
SIGNATURES.typescript = SIGNATURES.javascript;
function makeCompletionProvider() {
  return {
    triggerCharacters: ['.', '('],
    provideCompletionItems(model, position) {
      const word = model.getWordUntilPosition(position);
      const lang = model.getLanguageId();
      const range = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: word.startColumn, endColumn: word.endColumn };
      const suggestions = [];
      const list = API_SNIPPETS[lang] || [];
      list.forEach(([label, insert, detail, kind]) => {
        suggestions.push({
          label, kind: kind === 'fn' ? monaco.languages.CompletionItemKind.Function : monaco.languages.CompletionItemKind.Snippet,
          insertText: insert, insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          detail, range, filterText: label,
        });
      });
      // Kata dari file yang terbuka: ditangani opsi bawaan Monaco
      // wordBasedSuggestions: 'allDocuments' (tanpa provider tambahan).
      return { suggestions };
    },
  };
}
function makeSignatureProvider() {
  return {
    signatureHelpTriggerCharacters: ['(', ','],
    provideSignatureHelp(model, position) {
      const lang = model.getLanguageId();
      const map = SIGNATURES[lang];
      if (!map) return null;
      const line = model.getValueInRange({ startLineNumber: position.lineNumber, startColumn: 1, endLineNumber: position.lineNumber, endColumn: position.column });
      const m = line.match(/([A-Za-z_][\w.]*)\s*\([^()]*$/);
      if (!m) return null;
      const sigs = map[m[1]];
      if (!sigs) return null;
      const commas = (m[0].match(/,/g) || []).length;
      return {
        value: {
          signatures: sigs, activeSignature: 0,
          activeParameter: Math.min(commas, sigs[0].parameters.length - 1),
        },
        dispose() {},
      };
    },
  };
}
function disposeIntelliSense() {
  intelliDisposables.forEach((d) => { try { d.dispose(); } catch (e) {} });
  intelliDisposables = [];
}
function applyIntelliSenseSetting() {
  disposeIntelliSense();
  const on = !!settings.intellisense;
  const opts = { quickSuggestions: on, wordBasedSuggestions: on ? 'allDocuments' : 'off', suggestOnTriggerCharacters: on };
  if (editor) editor.updateOptions(opts);
  if (editorRight) editorRight.updateOptions(opts);
  if (on && typeof monaco !== 'undefined' && monacoReady) {
    const comp = makeCompletionProvider();
    const sig = makeSignatureProvider();
    INTELLI_LANGS.forEach((lang) => {
      try {
        intelliDisposables.push(monaco.languages.registerCompletionItemProvider(lang, comp));
        intelliDisposables.push(monaco.languages.registerSignatureHelpProvider(lang, sig));
      } catch (e) { /* bahasa tidak dikenal Monaco — lewati */ }
    });
  }
}

function bindEditorChanges(ed, pane) {
  ed.onDidChangeModelContent(() => {
    const tb = pane === 'left' ? activeTab() : tabs.find((x) => x.id === rightTabId);
    if (!tb) return;
    const v = ed.getModel().getValue();
    tb.draft = v; tb.dirty = (v !== tb.content); renderTabs(); renderStatus();
    if (pane === 'left') { scheduleOutline(); if (previewOn) scheduleMdPreview(); }
    // v2.5 Auto Save: simpan otomatis 1 dtk setelah berhenti mengetik.
    if (settings.autoSave && tb.dirty) {
      clearTimeout(autoSaveTimer);
      autoSaveTimer = setTimeout(() => { saveActiveTab(true); }, 1000);
    }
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
    quickSuggestions: settings.intellisense,
    wordBasedSuggestions: settings.intellisense ? 'allDocuments' : 'off',
    suggestOnTriggerCharacters: settings.intellisense,
  });
  bindEditorChanges(editorRight, 'right');
  editorRight.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => saveActiveTab());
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
  flashSaveMsg('Semua tersimpan');
}

// ---------- Markdown Preview (v1) ----------
function updateMdButton() {
  const tb = activeTab();
  $('btn-md-preview').classList.toggle('hidden', !(tb && tb.language === 'markdown'));
  if (!(tb && tb.language === 'markdown')) { previewOn = false; $('md-preview').classList.add('hidden'); }
}
function scheduleMdPreview() { clearTimeout(mdTimer); mdTimer = setTimeout(updateMdPreview, 300); }
let markedLoading = null;
function loadScriptOnce(src) {
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => res(); s.onerror = () => rej(new Error('gagal load ' + src));
    document.head.appendChild(s);
  });
}
function loadMarked() {
  if (window.marked) return Promise.resolve();
  if (markedLoading) return markedLoading;
  // v2.5: marked.js di-bundle LOKAL (src/vendor/) — tidak tergantung
  // internet. CDN jsDelivr dipakai hanya sebagai fallback kalau file
  // lokal gagal dimuat.
  markedLoading = loadScriptOnce('vendor/marked.min.js')
    .catch(() => loadScriptOnce('https://cdn.jsdelivr.net/npm/marked@15.0.12/marked.min.js'));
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
      head.innerHTML = fileIconSvg(path.split(/[\\/]/).pop()) + escapeHtml(path.replace(rootFolder, '').replace(/^[/\\]/, '')) + '<span class="cnt">' + ms.length + '</span>';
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
  $('history-filename').innerHTML = fileIconSvg(tb.name) + escapeHtml(tb.name);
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

// Feedback singkat di status bar ("Tersimpan", "Gagal simpan", "Zoom: 16", ...).
function flashSaveMsg(text) {
  const el = $('st-save-msg'); if (!el) return;
  el.textContent = text;
  clearTimeout(saveMsgTimer);
  saveMsgTimer = setTimeout(() => {
    el.textContent = settings.autoSave ? 'AutoSave' : '';
    saveMsgTimer = null;
  }, 2500);
}
function showWelcome() {
  if (!welcomeOpen) return;
  welcomeVisible = true;
  $('editor-empty').style.display = 'flex';
  $('crumbs').textContent = 'Welcome';
  renderTabs(); renderStatus();
}
function closeWelcome() {
  welcomeOpen = false; welcomeVisible = false;
  localStorage.setItem('luminacode.welcomeOpen', '0');
  $('editor-empty').style.display = 'none';
  renderTabs();
}
function openWelcomePage() {
  welcomeOpen = true;
  localStorage.setItem('luminacode.welcomeOpen', '1');
  showWelcome();
}
// Breadcrumbs yang bisa diklik: folder membuka folder itu di Explorer,
// file terakhir berikon + klik untuk fokus editor.
function renderCrumbs(tb) {
  const box = $('crumbs'); if (!box) return;
  box.innerHTML = '';
  if (!tb) { box.textContent = 'No file opened'; return; }
  const rel = (rootFolder ? tb.path.replace(rootFolder, '') : tb.path).replace(/^[/\\]/, '');
  const parts = rel.split(/[\\/]/).filter(Boolean);
  let acc = rootFolder || '';
  parts.forEach((seg, i) => {
    const isLast = i === parts.length - 1;
    if (i > 0) { const sep = document.createElement('span'); sep.className = 'crumb-sep'; sep.textContent = ' › '; box.appendChild(sep); }
    const el = document.createElement('span');
    el.className = 'crumb';
    if (isLast) {
      el.innerHTML = fileIconSvg(seg) + escapeHtml(seg);
      el.title = tb.path;
      el.onclick = () => { if (editor) editor.focus(); };
    } else {
      acc = acc.replace(/[/\\]$/, '') + '/' + seg;
      el.textContent = seg;
      el.title = 'Buka folder ' + seg + ' di Explorer';
      const target = acc;
      el.onclick = () => revealInTree(target);
    }
    box.appendChild(el);
  });
}
// Expand Explorer sampai ke folder target (untuk klik breadcrumb).
async function revealInTree(targetPath) {
  if (!rootFolder) return;
  showPanel('explorer');
  const rel = targetPath.replace(rootFolder, '').replace(/^[/\\]/, '');
  const parts = rel.split(/[\\/]/).filter(Boolean);
  let cur = $('tree');
  for (let i = 0; i < parts.length; i++) {
    const want = parts.slice(0, i + 1).join('/');
    let found = null;
    cur.querySelectorAll(':scope > .tree-item.dir').forEach((el) => {
      const p = (el.title || '').replace(rootFolder, '').replace(/^[/\\]/, '').replace(/\\/g, '/');
      if (p === want) found = el;
    });
    if (!found) return;
    const kids = found.nextSibling;
    if (!kids || !kids.classList || !kids.classList.contains('tree-children')) {
      found.click();
      await new Promise((r) => setTimeout(r, 120));
    }
    const after = found.nextSibling;
    if (after && after.classList && after.classList.contains('tree-children')) cur = after;
    else return;
  }
}
function showTab(t) {
  welcomeVisible = false;
  $('editor-empty').style.display = 'none';
  // RAM: Monaco TIDAK di-load saat startup — baru saat file pertama dibuka.
  if (!monacoReady) { if (!monacoLoading) { monacoLoading = true; initMonaco(); } pendingTab = t; return; }
  showTabInPane(t, 'left');
  editor.focus();
  renderCrumbs(t);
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
  // v2.5: tab "Welcome" yang bisa ditutup (×) seperti tab file.
  if (welcomeOpen) {
    const w = document.createElement('div');
    w.className = 'tab welcome-tab' + (welcomeVisible ? ' active' : '');
    w.innerHTML = '<span>Welcome</span><span class="close" title="Tutup Welcome">×</span>';
    w.onclick = (e) => {
      if (e.target.classList.contains('close')) { closeWelcome(); return; }
      showWelcome();
    };
    bar.appendChild(w);
  }
  tabs.forEach((t) => {
    const el = document.createElement('div');
    el.className = 'tab' + (t.id === activeTabId && !welcomeVisible ? ' active' : '');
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
// ---------- Save (Ctrl+S) — WAJIB VERIFIKASI v2.5 ----------
// saveActiveTab() menulis ke disk via command Rust `write_text_file`
// (bukan cuma menandai dirty=false), lalu update dot dirty di tab +
// status bar + flash feedback "Tersimpan"/"Gagal simpan". Dipanggil dari:
//  1) document keydown Ctrl+S, 2) editor.addCommand Monaco Ctrl+S,
//  3) menu File > Save, 4) Command Palette, 5) Auto Save (silent=true).
async function saveActiveTab(silent) {
  const t = activeTab(); if (!t || !editor) { if (!silent) flashSaveMsg('Tidak ada file aktif.'); return; }
  if (!t.dirty && !silent) { flashSaveMsg('Sudah tersimpan.'); return; }
  const v = t.draft != null ? t.draft : editor.getModel().getValue();
  try {
    await invoke('write_text_file', { path: t.path, content: v });
    t.content = v; t.dirty = false; t.draft = null; renderTabs(); renderStatus(); refreshGitInfo();
    if (!silent) flashSaveMsg('Tersimpan');
    else if (settings.autoSave) flashSaveMsg('AutoSave: tersimpan');
  } catch (e) {
    if (!silent) alert('Gagal simpan:\n' + e);
    flashSaveMsg('Gagal simpan');
  }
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
    if (next) showTab(next);
    else if (welcomeOpen) showWelcome();
    else { $('editor-empty').style.display = 'none'; $('crumbs').textContent = 'Tidak ada file terbuka'; }
  }
  renderTabs(); renderStatus();
}
async function closeAllTabs() {
  const ids = tabs.map((t) => t.id);
  for (const id of ids) { await closeTab(id); if (!tabs.find((t) => t.id === id)) continue; else break; }
  if (!tabs.length && welcomeOpen) showWelcome();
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
  // v2.5: jumlah masalah file aktif dari marker Monaco (error + warning).
  let problems = 0, errs = 0, warns = 0;
  if (t && monacoReady && editor) {
    try {
      const model = editor.getModel();
      if (model) {
        const markers = monaco.editor.getModelMarkers({ resource: model.uri });
        markers.forEach((m) => { if (m.severity === monaco.MarkerSeverity.Error) errs++; else if (m.severity === monaco.MarkerSeverity.Warning) warns++; });
        problems = errs + warns;
      }
    } catch (e) { /* Monaco belum siap — biarkan 0 */ }
  }
  const stErr = $('st-errors');
  stErr.textContent = problems ? (errs + ' Error · ' + warns + ' Warning') : '0 Problems';
  stErr.title = problems ? (errs + ' error, ' + warns + ' warning di file aktif — klik untuk lihat di panel Problems') : 'Problems';
  renderProblems();
  if (!saveMsgTimer) { const sm = $('st-save-msg'); if (sm) sm.textContent = settings.autoSave ? 'AutoSave' : ''; }
  // Judul jendela ala VS Code: "file — folder — LuminaCode".
  const title = (t ? t.name + (t.dirty ? ' ●' : '') + ' — ' : '') + (rootFolder ? fileName(rootFolder) + ' — ' : '') + 'LuminaCode';
  document.title = title;
  const wt = $('window-title'); if (wt) wt.textContent = title;
}
// Panel Problems: daftar marker Monaco file aktif (klik = lompat ke baris).
function renderProblems() {
  const box = $('problems-list'); if (!box) return;
  const t = activeTab();
  if (!t || !monacoReady || !editor) { box.textContent = 'No problems detected.'; return; }
  let markers = [];
  try { const model = editor.getModel(); if (model) markers = monaco.editor.getModelMarkers({ resource: model.uri }); } catch (e) {}
  if (!markers.length) { box.innerHTML = '<div class="hint" style="padding:8px">No problems detected.</div>'; return; }
  box.innerHTML = '';
  markers.forEach((m) => {
    const el = document.createElement('div');
    el.className = 'scm-item';
    const sev = m.severity === monaco.MarkerSeverity.Error ? 'D' : 'M';
    el.innerHTML = '<span class="st ' + sev + '">' + (sev === 'D' ? 'Error' : 'Warning') + '</span><span class="scm-name">' + escapeHtml(m.message) + ' — Ln ' + m.startLineNumber + '</span>';
    el.style.cursor = 'pointer';
    el.onclick = () => { window.goToLine(m.startLineNumber); if (editor) editor.setPosition({ lineNumber: m.startLineNumber, column: m.startColumn }); };
    box.appendChild(el);
  });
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
  addRecentFolder(path);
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

// ---------- v2.5: Zoom font, Zen Mode, Format, Go to Symbol, Shortcuts ----------
// Zoom font editor (Ctrl+= / Ctrl+- / Ctrl+0 reset). Mengubah fontSize
// settings (tersimpan) — berlaku untuk editor kiri + kanan.
function setFontSize(n, silent) {
  settings.fontSize = Math.min(30, Math.max(8, Math.round(n)));
  saveSettings(); applyEditorOptions(); syncSettingsForm();
  if (!silent) flashSaveMsg('Font editor: ' + settings.fontSize);
}
function zoomIn() { setFontSize(settings.fontSize + 1); }
function zoomOut() { setFontSize(settings.fontSize - 1); }
function zoomReset() { setFontSize(14); }
// Zen Mode (Ctrl+K Z): sembunyikan sidebar + Activity Bar + panel bawah +
// panel AI — hanya editor. Toggle lagi untuk kembali.
function toggleZenMode() {
  zenMode = !zenMode;
  document.body.classList.toggle('zen', zenMode);
  if (zenMode && editor) editor.focus();
  flashSaveMsg(zenMode ? 'Zen Mode ON (Ctrl+K Z untuk keluar)' : 'Zen Mode OFF');
}
function toggleSidebar() {
  const sb = $('sidebar');
  sb.classList.toggle('hidden');
  if (editor) { /* automaticLayout Monaco menyesuaikan sendiri */ }
}
function toggleBottomPanel() {
  const p = $('bottom-panel');
  const willShow = p.classList.contains('hidden');
  p.classList.toggle('hidden', !willShow);
  if (willShow) { showBottomTab('terminal'); ensureTerminal(); }
}
// Format Document: formatter BAWAAN Monaco per bahasa (JS/TS/JSON/CSS/HTML
// via language service Monaco). Bukan formatter buatan sendiri.
function formatDocument() {
  if (!editor) { flashSaveMsg('Buka file dulu.'); return; }
  const a = editor.getAction('editor.action.formatDocument');
  if (a) a.run();
  else flashSaveMsg('Formatter tidak tersedia untuk bahasa ini.');
}
// Go to Symbol (Ctrl+Shift+O): daftar simbol dari Outline file aktif,
// filter sambil mengetik, Enter/klik = lompat ke baris.
function openSymbolPalette() {
  const tb = activeTab();
  if (!tb) { alert('Buka file dulu.'); return; }
  $('symbol-filename').textContent = tb.name;
  const input = $('symbol-input');
  input.value = '';
  renderSymbolList('');
  $('symbol-modal').classList.remove('hidden');
  input.focus();
}
function renderSymbolList(q) {
  const tb = activeTab();
  const list = $('symbol-list'); if (!list || !tb) return;
  const txt = tb.draft != null ? tb.draft : tb.content;
  const items = computeOutline(txt, tb.language)
    .filter((it) => !q || it.name.toLowerCase().includes(q.toLowerCase()));
  list.innerHTML = '';
  if (!items.length) { list.innerHTML = '<div class="hint" style="padding:8px">Tidak ada simbol yang cocok.</div>'; return; }
  items.forEach((it, i) => {
    const el = document.createElement('div');
    el.className = 'cmd' + (i === 0 ? ' sel' : '');
    el.innerHTML = '<span class="k">' + escapeHtml(it.kind) + '</span><span>' + escapeHtml(it.name) + '</span><span class="ln">Ln ' + it.line + '</span>';
    el.onclick = () => { $('symbol-modal').classList.add('hidden'); window.goToLine(it.line); };
    list.appendChild(el);
  });
  list._items = items;
}
function closeSymbolPalette() { $('symbol-modal').classList.add('hidden'); if (editor) editor.focus(); }
// Daftar Keyboard Shortcuts (Ctrl+K Ctrl+S) — satu sumber kebenaran untuk
// semua shortcut di app; dipakai modal + (di README) dokumentasi.
const SHORTCUTS = [
  ['Umum', [
    ['Show All Commands', 'Ctrl+Shift+P / Ctrl+P'],
    ['Go to Line', 'Ctrl+G'],
    ['Go to Symbol', 'Ctrl+Shift+O'],
    ['Keyboard Shortcuts (daftar ini)', 'Ctrl+K Ctrl+S'],
    ['Color Theme', 'Ctrl+K Ctrl+T'],
    ['Zen Mode', 'Ctrl+K Z'],
  ]],
  ['File', [
    ['Simpan File (Ctrl+S)', 'Ctrl+S'],
    ['Simpan Semua File', 'Ctrl+Shift+S'],
    ['Buka File', 'Ctrl+O'],
    ['Buka Folder', 'Ctrl+K Ctrl+O'],
    ['Tutup Tab', 'Ctrl+W (tombol × di tab)'],
    ['Split Editor', 'Ctrl+\\'],
  ]],
  ['Edit', [
    ['Find', 'Ctrl+F'],
    ['Replace', 'Ctrl+H'],
    ['Format Document', 'Shift+Alt+F'],
    ['Undo / Redo', 'Ctrl+Z / Ctrl+Y'],
    ['Select All', 'Ctrl+A'],
  ]],
  ['Tampilan', [
    ['Zoom In / Zoom Out / Reset', 'Ctrl+= / Ctrl+- / Ctrl+0'],
    ['Toggle Terminal', 'Ctrl+`'],
    ['New Terminal', 'Ctrl+Shift+`'],
    ['Explorer / Search / Source Control / Run / Extensions', 'Ctrl+Shift+E / F / G / D / X'],
    ['Settings', 'Ctrl+,'],
    ['Toggle Primary Side Bar', 'Ctrl+B'],
    ['Toggle Secondary Side Bar (AI)', 'Ctrl+Alt+B'],
  ]],
];
function openShortcutsModal() {
  const box = $('shortcuts-list'); if (!box) return;
  box.innerHTML = '';
  SHORTCUTS.forEach(([group, rows]) => {
    const h = document.createElement('h4'); h.textContent = group; box.appendChild(h);
    rows.forEach(([label, keys]) => {
      const el = document.createElement('div');
      el.className = 'sc-row';
      el.innerHTML = '<span class="sc-label">' + escapeHtml(label) + '</span><span class="sc-keys">' + escapeHtml(keys) + '</span>';
      box.appendChild(el);
    });
  });
  $('shortcuts-modal').classList.remove('hidden');
}
function closeShortcutsModal() { $('shortcuts-modal').classList.add('hidden'); if (editor) editor.focus(); }

// ---------- Command Palette + Go to Line ----------
const COMMANDS = [
  { id: 'save', label: 'Simpan File (Ctrl+S)', run: () => saveActiveTab() },
  { id: 'saveall', label: 'Simpan Semua File (Ctrl+Shift+S)', run: saveAllTabs },
  { id: 'open-folder', label: 'Buka Folder…', run: openFolderFlow },
  { id: 'open-file', label: 'Buka File… (Ctrl+O)', run: openFileFlow },
  { id: 'new-file', label: 'File Baru (di folder aktif)', run: createNewFile },
  { id: 'close-tab', label: 'Tutup Tab Aktif', run: () => closeTab(activeTabId) },
  { id: 'close-all', label: 'Tutup Semua Tab', run: closeAllTabs },
  { id: 'welcome', label: 'Buka Welcome Page', run: openWelcomePage },
  { id: 'goto', label: 'Go to Line… (Ctrl+G)', run: openGoToLine },
  { id: 'symbol', label: 'Go to Symbol… (Ctrl+Shift+O)', run: openSymbolPalette },
  { id: 'find', label: 'Find (Ctrl+F)', run: () => { if (editor) { const a = editor.getAction('actions.find'); if (a) a.run(); } } },
  { id: 'replace', label: 'Replace (Ctrl+H)', run: () => { if (editor) { const a = editor.getAction('editor.action.startFindReplaceAction'); if (a) a.run(); } } },
  { id: 'format', label: 'Format Document (Shift+Alt+F)', run: formatDocument },
  { id: 'wrap', label: 'Toggle Word Wrap', run: () => { settings.wordWrap = !settings.wordWrap; saveSettings(); applyEditorOptions(); syncSettingsForm(); } },
  { id: 'minimap', label: 'Toggle Minimap', run: () => { settings.minimap = !settings.minimap; saveSettings(); applyEditorOptions(); syncSettingsForm(); } },
  { id: 'zoomin', label: 'Zoom In (Ctrl+=)', run: zoomIn },
  { id: 'zoomout', label: 'Zoom Out (Ctrl+-)', run: zoomOut },
  { id: 'zoomreset', label: 'Zoom Reset (Ctrl+0)', run: zoomReset },
  { id: 'zen', label: 'Toggle Zen Mode (Ctrl+K Z)', run: toggleZenMode },
  { id: 'sidebar', label: 'Toggle Primary Side Bar (Ctrl+B)', run: toggleSidebar },
  { id: 'panel', label: 'Toggle Panel Bawah', run: toggleBottomPanel },
  { id: 'secondary', label: 'Toggle Secondary Side Bar (AI)', run: () => toggleSecondary() },
  { id: 'autosave', label: 'Toggle Auto Save', run: () => { settings.autoSave = !settings.autoSave; saveSettings(); syncSettingsForm(); renderStatus(); flashSaveMsg(settings.autoSave ? 'Auto Save ON' : 'Auto Save OFF'); } },
  { id: 'intellisense', label: 'Toggle IntelliSense', run: () => { settings.intellisense = !settings.intellisense; saveSettings(); applyIntelliSenseSetting(); syncSettingsForm(); flashSaveMsg(settings.intellisense ? 'IntelliSense ON' : 'IntelliSense OFF'); } },
  { id: 'theme', label: 'Preferences: Color Theme', run: () => openPalette('Color Theme') },
  { id: 'theme-dark-modern', label: 'Color Theme: Dark Modern (vscode.dev)', run: () => applyTheme('dark-modern') },
  { id: 'theme-dark-plus', label: 'Color Theme: Dark+', run: () => applyTheme('dark-plus') },
  { id: 'theme-monokai', label: 'Color Theme: Monokai', run: () => applyTheme('monokai') },
  { id: 'theme-one-dark-pro', label: 'Color Theme: One Dark Pro', run: () => applyTheme('one-dark-pro') },
  { id: 'theme-solarized-dark', label: 'Color Theme: Solarized Dark', run: () => applyTheme('solarized-dark') },
  { id: 'theme-light-plus', label: 'Color Theme: Light+', run: () => applyTheme('light-plus') },
  { id: 'ai', label: 'Buka Panel AI', run: () => showPanel('ai') },
  { id: 'scm', label: 'Buka Panel Source Control', run: () => showPanel('scm') },
  { id: 'commit', label: 'Git Commit (dari kotak Message)', run: doCommit },
  { id: 'runfile', label: 'Run File Aktif', run: runActiveFile },
  { id: 'newterm', label: 'New Terminal (Ctrl+Shift+`)', run: newTerminal },
  { id: 'killterm', label: 'Kill Terminal', run: killTerminal },
  { id: 'termrestart', label: 'Restart Terminal', run: restartTerminal },
  { id: 'terminal', label: 'Toggle Terminal (Ctrl+`)', run: toggleTerminal },
  { id: 'settings', label: 'Buka Settings', run: () => showPanel('settings') },
  { id: 'shortcuts', label: 'Keyboard Shortcuts (Ctrl+K Ctrl+S)', run: openShortcutsModal },
  { id: 'split', label: 'Split Editor Right (Ctrl+\\)', run: toggleSplit },
  { id: 'mdpreview', label: 'Toggle Markdown Preview', run: toggleMdPreview },
  { id: 'history', label: 'Lihat Riwayat File', run: openHistory },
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
    ['Save', 'Ctrl+S', () => saveActiveTab()],
    ['Save All', 'Ctrl+Shift+S', saveAllTabs],
    ['—'],
    ['Close Tab', null, () => closeTab(activeTabId)],
    ['Close All Tabs', null, closeAllTabs],
    ['—'],
    ['Welcome Page', null, openWelcomePage],
  ],
  edit: [
    ['Undo', 'Ctrl+Z', () => editor && editor.trigger('menu', 'undo', null)],
    ['Redo', 'Ctrl+Y', () => editor && editor.trigger('menu', 'redo', null)],
    ['—'],
    ['Find', 'Ctrl+F', () => editor && editor.getAction('actions.find')?.run()],
    ['Replace', 'Ctrl+H', () => editor && editor.getAction('editor.action.startFindReplaceAction')?.run()],
    ['—'],
    ['Format Document', 'Shift+Alt+F', formatDocument],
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
    ['Toggle Primary Side Bar', 'Ctrl+B', toggleSidebar],
    ['Toggle Secondary Side Bar', 'Ctrl+Alt+B', () => toggleSecondary()],
    ['Toggle Panel', null, toggleBottomPanel],
    ['Zen Mode', 'Ctrl+K Z', toggleZenMode],
    ['—'],
    ['Zoom In', 'Ctrl+=', zoomIn],
    ['Zoom Out', 'Ctrl+-', zoomOut],
    ['Zoom Reset', 'Ctrl+0', zoomReset],
    ['—'],
    ['Toggle Word Wrap', null, () => { settings.wordWrap = !settings.wordWrap; saveSettings(); applyEditorOptions(); syncSettingsForm(); }],
    ['Toggle Minimap', null, () => { settings.minimap = !settings.minimap; saveSettings(); applyEditorOptions(); syncSettingsForm(); }],
    ['—'],
    ['Color Theme: Dark Modern', null, () => applyTheme('dark-modern')],
    ['Color Theme: Dark+', null, () => applyTheme('dark-plus')],
    ['Color Theme: Monokai', null, () => applyTheme('monokai')],
    ['Color Theme: One Dark Pro', null, () => applyTheme('one-dark-pro')],
    ['Color Theme: Solarized Dark', null, () => applyTheme('solarized-dark')],
    ['Color Theme: Light+', null, () => applyTheme('light-plus')],
  ],
  go: [
    ['Go to Line…', 'Ctrl+G', openGoToLine],
    ['Go to Symbol…', 'Ctrl+Shift+O', openSymbolPalette],
    ['Go to File…', 'Ctrl+P', () => openPalette()],
  ],
  run: [
    ['Run File', null, runActiveFile],
    ['Start Debugging', 'F5', runActiveFile],
  ],
  terminal: [
    ['New Terminal', 'Ctrl+Shift+`', newTerminal],
    ['Kill Terminal', null, killTerminal],
    ['Toggle Terminal', 'Ctrl+`', toggleTerminal],
    ['Restart Terminal', null, restartTerminal],
  ],
  help: [
    ['Show All Commands', null, () => openPalette()],
    ['Keyboard Shortcuts', 'Ctrl+K Ctrl+S', openShortcutsModal],
    ['About LuminaCode', null, () => alert('LuminaCode 2.5.12.2026\nEditor super ringan gaya VS Code (Tauri + Rust).\nReferensi tampilan: vscode.dev (Dark Modern).\nAI: 9router, 6 model CodePad.\nIntelliSense: provider Monaco (tanpa language server).\nmarked.js + xterm.js di-bundle lokal.')],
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
  $('set-autosave').checked = settings.autoSave;
  $('set-intellisense').checked = settings.intellisense;
  // Zoom bisa menghasilkan ukuran di luar opsi 12/14/16/18 — tambahkan
  // opsi dinamis supaya select selalu menampilkan ukuran aktif.
  const fsSel = $('set-fontsize');
  if (![...fsSel.options].some((o) => o.value === String(settings.fontSize))) {
    const o = document.createElement('option');
    o.value = String(settings.fontSize); o.textContent = String(settings.fontSize);
    fsSel.appendChild(o);
  }
  fsSel.value = String(settings.fontSize);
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
  settings.autoSave = $('set-autosave').checked;
  settings.intellisense = $('set-intellisense').checked;
  settings.fontSize = parseInt($('set-fontsize').value, 10) || 14;
  settings.theme = $('set-theme').value;
  saveSettings(); applyTheme(settings.theme); applyIntelliSenseSetting();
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
  // v2.5: xterm.js + CSS di-bundle LOKAL (src/vendor/) — tidak tergantung
  // internet. CDN jsDelivr dipakai hanya sebagai fallback.
  xtermLoading = (async () => {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = 'vendor/xterm.css';
    document.head.appendChild(css);
    try { await loadScriptOnce('vendor/xterm.js'); }
    catch (e) {
      css.href = 'https://cdn.jsdelivr.net/npm/xterm@5.3.0/css/xterm.css';
      await loadScriptOnce('https://cdn.jsdelivr.net/npm/xterm@5.3.0/lib/xterm.js');
    }
  })();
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
    await invoke('term_start', { cwd: rootFolder || null, shell: termShell });
    termStarted = true; termExited = false;
    const sel = $('term-shell'); if (sel) sel.value = termShell;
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
// v2.5: New Terminal = matikan sesi lama, buka sesi baru (shell aktif).
// Kill Terminal = matikan sesi; xterm tetap tampil dengan pesan.
function newTerminal() {
  const panel = $('bottom-panel');
  if (panel.classList.contains('hidden')) { panel.classList.remove('hidden'); showBottomTab('terminal'); }
  if (xterm) xterm.clear();
  termStarted = false;
  invoke('term_kill').catch(() => {});
  ensureTerminal();
  if (xterm) xterm.focus();
}
function killTerminal() {
  termStarted = false;
  invoke('term_kill').catch(() => {});
  if (xterm) xterm.write('\r\n[terminal dimatikan — klik + New untuk membuka terminal baru]\r\n');
}
function setTermShell(shell) {
  termShell = shell === 'cmd' ? 'cmd' : 'powershell';
  localStorage.setItem('luminacode.termShell', termShell);
  const sel = $('term-shell'); if (sel) sel.value = termShell;
  if (termStarted || xterm) restartTerminal();
}
function logOutput(text) {
  const box = $('output-log'); if (!box) return;
  box.textContent += text + (String(text).endsWith('\n') ? '' : '\n');
  if (box.textContent.length > 200000) box.textContent = box.textContent.slice(-150000);
  box.scrollTop = box.scrollHeight;
}

// ---------- Source Control (panel baru v1.1, v2.5: stage/unstage/discard/diff) ----------
// Klik nama file = lihat diff. Tombol + = stage, − = unstage, × = discard
// (buang perubahan, pakai confirm). Tombol "Stage All" di subhead Changes.
function scmItemEl(f, st, staged) {
  const el = document.createElement('div');
  el.className = 'scm-item';
  el.innerHTML = '<span class="st ' + st + '">' + st + '</span>' + fileIconSvg(f.split(/[\\/]/).pop()) + '<span class="scm-name">' + escapeHtml(f) + '</span>';
  el.title = f + ' — klik untuk lihat diff';
  const nameSpan = el.querySelector('.scm-name');
  nameSpan.onclick = () => openDiffModal(f);
  el.ondblclick = () => openFile(rootFolder.replace(/[/\\]$/, '') + '/' + f);
  const mkBtn = (label, title, fn) => {
    const b = document.createElement('button');
    b.className = 'scm-act'; b.textContent = label; b.title = title;
    b.onclick = (e) => { e.stopPropagation(); fn(); };
    el.appendChild(b);
    return b;
  };
  if (staged) mkBtn('−', 'Unstage file ini', () => gitFileAction('git_unstage_file', f, 'Unstage'));
  else mkBtn('+', 'Stage file ini', () => gitFileAction('git_stage_file', f, 'Stage'));
  mkBtn('×', 'Discard — buang perubahan file ini (tidak bisa dibatalkan)', async () => {
    if (!confirm('Buang SEMUA perubahan di ' + f + '?\nFile dikembalikan ke kondisi commit terakhir. Tidak bisa dibatalkan.')) return;
    await gitFileAction('git_discard_file', f, 'Discard');
    // File yang di-discard mungkin sedang terbuka — reload dari disk.
    const tb = tabs.find((x) => x.path.replace(/\\/g, '/').endsWith('/' + f) || x.path === f);
    if (tb) { try { tb.content = await invoke('read_text_file', { path: tb.path }); tb.draft = null; tb.dirty = false; if (tb.id === activeTabId) showTab(tb); renderTabs(); renderStatus(); } catch (e) {} }
  });
  return el;
}
async function gitFileAction(cmd, file, label) {
  try {
    await invoke(cmd, { root: rootFolder, file });
    $('scm-status').textContent = label + ' berhasil: ' + file;
    await refreshGitInfo();
  } catch (e) {
    $('scm-status').textContent = label + ' gagal: ' + e;
    alert(label + ' gagal:\n' + e);
  }
}
// Diff sederhana: baris + hijau (klik = lompat ke baris itu), − merah,
// @@ hunk biru. Nomor baris baru dihitung dari header hunk.
function openDiffModal(file) {
  if (!rootFolder) return;
  $('diff-filename').textContent = file;
  const body = $('diff-body');
  body.innerHTML = '<div class="hint">Memuat diff…</div>';
  $('diff-modal').classList.remove('hidden');
  invoke('git_diff_file', { root: rootFolder, file }).then((d) => {
    body.innerHTML = '';
    const sections = [];
    if (d.staged) sections.push(['Staged', d.staged]);
    if (d.unstaged) sections.push(['Unstaged', d.unstaged]);
    if (!sections.length) {
      body.innerHTML = '<div class="hint" style="padding:8px">Tidak ada diff untuk file ini (file baru / untracked — buka file untuk melihat isinya).</div>';
      return;
    }
    sections.forEach(([title, text]) => {
      const h = document.createElement('div');
      h.className = 'scm-subhead'; h.textContent = title;
      body.appendChild(h);
      let newLine = 0;
      text.split('\n').forEach((ln) => {
        const m = ln.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
        if (m) { newLine = parseInt(m[1], 10); }
        const el = document.createElement('div');
        let cls = 'ctx';
        if (ln.startsWith('+++') || ln.startsWith('---')) cls = 'ctx';
        else if (ln.startsWith('+')) { cls = 'add'; el.dataset.line = String(newLine); newLine++; }
        else if (ln.startsWith('-')) cls = 'del';
        else if (ln.startsWith('@@')) cls = 'hunk';
        else if (newLine > 0) newLine++;
        el.className = 'diff-line ' + cls;
        el.textContent = ln;
        if (cls === 'add' && el.dataset.line) {
          el.title = 'Klik untuk lompat ke baris ' + el.dataset.line;
          el.onclick = async () => {
            $('diff-modal').classList.add('hidden');
            await openFile(rootFolder.replace(/[/\\]$/, '') + '/' + file);
            window.goToLine(parseInt(el.dataset.line, 10));
          };
        }
        body.appendChild(el);
      });
    });
  }).catch((e) => { body.innerHTML = '<div class="hint">Gagal baca diff: ' + escapeHtml(String(e)) + '</div>'; });
}
async function renderScm() {
  const ch = $('scm-changes'); if (!ch) return;
  if (!rootFolder) { ch.innerHTML = '<div class="hint" style="padding:4px">Buka folder dulu.</div>'; $('scm-graph').innerHTML = ''; return; }
  if (!gitState) { ch.innerHTML = '<div class="hint" style="padding:4px">Memuat status git...</div>'; return; }
  const list = gitState.changed || [];
  const stagedFlags = gitState.changed_staged || [];
  ch.innerHTML = '';
  const staged = list.filter((_, i) => stagedFlags[i]);
  const unstaged = list.filter((_, i) => !stagedFlags[i]);
  if (!list.length) { ch.innerHTML = '<div class="hint" style="padding:4px">Tidak ada perubahan.</div>'; }
  else {
    if (staged.length) {
      const h = document.createElement('div');
      h.className = 'scm-subhead'; h.textContent = 'Staged Changes (' + staged.length + ')';
      ch.appendChild(h);
      staged.forEach((f) => { const i = list.indexOf(f); ch.appendChild(scmItemEl(f, (gitState.changed_status && gitState.changed_status[i]) || 'M', true)); });
    }
    const h2 = document.createElement('div');
    h2.className = 'scm-subhead';
    h2.innerHTML = 'Changes (' + unstaged.length + ')' + (unstaged.length ? '<button class="scm-act" id="btn-stage-all" title="Stage semua file yang berubah">Stage All</button>' : '');
    ch.appendChild(h2);
    unstaged.forEach((f) => { const i = list.indexOf(f); ch.appendChild(scmItemEl(f, (gitState.changed_status && gitState.changed_status[i]) || 'M', false)); });
    const sa = $('btn-stage-all');
    if (sa) sa.onclick = async () => {
      for (const f of unstaged) { try { await invoke('git_stage_file', { root: rootFolder, file: f }); } catch (e) { $('scm-status').textContent = 'Stage All gagal di ' + f + ': ' + e; break; } }
      $('scm-status').textContent = 'Semua perubahan di-stage.';
      await refreshGitInfo();
    };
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
$('btn-term-new').onclick = newTerminal;
$('btn-term-kill').onclick = killTerminal;
$('term-shell').onchange = (e) => setTermShell(e.target.value);
$('st-errors').onclick = () => { const p = $('bottom-panel'); if (p.classList.contains('hidden')) p.classList.remove('hidden'); showBottomTab('problems'); renderProblems(); };
$('btn-welcome-close').onclick = closeWelcome;
$('btn-diff-close').onclick = () => $('diff-modal').classList.add('hidden');
$('diff-modal').addEventListener('click', (e) => { if (e.target.id === 'diff-modal') $('diff-modal').classList.add('hidden'); });
$('btn-shortcuts-close').onclick = closeShortcutsModal;
$('shortcuts-modal').addEventListener('click', (e) => { if (e.target.id === 'shortcuts-modal') closeShortcutsModal(); });
$('btn-symbol-close').onclick = closeSymbolPalette;
$('symbol-modal').addEventListener('click', (e) => { if (e.target.id === 'symbol-modal') closeSymbolPalette(); });
$('symbol-input').addEventListener('input', (e) => renderSymbolList(e.target.value));
$('symbol-input').addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeSymbolPalette();
  if (e.key === 'Enter') {
    const items = $('symbol-list')._items || [];
    if (items[0]) { closeSymbolPalette(); window.goToLine(items[0].line); }
  }
});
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
$('w-walk-keys').onclick = openShortcutsModal;
$('w-walk-whatsnew').onclick = () => openPalette();
$('btn-goto-go').onclick = () => { const n = parseInt($('goto-input').value, 10); closeGoToLine(); if (!isNaN(n)) window.goToLine(n); };
$('btn-goto-cancel').onclick = closeGoToLine;
$('goto-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btn-goto-go').click(); if (e.key === 'Escape') closeGoToLine(); });

let ctrlK = false;
document.addEventListener('keydown', (e) => {
  const mod = e.ctrlKey || e.metaKey;
  if (ctrlK && (e.key === 't' || e.key === 'T')) { e.preventDefault(); ctrlK = false; openPalette('Color Theme'); return; }
  if (ctrlK && (e.key === 'o' || e.key === 'O')) { e.preventDefault(); ctrlK = false; openFolderFlow(); return; }
  if (ctrlK && (e.key === 's' || e.key === 'S')) { e.preventDefault(); ctrlK = false; openShortcutsModal(); return; }
  if (ctrlK && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); ctrlK = false; toggleZenMode(); return; }
  if (mod && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); ctrlK = true; setTimeout(() => { ctrlK = false; }, 1200); return; }
  if (mod && e.shiftKey && (e.key === 'P' || e.key === 'p')) { e.preventDefault(); openPalette(); }
  else if (mod && e.shiftKey && (e.key === 'E' || e.key === 'e')) { e.preventDefault(); showPanel('explorer'); }
  else if (mod && e.shiftKey && (e.key === 'F' || e.key === 'f')) { e.preventDefault(); showPanel('search'); $('search-input').focus(); }
  else if (mod && e.shiftKey && (e.key === 'G' || e.key === 'g')) { e.preventDefault(); showPanel('scm'); }
  else if (mod && e.shiftKey && (e.key === 'D' || e.key === 'd')) { e.preventDefault(); showPanel('run'); }
  else if (mod && e.shiftKey && (e.key === 'X' || e.key === 'x')) { e.preventDefault(); showPanel('extensions'); }
  else if (mod && e.shiftKey && (e.key === 'O' || e.key === 'o')) { e.preventDefault(); openSymbolPalette(); }
  else if (mod && e.shiftKey && (e.key === 'S' || e.key === 's')) { e.preventDefault(); saveAllTabs(); }
  else if (mod && e.shiftKey && e.key === '`') { e.preventDefault(); newTerminal(); }
  else if (mod && e.shiftKey && e.altKey && (e.key === 'F' || e.key === 'f')) { e.preventDefault(); formatDocument(); }
  else if (mod && (e.key === 'g' || e.key === 'G')) { e.preventDefault(); openGoToLine(); }
  else if (mod && (e.key === 'o' || e.key === 'O')) { e.preventDefault(); openFileFlow(); }
  else if (mod && (e.key === 's' || e.key === 'S')) { e.preventDefault(); saveActiveTab(); }
  else if (mod && (e.key === 'p' || e.key === 'P')) { e.preventDefault(); openPalette(); }
  else if (mod && (e.key === 'b' || e.key === 'B') && !e.shiftKey && !e.altKey) { e.preventDefault(); toggleSidebar(); }
  else if (mod && e.altKey && (e.key === 'b' || e.key === 'B')) { e.preventDefault(); toggleSecondary(); }
  else if (mod && (e.key === '=' || e.key === '+')) { e.preventDefault(); zoomIn(); }
  else if (mod && e.key === '-') { e.preventDefault(); zoomOut(); }
  else if (mod && e.key === '0') { e.preventDefault(); zoomReset(); }
  else if (mod && (e.key === 'f' || e.key === 'F')) { e.preventDefault(); if (editor) { const a = editor.getAction('actions.find'); if (a) a.run(); } }
  else if (mod && (e.key === 'h' || e.key === 'H')) { e.preventDefault(); if (editor) { const a = editor.getAction('editor.action.startFindReplaceAction'); if (a) a.run(); } }
  else if (mod && e.key === '\\') { e.preventDefault(); toggleSplit(); }
  else if (mod && e.key === ',') { e.preventDefault(); showPanel('settings'); }
  else if (e.key === '`' && e.ctrlKey) { e.preventDefault(); toggleTerminal(); }
});

// ---------- Init ----------
const APP_VERSION = '2.5.12.2026';
document.documentElement.dataset.theme = settings.theme;
$('welcome-version').textContent = APP_VERSION;
$('shortcuts-version').textContent = APP_VERSION;
syncSettingsForm();
renderRecentFolders();
// initMonaco() TIDAK dipanggil di sini — lazy saat file pertama dibuka (hemat RAM startup).
if (rootFolder) setRootFolder(rootFolder);
if (!tabs.length && welcomeOpen) showWelcome();
if (!settings.baseUrl) $('ai-status').textContent = 'Isi Base URL + API key 9router di Settings dulu.';
