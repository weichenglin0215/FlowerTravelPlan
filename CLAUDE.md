# FlowerTravelPlan — CLAUDE.md
# Claude Code / AI Agent 行為限制

## 絕對禁止（NEVER DO）
1. 不得將任何 API Key、Secret 寫入前端 JS 或 HTML 檔案
2. 不得刪除或重新命名現有資料夾結構
3. 不得直接修改 Supabase 資料表欄位名稱（需新增 migration）
4. 不得使用 TailwindCSS（除非使用者明確要求）
5. 不得使用任何 JS 框架（Vue/React/Angular）
6. 不得在前端 JS 直接呼叫 Gemini / Amadeus / SerpAPI — 一律透過 Edge Function
7. 不得新增沒有 `FlowerTravelPlan_` 前綴的資料表（共用 Supabase 專案）

## 必須遵守（ALWAYS DO）
1. 所有回覆使用繁體中文
2. 遵循 SPEC.md 的介面設計規範（深色模式、hsl 色彩、rem 單位）
3. 新增 API 串接前先閱讀 Supabase 詳細設定步驟.md
4. 修改 DB Schema 必須新增 migration 檔案（不直接修改現有 migration）
5. CSS 變數統一在 style.css 的 :root 管理
6. 所有 Supabase 資料表名稱必須加上 `FlowerTravelPlan_` 前綴
7. Edge Function 快取查詢一律使用 `FlowerTravelPlan_search_cache` 資料表

## 資料表命名規則
| 邏輯名稱 | 實際 Supabase 資料表名稱 |
|---------|------------------------|
| trips | `FlowerTravelPlan_trips` |
| search_cache | `FlowerTravelPlan_search_cache` |
| （未來新增）| `FlowerTravelPlan_<name>` |

## 程式碼風格
- JavaScript：ES2022、ESM（import/export）、async/await
- CSS：CSS 變數、rem、flexbox/grid、不用 !important（例外：print media）
- TypeScript（Edge Function）：嚴格型別、介面定義
- 縮排：2 空格

## 環境變數規則
| 位置 | 允許的變數 |
|------|-----------|
| 前端（GitHub Pages）| SUPABASE_URL, SUPABASE_ANON_KEY, GOOGLE_MAPS_KEY |
| Edge Function Secrets | 所有其他 API Key（Gemini, Amadeus, SerpAPI, OpenWeather, ExchangeRate, RapidAPI）|
