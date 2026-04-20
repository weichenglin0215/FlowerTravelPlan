---
name: FlowerTravelPlan 專案規範
description: 開始任何任務前必讀，所有修改必須符合本規範
---

有任何與supabase或雲端資料庫相關開發請閱讀 "Supabase 詳細設定步驟.md"

# 專案規範

## 介面設計
- 採用深色模式
- 使用 CSS 變數管理顏色，以hsl()表示
- 使用 rem 單位
- 使用 flexbox 佈局
- 使用 grid 佈局

## 資料儲存
- 使用 Supabase 作為資料庫
- 使用 JSONB 儲存複雜資料
- 使用 RLS (Row Level Security) 保護資料
- 使用 anon 角色進行匿名存取

# 旅遊規劃網頁 — 完整開發計畫書
> 版本 1.0 ｜繁體中文 ｜適用：GitHub Pages + Supabase + Gemini AI

---

## 目錄

1. [整體技術架構圖](#3-整體技術架構圖)
2. [開發執行順序](#6-開發執行順序)




## 1. 整體技術架構圖

```
┌─────────────────────────────────────────────────────────┐
│                    使用者瀏覽器                           │
│  ┌─────────────────────────────────────────────────┐   │
│  │  GitHub Pages（靜態網頁）                         │   │
│  │  ├── index.html（輸入表單）                       │   │
│  │  ├── plan.html（行程顯示頁）                      │   │
│  │  ├── js/main.js（前端邏輯）                       │   │
│  │  ├── js/maps.js（Google Maps 整合）               │   │
│  │  └── js/pdf.js（PDF 匯出）                        │   │
│  └─────────────────────────────────────────────────┘   │
└──────────────┬──────────────────────────┬───────────────┘
               │ HTTPS API 呼叫            │ Supabase JS SDK
               ▼                          ▼
┌─────────────────────┐    ┌────────────────────────────┐
│  外部 API 服務       │    │  Supabase                  │
│  ├── Gemini API      │    │  ├── 資料表：trips          │
│  │   (AI 生成行程)   │    │  ├── 資料表：search_cache   │
│  ├── Amadeus API     │    │  └── Storage（PDF 備份）    │
│  │   (機票查詢)      │    └────────────────────────────┘
│  ├── SerpAPI         │
│  │   (比價搜尋)      │
│  ├── Google Maps API │
│  │   (地圖/路線)     │
│  ├── OpenWeatherMap  │
│  │   (天氣)          │
│  └── ExchangeRate    │
│      (匯率)          │
└─────────────────────┘
```

### ⚠️ 重要安全提醒
GitHub Pages 是公開網站，**絕對不能把 API Key 寫在前端 JS 裡！**
解決方法：使用 **Supabase Edge Functions** 當作後端，所有 API 呼叫從那裡發出。


## 2. 開發執行順序

### 階段 1（第 1-2 週）：基礎架構
- [ ] 建立 GitHub 倉庫，https://github.com/weichenglin0215/FlowerTravelPlan.git，開啟 GitHub Pages
- [ ] 建立 HTML 輸入表單（目的地、日期、人數）
- [ ] 串接 Supabase JS SDK
- [ ] 串接 ExchangeRate API（最簡單，先測通）

### 階段 2（第 3-4 週）：AI 核心
- [ ] 建立 Supabase Edge Function，資料庫專案網址 https://tpdznlutkzeficitudac.supabase.co
- [ ] 串接 Gemini API（含 Search Grounding）
- [ ] 設計 Prompt Template，生成行程文字
- [ ] 將結果存入 Supabase trips 資料表

### 階段 3（第 5-6 週）：地圖與交通
- [ ] 串接 Google Maps JavaScript API
- [ ] 在地圖上顯示行程景點 Marker
- [ ] 串接 Directions API，計算交通路線
- [ ] 顯示路線時間表

### 階段 4（第 7-8 週）：機票與住宿
- [ ] 串接 Amadeus API 查機票
- [ ] 串接 SerpAPI 查 Google Flights
- [ ] 串接 RapidAPI Hotels 查住宿
- [ ] 顯示比價清單

### 階段 5（第 9 週）：PDF 匯出
- [ ] 整合 html2pdf.js
- [ ] 設計 PDF 版面
- [ ] 上傳至 Supabase Storage

### 階段 6（第 10 週）：優化上線
- [ ] 手機版 RWD 優化
- [ ] 載入速度優化（快取機制）
- [ ] 錯誤處理（API 失敗時的備案）

---

## 專案概述
目標：製作旅遊規劃網頁，使用者輸入旅遊資訊，AI 生成詳細行程。
部署：GitHub Pages（前端）+ Supabase（後端/資料庫）

## 技術棧
- 前端：HTML5 + CSS3 + Vanilla JavaScript（不使用框架）
- 後端：Supabase Edge Functions（TypeScript）
- AI：Gemini 2.0 Flash API（含 Google Search Grounding）
- 地圖：Google Maps JavaScript API + Directions API
- PDF：html2pdf.js
- 資料庫：Supabase PostgreSQL

## 資料夾結構
```
/
├── index.html          ← 輸入表單頁
├── plan.html           ← 行程顯示頁
├── css/
│   ├── style.css
│   └── plan.css
├── js/
│   ├── main.js         ← 表單邏輯
│   ├── maps.js         ← Google Maps 整合
│   ├── pdf.js          ← PDF 匯出
│   └── supabase.js     ← Supabase 客戶端
├── supabase/
│   └── functions/
│       └── generate-trip/
│           └── index.ts ← Edge Function（含所有 API 呼叫）
└── SPEC.md             ← 本文件

```
### IMPORTANT API 安全守則
- 前端 (js/)：僅存放具備 HTTP Referer 限制的 Key。
- 機密後端 (Edge Function)：存放所有 Secret Key。使用 supabase secrets set KEY_NAME=VALUE 進行設定。
- 本地開發：可建立 .env 檔案存放私鑰，並確保該檔案已列入 .gitignore。

## 絕對禁止
1. 把任何「機密後端」 API Key 寫在前端 JS 檔案
2. 把任何「機密後端」 API Key 寫在 HTML 檔案
3. 刪除現有資料夾結構
4. 直接更改 Supabase 資料表欄位名稱

## 環境變數
前端（GitHub Pages）只允許使用以下公開變數：
- VITE_SUPABASE_URL（Supabase 專案 URL）
- VITE_SUPABASE_ANON_KEY（Supabase 公開 Key）
- VITE_GOOGLE_MAPS_KEY（限制過 HTTP 參照網址的 Maps Key）

所有其他 API Key 只能存在 Supabase Secrets，從 Edge Function 讀取。

## 回覆語言
一律使用繁體中文

