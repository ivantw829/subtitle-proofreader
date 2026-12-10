# 字幕校對（Subtitle Proofreader）

[線上使用](https://cc.asdtw.org/)・[專案說明頁](https://cc.asdtw.org/about.html)・[待確認 JSON 格式](./docs/json-format.md)・[範例檔](./examples/)

字幕校對是單檔網頁工具，用來人工校對 whisper 產生的 SRT 字幕。載入影音、SRT 和 AI 產生的「待確認清單」後，可以一鍵跳到每個需要聽的句子、自動循環播放、套用 AI 建議或直接修改，最後匯出修正好的 SRT，不用再對照清單手動拖時間軸。

整個工具就是一個 `index.html`，沒有建置步驟、外部套件或 CDN，也不需要帳號，下載下來就能離線使用。所有檔案只在你的瀏覽器裡處理，不會上傳到任何伺服器。

## 目錄

- [工作流程](#工作流程)
- [功能](#功能)
- [安裝與使用](#安裝與使用)
- [隱私設計](#隱私設計)
- [音檔格式：避開 VBR MP3](#音檔格式避開-vbr-mp3)
- [快捷鍵](#快捷鍵)
- [圖示設計](#圖示設計)
- [專案結構](#專案結構)
- [本地開發](#本地開發)
- [部署](#部署)
- [參與貢獻](#參與貢獻)
- [授權](#授權)

## 工作流程

1. 用 whisper 在本機產生 SRT。
2. 把 SRT（和音訊）交給 Claude、Gemini 等 AI，請它依 [待確認 JSON 格式](./docs/json-format.md) 列出可能有錯的句子。提示詞可以在網頁上按「複製 AI 提示詞」或「下載」取得。
3. 打開本工具，載入影音、SRT、JSON，逐句校對。
4. 匯出 `原檔名.corrected.srt`。

## 功能

### 載入與對應

- 三個檔案一起拖進視窗，順序不拘。
- 待確認項目先用序號對應字幕，序號錯了會改用時間、再改用原文比對，對不上的項目會列出來。

### 聽與改

- 選到一句就從開頭前 0.5 秒播到結尾後 0.3 秒並重複，留白秒數可以調整。
- 原句與 AI 建議句以差異標色，候選詞一鍵替換，再按另一個候選就能切換。
- 可用 ±0.1 秒微調起訖，或把目前播放位置設為開始、結束，調整後會自動播放邊界附近讓你確認。
- 待確認句優先，但任何一句都能點開修改，也可以篩選「待確認／未處理／已修改」或搜尋。

### 存檔與匯出

- 進度自動存在瀏覽器裡，下次載入同一份 SRT 會詢問是否接續。
- 匯出修正後的 SRT（重新編號，清空文字的句子會刪除），也能把尚未處理的項目匯出成同樣格式的 JSON，再交給 AI。
- 支援深色模式。

## 安裝與使用

| 方式 | 說明 |
| :--- | :--- |
| 線上版 | 開啟 <https://cc.asdtw.org/> 即可使用，不需要安裝。 |
| 離線使用 | 下載 [`index.html`](./index.html)，用 Chrome、Edge、Safari 或 Firefox 直接開啟。 |

想先試試看，可以載入 [`examples/`](./examples/) 裡的範例音檔、SRT 和 JSON。

## 隱私設計

- 影音、SRT 和 JSON 都只在瀏覽器本機讀取與播放，不會上傳到任何伺服器。
- 不載入線上字型、CDN 或分析追蹤程式，離線也能完整使用。
- 校對進度與播放偏好存在瀏覽器的 `localStorage`，清除網站資料就會一併刪除。

## 音檔格式：避開 VBR MP3

可變位元率（VBR）的 MP3 在瀏覽器裡跳轉不準。檔案越長誤差越明顯，播放位置和字幕時間會差好幾秒，看起來就像時間軸在飄。yt-dlp 等工具下載的 MP3 常常是這種格式。

字幕本身的時間沒有錯。whisper 是從頭依序解碼整個檔案，時間是準的，只有瀏覽器跳轉時會跳歪。實測一個 50 分鐘的 VBR MP3，用檔頭目錄跳到 10、25、48 分鐘這幾個位置時，實際落點差了 3～4 秒，轉成 M4A 之後誤差都是 0。

載入 VBR MP3 時，工具會在播放器下方提醒你，並附上轉檔指令。先轉成 M4A 再載入就好，字幕不用重做：

```bash
ffmpeg -i "原檔名.mp3" -vn -c:a aac -b:a 192k "原檔名.m4a"
```

CBR MP3、M4A、WAV 和 MP4 等影片格式沒有這個問題。網頁上的 AI 提示詞也會請 AI 先檢查音訊格式，AI 能執行程式就直接幫你轉檔，不能的話會提醒你自己轉。

## 快捷鍵

快捷鍵在文字框裡也能用，打注音等輸入法選字時不會觸發。介面右下角的 `?` 可以隨時查看。

| 按鍵（macOS ／ Windows） | 功能 |
| :--- | :--- |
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

## 圖示設計

<img src="./assets/icon.svg" width="72" height="72" alt="字幕校對圖示" align="right" />

圖示是兩行字幕，第一行完整，第二行較短，旁邊接著一個勾號，代表「這句聽過、確認好了」。圖示只用黑白兩色，在淺色與深色介面上都清楚。

原始檔是 [`assets/icon.svg`](./assets/icon.svg)，`favicon-32.png`、`apple-touch-icon.png` 與 `icon-512.png` 都由 [`scripts/generate-icons.sh`](./scripts/generate-icons.sh) 從它輸出。要修改圖示，請改 SVG 後執行 `sh scripts/generate-icons.sh`，不要手動替換個別 PNG。腳本需要 `rsvg-convert`，macOS 可用 `brew install librsvg` 安裝。

## 專案結構

```text
index.html          整個校對工具（HTML、CSS、JavaScript 都在這裡）
about.html          專案說明頁
assets/             圖示與 favicon
docs/json-format.md 待確認 JSON 格式規格
examples/           範例音檔、SRT 與 JSON
scripts/            圖示輸出腳本
CNAME               GitHub Pages 自訂網域 cc.asdtw.org
```

## 本地開發

工具沒有建置步驟和外部相依套件，修改 `index.html` 後重新整理瀏覽器即可。本機測試時用任一靜態伺服器開啟資料夾，例如：

```bash
python3 -m http.server 8765
```

瀏覽器主控台可以用 `window.subproof` 存取內部狀態與 `handleFiles`、`buildSRT`、`parseSRT`，方便除錯和自動化測試。

送出變更前，請用 `examples/` 的範例檔手動測過載入、對應、循環播放、快捷鍵、時間微調、重整後還原與匯出 SRT，並確認沒修改的字幕句匯出後和原始 SRT 完全相同。

## 部署

網站由 GitHub Pages 直接從 `main` 分支根目錄發布，推送到 `main` 後就會更新 <https://cc.asdtw.org/>。自訂網域設定在 [`CNAME`](./CNAME)，請不要刪除這個檔案。

## 參與貢獻

歡迎回報問題和送 PR，詳細規範請看 [CONTRIBUTING.md](./CONTRIBUTING.md)。重點有三個：

- 維持「單一 `index.html`、零相依、不需建置」，不要引入框架、打包工具或外部 CDN。
- 所有檔案只能在瀏覽器本機處理，不能有任何網路上傳。
- 修改快捷鍵或 JSON 格式時，同步更新 `index.html` 裡的說明面板、`AI_PROMPT` 提示詞、[`docs/json-format.md`](./docs/json-format.md) 與本 README。

## 授權

[MIT License](./LICENSE)
