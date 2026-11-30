# N3 漢字小卡（N3 Kanji Cards）

日檢 N3 漢字單字卡 PWA（367 字）：點卡片翻面、忘了／模糊／記得／很熟四段自評、SM-2 精簡版間隔重複、每日新字目標、連續天數、進度、ja-JP 語音朗讀、深色模式、離線可用。純靜態網站，進度存在 localStorage，沒有後端。

## 檔案
- `index.html` `style.css` `app.js` `sw.js` `manifest.webmanifest` `icons/`：網站本體
- `data.js`：由 `data-src/build_data.py` 產生的資料（漢字、音訓讀、繁中意思、2 個例詞、1 個例句）
- `data-src/zh1.txt`：手工整理的繁體中文意思與例詞（`漢字|意思|詞,讀音,中文|詞,讀音,中文`），建置時以 JMdict 驗證每個詞與讀音
- `tests/e2e.py`：Playwright 端對端測試（`python tests/e2e.py http://127.0.0.1:8765/`）

## 重新建置資料
下載 `kanji-data/kanji.json`、JMdict（jmdict-simplified 的 eng-common）、Tatoeba 的 jpn/cmn 句子、連結與 jpn 假名標註到 `data-src/`，執行 `python data-src/build_data.py`，再依年級＋頻率排序輸出 `data.js`（見建置紀錄）。

## 授權與來源
- 漢字清單與音訓讀：davidluzgouveia/kanji-data（整合 KANJIDIC2，© EDRDG，CC BY-SA 4.0）
- 例詞與讀音校對：JMdict（© EDRDG，CC BY-SA 4.0）
- 例句、假名與中文翻譯：Tatoeba 貢獻者（CC BY 2.0 FR；中文轉為繁體，少數翻譯經修改）
- 資料衍生自 CC BY-SA 資料，故本專案資料與內容以 CC BY-SA 4.0 分享；程式碼以 MIT 授權。
