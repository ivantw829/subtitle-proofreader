# 字幕校對（Subtitle Proofreader）

一個單檔網頁工具，用來人工校對 whisper 產生的 SRT 字幕。載入影音、SRT 和 AI 產生的「待確認清單」後，可以一鍵跳到每個需要聽的句子、自動循環播放、套用 AI 建議或直接修改，最後匯出修正好的 SRT。

不用再對照清單手動拖時間軸。

## 適合的工作流程

1. 用 whisper 在本機產生 SRT。
2. 把 SRT（和音訊）交給 Claude、Gemini 等 AI，請它依 [待確認 JSON 格式](docs/json-format.md) 列出可能有錯的句子。提示詞可以在網頁上按「複製 AI 提示詞」或「下載」取得。
3. 打開本工具，載入影音、SRT、JSON，逐句校對。
4. 匯出 `原檔名.corrected.srt`。

## 使用方式

**線上版**：<https://ivantw829.github.io/subtitle-proofreader/>

不需要安裝。也可以下載 [`index.html`](index.html)，用 Chrome、Edge、Safari 或 Firefox 離線開啟。

所有檔案只在你的瀏覽器裡讀取與播放，不會上傳到任何伺服器。

想先試試看，可以載入 [`examples/`](examples/) 裡的範例音檔、SRT 和 JSON。

## 功能

- **拖放載入**：三個檔案一起拖進視窗，順序不拘。
- **自動對應**：用序號對應待確認項目；序號錯了會改用時間、再改用原文比對。對不上的項目會列出來。
- **循環播放**：選到一句就從開頭前 0.5 秒播到結尾後 0.3 秒並重複，留白秒數可調。
- **AI 建議**：原句與建議句以差異標色；候選詞一鍵替換，再按另一個候選可切換。
- **時間軸微調**：±0.1 秒微調起訖，或把目前播放位置設為開始、結束；調整後會自動播放邊界附近讓你聽。
- **全部字幕可改**：待確認句優先，但任何一句都能點開修改；可篩選「待確認／未處理／已修改」，也能搜尋。
- **自動存檔**：進度存在瀏覽器裡，下次載入同一份 SRT 會詢問是否接續。
- **匯出**：修正後的 SRT（重新編號、清空文字的句子會刪除），以及尚未處理的項目（同樣的 JSON 格式，可再交給 AI）。
- 支援深色模式。

## 快捷鍵

快捷鍵在文字框裡也能用，打注音等輸入法選字時不會觸發。介面右下角的 `?` 可隨時查看。

| 按鍵（macOS ／ Windows） | 功能 |
| --- | --- |
| `Esc` | 播放／暫停 |
| `⌘↵` ／ `Ctrl+Enter` | 完成這句，跳到下一個未處理的待確認句 |
| `⌥↓` `⌥↑` ／ `Alt+↓` `Alt+↑` | 下一個／上一個待確認句 |
| `⌥R` ／ `Alt+R` | 從本句開頭重播 |
| `⌥A` ／ `Alt+A` | 採用 AI 整句建議 |
| `⌥1`～`⌥9` ／ `Alt+1`～`Alt+9` | 套用第 N 個候選詞 |
| `⌥Z` ／ `Alt+Z` | 還原成原句與原時間 |
| `⌥[` `⌥]` ／ `Alt+[` `Alt+]` | 把播放位置設為本句開始／結束 |
| `⌥←` `⌥→` ／ `Alt+←` `Alt+→` | 開始時間 ∓0.1 秒 |
| `⌥⇧←` `⌥⇧→` ／ `Alt+Shift+←` `Alt+Shift+→` | 結束時間 ∓0.1 秒 |
| `⌥L` ／ `Alt+L` | 循環本句開關 |
| `⌥,` `⌥.` ／ `Alt+,` `Alt+.` | 放慢／加快 |

## 開發

整個工具就是 [`index.html`](index.html)，沒有建置步驟和外部相依套件。修改後重新整理瀏覽器即可。

本機測試時用任一靜態伺服器開啟資料夾，例如：

```bash
python3 -m http.server 8765
```

瀏覽器主控台可以用 `window.subproof` 存取內部狀態與 `handleFiles`、`buildSRT`、`parseSRT`，方便除錯和自動化測試。

歡迎回報問題和送 PR，請先看 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 關於作者

**賴奕帆｜多元平權倡議者**：高三學生，來自宜蘭羅東。關注身心障礙、性別、青少年權益與交通安全，也寫程式。

- 個人網站：[me.asdtw.org](https://me.asdtw.org)，整理我的倡議經歷、文章、贊助與聯絡方式。
- 福爾摩沙自閉大公社：[asdtw.org](https://asdtw.org)，以身心障礙者與性別、性傾向少數為主體的 Discord 社群，創立於 2026 年 7 月 31 日，在線上互相支持，也一起參與社會運動。
- 《不是社工的社工》Podcast：[sw.asdtw.org](https://sw.asdtw.org)，我與馬尾共同主持的節目，把「從 A 想到 B」的思考過程完整說清楚，網站附每集逐字稿。
- 其他專案：OuO Bot（Discord 機器人，營運五年，約 4,800 個群組使用中）、[看我說（kan-wo-shuo）](https://github.com/ivantw829/kan-wo-shuo)、[claude-queue](https://github.com/ivantw829/claude-queue)、[gemini-queue](https://github.com/ivantw829/gemini-queue)
- 其他地方找到我：[Linktree](https://linktr.ee/ivantw829) ・ [Bluesky](https://bsky.app/profile/ouoc.net) ・ [Threads](https://www.threads.com/@yian.earth) ・ [YouTube](https://www.youtube.com/channel/UCvTDRWA06FqA7SXe5jkCEWw) ・ [Discord](https://discord.gg/b8BwFtv3C9)

<sub>個人發言僅代表個人立場，與所屬團體無關。</sub>

## 授權

[MIT License](LICENSE)
