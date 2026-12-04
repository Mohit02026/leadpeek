import { crossChecks } from '../checks'
import { deriveAll } from '../derive'
import type { Measured } from '../derive'
import type { ReportBody } from '../narrative/corpus'
import { EXCHANGE_FOUR } from '../static/exchangeFour'
import { ReportData, isOk } from '../types'
import type { Location, RunMeta } from '../types'
import type { Note } from './types'
import { companyHost } from './config'
import type { RunConfig } from './config'
import type { Notes } from './runner'
import { clientReason } from './clientReason'
import type { RunSession } from './session'

// Joins the measured sections, the derived blocks and the narrative into the one
// ReportData object, with the run's meta and caveats. A failing check returns the
// issue list; bad data is never rendered.

type Sections = Omit<Measured, 'meta'>
const MAX_CAVEATS = 30
const clip = (s: string, n: number): string => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

export function toolsUsed(s: Sections): string[] {
  const site = isOk(s.website)
  return ['OpenSEO', ...(site ? ['sitemap crawl'] : []), ...(site && s.website.status === 'ok' && s.website.defects.brokenBooking.status !== 'unchecked' ? ['browser'] : [])]
}

export function buildMeta(config: RunConfig, locations: Location[], runDate: string, s: Sections, caveats: Note[]): RunMeta {
  return { company: { name: config.company.name, domain: companyHost(config.company.url), url: config.company.url }, runDate, locations, tools: toolsUsed(s), caveats }
}

const list = (xs: string[]): string => (xs.length <= 2 ? xs.join(' and ') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)

// Caveats the data itself implies; collector warnings arrive through Notes.
function dataCaveats(s: Sections, locations: Location[]): Note[] {
  const out: Note[] = []
  if (isOk(s.grids)) {
    const off = s.grids.grids.filter(g => g.offViewColumns.some(Boolean))
    const test = s.grids.offViewTest
    const where = test ? ` On a test grid centred ${test.offsetMeters} m away, ${locations.find(l => l.id === test.locationId)?.label ?? test.locationId} showed up in its ${test.appearedInColumn} column, so we read these as outside the phone’s map view.` : ''
    if (off.length) out.push({ page: 4, text: `Edge columns came back empty on ${off.length} of ${s.grids.grids.length} ${s.grids.grids.length === 1 ? 'grid' : 'grids'} and are left out of the counts.${where}` })
  }
  if (isOk(s.volumes)) {
    const none = s.volumes.rows.filter(r => r.volume === null).map(r => `“${r.query}”`)
    if (none.length) out.push({ page: 7, text: `${list(none.slice(0, 3))}${none.length > 3 ? ` and ${none.length - 3} more` : ''} returned no volume and ${none.length > 1 ? 'are' : 'is'} left out.` })
  }
  return out
}

// One caveat per page for rows a collector had to leave out, with the first reason.
function droppedCaveats(notes: Notes): Note[] {
  return [...notes.dropped].map(([page, msgs]) => ({
    page,
    text: `${msgs.length} result${msgs.length > 1 ? 's' : ''} could not be read and ${msgs.length > 1 ? 'are' : 'is'} left out of this page (first: ${clientReason(msgs[0])}).`,
  }))
}

export function buildCaveats(s: Sections, locations: Location[], notes: Notes, session: RunSession): Note[] {
  const all = [...dataCaveats(s, locations), ...notes.list, ...droppedCaveats(notes)]
  if (session.capHit()) all.push({ page: 13, text: `The call limit of ${session.maxCalls} was reached, so some sections were not collected and are marked not available.` })
  const dedup = new Map(all.map(c => [`${c.page}|${c.text}`, { page: c.page, text: clip(c.text, 320) }]))
  return [...dedup.values()].slice(0, MAX_CAVEATS)
}

export interface Assembled { body: ReportBody; measured: Measured }

export function assembleBody(meta: RunMeta, s: Sections): Assembled {
  const measured: Measured = { meta, ...s }
  const derived = deriveAll(measured)
  const body = { schemaVersion: 1 as const, ...measured, ...derived, staticContent: EXCHANGE_FOUR }
  return { body: body as ReportBody, measured }
}

export function validateData(data: unknown): { ok: true; data: ReportData; issues: string[] } | { ok: false; issues: string[] } {
  const parsed = ReportData.safeParse(data)
  if (!parsed.success) return { ok: false, issues: parsed.error.issues.map(i => `${i.path.join('.') || '(root)'}: ${i.message}`) }
  const issues = crossChecks(parsed.data)
  return issues.length ? { ok: false, issues } : { ok: true, data: parsed.data, issues }
}
