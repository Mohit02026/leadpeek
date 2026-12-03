-- The input a report run was given, kept for the record. Additive only.
-- seo_run_estimates.request: the estimate form exactly as the admin sent it (validated, no tokens).
-- seo_reports.user_input: { form, review, terms }: the form, and the answers the run's questions got, each with the question and the time.
-- The app adds these columns on first use (services/seoRunStore.ts ensureInputColumns), so this file and the app stay in step.
ALTER TABLE seo_run_estimates ADD COLUMN IF NOT EXISTS request JSONB;
ALTER TABLE seo_reports ADD COLUMN IF NOT EXISTS user_input JSONB;
