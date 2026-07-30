-- Track the base slug and how many times a lead has been deployed, so
-- redeploying (e.g. trying a different template) gets its own numbered slug
-- instead of overwriting the previously-live page.
ALTER TABLE leads ADD COLUMN IF NOT EXISTS page_slug_base TEXT;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS deploy_count INT DEFAULT 0;
