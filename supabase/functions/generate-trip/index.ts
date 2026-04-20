/**
 * generate-trip/index.ts
 * Supabase Edge Function — 旅遊行程生成後端
 *
 * 接收前端行程需求 → 呼叫 Gemini API（含 Search Grounding）
 * → 呼叫 OpenWeatherMap → 回傳完整 JSON 行程
 *
 * ⚠️ 所有 API Key 從 Supabase Secrets 讀取，前端看不到任何 Key
 *
 * 部署指令：
 *   supabase functions deploy generate-trip
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';

// ── CORS Headers ──────────────────────────────────────────────
const CORS_HEADERS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

// ── Secrets（從 Supabase Secrets 注入）────────────────────────
const GEMINI_API_KEY    = Deno.env.get('GEMINI_API_KEY')    ?? '';
const OPENWEATHER_KEY   = Deno.env.get('OPENWEATHER_KEY')   ?? '';
const EXCHANGERATE_KEY  = Deno.env.get('EXCHANGERATE_KEY')  ?? '';
const SUPABASE_URL      = Deno.env.get('SUPABASE_URL')      ?? '';
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';

// ── 第三方 API 框架 ──────────────────────────────────────────
const AMADEUS_CLIENT_ID = Deno.env.get('AMADEUS_CLIENT_ID') ?? '';
const AMADEUS_SECRET    = Deno.env.get('AMADEUS_SECRET')    ?? '';
const SERPAPI_KEY       = Deno.env.get('SERPAPI_KEY')       ?? '';

// ── 快取資料表名稱 ────────────────────────────────────────────
const CACHE_TABLE = 'FlowerTravelPlan_search_cache';
const CACHE_TTL_HOURS = 24;

// ── 型別定義 ─────────────────────────────────────────────────
interface TripRequest {
  origin?:          string;
  destination:     string;
  start_date:      string;
  end_date:        string;
  travelers_count: number;
  trip_style?:     string;
  budget_level?:   string;
  user_input?:     string;
}

interface Activity {
  time:           string;
  name:           string;
  description:    string;
  web_search_url?: string;
  map_links?:      string;
  lat?:           number;
  lng?:           number;
  tags?:          string[];
  cost_twd?:      number;
}

interface DayPlan {
  title:      string;
  travel_between_locations_map_links?: string;
  activities: Activity[];
}

interface TripResponse {
  title:        string;
  destination:  string;
  trip_style:   string;
  budget_level: string;
  days:         DayPlan[];
  budget?: {
    flight?:     number;
    hotel?:      number;
    food?:       number;
    transport?:  number;
    activities?: number;
    shopping?:   number;
    emergency?:  number;
  };
  weather?: {
    temp:        string;
    description: string;
    icon:        string;
  };
  tips?: string[];
}

// ── 主程式 ────────────────────────────────────────────────────
serve(async (req: Request) => {
  // Preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: '僅接受 POST 請求' }, 405);
  }

  let body: TripRequest;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: '請求內容必須為 JSON 格式' }, 400);
  }

  // 基本驗證
  if (!body.destination || !body.start_date || !body.end_date) {
    return jsonResponse({ error: '缺少必要欄位：destination, start_date, end_date' }, 400);
  }

  const days = calcDays(body.start_date, body.end_date);
  if (days < 1 || days > 30) {
    return jsonResponse({ error: '行程天數須在 1 ~ 30 天之間' }, 400);
  }

  try {
    // 0) 查詢快取（相同目的地 + 天數 + 風格 + 預算）
    const cacheKey = buildCacheKey(body);
    const cached = await readCache(cacheKey);
    if (cached) {
      console.log('[generate-trip] 快取命中:', cacheKey);
      return jsonResponse(cached, 200);
    }

    // 1) 並行呼叫：Gemini + 天氣 + (未來可擴充：Amadeus/SerpAPI)
    const [tripContent, weather] = await Promise.all([
      generateTripWithGemini(body, days),
      fetchWeather(body.destination, body.start_date),
      // fetchFlights(body), // 預留位置
      // fetchHotelImages(body.destination), // 預留位置
    ]);

    // 2) 組合回傳結果
    const result: TripResponse = {
      ...tripContent,
      weather,
    };

    // 3) 寫入快取（非同步，不阻塞回傳）
    writeCache(cacheKey, result).catch(e =>
      console.warn('[generate-trip] 快取寫入失敗:', e)
    );

    return jsonResponse(result, 200);

  } catch (err) {
    console.error('[generate-trip] 錯誤:', err);
    return jsonResponse({ error: String(err) }, 500);
  }
});

// ── Gemini AI 行程生成 ────────────────────────────────────────

// 模型優先順序（經 ListModels API 確認可用）
const GEMINI_MODELS = [
  'gemini-2.5-flash',    // 首選：最新穩定版，65K output tokens
  'gemini-2.0-flash',    // 備援：穩定版，8K output tokens
];

/**
 * 呼叫 Gemini API，內建重試與備援邏輯
 * - 429 (Rate Limit)：等待後重試同一模型（最多 1 次）
 * - 404 (Model Not Found)：自動切換下一個模型
 * - 其他錯誤：直接拋出
 */
async function callGeminiAPI(prompt: string): Promise<string> {
  for (const model of GEMINI_MODELS) {
    // v1beta 支援 responseMimeType (強制 JSON 輸出)
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`;
    
    const requestBody = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature:      0.7,
        maxOutputTokens:  32768,   // gemini-2.5-flash 最大支援 65536，8192 不夠用於長行程
        responseMimeType: 'application/json',
      },
    };

    // 最多嘗試 2 次（原始 + 1 次 429 重試）
    for (let attempt = 0; attempt < 2; attempt++) {
      console.log(`[generate-trip] 嘗試模型: ${model} (第 ${attempt + 1} 次)`);

      const res = await fetch(url, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify(requestBody),
      });

      if (res.ok) {
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
        if (!text) throw new Error(`模型 ${model} 回傳空內容`);
        console.log(`[generate-trip] 模型 ${model} 成功回應`);
        return text;
      }

      const status = res.status;
      const errText = await res.text();

      // 429 Rate Limit → 等待後重試
      if (status === 429 && attempt === 0) {
        // 從錯誤訊息中嘗試解析等待時間，預設 30 秒
        const waitMatch = errText.match(/retry\s*in\s*([\d.]+)/i);
        const waitSec = waitMatch ? Math.min(Math.ceil(parseFloat(waitMatch[1])), 60) : 30;
        console.warn(`[generate-trip] 模型 ${model} 達到速率限制，等待 ${waitSec} 秒後重試...`);
        await new Promise(r => setTimeout(r, waitSec * 1000));
        continue;
      }

      // 404 Model Not Found → 跳到下一個模型
      if (status === 404) {
        console.warn(`[generate-trip] 模型 ${model} 不可用 (404)，嘗試下一個模型...`);
        break;
      }

      // 400 Bad Request (例如某些參數不支援) → 嘗試不帶 responseMimeType 重發
      if (status === 400 && errText.includes('responseMimeType')) {
        console.warn(`[generate-trip] 模型 ${model} 不支援 responseMimeType，改用純文字模式...`);
        const fallbackBody = {
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature:     0.7,
            maxOutputTokens: 8192,
          },
        };
        const fallbackRes = await fetch(url, {
          method:  'POST',
          headers: { 'Content-Type': 'application/json' },
          body:    JSON.stringify(fallbackBody),
        });
        if (fallbackRes.ok) {
          const data = await fallbackRes.json();
          return data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
        }
        // fallback 也失敗，跳到下一個模型
        break;
      }

      // 其他錯誤 → 直接拋出
      throw new Error(`Gemini API 錯誤 ${status} (${model}): ${errText.slice(0, 500)}`);
    }
  }

  throw new Error('所有 Gemini 模型均不可用，請稍後再試或檢查 API Key 配額');
}

async function generateTripWithGemini(req: TripRequest, days: number): Promise<TripResponse> {
  const styleLabels: Record<string, string> = {
    balanced: '均衡（景點＋美食＋文化）',
    culture:  '文化深度遊',
    food:     '美食饕餮',
    nature:   '自然探索',
    shopping: '購物血拼',
    relax:    '輕旅行放鬆',
  };
  const budgetLabels: Record<string, string> = {
    budget:   '省錢背包客（每日TWD 1,500以內）',
    moderate: '一般旅遊（每日TWD 2,500~4,000）',
    comfort:  '舒適旅行（每日TWD 5,000~8,000）',
    luxury:   '奢華體驗（每日TWD 10,000+）',
  };

  const style  = styleLabels[req.trip_style  ?? ''] ?? '均衡';
  const budget = budgetLabels[req.budget_level ?? ''] ?? '一般旅遊';

  const prompt = `
你是一位專業旅遊規劃師，請為以下旅遊需求規劃一份詳細行程，並以 JSON 格式回傳。

## 旅遊資訊
- 出發地點：${req.origin || '台北市'}
- 目的地：${req.destination}
- 出發日：${req.start_date}
- 回程日：${req.end_date}
- 天數：${days} 天
- 人數：${req.travelers_count} 人
- 風格：${style}
- 預算等級：${budget}
- 補充需求：${req.user_input || '無'}

## 輸出 JSON 格式（嚴格遵守，不要加 markdown code block）
{
  "title": "行程標題（目的地＋天數夜，例：東京5天4夜）",
  "destination": "${req.destination}",
  "trip_style": "${req.trip_style ?? 'balanced'}",
  "budget_level": "${req.budget_level ?? 'moderate'}",
  "days": [
    {
      "title": "第1天 主題（例1：從出發地抵達目的地＋景點活動+美食 或例2：A地點至B地點+景點活動+美食）",
      "travel_between_locations_map_links": "https://www.google.com/maps/search/?api=1&query=當天所有交通站點與景點地標",
      "activities": [
        {
          "time": "09:00",
          "name": "景點或活動名稱",
          "web_search_url": "https://www.google.com/search?q=景點名稱",
          "map_links": "https://www.google.com/maps/search/?api=1&query=景點名稱",
          "description": "2~3句具體說明，含交通方式、注意事項",
          "lat": 緯度（數字）,
          "lng": 經度（數字）,
          "tags": ["美食", "文化"],
          "cost_twd": 估算費用台幣（數字）
        }
      ]
    }
  ],
  "budget": {
    "flight":     來回機票台幣估算（整數）,
    "hotel":      住宿總費用台幣估算（整數）,
    "food":       餐飲總費用台幣估算（整數）,
    "transport":  交通總費用台幣估算（整數）,
    "activities": 景點門票台幣估算（整數）,
    "shopping":   購物預算台幣估算（整數）,
    "emergency":  緊急備用金台幣估算（整數）
  },
  "tips": ["針對補充需求的說明","行程與時間的矛盾說明", "實用旅遊小提示1", "小提示2", "小提示3"]
}

## 規則
1. 在第一天活動中，加入「從出發地抵達目的地」的相關活動，例如：從住家前往機場交通方式、班機編號、抵達目的地機場、前往住宿地點交通規劃、入住須知，並安排當天景點活動與美食。
2. 在中間天的活動中，加入「從A地點至B地點」的交通方式建議說明，以及安排當天景點活動與美食。
3. 在最後一天，加入「從目的地的住宿地點返回出發地」的相關活動，例如：前往機場交通方式、班機編號、返回住家交通方式，並安排當天景點活動與美食。
4. 每天安排 4~6 個活動（含早餐、午餐、晚餐）。
5. 每一項活動都必須包含 Google Maps 連結與 Google 搜尋網址。
6. 每一項活動都必須包含 lat、lng 座標供地圖標記。
7. 每一項活動都必須包含 cost_twd 估算費用（整數）。
8. 每一項活動都必須包含 tags（美食、文化、交通等）。
9. lat/lng 必須為真實地理座標且不得為 0。
10. 費用估算須符合預算等級且不得為 0。
11. 只回傳 JSON，不要任何額外文字或 markdown 標記。
`.trim();

  // 呼叫帶備援邏輯的 Gemini API
  const rawText = await callGeminiAPI(prompt);

  // 去除可能的 markdown code fences
  const jsonText = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();

  let parsed: TripResponse;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error(`Gemini 回傳內容無法解析為 JSON：${jsonText.slice(0, 200)}`);
  }

  return parsed;
}

// ── OpenWeatherMap 天氣 ───────────────────────────────────────
async function fetchWeather(destination: string, startDate: string): Promise<TripResponse['weather']> {
  if (!OPENWEATHER_KEY) return undefined;

  try {
    // 先用 Geocoding API 取得座標
    const geoRes = await fetch(
      `https://api.openweathermap.org/geo/1.0/direct?q=${encodeURIComponent(destination)}&limit=1&appid=${OPENWEATHER_KEY}`
    );
    const geoData: Array<{ lat: number; lon: number }> = await geoRes.json();
    if (!geoData.length) return undefined;

    const { lat, lon } = geoData[0];

    // 取得當前天氣（未來行程使用預報需 5-day forecast）
    const weatherRes = await fetch(
      `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${OPENWEATHER_KEY}&units=metric&lang=zh_tw`
    );
    const w = await weatherRes.json();

    const iconMap: Record<string, string> = {
      '01': '☀️', '02': '🌤', '03': '⛅', '04': '☁️',
      '09': '🌧', '10': '🌦', '11': '⛈', '13': '❄️', '50': '🌫',
    };
    const iconCode = String(w.weather?.[0]?.icon ?? '01').slice(0, 2);

    return {
      temp:        `${Math.round(w.main?.temp ?? 20)}°C`,
      description: w.weather?.[0]?.description ?? '晴天',
      icon:        iconMap[iconCode] ?? '⛅',
    };
  } catch (err) {
    console.warn('[generate-trip] 天氣 API 失敗:', err);
    return undefined;
  }
}

// ── 工具函式 ─────────────────────────────────────────────────
function calcDays(start: string, end: string): number {
  const ms = new Date(end).getTime() - new Date(start).getTime();
  return Math.max(1, Math.round(ms / 86400000) + 1);
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

// ── Supabase 快取 helpers（REST API）────────────────────────
function buildCacheKey(req: TripRequest): string {
  // 相同目的地 + 天數 + 風格 + 預算 才命中快取
  const days = calcDays(req.start_date, req.end_date);
  return [
    req.destination.toLowerCase().replace(/\s+/g, '-'),
    `${days}d`,
    req.trip_style  ?? 'balanced',
    req.budget_level ?? 'moderate',
  ].join('_');
}

async function readCache(key: string): Promise<TripResponse | null> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return null;
  try {
    const now = new Date().toISOString();
    const url = `${SUPABASE_URL}/rest/v1/${CACHE_TABLE}?cache_key=eq.${encodeURIComponent(key)}&expires_at=gt.${encodeURIComponent(now)}&select=data&limit=1`;
    const res = await fetch(url, {
      headers: {
        'apikey': SUPABASE_ANON_KEY,
        'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
      },
    });
    if (!res.ok) return null;
    const rows: Array<{ data: TripResponse }> = await res.json();
    return rows[0]?.data ?? null;
  } catch {
    return null;
  }
}

async function writeCache(key: string, data: TripResponse): Promise<void> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return;
  const expires = new Date(
    Date.now() + CACHE_TTL_HOURS * 3600 * 1000
  ).toISOString();
  await fetch(`${SUPABASE_URL}/rest/v1/${CACHE_TABLE}`, {
    method: 'POST',
    headers: {
      'apikey': SUPABASE_ANON_KEY,
      'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
      'Content-Type': 'application/json',
      'Prefer': 'resolution=merge-duplicates',  // upsert by unique cache_key
    },
    body: JSON.stringify({ cache_key: key, data, expires_at: expires }),
  });
}
