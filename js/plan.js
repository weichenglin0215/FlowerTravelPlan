/**
 * plan.js — plan.html 行程顯示頁主邏輯
 *
 * 功能：
 *  1. 從 URL querystring 讀取 trip id
 *  2. 從 Supabase 取得行程資料（content_json）
 *  3. 渲染每日行程卡片（timeline）
 *  4. 渲染預算摘要表
 *  5. 初始化地圖、天氣小工具
 *  6. 處理重新生成、分享連結按鈕
 */

import { getTripById } from './supabase.js';
import { initMap, plotMarkers } from './maps.js';
import { exportPDF } from './pdf.js';
import { DEMO_TRIP } from './demo-data.js';

// ── DOM 元素 ──────────────────────────────────────────────────
const loadingState   = document.getElementById('loading-state');
const errorState     = document.getElementById('error-state');
const errorMessage   = document.getElementById('error-message');
const daysGrid       = document.getElementById('days-grid');
const budgetSection  = document.getElementById('budget-section');
const budgetTbody    = document.getElementById('budget-tbody');
const weatherSection = document.getElementById('weather-section');
const planTitle      = document.getElementById('plan-title');
const metaDates      = document.getElementById('meta-dates');
const metaTravelers  = document.getElementById('meta-travelers');
const metaDest       = document.getElementById('meta-destination');
const metaDuration   = document.getElementById('meta-duration');
const tripStyleTag   = document.getElementById('trip-style-tag');
const tripBudgetTag  = document.getElementById('trip-budget-tag');

const btnPdf         = document.getElementById('btn-export-pdf');
const btnRegenerate  = document.getElementById('btn-regenerate');
const btnShare       = document.getElementById('btn-share');
const btnToggleMap   = document.getElementById('btn-toggle-map');
const mapPanel       = document.getElementById('map-panel');

// ── 主程式 ────────────────────────────────────────────────────
(async () => {
  console.log('[plan.js] 🚀 行程頁面啟動');
  const params = new URLSearchParams(window.location.search);

  // Demo 模式：plan.html?demo=true
  if (params.get('demo') === 'true') {
    console.log('[plan.js] 🎭 Demo 模式');
    showDemoBanner();
    renderTrip(DEMO_TRIP);
    return;
  }

  const tripId = params.get('id');
  console.log('[plan.js] 📋 行程 ID:', tripId);

  if (!tripId) {
    showError('缺少行程 ID，請從首頁重新生成。或使用 <a href="./plan.html?demo=true" style="color:var(--clr-primary)">預覽 Demo</a> 查看示範。');
    return;
  }

  console.log('[plan.js] 📡 向 Supabase 查詢行程資料...');
  const { data: trip, error } = await getTripById(tripId);

  if (error || !trip) {
    console.error('[plan.js] ❌ 取得行程失敗:', error);
    showError(error?.message || '找不到該行程，可能已刪除或連結失效。');
    return;
  }

  console.log('[plan.js] ✅ 取得行程成功:', trip.title);
  await renderTrip(trip);
})();

// ── 渲染行程 ──────────────────────────────────────────────────
async function renderTrip(trip) {
  console.log('[plan.js] 🎨 開始渲染行程資料...');
  const content = trip.content_json || {};

  // 更新 <title>
  document.title = `${trip.title || trip.destination} — FlowerTravelPlan`;

  // 標頭資訊
  planTitle.textContent = trip.title || `${trip.destination} 行程`;
  metaDest.textContent  = trip.destination;
  metaDates.textContent = `${trip.start_date} ～ ${trip.end_date}`;
  metaTravelers.textContent = `${trip.travelers_count} 人`;

  const days = calcDays(trip.start_date, trip.end_date);
  metaDuration.textContent = `${days} 天 ${days - 1} 夜`;

  // Tags
  const styleMap  = { balanced:'均衡遊', culture:'文化深度', food:'美食之旅', nature:'自然探索', shopping:'購物血拼', relax:'輕旅行' };
  const budgetMap = { budget:'省錢背包', moderate:'一般旅遊', comfort:'舒適旅行', luxury:'奢華體驗' };
  tripStyleTag.textContent  = styleMap[content.trip_style]  || '—';
  tripBudgetTag.textContent = budgetMap[content.budget_level] || '—';

  // 每日行程
  const days_data = content.days || [];
  if (days_data.length > 0) {
    renderDays(days_data, trip.start_date);
  } else {
    daysGrid.innerHTML = '<p style="color:var(--clr-text-sub);">無行程資料</p>';
  }
  daysGrid.style.display = 'flex';

  // 地圖標記
  const markers = extractMarkers(days_data);
  console.log(`[plan.js] 🗺 找到 ${markers.length} 個地圖標記點`);
  if (markers.length) {
    console.log('[plan.js] 🗺 初始化地圖，中心點:', markers[0]);
    await initMap('map-container', markers[0].lat, markers[0].lng);
    console.log('[plan.js] 🗺 地圖初始化完成，開始標記景點...');
    plotMarkers(markers);
    console.log('[plan.js] ✅ 景點標記完成');
    document.getElementById('map-placeholder').style.display = 'none';
    document.getElementById('map-container').style.display   = 'block';
  } else {
    console.warn('[plan.js] ⚠️ 行程中無有效的 lat/lng 座標，跳過地圖標記');
  }

  // Tips 旅遊小提示
  if (content.tips?.length) {
    console.log(`[plan.js] 💡 渲染 ${content.tips.length} 條旅遊小提示`);
    renderTips(content.tips);
  }

  // 預算
  if (content.budget) {
    console.log('[plan.js] 💰 渲染預算資料');
    renderBudget(content.budget);
  }

  // 天氣（若有）
  if (content.weather) {
    console.log('[plan.js] ⛅ 渲染天氣資料:', content.weather);
    renderWeather(content.weather);
  }

  // 隱藏載入中
  loadingState.style.display = 'none';
  console.log('[plan.js] 🎉 行程渲染完成！');
}

// ── 渲染每日卡片 ──────────────────────────────────────────────
function renderDays(days, startDateStr) {
  const startDate = new Date(startDateStr);

  days.forEach((day, idx) => {
    const dayDate = new Date(startDate);
    dayDate.setDate(startDate.getDate() + idx);
    const dateStr = `${dayDate.getMonth() + 1}/${dayDate.getDate()}（${['日','一','二','三','四','五','六'][dayDate.getDay()]}）`;

    const card = document.createElement('article');
    card.className = 'day-card';
    card.id = `day-card-${idx + 1}`;

    const activities = (day.activities || []).map(act => `
      <div class="timeline-item">
        <div class="timeline-time">${escHtml(act.time || '')}</div>
        <div class="timeline-name">${escHtml(act.name || act.place || '')}</div>
        <div class="timeline-desc">${escHtml(act.description || '')}</div>
        
        <div class="flex gap-sm" style="margin-top:var(--space-sm); flex-wrap:wrap;">
          ${act.web_search_url ? `
            <a href="${act.web_search_url}" target="_blank" class="btn btn-muted" style="font-size:.7rem; padding:0.25rem 0.6rem; background:hsl(210 20% 90%); display:inline-flex; align-items:center; gap:4px; text-decoration:none;">
              🔍 搜尋
            </a>` : ''}
          ${act.map_links ? `
            <a href="${act.map_links}" target="_blank" class="btn btn-muted" style="font-size:.7rem; padding:0.25rem 0.6rem; background:hsl(150 20% 90%); display:inline-flex; align-items:center; gap:4px; text-decoration:none;">
              📍 地圖
            </a>` : ''}
        </div>

        <div class="flex gap-sm" style="flex-wrap:wrap;margin-top:var(--space-xs);align-items:center;">
          ${act.tags?.length ? act.tags.map(t => `<span class="tag tag-muted">${escHtml(t)}</span>`).join('') : ''}
          ${act.cost_twd ? `<span class="tag tag-accent" style="margin-left:auto;">NT$ ${Number(act.cost_twd).toLocaleString('zh-TW')}</span>` : ''}
        </div>
      </div>
    `).join('');

    card.innerHTML = `
      <div class="day-card-header" role="button" aria-expanded="true" aria-controls="day-body-${idx + 1}">
        <div class="day-number">D${idx + 1}</div>
        <div>
          <div class="day-title">${escHtml(day.title || `第 ${idx + 1} 天`)}</div>
          <div class="day-date">${dateStr}</div>
        </div>
        <span aria-hidden="true" style="margin-left:auto;color:var(--clr-text-muted);font-size:1.1rem;">▲</span>
      </div>
      <div class="day-card-body" id="day-body-${idx + 1}">
        ${day.travel_between_locations_map_links ? `
          <div style="margin-bottom: var(--space-md); padding-bottom: var(--space-sm); border-bottom: 1px dashed var(--clr-border);">
            <a href="${day.travel_between_locations_map_links}" target="_blank" class="btn btn-primary" style="width:100%; display:flex; align-items:center; justify-content:center; gap:8px; background:var(--clr-accent); color:#fff; font-size:.9rem; padding:0.6rem;">
              🗺️ 查看當天行程路線 (Google Maps)
            </a>
          </div>
        ` : ''}
        <div class="timeline">${activities || '<p style="color:var(--clr-text-muted);font-size:.875rem;">無詳細行程</p>'}</div>
      </div>
    `;

    // Accordion toggle
    const header = card.querySelector('.day-card-header');
    const body   = card.querySelector('.day-card-body');
    const arrow  = header.querySelector('span[aria-hidden]');
    header.addEventListener('click', () => {
      const expanded = header.getAttribute('aria-expanded') === 'true';
      header.setAttribute('aria-expanded', String(!expanded));
      body.style.display  = expanded ? 'none' : 'block';
      arrow.textContent   = expanded ? '▼' : '▲';
    });

    daysGrid.appendChild(card);
  });
}

// ── 渲染預算 ──────────────────────────────────────────────────
function renderBudget(budget) {
  const items = [
    ['✈️ 機票（往返）', budget.flight],
    ['🏨 住宿',         budget.hotel],
    ['🍜 餐飲',         budget.food],
    ['🚌 交通',         budget.transport],
    ['🎡 景點門票',     budget.activities],
    ['🛍 購物預備金',   budget.shopping],
    ['🆘 緊急備用金',   budget.emergency],
  ];

  let total = 0;
  const rows = items
    .filter(([, v]) => v != null)
    .map(([label, val]) => {
      total += Number(val);
      return `<tr><td>${label}</td><td class="amount">${fmtTWD(val)}</td></tr>`;
    });

  rows.push(`<tr><td><strong>合計</strong></td><td class="amount"><strong>${fmtTWD(total)}</strong></td></tr>`);
  budgetTbody.innerHTML = rows.join('');
  budgetSection.style.display = 'block';
}

// ── 渲染旅遊小提示 ──────────────────────────────────────────
function renderTips(tips) {
  const tripContent = document.getElementById('trip-content');
  const section = document.createElement('div');
  section.className = 'card';
  section.style.marginTop = 'var(--space-xl)';
  section.innerHTML = `
    <h3 style="margin-bottom:var(--space-md);">💡 旅遊小提示</h3>
    <ul style="display:flex;flex-direction:column;gap:var(--space-sm);">
      ${tips.map(t => `
        <li style="display:flex;gap:var(--space-sm);align-items:flex-start;font-size:.9rem;color:var(--clr-text-sub);">
          <span style="color:var(--clr-accent);flex-shrink:0;">✓</span>
          <span>${escHtml(t)}</span>
        </li>
      `).join('')}
    </ul>
  `;
  tripContent.appendChild(section);
}

// ── 渲染天氣 ──────────────────────────────────────────────────
function renderWeather(weather) {
  document.getElementById('weather-temp').textContent = weather.temp || '—';
  document.getElementById('weather-desc').textContent = weather.description || '—';
  document.getElementById('weather-icon').textContent = weather.icon || '⛅';
  weatherSection.style.display = 'block';
}

// ── 工具函式 ──────────────────────────────────────────────────
function showError(msg) {
  loadingState.style.display = 'none';
  errorMessage.innerHTML     = msg;   // allow links in error msg
  errorState.style.display   = 'block';
}

function showDemoBanner() {
  const banner = document.createElement('div');
  banner.style.cssText = [
    'position:fixed', 'bottom:var(--space-xl)', 'left:50%',
    'transform:translateX(-50%)', 'z-index:999',
    'background:hsl(258 80% 65% / 0.95)', 'color:#fff',
    'padding:0.65rem 1.5rem', 'border-radius:var(--radius-full)',
    'font-size:.875rem', 'font-weight:600', 'box-shadow:var(--shadow-lg)',
    'white-space:nowrap',
  ].join(';');
  banner.textContent = '🎭 Demo 模式 — 此為範例行程，非真實資料';
  document.body.appendChild(banner);
  setTimeout(() => banner.style.opacity = '0.6', 5000);
}

function calcDays(start, end) {
  return Math.max(1, Math.round((new Date(end) - new Date(start)) / 86400000) + 1);
}

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtTWD(val) {
  return `NT$ ${Number(val).toLocaleString('zh-TW')}`;
}

function extractMarkers(days) {
  const markers = [];
  days.forEach(day => {
    (day.activities || []).forEach(act => {
      if (act.lat && act.lng) {
        markers.push({ lat: act.lat, lng: act.lng, title: act.name || act.place || '' });
      }
    });
  });
  return markers;
}

// ── 按鈕事件 ──────────────────────────────────────────────────
btnPdf.addEventListener('click', () => {
  exportPDF(planTitle.textContent);
});

btnRegenerate.addEventListener('click', () => {
  if (confirm('確定要重新生成行程？目前行程將被取代。')) {
    window.location.href = '/';
  }
});

btnShare.addEventListener('click', async () => {
  const url = window.location.href;
  try {
    await navigator.clipboard.writeText(url);
    showToast('連結已複製！', 'success');
  } catch {
    prompt('複製此連結：', url);
  }
});

let mapVisible = true;
btnToggleMap.addEventListener('click', () => {
  mapVisible = !mapVisible;
  mapPanel.style.display = mapVisible ? '' : 'none';
  btnToggleMap.innerHTML = mapVisible
    ? '<span aria-hidden="true">🗺</span> 切換地圖'
    : '<span aria-hidden="true">🗺</span> 顯示地圖';
});

// ── Toast ─────────────────────────────────────────────────────
function showToast(msg, type = 'success') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = msg;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3500);
}
