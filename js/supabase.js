/**
 * supabase.js — Supabase 客戶端（使用官方 CDN ESM Build）
 *
 * ⚠️ 只存放 SUPABASE_URL 與 SUPABASE_ANON_KEY（公開 Key）
 *    其餘 API Key 一律存放在 Supabase Edge Function Secrets。
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { CONFIG } from './config.js';

// ── 建立 Supabase 客戶端 ──────────────────────────────────────
export const supabase = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY);

// ── 工具函式 ──────────────────────────────────────────────────

/**
 * 將行程資料儲存到 trips 資料表
 * @param {Object} tripData
 * @returns {Promise<{data, error}>}
 */
export async function saveTrip(tripData) {
  const { data, error } = await supabase
    .from('FlowerTravelPlan_trips')
    .insert([tripData])
    .select()
    .single();
  return { data, error };
}

/**
 * 根據 ID 讀取單筆行程
 * @param {string} tripId - uuid
 * @returns {Promise<{data, error}>}
 */
export async function getTripById(tripId) {
  const { data, error } = await supabase
    .from('FlowerTravelPlan_trips')
    .select('*')
    .eq('id', tripId)
    .single();
  return { data, error };
}

/**
 * 讀取最近 N 筆行程（首頁歷史記錄用）
 * @param {number} limit
 * @returns {Promise<{data, error}>}
 */
export async function getRecentTrips(limit = 10) {
  const { data, error } = await supabase
    .from('FlowerTravelPlan_trips')
    .select('id, title, destination, start_date, end_date, travelers_count, created_at')
    .order('created_at', { ascending: false })
    .limit(limit);
  return { data, error };
}

/**
 * 更新行程的 pdf_url
 * @param {string} tripId
 * @param {string} pdfUrl
 */
export async function updateTripPdfUrl(tripId, pdfUrl) {
  const { data, error } = await supabase
    .from('FlowerTravelPlan_trips')
    .update({ pdf_url: pdfUrl })
    .eq('id', tripId)
    .select()
    .single();
  return { data, error };
}

/**
 * 從 search_cache 讀取快取資料
 * @param {string} cacheKey
 */
export async function getCacheEntry(cacheKey) {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('FlowerTravelPlan_search_cache')
    .select('data')
    .eq('cache_key', cacheKey)
    .gt('expires_at', now)
    .single();
  return { data, error };
}

/**
 * 寫入 search_cache
 * @param {string} cacheKey
 * @param {Object} cacheData
 * @param {number} ttlHours - 快取有效時數（預設 24）
 */
export async function setCacheEntry(cacheKey, cacheData, ttlHours = 24) {
  const now = new Date();
  const expires = new Date(now.getTime() + ttlHours * 3600 * 1000).toISOString();

  const { data, error } = await supabase
    .from('FlowerTravelPlan_search_cache')
    .upsert([{ cache_key: cacheKey, data: cacheData, expires_at: expires }], { onConflict: 'cache_key' });
  return { data, error };
}

export default supabase;
