-- ============================================================
-- FlowerTravelPlan — Supabase 資料庫初始化 Migration
-- 執行方式：Supabase Dashboard > SQL Editor > 貼入並執行
-- 注意：資料表名稱統一加上前綴 FlowerTravelPlan_ 以便與
--       同一 Supabase 專案中的其他應用程式共存
-- ============================================================


-- ════════════════════════════════════════════════════════════
-- 1. FlowerTravelPlan_trips 資料表
-- ════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public."FlowerTravelPlan_trips" (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at      timestamptz NOT NULL    DEFAULT now(),

  -- 基本資訊
  title           text        NOT NULL,
  destination     text        NOT NULL,
  start_date      date        NOT NULL,
  end_date        date        NOT NULL,
  travelers_count int4        NOT NULL    DEFAULT 1,

  -- 內容
  content_json    jsonb       NOT NULL    DEFAULT '{}'::jsonb,
  user_input      text,
  pdf_url         text
);

-- 索引（加速查詢）
CREATE INDEX IF NOT EXISTS "FlowerTravelPlan_trips_destination_idx"
  ON public."FlowerTravelPlan_trips" (destination);

CREATE INDEX IF NOT EXISTS "FlowerTravelPlan_trips_created_at_idx"
  ON public."FlowerTravelPlan_trips" (created_at DESC);

CREATE INDEX IF NOT EXISTS "FlowerTravelPlan_trips_content_gin_idx"
  ON public."FlowerTravelPlan_trips" USING GIN (content_json);


-- ════════════════════════════════════════════════════════════
-- 2. FlowerTravelPlan_search_cache 資料表
-- ════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public."FlowerTravelPlan_search_cache" (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  cache_key   text        NOT NULL UNIQUE,
  data        jsonb       NOT NULL    DEFAULT '{}'::jsonb,
  created_at  timestamptz NOT NULL    DEFAULT now(),
  expires_at  timestamptz NOT NULL
);

-- 索引
CREATE INDEX IF NOT EXISTS "FlowerTravelPlan_search_cache_expires_idx"
  ON public."FlowerTravelPlan_search_cache" (expires_at);


-- ════════════════════════════════════════════════════════════
-- 3. Row Level Security (RLS) — 開放匿名讀寫（開發初期）
--    正式上線後請縮緊權限（加入 user_id 欄位做使用者隔離）
--
-- ⚠️ 注意：CREATE POLICY 不支援 IF NOT EXISTS
--    若重複執行請先 DROP POLICY 或改用下方的 DO $$ 安全區塊
-- ════════════════════════════════════════════════════════════

-- 3-1 FlowerTravelPlan_trips
ALTER TABLE public."FlowerTravelPlan_trips" ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename  = 'FlowerTravelPlan_trips'
      AND policyname = 'FTP_anon_insert_trips'
  ) THEN
    CREATE POLICY "FTP_anon_insert_trips"
      ON public."FlowerTravelPlan_trips" FOR INSERT
      TO anon
      WITH CHECK (true);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename  = 'FlowerTravelPlan_trips'
      AND policyname = 'FTP_anon_select_trips'
  ) THEN
    CREATE POLICY "FTP_anon_select_trips"
      ON public."FlowerTravelPlan_trips" FOR SELECT
      TO anon
      USING (true);
  END IF;
END $$;

-- 3-2 FlowerTravelPlan_search_cache
ALTER TABLE public."FlowerTravelPlan_search_cache" ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename  = 'FlowerTravelPlan_search_cache'
      AND policyname = 'FTP_anon_insert_cache'
  ) THEN
    CREATE POLICY "FTP_anon_insert_cache"
      ON public."FlowerTravelPlan_search_cache" FOR INSERT
      TO anon
      WITH CHECK (true);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename  = 'FlowerTravelPlan_search_cache'
      AND policyname = 'FTP_anon_select_cache'
  ) THEN
    CREATE POLICY "FTP_anon_select_cache"
      ON public."FlowerTravelPlan_search_cache" FOR SELECT
      TO anon
      USING (true);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename  = 'FlowerTravelPlan_search_cache'
      AND policyname = 'FTP_anon_update_cache'
  ) THEN
    CREATE POLICY "FTP_anon_update_cache"
      ON public."FlowerTravelPlan_search_cache" FOR UPDATE
      TO anon
      USING (true);
  END IF;
END $$;


-- ════════════════════════════════════════════════════════════
-- 4. Supabase Storage：建立 FlowerTravelPlan-pdfs bucket
--    （此 SQL 僅供參考；實際應在 Dashboard > Storage 建立）
-- ════════════════════════════════════════════════════════════
-- INSERT INTO storage.buckets (id, name, public)
-- VALUES ('FlowerTravelPlan-pdfs', 'FlowerTravelPlan-pdfs', false)
-- ON CONFLICT (id) DO NOTHING;


-- ════════════════════════════════════════════════════════════
-- 5. 自動清理過期快取（建議設定 pg_cron）
-- ════════════════════════════════════════════════════════════
-- SELECT cron.schedule(
--   'FTP-clean-expired-cache',
--   '0 3 * * *',   -- 每日凌晨 3 點
--   $$ DELETE FROM public."FlowerTravelPlan_search_cache" WHERE expires_at < now(); $$
-- );
