-- Extend leads with enrichment fields
ALTER TABLE leads ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS sources TEXT[] DEFAULT '{}';
ALTER TABLE leads ADD COLUMN IF NOT EXISTS website_status TEXT DEFAULT 'unchecked';
ALTER TABLE leads ADD COLUMN IF NOT EXISTS website_last_checked_at TIMESTAMPTZ;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS contact_tier INT DEFAULT 4;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS name_normalized TEXT;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS phone_normalized TEXT;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS needs_facebook_check BOOLEAN DEFAULT false;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS facebook_url TEXT;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS instagram_url TEXT;

-- Staging: raw records from all sources before dedup
CREATE TABLE IF NOT EXISTS staging_businesses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  name_normalized TEXT NOT NULL,
  phone TEXT,
  phone_normalized TEXT,
  email TEXT,
  address TEXT,
  city TEXT,
  state TEXT,
  zip TEXT,
  category TEXT,
  website_url TEXT,
  rating NUMERIC(3,1),
  review_count INT,
  google_maps_url TEXT,
  facebook_url TEXT,
  instagram_url TEXT,
  sources TEXT[] DEFAULT '{}',
  website_status TEXT DEFAULT 'unchecked',
  website_last_checked_at TIMESTAMPTZ,
  needs_facebook_check BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Manual review queue
CREATE TABLE IF NOT EXISTS review_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID REFERENCES leads(id),
  staging_id UUID REFERENCES staging_businesses(id),
  reason TEXT NOT NULL,
  suggested_action TEXT,
  status TEXT DEFAULT 'pending',
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Facebook/IG deferred enrichment queue
CREATE TABLE IF NOT EXISTS facebook_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID REFERENCES leads(id),
  facebook_url TEXT,
  instagram_url TEXT,
  status TEXT DEFAULT 'pending',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  processed_at TIMESTAMPTZ
);

-- Indexes
CREATE INDEX IF NOT EXISTS leads_contact_tier_idx ON leads(contact_tier);
CREATE INDEX IF NOT EXISTS leads_email_idx ON leads(email);
CREATE INDEX IF NOT EXISTS leads_phone_norm_idx ON leads(phone_normalized);
CREATE INDEX IF NOT EXISTS staging_phone_idx ON staging_businesses(phone_normalized);
CREATE INDEX IF NOT EXISTS staging_name_zip_idx ON staging_businesses(name_normalized, zip);
