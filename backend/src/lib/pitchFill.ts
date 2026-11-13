// Node-side token filler, used by the eval script to render a template the way
// the frontend's HtmlTemplate does. Keep the claim filter and token names in
// step with frontend/src/templates/HtmlTemplate.tsx.

const CLAIM = /licensed|insured|bonded|free\b|guarantee|warrant|flat[- ]rate|upfront|no hidden|satisfaction|same[- ]day|24\/7|24[- ]hour|years|certified|award/i
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export interface LeadPage {
  business_name: string; phone: string; city: string; state: string; category: string
  services: string[]; benefits: string[]; extras?: Record<string, string>
}

export function tokenValues(d: LeadPage): Record<string, string> {
  const v: Record<string, string> = {
    business_name: d.business_name, phone: d.phone, phone_href: d.phone.replace(/[^\d+]/g, ''), city: d.city, state: d.state,
    location: [d.city, d.state].filter(Boolean).join(', '), category: d.category, address: d.extras?.address ?? '',
    rating: d.extras?.rating ?? '', review_count: d.extras?.review_count ?? '',
    hero_image: d.extras?.hero_image ?? '', hero_image_alt: d.extras?.hero_image_alt ?? '', image_2: d.extras?.image_2 ?? '',
    image_2_alt: d.extras?.image_2_alt ?? '', image_3: d.extras?.image_3 ?? '', image_3_alt: d.extras?.image_3_alt ?? '',
    concept_label: `Redesign concept by Exchange Four for ${d.business_name}. Not the live site.`, year: String(new Date().getFullYear()),
  }
  d.services.filter(s => !CLAIM.test(s)).slice(0, 6).forEach((s, i) => { v[`service_${i + 1}`] = s })
  return v
}

const TOKEN = /\{\{\s*([a-z0-9_]+)\s*\}\}/gi
const emptyIn = (inner: string, v: Record<string, string>) => [...inner.matchAll(TOKEN)].some(m => !v[m[1].toLowerCase()])
const LEAF = /<(\w+)([^>]*\sdata-optional(?![\w-])[^>]*)>([\s\S]*?)<\/\1>/g
const GROUP = /<(\w+)([^>]*\sdata-optional-group[^>]*)>([\s\S]*?)<\/\1>/g
const hasItems = (s: string) => /\sdata-optional(?![\w-])/.test(s)

// Leaf [data-optional] elements go when a token inside is empty; a group goes
// when none of its items are left. Regex-based: fine for generated pages, which
// keep optional items unnested.
export function fillTokens(html: string, v: Record<string, string>): string {
  const dropLeaves = (s: string) => s.replace(LEAF, (m, _t, _a, inner: string) => (emptyIn(inner, v) ? '' : m))
  const grouped = html.replace(GROUP, (m, _t, _a, inner: string) => (hasItems(inner) && !hasItems(dropLeaves(inner)) ? '' : m))
  return dropLeaves(grouped).replace(TOKEN, (_m, k: string) => esc(v[k.toLowerCase()] ?? ''))
}
