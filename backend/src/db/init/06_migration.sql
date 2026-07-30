-- Every deploy used to overwrite leads.page_slug/page_content/preview_url in
-- place, so older deployed links silently broke the moment a lead was
-- redeployed (pages.ts looked up by leads.page_slug, which only ever holds
-- the latest value) and there was no way to list past versions at all. This
-- table makes every deploy a permanent, independently-servable row instead.
CREATE TABLE IF NOT EXISTS page_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  version INT NOT NULL,
  template_id TEXT,
  page_content JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS page_versions_lead_id_idx ON page_versions(lead_id);
CREATE INDEX IF NOT EXISTS page_versions_slug_idx ON page_versions(slug);

-- Backfill: give every already-deployed lead's current (only known) version a
-- row, so existing live links keep working under the new lookup path.
INSERT INTO page_versions (lead_id, slug, version, template_id, page_content, created_at)
SELECT id, page_slug, GREATEST(deploy_count, 1), page_content->>'template_id', page_content, COALESCE(deployed_at, now())
FROM leads
WHERE page_slug IS NOT NULL AND page_content IS NOT NULL
ON CONFLICT (slug) DO NOTHING;
