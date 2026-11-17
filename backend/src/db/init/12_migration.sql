-- SEO report v2: the 13-page pipeline (backend/src/report). Additive only: old rows keep
-- report_version 1 and keep reading from `report` (the v0 shape); new rows leave `report`
-- NULL and keep the finished ReportData in `report_json`.
ALTER TABLE seo_reports ADD COLUMN IF NOT EXISTS report_version SMALLINT NOT NULL DEFAULT 1;
ALTER TABLE seo_reports ADD COLUMN IF NOT EXISTS report_json JSONB;

-- The server-rendered PDF. NULL with pdf_status 'unavailable' when the server has no Chrome;
-- the HTML report is rendered again from report_json on request, so it is not stored.
ALTER TABLE seo_reports ADD COLUMN IF NOT EXISTS report_pdf BYTEA;
ALTER TABLE seo_reports ADD COLUMN IF NOT EXISTS pdf_status TEXT;
ALTER TABLE seo_reports ADD COLUMN IF NOT EXISTS pdf_note TEXT;

-- What a run was asked to do and what it did. No tokens: run_config is the RunConfig and
-- run_calls is the call log (tool, arguments, outcome), never a response body.
ALTER TABLE seo_reports ADD COLUMN IF NOT EXISTS run_config JSONB;
ALTER TABLE seo_reports ADD COLUMN IF NOT EXISTS run_calls JSONB;
ALTER TABLE seo_reports ADD COLUMN IF NOT EXISTS run_max_calls INT;
ALTER TABLE seo_reports ADD COLUMN IF NOT EXISTS run_calls_used INT;
ALTER TABLE seo_reports ADD COLUMN IF NOT EXISTS estimate_id UUID;

-- Per-stage progress ([{stage, state, detail}]) and the last time the run reported anything,
-- so a run that died with the server can be told apart from a slow one.
ALTER TABLE seo_reports ADD COLUMN IF NOT EXISTS stage_progress JSONB;
ALTER TABLE seo_reports ADD COLUMN IF NOT EXISTS progress_at TIMESTAMPTZ;

-- 'ai' (Anthropic API), 'handoff' (answered through the Claude Code handoff) or 'template' (fixed wording).
ALTER TABLE seo_reports ADD COLUMN IF NOT EXISTS narrative_source TEXT;

-- A run starts only from an estimate the admin was shown: single use, short lived, bound to
-- the admin who asked for it and to the exact config and cap (plan_hash).
CREATE TABLE IF NOT EXISTS seo_run_estimates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by TEXT NOT NULL,
  lead_id UUID REFERENCES leads(id) ON DELETE SET NULL,
  business_type TEXT NOT NULL,
  config JSONB NOT NULL,
  max_calls INT NOT NULL,
  plan JSONB NOT NULL,
  plan_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  consumed_at TIMESTAMPTZ
);
