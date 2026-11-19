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

export interface Lead {
  id: string
  campaign_id: string
  business_name: string
  phone: string | null
  email: string | null
  city: string | null
  state: string | null
  category: string
  rating: number | null
  review_count: number | null
  google_maps_url: string | null
  facebook_url: string | null
  instagram_url: string | null
  contact_tier: number | null
  sources: string[] | null
  website_status: string | null
  website_url?: string | null
  template_slug: string | null
  preview_url: string | null
  published: boolean
  created_at: string
  page_slug: string | null
  deploy_count: number | null
  deployed_at: string | null
  email_sent: boolean
  status: LeadStatus
  notes: string | null
  called_at: string | null
  status_updated_at: string | null
  email_search_done: boolean
}

export interface Campaign {
  id: string
  location: string
  category: string
  status: 'pending' | 'running' | 'done' | 'failed'
  created_at: string
  total_found: number
  no_website_count: number
}

export interface LeadsStats {
  total: number
  new: number
  called: number
  converted: number
}
