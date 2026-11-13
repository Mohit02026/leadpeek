-- SEO reports are standalone (not tied to a lead): one row per run for a
-- domain, versioned per domain like page_versions. `sections` keeps each
-- OpenSEO call's raw result or the error it returned, so a failed check still
-- shows up in the report/PDF as a finding instead of failing the whole run.
-- slug/template_id stay NULL until a landing-page template is chosen — there
-- is deliberately no default template.
CREATE TABLE IF NOT EXISTS seo_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain TEXT NOT NULL,
  version INT NOT NULL,
  target_url TEXT NOT NULL,
  business_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'running',
  openseo_audit_id TEXT,
  sections JSONB NOT NULL DEFAULT '{}'::jsonb,
  report JSONB,
  error TEXT,
  template_id TEXT,
  slug TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  UNIQUE (domain, version)
);

CREATE INDEX IF NOT EXISTS seo_reports_domain_idx ON seo_reports(domain);
