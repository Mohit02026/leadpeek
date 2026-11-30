-- What a report run had collected when it failed after collecting (the typed sections only, size-capped by the app).
-- Additive only. The app also adds this column on first use (services/seoRunStore.ts), so this file and the app stay in step.
-- Never read by the public report endpoints: they select named columns.
ALTER TABLE seo_reports ADD COLUMN IF NOT EXISTS partial_json JSONB;
