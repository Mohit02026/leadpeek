-- OpenSEO call cache: a response kept between report runs so a repeat call for the same data is not bought
-- again. Additive only. The app also creates this table on first use (services/callCacheStore.ts), so this
-- file and the app stay in step. response is {text, structured}; bytes is its size, hits counts reuses.
CREATE TABLE IF NOT EXISTS seo_call_cache (
  key TEXT PRIMARY KEY,
  tool TEXT NOT NULL,
  response JSONB NOT NULL,
  bytes INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_hit_at TIMESTAMPTZ,
  hits INT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS seo_call_cache_created_at_idx ON seo_call_cache (created_at);
