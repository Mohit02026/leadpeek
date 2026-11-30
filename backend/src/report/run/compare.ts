import type { ReportData } from '../types'

// Section-by-section comparison of a run's data.json with the Spec data (expected.json).
// Levels: same (equal), info (a value moved, as rankings do), diff (structure differs: a
// section's status, a count, a list of kinds), must-explain (a stable fact differs: 3
// locations, phones, addresses, 118 pages, 1,240 reviews, the duplicate-profile finding,
// the lookalike domain). Values will differ from 11 Nov 2026; structure should not.

export type Level = 'same' | 'info' | 'diff' | 'must-explain'
export interface Row { section: string; item: string; actual: string; expected: string; level: Level }

const show = (v: unknown): string => (v === null || v === undefined ? 'null' : typeof v === 'string' ? v : JSON.stringify(v))
const row = (section: string, item: string, a: unknown, e: unknown, level: Level): Row => ({ section, item, actual: show(a), expected: show(e), level })
// Structure: equal is same, else diff.
const shape = (s: string, item: string, a: unknown, e: unknown): Row => row(s, item, a, e, show(a) === show(e) ? 'same' : 'diff')
// Value: equal is same, else info.
const value = (s: string, item: string, a: unknown, e: unknown): Row => row(s, item, a, e, show(a) === show(e) ? 'same' : 'info')
// Stable fact: equal is same, else must-explain.
const stable = (s: string, item: string, a: unknown, e: unknown): Row => row(s, item, a, e, show(a) === show(e) ? 'same' : 'must-explain')
const sorted = (xs: string[]): string[] => [...xs].sort()
// A profile field the Google profile did not give (null) is printed as the page prints it.
const orNotShown = (v: number | boolean | null): string => (v === null ? 'not shown' : String(v))
// "houston 1/3", and "houston 1/3 (1 no pack)" when a search showed no map pack at all.
const packTally = (c: { locationId: string; inTop3: number; searches: number; noPack: number }): string => `${c.locationId} ${c.inTop3}/${c.searches}${c.noPack ? ` (${c.noPack} no pack)` : ''}`
const ok = <T extends { status: string }>(s: T): s is Extract<T, { status: 'ok' }> => s.status === 'ok'

// When the run's section is unavailable the structure comparison stops there.
function gate(name: string, a: { status: string; reason?: string }, e: { status: string }): Row[] | null {
  const r = shape(name, 'status', a.status, e.status)
  if (a.status === 'ok' && e.status === 'ok') return null
  if (a.status !== 'ok') r.actual = `${a.status}: ${a.reason ?? ''}`
  return [r]
}

function meta(a: ReportData, e: ReportData): Row[] {
  const rows = [stable('meta', 'locations', a.meta.locations.length, e.meta.locations.length), shape('meta', 'company domain', a.meta.company.domain, e.meta.company.domain)]
  for (const x of e.meta.locations) {
    const got = a.meta.locations.find(l => l.id === x.id)
    rows.push(stable('meta', `${x.id} present`, !!got, true))
    if (x.phone) rows.push(stable('meta', `${x.id} phone`, got?.phone ?? null, x.phone))
    const street = x.address?.split(',')[0]?.replace(/\bste\b.*$/i, '').trim().toLowerCase()
    if (street) rows.push(stable('meta', `${x.id} address has "${street}"`, (got?.address ?? '').toLowerCase().includes(street), true))
  }
  rows.push(shape('meta', 'caveat pages', sorted([...new Set(a.meta.caveats.map(c => String(c.page)))]), sorted([...new Set(e.meta.caveats.map(c => String(c.page)))])))
  return [...rows, value('meta', 'tools', a.meta.tools, e.meta.tools)]
}

function cover(a: ReportData, e: ReportData): Row[] {
  return (['searchesChecked', 'mapGrids', 'aiAssistants', 'pagesChecked'] as const).map(k => (k === 'pagesChecked' ? stable : value)('cover', k, a.cover[k], e.cover[k]))
}

function standing(a: ReportData, e: ReportData): Row[] {
  const g = gate('standing', a.standing, e.standing)
  if (g || !ok(a.standing) || !ok(e.standing)) return g ?? []
  const [x, y] = [a.standing, e.standing]
  const pairs = (rows: Array<{ locationId: string; treatment: string }>): string[] => sorted(rows.map(r => `${r.locationId}/${r.treatment}`))
  return [
    shape('standing', 'front-door searches', x.doorSearches.length, y.doorSearches.length), shape('standing', 'city searches', x.citySearches.length, y.citySearches.length),
    shape('standing', 'front-door pairs', pairs(x.doorSearches), pairs(y.doorSearches)), shape('standing', 'city pairs', pairs(x.citySearches), pairs(y.citySearches)),
    value('standing', '#1 at the door', x.tallies.doorNumberOne, y.tallies.doorNumberOne), value('standing', 'top 3 at the door', x.tallies.doorTop3, y.tallies.doorTop3),
    value('standing', 'city in map pack', x.tallies.city.map(packTally), y.tallies.city.map(packTally)),
    ...y.doorSearches.map(r => value('standing', `door ${r.locationId} ${r.treatment}`, x.doorSearches.find(d => d.locationId === r.locationId && d.treatment === r.treatment)?.position ?? 'absent', r.position)),
  ]
}

function grids(a: ReportData, e: ReportData): Row[] {
  const g = gate('grids', a.grids, e.grids)
  if (g || !ok(a.grids) || !ok(e.grids)) return g ?? []
  const [x, y] = [a.grids, e.grids]
  const rows = [shape('grids', 'grid count', x.grids.length, y.grids.length), shape('grids', 'search', x.search, y.search), shape('grids', 'off-view test present', !!x.offViewTest, !!y.offViewTest)]
  for (const w of y.grids) {
    const m = x.grids.find(q => q.locationId === w.locationId)
    rows.push(shape('grids', `${w.locationId} off-view columns`, m?.offViewColumns.map(Number).join('') ?? 'absent', w.offViewColumns.map(Number).join('')))
    rows.push(value('grids', `${w.locationId} counted / top3 / wins`, m ? `${m.counted}/${m.top3}/${m.clientWins}` : 'absent', `${w.counted}/${w.top3}/${w.clientWins}`))
  }
  return rows
}

function otherNames(a: ReportData, e: ReportData): Row[] {
  const g = gate('otherNames', a.otherNames, e.otherNames)
  if (g || !ok(a.otherNames) || !ok(e.otherNames)) return g ?? []
  const [x, y] = [a.otherNames, e.otherNames]
  const dup = (i: typeof x.items): string[] => i.filter(q => q.kind === 'duplicate-profile').map(q => q.name)
  return [
    shape('otherNames', 'item count', x.items.length, y.items.length), shape('otherNames', 'kinds', sorted(x.items.map(i => i.kind)), sorted(y.items.map(i => i.kind))),
    stable('otherNames', 'duplicate-profile item', dup(x.items), dup(y.items)), value('otherNames', 'names', sorted(x.items.map(i => i.name)), sorted(y.items.map(i => i.name))),
  ]
}

function profiles(a: ReportData, e: ReportData): Row[] {
  const g = gate('profiles', a.profiles, e.profiles)
  if (g || !ok(a.profiles) || !ok(e.profiles)) return g ?? []
  const [x, y] = [a.profiles, e.profiles]
  const rows = [shape('profiles', 'rows', x.rows.length, y.rows.length), stable('profiles', 'total reviews', x.totalReviews, y.totalReviews)]
  for (const w of y.rows) {
    const m = x.rows.find(r => r.locationId === w.locationId)
    rows.push(value('profiles', `${w.locationId} reviews / rating / one-star`, m ? `${m.reviews}/${m.rating}/${orNotShown(m.oneStar)}` : 'absent', `${w.reviews}/${w.rating}/${orNotShown(w.oneStar)}`))
    rows.push(shape('profiles', `${w.locationId} claimed, rival present`, m ? `${orNotShown(m.claimed)}/${!!m.rival}` : 'absent', `${orNotShown(w.claimed)}/${!!w.rival}`))
    if (w.phone) rows.push(stable('profiles', `${w.locationId} phone`, m?.phone ?? null, w.phone))
    rows.push(value('profiles', `${w.locationId} rival`, m?.rival ? `${m.rival.name} ${m.rival.reviews}` : null, w.rival ? `${w.rival.name} ${w.rival.reviews}` : null))
  }
  return rows
}

function backlinks(a: ReportData, e: ReportData): Row[] {
  const g = gate('backlinks', a.backlinks, e.backlinks)
  if (g || !ok(a.backlinks) || !ok(e.backlinks)) return g ?? []
  const [x, y] = [a.backlinks, e.backlinks]
  return [
    value('backlinks', 'referring domains / links / authority', `${x.overview.referringDomains}/${x.overview.totalLinks}/${x.overview.authorityScore}`, `${y.overview.referringDomains}/${y.overview.totalLinks}/${y.overview.authorityScore}`),
    shape('backlinks', 'referring-domain list read', x.listRead, y.listRead),
    stable('backlinks', 'lookalike domain', x.lookalikeDomain?.domain ?? null, y.lookalikeDomain?.domain ?? null),
    value('backlinks', 'lookalike links', x.lookalikeDomain?.links ?? null, y.lookalikeDomain?.links ?? null),
    value('backlinks', 'directories', x.directories.domains, y.directories.domains),
  ]
}

function volumes(a: ReportData, e: ReportData): Row[] {
  const g = gate('volumes', a.volumes, e.volumes)
  if (g || !ok(a.volumes) || !ok(e.volumes)) return g ?? []
  const [x, y] = [a.volumes, e.volumes]
  return [shape('volumes', 'rows', x.rows.length, y.rows.length), shape('volumes', 'share present', !!x.share, !!y.share), value('volumes', 'focus share', x.share ? `${x.share.focusLocationId} ${x.share.focusVolume}/${x.share.measuredTotal} = ${x.share.focusPct}%` : null, y.share ? `${y.share.focusLocationId} ${y.share.focusVolume}/${y.share.measuredTotal} = ${y.share.focusPct}%` : null)]
}

function aiCheck(a: ReportData, e: ReportData): Row[] {
  const g = gate('aiCheck', a.aiCheck, e.aiCheck)
  if (g || !ok(a.aiCheck) || !ok(e.aiCheck)) return g ?? []
  const [x, y] = [a.aiCheck, e.aiCheck]
  return [shape('aiCheck', 'assistants', x.assistants, y.assistants), shape('aiCheck', 'questions', x.questions.length, y.questions.length), shape('aiCheck', 'answers', x.answers.length, y.answers.length),
    value('aiCheck', 'named per question', x.tallies.perQuestion.map(q => `${q.questionId} ${q.named}/${q.asked}`), y.tallies.perQuestion.map(q => `${q.questionId} ${q.named}/${q.asked}`))]
}

function website(a: ReportData, e: ReportData): Row[] {
  const g = gate('website', a.website, e.website)
  if (g || !ok(a.website) || !ok(e.website)) return g ? [{ ...g[0], level: g[0].level === 'same' ? 'same' : 'must-explain' }, row('website', 'pages in sitemap', ok(a.website) ? a.website.sitemap.urlsInSitemap : 'not checked', ok(e.website) ? e.website.sitemap.urlsInSitemap : null, 'must-explain')] : []
  const [x, y] = [a.website, e.website]
  const d = (w: typeof x): string => Object.entries(w.defects).map(([k, v]) => `${k}:${v.status}`).join(' ')
  return [stable('website', 'pages in sitemap', x.sitemap.urlsInSitemap, y.sitemap.urlsInSitemap), value('website', 'pages fetched', x.sitemap.pagesFetched, y.sitemap.pagesFetched), shape('website', 'defect statuses', d(x), d(y))]
}

function derived(a: ReportData, e: ReportData): Row[] {
  const kinds = (d: ReportData): string[] => d.findings.map(f => f.kind)
  const mine = new Set(kinds(a))
  return [
    shape('findings', 'count', a.findings.length, e.findings.length), shape('findings', 'kinds', sorted(kinds(a)), sorted(kinds(e))),
    stable('findings', 'duplicate-profile finding', mine.has('duplicate-profile'), true), value('findings', 'severities', sorted(a.findings.map(f => f.severity)), sorted(e.findings.map(f => f.severity))),
    shape('plan', 'step keys', a.plan.steps.map(s => s.key), e.plan.steps.map(s => s.key)), shape('measurements', 'row keys', a.measurements.map(m => m.key), e.measurements.map(m => m.key)),
    shape('summary', 'focus location', a.summary.focusLocationId, e.summary.focusLocationId), shape('summary', 'fix-today finding kind', a.findings.find(f => f.id === a.summary.fixTodayFindingId)?.kind ?? null, e.findings.find(f => f.id === e.summary.fixTodayFindingId)?.kind ?? null),
    shape('staticContent', 'equal to the Spec', JSON.stringify(a.staticContent) === JSON.stringify(e.staticContent), true),
  ]
}

export function compareReports(a: ReportData, e: ReportData): Row[] {
  return [...meta(a, e), ...cover(a, e), ...standing(a, e), ...grids(a, e), ...otherNames(a, e), ...profiles(a, e), ...backlinks(a, e), ...volumes(a, e), ...aiCheck(a, e), ...website(a, e), ...derived(a, e)]
}

export function toMarkdown(rows: Row[], title: string): string {
  const n = (l: Level): number => rows.filter(r => r.level === l).length
  const head = `# ${title}\n\n${rows.length} checks: ${n('same')} same, ${n('info')} value differences (info), ${n('diff')} structure differences, ${n('must-explain')} stable facts to explain.\n`
  const sections = [...new Set(rows.map(r => r.section))].map(s => {
    const mine = rows.filter(r => r.section === s)
    const lines = mine.map(r => `| ${r.level === 'must-explain' ? '**MUST EXPLAIN**' : r.level} | ${r.item} | ${r.actual.replace(/\|/g, '/')} | ${r.expected.replace(/\|/g, '/')} |`)
    return `## ${s}\n\n| level | item | this run | Spec |\n|---|---|---|---|\n${lines.join('\n')}\n`
  })
  return `${head}\n${sections.join('\n')}`
}
