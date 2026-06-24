export type UserRole = 'admin' | 'caller'

export type LeadStatus =
  | 'new'
  | 'called'
  | 'tried'
  | 'callback'
  | 'interested'
  | 'not_interested'
  | 'converted'
  | 'do_not_call'

export type CampaignStatus = 'pending' | 'running' | 'done' | 'failed'

export interface Lead {
  id: string
  campaign_id: string
  business_name: string
  phone: string | null
  address: string | null
  city: string | null
  state: string | null
  zip: string | null
  category: string
  subcategory: string | null
  rating: number | null
  review_count: number | null
  google_maps_url: string | null
  has_website: boolean
  website_url: string | null
  template_slug: string | null
  preview_url: string | null
  published: boolean
  created_at: string
  status: LeadStatus
  notes: string | null
  called_at: string | null
  status_updated_at: string | null
}

export interface Campaign {
  id: string
  location: string
  category: string
  status: CampaignStatus
  created_at: string
  total_found: number
  no_website_count: number
}
