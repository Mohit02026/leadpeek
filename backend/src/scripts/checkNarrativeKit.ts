import { readFileSync } from 'fs'
import { resolve } from 'path'
import { ReportData } from '../report/types'
import type { Narrative } from '../report/types'
import type { ReportBody } from '../report/narrative/corpus'
import { ALL_VOCAB } from '../report/narrative/vocab'

// Helpers for checkNarrative.ts: the Spec's data and narrative, deep copies, and
// two reduced variants of the Glow data (every section unavailable; a clean run).

export const GOLDEN = resolve('../research/seo-report/golden/glow')

export interface Golden { body: ReportBody; narrative: Narrative }

export function loadGolden(): Golden {
  const raw = JSON.parse(readFileSync(`${GOLDEN}/expected.json`, 'utf8')) as Record<string, unknown>
  delete raw._notes
  const { narrative, ...body } = ReportData.parse(raw)
  return { body, narrative }
}

export const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

const gone = (reason: string): { status: 'unavailable'; reason: string } => ({ status: 'unavailable', reason })

// Every collector failed: no findings, no plan, no tallies. The renderer prints one honest line per section.
export function allUnavailable(g: Golden): ReportBody {
  const b = clone(g.body) as unknown as Record<string, unknown>
  for (const k of ['standing', 'grids', 'otherNames', 'profiles', 'backlinks', 'volumes', 'aiCheck', 'website']) b[k] = gone(`${k} service did not answer`)
  Object.assign(b, { findings: [], plan: { steps: [] }, measurements: [], cover: { searchesChecked: 0, mapGrids: 0, aiAssistants: 0, pagesChecked: 0 } })
  Object.assign(b, { summary: { focusLocationId: 'houston', fixTodayFindingId: null } })
  return ReportData.omit({ narrative: true }).parse(b)
}

// Nothing wrong found: no other names, no lookalike domain, every website check clear or unchecked.
export function cleanRun(g: Golden): ReportBody {
  const b = clone(g.body)
  if (b.otherNames.status === 'ok') b.otherNames.items = []
  if (b.backlinks.status === 'ok') b.backlinks.lookalikeDomain = null
  if (b.website.status === 'ok') {
    const d = b.website.defects, source = d.localPhone.source
    for (const k of ['localPhone', 'duplicatePages', 'thinLocationPage', 'missingSchema', 'testPages'] as const) d[k] = { status: 'clear', evidence: null, note: null, source }
    d.brokenBooking = { status: 'unchecked', evidence: null, note: 'the browser could not open the link', source: null }
  }
  if (b.aiCheck.status === 'ok') for (const a of b.aiCheck.answers) { a.pickedInstead = []; a.lookalikeNamed = false }
  return { ...b, findings: [], plan: { steps: [] }, measurements: [], summary: { ...b.summary, fixTodayFindingId: null } }
}

// Columbus-style run: the location phones could not be compared, so that check is unchecked and
// the other findings stand. The degraded website text must still pass the validator.
export function uncheckedPhones(g: Golden): ReportBody {
  const b = clone(g.body)
  if (b.website.status === 'ok') {
    b.website.defects.localPhone = { status: 'unchecked', evidence: null, note: 'no location phone to compare with', source: null }
    b.findings = b.findings.filter(f => f.kind !== 'site-wrong-phone')
  }
  return b
}

// No front-door searches ran: the list and its tallies are empty.
export function noDoorSearches(body: ReportBody): ReportBody {
  const b = clone(body)
  if (b.standing.status === 'ok') {
    b.standing.doorSearches = []
    Object.assign(b.standing.tallies, { doorSearches: 0, doorNumberOne: 0, doorTop3: 0 })
  }
  return b
}

// Sets one slot ("cover.headline", "grids.captions[1].text") on a copy of the narrative.
export function withSlot(n: Narrative, path: string, value: string): Narrative {
  const copy = clone(n) as unknown as Record<string, unknown>
  const parts = path.split(/[.[\]]+/).filter(Boolean)
  let cur: Record<string, unknown> = copy
  for (const p of parts.slice(0, -1)) cur = cur[p] as Record<string, unknown>
  cur[parts[parts.length - 1]] = value
  return copy as unknown as Narrative
}

export function slotValue(n: unknown, path: string): string {
  let cur: unknown = n
  for (const p of path.split(/[.[\]]+/).filter(Boolean)) cur = (cur as Record<string, unknown>)[p]
  return String(cur)
}

// The same report with every trade word and signal taken out of the client's own data (vocab.ts): a business of no listed trade.
const KEY_LIKE = /^[a-z0-9{}]+(?:-[a-z0-9{}]+)+$/
function scrub(v: unknown): unknown {
  if (typeof v === 'string') return KEY_LIKE.test(v) ? v : v.replace(ALL_VOCAB, 'service')
  if (Array.isArray(v)) return v.map(scrub)
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, scrub(x)]))
  return v
}
export const neutralBody = (body: ReportBody): ReportBody => scrub(clone(body)) as ReportBody
