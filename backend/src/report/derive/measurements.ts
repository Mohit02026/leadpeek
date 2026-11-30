import { Measurements } from '../types'
import type { Measurement, ReportData } from '../types'
import type { CityRow, Measured } from './types'
import { isOk } from '../types'
import { countWord, fmt, keptSquares, labelOf, ofText, slugOf } from './util'
import { T } from './thresholds'

// The page-11 table: "what we track", today versus target. Today comes from the measured data and
// todayFrom lists the paths it was read from. Targets come from a rule id; the rule's wording is below
// and written up in log.md (R2.2). Rows exist only for measured, ok sections and only where there is
// something to track; a section that is unavailable adds no row.
//
// Rules (rule id -> target): map-pack -> "Map pack"; map-pack-and-page-one -> "Map pack, site on page one";
// page-one -> "Site on page one"; none -> "None"; all-location-pages -> "n of n"; most-points -> "Top 3 at most points";
// named-in-focus-city -> "Named in <city> too"; named-everywhere / named-more -> every answer / more answers;
// growth -> "More every month".

const CITY_ROWS = 2

type Row = Measurement

// A search that showed no map pack is no map pack gap: there is no pack to win, so only the website can be tracked.
const hasMapGap = (r: CityRow): boolean => r.mapPosition === null && !r.noMapPack
const hasSiteGap = (r: CityRow): boolean => r.websiteBest === null || r.websiteBest > T.pageOne

function cityRow(r: CityRow, i: number): Row {
  const mapGap = hasMapGap(r)
  const siteGap = hasSiteGap(r)
  const map = r.noMapPack ? 'No map pack shown' : mapGap ? 'Not in the map pack' : `Map pack #${r.mapPosition}`
  const site = r.websiteBest === null ? ', site not ranked' : siteGap ? `, site at #${r.websiteBest}` : ''
  const target = mapGap && siteGap ? 'Map pack, site on page one' : mapGap ? 'Map pack' : 'Site on page one'
  const rule = mapGap && siteGap ? 'map-pack-and-page-one' : mapGap ? 'map-pack' : 'page-one'
  return { key: `city-${slugOf(r.query)}`, label: r.query, today: map + site, target, rule, todayFrom: [`standing.citySearches[${i}]`] }
}

// The focus city's searches that have a gap (map pack or page one), biggest monthly volume first.
function cityRows(m: Measured, focusId: string): Row[] {
  if (!isOk(m.standing)) return []
  const volume = (q: string): number => (isOk(m.volumes) ? m.volumes.rows.find(v => v.locationId === focusId && v.query === q)?.volume ?? 0 : 0)
  return m.standing.citySearches.map((r, i) => ({ r, i }))
    .filter(x => x.r.locationId === focusId && (hasMapGap(x.r) || hasSiteGap(x.r)))
    .sort((a, b) => volume(b.r.query) - volume(a.r.query) || a.i - b.i)
    .slice(0, CITY_ROWS).map(x => cityRow(x.r, x.i))
}

// Duplicate profiles and closed listings are the names "on your phone or suite"; a different business
// that only shares a name is not on the phone or suite and is left out, as in the Spec.
function namesRow(m: Measured): Row[] {
  if (!isOk(m.otherNames)) return []
  const hits = m.otherNames.items.map((it, i) => ({ it, i })).filter(x => x.it.kind !== 'different-business' && x.it.ownership !== 'confirmed-client')
  if (!hits.length) return []
  const names = hits.slice(0, 3).map(x => x.it.name).join(', ')
  const more = hits.length > 3 ? ` and ${hits.length - 3} more` : ''
  return [{ key: 'other-names', label: 'Other names on your phone or suite', today: names + more, target: 'None', rule: 'none', todayFrom: hits.slice(0, 8).map(x => `otherNames.items[${x.i}]`) }]
}

function phoneRow(m: Measured): Row[] {
  if (!isOk(m.website)) return []
  const d = m.website.defects.localPhone
  const pages = d.status === 'found' ? d.evidence?.locationPages ?? [] : []
  if (!pages.length) return []
  const ok = pages.filter(p => p.showsProfilePhone).length
  return [{ key: 'location-page-phones', label: 'Location pages with the right phone', today: ofText(ok, pages.length), target: ofText(pages.length, pages.length), rule: 'all-location-pages', todayFrom: ['website.defects.localPhone'] }]
}

function gridRow(m: Measured, focusId: string): Row[] {
  if (!isOk(m.grids)) return []
  const at = m.grids.grids.findIndex(g => g.locationId === focusId)
  const g = m.grids.grids[at]
  if (!g || !keptSquares(g.offViewColumns)) return []
  return [{ key: `grid-${focusId}`, label: `\u201c${m.grids.search}\u201d grid, ${labelOf(m, focusId)}`, today: `Top 3 at ${g.top3} of ${keptSquares(g.offViewColumns)}`, target: 'Top 3 at most points', rule: 'most-points', todayFrom: [`grids.grids[${at}]`] }]
}

function aiRow(m: Measured, focusId: string): Row[] {
  if (!isOk(m.aiCheck) || !m.aiCheck.tallies.asked) return []
  const { tallies, questions } = m.aiCheck
  const q = questions.find(x => x.locationId === focusId)
  const t = tallies.perQuestion.find(x => x.questionId === q?.id)
  const base = ofText(tallies.named, tallies.asked)
  const row = { key: 'ai-named', label: 'AI answers naming you', todayFrom: ['aiCheck.tallies'] }
  if (!t) return [{ ...row, today: base, target: 'Named in more answers', rule: 'named-more' }]
  const city = labelOf(m, focusId)
  const today = `${base}, ${t.named === 0 ? 'none' : ofText(t.named, t.asked)} in ${city}`
  return [t.named < t.asked ? { ...row, today, target: `Named in ${city} too`, rule: 'named-in-focus-city' } : { ...row, today, target: 'Named in every answer', rule: 'named-everywhere' }]
}

function reviewsRow(m: Measured): Row[] {
  if (!isOk(m.profiles)) return []
  const n = m.profiles.rows.length
  const today = n === 1 ? `${fmt(m.profiles.totalReviews)} on one profile` : `${fmt(m.profiles.totalReviews)} across ${countWord(n)} profiles`
  return [{ key: 'reviews', label: 'Google reviews', today, target: 'More every month', rule: 'growth', todayFrom: ['profiles.totalReviews'] }]
}

export function deriveMeasurements(m: Measured, focusId: string): ReportData['measurements'] {
  const rows = [...cityRows(m, focusId), ...namesRow(m), ...phoneRow(m), ...gridRow(m, focusId), ...aiRow(m, focusId), ...reviewsRow(m)]
  return Measurements.parse(rows)
}
