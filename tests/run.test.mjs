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

const key = (code, k, mods = {}) => run((code, key, mods) => {
  document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { code, key, bubbles: true, cancelable: true, ...mods }));
}, code, k, mods);

test('復原與重做：文字、時間、完成、合併、拆分、取代', async () => {
  const r = await run((t, j) => {
    loadSRT('e.srt', t); loadJSON('e.json', j);
    const snap = () => JSON.stringify(snapshot().cues), states = [snap()];
    const step = fn => { fn(); states.push(snap()); };
    step(() => { focusCue(1); setText('政府正視它'); });
    step(() => nudge('end', 0.1));
    step(() => { focusCue(0); doneAndNext(); });
    step(() => { focusCue(0); mergeNext(); });
    step(() => setText('合併後再改'));
    step(() => revert());
    step(() => { focusCue(0); $('#edText').setSelectionRange(2, 2); splitCue(); });
    step(() => { S.query = '政府'; $('#replaceWith').value = '$&官方'; replaceAll(); });
    const n = H.undo.length, back = [], forth = [];
    for (let i = states.length - 2; i >= 0; i--) { undo(); back.push(snap() === states[i]); }
    for (let i = 1; i < states.length; i++) { redo(); forth.push(snap() === states[i]); }
    return { ok: [...back, ...forth].every(Boolean), n, literal: S.cues[2].text, last: H.redo.length };
  }, srt('我們希忘', '政府正是'), mergeJSON);
  assert.deepEqual(r, { ok: true, n: 8, literal: '$&官方正視它', last: 0 });
});

test('連續打字算一步，⌘Z 可以復原，搜尋框保留瀏覽器自己的復原', async () => {
  await run(t => {
    loadSRT('e.srt', t); focusCue(0);
    for (const v of ['原文一', '原文一二', '原文一二三']) { $('#edText').value = v; $('#edText').dispatchEvent(new Event('input', { bubbles: true })); }
    $('#search').focus();
  }, srt('原文'));
  await key('KeyZ', 'z', { ctrlKey: true });
  assert.equal(await run(() => S.cues[0].text), '原文一二三');
  await run(() => $('#edText').focus());
  await key('KeyZ', 'z', { ctrlKey: true });
  assert.deepEqual(await run(() => [S.cues[0].text, $('#edText').value, H.undo.length]), ['原文', '原文', 0]);
});

test('拆分：時間相接、待確認項目跟著可疑詞走，可存檔還原', async () => {
  const r = await run(t => {
    loadSRT('e.srt', t); loadJSON('e.json', '[{"index":1,"target":"丁","suggestion":"甲乙丙釘","candidates":["釘"]}]');
    $('#edText').setSelectionRange(0, 0); splitCue(); const refused = S.cues.length;
    $('#edText').setSelectionRange(1, 1); splitCue();
    restoreSnapshot(JSON.parse(JSON.stringify(snapshot())));
    return { refused, cues: S.cues.map(c => [c.text, c.start, c.end, c.reviews.length, isEdited(c)]), sug: S.cues[1].reviews[0].suggestion };
  }, '1\n00:00:01,000 --> 00:00:03,000\n甲乙丙丁\n');
  assert.deepEqual(r, { refused: 1, cues: [['甲', 1, 1.5, 0, true], ['乙丙丁', 1.5, 3, 1, true]], sug: '' });
});

test('全部取代：特殊字元照字面比對', async () => {
  const r = await run(t => {
    loadSRT('e.srt', t); toggleReplace(); S.query = 'a.(b'; $('#replaceWith').value = 'X'; renderReplace();
    const label = $('#btnReplaceAll').textContent; replaceAll();
    return [label, S.cues.map(c => c.text)];
  }, srt('A.(b 和 a.(b', 'axxb'));
  assert.deepEqual(r, ['全部取代 2 處', ['X 和 X', 'axxb']]);
});

test('匯出前檢查：列出問題並可跳過去，沒有問題就直接匯出', async () => {
  const r = await run(t => {
    let out = 0; download = () => { out++; };
    loadSRT('e.srt', t); exportSRT(); const clean = [out, $('#checkDlg').open];
    S.cues[1].end = 3.5; S.cues[0].end = 1; exportSRT();
    const titles = [...document.querySelectorAll('#checkDlg .issue > b')].map(b => b.textContent);
    $('#checkDlg [data-go="1"]').click();
    const jumped = [S.focus, $('#checkDlg').open, out];
    exportSRT(); $('#checkDlg [data-export]').click();
    return { clean, titles, jumped, out };
  }, srt('甲', '乙', '丙'));
  assert.deepEqual(r, { clean: [1, false], titles: ['1 句的結束時間沒有晚於開始時間', '1 句和下一句的時間重疊'], jumped: [1, false, 1], out: 2 });
});

test('進度管理：列出與刪除舊進度，保留目前的進度與偏好', async () => {
  const r = await run(t => {
    localStorage.setItem('subproof:prefs', '{}'); localStorage.setItem('other', 'x');
    loadSRT('a:<b>.srt', t); saveNow(); loadSRT('b.srt', t); openSaves();
    const names = listSaves().map(x => [x.name, x.current]).sort();
    $('#savesDlg [data-del]').click();
    return { names, left: Object.keys(localStorage).filter(k => k !== S.key).sort(), cur: !!localStorage.getItem(S.key), asked: asked.length };
  }, srt('甲'));
  assert.deepEqual(r, { names: [['a:<b>.srt', false], ['b.srt', true]], left: ['other', 'subproof:prefs'], cur: true, asked: 1 });
});

test('鍵盤操作：清單可連續移動並略過隱藏的句子，按鈕上的 Space 與 Enter 不會被攔走', async () => {
  await run(t => { loadSRT('e.srt', t); S.cues[1].text = '隱藏'; S.cues[1].o.text = '隱藏'; S.query = '顯示'; afterDataChange(); focusCue(0, { stay: true }); }, srt('顯示一', '乙', '顯示二', '顯示三'));
  await key('ArrowDown', 'ArrowDown'); await key('ArrowDown', 'ArrowDown');
  assert.deepEqual(await run(() => [S.focus, document.activeElement.dataset.i]), [3, '3']);
  await key('Enter', 'Enter');
  assert.equal(await run(() => document.activeElement.id), 'edText');
  const stolen = await run(() => ['Enter', ' '].map(k => { $('#btnLoop').focus(); return !$('#btnLoop').dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); }));
  assert.deepEqual(stolen, [false, false]);
  assert.deepEqual(await run(() => ['#fMedia', '#fSrt', '#fJson'].map(q => { $(q).focus(); return document.activeElement.id; })), ['fMedia', 'fSrt', 'fJson']);
});

test('文字與底色的對比至少 4.5:1（深色與淺色）', async () => {
  for (const value of ['light', 'dark']) {
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value }] });
    const low = await run(() => {
      const css = getComputedStyle(document.documentElement);
      const lum = v => { const h = css.getPropertyValue('--' + v).trim(); const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
      return [['text', 'bg'], ['muted', 'panel'], ['muted', 'bg'], ['muted', 'panel2'], ['accent', 'panel'], ['accent', 'accent-soft'], ['accent-text', 'accent'], ['typo', 'typo-soft'], ['unclear', 'unclear-soft'], ['merge', 'merge-soft'], ['done', 'done-soft'], ['edited', 'accent-soft'], ['ins-text', 'ins'], ['del-text', 'del']]
        .map(([a, b]) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return [a, b, +((x + .05) / (y + .05)).toFixed(2)]; }).filter(x => x[2] < 4.5);
    });
    assert.deepEqual(low, [], value);
  }
  await send('Emulation.setEmulatedMedia', { features: [] });
});

test('index.html 與 docs/json-format.md 的 AI 提示詞一致', async () => {
  const doc = read('docs/json-format.md').match(/````text\n([\s\S]*?)````/)[1];
  assert.equal(await run(() => AI_PROMPT), doc);
});
