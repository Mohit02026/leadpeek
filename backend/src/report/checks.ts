import type { ReportData } from './types'
import { isOk } from './types'

// Cross-field rules the schema cannot express: derived tallies equal a recount
// of the rows they summarise, ids and paths resolve, narrative keys line up.
// An empty list means the object is internally consistent.

type Issues = string[]
const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0)
const top3 = (p: number | null): boolean => p !== null && p <= 3

function expectEq(out: Issues, path: string, actual: unknown, expected: unknown): void {
  if (actual !== expected) out.push(`${path}: is ${String(actual)}, recount gives ${String(expected)}`)
}

export function resolvePath(root: unknown, path: string): unknown {
  let cur: unknown = root
  for (const part of path.split(/[.[\]]+/).filter(Boolean)) {
    if (cur === null || typeof cur !== 'object') return undefined
    cur = (cur as Record<string, unknown>)[part]
  }
  return cur
}

function coverIssues(d: ReportData): Issues {
  const out: Issues = []
  const { standing, grids, aiCheck, website, cover } = d
  if (isOk(standing)) expectEq(out, 'cover.searchesChecked', cover.searchesChecked, standing.doorSearches.length + standing.citySearches.length)
  if (isOk(grids)) expectEq(out, 'cover.mapGrids', cover.mapGrids, grids.grids.length)
  if (isOk(aiCheck)) expectEq(out, 'cover.aiAssistants', cover.aiAssistants, aiCheck.assistants.length)
  if (isOk(website)) expectEq(out, 'cover.pagesChecked', cover.pagesChecked, website.sitemap.pagesFetched)
  return out
}

function standingIssues(d: ReportData): Issues {
  const out: Issues = []
  const s = d.standing
  if (!isOk(s)) return out
  expectEq(out, 'standing.tallies.doorSearches', s.tallies.doorSearches, s.doorSearches.length)
  expectEq(out, 'standing.tallies.doorNumberOne', s.tallies.doorNumberOne, s.doorSearches.filter(r => r.position === 1).length)
  expectEq(out, 'standing.tallies.doorTop3', s.tallies.doorTop3, s.doorSearches.filter(r => top3(r.position)).length)
  s.tallies.city.forEach((c, i) => {
    const rows = s.citySearches.filter(r => r.locationId === c.locationId)
    expectEq(out, `standing.tallies.city[${i}].searches`, c.searches, rows.length)
    expectEq(out, `standing.tallies.city[${i}].inTop3`, c.inTop3, rows.filter(r => top3(r.mapPosition)).length)
    expectEq(out, `standing.tallies.city[${i}].noPack`, c.noPack, rows.filter(r => r.noMapPack).length)
  })
  if (!s.citySearches.length) {
    if (!s.cityNotRun) out.push('standing.cityNotRun: no city search is held and no reason is given')
    if (!s.doorSearches.length) out.push('standing: neither a door search nor a city search is held')
    if (s.tallies.city.length) out.push('standing.tallies.city: holds tallies for city searches that are not held')
  } else if (s.cityNotRun) out.push('standing.cityNotRun: says city searches were not run but city searches are held')
  s.citySearches.forEach((r, i) => {
    if (r.noMapPack && (r.mapPosition !== null || r.mapWinners.length)) out.push(`standing.citySearches[${i}]: marked as showing no map pack but holds a position or winners`)
  })
  for (const l of d.meta.locations) {
    const n = s.doorSearches.filter(r => r.locationId === l.id).length
    if (n > 8) out.push(`standing.doorSearches: ${n} treatments for ${l.id}, the limit is 8`)
  }
  return out
}

function gridIssues(d: ReportData): Issues {
  const out: Issues = []
  if (!isOk(d.grids)) return out
  d.grids.grids.forEach((g, i) => {
    const kept = g.cells.flatMap(row => row.filter((_, c) => !g.offViewColumns[c]))
    const dropped = g.cells.flatMap(row => row.filter((_, c) => g.offViewColumns[c]))
    if (dropped.some(p => p !== null)) out.push(`grids.grids[${i}]: an off-view column holds a position`)
    expectEq(out, `grids.grids[${i}].counted`, g.counted, kept.filter(p => p !== null).length)
    expectEq(out, `grids.grids[${i}].top3`, g.top3, kept.filter(top3).length)
    expectEq(out, `grids.grids[${i}].clientWins`, g.clientWins, kept.filter(p => p === 1).length)
  })
  return out
}

function profileIssues(d: ReportData): Issues {
  const out: Issues = []
  if (isOk(d.profiles)) {
    const p = d.profiles
    expectEq(out, 'profiles.totalReviews', p.totalReviews, sum(p.rows.map(r => r.reviews)))
    // A row with an unknown (null) one-star count cannot be the one with the most.
    const worst = p.rows.flatMap(r => (r.oneStar === null ? [] : [{ ...r, oneStar: r.oneStar }])).sort((a, b) => b.oneStar - a.oneStar)[0]
    if (p.mostOneStar && worst) {
      expectEq(out, 'profiles.mostOneStar.locationId', p.mostOneStar.locationId, worst.locationId)
      expectEq(out, 'profiles.mostOneStar.pct', p.mostOneStar.pct, Math.round((worst.oneStar / worst.reviews) * 1000) / 10)
    }
    if (p.mostOneStar && !worst) out.push('profiles.mostOneStar: set, but no row has a known one-star count')
  }
  if (isOk(d.volumes) && d.volumes.share) {
    const { rows, share } = d.volumes
    const vols = rows.filter(r => r.volume !== null)
    const total = sum(vols.map(r => r.volume ?? 0))
    const focus = sum(vols.filter(r => r.locationId === share.focusLocationId).map(r => r.volume ?? 0))
    expectEq(out, 'volumes.share.measuredTotal', share.measuredTotal, total)
    expectEq(out, 'volumes.share.focusVolume', share.focusVolume, focus)
    expectEq(out, 'volumes.share.focusPct', share.focusPct, total ? Math.round((focus / total) * 100) : 0)
    expectEq(out, 'summary.focusLocationId', d.summary.focusLocationId, share.focusLocationId)
  }
  return out
}

function aiIssues(d: ReportData): Issues {
  const out: Issues = []
  if (!isOk(d.aiCheck)) return out
  const { answers, assistants, questions, tallies } = d.aiCheck
  expectEq(out, 'aiCheck.answers', answers.length, assistants.length * questions.length)
  expectEq(out, 'aiCheck.tallies.asked', tallies.asked, answers.length)
  expectEq(out, 'aiCheck.tallies.named', tallies.named, answers.filter(a => a.named).length)
  tallies.perQuestion.forEach((q, i) => {
    const rows = answers.filter(a => a.questionId === q.questionId)
    expectEq(out, `aiCheck.tallies.perQuestion[${i}].asked`, q.asked, rows.length)
    expectEq(out, `aiCheck.tallies.perQuestion[${i}].named`, q.named, rows.filter(a => a.named).length)
  })
  return out
}

function referenceIssues(d: ReportData): Issues {
  const out: Issues = []
  const ids = d.findings.map(f => f.id)
  if (new Set(ids).size !== ids.length) out.push('findings: duplicate ids')
  const has = (id: number): boolean => ids.includes(id)
  d.plan.steps.forEach((s, i) => s.cites.filter(c => !has(c)).forEach(c => out.push(`plan.steps[${i}].cites: no finding ${c}`)))
  const fix = d.summary.fixTodayFindingId
  if (fix !== null && !has(fix)) out.push(`summary.fixTodayFindingId: no finding ${fix}`)
  d.findings.forEach((f, i) => f.evidence.filter(e => resolvePath(d, e.path) === undefined).forEach(e => out.push(`findings[${i}].evidence: ${e.path} does not resolve`)))
  d.measurements.forEach((m, i) => m.todayFrom.filter(p => resolvePath(d, p) === undefined).forEach(p => out.push(`measurements[${i}].todayFrom: ${p} does not resolve`)))
  return out
}

function narrativeKeyIssues(d: ReportData): Issues {
  const out: Issues = []
  const n = d.narrative
  expectEq(out, 'narrative.plan.steps keys', n.plan.steps.map(s => s.key).join(','), d.plan.steps.map(s => s.key).join(','))
  if (isOk(d.otherNames)) expectEq(out, 'narrative.otherNames.cards ids', n.otherNames.cards.map(c => c.id).join(','), d.otherNames.items.map(i => i.id).join(','))
  if (isOk(d.aiCheck)) expectEq(out, 'narrative.aiCheck.verdicts', n.aiCheck.verdicts.length, d.aiCheck.answers.length)
  if (isOk(d.grids)) expectEq(out, 'narrative.grids.captions', n.grids.captions.length, d.grids.grids.length)
  return out
}

function locationIssues(d: ReportData): Issues {
  const known = new Set(d.meta.locations.map(l => l.id))
  const used: Array<[string, string]> = [['summary.focusLocationId', d.summary.focusLocationId]]
  if (isOk(d.standing)) d.standing.doorSearches.forEach((r, i) => used.push([`standing.doorSearches[${i}]`, r.locationId]))
  if (isOk(d.standing)) d.standing.citySearches.forEach((r, i) => used.push([`standing.citySearches[${i}]`, r.locationId]))
  if (isOk(d.grids)) d.grids.grids.forEach((g, i) => used.push([`grids.grids[${i}]`, g.locationId]))
  if (isOk(d.profiles)) d.profiles.rows.forEach((r, i) => used.push([`profiles.rows[${i}]`, r.locationId]))
  if (isOk(d.volumes)) d.volumes.rows.forEach((r, i) => used.push([`volumes.rows[${i}]`, r.locationId]))
  if (isOk(d.otherNames)) d.otherNames.items.forEach((r, i) => used.push([`otherNames.items[${i}]`, r.locationId]))
  return used.filter(([, id]) => !known.has(id)).map(([p, id]) => `${p}: unknown locationId ${id}`)
}

export function crossChecks(d: ReportData): Issues {
  return [coverIssues, standingIssues, gridIssues, profileIssues, aiIssues, referenceIssues, narrativeKeyIssues, locationIssues].flatMap(f => f(d))
}
