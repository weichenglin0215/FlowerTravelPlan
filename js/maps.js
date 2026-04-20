/**
 * maps.js — Google Maps JavaScript API 整合
 *
 * ⚠️ GOOGLE_MAPS_KEY 應為「限制過 HTTP 參照網址」的公開 Key
 *    可在 index.html / plan.html head 動態注入 <script> tag，
 *    或透過 Supabase Edge Function 代理（若需更嚴格保護）。
 *
 * 使用方式（plan.js 引入）：
 *   import { initMap, plotMarkers } from './maps.js';
 */

import { CONFIG } from './config.js';

// ── Google Maps API Key（HTTP Referer 限制，僅允許你的 GitHub Pages 網域）──
const GOOGLE_MAPS_KEY = CONFIG.GOOGLE_MAPS_KEY;

let _map        = null;   // google.maps.Map 實例
let _markers    = [];     // google.maps.Marker 陣列
let _apiLoaded  = false;

// ── 動態載入 Google Maps SDK ──────────────────────────────────
function loadGoogleMapsSDK() {
  return new Promise((resolve, reject) => {
    if (typeof google !== 'undefined' && google.maps) {
      console.log('[maps.js] ✅ Google Maps SDK 已載入，直接使用');
      resolve();
      return;
    }
    if (_apiLoaded) {
      console.log('[maps.js] ⏳ Google Maps SDK 載入中，等待 callback...');
      window.__googleMapsReady = resolve;
      return;
    }
    _apiLoaded = true;
    console.log('[maps.js] 📥 開始載入 Google Maps SDK...');

    window.__googleMapsReady = () => {
      console.log('[maps.js] ✅ Google Maps SDK 載入完成');
      resolve();
    };

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${GOOGLE_MAPS_KEY}&callback=__googleMapsReady&language=zh-TW&region=TW&loading=async`;
    script.async = true;
    script.defer = true;
    script.onerror = () => {
      console.error('[maps.js] ❌ Google Maps SDK 載入失敗');
      reject(new Error('Google Maps SDK 載入失敗'));
    };
    document.head.appendChild(script);
  });
}

/**
 * 初始化地圖
 * @param {string} containerId - 地圖容器的 element id
 * @param {number} lat - 中心緯度
 * @param {number} lng - 中心經度
 * @param {number} zoom - 縮放等級（預設 12）
 */
export async function initMap(containerId, lat = 35.6762, lng = 139.6503, zoom = 12) {
  console.log(`[maps.js] 🗺 initMap 呼叫 — 容器: ${containerId}, 座標: (${lat}, ${lng})`);
  try {
    await loadGoogleMapsSDK();

    const container = document.getElementById(containerId);
    if (!container) {
      console.warn('[maps.js] ❌ 找不到地圖容器:', containerId);
      return;
    }
    console.log('[maps.js] 🗺 建立地圖實例...');

    // 深色地圖樣式
    const darkStyle = [
      { elementType: 'geometry',         stylers: [{ color: '#1d1f2e' }] },
      { elementType: 'labels.text.fill', stylers: [{ color: '#8a90b0' }] },
      { elementType: 'labels.text.stroke', stylers: [{ color: '#1d1f2e' }] },
      { featureType: 'road',             elementType: 'geometry', stylers: [{ color: '#2c2f45' }] },
      { featureType: 'road.highway',     elementType: 'geometry', stylers: [{ color: '#38415e' }] },
      { featureType: 'water',            elementType: 'geometry', stylers: [{ color: '#141625' }] },
      { featureType: 'poi',              elementType: 'geometry', stylers: [{ color: '#242636' }] },
      { featureType: 'transit',          elementType: 'geometry', stylers: [{ color: '#1a1c2a' }] },
    ];

    _map = new google.maps.Map(container, {
      center: { lat, lng },
      zoom,
      styles: darkStyle,
      disableDefaultUI: false,
      zoomControl: true,
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: true,
    });

    console.log('[maps.js] ✅ 地圖實例建立完成');
  } catch (err) {
    console.error('[maps.js] ❌ initMap 失敗:', err);
  }
}

/**
 * 在地圖上標記所有景點
 * @param {Array<{lat, lng, title, description}>} locations
 */
export function plotMarkers(locations) {
  console.log(`[maps.js] 📍 plotMarkers 呼叫 — ${locations.length} 個地點`);
  if (!_map) { console.error('[maps.js] ❌ 地圖尚未初始化，無法標記'); return; }

  // 清除舊標記
  _markers.forEach(m => m.setMap(null));
  _markers = [];

  const bounds = new google.maps.LatLngBounds();

  locations.forEach((loc, idx) => {
    const position = { lat: Number(loc.lat), lng: Number(loc.lng) };

    const marker = new google.maps.Marker({
      position,
      map: _map,
      title: loc.title,
      label: {
        text: String(idx + 1),
        color: '#fff',
        fontWeight: 'bold',
        fontSize: '12px',
      },
      icon: {
        path: google.maps.SymbolPath.CIRCLE,
        scale: 16,
        fillColor:   '#7c6ae0',
        fillOpacity: 1,
        strokeColor: '#fff',
        strokeWeight: 2,
      },
      animation: google.maps.Animation.DROP,
    });

    if (loc.title || loc.description) {
      const infoWindow = new google.maps.InfoWindow({
        content: `
          <div style="font-family:Inter,sans-serif;padding:4px 2px;min-width:140px;">
            <strong style="font-size:.9rem;">${loc.title || ''}</strong>
            ${loc.description ? `<p style="font-size:.8rem;color:#555;margin-top:4px;">${loc.description}</p>` : ''}
          </div>
        `,
      });
      marker.addListener('click', () => infoWindow.open(_map, marker));
    }

    _markers.push(marker);
    bounds.extend(position);
  });

  if (_markers.length > 1) _map.fitBounds(bounds);
  console.log(`[maps.js] ✅ 地圖標記完成，共 ${_markers.length} 個標記`);
}

/**
 * 計算並顯示兩點間的導航路線（Directions API）
 * @param {Array<{lat, lng}>} waypoints
 */
export function plotRoute(waypoints) {
  if (!_map || waypoints.length < 2) return;

  const directionsService  = new google.maps.DirectionsService();
  const directionsRenderer = new google.maps.DirectionsRenderer({
    map: _map,
    polylineOptions: { strokeColor: '#6ee7d0', strokeWeight: 4, strokeOpacity: 0.85 },
    suppressMarkers: false,
  });

  const origin      = waypoints[0];
  const destination = waypoints[waypoints.length - 1];
  const stops       = waypoints.slice(1, -1).map(p => ({ location: new google.maps.LatLng(p.lat, p.lng) }));

  directionsService.route({
    origin:      new google.maps.LatLng(origin.lat, origin.lng),
    destination: new google.maps.LatLng(destination.lat, destination.lng),
    waypoints:   stops,
    travelMode:  google.maps.TravelMode.TRANSIT,
  }, (result, status) => {
    if (status === 'OK') {
      directionsRenderer.setDirections(result);
    } else {
      console.warn('[maps.js] Directions API 失敗:', status);
    }
  });
}
