import { useEffect, useMemo, useState } from 'react'
import type { PageData } from '../components/LandingPage'

// Renders an AI-written HTML design saved in the html_templates table. The
// design holds {{tokens}}; they are filled here from the lead's own page data,
// so one design serves any lead. Keep the token names in step with
// backend/src/lib/pitchTokens.ts.

const cache = new Map<string, Promise<string>>()

function loadHtml(id: string): Promise<string> {
  let hit = cache.get(id)
  if (!hit) {
    hit = fetch(`/api/html-template-files/${id}`)
      .then(r => { if (!r.ok) throw new Error('Template not found'); return r.json() as Promise<{ html: string }> })
      .then(b => b.html)
    cache.set(id, hit)
    hit.catch(() => cache.delete(id))
  }
  return hit
}

const CLAIM = /licensed|insured|bonded|free\b|guarantee|warrant|flat[- ]rate|upfront|no hidden|satisfaction|same[- ]day|24\/7|24[- ]hour|years|certified|award/i

function tokenValues(d: PageData): Record<string, string> {
  const values: Record<string, string> = {
    business_name: d.business_name, phone: d.phone, phone_href: d.phone.replace(/[^\d+]/g, ''),
    city: d.city, state: d.state, location: [d.city, d.state].filter(Boolean).join(', '), category: d.category,
    address: d.extras?.address ?? '', rating: d.extras?.rating ?? '', review_count: d.extras?.review_count ?? '',
    hero_image: d.extras?.hero_image ?? '', hero_image_alt: d.extras?.hero_image_alt ?? '', image_2: d.extras?.image_2 ?? '',
    image_2_alt: d.extras?.image_2_alt ?? '', image_3: d.extras?.image_3 ?? '', image_3_alt: d.extras?.image_3_alt ?? '',
    tagline: d.tagline, hero_headline: d.hero.headline, hero_subheadline: d.hero.subheadline, hero_cta: d.hero.cta,
    concept_label: `Redesign concept by Exchange Four for ${d.business_name}. Not the live site.`,
    year: String(new Date().getFullYear()),
  }
  // The generic services list also carries selling claims ("fully licensed",
  // "free estimates"). A real business's page must not state those unverified.
  d.services.filter(s => !CLAIM.test(s)).slice(0, 6).forEach((s, i) => { values[`service_${i + 1}`] = s })
  d.benefits.slice(0, 4).forEach((b, i) => { values[`benefit_${i + 1}`] = b })
  return values
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const escapeJson = (s: string) => JSON.stringify(s).slice(1, -1)

// An empty token leaves this marker so [data-optional] elements can be dropped.
const EMPTY = '￿'

// [data-optional]: removed when any token inside it is empty.
// [data-optional-group]: removed when every [data-optional] item inside it is gone.
function dropOptional(doc: Document): void {
  const groups = [...doc.querySelectorAll('[data-optional-group]')].filter(g => g.querySelector('[data-optional]'))
  doc.querySelectorAll('[data-optional]').forEach(el => { if (el.isConnected && el.outerHTML.includes(EMPTY)) el.remove() })
  groups.forEach(g => { if (!g.querySelector('[data-optional]')) g.remove() })
}

function fill(html: string, values: Record<string, string>): string {
  const sub = (text: string, esc: (s: string) => string, empty: string) =>
    text.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (_m, k: string) => { const v = values[k.toLowerCase()]; return v ? esc(v) : empty })
  // Tokens inside JSON-LD need JSON escaping; everywhere else HTML escaping.
  const parts = html.split(/(<script[^>]+application\/ld\+json[^>]*>[\s\S]*?<\/script>)/i)
  const filled = parts.map((p, i) => (i % 2 ? sub(p, escapeJson, '') : sub(p, escapeHtml, EMPTY))).join('')
  const doc = new DOMParser().parseFromString(filled, 'text/html')
  dropOptional(doc)
  return `<!doctype html>${doc.documentElement.outerHTML}`.split(EMPTY).join('')
}

const SANDBOX = 'allow-scripts allow-popups allow-forms allow-top-navigation-by-user-activation'

export default function HtmlTemplate({ data }: { data: PageData }) {
  const id = (data.template_id ?? '').replace(/^html-/, '')
  const [html, setHtml] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setHtml(null); setFailed(false)
    loadHtml(id).then(setHtml).catch(() => setFailed(true))
  }, [id])

  const doc = useMemo(() => (html ? fill(html, tokenValues(data)) : null), [html, data])

  if (failed) return <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">This design could not be loaded.</div>
  if (!doc) return <div className="min-h-screen bg-slate-50" />
  return <iframe title={data.business_name} srcDoc={doc} sandbox={SANDBOX} style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', border: 0 }} />
}
