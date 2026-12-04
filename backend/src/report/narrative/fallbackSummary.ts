import { cityNotRunLine, isOk } from '../types'
import type { Narrative } from '../types'
import type { ReportBody } from './corpus'
import { slotLimits } from './budget'
import { entryFor, MEASURE_KEY } from '../derive/plan'
import { findingText, FIX_ACTION, STEP_TITLE } from './fallbackFindings'
import { allNoPack, cityPackLine, count, fit, fmt, focusOf, humanize, list, noPackNote, ofSearches, pack, plural, shareOf, unavailableLine } from './fallbackKit'

// Template sentences for the cover, summary, standing, grids, plan, measurements
// and next-step slots. Each sentence prints fields of the report and nothing else.

type Out<K extends keyof Narrative> = Narrative[K]
const q = (s: string): string => `“${s}”`

export function coverText(r: ReportBody): Out<'cover'> {
  const total = isOk(r.profiles) ? r.profiles.totalReviews : 0
  const n = r.meta.locations.length
  const c = r.cover
  const items = [
    c.searchesChecked ? count(c.searchesChecked, 'search', 'searches') : '', c.mapGrids ? count(c.mapGrids, 'map grid') : '',
    c.pagesChecked ? `${count(c.pagesChecked, 'page')} of your website` : '', c.aiAssistants ? count(c.aiAssistants, 'AI assistant') : '',
  ].filter(Boolean)
  const did = items.length ? `We ran ${list(items)} for ${r.meta.company.name}.` : `We looked at ${r.meta.company.name}.`
  return {
    headline: fit(total ? `${count(total, 'Google review')}.` : `${r.meta.company.name}.`, 50),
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
  return `We searched ${t.doorSearches} ${plural(t.doorSearches, 'service')} from ${from}. You were #1 for ${t.doorNumberOne} and in the top 3 for ${t.doorTop3}.`
}

function cityLine(r: ReportBody): string {
  const focus = focusOf(r)
  const share = isOk(r.volumes) && r.volumes.share ? shareOf(focus.label, r.volumes.share) : ''
  const t = isOk(r.standing) ? r.standing.tallies.city.find(c => c.locationId === focus.id) : undefined
  const notRun = isOk(r.standing) ? r.standing.cityNotRun : undefined
  if (notRun) return pack(210, [{ text: cityNotRunLine(notRun), keep: true }, share])
  const pack3 = t ? (allNoPack(t) ? `Across ${focus.city}, no map pack showed for ${ofSearches(t.searches)} we checked.` : `Across ${focus.city}, you make the map pack for ${t.inTop3} of the ${t.searches} we checked.`) : ''
  return pack(210, [share, pack3, t && !allNoPack(t) ? noPackNote(t) : '']) || 'City search results were not available this run.'
}

function aiLine(r: ReportBody): string {
  if (!isOk(r.aiCheck)) return 'The AI check was not available this run.'
  const a = r.aiCheck
  const other = isOk(r.otherNames) ? r.otherNames.items.find(i => i.aiNamedBy.length > 0) : undefined
  const instead = other ? `${list(other.aiNamedBy)} named ${q(other.name)} instead.` : ''
  return pack(210, [{ text: `${a.tallies.named} of ${count(a.tallies.asked, 'AI answer')} named you, from ${count(a.assistants.length, 'assistant')}.`, keep: true }, instead])
}

function fixLines(r: ReportBody): { title: string; body: string } {
  const f = r.findings.find(x => x.id === r.summary.fixTodayFindingId)
  const t = f ? findingText(r, f) : null
  if (t) return { title: fit(t.title, 90), body: fit(t.body, 520) }
  return { title: 'Nothing needs fixing today.', body: 'We did not find a problem that needs fixing today. The plan below is about growing what already works.' }
}

function workingLine(r: ReportBody): string {
  const parts: string[] = []
  if (isOk(r.profiles)) parts.push(`${count(r.profiles.totalReviews, 'Google review')} across ${r.profiles.rows.length} ${plural(r.profiles.rows.length, 'profile')}.`)
  if (isOk(r.standing) && r.standing.tallies.doorNumberOne > 0) parts.push(`#1 at your doors for ${r.standing.tallies.doorNumberOne} of ${count(r.standing.tallies.doorSearches, 'search', 'searches')}.`)
  if (isOk(r.standing)) for (const c of r.standing.tallies.city.filter(x => x.inTop3 > 0).slice(0, 2)) parts.push(`In the map pack for ${c.inTop3} of ${count(c.searches, 'city search', 'city searches')} in ${r.meta.locations.find(l => l.id === c.locationId)?.city ?? ''}.`)
  if (isOk(r.aiCheck) && r.aiCheck.tallies.named > 0) parts.push(`${r.aiCheck.tallies.named} of ${count(r.aiCheck.tallies.asked, 'AI answer')} named you.`)
  return pack(440, parts) || 'The data we collected shows no strength to protect yet.'
}

function notInPack(city: string, t: { searches: number; noPack: number }): string {
  if (t.noPack) return `${city}: not in the map pack for any search that showed one. ${noPackNote(t)}`
  return t.searches === 1 ? `${city}: not in the map pack for the city search we checked.` : `${city}: not in the map pack for any of the ${t.searches} city searches we checked.`
}

function notWorkingLine(r: ReportBody): string {
  const parts: string[] = []
  const focus = focusOf(r)
  const t = isOk(r.standing) ? r.standing.tallies.city.find(c => c.locationId === focus.id) : undefined
  if (t && t.inTop3 === 0 && !allNoPack(t)) parts.push(notInPack(focus.city, t))
  if (isOk(r.otherNames) && r.otherNames.items.length) parts.push(`${r.otherNames.items.length} other ${plural(r.otherNames.items.length, 'name')} tied to your addresses, phone or brand.`)
  if (isOk(r.website)) {
    const n = Object.values(r.website.defects).filter(d => d.status === 'found').length
    if (n) parts.push(`${n} website ${plural(n, 'check', 'checks')} found a problem.`)
  }
  if (isOk(r.backlinks) && !r.backlinks.listRead) parts.push('The list of sites linking to you was unavailable, so we make no claim about lookalike domains or directories.')
  if (isOk(r.aiCheck) && r.aiCheck.tallies.named === 0) parts.push(r.aiCheck.tallies.asked === 1 ? 'The AI answer we checked did not name you.' : `None of the ${r.aiCheck.tallies.asked} AI answers named you.`)
  return pack(440, parts) || 'We did not find a main problem in the data we collected.'
}

export function summaryText(r: ReportBody): Out<'summary'> {
  const t = isOk(r.standing) ? r.standing.tallies : null
  const fix = fixLines(r)
  return {
    headline: fit(t && hasDoors(r) ? `You are #1 at your doors for ${t.doorNumberOne} of ${count(t.doorSearches, 'search', 'searches')}.` : 'Where you stand in search and AI.', 80),
    doorsText: fit(doorsLine(r), 170), cityText: fit(cityLine(r), 210), aiText: fit(aiLine(r), 210),
    fixTitle: fix.title, fixBody: fix.body, working: workingLine(r), notWorking: notWorkingLine(r),
  }
}

export function standingText(r: ReportBody): Out<'standing'> {
  const cap = slotLimits(r)['standing.callout'] ?? 380
  if (!isOk(r.standing)) return { headline: 'Positions were not available this run.', callout: fit(unavailableLine('The search check', r.standing.reason), cap) }
  const rows = r.standing.tallies.city.map(c => cityPackLine(r.meta.locations.find(l => l.id === c.locationId)?.label ?? '', c))
  const share = isOk(r.volumes) && r.volumes.share ? shareOf(focusOf(r).label, r.volumes.share) : ''
  if (r.standing.cityNotRun) return { headline: 'Where you stand at the door.', callout: pack(cap, [{ text: cityNotRunLine(r.standing.cityNotRun), keep: true }, doorsLine(r), share]) }
  const headline = hasDoors(r) ? 'Where you stand at the door and across each city.' : 'Where you stand across each city.'
  return { headline, callout: pack(cap, [{ text: rows.join(' '), keep: true }, share]) }
}

function caption(r: ReportBody, g: Extract<ReportBody['grids'], { status: 'ok' }>['grids'][number]): string {
  const lead = g.leaders[0]
  const win = g.clientWins === 0 ? 'You win none.' : `You win ${g.clientWins}.`
  return pack(230, [{ text: `Top 3 at ${g.top3} of ${g.counted}.`, keep: true }, `Points ${g.spacingKm} km apart.`, lead ? `${lead.name} wins ${lead.wins} of the ${count(g.counted, 'point')} we count.` : '', win])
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
    closing: pack(440, [{ text: `Across ${g.grids.length} ${plural(g.grids.length, 'grid')} we count ${count(counted, 'point')} and you are in the top 3 at ${top3}.`, keep: true }, edge]),
  }
}

// What a step does when none of its finding actions is left for it. The when is shown in its own column, so it is not repeated here.
function ownLine(key: string): string {
  const lines: Array<[RegExp, string]> = [
    [/^second-profile$/, 'Confirm the profile on your phone number is the one customers should see.'],
    [/^local-numbers-live-pages$/, 'Check each location page against its own profile before the next crawl.'],
    [/^one-page-per-treatment-per-city$/, 'Merge the pages that cover the same service in the same city and fix the page problems the audit found.'],
    [/^one-name-everywhere$/, 'Work through each listing that shows another name and correct it.'],
    [/^profiles-and-schema$/, 'Fill in the profile categories, the schema and the thin location page.'],
    [/-authority$/, 'Earn local links for the main city and point them at its page.'],
    [/^win-.+-ai-answers$/, 'Check how assistants answer the service questions after the pages change.'],
    [/^measure-rankings$/, 'Check the map pack, the grids and the AI answers each month against today.'],
  ]
  return lines.find(([re]) => re.test(key))?.[1] ?? 'We check this step again at the next monthly run.'
}

// A finding's action goes to the first step that cites it, so no two steps repeat a sentence.
function stepDetail(r: ReportBody, cites: number[], key: string, used: Set<string>): string {
  const kinds = [...new Set(cites.map(id => r.findings.find(f => f.id === id)?.kind).filter((k): k is NonNullable<typeof k> => !!k))]
  const fresh = kinds.map(k => FIX_ACTION[k]).filter(a => !used.has(a)).slice(0, 3)
  fresh.forEach(a => used.add(a))
  return fresh.length ? pack(260, fresh) : ownLine(key)
}

const lowerFirst = (s: string): string => (/^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s)

// For a step that carries three or more findings, or two whose titles do not fit together: one title for the whole step.
const GROUP_TITLE: Array<[RegExp, string]> = [
  [/^local-numbers-live-pages$/, 'Fix the website problems'],
  [/^one-page-per-treatment-per-city$/, 'Fix the page problems'],
  [/^one-name-everywhere$/, 'One name everywhere'],
  [/^profiles-and-schema$/, 'Fix the profiles and schema'],
  [/-authority$/, 'Point links and win the map pack'],
]

// Titled after the findings the step carries: its own kinds first (not the extra ones it also cites), two joined at most.
function stepTitle(r: ReportBody, s: { key: string; cites: number[] }): string {
  if (s.key === MEASURE_KEY) return 'Measure rankings'
  const own = entryFor(s.key)?.primary
  const kinds = [...new Set(s.cites.map(id => r.findings.find(f => f.id === id)?.kind).filter((k): k is NonNullable<typeof k> => !!k))]
  const titles = (own ? kinds.filter(k => own.includes(k)) : kinds).map(k => STEP_TITLE[k])
  if (!titles.length) return fit(humanize(s.key), 60)
  const group = GROUP_TITLE.find(([re]) => re.test(s.key))?.[1]
  if (titles.length === 1) return titles[0]
  const both = `${titles[0]} and ${lowerFirst(titles[1])}`
  return titles.length > 2 || both.length > 60 ? (group ?? titles[0]) : both
}

// The order sentence follows the plan's real order and names only phases it has: no "names first" when the website fix comes first.
function planIntro(r: ReportBody, keys: string[], protects: boolean): string {
  const has = (re: RegExp): boolean => keys.some(k => re.test(k))
  const lead = keys.find(k => k !== MEASURE_KEY) ?? ''
  const first = /^second-profile$/.test(lead) ? 'Sort out the second profile first'
    : /^(local-numbers-live-pages|one-page-per-treatment-per-city)$/.test(lead) ? 'Fix the website problems first'
      : /^one-name-everywhere$/.test(lead) ? 'Clean up the names first'
        : /^profiles-and-schema$/.test(lead) ? 'Fix the profiles first' : ''
  const city = has(/-authority$|^win-.+-ai-answers$/) && !/-authority$|^win-.+-ai-answers$/.test(lead) ? `work on ${focusOf(r).city}` : ''
  const items = [first, protects ? 'protect what already wins' : '', city].filter(Boolean)
  if (!items.length) return 'The steps run in the order they should be done.'
  const text = items.length === 1 ? items[0] : `${items.slice(0, -1).join(', ')}, then ${items[items.length - 1]}`
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`
}

export function planText(r: ReportBody): Out<'plan'> {
  const used = new Set<string>()
  const steps = r.plan.steps.map(s => ({ key: s.key, title: stepTitle(r, s), detail: stepDetail(r, s.cites, s.key, used) }))
  const t = isOk(r.standing) ? r.standing.tallies : null
  const wins = t && hasDoors(r) && t.doorNumberOne ? `: #1 at your doors for ${t.doorNumberOne} of ${count(t.doorSearches, 'search', 'searches')}` : ''
  const reviews = wins && isOk(r.profiles) ? `, and ${count(r.profiles.totalReviews, 'Google review')}` : ''
  return {
    headline: 'The order matters.',
    intro: fit(planIntro(r, steps.map(s => s.key), wins !== ''), 240),
    steps,
    protect: fit(wins ? `We do not touch what already wins${wins}${reviews}.` : 'We change only what the steps above name and leave everything else as it is.', 320),
  }
}

export function measurementsText(r: ReportBody): Out<'measurements'> {
  const total = isOk(r.profiles) ? ` ${count(r.profiles.totalReviews, 'review')} ${r.profiles.totalReviews === 1 ? 'is' : 'are'} worth too much to gamble with.` : ''
  const others = isOk(r.otherNames) ? r.otherNames.items.slice(0, 3).map(i => i.name) : []
  const history = others.length ? `, and the history of ${list(others)}, if they are yours` : ''
  return {
    riskTitle: 'Nothing that risks your business',
    riskText: fit(`No bought links, no directory blasts, no fake reviews.${total}`, 200),
    needsFromYou: fit(`Manager access to your Google profiles, a login for your website, a 30-minute kickoff${history}.`, 320),
  }
}

export function nextStepText(r: ReportBody): Out<'nextStep'> {
  const help = r.summary.fixTodayFindingId !== null ? ' Either way, we will do the fix we marked for today.' : ''
  return {
    headline: fit(`Let's make ${focusOf(r).city}`, 50),
    accent: fit(`know ${r.meta.company.name}.`, 50),
    body: fit(`We will walk you through the findings, show you where customers are choosing someone else, and answer anything.${help}`, 380),
  }
}
