import fs from 'node:fs';
import WebSocket from 'ws';
const PORT = 9347;
const tabs = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = tabs.find(t => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl.replace('ws://127.0.0.1/', `ws://127.0.0.1:${PORT}/`));
let id = 0; const pending = new Map();
ws.on('message', raw => { const m = JSON.parse(String(raw)); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise(r => { const mid = ++id; pending.set(mid, r); ws.send(JSON.stringify({ id: mid, method, params })); });
await new Promise(r => ws.on('open', r));
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 420, height: 640, deviceScaleFactor: 1, mobile: true });
await send('Page.navigate', { url: process.argv[2] });
await new Promise(r => setTimeout(r, 1200));
if (process.argv[4]) {
  const r = await send('Runtime.evaluate', { expression: process.argv[4], returnByValue: true });
  console.log('eval:', JSON.stringify(r.result && r.result.result ? r.result.result.value : r.result));
  await new Promise(r => setTimeout(r, 1200));
}
const shot = await send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync(process.argv[3], Buffer.from(shot.result.data, 'base64'));
console.log('saved', process.argv[3]);
ws.close();
