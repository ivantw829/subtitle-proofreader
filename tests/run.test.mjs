// 用無頭 Chrome 開啟 index.html 執行自動測試，不需要安裝任何套件。
// 用法：node --test tests/run.test.mjs（需要 Node.js 22 以上與 Google Chrome，可用 CHROME 指定路徑）
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = new URL('../', import.meta.url);
const read = p => readFileSync(new URL(p, root), 'utf8');
const CHROME = process.env.CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
const sleep = ms => new Promise(r => setTimeout(r, ms));
let server, chrome, profile, ws, origin, id = 0;
const pending = new Map();

const send = (method, params = {}) => new Promise((resolve, reject) => {
  pending.set(++id, m => m.error ? reject(new Error(m.error.message)) : resolve(m.result));
  ws.send(JSON.stringify({ id, method, params }));
});
// 在頁面裡執行函式，參數與回傳值都以 JSON 傳遞
async function run(fn, ...args) {
  const r = await send('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
const srt = (...texts) => texts.map((t, i) => `${i + 1}\n00:00:0${i + 1},000 --> 00:00:0${i + 2},000\n${t}\n`).join('\n');

before(async () => {
  assert.ok(CHROME, '找不到 Google Chrome，請用 CHROME 環境變數指定路徑');
  server = createServer((_, res) => { res.setHeader('content-type', 'text/html; charset=utf-8'); res.end(read('index.html')); });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  origin = `http://127.0.0.1:${server.address().port}/`;
  profile = mkdtempSync(join(tmpdir(), 'subproof-test-'));
  chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
  const portFile = join(profile, 'DevToolsActivePort');
  let page;
  for (let i = 0; i < 100 && !page; i++) {
    await sleep(200);
    try {
      const port = readFileSync(portFile, 'utf8').split('\n')[0];
      page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page');
    } catch {}
  }
  assert.ok(page, 'Chrome 沒有啟動');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r => { ws.onopen = r; });
  ws.onmessage = e => { const m = JSON.parse(e.data); pending.get(m.id)?.(m); pending.delete(m.id); };
});
after(async () => {
  server?.close();
  if (chrome) {
    const exited = new Promise(r => chrome.once('exit', r));
    if (ws) send('Browser.close').catch(() => {}); else chrome.kill();
    await Promise.race([exited, sleep(5000)]);
    chrome.kill();
  }
  ws?.close();
  // Chrome 的子程序可能還在寫入暫存資料夾，清不掉不影響測試結果
  if (profile) try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
});
beforeEach(async () => {
  const marker = ++id;
  if (await run(() => location.protocol === 'http:')) await run(m => { S.key = ''; clearTimeout(save._t); localStorage.clear(); window.oldPage = m; }, marker);
  await send('Page.navigate', { url: origin });
  for (let i = 0; i < 100; i++) {
    await sleep(50);
    try { if (await run(() => !!window.subproof && !window.oldPage)) break; } catch {}
  }
  await run(() => { window.asked = []; window.answers = []; window.confirm = m => { asked.push(m); return answers.shift() ?? true; }; });
});

test('範例字幕沒有修改時，匯出內容與原檔相同', async () => {
  const text = read('examples/example.srt');
  const out = await run(t => { loadSRT('e.srt', t); return buildSRT(); }, text);
  assert.equal(out.trim(), text.replace(/\r\n/g, '\n').trim());
});

test('字幕中間的空行與後面的文字會保留', async () => {
  const text = srt('第一行\n\n第二行', '下一句');
  const out = await run(t => { loadSRT('e.srt', t); return { n: S.cues.length, out: buildSRT() }; }, text);
  assert.deepEqual(out, { n: 2, out: text });
});

test('SRT 容錯：BOM、CRLF、缺序號、少空行、空白句、純數字句', async () => {
  const parse = t => run(x => parseSRT(x).map(c => [c.num, c.text]), t);
  assert.deepEqual(await parse('\ufeff' + srt('甲', '乙').replace(/\n/g, '\r\n')), [[1, '甲'], [2, '乙']]);
  assert.deepEqual(await parse('00:01,000 --> 00:02,000\n100\n\n00:02,000 --> 00:03,000\n乙'), [[1, '100'], [2, '乙']]);
  assert.deepEqual(await parse('1\n00:00:01,000 --> 00:00:02,000\n甲\n2\n00:00:02,000 --> 00:00:03,000\n乙'), [[1, '甲'], [2, '乙']]);
  assert.deepEqual(await parse(srt('', '100', 'a --> b')), [[1, ''], [2, '100'], [3, 'a --> b']]);
});

test('JSON 前後有含括號的說明文字也讀得到', async () => {
  const json = JSON.stringify({ version: 1, items: [{ index: 1, note: '有 } 和 ] 和 \\" 的說明' }] }, null, 2);
  const get = t => run(x => { const d = extractJSON(x); return (d.items || d)[0].index; }, t);
  assert.equal(await get(json), 1);
  assert.equal(await get(`12：[音樂] → [掌聲]\n[12] 改了 {人名}\n\`\`\`json\n${json}\n\`\`\`\n以上 [完]`), 1);
  assert.equal(await get('清單 [1]：\n[{"index": 1}]'), 1);
  const err = await run(() => ['沒有 JSON [音樂]', 'null', '{"items":[{"index":1,"candidates":[]},'].map(t => { try { extractJSON(t); return '沒有報錯'; } catch (e) { return e.message; } }));
  assert.deepEqual(err, Array(3).fill('不是有效的 JSON'));
});

test('JSON 文字欄位是數字時不會中斷', async () => {
  const r = await run(t => {
    loadSRT('e.srt', t);
    loadJSON('e.json', '[{"index":1,"original":100,"target":100,"suggestion":101,"candidates":[102],"note":5}]');
    applySuggestion();
    return S.cues[0].text;
  }, srt('100'));
  assert.equal(r, '101');
});

const mergeJSON = JSON.stringify([{ index: 1, type: 'merge', suggestion: '我們希望政府正視' }]);
test('採用合併建議會真的合併，不會重複下一句，也可以拆回來', async () => {
  const r = await run((t, j) => {
    loadSRT('e.srt', t); loadJSON('e.json', j); applySuggestion();
    const merged = S.cues.map(c => c.text); revert();
    return { merged, back: S.cues.map(c => c.text) };
  }, srt('我們希忘', '政府正視'), mergeJSON);
  assert.deepEqual(r, { merged: ['我們希望政府正視'], back: ['我們希忘', '政府正視'] });
});

test('合併不會蓋掉已經改好的字，預覽與結果一致', async () => {
  const r = await run((t, j) => {
    loadSRT('e.srt', t); loadJSON('e.json', j);
    focusCue(1); setText('政府正視它'); focusCue(0);
    const preview = $('.rv.merge .txt').textContent; mergeNext();
    return { preview, text: S.cues[0].text };
  }, srt('我們希忘', '政府正是'), mergeJSON);
  assert.deepEqual(r, { preview: '我們希忘 政府正視它', text: '我們希忘 政府正視它' });
});

test('連續合併：沒改過用 AI 整句，改過就保留修改，存檔還原後也一樣', async () => {
  const items = JSON.stringify([{ index: 1, type: 'merge', suggestion: '甲乙' }, { index: 2, type: 'merge', suggestion: '乙丙' }]);
  const go = edit => run((t, j, edit) => {
    answers = [true]; loadSRT('e' + edit + '.srt', t); loadJSON('e.json', j);
    if (edit) { focusCue(1); setText('乙改'); focusCue(0); }
    mergeNext(); restoreSnapshot(JSON.parse(JSON.stringify(snapshot()))); mergeNext();
    return S.cues.map(c => c.text);
  }, srt('甲', '乙', '丙'), items, edit);
  assert.deepEqual(await go(false), ['甲 乙丙']);
  assert.deepEqual(await go(true), ['甲 乙改 丙']);
});

test('重新開始會備份舊進度，而且可以來回切換', async () => {
  const r = await run(t => {
    const text = () => S.cues[0].text, log = [];
    loadSRT('e.srt', t); focusCue(0); setText('舊進度'); saveNow();
    answers = [false]; loadSRT('e.srt', t); saveNow();
    log.push(text(), $('#backupBar').hidden);
    answers = [false]; loadSRT('e.srt', t); saveNow(); // 再重來一次，備份不能被空白進度蓋掉
    focusCue(0); setText('新進度');
    swapBackup(); log.push(text());
    swapBackup(); log.push(text());
    return log;
  }, srt('原文'));
  assert.deepEqual(r, ['原文', false, '舊進度', '新進度']);
});

test('重新開始後，編輯區與 JSON 狀態不會停在舊內容', async () => {
  const r = await run(t => {
    loadSRT('e.srt', t); loadJSON('e.json', '[{"index":1}]'); setText('舊進度'); saveNow();
    answers = [false]; loadSRT('e.srt', t);
    return [!!$('#edText'), $('#pJson').classList.contains('ok')];
  }, srt('原文'));
  assert.deepEqual(r, [false, false]);
});

test('無法備份時會再問一次，取消就接續舊進度', async () => {
  const r = await run(t => {
    loadSRT('e.srt', t); focusCue(0); setText('舊進度'); saveNow();
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (k.startsWith('subproof-backup:')) throw new Error('quota'); return orig.call(this, k, v); };
    answers = [false, false]; loadSRT('e.srt', t);
    return { asked: asked.length, text: S.cues[0].text };
  }, srt('原文'));
  assert.deepEqual(r, { asked: 2, text: '舊進度' });
});

test('自動存檔失敗會顯示警告，恢復後消失', async () => {
  const r = await run(t => {
    loadSRT('e.srt', t); saveNow();
    const log = [$('#saveWarn').hidden], orig = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new Error('quota'); };
    saveNow(); log.push($('#saveWarn').hidden);
    Storage.prototype.setItem = orig; saveNow(); log.push($('#saveWarn').hidden);
    return log;
  }, srt('原文'));
  assert.deepEqual(r, [true, false, true]);
});

test('index.html 與 docs/json-format.md 的 AI 提示詞一致', async () => {
  const doc = read('docs/json-format.md').match(/````text\n([\s\S]*?)````/)[1];
  assert.equal(await run(() => AI_PROMPT), doc);
});
