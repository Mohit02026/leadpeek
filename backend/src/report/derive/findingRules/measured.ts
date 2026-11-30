import { isOk, packSearches } from '../../types'
import type { Draft, Measured, ProfileRow } from '../types'
import { T } from '../thresholds'
import { keptSquares, norm, refs } from '../util'

// Rules that read the ranking, AI, grid, profile and link sections. Each fires only
// when its section is ok; an unavailable section never produces a finding.

// WHY: a location whose city searches mostly miss the map pack loses the clicks that book. Critical only
// at the focus location (where most measured searches are) and only when none of its searches is in the pack.
export function cityMapPackMissing(m: Measured, focusId: string): Draft[] {
  if (!isOk(m.standing)) return []
  const s = m.standing
  return m.meta.locations.flatMap(l => {
    // A search that showed no map pack has nothing to be missing from, so it is neither in nor out of the pack.
    const rows = s.citySearches.map((r, i) => ({ r, i })).filter(x => x.r.locationId === l.id && !x.r.noMapPack)
    const missing = rows.filter(x => x.r.mapPosition === null)
    const inPack = rows.length - missing.length
    if (!rows.length || inPack * 2 >= rows.length) return []
    const severity = l.id === focusId && inPack === 0 ? 'critical' : 'warning'
    return [{ kind: 'city-map-pack-missing', severity, locationId: l.id, evidence: refs(missing.map(x => `standing.citySearches[${x.i}]`)) } satisfies Draft]
  })
}

// WHY: AI answers are a sample, so one miss means little. When every assistant that answered a question
// leaves the client out (and at least two answered), patients asking that question are not being sent here.
export function aiNotNaming(m: Measured): Draft[] {
  if (!isOk(m.aiCheck)) return []
  const a = m.aiCheck
  return a.questions.flatMap(q => {
    const rows = a.answers.map((x, i) => ({ x, i })).filter(r => r.x.questionId === q.id)
    if (rows.length < T.aiMinAnswers || rows.some(r => r.x.named)) return []
    return [{ kind: 'ai-not-naming', severity: 'warning', locationId: q.locationId, evidence: refs(rows.map(r => `aiCheck.answers[${r.i}]`)) } satisfies Draft]
  })
}

// WHY: proximity gets a clinic onto the map; a rival that wins a third or more of the squares we count, and
// more than the client wins, is beating it on relevance and reviews, which is what a plan can change.
export function gridRivalLeads(m: Measured): Draft[] {
  if (!isOk(m.grids)) return []
  return m.grids.grids.flatMap((g, i) => {
    const kept = keptSquares(g.offViewColumns)
    const lead = g.leaders[0]
    if (!lead || kept < T.gridMinSquares || lead.wins <= g.clientWins || lead.wins < kept * T.gridRivalShare) return []
    return [{ kind: 'grid-rival-leads', severity: 'warning', locationId: g.locationId, evidence: refs([`grids.grids[${i}]`]) } satisfies Draft]
  })
}

const lacking = (row: ProfileRow, union: Set<string>): number => {
  const own = new Set(row.categories.map(norm))
  return [...union].filter(c => !own.has(c)).length
}

// WHY: the map matches searches to profile categories. A profile missing two or more categories that a
// sibling profile of the same company lists is under-described. Needs two profiles to compare; one profile
// alone has no reference set, so no finding (we do not know which categories it should have).
export function profileCategoryGap(m: Measured): Draft[] {
  if (!isOk(m.profiles) || m.profiles.rows.length < 2) return []
  const rows = m.profiles.rows
  const union = new Set(rows.flatMap(r => r.categories.map(norm)))
  const gaps = rows.map((r, i) => ({ r, i })).filter(x => lacking(x.r, union) >= T.categoryGapMin)
  if (!gaps.length) return []
  return [{ kind: 'profile-category-gap', severity: 'warning', locationId: gaps.length === 1 ? gaps[0].r.locationId : null, evidence: refs(gaps.map(x => `profiles.rows[${x.i}]`)) }]
}

// WHY info: it explains why the focus city is not won (links exist, the city map pack is lost), but nothing
// is "broken". Fires only with enough links to compete, most of the measured searches in the focus city,
// and fewer than half of that city's searches that showed a map pack in it (none showed one: no finding).
export function authorityWrongCity(m: Measured, focusId: string): Draft[] {
  if (!isOk(m.backlinks) || !isOk(m.volumes) || !isOk(m.standing) || !m.volumes.share) return []
  const { overview } = m.backlinks
  const share = m.volumes.share
  const at = m.standing.tallies.city.findIndex(c => c.locationId === focusId)
  const tally = m.standing.tallies.city[at]
  if (!tally || share.focusLocationId !== focusId) return []
  const withPack = packSearches(tally)
  const strong = overview.referringDomains >= T.authorityMinDomains && overview.authorityScore >= T.authorityMinScore
  if (!strong || share.focusPct < T.authorityMinFocusSharePct || withPack === 0 || tally.inTop3 * 2 >= withPack) return []
  return [{ kind: 'authority-wrong-city', severity: 'info', locationId: focusId, evidence: refs(['backlinks.overview', 'volumes.share', `standing.tallies.city[${at}]`]) }]
}
