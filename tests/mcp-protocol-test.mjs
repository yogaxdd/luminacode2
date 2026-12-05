#!/usr/bin/env node
/* Tes protokol MCP (Node) — client JSON-RPC stdio menembak server tes
   tests/mcp-test-server.mjs secara sungguhan: initialize, tools/list,
   tools/call echo + add. Jalan: node mcp-protocol-test.mjs
   (Validasi server tes + protokolnya; client Rust-nya dites terpisah
   lewat `cargo test` di src-tauri — modul mcp.rs, tes yang sama.)
*/
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import readline from 'node:readline';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)));
const server = spawn(process.execPath, [path.join(ROOT, 'mcp-test-server.mjs')], { stdio: ['pipe', 'pipe', 'inherit'] });
const rl = readline.createInterface({ input: server.stdout, terminal: false });
const pending = new Map();
let nextId = 1;
const buf = [];
rl.on('line', (line) => {
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  if (msg.id != null && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  else buf.push(msg);
});
function call(method, params) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout ' + method)), 10000);
    pending.set(id, (msg) => {
      clearTimeout(timer);
      if (msg.error) reject(new Error(method + ' error: ' + msg.error.message));
      else resolve(msg.result);
    });
    server.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
}
function notify(method) {
  server.stdin.write(JSON.stringify({ jsonrpc: '2.0', method }) + '\n');
}

let passed = 0;
function ok(cond, label) {
  if (!cond) { console.error('  FAIL ' + label); server.kill(); process.exit(1); }
  passed++;
  console.log('  ok  ' + label);
}

const init = await call('initialize', {
  protocolVersion: '2024-11-05', capabilities: {},
  clientInfo: { name: 'LuminaCode', version: '2.8.12.2026' },
});
ok(init && init.protocolVersion === '2024-11-05', 'initialize -> protocolVersion 2024-11-05');
ok(init.serverInfo && init.serverInfo.name === 'luminacode-mcp-test', 'initialize -> serverInfo benar');
notify('notifications/initialized');
const list = await call('tools/list', {});
ok(Array.isArray(list.tools) && list.tools.some((t) => t.name === 'echo'), 'tools/list -> ada tool echo');
ok(list.tools.some((t) => t.name === 'add'), 'tools/list -> ada tool add');
const echo = await call('tools/call', { name: 'echo', arguments: { text: 'halo' } });
ok(echo.content && echo.content[0].text === 'halo', 'tools/call echo {"text":"halo"} -> "halo"');
const add = await call('tools/call', { name: 'add', arguments: { a: 2, b: 3 } });
ok(add.content && add.content[0].text === '5', 'tools/call add {a:2,b:3} -> "5"');
let errOk = false;
try { await call('tools/call', { name: 'tidak-ada', arguments: {} }); }
catch (e) { errOk = /tidak dikenal/i.test(e.message); }
ok(errOk, 'tools/call tool tidak dikenal -> error JSON-RPC (bukan hang)');
server.kill();
console.log(`\n${passed} tes protokol MCP lolos`);
process.exit(0);
