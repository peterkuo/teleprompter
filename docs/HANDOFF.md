# 專案交接（teleprompter）

## 目標與使用情境
極簡專業簡報／拍片提詞機（T1 #7），適合演講、錄影、教學與 45° 實體分光鏡提詞器架設。支援桌機、平板與手機，全螢幕深色高對比無干擾閱讀，文稿純留本機零上傳。

## 使用者已確認的偏好、專案例外及原因
- **一次性完整授權（2026-12-25）**：自主拍板設計、實作、自動化驗收、`offline.html`、建立獨立 Git 並發布至公開 GitHub Pages `peterkuo/teleprompter`（`v001 · Beta`），公開目錄一律走 `directory_queue` 投遞箱。
- **語系（Beta 期）**：介面先行提供精校 `en` 與 `zh-TW`；`tools/directory-names.json` 已完整填妥 18 語系當地名稱。轉正前視需求補齊其餘 16 語系 UI。
- **R053 分享按鈕**：屬純個人即時工具（文稿私密），分享鍵收在「？」頂端，僅分享公開入口網址。
- **R020 防休眠**：僅用原生 Screen Wake Lock API，絕不使用無聲音訊。
- **R042 離線檔折衷**：正式站與安裝版底部為原生 `<a target="_blank" rel="noopener noreferrer">`；`offline.html` 因 `history.mjs` 禁止 `href=`，以純文字保留網址 `https://peterkuo.github.io/webApps/`。

## 檔案分工、資料保存、版本與快取機制
- `index.html` / `style.css` / `app.js` / `locales.js`：主程式、光學鏡像層、亞像素 `requestAnimationFrame` 捲動引擎、設定面板、多文稿編輯器與雙語字串。
- `version.js`（`v002`）、`site.js`（SW 註冊、手動更新與 GoatCounter）、`sw.js`（`browser` / `manual` 雙快取隔離）、`download.js`（`Ctrl/⌘+S` 固定版本下載）、`versions.js`（按需讀取 `history/index.json`）。
- 儲存鍵（帶 `schemaVersion: 1`，僅用 `getItem`/`setItem`/`removeItem`）：`teleprompter.language`、`teleprompter.prefs.v1`、`teleprompter.scripts.v1`。

## 單檔離線版產生與驗收、授權和素材來源
- `node tools/offline.mjs` 產出零外部依賴、內嵌完整 MIT LICENSE 之 `offline.html`。
- 圖示由 `tools/icons.mjs` 以 Node 內建 `zlib`/`crc32` 自繪（無第三方素材），詳見 `docs/RIGHTS.md`。

## 本次更新的通用偏好與範本同步狀態
- 2026-12-26（`v002 · Beta`）：依 `docs/REVIEW.md` 完成關鍵 Bug 與 Top 3 修繕：
  1. 修復「點舞台關設定面板反誤觸播放倒數」之 `stage` `pointerdown/pointerup/click` 死碼 Bug；
  2. 修復淺紙模式（Paper）倒數遮罩黑底黑字問題，並將 `.stage.is-paused` 誤導性 `cursor: text` 改回 `cursor: pointer`；
  3. 將 `#guideBand` 移出 `#opticLayer` 並校正 `Flip V` 座標對齊，避免上下翻轉時焦點線掉入底欄；
  4. 新增 `#resetBtn` 回頂 4.5 秒 Undo Toast（R099）、`#toastBar` 升級為 Top Layer `popover="manual"`（R098）、空講稿按播放改導引至編輯器、大幅改稿關閉編輯器自動回頂；
  5. 主控台 `#editBtn` 加上「講稿 / Script」文字標籤、舞台支援 `**重點字**` 琥珀金強調與 `[停頓]`/`【停頓】` 口令標記、速度讀數換算預估語速（`字/分` / `WPM`）、收斂手機頂部 `--top-gap` 留白與防折行、拖曳設定滑桿時面板暫時透明化預覽。
  6. 同步補齊 `en` / `zh-TW` 雙語字串並重建 `offline.html`。
- 2026-12-25：依 `webapp-kit` 最新 `AGENTS.md`、`TASTE.md`、`design.md`、`languages.md`、`legal.md`、`publishing.md` 建立；`teleprompter` 尚未登記於 `audit.mjs`（新專案首建）。

## 共用 webApps.html 與 GitHub 公開 webApps 目錄各自的登記及驗收狀態
- 待實作驗收與發布後更新（公開目錄採 `directory_queue` 投遞箱排入）。

## 本機預覽、測試、建置及發布指令
```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

## GitHub 儲存庫、分支、Pages 來源、正式網址
- 目標：`https://github.com/peterkuo/teleprompter`（public、`main` 根目錄）、`https://peterkuo.github.io/teleprompter/`（待 `gh-throttle` 冷卻解除後建立與部署）。

## 如何查核線上版本與本機待發布內容
- 正式站比對 `version.js` 與 `offline.html`；本機核對 `git status --short --branch` 與 `git ls-remote origin refs/heads/main`。

## 統計、搜尋驗證及索引狀態
- GoatCounter 僅限 `https://peterkuo.github.io/teleprompter/`（與 `index.html`）頂層線上開啟計數一次；本機、離線檔、框架與參數均排除。Google Search Console 尚未設定。

## 已測項目與結果、實機待測項目
- `v002 · Beta`（2026-12-26）：
  - `node tools/prepare-preview.mjs`：升版至 `v002` 並重建 `offline.html` PASS。
  - `node --test tools/verify.mjs`：17/17 PASS（雙語完整性、`offline.html` 零外連與 MIT 授權、`sw.js` 雙快取隔離、GoatCounter 隱私隔離、18 語系目錄名稱、孤兒控件掃描、`history.mjs` 封存隔離、R042/R053 檢查）。
  - `webapp-kit/tools/stability-lint.mjs teleprompter`：PASS（0 error, 0 warn）。
  - `webapp-kit/tools/stability-smoke.mjs teleprompter`：PASS（5/5 gates）。
- 實機待測：iOS Safari / 主畫面頂端安全區、45° 實體分光鏡、藍牙翻頁筆與 USB 腳踏板、Android Chrome 獨立安裝與螢幕鍵盤。

## 已知限制與下一步
- v001 · Beta 僅提供 `en` / `zh-TW` UI，其餘語系待轉正前補齊。
- 後續可評估依需求加入段落書籤／標記點或語音跟讀（若確認需要）。
