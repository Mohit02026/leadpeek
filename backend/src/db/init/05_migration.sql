-- published defaulted to true for every scraped lead (see 01_schema.sql),
-- and preview_url gets precomputed at import time as a placeholder "would-be"
-- slug — neither ever reflected whether the lead was actually deployed.
-- deploy_count is the only field the deploy flow itself controls, so it's
-- the reliable signal: correct published for every lead that was never
-- actually run through /deploy.
ALTER TABLE leads ALTER COLUMN published SET DEFAULT false;
UPDATE leads SET published = false WHERE deploy_count IS NULL OR deploy_count = 0;
