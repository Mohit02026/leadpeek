import { readFileSync } from 'fs'
import { join } from 'path'
import type { CollectContext, ToolSession } from '../report/collect/context'
import { resolveLocations } from '../report/collect/locations'
import { collectTreatments } from '../report/collect/treatments'
import { Backlinks, Volumes, isOk } from '../report/types'
import {
  brandNames, buildBacklinks, classifyDirectories, collectBacklinks, dice, domainLabels, fetchBacklinks, isFailure, labelResembles, parseBacklinks, placeTokens,
} from '../report/collect/backlinks'
import { vocabOf, type NameVocab } from '../report/collect/tradeWords'
import { collectVolumes, parseKeywordMetrics, pickFocus, volumeQueries } from '../report/collect/volumes'
import { GLOW_COMPANY, GLOW_LOCATIONS, GLOW_SERVICES, NOW, RAW, makeStub, out } from './checkLocations'

// Usage: npx ts-node --transpile-only src/scripts/checkBacklinks.ts
// Cards R1.6 (backlinks, volumes). Replays the saved Glow responses (no network) through
// collectBacklinks and collectVolumes, validates against the contract, and prints both
// against expected.json. Shape, schema or rule failures exit 1; value differences are info.

export interface Saved { content: Array<{ text?: string }>; structuredContent?: unknown }
export const load = (f: string): Saved => (JSON.parse(readFileSync(join(RAW, `${f}.json`), 'utf8')) as { reply: { result: Saved } }).reply.result
export const expectedAll = (): Record<string, unknown> => {
  const raw = JSON.parse(readFileSync(join(RAW, '../expected.json'), 'utf8')) as Record<string, unknown>
  delete raw._notes
  return raw
}

export const fails: string[] = []
export const check = (ok: boolean, what: string): void => { if (!ok) fails.push(what); out(`${ok ? 'ok  ' : 'FAIL'} ${what}`) }
const j = (v: unknown): string => JSON.stringify(v)

// Same keys at every level and the same element shape for arrays; values and `source` contents may differ.
export function shapeIssues(got: unknown, want: unknown, path = ''): string[] {
  if (Array.isArray(want) && Array.isArray(got)) {
    return got.length && want.length ? shapeIssues(got[0], want[0], `${path}[0]`) : []
  }
  if (want && got && typeof want === 'object' && typeof got === 'object' && !Array.isArray(want) && !Array.isArray(got)) {
    const [g, w] = [got as Record<string, unknown>, want as Record<string, unknown>]
    const keys = new Set([...Object.keys(g), ...Object.keys(w)])
    return [...keys].flatMap(k => (k in g) !== (k in w) ? [`${path}.${k}: ${k in g ? 'extra' : 'missing'}`] : k === 'source' ? [] : shapeIssues(g[k], w[k], `${path}.${k}`))
  }
  return []
}

export async function glowContext(session: ToolSession): Promise<CollectContext> {
  const r = await resolveLocations({ session: makeStub().session, now: () => NOW }, { company: GLOW_COMPANY, locations: GLOW_LOCATIONS })
  const plan = await collectTreatments({ locations: r.resolved, session: makeStub().session, now: () => NOW }, { services: GLOW_SERVICES, categories: [...r.profiles.values()].map(p => p.categories[0] ?? '') })
  return { company: { ...GLOW_COMPANY, domain: 'glowmedspa.com' }, locations: r.resolved, treatments: plan.treatments, session, now: () => NOW }
}

type Handler = (args: Record<string, unknown>) => { text: string; structured: unknown }
const saved = (name: string): { text: string; structured: unknown } => { const r = load(name); return { text: r.content[0]?.text ?? '', structured: r.structuredContent } }

export function replay(handlers: Record<string, Handler>, calls: Array<{ name: string; args: Record<string, unknown> }> = []): ToolSession {
  return {
    async callStructured(name, args) {
      calls.push({ name, args })
      const h = handlers[name]
      if (!h) throw new Error(`no saved response for ${name}`)
      return h(args)
    },
  }
}

const NAMES_WITH_ITEM = [{ id: 'new-look-asthetics', name: 'New Look Asthetics' }]

function ruleChecks(places: string[], vocab: NameVocab): void {
  out('\nSimilarity rules (threshold: bigram Dice >= 0.7, plus the contain/core/prefix rules)')
  const cases: Array<[string, string, boolean]> = [
    ['newlookhouston', 'New Look Asthetics', true], ['glowhouston', 'Glow MedSpa', true], ['glowmedspahouston', 'Glow MedSpa', true],
    ['youglomedspa', 'Glow MedSpa', true], ['glowupfinder', 'Glow MedSpa', false], ['glowcompass', 'Glow MedSpa', false],
    ['yelp', 'Glow MedSpa', false], ['kwickstudio', 'Glow MedSpa', false], ['uferlook', 'New Look Asthetics', false],
  ]
  cases.forEach(([label, name, want]) => check(labelResembles(label, name, places, vocab) === want, `"${label}" ${want ? 'resembles' : 'does not resemble'} "${name}" (dice ${dice(label, name.toLowerCase().replace(/[^a-z0-9]/g, '')).toFixed(2)})`))
}

async function backlinksScenarios(ctx: CollectContext, want: Record<string, unknown>): Promise<void> {
  out('\n== backlinks (get_backlinks_overview, scope subdomains, hideSpam true)')
  const calls: Array<{ name: string; args: Record<string, unknown> }> = []
  const session = replay({ get_backlinks_overview: () => saved('backlinks_overview_subdomains') }, calls)
  const c = { ...ctx, session }
  const sec = await collectBacklinks(c, { otherNames: NAMES_WITH_ITEM })
  check(isOk(sec), 'collectBacklinks returns status ok')
  check(calls.length === 1 && calls[0]?.args.scope === 'subdomains' && calls[0]?.args.hideSpam === true && calls[0]?.args.target === 'glowmedspa.com', 'one call with target glowmedspa.com, scope subdomains, hideSpam true')
  if (!isOk(sec)) return
  check(Backlinks.safeParse(sec).success, 'section parses against the Backlinks schema')
  const issues = shapeIssues(sec, want)
  check(issues.length === 0, `same shape as expected.json${issues.length ? `: ${issues.join('; ')}` : ''}`)
  const w = want as { overview: Record<string, unknown>; lookalikeDomain: Record<string, unknown>; directories: { domains: string[] } }
  for (const k of ['referringDomains', 'totalLinks', 'authorityScore', 'spamFiltered'] as const) out(`     info ${k}: spec ${j(w.overview[k])} -> ${j(sec.overview[k])}`)
  check(sec.lookalikeDomain?.domain === 'newlookhouston.com' && sec.lookalikeDomain.links === 35 && sec.lookalikeDomain.since === 2019, 'lookalike domain newlookhouston.com, 35 links, since 2019 (equals the Spec)')
  check(sec.lookalikeDomain?.itemId === 'new-look-asthetics', 'itemId links to the other-name item when its name is passed')
  out(`     info directories: spec ${j(w.directories.domains)} -> ${j(sec.directories.domains)}`)
  check(w.directories.domains.every(d => sec.directories.domains.includes(d)), 'both Spec directories are in the list')
  const bare = await collectBacklinks(c)
  check(isOk(bare) && bare.lookalikeDomain?.domain === 'newlookhouston.com' === false, 'without the item name the New Look domain is not claimed as a lookalike (brand-only rules)')
  if (isOk(bare)) out(`     info brand-only lookalike: ${j(bare.lookalikeDomain && { domain: bare.lookalikeDomain.domain, links: bare.lookalikeDomain.links, itemId: bare.lookalikeDomain.itemId })}`)
}

function noiseReport(ctx: CollectContext): void {
  const parsed = parseBacklinks(saved('backlinks_overview_subdomains').structured)
  if (isFailure(parsed)) { check(false, 'parseBacklinks reads the saved overview'); return }
  check(parsed.domains.length === 100, 'parseBacklinks reads 100 referring domains (the tool returns the top 100 only)')
  const places = placeTokens(ctx.locations)
  const hits = parsed.domains.filter(d => brandNames(ctx).some(n => domainLabels(d.domain).some(l => labelResembles(l, n.name, places, vocabOf(ctx))))).map(d => d.domain)
  out(`     info brand-resembling domains in the saved list: ${j(hits)}`)
  const dir = classifyDirectories(parsed.domains, 'glowmedspa.com', ['glow'])
  out(`     info directory list (${dir.length}): ${j(dir)}`)
  check(j([...dir].sort()) === j(['medicalspareviews.com', 'superpages.com', 'thecliniccompass.com', 'yellowpages.com']), 'directories: the two Spec domains plus the two known national directories; glow* lookalike names, keyword-stuffed "nearby" and ranking-list sites are not directories')
  check(!classifyDirectories(parsed.domains, 'glowmedspa.com').includes('threebestrated.com') && classifyDirectories(parsed.domains, 'glowmedspa.com').includes('glowcompass.com'), 'without a brand word glowcompass would pass the name pattern: the brand exclusion is what drops it; threebestrated never matches')
  const top = parsed.domains.map(d => ({ d: d.domain, s: Math.max(...domainLabels(d.domain).map(l => dice(l, 'glowmedspa'))) })).filter(x => !hits.includes(x.d)).sort((a, b) => b.s - a.s).slice(0, 4)
  out(`     info closest non-matches to the brand (dice): ${top.map(x => `${x.d} ${x.s.toFixed(2)}`).join(', ')}`)
}

async function backlinksFailures(ctx: CollectContext): Promise<void> {
  out('\n== backlinks failure paths')
  const boom = await fetchBacklinks({ ...ctx, session: replay({ get_backlinks_overview: () => { throw new Error('stubbed failure') } }) })
  check(isFailure(boom) && boom.reason.includes('failed'), `tool error -> unavailable with a reason (${isFailure(boom) ? boom.reason : 'not unavailable'})`)
  const odd = await collectBacklinks({ ...ctx, session: replay({ get_backlinks_overview: () => ({ text: '', structured: { overview: {} } }) }) })
  check(odd.status === 'unavailable', 'unreadable shape -> unavailable, no numbers')
  const none = await collectBacklinks({ ...ctx, session: replay({ get_backlinks_overview: () => ({ text: '', structured: undefined }) }) })
  check(none.status === 'unavailable', 'no structured content -> unavailable')
  const fetched = await fetchBacklinks({ ...ctx, session: replay({ get_backlinks_overview: () => saved('backlinks_overview_subdomains') }) })
  const built = isFailure(fetched) ? null : buildBacklinks({ ...fetched.parsed, authorityScore: 140 }, fetched.source, brandNames(ctx), ctx)
  check(built === null || built.status === 'unavailable', 'a value outside the schema (authority 140) cannot reach the report')
}

async function volumesScenarios(ctx: CollectContext, want: Record<string, unknown>): Promise<void> {
  out('\n== volumes (get_keyword_metrics, locationCode 2840)')
  const asked: string[][] = []
  const metrics: Handler = args => {
    asked.push(args.keywords as string[])
    const all = [...(load('keyword_metrics').structuredContent as { keywords: Array<{ keyword: string }> }).keywords, ...(load('keyword_metrics_treatments').structuredContent as { keywords: Array<{ keyword: string }> }).keywords]
    const set = new Set((args.keywords as string[]).map(k => k.toLowerCase()))
    return { text: '', structured: { keywords: all.filter((k, i) => set.has(k.keyword) && all.findIndex(x => x.keyword === k.keyword) === i) } }
  }
  const calls: Array<{ name: string; args: Record<string, unknown> }> = []
  const c = { ...ctx, session: replay({ get_keyword_metrics: metrics }, calls) }
  const plan = await collectTreatments({ locations: ctx.locations, session: makeStub().session, now: () => NOW }, { services: GLOW_SERVICES, categories: ['Medical spa', 'Medical spa', 'Laser hair removal service'] })
  // The orchestrator maps the plan's pairs (cityQuery) and its dead phrases at the focus location to rows.
  const queries = [...plan.pairs.map(p => ({ locationId: p.locationId, query: p.cityQuery })), ...plan.dropped.filter(d => d.locationId === plan.focusLocationId)]
  const sec = await collectVolumes(c, { queries, focusLocationId: plan.focusLocationId })
  check(isOk(sec) && calls.length === 1 && calls[0]?.args.locationCode === 2840 && calls[0]?.args.includeMonthlyTrends === false, 'one metrics call, locationCode 2840, no monthly trends')
  if (!isOk(sec)) { check(false, `plan queries -> ok (${j(sec)})`); return }
  check(Volumes.safeParse(sec).success, 'section parses against the Volumes schema')
  const issues = shapeIssues(sec, want)
  check(issues.length === 0, `same shape as expected.json${issues.length ? `: ${issues.join('; ')}` : ''}`)
  const w = want as { rows: Array<{ query: string; volume: number | null }>; share: Record<string, unknown> }
  out(`     rows: ${sec.rows.length} (spec ${w.rows.length}); null volume rows: ${j(sec.rows.filter(r => r.volume === null).map(r => r.query))}`)
  out(`     info share: spec ${j(w.share)} -> ${j(sec.share)}`)
  const diffs = w.rows.flatMap(r => { const m = sec.rows.find(x => x.query === r.query); return m && m.volume !== r.volume ? [`${r.query} spec ${String(r.volume)} -> ${String(m.volume)}`] : m ? [] : [`${r.query} missing`] })
  out(`     info volume differences: ${diffs.join('; ') || 'none'}`)
  check(sec.share?.focusLocationId === 'houston' && ctx.locations.some(l => l.id === sec.share?.focusLocationId), 'focus location is Houston and exists in meta.locations')
  check(sec.rows.every(r => r.source.tool === 'get_keyword_metrics' && r.source.query === r.query), 'every row carries provenance with its own query')
}

async function volumesEdges(ctx: CollectContext): Promise<void> {
  out('\n== volumes: defaults and edge cases')
  const calls: Array<{ name: string; args: Record<string, unknown> }> = []
  const rowsFor = (kw: string[], vol: Record<string, number | null>) => ({ text: '', structured: { keywords: kw.filter(k => k in vol).map(k => ({ keyword: k, search_volume: vol[k] })) } })
  const def = volumeQueries(ctx)
  out(`     default queries (perCity treatments x every location): ${def.length}`)
  check(def.length === ctx.locations.length * ctx.treatments.filter(t => t.perCity).length, 'default list is every perCity treatment in every location')
  const sess = replay({ get_keyword_metrics: a => rowsFor(a.keywords as string[], { 'med spa houston': 1000, 'med spa colleyville': 70, 'med spa mckinney': 210 }) }, calls)
  const sec = await collectVolumes({ ...ctx, session: sess, treatments: [{ key: 'med-spa', keyword: 'med spa', perDoor: true, perCity: true }] })
  check(isOk(sec) && sec.rows.length === 3 && sec.share?.focusPct === 78 && sec.share.measuredTotal === 1280, 'one treatment: 3 rows, Houston 1000 of 1280 = 78%')
  const nul = await collectVolumes({ ...ctx, session: replay({ get_keyword_metrics: a => rowsFor(a.keywords as string[], { 'med spa houston': 1000 }) }), treatments: [{ key: 'med-spa', keyword: 'med spa', perDoor: true, perCity: true }] })
  check(isOk(nul) && nul.rows.filter(r => r.volume === null).length === 2 && nul.share?.measuredTotal === 1000, 'rows the tool does not return stay null and are left out of the share')
  const zero = await collectVolumes({ ...ctx, session: replay({ get_keyword_metrics: () => ({ text: '', structured: { keywords: [] } }) }) })
  check(zero.status === 'unavailable', 'zero rows back is a failed read, not "no demand"')
  const all0 = await collectVolumes({ ...ctx, session: replay({ get_keyword_metrics: a => rowsFor(a.keywords as string[], Object.fromEntries((a.keywords as string[]).map(k => [k, null]))) }) })
  check(isOk(all0) && all0.share === null, 'every volume null -> rows kept, share null (no invented figure)')
  const boom = await collectVolumes({ ...ctx, session: replay({ get_keyword_metrics: () => { throw new Error('stubbed failure') } }) })
  check(boom.status === 'unavailable', 'tool error -> unavailable with a reason')
  check(isFailure(parseKeywordMetrics({ nope: 1 })), 'unreadable shape -> unavailable')
  check(pickFocus([{ locationId: 'a', volume: 5 }, { locationId: 'b', volume: 5 }], ['a', 'b']) === 'a', 'tie goes to the first location')
  check(pickFocus([{ locationId: 'a', volume: null }], ['a']) === null, 'no measured volume -> no focus')
}

async function main(): Promise<number> {
  const ctx = await glowContext(makeStub().session)
  const want = expectedAll()
  ruleChecks(placeTokens(ctx.locations), vocabOf(ctx))
  // The Spec predates `listRead`; its list was read, which is what parsing it gives.
  await backlinksScenarios(ctx, Backlinks.parse(want.backlinks) as Record<string, unknown>)
  noiseReport(ctx)
  await backlinksFailures(ctx)
  await volumesScenarios(ctx, want.volumes as Record<string, unknown>)
  await volumesEdges(ctx)
  out(fails.length ? `\nFAIL ${fails.length} check(s): ${fails.join('; ')}` : '\nPASS all checks')
  return fails.length ? 1 : 0
}

if (require.main === module) main().then(code => process.exit(code)).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
