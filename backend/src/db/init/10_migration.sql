-- A report can be turned into a lead so the existing template editor and
-- deploy pipeline (versions, live link tracking) can be reused for that
-- business instead of building a second one.
ALTER TABLE seo_reports ADD COLUMN IF NOT EXISTS lead_id UUID REFERENCES leads(id) ON DELETE SET NULL;

-- Which step a running report is on, so the UI can show real progress
-- ("crawl:12/50" while crawling) instead of a blind spinner.
ALTER TABLE seo_reports ADD COLUMN IF NOT EXISTS progress TEXT;
