-- Phase 1 SEO report inputs: the business being audited and the searches to
-- check. All optional — a report with only a URL still works, it just skips
-- the sections that need these.
ALTER TABLE seo_reports ADD COLUMN IF NOT EXISTS business_name TEXT;
ALTER TABLE seo_reports ADD COLUMN IF NOT EXISTS city TEXT;
ALTER TABLE seo_reports ADD COLUMN IF NOT EXISTS keywords TEXT[] NOT NULL DEFAULT '{}';
