/**
 * main.js — 首頁 index.html 的表單邏輯
 *
 * 功能：
 *  1. 驗證輸入表單
 *  2. 呼叫 Supabase Edge Function generate-trip
 *  3. 將結果儲存到 Supabase trips 資料表
 *  4. 跳轉到 plan.html?id=<tripId>
 *  5. 載入即時匯率並顯示
 */

import { saveTrip } from './supabase.js';
import { CONFIG } from './config.js';

// ── Edge Function URL ──────────────────────────────────────────
const EDGE_FUNCTION_URL = CONFIG.API_ENDPOINTS.GENERATE_TRIP;

// ── 取得 DOM 元素 ─────────────────────────────────────────────
const form = document.getElementById('trip-form');
const generateBtn = document.getElementById('generate-btn');
const btnText = generateBtn.querySelector('.btn-text');
const btnSpinner = document.getElementById('btn-spinner');
const formError = document.getElementById('form-error');

const destinationEl = document.getElementById('destination');
const originEl = document.getElementById('origin-location');
const startDateEl = document.getElementById('start-date');
const endDateEl = document.getElementById('end-date');
const travelersEl = document.getElementById('travelers-count');
const tripStyleEl = document.getElementById('trip-style');
const budgetLevelEl = document.getElementById('budget-level');
const userInputEl = document.getElementById('user-input');

const exchangeRateRow = document.getElementById('exchange-rate-row');
const exchangeRateDisp = document.getElementById('exchange-rate-display');

// 匯入匯出
const btnExport = document.getElementById('btn-export-config');
const btnImport = document.getElementById('btn-import-config');
const fileInput = document.getElementById('import-file-input');

// 成功跳轉區域
const successArea = document.getElementById('success-area');
const redirectBtn = document.getElementById('redirect-btn');

// ── 匯率載入（ExchangeRate-API，公開 endpoint，不需 Key） ─────
async function loadExchangeRate(targetCurrency = 'JPY') {
  try {
    const res = await fetch(`https://open.er-api.com/v6/latest/TWD`);
    const json = await res.json();
    if (json.result === 'success') {
      const rate = json.rates[targetCurrency];
      if (rate) {
        exchangeRateDisp.textContent = `1 TWD ≈ ${rate.toFixed(4)} ${targetCurrency}`;
        exchangeRateRow.style.display = 'flex';
      }
    }
  } catch {
    // 靜默失敗，匯率非必要功能
  }
}

// 根據目的地猜測貨幣
function guessCurrency(destination) {
  const map = {
    日本: 'JPY', japan: 'JPY', tokyo: 'JPY', 東京: 'JPY', 大阪: 'JPY', 京都: 'JPY',
    韓國: 'KRW', korea: 'KRW', seoul: 'KRW', 首爾: 'KRW',
    美國: 'USD', usa: 'USD', 紐約: 'USD',
    英國: 'GBP', 法國: 'EUR', 德國: 'EUR', 歐洲: 'EUR',
    泰國: 'THB', 曼谷: 'THB',
    澳洲: 'AUD', 新加坡: 'SGD',
  };
  const lower = destination.toLowerCase();
  for (const [key, currency] of Object.entries(map)) {
    if (lower.includes(key.toLowerCase())) return currency;
  }
  return 'USD';
}

destinationEl.addEventListener('blur', () => {
  const val = destinationEl.value.trim();
  if (val.length > 1) loadExchangeRate(guessCurrency(val));
});

// ── 表單驗證 ─────────────────────────────────────────────────
function validateForm() {
  const errs = [];
  if (!destinationEl.value.trim()) errs.push('請輸入目的地');
  if (!startDateEl.value) errs.push('請選擇出發日期');
  if (!endDateEl.value) errs.push('請選擇回程日期');
  if (!travelersEl.value) errs.push('請選擇旅行人數');
  if (startDateEl.value && endDateEl.value) {
    const diff = new Date(endDateEl.value) - new Date(startDateEl.value);
    if (diff < 0) errs.push('回程日期不能早於出發日期');
    if (diff > 30 * 86400000) errs.push('行程天數上限為 30 天');
  }
  return errs;
}

// ── 設定日期最小值 ────────────────────────────────────────────
const today = new Date().toISOString().split('T')[0];
startDateEl.min = today;
endDateEl.min = today;
startDateEl.addEventListener('change', () => {
  endDateEl.min = startDateEl.value;
  if (endDateEl.value && endDateEl.value < startDateEl.value) {
    endDateEl.value = startDateEl.value;
  }
});

// ── UI 輔助 ───────────────────────────────────────────────────
function setLoading(isLoading) {
  generateBtn.disabled = isLoading;
  btnText.textContent = isLoading ? '生成中…' : '✨ 生成行程';
  btnSpinner.style.display = isLoading ? 'block' : 'none';
}

function showError(msg) {
  formError.textContent = msg;
  formError.style.display = 'block';
  formError.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function clearError() {
  formError.textContent = '';
  formError.style.display = 'none';
  successArea.style.display = 'none'; // 同時清除成功訊息
}

// ── 表單送出 ─────────────────────────────────────────────────
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearError();

  const errs = validateForm();
  if (errs.length) { showError(errs.join('、')); return; }

  setLoading(true);

  const payload = {
    origin: originEl.value.trim() || '台北市',
    destination: destinationEl.value.trim(),
    start_date: startDateEl.value,
    end_date: endDateEl.value,
    travelers_count: Number(travelersEl.value),
    trip_style: tripStyleEl.value,
    budget_level: budgetLevelEl.value,
    user_input: userInputEl.value.trim(),
  };

  try {
    // 1) 呼叫 Edge Function 生成行程
    console.log('[main.js] 🚀 開始生成行程，請求內容:', payload);
    console.log(`[main.js] 📡 呼叫 Edge Function: ${EDGE_FUNCTION_URL}`);
    const days = Math.max(1, Math.round((new Date(payload.end_date) - new Date(payload.start_date)) / 86400000) + 1);
    console.log(`[main.js] • Gemini 將收到 — 出發點: ${payload.origin} | 目的地: ${payload.destination} | 天數: ${days}天 | 風格: ${payload.trip_style} | 預算: ${payload.budget_level}`);

    const res = await fetch(EDGE_FUNCTION_URL, {

      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      console.error('[main.js] ❌ Edge Function 回傳錯誤:', res.status, errBody);
      throw new Error(errBody.error || `HTTP ${res.status}`);
    }

    const result = await res.json();
    console.log('[main.js] ✅ Edge Function 回傳成功！行程標題:', result.title);
    console.log('[main.js] • Gemini 回傳結構:', {
      天數: result.days?.length,
      包含天氣: !!result.weather,
      包含預算: !!result.budget,
      提示數: result.tips?.length,
    });

    // 2) 存入 Supabase trips 資料表
    const tripRecord = {
      title: result.title || `${payload.destination} ${calcDays(payload.start_date, payload.end_date)}天${calcDays(payload.start_date, payload.end_date) - 1}夜`,
      destination: payload.destination,
      start_date: payload.start_date,
      end_date: payload.end_date,
      travelers_count: payload.travelers_count,
      user_input: payload.user_input,
      content_json: result,         // 完整 AI 回傳結果（JSONB）
    };

    console.log('[main.js] 💾 儲存行程到 Supabase...');
    const { data: saved, error: dbErr } = await saveTrip(tripRecord);
    if (dbErr) {
      console.error('[main.js] ❌ Supabase 儲存失敗:', dbErr);
      throw new Error('行程儲存失敗：' + dbErr.message);
    }

    console.log('[main.js] ✅ Supabase 儲存成功！行程 ID:', saved.id);

    // 停止載入狀態，顯示成功按鈕
    setLoading(false);
    successArea.style.display = 'block';
    successArea.scrollIntoView({ behavior: 'smooth' });

    // 點擊後才跳轉
    redirectBtn.onclick = () => {
      console.log('[main.js] ➡️ 手動觸發跳轉 (另開新分頁)...');
      window.open(`./plan.html?id=${saved.id}`, '_blank');
    };

    console.log('[main.js] ✨ 請點擊網頁上的按鈕查看行程。');


  } catch (err) {
    console.error('[main.js]', err);
    showError('行程生成失敗：' + err.message + '。請稍後再試。');
    setLoading(false);
  }
});

// ── 本機 Ollama AI 生成（除錯用）────────────────────────────────
const localBtn = document.getElementById('generate-local-btn');
const localBtnText = document.getElementById('local-btn-text');
const localSpinner = document.getElementById('local-btn-spinner');

const OLLAMA_URL = 'http://localhost:11434/api/chat';
//const OLLAMA_MODEL = 'gemma4:31b'; //容量大又慢，測試需要快速回應。
const OLLAMA_MODEL = 'gemma4';

function setLocalLoading(isLoading) {
  localBtn.disabled = isLoading;
  generateBtn.disabled = isLoading;  // 同時禁用雲端按鈕
  localBtnText.textContent = isLoading ? '本機生成中…' : '🖥 本機AI生成(除錯用)';
  localSpinner.style.display = isLoading ? 'block' : 'none';
}

localBtn.addEventListener('click', async () => {
  clearError();

  const errs = validateForm();
  if (errs.length) { showError(errs.join('、')); return; }

  setLocalLoading(true);

  const payload = {
    origin: originEl.value.trim() || '台北市',
    destination: destinationEl.value.trim(),
    start_date: startDateEl.value,
    end_date: endDateEl.value,
    travelers_count: Number(travelersEl.value),
    trip_style: tripStyleEl.value,
    budget_level: budgetLevelEl.value,
    user_input: userInputEl.value.trim(),
  };

  const days = calcDays(payload.start_date, payload.end_date);

  console.log('[main.js] 🖥 === 本機 Ollama 模式 ===');
  console.log('[main.js] 🖥 請求內容:', payload);
  console.log(`[main.js] 🖥 出發點: ${payload.origin} | 目的地: ${payload.destination} | 天數: ${days}天 | 風格: ${payload.trip_style} | 預算: ${payload.budget_level}`);
  console.log(`[main.js] 🖥 呼叫 Ollama: ${OLLAMA_URL} (模型: ${OLLAMA_MODEL})`);

  // 組裝與雲端相同的 prompt
  const styleLabels = { balanced: '均衡（景點＋美食＋文化）', culture: '文化深度遊', food: '美食饕餮', nature: '自然探索', shopping: '購物血拼', relax: '輕旅行放鬆' };
  const budgetLabels = { budget: '省錢背包客（每日TWD 1,500以內）', moderate: '一般旅遊（每日TWD 2,500~4,000）', comfort: '舒適旅行（每日TWD 5,000~8,000）', luxury: '奢華體驗（每日TWD 10,000+）' };
  const style = styleLabels[payload.trip_style] || '均衡';
  const budget = budgetLabels[payload.budget_level] || '一般旅遊';

  const prompt = `你是一位專業旅遊規劃師，請為以下旅遊需求規劃一份詳細行程，並以 JSON 格式回傳。

## 旅遊資訊
- 出發地點：${payload.origin}
- 目的地：${payload.destination}
- 出發日：${payload.start_date}
- 回程日：${payload.end_date}
- 天數：${days} 天
- 人數：${payload.travelers_count} 人
- 風格：${style}
- 預算等級：${budget}
- 補充需求：${payload.user_input || '無'}

## 輸出 JSON 格式（嚴格遵守，不要加 markdown code block）
{
  "title": "行程標題（目的地＋天數夜，例：東京5天4夜）",
  "destination": "${payload.destination}",
  "trip_style": "${payload.trip_style}",
  "budget_level": "${payload.budget_level}",
  "days": [
    {
      "title": "第1天 主題（例1：從出發地抵達目的地＋景點活動+美食 或例2：A地點至B地點+景點活動+美食 或例3：景點活動+美食）",
      "travel_between_locations_map_links": "https://www.google.com/maps/search/?api=1&query=所有地點當天的所有交通站點包括：捷運、地鐵、火車站、巴士站、機場、碼頭地點與景點名稱（包含景點活動+美食）。",
      "activities": [
        {
          "time": "09:00",
          "name": "景點或活動名稱",
          "web_search_url":"https://www.google.com/search?q=景點或活動名稱或相關網站連結",
          "map_links":"https://www.google.com/maps/search/?api=1&query=A地點至B地點或多地點行程+景點或活動名稱",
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
    "flight": 來回機票台幣估算（整數）,
    "hotel": 住宿總費用台幣估算（整數）,
    "food": 餐飲總費用台幣估算（整數）,
    "transport": 交通總費用台幣估算（整數）,
    "activities": 景點門票台幣估算（整數）,
    "shopping": 購物預算台幣估算（整數）,
    "emergency": 緊急備用金台幣估算（整數）
  },
  "tips": ["針對補充需求的說明","行程與時間的矛盾說明", "實用旅遊小提示1", "小提示2", "小提示3"]
}

## 規則
Google map 的搜尋文字請以 'A地點 + "至" + B地點' 格式，只能有兩個地點，且中間不能留下任何空格。

1. 在第一天活動中，加入「從出發地抵達目的地」的相關活動，
- 從住家前往出發地機場的詳細交通安排建議，包含交通工具與預估時間、航站編號。
- 航空公司、班機編號、起飛時間與抵達目的地機場時間。
- 從目的地機場前往住宿地點的交通規劃，飯店入住須知，並安排當天行程的景點或活動+美食。
- https://www.google.com/maps/search/?api=1&query=搜尋「從出發地機場前往目的地住宿地點的交通規劃」。
2. 除了起訖日之外，在中間的活動中，加入「從A地點至B地點」的交通方式建議說明與google map 搜尋行程連結，以及安排當天的景點活動+美食。
3. 在最後一天，加入「從目的地的住宿地點返回出發地」的相關活動。
- 從目的地的住宿地點前往機場的交通方式或交通工具與預估時間、航站編號。
- 返航的航空公司、班機編號、起飛時間與抵達出發地的機場時間。
- 從出發地機場返回住家交通方式或交通工具。
4. 每天安排 4~6 個活動（含早餐、午餐、晚餐）
5. 每一項景點或活動，都必須包含 google maps 連結，供使用者查詢前後兩個景點的相關位置。以及 google 搜尋網址，供使用者查詢詳細資訊。
6. 在每一項景點或活動中，都必須包含 lat、lng 座標，供地圖標記使用。
7. 在每一項景點或活動中，都必須包含 cost_twd 估算費用台幣（整數），以及交通方式、注意事項。
8. 在每一項景點或活動中，都必須包含 tags，例如："美食", "文化", "自然", "購物", "休閒", "交通", "住宿", "其他"。
9. lat/lng 必須為真實地理座標，且不得為 0。
10. 費用估算須符合指定預算等級，且不得為 0。
11. 第一天從抵達機場開始，最後一天以返回機場結束。
5. 只回傳 JSON，不要任何額外文字或 markdown 標記
`;

  //顯示prompt到 console
  console.log('[main.js] 🖥 Prompt :', prompt);
  console.log('[main.js] 🖥 Prompt 長度:', prompt.length, '字');

  try {
    // 1) 呼叫本機 Ollama
    const startTime = performance.now();
    console.log('[main.js] 🖥 開始呼叫 Ollama（本機模型回應較慢，請耐心等待）...');

    const ollamaRes = await fetch(OLLAMA_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        messages: [{ role: 'user', content: prompt }],
        stream: false,
        format: 'json',
        options: {
          temperature: 0.7,
          num_predict: 32768,
        },
      }),
    });

    const elapsed = ((performance.now() - startTime) / 1000).toFixed(1);

    if (!ollamaRes.ok) {
      const errText = await ollamaRes.text();
      console.error(`[main.js] 🖥 ❌ Ollama 回傳錯誤 ${ollamaRes.status}:`, errText);
      throw new Error(`Ollama 錯誤 ${ollamaRes.status}: ${errText.slice(0, 200)}`);
    }

    const ollamaData = await ollamaRes.json();
    const rawText = ollamaData?.message?.content ?? '';
    console.log(`[main.js] 🖥 ✅ Ollama 回應完成（耗時 ${elapsed} 秒）`);
    console.log('[main.js] 🖥 原始回應:', rawText);
    console.log('[main.js] 🖥 原始回應長度:', rawText.length, '字');

    // 清理可能的 markdown code fences
    const jsonText = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();

    let result;
    try {
      result = JSON.parse(jsonText);
    } catch {
      console.error('[main.js] 🖥 ❌ JSON 解析失敗，原始內容:', jsonText.slice(0, 500));
      throw new Error(`Ollama 回傳內容無法解析為 JSON：${jsonText.slice(0, 200)}`);
    }

    console.log('[main.js] 🖥 ✅ JSON 解析成功！行程標題:', result.title);
    console.log('[main.js] 🖥 回傳結構:', {
      天數: result.days?.length,
      包含預算: !!result.budget,
      提示數: result.tips?.length,
    });

    // 2) 存入 Supabase（與雲端流程相同）
    const tripRecord = {
      title: result.title || `${payload.destination} ${days}天${days - 1}夜`,
      destination: payload.destination,
      start_date: payload.start_date,
      end_date: payload.end_date,
      travelers_count: payload.travelers_count,
      user_input: payload.user_input,
      content_json: result,
    };

    console.log('[main.js] 🖥 💾 儲存行程到 Supabase...');
    const { data: saved, error: dbErr } = await saveTrip(tripRecord);
    if (dbErr) {
      console.error('[main.js] 🖥 ❌ Supabase 儲存失敗:', dbErr);
      throw new Error('行程儲存失敗：' + dbErr.message);
    }

    console.log('[main.js] 🖥 ✅ 儲存成功！行程 ID:', saved.id);

    // 停止載入狀態，顯示成功按鈕
    setLocalLoading(false);
    successArea.style.display = 'block';
    successArea.scrollIntoView({ behavior: 'smooth' });

    // 點擊後才跳轉
    redirectBtn.onclick = () => {
      console.log('[main.js] 🖥 ➡️ 手動觸發跳轉 (另開新分頁)...');
      window.open(`./plan.html?id=${saved.id}`, '_blank');
    };

    console.log('[main.js] 🖥 ✨ 請點擊網頁上的按鈕查看行程。');


  } catch (err) {
    console.error('[main.js] 🖥', err);
    if (err.message.includes('Failed to fetch') || err.message.includes('NetworkError')) {
      showError(`無法連線到本機 Ollama。請確認 Ollama 已啟動，且 ${OLLAMA_MODEL} 模型已下載。\n指令：ollama run ${OLLAMA_MODEL}`);
    } else {
      showError('本機 AI 生成失敗：' + err.message);
    }
    setLocalLoading(false);
  }
});

// ── 工具函式 ─────────────────────────────────────────────────
function calcDays(start, end) {
  const ms = new Date(end) - new Date(start);
  return Math.max(1, Math.round(ms / 86400000) + 1);
}

// ── 匯出匯入邏輯 ─────────────────────────────────────────────
btnExport.addEventListener('click', () => {
  const data = {
    origin: originEl.value,
    destination: destinationEl.value,
    start_date: startDateEl.value,
    end_date: endDateEl.value,
    travelers_count: travelersEl.value,
    trip_style: tripStyleEl.value,
    budget_level: budgetLevelEl.value,
    user_input: userInputEl.value,
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `travel-plan-${destinationEl.value || 'config'}.json`;
  a.click();
  URL.revokeObjectURL(url);
  console.log('[main.js] 📤 配置已匯出');
});

btnImport.addEventListener('click', () => {
  fileInput.click();
});

fileInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const data = JSON.parse(e.target.result);
      if (data.origin) originEl.value = data.origin;
      if (data.destination) destinationEl.value = data.destination;
      if (data.start_date) startDateEl.value = data.start_date;
      if (data.end_date) endDateEl.value = data.end_date;
      if (data.travelers_count) travelersEl.value = data.travelers_count;
      if (data.trip_style) tripStyleEl.value = data.trip_style;
      if (data.budget_level) budgetLevelEl.value = data.budget_level;
      if (data.user_input) userInputEl.value = data.user_input;

      console.log('[main.js] 📥 配置已匯入');
      startDateEl.dispatchEvent(new Event('change')); // 觸發連動更新
    } catch (err) {
      alert('匯入失敗，請確認檔案格式正確。');
    }
  };
  reader.readAsText(file);
  e.target.value = ''; // 清空以利下次觸發
});
