import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// 用法：先啟動 python3 -m http.server 8765，再執行
//   node scripts/screenshot.mjs [網址] [輸出檔] [light|dark]
// 會用無頭 Chrome 開啟工具、載入 examples/ 的三個範例檔，輸出 2560×1600 的截圖。
const url = process.argv[2] || 'http://localhost:8765/';
const out = process.argv[3] || 'docs/assets/screenshot.png';
const scheme = process.argv[4] || 'light';
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const profile = mkdtempSync(join(tmpdir(), 'subproof-shot-'));
const chrome = spawn(CHROME,
  ['--headless=new', '--remote-debugging-port=9333', `--user-data-dir=${profile}`, '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws;
for (let i = 0; i < 50; i++) {
  try { const t = await (await fetch('http://127.0.0.1:9333/json')).json(); const p = t.find(x => x.type === 'page'); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch {}
  await sleep(200);
}
await new Promise(r => ws.onopen = r);
let id = 0; const pend = {};
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; } };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 2, mobile: false });
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
await send('Page.enable');
await send('Page.navigate', { url });
await sleep(1500);
const r = await send('Runtime.evaluate', { awaitPromise: true, expression: `(async () => {
  localStorage.clear();
  const names = ['example.m4a','example.srt','example.review.json'];
  const files = await Promise.all(names.map(async n => { const b = await (await fetch('examples/'+n)).blob(); return new File([b], n, {type: b.type}); }));
  await window.subproof.handleFiles(files);
  document.querySelector('#video').pause();
  return 'ok';
})()` });
if (r.result?.result?.value !== 'ok') { console.error('載入範例檔失敗', JSON.stringify(r)); chrome.kill(); process.exit(1); }
await sleep(3500); // 等 toast 消失
const s = await send('Page.captureScreenshot', { format: 'png' });
writeFileSync(out, Buffer.from(s.result.data, 'base64'));
ws.close(); chrome.kill();
console.log(`已輸出 ${out}`);
await sleep(500); rmSync(profile, { recursive: true, force: true });
process.exit(0);
