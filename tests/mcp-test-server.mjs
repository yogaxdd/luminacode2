#!/usr/bin/env node
/* Server MCP kecil untuk tes (stdio, JSON-RPC 2.0 newline-delimited).
   Dipakai DUA tes sungguhan di v2.8:
   1) tests/mcp-protocol-test.mjs — client Node menembak server ini.
   2) src-tauri/src/mcp.rs #[cfg(test)] — client Rust (cargo test)
      menembak server ini (command: node ../../tests/mcp-test-server.mjs).
   Protokol: initialize -> notifications/initialized -> tools/list ->
   tools/call. Tools: echo {text} dan add {a, b}.
   BUKAN bagian dari app — hanya alat tes, jangan di-bundle ke exe.
*/
import readline from 'node:readline';

const TOOLS = [
  {
    name: 'echo',
    description: 'Mengembalikan teks yang dikirim.',
    inputSchema: {
      type: 'object',
      properties: { text: { type: 'string' } },
      required: ['text'],
    },
  },
  {
    name: 'add',
    description: 'Menjumlahkan dua angka.',
    inputSchema: {
      type: 'object',
      properties: { a: { type: 'number' }, b: { type: 'number' } },
      required: ['a', 'b'],
    },
  },
];

function send(obj) {
  process.stdout.write(JSON.stringify(obj) + '\n');
}

const rl = readline.createInterface({ input: process.stdin, terminal: false });
rl.on('line', (line) => {
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  if (msg.method === 'notifications/initialized') return; // notifikasi, tanpa balasan
  if (msg.method === 'initialize') {
    send({
      jsonrpc: '2.0', id: msg.id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'luminacode-mcp-test', version: '1.0.0' },
      },
    });
    return;
  }
  if (msg.method === 'tools/list') {
    send({ jsonrpc: '2.0', id: msg.id, result: { tools: TOOLS } });
    return;
  }
  if (msg.method === 'tools/call') {
    const name = msg.params && msg.params.name;
    const args = (msg.params && msg.params.arguments) || {};
    let text;
    if (name === 'echo') text = String(args.text ?? '');
    else if (name === 'add') text = String(Number(args.a ?? 0) + Number(args.b ?? 0));
    else {
      send({ jsonrpc: '2.0', id: msg.id, error: { code: -32602, message: 'Tool tidak dikenal: ' + name } });
      return;
    }
    send({
      jsonrpc: '2.0', id: msg.id,
      result: { content: [{ type: 'text', text }], isError: false },
    });
    return;
  }
  send({ jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: 'Method tidak dikenal: ' + msg.method } });
});
