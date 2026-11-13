-- AI-written page designs saved as reusable templates. The HTML holds {{tokens}}
-- (business name, phone, city...) that the frontend fills from each lead, so a
-- design generated for one SEO report can be picked for any lead afterwards,
-- like the compiled templates.
CREATE TABLE IF NOT EXISTS html_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  swatches TEXT[] NOT NULL DEFAULT ARRAY['#1B2A41', '#BC8F3D', '#F1E8E8'],
  tags TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
  html TEXT NOT NULL,
  source_report_id UUID REFERENCES seo_reports(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One row per generation attempt for a report: which engine wrote it, the QA
-- result, and the template it became when QA passed.
CREATE TABLE IF NOT EXISTS pitch_pages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES seo_reports(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'generating',
  provider TEXT NOT NULL,
  attempts INT NOT NULL DEFAULT 0,
  checks JSONB NOT NULL DEFAULT '[]'::jsonb,
  error TEXT,
  html_template_id UUID REFERENCES html_templates(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS pitch_pages_report_idx ON pitch_pages(report_id);
