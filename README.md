# FlowerTravelPlan 🌸✈️

> AI 智慧旅遊規劃平台｜GitHub Pages + Supabase + Gemini AI

## 🌐 線上網址
https://weichenglin0215.github.io/FlowerTravelPlan/

## 📐 技術架構
| 層級 | 技術 |
|------|------|
| 前端 | HTML5 + CSS3 + Vanilla JS（ESM）|
| 後端 | Supabase Edge Functions（TypeScript）|
| AI   | Gemini 2.0 Flash + Search Grounding |
| 地圖 | Google Maps JavaScript API |
| 資料庫 | Supabase PostgreSQL |
| PDF  | html2pdf.js |
| 部署 | GitHub Pages |

## 🗂️ 資料夾結構
```
/
├── index.html          ← 輸入表單頁
├── plan.html           ← 行程顯示頁
├── css/
│   ├── style.css       ← 設計系統（深色模式、CSS 變數）
│   └── plan.css        ← 行程頁專用樣式
├── js/
│   ├── main.js         ← 表單邏輯 + ExchangeRate
│   ├── plan.js         ← 行程渲染 + 互動
│   ├── maps.js         ← Google Maps 整合
│   ├── pdf.js          ← PDF 匯出
│   └── supabase.js     ← Supabase 客戶端 + CRUD 函式
├── supabase/
│   ├── config.toml     ← Supabase CLI 設定
│   ├── functions/
│   │   └── generate-trip/
│   │       └── index.ts ← Edge Function（Gemini + 天氣）
│   └── migrations/
│       └── 20260417000000_init.sql ← 資料庫初始化
├── .agent/
│   └── skills/
│       ├── SPEC.md                  ← 開發規範
│       └── Supabase 詳細設定步驟.md
├── CLAUDE.md           ← AI Agent 行為限制
└── README.md
```

## 🚀 快速開始

### 1. 設定 Supabase
1. 前往 [Supabase Dashboard](https://supabase.com) 登入
2. 在 SQL Editor 執行 `supabase/migrations/20260417000000_init.sql`
3. 到 Settings > API 複製 `Project URL` 和 `anon public key`
4. 更新 `js/config.js` 中的 `SUPABASE_URL` 與 `SUPABASE_ANON_KEY`

### 2. 設定 Supabase CLI & Edge Function
```bash
# 安裝 CLI
npm install -g supabase

# 登入
supabase login

# 連結專案
supabase link --project-ref tpdznlutkzeficitudac

# 設定 Secrets（API Keys）
supabase secrets set GEMINI_API_KEY=你的KEY
supabase secrets set OPENWEATHER_KEY=你的KEY
supabase secrets set EXCHANGERATE_KEY=你的KEY
# Edge Function 內部快取寫入需要這兩個（與前端相同值）
supabase secrets set SUPABASE_URL=https://tpdznlutkzeficitudac.supabase.co
supabase secrets set SUPABASE_ANON_KEY=你的anon_key

# 部署 Edge Function
supabase functions deploy generate-trip
```

### 3. 設定 Google Maps
在 `js/config.js` 填入你的 Google Maps API Key（務必在 Google Console 設定 HTTP Referer 限制）。

### 4. 部署到 GitHub Pages
```bash
git add .
git commit -m "feat: 初始化 FlowerTravelPlan 專案"
git push origin main
```
GitHub Pages 設定：Repository > Settings > Pages > Branch: main / Root

## 🔑 API Key 安全規則
| API Key | 存放位置 |
|---------|---------|
| Supabase Anon Key | `js/supabase.js`（公開，安全）|
| Google Maps Key  | `js/maps.js`（需設 HTTP Referer 限制）|
| Gemini API Key   | Supabase Secrets ✅ |
| OpenWeatherMap   | Supabase Secrets ✅ |
| Amadeus API      | Supabase Secrets ✅ |
| SerpAPI          | Supabase Secrets ✅ |
| SUPABASE_URL     | Supabase Secrets ✅（Edge Function 內部快取用）|
| SUPABASE_ANON_KEY | Supabase Secrets ✅（Edge Function 內部快取用）|

## 🗄️ 資料表命名規則
> 因免費 Supabase 帳號已共用其他專案，所有資料表加上 `FlowerTravelPlan_` 前綴

| 邏輯名稱 | 實際資料表 |
|---------|----------|
| trips | `FlowerTravelPlan_trips` |
| search_cache | `FlowerTravelPlan_search_cache` |

## 📋 開發階段
- [x] **階段 1**：基礎架構（HTML、CSS 設計系統、Supabase SDK、ExchangeRate）
- [x] **階段 2**：AI 核心（Edge Function 程式碼完成 — 需填入 Gemini Key 並部署）
- [ ] **階段 3**：地圖與交通（Google Maps、Directions API）
- [ ] **階段 4**：機票與住宿（Amadeus、SerpAPI、RapidAPI Hotels）
- [ ] **階段 5**：PDF 匯出與 Storage 上傳
- [ ] **階段 6**：RWD 優化、快取機制、錯誤處理

## GITHUB 主要更新歷程

| 版本 | 日期 | 更新亮點 |
| :--- | :--- | :--- |
| **V0.2.0.0** | 2026-04-21 | Ollama+Open WebUI+SearXNG — AI 智慧旅遊規劃 Ollama上網搜尋安裝完成，可供gemma4使用。|
| **V0.1.0.0** | 2026-04-20 | index.html FlowerTravelPlan — AI 智慧旅遊規劃與plan.html 行程顯示頁面產生雛形，以及基礎功能。|