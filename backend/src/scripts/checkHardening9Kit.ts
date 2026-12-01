import fs from 'node:fs'
import path from 'node:path'
import type { ReportBody } from '../report/narrative/corpus'
import { slotLimits, slotPattern } from '../report/narrative/budget'
import { fallbackNarrative } from '../report/narrative/fallback'
import { validateData } from '../report/run/assemble'
import type { Narrative, ReportData } from '../report/types'

// Shared fixtures of the hardening-9 checks: the saved Glow data with a chosen number of other-name cards, a site audit band, and
// a narrative whose every budgeted slot holds exactly its limit.

const GLOW = path.resolve(process.cwd(), '../research/seo-report/runs/glow-medspa-2026-11-16/data.partial.json')
export const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T
type Json = Record<string, unknown>

export function glowBody(): ReportBody {
  return (JSON.parse(fs.readFileSync(GLOW, 'utf8')) as { data: ReportBody }).data
}

// short: two lines in a card; long: three; huge: four or five.
export type NameStyle = 'short' | 'long' | 'huge'
const LONG_NAME = 'Glow Surgical Associates: Braddock Amy L MD'
const HUGE_NAME = 'Glow Surgical Associates: Braddock Amy L MD and Partners Group LLC'

// The first three other names stay as saved (findings point at them); more are copies with their own ids and names.
export function withCards(body: ReportBody, n: number, names: NameStyle): ReportBody {
  const out = clone(body) as unknown as { otherNames: { items: Json[] } }
  const [first] = out.otherNames.items
  out.otherNames.items = Array.from({ length: n }, (_, i) => (i < 3 && names === 'short' ? out.otherNames.items[i] : { ...first, id: `other-name-${i}`, name: names === 'long' ? `${LONG_NAME} ${i}` : names === 'huge' ? `${HUGE_NAME} ${i}` : `Glow Spa Number ${i}` }))
  return out as unknown as ReportBody
}

const AUDIT_TYPES = [
  { type: 'missing-title', title: 'Missing title tag', severity: 'critical', pages: 7, examples: [], fix: 'Add a unique, descriptive title of roughly 50 to 60 characters that includes the primary topic of the page.' },
  { type: 'missing-meta-description', title: 'Missing meta description', severity: 'warning', pages: 10, examples: [], fix: null },
  { type: 'missing-h1', title: 'Missing H1 heading', severity: 'warning', pages: 7, examples: [], fix: null },
  { type: 'no-outgoing-links', title: 'Page has no outgoing links', severity: 'warning', pages: 7, examples: [], fix: null },
  { type: 'image-alt', title: 'Image without alt text', severity: 'notice', pages: 5, examples: [], fix: null },
]

// The OpenSEO audit block of page 9, the band that makes that page tight.
export function withAudit(body: ReportBody): ReportBody {
  const out = clone(body) as unknown as { website: { sitemap: Json } }
  const source = { tool: 'get_audit_issues', query: 'audit', at: '2026-11-16T06:25:00.546Z' }
  out.website.sitemap.audit = { auditId: 'a1', url: 'https://glowmedspa.com/', auditedOn: '2026-11-16', reused: false, pages: 24, issues: { critical: 7, warning: 34, notice: 10, source }, types: AUDIT_TYPES, inSitemap: { pages: 24, httpErrors: 0, notIndexable: 0 }, source }
  return out as unknown as ReportBody
}

export function asData(body: ReportBody, narrative: Narrative): ReportData {
  const checked = validateData({ ...body, narrative })
  if (!checked.ok) throw new Error(`fixture is not valid data: ${checked.issues.slice(0, 3).join(' | ')}`)
  return checked.data
}

const WORDS = 'we found the name on maps and in answers and it is close to yours so check each one with care'.split(' ')
export function padText(n: number): string {
  let s = ''
  for (let i = 0; s.length < n; i++) s += `${s ? ' ' : ''}${WORDS[i % WORDS.length]}`
  return s.slice(0, n).trimEnd().padEnd(n, 'e')
}

function fill(v: unknown, at: string, limits: Readonly<Record<string, number>>): unknown {
  if (typeof v === 'string') { const max = limits[slotPattern(at)]; return max === undefined ? v : padText(max) }
  if (Array.isArray(v)) return v.map((x, i) => fill(x, `${at}[${i}]`, limits))
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill(x, at ? `${at}.${k}` : k, limits)]))
  return v
}

// The template narrative with every slot that has a tighter-than-schema limit set to exactly that many characters.
export function atTheLimits(body: ReportBody): Narrative {
  return fill(fallbackNarrative(body), '', slotLimits(body)) as Narrative
}
