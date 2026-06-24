-- Run this against your Railway PostgreSQL database
ALTER TABLE leads ADD COLUMN IF NOT EXISTS page_slug TEXT;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS page_content JSONB;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS deployed_at TIMESTAMPTZ;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS email_sent BOOLEAN DEFAULT false;

CREATE INDEX IF NOT EXISTS leads_page_slug_idx ON leads(page_slug);
