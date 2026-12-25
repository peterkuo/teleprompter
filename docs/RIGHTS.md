# teleprompter 素材與授權

本專案所有程式碼、樣式、雙語介面文案與應用程式圖示皆為原創自製（圖示由 `tools/icons.mjs` 以 Node.js 內建 `zlib` 與 `crc32` 演算法即時繪製，無任何外部字型、圖片、音訊或 CDN 套件）。通用範本工具、雙快取 Service Worker 與離線打包器來自本機 `webapp-kit`（MIT 授權）。

TaiOne 僅作個人筆名，商標依共用紀錄不再重複查核。

| 內容與來源 | 權利人與授權 | 修改與散布條件 | 聲明位置及查核日期 |
| --- | --- | --- | --- |
| 應用程式主體、樣式、文稿編輯與光學鏡像捲動引擎 | TaiOne（MIT License） | 依 MIT 保留著作權與授權聲明 | `LICENSE`、`offline.html`（2026-12-25） |
| 應用程式圖示（`icons/app-180/192/512.png`） | TaiOne 自製（`tools/icons.mjs`） | MIT License | `tools/icons.mjs`（2026-12-25） |
| `webapp-kit` 共用範本與測試工具 | TaiOne（MIT License） | 依 MIT 保留聲明 | `LICENSE`（2026-12-25） |

## 歷史版本

每次封存核對原版 `LICENSE` 與隔離條件。封存自乾淨 `offline.html`，加入 CSP 與 `archive:teleprompter:<ver>:` 儲存隔離，不載入統計。

## 瀏覽統計（2026-12-25）

正式站以 [GoatCounter 計數端點](https://www.goatcounter.com/help/pixel) 統計連線頁面瀏覽，未散布第三方統計程式。固定路徑 `/teleprompter/` 與標題 `teleprompter`，排除網址參數、片段、文稿與操作。本機預覽與離線下載檔不啟用。
