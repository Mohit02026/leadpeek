import type { SeoFacts } from './seoFacts'
import { TOKENS, TOKEN_RE } from './pitchTokens'

// Deterministic checks on a generated page. These cover what a script can
// verify: the ledger's on-page fixes, no invented facts, no client facts typed
// in (so the design stays reusable) and the skill's hard accessibility and
// AI-tell rules. Looks and taste stay with the user's visual sign-off.

// 'qa' checks decide whether a page may be saved. 'quality' checks score it
// against the design rubric and are advisory: they never block, they flag.
export interface Check { rule: string; ok: boolean; detail?: string; kind?: 'qa' | 'quality'; must?: boolean }
type Rule = (html: string, text: string, facts: SeoFacts) => Check

const MAX_BYTES = 90_000
export const BANNED_COPY = /\b(unlock|elevate|seamless(ly)?|innovative solutions|next level|your journey|empower(s|ed|ing)?|award[- ]winning|trusted by)\b/i
const BANNED_FONT = /font-family:\s*['"]?(inter|roboto|arial|system-ui|fraunces|instrument serif)\b/i
const digits = (s: string) => s.replace(/\D/g, '')
const has = (html: string, re: RegExp) => re.test(html)
const ok = (rule: string, pass: boolean, detail?: string): Check => ({ rule, ok: pass, detail: pass ? undefined : detail })

export function visibleText(html: string): string {
  return html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
}

const structure: Rule = (html) => {
  const missing = [
    ['<!doctype html>', /^\s*(<!--[\s\S]*?-->\s*)?<!doctype html>/i], ['lang attribute', /<html[^>]+lang=/i], ['viewport meta', /<meta[^>]+name=["']viewport/i],
    ['<title>', /<title>[^<]*\{\{/i], ['meta description', /<meta[^>]+name=["']description[^>]+\{\{/i],
  ].filter(([, re]) => !has(html, re as RegExp)).map(([n]) => n as string)
  return ok('Page structure, title and meta description', !missing.length, `Missing: ${missing.join(', ')}`)
}

const h1: Rule = (html) => {
  const found = [...html.matchAll(/<h1[\s>][\s\S]*?<\/h1>/gi)].map(m => m[0])
  const good = found.length === 1 && /\{\{\s*category\s*\}\}/i.test(found[0]) && /\{\{\s*(city|location)\s*\}\}/i.test(found[0])
  return ok('One H1 naming the category and city', good, `Found ${found.length} H1; it must contain {{category}} and {{city}} or {{location}}`)
}

const phones: Rule = (html) => {
  const hrefs = [...html.matchAll(/href=["']tel:([^"']*)["']/gi)].map(m => m[1])
  return ok('Phone is a tel: link from the token', hrefs.length > 0 && hrefs.every(h => /^\{\{\s*phone_href\s*\}\}$/.test(h)), 'Every tel: link must be exactly tel:{{phone_href}} and there must be at least one')
}

const schema: Rule = (html) => {
  const block = /<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/i.exec(html)?.[1] ?? ''
  return ok('LocalBusiness JSON-LD from tokens', /LocalBusiness/.test(block) && /\{\{\s*business_name\s*\}\}/.test(block) && /\{\{\s*phone\s*\}\}/.test(block), 'Add LocalBusiness JSON-LD with {{business_name}} and {{phone}}')
}

const label: Rule = (html) => ok('Concept label shown', /\{\{\s*concept_label\s*\}\}/.test(html), 'Show {{concept_label}} in the footer')

// These hold generic per-category copy ("fully licensed", "guaranteed work")
// that nobody has verified for this business, so a page must not show them.
const UNVERIFIED = ['tagline', 'hero_headline', 'hero_subheadline', 'hero_cta', 'benefit_1', 'benefit_2', 'benefit_3', 'benefit_4']

const tokens: Rule = (html) => {
  const used = [...new Set([...html.matchAll(TOKEN_RE)].map(m => m[1].toLowerCase()))]
  const unknown = used.filter(t => !(TOKENS as readonly string[]).includes(t))
  const unverified = used.filter(t => UNVERIFIED.includes(t))
  return ok('Only allowed, verified tokens', !unknown.length && !unverified.length,
    `${unknown.length ? `Unknown tokens: ${unknown.join(', ')}. ` : ''}${unverified.length ? `Unverified copy tokens, do not use: ${unverified.join(', ')}` : ''}`)
}

const reusable: Rule = (html, text, f) => {
  const leaks: string[] = []
  const b = f.business
  if (b.name && text.toLowerCase().includes(b.name.toLowerCase())) leaks.push('business name')
  // Google often stores +1 512..., the page may type (512) ...: compare the last ten digits.
  const phone = f.nap?.phone ? digits(f.nap.phone).slice(-10) : ''
  if (phone.length >= 7 && digits(visibleText(html)).includes(phone)) leaks.push('phone')
  if (f.nap?.address && text.toLowerCase().includes(f.nap.address.toLowerCase())) leaks.push('address')
  const city = b.city.split(',')[0].trim()
  if (city && new RegExp(`\\b${city.replace(/[^a-z ]/gi, '')}\\b`, 'i').test(text)) leaks.push(`city "${city}"`)
  if (/\b\d[\d,]*\+?\s+(google\s+)?reviews?\b/i.test(text)) leaks.push('a review count')
  return ok('No client facts typed in (use tokens)', !leaks.length, `Typed literally: ${leaks.join(', ')}`)
}

const invented: Rule = (_h, text) => {
  const hits = [/\$\s?\d/, /\b(since|est\.?|established)\s+(19|20)\d{2}\b/i, /\b\d+\+?\s+years\b/i, /\b\d{2,3}%\s+(of|satisfaction|customers|clients)\b/i, /\bguarantee(d)?\b/i, /\b24\/7\b/].filter(re => re.test(text))
  return ok('No invented prices, years, stats or guarantees', !hits.length, 'Remove prices, years in business, percentages, guarantees and 24/7 claims. None of them are in the brief')
}

const copy: Rule = (_h, text) => {
  const m = BANNED_COPY.exec(text)
  return ok('No banned marketing phrases', !m, `Found "${m?.[0]}"`)
}

const quotes: Rule = (html) => ok('No invented testimonials', !/<blockquote|class=["'][^"']*(testimonial|review-quote)/i.test(html), 'Remove blockquotes and testimonial markup. There are no real quotes to use')

const external: Rule = (html) => {
  const bad: string[] = []
  if (/<script[^>]+src=/i.test(html)) bad.push('external script')
  if (/href=["']https?:\/\/(?!fonts\.googleapis\.com|fonts\.gstatic\.com)/i.test(html)) bad.push('http(s) link or stylesheet')
  if (/<img[^>]+src=["']https?:/i.test(html)) bad.push('remote image')
  if (/<form[^>]+action=/i.test(html)) bad.push('form action')
  return ok('No external scripts, links, remote images or form actions', !bad.length, `Found: ${bad.join(', ')}`)
}

const fonts: Rule = (html) => ok('Allowed fonts only', !BANNED_FONT.test(html), 'Inter, Roboto, Arial, system-ui, Fraunces and Instrument Serif are banned as the font-family')

const a11y: Rule = (html) => {
  const missing: string[] = []
  if (!/prefers-reduced-motion/i.test(html)) missing.push('prefers-reduced-motion path')
  if (!/:focus-visible|:focus\b/.test(html)) missing.push('visible focus style')
  if (!/:root/.test(html) || !/prefers-color-scheme:\s*dark|color-scheme/i.test(html)) missing.push(':root tokens with a dark scheme')
  if ([...html.matchAll(/<img\b[^>]*>/gi)].some(m => !/\balt=/i.test(m[0]))) missing.push('img alt')
  return ok('Accessibility basics', !missing.length, `Missing: ${missing.join(', ')}`)
}

// When the client has real photos, the page must use them. Every <img> takes its
// address from a token, so a page can never carry a stock or third-party URL.
const photography: Rule = (html, _t, f) => {
  const bad = [...html.matchAll(/<img\b[^>]*\ssrc=["']([^"']*)["']/gi)].filter(m => !/^\{\{\s*(hero_image|image_2|image_3)\s*\}\}$/.test(m[1])).length
  const usesHero = /\{\{\s*hero_image\s*\}\}/.test(html)
  return ok('Uses the client photos, from tokens only', bad === 0 && (!f.hero || usesHero), bad ? 'Every <img src> must be {{hero_image}}, {{image_2}} or {{image_3}}' : 'The brief has a hero photo: use {{hero_image}} for the hero')
}

const size: Rule = (html) => ok('File size', Buffer.byteLength(html) <= MAX_BYTES, `Over ${MAX_BYTES / 1000}KB`)

const RULES: Rule[] = [structure, h1, phones, schema, label, tokens, reusable, invented, copy, quotes, external, photography, fonts, a11y, size]

export function runQa(html: string, facts: SeoFacts): Check[] {
  const text = visibleText(html)
  return RULES.map(rule => rule(html, text, facts))
}

export const failures = (checks: Check[]): string[] => checks.filter(c => !c.ok && c.kind !== 'quality').map(c => `${c.rule}: ${c.detail ?? 'failed'}`)

export interface TemplateMeta { name: string; description: string; swatches: string[] }

export function parseMeta(html: string): TemplateMeta {
  const m = /<!--\s*template:\s*([^|]+)\|([^|]+)\|([^>]+?)\s*-->/i.exec(html)
  const swatches = (m?.[3] ?? '').split(',').map(s => s.trim()).filter(s => /^#[0-9a-f]{6}$/i.test(s))
  return { name: m?.[1].trim() || 'AI redesign', description: m?.[2].trim() || 'AI-written redesign concept.', swatches: swatches.length === 3 ? swatches : ['#1B2A41', '#BC8F3D', '#F1E8E8'] }
}

// Models sometimes wrap the document in prose or a code fence.
export function extractHtml(raw: string): string | null {
  const start = raw.search(/<!--\s*template:|<!doctype html/i)
  const end = raw.toLowerCase().lastIndexOf('</html>')
  return start >= 0 && end > start ? raw.slice(start, end + 7).trim() : null
}
