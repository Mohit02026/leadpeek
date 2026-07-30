-- Version numbers were inherited from the old leads.deploy_count counter,
-- which kept incrementing across the pre-page_versions era even though that
-- era's actual content is unrecoverable (see 06_migration's backfill note).
-- A lead with only one recoverable version should read "v1", not "v4" —
-- v1-v3 never existed as addressable pages and never will. Renumber
-- page_versions to reflect only what's actually there, then sync
-- leads.deploy_count to match so future deploys number correctly from here.
-- Does not touch any slug/URL — only the internal version bookkeeping.
WITH renumbered AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY lead_id ORDER BY created_at ASC) AS new_version
  FROM page_versions
)
UPDATE page_versions pv
SET version = renumbered.new_version
FROM renumbered
WHERE pv.id = renumbered.id;

UPDATE leads l
SET deploy_count = sub.cnt
FROM (
  SELECT lead_id, COUNT(*) AS cnt FROM page_versions GROUP BY lead_id
) sub
WHERE l.id = sub.lead_id;
