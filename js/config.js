/**
 * config.js — FlowerTravelPlan 前端全域設定
 * 
 * 🔐 安全提醒：
 * 1. 這裡存放的是「前端公開 Key」，這些 Key 必須在瀏覽器運行，無法完全隱藏。
 * 2. 務必在 Google Cloud Console 為 GOOGLE_MAPS_KEY 設定「HTTP 參照網址限制」。
 * 3. 機密私鑰 (如 Gemini API Key、Amadeus API Key) 請存放在 Supabase Secrets，不要放在這裡。
 */

export const CONFIG = {
  // Supabase 連線設定
  SUPABASE_URL: 'https://tpdznlutkzeficitudac.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRwZHpubHV0a3plZmljaXR1ZGFjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYyMzI2NTMsImV4cCI6MjA5MTgwODY1M30.Cid4HYePpAHA0oYffdm_5ZlthWt_nyAPpFjFcy4hsik',

  // Google Maps 設定 (需設網域限制)
  GOOGLE_MAPS_KEY: 'AIzaSyDZJoIX0yj2ZJy95WlAHi21nZquPouUz08',

  // Edge Function 端點
  API_ENDPOINTS: {
    GENERATE_TRIP: 'https://tpdznlutkzeficitudac.supabase.co/functions/v1/generate-trip'
  }
};
