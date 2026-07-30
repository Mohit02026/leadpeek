CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

CREATE TABLE IF NOT EXISTS campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  location TEXT NOT NULL,
  category TEXT NOT NULL,
  status TEXT DEFAULT 'pending',
  created_at TIMESTAMPTZ DEFAULT now(),
  total_found INTEGER DEFAULT 0,
  no_website_count INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID REFERENCES campaigns(id),
  business_name TEXT NOT NULL,
  phone TEXT,
  address TEXT,
  city TEXT,
  state TEXT,
  zip TEXT,
  category TEXT,
  subcategory TEXT,
  rating NUMERIC(2,1),
  review_count INTEGER,
  google_maps_url TEXT,
  has_website BOOLEAN DEFAULT false,
  website_url TEXT,
  template_slug TEXT,
  preview_url TEXT,
  published BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now(),
  CONSTRAINT leads_campaign_business_unique UNIQUE (campaign_id, business_name)
);

CREATE TABLE IF NOT EXISTS lead_status (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID REFERENCES leads(id) UNIQUE,
  status TEXT DEFAULT 'new',
  notes TEXT,
  called_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS leads_campaign_id_idx ON leads(campaign_id);
CREATE INDEX IF NOT EXISTS leads_has_website_idx ON leads(has_website);
CREATE INDEX IF NOT EXISTS lead_status_lead_id_idx ON lead_status(lead_id);
