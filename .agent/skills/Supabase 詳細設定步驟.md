---
name: Supabase 詳細設定步驟與規範
description: 有任何與supabase或雲端資料庫所有相關開發或修改必須符合本規範
---

# 資料庫規劃

## 1. 資料儲存
- 使用 Supabase 作為資料庫
- 使用 JSONB 儲存複雜資料
- 使用 RLS (Row Level Security) 保護資料
- 使用 anon 角色進行匿名存取


## 2. 整體技術架構圖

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



## 3. Supabase 詳細設定步驟

（你已有帳號，從建立新專案開始）

### 3-1 建立新專案

1. 前往：https://supabase.com，登入
2. 點「New project」
3. 填入：
   - **Organization**：選你的帳號（或建立新組織）
   - **Project name**：`travel-planner`
   - **Database Password**：設定一個強密碼（**務必記下來**）
   - **Region**：選 `Northeast Asia (Tokyo)` ← 台灣用這個最快
4. 點「Create new project」
5. 等候約 2 分鐘，專案建立完成

### 3-2 取得專案連線資訊

1. 專案建立後，點左側「Settings」（齒輪圖示）
2. 點「API」
3. 記下以下兩個值：
   - **Project URL**：格式 `https://xxxx.supabase.co`
   - **anon public key**：一串很長的 JWT Token

### 3-3 建立資料表

點左側「Table Editor」→「New table」，建立以下兩個資料表：

#### 資料表 1：`trips`（儲存行程）

| 欄位名稱 | 資料型別 | 說明 |
|---------|---------|------|
| `id` | uuid（主鍵，自動產生）| 行程唯一識別碼 |
| `created_at` | timestamptz（預設 now()）| 建立時間 |
| `title` | text | 行程標題（如：東京5天4夜） |
| `destination` | text | 目的地 |
| `start_date` | date | 出發日期 |
| `end_date` | date | 回程日期 |
| `travelers_count` | int4 | 人數 |
| `content_json` | jsonb | 完整行程內容（AI 生成） |
| `user_input` | text | 使用者輸入的原始文字 |
| `pdf_url` | text | PDF 儲存路徑（可空） |

建立方式：
1. 點「New table」
2. Name 填 `trips`
3. 關閉「Row Level Security (RLS)」（開發初期先關，之後再開）
4. 逐一點「Add column」新增上述欄位
5. 點「Save」

#### 資料表 2：`search_cache`（快取 API 結果，節省費用）

| 欄位名稱 | 資料型別 | 說明 |
|---------|---------|------|
| `id` | uuid（主鍵）| — |
| `cache_key` | text（唯一）| 查詢的 hash（如 TPE-TYO-20250601） |
| `data` | jsonb | 查詢結果 |
| `created_at` | timestamptz | 快取時間 |
| `expires_at` | timestamptz | 過期時間（建議設 24 小時後） |

### 3-4 建立 Edge Function（後端 API）

Edge Function 是 Supabase 提供的後端程式碼執行環境，用來保護你的 API Key。

**安裝 Supabase CLI（在你的電腦執行）：**
```bash
# Windows（需先安裝 Node.js）
npm install -g supabase

# 或用 scoop
scoop install supabase
```

**登入並初始化：**
```bash
supabase login
# 會開啟瀏覽器，用你的帳號登入

supabase init
# 在你的專案資料夾執行，會產生 supabase/ 資料夾
```

**連結你的 Supabase 專案：**
```bash
supabase link --project-ref 你的專案ID
# 專案 ID 在 Settings > General > Reference ID
```

**建立 Edge Function：**
```bash
supabase functions new generate-trip
# 產生 supabase/functions/generate-trip/index.ts
```

**設定 Secrets（存放 API Key）：**
```bash
supabase secrets set GEMINI_API_KEY=你的KEY
supabase secrets set AMADEUS_API_KEY=你的KEY
supabase secrets set AMADEUS_API_SECRET=你的SECRET
supabase secrets set SERPAPI_KEY=你的KEY
supabase secrets set OPENWEATHER_KEY=你的KEY
supabase secrets set EXCHANGERATE_KEY=你的KEY
supabase secrets set RAPIDAPI_KEY=你的KEY
```

**部署 Edge Function：**
```bash
supabase functions deploy generate-trip
```

### 3-5 設定 Storage（儲存 PDF）

1. 點左側「Storage」
2. 點「New bucket」
3. Bucket name：`trip-pdfs`
4. Public bucket：**關閉**（私人儲存）
5. 點「Save」

### 3-6 設定 RLS（Row Level Security）——稍後再做

開發完成後，執行以下 SQL 開啟保護（在 SQL Editor 貼上執行）：
```sql
-- 開啟 trips 資料表的 RLS
ALTER TABLE trips ENABLE ROW LEVEL SECURITY;

-- 允許任何人新增行程（若不需登入系統）
CREATE POLICY "Anyone can insert trips"
ON trips FOR INSERT
WITH CHECK (true);

-- 允許任何人查詢行程
CREATE POLICY "Anyone can select trips"
ON trips FOR SELECT
USING (true);
```

---


## 環境變數
前端（GitHub Pages）只允許使用以下公開變數：
- VITE_SUPABASE_URL（Supabase 專案 URL）
- VITE_SUPABASE_ANON_KEY（Supabase 公開 Key）
- VITE_GOOGLE_MAPS_KEY（限制過 HTTP 參照網址的 Maps Key）

所有其他 API Key 只能存在 Supabase Secrets，從 Edge Function 讀取。
```


