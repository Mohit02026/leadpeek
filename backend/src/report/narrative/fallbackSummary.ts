import { isOk } from '../types'
import type { Narrative } from '../types'
import type { ReportBody } from './corpus'
import { findingText, FIX_ACTION } from './fallbackFindings'
import { fit, fmt, focusOf, humanize, list, pack, plural, shareOf, unavailableLine } from './fallbackKit'

// Template sentences for the cover, summary, standing, grids, plan, measurements
// and next-step slots. Each sentence prints fields of the report and nothing else.

type Out<K extends keyof Narrative> = Narrative[K]
const q = (s: string): string => `“${s}”`

export function coverText(r: ReportBody): Out<'cover'> {
  const total = isOk(r.profiles) ? r.profiles.totalReviews : 0
  const n = r.meta.locations.length
  const c = r.cover
  const items = [
    c.searchesChecked ? `${c.searchesChecked} searches` : '', c.mapGrids ? `${c.mapGrids} map grids` : '',
    c.pagesChecked ? `${c.pagesChecked} pages of your website` : '', c.aiAssistants ? `${c.aiAssistants} AI assistants` : '',
  ].filter(Boolean)
  const did = items.length ? `We ran ${list(items)} for ${r.meta.company.name}.` : `We looked at ${r.meta.company.name}.`
  return {
    headline: fit(total ? `${fmt(total)} Google reviews.` : `${r.meta.company.name}.`, 50),
    accent: fit(`${n} ${plural(n, 'location')}. One plan.`, 50),
    intro: pack(420, [{ text: did, keep: true }, { text: 'Here is what we found and what we would do about it.', keep: true }]),
  }
}

// A run with no front-door searches says so; it never quotes a front-door result.
const hasDoors = (r: ReportBody): boolean => isOk(r.standing) && r.standing.doorSearches.length > 0

function doorsLine(r: ReportBody): string {
  if (!isOk(r.standing)) return 'Searches from your doors were not available this run.'
  if (!hasDoors(r)) return 'We did not search from your doors this run.'
  const t = r.standing.tallies, n = r.meta.locations.length
  const from = n === 1 ? 'your address' : `your ${n} addresses`
  return `We searched ${t.doorSearches} treatments from ${from}. You were #1 for ${t.doorNumberOne} and in the top 3 for ${t.doorTop3}.`
}

function cityLine(r: ReportBody): string {
  const focus = focusOf(r)
  const share = isOk(r.volumes) && r.volumes.share ? shareOf(focus.label, r.volumes.share) : ''
  const t = isOk(r.standing) ? r.standing.tallies.city.find(c => c.locationId === focus.id) : undefined
  const pack3 = t ? `Across ${focus.city}, you make the map pack for ${t.inTop3} of the ${t.searches} we checked.` : ''
  return pack(210, [share, pack3]) || 'City search results were not available this run.'
}

function aiLine(r: ReportBody): string {
  if (!isOk(r.aiCheck)) return 'The AI check was not available this run.'
  const a = r.aiCheck
  const other = isOk(r.otherNames) ? r.otherNames.items.find(i => i.aiNamedBy.length > 0) : undefined
  const instead = other ? `${list(other.aiNamedBy)} named ${q(other.name)} instead.` : ''
  return pack(210, [{ text: `${a.tallies.named} of ${a.tallies.asked} AI answers named you, from ${a.assistants.length} assistants.`, keep: true }, instead])
}

function fixLines(r: ReportBody): { title: string; body: string } {
  const f = r.findings.find(x => x.id === r.summary.fixTodayFindingId)
  const t = f ? findingText(r, f) : null
  if (t) return { title: fit(t.title, 90), body: fit(t.body, 520) }
  return { title: 'Nothing needs fixing today.', body: 'We did not find a problem that needs fixing today. The plan below is about growing what already works.' }
}

function workingLine(r: ReportBody): string {
  const parts: string[] = []
  if (isOk(r.profiles)) parts.push(`${fmt(r.profiles.totalReviews)} Google reviews across ${r.profiles.rows.length} ${plural(r.profiles.rows.length, 'profile')}.`)
  if (isOk(r.standing) && r.standing.tallies.doorNumberOne > 0) parts.push(`#1 at your doors for ${r.standing.tallies.doorNumberOne} of ${r.standing.tallies.doorSearches} searches.`)
  if (isOk(r.standing)) for (const c of r.standing.tallies.city.filter(x => x.inTop3 > 0).slice(0, 2)) parts.push(`In the map pack for ${c.inTop3} of ${c.searches} city searches in ${r.meta.locations.find(l => l.id === c.locationId)?.city ?? ''}.`)
  if (isOk(r.aiCheck) && r.aiCheck.tallies.named > 0) parts.push(`${r.aiCheck.tallies.named} of ${r.aiCheck.tallies.asked} AI answers named you.`)
  return pack(440, parts) || 'The data we collected shows no strength to protect yet.'
}

function notWorkingLine(r: ReportBody): string {
  const parts: string[] = []
  const focus = focusOf(r)
  const t = isOk(r.standing) ? r.standing.tallies.city.find(c => c.locationId === focus.id) : undefined
  if (t && t.inTop3 === 0) parts.push(`${focus.city}: not in the map pack for any of the ${t.searches} city searches we checked.`)
  if (isOk(r.otherNames) && r.otherNames.items.length) parts.push(`${r.otherNames.items.length} other ${plural(r.otherNames.items.length, 'name')} tied to your addresses, phone or brand.`)
  if (isOk(r.website)) {
    const n = Object.values(r.website.defects).filter(d => d.status === 'found').length
    if (n) parts.push(`${n} website ${plural(n, 'check', 'checks')} found a problem.`)
  }
  if (isOk(r.aiCheck) && r.aiCheck.tallies.named === 0) parts.push(`None of the ${r.aiCheck.tallies.asked} AI answers named you.`)
  return pack(440, parts) || 'We did not find a main problem in the data we collected.'
}

export function summaryText(r: ReportBody): Out<'summary'> {
  const t = isOk(r.standing) ? r.standing.tallies : null
  const fix = fixLines(r)
  return {
    headline: fit(t && hasDoors(r) ? `You are #1 at your doors for ${t.doorNumberOne} of ${t.doorSearches} searches.` : 'Where you stand in search and AI.', 80),
    doorsText: fit(doorsLine(r), 170), cityText: fit(cityLine(r), 210), aiText: fit(aiLine(r), 210),
    fixTitle: fix.title, fixBody: fix.body, working: workingLine(r), notWorking: notWorkingLine(r),
  }
}

export function standingText(r: ReportBody): Out<'standing'> {
  if (!isOk(r.standing)) return { headline: 'Positions were not available this run.', callout: fit(unavailableLine('The search check', r.standing.reason), 380) }
  const rows = r.standing.tallies.city.map(c => `${r.meta.locations.find(l => l.id === c.locationId)?.label ?? ''}: in the map pack for ${c.inTop3} of ${c.searches} city searches.`)
  const share = isOk(r.volumes) && r.volumes.share ? shareOf(focusOf(r).label, r.volumes.share) : ''
  const headline = hasDoors(r) ? 'Where you stand at the door and across each city.' : 'Where you stand across each city.'
  return { headline, callout: pack(380, [{ text: rows.join(' '), keep: true }, share]) }
}

function caption(r: ReportBody, g: Extract<ReportBody['grids'], { status: 'ok' }>['grids'][number]): string {
  const lead = g.leaders[0]
  const win = g.clientWins === 0 ? 'You win none.' : `You win ${g.clientWins}.`
  return pack(230, [{ text: `Top 3 at ${g.top3} of ${g.counted}.`, keep: true }, `Points ${g.spacingKm} km apart.`, lead ? `${lead.name} wins ${lead.wins} of the ${g.counted} points we count.` : '', win])
}

export function gridsText(r: ReportBody): Out<'grids'> {
  if (!isOk(r.grids)) return { headline: 'The map grids were not available this run.', captions: [], closing: fit(unavailableLine('The grid check', r.grids.reason), 440) }
  const g = r.grids
  const points = g.grids[0].cells.length * g.grids[0].cells[0].length
  const top3 = g.grids.reduce((a, x) => a + x.top3, 0), counted = g.grids.reduce((a, x) => a + x.counted, 0)
  const edge = g.grids.some(x => x.offViewColumns.some(Boolean)) ? 'Edge columns that came back empty are left out of the counts.' : ''
  return {
    headline: fit(`We searched ${q(g.search)} from ${points} points around each door.`, 80),
    captions: g.grids.map(x => ({ locationId: x.locationId, text: caption(r, x) })),
    closing: pack(440, [{ text: `Across ${g.grids.length} ${plural(g.grids.length, 'grid')} we count ${counted} points and you are in the top 3 at ${top3}.`, keep: true }, edge]),
  }
}

// What a step does when none of its finding actions is left for it. The when is shown in its own column, so it is not repeated here.
function ownLine(key: string): string {
  const lines: Array<[RegExp, string]> = [
    [/^second-profile$/, 'Confirm the profile on your phone number is the one customers should see.'],
    [/^local-numbers-live-pages$/, 'Check each location page against its own profile before the next crawl.'],
    [/^one-page-per-treatment-per-city$/, 'Merge the pages that cover the same treatment in the same city and fix the page problems the audit found.'],
    [/^one-name-everywhere$/, 'Work through each listing that shows another name and correct it.'],
    [/^profiles-and-schema$/, 'Fill in the profile categories, the schema and the thin location page.'],
    [/-authority$/, 'Earn local links for the main city and point them at its page.'],
    [/^win-.+-ai-answers$/, 'Check how assistants answer the treatment questions after the pages change.'],
    [/^measure-rankings$/, 'Check the map pack, the grids and the AI answers each month against today.'],
  ]
  return lines.find(([re]) => re.test(key))?.[1] ?? 'We check this step again at the next monthly run.'
}

// A finding's action goes to the first step that cites it, so no two steps repeat a sentence.
function stepDetail(r: ReportBody, cites: number[], key: string, used: Set<string>): string {
  const kinds = [...new Set(cites.map(id => r.findings.find(f => f.id === id)?.kind).filter((k): k is NonNullable<typeof k> => !!k))]
  const fresh = kinds.map(k => FIX_ACTION[k]).filter(a => !used.has(a)).slice(0, 2)
  fresh.forEach(a => used.add(a))
  return fresh.length ? pack(260, fresh) : ownLine(key)
}

export function planText(r: ReportBody): Out<'plan'> {
  const focus = focusOf(r)
  const used = new Set<string>()
  const steps = r.plan.steps.map(s => ({ key: s.key, title: fit(humanize(s.key), 60), detail: stepDetail(r, s.cites, s.key, used) }))
  const t = isOk(r.standing) ? r.standing.tallies : null
  const wins = t && hasDoors(r) && t.doorNumberOne ? `: #1 at your doors for ${t.doorNumberOne} of ${t.doorSearches} searches` : ''
  const reviews = wins && isOk(r.profiles) ? `, and ${fmt(r.profiles.totalReviews)} Google reviews` : ''
  return {
    headline: 'The order matters.',
    intro: fit(`Clean up the names first, protect what already wins, then work on ${focus.city}.`, 240),
    steps,
    protect: fit(`We do not touch what already wins${wins}${reviews}.`, 320),
  }
}

export function measurementsText(r: ReportBody): Out<'measurements'> {
  const total = isOk(r.profiles) ? ` ${fmt(r.profiles.totalReviews)} reviews are worth too much to gamble with.` : ''
  const others = isOk(r.otherNames) ? r.otherNames.items.slice(0, 3).map(i => i.name) : []
  const history = others.length ? `, and the history of ${list(others)}, if they are yours` : ''
  return {
    riskTitle: 'Nothing that risks your business',
    riskText: fit(`No bought links, no directory blasts, no fake reviews.${total}`, 200),
    needsFromYou: fit(`Manager access to your Google profiles, a login for your website, a 30-minute kickoff${history}.`, 320),
  }
}

export function nextStepText(r: ReportBody): Out<'nextStep'> {
  const help = isOk(r.otherNames) && r.otherNames.items.length ? ' Either way, we will help you sort out the other names we found.' : ''
  return {
    headline: fit(`Let's make ${focusOf(r).city}`, 50),
    accent: fit(`know ${r.meta.company.name}.`, 50),
    body: fit(`We will walk you through the findings, show you where patients are choosing someone else, and answer anything. If it makes sense, we start the same week.${help}`, 380),
  }
}
