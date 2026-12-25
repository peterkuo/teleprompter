# teleprompter 專案規則

此為獨立的 GitHub Pages Web App（`peterkuo/teleprompter`）。共用規範見 `../webapp-kit/AGENTS.md` 及其相關章節；本檔記錄專案專屬邊界與例外。用繁體中文溝通。

## 本專案特有規格與邊界
- **產品定位（T1 #7）**：極簡專業簡報／拍片提詞機。深色高對比無干擾閱讀視窗＋琥珀色焦點導引線、平滑亞像素無段捲動、左右／上下光學鏡像反轉（僅作用於文字光學層 `#opticLayer`，控件維持正向）、倒數開始、空白鍵／方向鍵／PageUp/Down／腳踏與觸控暫停、本機多文稿管理與 `.txt`/`.md` 匯入匯出。
- **隱私底線**：所有文稿與偏好僅存本機瀏覽器儲存空間（`teleprompter.prefs.v1`、`teleprompter.scripts.v1`、`teleprompter.language`），零上傳、零帳號、不寫入網址或統計；`offline.html` 與 `history/` 隔離檔均遵守無外部網路請求與無 `localStorage.clear()` 限制。
- **防休眠規則（R020）**：僅使用原生 Screen Wake Lock API，不支援時於設定內友善提示，嚴禁無聲音訊防休眠。
- **分享歸類（R053）**：屬純個人即時工具（講稿具高度隱私），分享按鈕置於「？」說明頁頂端，僅分享公開網址。
- **Beta 標記與語系例外（v001 · Beta）**：首版依授權標記 `v001 · Beta`，`version.js` 維持嚴格格式 `const RELEASE = 'v001';` 供 SW 與封存工具解析，頁首顯示 `v001 · Beta by TaiOne`。介面語系先行提供精校 `en` 與 `zh-TW`（`tools/directory-names.json` 已填妥完整 18 語系公開名稱），其餘 16 語系 UI 留待轉正前補齊。
- **離線檔 R042 連結折衷**：正式站與主畫面版於「？」底部提供可點擊 `https://peterkuo.github.io/webApps/` 外連；因 `history.mjs` 封存安全規則禁止 `offline.html` 內含 `href=`，`offline.html` 改以純文字顯示網址（不觸發網路連線）。

## 常用指令
```sh
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```
