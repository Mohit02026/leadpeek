// The only placeholders a generated page may use. The frontend (HtmlTemplate)
// fills them from the lead's own data, so the same design works for any lead.
// Keep this list in step with frontend/src/templates/HtmlTemplate.tsx.

export const TOKENS = [
  'business_name', 'phone', 'phone_href', 'city', 'state', 'location', 'category', 'address',
  'rating', 'review_count', 'tagline', 'hero_headline', 'hero_subheadline', 'hero_cta',
  'hero_image', 'hero_image_alt', 'image_2', 'image_2_alt', 'image_3', 'image_3_alt',
  'service_1', 'service_2', 'service_3', 'service_4', 'service_5', 'service_6',
  'benefit_1', 'benefit_2', 'benefit_3', 'benefit_4', 'concept_label', 'year',
] as const

export const TOKEN_RE = /\{\{\s*([a-z0-9_]+)\s*\}\}/gi
