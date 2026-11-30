import { DEFECT_KEYS, isOk } from '../report/types'
import type { ReportData } from '../report/types'
import type { Derived, Measured } from '../report/derive'

// Inputs for checkDerive.ts: the Glow golden and three degraded variants built from it.
// Every variant recounts the tallies it changed, so checks.ts stays satisfied and the only thing
// under test is the derive stage.

export const clone = (d: ReportData): ReportData => JSON.parse(JSON.stringify(d)) as ReportData
const top3 = (p: number | null): boolean => p !== null && p <= 3
const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0)

export const pickMeasured = (d: ReportData): Measured => ({
  meta: d.meta, standing: d.standing, grids: d.grids, otherNames: d.otherNames, profiles: d.profiles,
  backlinks: d.backlinks, volumes: d.volumes, aiCheck: d.aiCheck, website: d.website,
})

function recountStanding(d: ReportData): void {
  const s = d.standing
  if (!isOk(s)) return
  const ids = d.meta.locations.map(l => l.id).filter(id => s.citySearches.some(r => r.locationId === id))
  s.tallies = {
    doorSearches: s.doorSearches.length,
    doorNumberOne: s.doorSearches.filter(r => r.position === 1).length,
    doorTop3: s.doorSearches.filter(r => top3(r.position)).length,
    city: ids.map(id => { const rows = s.citySearches.filter(r => r.locationId === id); return { locationId: id, searches: rows.length, inTop3: rows.filter(r => top3(r.mapPosition)).length, noPack: rows.filter(r => r.noMapPack).length } }),
  }
}

function recountGrids(d: ReportData): void {
  if (!isOk(d.grids)) return
  for (const g of d.grids.grids) {
    const kept = g.cells.flatMap(row => row.filter((_, c) => !g.offViewColumns[c]))
    g.counted = kept.filter(p => p !== null).length
    g.top3 = kept.filter(top3).length
    g.clientWins = kept.filter(p => p === 1).length
  }
}

function recountAi(d: ReportData): void {
  const a = d.aiCheck
  if (!isOk(a)) return
  a.tallies = {
    asked: a.answers.length, named: a.answers.filter(x => x.named).length,
    perQuestion: a.questions.map(q => { const rows = a.answers.filter(x => x.questionId === q.id); return { questionId: q.id, asked: rows.length, named: rows.filter(x => x.named).length } }),
  }
}

function recountProfilesAndVolumes(d: ReportData): void {
  const p = d.profiles
  if (isOk(p)) {
    p.totalReviews = sum(p.rows.map(r => r.reviews))
    const worst = p.rows.flatMap(r => (r.oneStar === null ? [] : [{ ...r, oneStar: r.oneStar }])).sort((x, y) => y.oneStar - x.oneStar)[0]
    p.mostOneStar = worst && worst.oneStar > 0 ?{ locationId: worst.locationId, pct: Math.round((worst.oneStar / worst.reviews) * 1000) / 10 } : null
  }
  const v = d.volumes
  if (isOk(v) && v.share) {
    const rows = v.rows.filter(r => r.volume !== null)
    const total = sum(rows.map(r => r.volume ?? 0))
    const focus = sum(rows.filter(r => r.locationId === v.share?.focusLocationId).map(r => r.volume ?? 0))
    v.share = { focusLocationId: v.share.focusLocationId, focusVolume: focus, measuredTotal: total, focusPct: total ? Math.round((focus / total) * 100) : 0 }
  }
}

export function recount(d: ReportData): void {
  recountStanding(d)
  recountGrids(d)
  recountAi(d)
  recountProfilesAndVolumes(d)
}

// The narrative is not under test, but checks.ts wants its keys to line up with the data.
export function alignNarrative(d: ReportData): void {
  const n = d.narrative
  n.plan.steps = d.plan.steps.map(s => n.plan.steps.find(x => x.key === s.key) ?? { key: s.key, title: 'Step', detail: 'Detail' })
  if (isOk(d.otherNames)) n.otherNames.cards = d.otherNames.items.map(it => n.otherNames.cards.find(c => c.id === it.id) ?? { id: it.id, text: 'Card' })
  if (isOk(d.aiCheck)) n.aiCheck.verdicts = d.aiCheck.answers.map(a => ({ questionId: a.questionId, assistant: a.assistant, text: a.named ? 'Named you' : 'Not named' }))
  if (isOk(d.grids)) n.grids.captions = d.grids.grids.map(g => ({ locationId: g.locationId, text: 'Caption' }))
}

export const assemble = (base: ReportData, derived: Derived): ReportData => {
  const d = { ...clone(base), ...derived }
  alignNarrative(d)
  return d
}

const unavailable = (reason: string): { status: 'unavailable'; reason: string } => ({ status: 'unavailable', reason })

// One location: only the first, so every other-location row, question and page goes with it.
export function singleLocation(base: ReportData): ReportData {
  const d = clone(base)
  const keep = d.meta.locations[0].id
  d.meta.locations = d.meta.locations.filter(l => l.id === keep)
  d.meta.caveats = d.meta.caveats.filter(c => c.page !== 7)
  if (isOk(d.standing)) { d.standing.doorSearches = d.standing.doorSearches.filter(r => r.locationId === keep); d.standing.citySearches = d.standing.citySearches.filter(r => r.locationId === keep) }
  if (isOk(d.grids)) d.grids.grids = d.grids.grids.filter(g => g.locationId === keep)
  if (isOk(d.otherNames)) d.otherNames.items = d.otherNames.items.filter(i => i.locationId === keep)
  if (isOk(d.profiles)) d.profiles.rows = d.profiles.rows.filter(r => r.locationId === keep)
  if (isOk(d.volumes)) d.volumes.rows = d.volumes.rows.filter(r => r.locationId === keep)
  singleAi(d, keep)
  singleSite(d, keep)
  recount(d)
  return d
}

function singleAi(d: ReportData, keep: string): void {
  const a = d.aiCheck
  if (!isOk(a)) return
  const ids = new Set(a.questions.filter(q => q.locationId === keep).map(q => q.id))
  a.questions = a.questions.filter(q => ids.has(q.id))
  a.answers = a.answers.filter(x => ids.has(x.questionId))
}

// The thin-page defect belonged to Colleyville, so it becomes clear; phone pages shrink to one.
function singleSite(d: ReportData, keep: string): void {
  const w = d.website
  if (!isOk(w)) return
  const phone = w.defects.localPhone.evidence
  if (phone) phone.locationPages = phone.locationPages.filter(p => p.locationId === keep)
  const thin = w.defects.thinLocationPage
  if (thin.evidence && thin.evidence.locationId !== keep) { thin.status = 'clear'; thin.evidence = null }
  const schema = w.defects.missingSchema.evidence
  if (schema) schema.locationPagesChecked = 1
}

// Two measured sections the run could not collect.
export function someUnavailable(base: ReportData): ReportData {
  const d = clone(base)
  d.aiCheck = unavailable('the prompt explorer returned no answers')
  d.grids = unavailable('the rank grid tool timed out')
  return d
}

// The three sections that most findings and the focus pick lean on are gone.
export function coreUnavailable(base: ReportData): ReportData {
  const d = clone(base)
  d.standing = unavailable('no Google results came back')
  d.volumes = unavailable('keyword metrics unavailable')
  d.website = unavailable('the server reset the connection (ECONNRESET)')
  return d
}

// Every section ok and nothing wrong: in the pack and on page one everywhere, every assistant names the
// client, one set of categories, no other names, every website defect clear.
export function clean(base: ReportData): ReportData {
  const d = clone(base)
  if (isOk(d.standing)) {
    d.standing.doorSearches.forEach(r => { r.position = 1 })
    d.standing.citySearches.forEach(r => { r.mapPosition = 1; r.mapWinners = []; r.websiteBest = 1; r.organicLeader = null })
  }
  if (isOk(d.grids)) d.grids.grids.forEach(g => { g.cells = g.cells.map(row => row.map((_, c) => (g.offViewColumns[c] ? null : 1))); g.leaders = [] })
  if (isOk(d.otherNames)) d.otherNames.items = []
  if (isOk(d.backlinks)) d.backlinks.lookalikeDomain = null
  if (isOk(d.aiCheck)) d.aiCheck.answers.forEach(a => { a.named = true; a.position = 1; a.pickedInstead = []; a.lookalikeNamed = false })
  if (isOk(d.profiles)) { const set = d.profiles.rows[0].categories; d.profiles.rows.forEach(r => { r.categories = [...set] }) }
  if (isOk(d.website)) {
    const w = d.website
    for (const k of DEFECT_KEYS) { const x = w.defects[k]; x.status = 'clear'; x.evidence = null; x.note = null }
  }
  recount(d)
  return d
}

const NO_PROFILE = 'No location has a Google Business Profile that could be matched, and this section needs one.'

// The Columbus run: one location with no Google profile. City searches stay, there is no front door to search
// from (zero door searches), grids, other names and profiles are unavailable, and the two website checks that
// need a profile (local phone, location page) are unchecked.
export function noProfile(base: ReportData): ReportData {
  const d = singleLocation(base)
  d.meta.locations = d.meta.locations.map(l => ({ ...l, address: null, phone: null, profileUrl: null }))
  d.meta.caveats = d.meta.caveats.filter(c => c.page !== 4)
  if (isOk(d.standing)) d.standing.doorSearches = []
  d.grids = unavailable(NO_PROFILE)
  d.otherNames = unavailable(NO_PROFILE)
  d.profiles = unavailable(NO_PROFILE)
  if (isOk(d.website)) {
    const w = d.website
    w.defects.localPhone = { status: 'unchecked', evidence: null, note: 'No location has a phone number on its Google profile, so there is nothing to compare the site against.', source: null }
    w.defects.thinLocationPage = { status: 'unchecked', evidence: null, note: 'No Google profile was found, so no profile links to a location page and the homepage is not judged as one.', source: null }
  }
  recount(d)
  return d
}
