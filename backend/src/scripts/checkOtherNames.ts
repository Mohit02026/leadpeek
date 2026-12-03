import type { CollectContext } from '../report/collect/context'
import { cleanName, isFailure, namesInAnswer, parseBacklinks, saysClosed, type ReferringDomain } from '../report/collect/backlinks'
import {
  buildOtherNames, collectOtherNames, lookupTitles, parseLocalRows, parseProfile, parseSerpSets, serpMetas,
  type AiAnswerInput, type Discovery, type DoorSerp, type LocalRow, type SerpMeta, type SerpSet,
} from '../report/collect/otherNames'
import { OtherNames, isOk } from '../report/types'
import { check, expectedAll, fails, glowContext, load, replay, shapeIssues } from './checkBacklinks'
import { out } from './checkLocations'

// Usage: npx ts-node --transpile-only src/scripts/checkOtherNames.ts
// Card R1.5. Replays the saved Glow responses (no network) through buildOtherNames and
// collectOtherNames, validates the section against the contract, and prints the items
// against expected.json. Rows marked SYNTHETIC are made up here to test a rule the saved
// responses cannot (the Spec's closed Yelp listing never surfaced). Shape, schema or rule
// failures exit 1; value differences are info.

const j = (v: unknown): string => JSON.stringify(v)
const structured = (f: string): unknown => load(f).structuredContent
const MODELS: Record<string, string> = { chat_gpt: 'ChatGPT', perplexity: 'Perplexity', gemini: 'Gemini', claude: 'Claude' }

function rows(f: string): LocalRow[] {
  const r = parseLocalRows(structured(f))
  if (isFailure(r)) throw new Error(`${f}: ${r.reason}`)
  return r
}

function sets(f: string, metas: SerpMeta[]): SerpSet[] {
  const r = parseSerpSets(structured(f), metas)
  if (isFailure(r)) throw new Error(`${f}: ${r.reason}`)
  if (r.failures.length) out(`     (${f}: skipped ${r.failures.length}: ${r.failures[0]})`)
  return r.sets
}

const meta = (locationId: string, kind: SerpMeta['kind'], keyword: string, locationName: string): SerpMeta => ({ locationId, kind, keyword, locationName })
const HOU = 'Houston,Texas,United States'
const COL = 'Colleyville,Texas,United States'
const MCK = 'McKinney,Collin County,Texas,United States'

function fixtureDiscovery(withNewLookDoorRow = true): Discovery {
  const houston = rows('door_serp_houston_med_spa_v2').filter(r => withNewLookDoorRow || !/new look/i.test(r.title))
  const doors: DoorSerp[] = [
    { locationId: 'houston', keyword: 'med spa', rows: houston },
    { locationId: 'colleyville', keyword: 'laser hair removal', rows: rows('door_serp_colleyville_lhr') },
    { locationId: 'mckinney', keyword: 'laser hair removal', rows: rows('door_serp_mckinney_lhr') },
  ]
  const serps = [
    ...sets('phone_serp_three', [meta('houston', 'phone', '(713) 783-2000', HOU), meta('colleyville', 'phone', '(817) 424-4300', COL), meta('mckinney', 'phone', '(817) 934-1200', MCK)]),
    ...sets('phone_serp_mckinney', [meta('mckinney', 'phone', '(817) 934-1200', MCK)]),
    ...sets('brand_serp_three', [meta('houston', 'brand', 'Glow MedSpa Houston', HOU), meta('colleyville', 'brand', 'Glow MedSpa Colleyville', COL), meta('mckinney', 'brand', 'Glow MedSpa McKinney', MCK)]),
    ...sets('nap_suite_serp_colleyville', [meta('colleyville', 'address', '7153 Colleyville Blvd Ste 102', COL)]),
    ...sets('closed_serp_colleyville', [meta('colleyville', 'address', '7153 Colleyville Blvd Ste 102 closed', COL), meta('colleyville', 'address', '7153 Colleyville Blvd yelp', COL)]),
  ]
  const profile = parseProfile(structured('profile_new_look_houston'))
  return { doors, serps, profiles: profile ? [profile] : [] }
}

function aiAnswers(): AiAnswerInput[] {
  const files: Array<[string, string]> = [['ai_prompt_houston', 'houston'], ['ai_prompt_houston_gemini', 'houston'], ['ai_prompt_mckinney', 'mckinney']]
  return files.flatMap(([f, locationId]) => {
    const s = structured(f) as { prompt: string; results: Array<{ model: string; status: string; text?: string }> }
    return s.results.filter(r => r.status === 'success' && r.text).map(r => ({ assistant: MODELS[r.model] ?? r.model, text: r.text ?? '', locationId, prompt: s.prompt }))
  })
}

function referringDomains(): ReferringDomain[] {
  const p = parseBacklinks(structured('backlinks_overview_subdomains'))
  return isFailure(p) ? [] : p.domains
}

function itemChecks(sec: ReturnType<typeof buildOtherNames>, want: Record<string, unknown>): void {
  check(isOk(sec) && OtherNames.safeParse(sec).success, 'section parses against the OtherNames schema')
  if (!isOk(sec)) return
  const w = want as { brandSearch: string; items: Array<{ id: string }> }
  const issues = shapeIssues(sec, want)
  check(issues.length === 0, `same shape as expected.json${issues.length ? `: ${issues.join('; ')}` : ''}`)
  out(`     items: ${sec.items.length} (spec ${w.items.length}); brandSearch "${sec.brandSearch}" (spec "${w.brandSearch}")`)
  sec.items.forEach(i => out(`     - ${i.kind} | ${i.id} | loc ${i.locationId} | ${j(i.surfaces)} | ${i.address ?? '-'} | ${i.phone ?? '-'} | ${String(i.reviews)} reviews | rankings ${j(i.rankings)} | ai ${j(i.aiNamedBy)} | ${i.ownership}`))
  check(sec.items.every(i => i.ownership === 'unconfirmed' && !i.listedAsClosed === (i.kind !== 'closed-listing')), 'hedge rule: every item is unconfirmed; only closed listings are marked closed')
  check(new Set(sec.items.map(i => i.id)).size === sec.items.length, 'item ids are unique')
  const newLook = sec.items.find(i => i.id === 'new-look-asthetics')
  check(!!newLook && newLook.kind === 'duplicate-profile' && newLook.locationId === 'houston' && newLook.phone === '(713) 783-2000' && newLook.address === '19 Briar Hollow Ln' && newLook.reviews === 36, 'New Look Asthetics: duplicate profile at Houston, (713) 783-2000, 19 Briar Hollow Ln, 36 reviews (equals the Spec)')
  const glowMed = sec.items.find(i => i.id === 'glow-medical-aesthetics')
  check(!!glowMed && glowMed.kind === 'different-business' && j(glowMed.aiNamedBy) === '["Claude","Gemini"]' && glowMed.surfaces.includes('AI'), 'Glow Medical Aesthetics: different business, named by Claude and Gemini (equals the Spec)')
  check(!sec.items.some(i => /glow medspa/i.test(i.name)), 'none of the client\'s own listings is reported as another name')
  for (const e of w.items) {
    const m = sec.items.find(i => i.id === e.id)
    out(`     spec item ${e.id}: ${m ? 'found' : 'NOT found today'}${m ? '' : e.id === 'clear-image-laser-studio' ? ' (the closed Yelp row never surfaced in the saved SERPs; see tool-table.md)' : ''}`)
  }
}

function ruleChecks(ctx: CollectContext, base: Discovery): void {
  out('\n== closed-listing rule (SYNTHETIC rows)')
  const cases: Array<[string, string, string, boolean]> = [
    ['CLEAR IMAGE LASER STUDIO - CLOSED - 7153 Colleyville Blvd, Colleyville', 'Directions (817) 555-0100', 'title says CLOSED', true],
    ['Clear Image Laser Studio', '7153 Colleyville Blvd Ste 102. Permanently closed. Save Call', 'snippet says permanently closed', true],
    ['Clear Image Laser Studio - Closed', '7153 Colleyville Blvd 102, Ste 102', 'title says "- Closed"', true],
    ['Clear Image Laser Studio', '7153 Colleyville Blvd Ste 102. Closed . Opens 9 AM Tue', 'today\'s hours only', false],
    ['Clear Image Laser Studio', '7153 Colleyville Blvd Ste 102. Closed until Thu 5 pm', 'closed until (hours)', false],
    ['CLEAR IMAGE LASER STUDIO - CLOSED', '5203 Heritage Ave, Colleyville', 'closed but a different street', false],
    ['CLEAR IMAGE LASER STUDIO - CLOSED', '7153 Colleyville Blvd Ste 150', 'closed, same street, different suite', false],
  ]
  for (const [title, desc, label, want] of cases) {
    const items = [{ type: 'organic', rank: 2, organicRank: 1, title, domain: 'm.yelp.com', description: desc }, { type: 'organic', rank: 4, organicRank: 3, title: 'Glow MedSpa', domain: 'glowmedspa.com', description: null }]
    const sec = buildOtherNames({ doors: [], serps: [{ locationId: 'colleyville', kind: 'address', keyword: '7153 Colleyville Blvd Ste 102', items }], profiles: [] }, ctx)
    const hit = isOk(sec) ? sec.items.find(i => i.kind === 'closed-listing') : undefined
    check(!!hit === want, `${label}: ${want ? 'reported' : 'not reported'}`)
    if (want && hit) check(hit.id === 'clear-image-laser-studio' && hit.listedAsClosed && hit.surfaces[0] === 'Yelp' && j(hit.rankings) === '[{"search":"7153 Colleyville Blvd Ste 102","surface":"google","theirPosition":1,"yourPosition":3}]' && hit.address === '7153 Colleyville Blvd Ste 102', `  item: Clear Image Laser Studio, Yelp, closed, ranking 1 vs ours 3, address ${String(hit.address)}`)
  }
  check(saysClosed('x', 'Closed • Closed. DFW closes at 5:00 PM') === false && cleanName('CLEAR IMAGE LASER STUDIO - CLOSED') === 'Clear Image Laser Studio', 'hours wording is not closure; names are cleaned and title-cased')
  const live = buildOtherNames(base, ctx)
  check(isOk(live) && !live.items.some(i => i.kind === 'closed-listing'), 'saved Colleyville suite SERPs hold no closed listing at the suite (True Aesthetics Center, CLOSED, is at 5203 Heritage Ave)')
}

function duplicateRules(ctx: CollectContext): void {
  out('\n== duplicate-profile rule (SYNTHETIC rows)')
  const row = (title: string, phone: string | null, address: string): LocalRow => ({ rank: 5, title, address, phone, cid: String(title.length), reviews: 3 })
  const door = (r: LocalRow[]): DoorSerp => ({ locationId: 'colleyville', keyword: 'med spa', rows: r })
  const kinds = (r: LocalRow[]): string => { const s = buildOtherNames({ doors: [door(r)], serps: [], profiles: [] }, ctx); return isOk(s) ? s.items.map(i => `${i.id}:${i.kind}`).join(',') : 'unavailable' }
  check(kinds([row('Skin Co', '+1817-424-4300', '1 Main St, Colleyville')]) === 'skin-co:duplicate-profile', 'same phone, other name -> duplicate-profile')
  check(kinds([row('Skin Co', '+1817-555-0000', '7153 Colleyville Blvd Ste 102, Colleyville, TX')]) === 'skin-co:duplicate-profile', 'same street and same suite -> duplicate-profile')
  check(kinds([row('Skin Co', '+1817-555-0000', '7153 Colleyville Blvd Ste 200, Colleyville, TX')]) === '', 'same building, other suite, other phone -> nothing (same building alone proves nothing)')
  check(kinds([row('Glow Medical Aesthetics', '+1817-555-0000', '9 Oak St, Colleyville')]) === 'glow-medical-aesthetics:different-business', 'similar name, other phone and address -> different-business')
  check(kinds([row('Glow Medspa McKinney', '+1817-934-1200', '8751 Collin McKinney Pkwy Ste 103, McKinney')]) === '', 'the client\'s own other clinic is never reported')
}

function textRules(ctx: CollectContext, base: Discovery): void {
  out('\n== AI names and phone verification')
  const cases: Array<[string, string[]]> = [
    ['- **Glow Medical Aesthetics** – Rated 4.9 stars', ['Glow Medical Aesthetics']], ['compare **Glow** and **Earthbound**', ['Glow']],
    ['2. **Glow Medspa McKinney** — best overall', ['Glow Medspa McKinney']], ['a natural glow and clear skin', ['glow']],
    ['Glow Medical Aesthetics Rated 4.8 by clients', ['Glow Medical Aesthetics']],
    ['* **Glow Medical Aesthetics**\n  * **Location:** Bellaire', ['Glow Medical Aesthetics']],
  ]
  cases.forEach(([t, want]) => check(j(namesInAnswer(t, 'glow')) === j(want), `namesInAnswer(${j(t)}) = ${j(want)}`))
  const none = buildOtherNames({ ...base, profiles: [], doors: base.doors.map(d => ({ ...d, rows: d.rows.filter(r => !/new look/i.test(r.title)) })) }, ctx)
  check(isOk(none) && !none.items.some(i => i.id === 'new-look-asthetics'), 'phone-SERP title with no matching row or profile is not claimed (unverified)')
  const dom = (domain: string) => ({ domain, links: 4, rank: 0, spam: 0, since: 2021 })
  const byDomain = buildOtherNames({ doors: [], serps: [], profiles: [] }, ctx, { referringDomains: [dom('glowmedspa-houston.net'), dom('glowupfinder.com'), dom('glowmedspa.com')] })
  check(isOk(byDomain) && j(byDomain.items.map(i => [i.name, i.surfaces])) === '[["glowmedspa-houston.net",["Backlinks"]]]', 'referring domain that resembles the brand becomes an item (SYNTHETIC); glowupfinder.com and the client\'s own domain do not')
  const pack: SerpSet = { locationId: 'houston', kind: 'city', keyword: 'med spa houston', items: [{ type: 'local_pack', rank: 1, organicRank: null, title: 'Glow Medical Aesthetics', domain: null, description: null }] }
  const inPack = buildOtherNames({ doors: [], serps: [pack], profiles: [] }, ctx)
  check(isOk(inPack) && j(inPack.items.map(i => [i.id, i.mapPackSearches])) === '[["glow-medical-aesthetics",["med spa houston"]]]', 'a similar name in a city map pack is an item with that search in mapPackSearches (SYNTHETIC)')
  const titles = lookupTitles(ctx, base.doors.map(d => ({ ...d, rows: d.rows.filter(r => !/new look/i.test(r.title)) })), base.serps)
  check(titles.length === 1 && titles[0]?.title === 'New Look Asthetics', `profile lookup asks only for the title no door row explains (${titles.map(t => t.title).join(', ')})`)
  const viaProfile = buildOtherNames({ ...base, doors: base.doors.map(d => ({ ...d, rows: d.rows.filter(r => !/new look/i.test(r.title)) })) }, ctx, {})
  check(isOk(viaProfile) && viaProfile.items.some(i => i.id === 'new-look-asthetics' && i.kind === 'duplicate-profile' && i.reviews === 36), 'with the looked-up profile (same phone) the phone-SERP title is confirmed as a duplicate profile')
}

// Bug 2: a bare first name in an AI answer is a mention of the client, not another business.
function bareNameRules(ctx: CollectContext): void {
  out('\n== bare first name is not a lookalike (Juan & Only Plumber)')
  const loc = { ...ctx.locations[0], id: 'austin', label: 'Austin', city: 'Austin', region: 'Texas', profileTitle: 'Juan & Only Plumber' }
  const juan: CollectContext = { ...ctx, company: { name: 'Juan & Only Plumber', domain: 'juanandonlyplumber.com', url: 'https://juanandonlyplumber.com' }, locations: [loc] }
  const names = (texts: string[]): string[] => {
    const sec = buildOtherNames({ doors: [], serps: [], profiles: [] }, juan, { aiAnswers: texts.map(text => ({ assistant: 'Claude', text, locationId: 'austin' })) })
    return isOk(sec) ? sec.items.map(i => i.name) : ['unavailable']
  }
  check(j(namesInAnswer('- **Juan & Only Plumber** and **Rooterman Plumbing** also rate well', 'juan')) === '["Juan & Only Plumber"]', 'namesInAnswer keeps the ampersand name whole')
  check(names(['- **Juan & Only Plumber** and **Rooterman Plumbing** also show strong ratings']).length === 0, 'the client named in bold with an ampersand is not another business')
  check(names(['**Juan** is a plumber in Austin.', 'Ask Juan about it.']).length === 0, 'a bare "Juan" in bold or prose is not a business')
  check(j(names(['Try **Juan Rodriguez Plumbing** in Austin.'])) === '["Juan Rodriguez Plumbing"]', 'a multi-word business that starts with the first word is still found')
}

function liveSession(calls: Array<{ name: string; args: Record<string, unknown> }>, fail: string[] = []): CollectContext['session'] {
  const keywordRows = new Map<string, unknown>()
  for (const f of ['phone_serp_three', 'phone_serp_mckinney', 'brand_serp_three', 'nap_suite_serp_colleyville', 'closed_serp_colleyville']) {
    for (const r of (structured(f) as { results: Array<{ keyword: string }> }).results) keywordRows.set(r.keyword, r)
  }
  const doorFiles: Record<string, string> = { '29.8': 'door_serp_houston_med_spa_v2', '32.9': 'door_serp_colleyville_lhr', '33.1': 'door_serp_mckinney_lhr' }
  const guard = (name: string, h: Parameters<typeof replay>[0][string]) => (a: Record<string, unknown>) => { if (fail.includes(name)) throw new Error(`stubbed ${name} failure`); return h(a) }
  return replay({
    get_local_serp_results: guard('get_local_serp_results', a => ({ text: '', structured: structured(doorFiles[(a.near as { latitude: number }).latitude.toFixed(1)] ?? '') })),
    get_serp_results: guard('get_serp_results', a => ({ text: '', structured: { results: (a.queries as Array<{ keyword: string }>).map(q => keywordRows.get(q.keyword) ?? { keyword: q.keyword, ok: false, error: 'no saved response' }) } })),
    get_business_profile: guard('get_business_profile', () => ({ text: '', structured: structured('profile_new_look_houston') })),
  }, calls)
}

// A provider error on one query of a batch (seen live on newtownpestcontrol.com): only that row is asked again, once, and the answered rows are not bought twice.
async function transientRetry(ctx: CollectContext, inputs: { aiAnswers: AiAnswerInput[]; referringDomains: ReferringDomain[] }): Promise<void> {
  out('\n== a failed row inside a batch is retried alone, once')
  const base = liveSession([])
  const sent: string[][] = []
  const flaky = (always: boolean): CollectContext['session'] => {
    let first = true
    return { ...base, callStructured: async (tool: string, args: Record<string, unknown>) => {
      if (tool !== 'get_serp_results') return base.callStructured(tool, args)
      const q = (args.queries as Array<{ keyword: string }>).map(x => x.keyword)
      sent.push(q)
      const r = await base.callStructured(tool, args)
      const bad = q.find(k => k.includes('Colleyville') || k.includes('Rd')) ?? q[0]
      const rows = (r.structured as { results: Array<{ keyword: string }> }).results.map(x => (x.keyword === bad && (first || always) ? { keyword: x.keyword, ok: false, error: 'Internal SE Server Error' } : x))
      first = false
      return { ...r, structured: { results: rows } }
    } } as CollectContext['session']
  }
  await collectOtherNames({ ...ctx, session: flaky(false) }, inputs)
  const flakyCalls = sent.length
  check(sent.length >= 2 && sent[1].length < sent[0].length, `the second call carries only the failed rows (${sent.map(x => x.length).join(' then ')})`)
  sent.length = 0
  await collectOtherNames({ ...ctx, session: flaky(true) }, inputs)
  check(sent.length === flakyCalls, `a row that fails again is retried once, not in a loop (${sent.length} calls)`)
}

async function collectChecks(ctx: CollectContext, inputs: { aiAnswers: AiAnswerInput[]; referringDomains: ReferringDomain[] }): Promise<void> {
  out('\n== collectOtherNames over a replaying session')
  const calls: Array<{ name: string; args: Record<string, unknown> }> = []
  const sec = await collectOtherNames({ ...ctx, session: liveSession(calls) }, inputs)
  const names = calls.map(c => c.name)
  out(`     calls: ${names.join(', ')} (${calls.length})`)
  check(isOk(sec) && names.filter(n => n === 'get_local_serp_results').length === 3 && names.filter(n => n === 'get_serp_results').length >= 1, '3 door searches and a batched web SERP call (9 queries); rows the replay has no answer for are asked once more')
  const queries = (calls.find(c => c.name === 'get_serp_results')?.args.queries ?? []) as Array<{ keyword: string; device: string; locationName: string }>
  check(queries.length === serpMetas(ctx).length && queries.every(q => q.device === 'desktop' && q.locationName.length > 0), `web SERP queries are desktop with each location's locationName (${queries.map(q => q.keyword).join(' | ')})`)
  check(!names.includes('get_business_profile'), 'no profile lookup when door rows already explain the phone-SERP titles')
  const door = calls.find(c => c.name === 'get_local_serp_results')
  check(door?.args.depth === 20 && !!door.args.near && (door.args.near as { latitude: number }).latitude === ctx.locations[0]?.latitude, 'door search is centred on the profile coordinates')
  if (isOk(sec)) {
    const direct = buildOtherNames(fixtureDiscovery(), ctx, inputs)
    check(isOk(direct) && sec.items.some(i => i.id === 'new-look-asthetics') && sec.items.some(i => i.id === 'glow-medical-aesthetics'), 'the collected section finds New Look Asthetics and Glow Medical Aesthetics')
    out(`     info ${isOk(direct) ? direct.items.length : 0} items from the full fixtures vs ${sec.items.length} from the replayed calls (the replay has no saved suite SERP for the Houston and McKinney addresses)`)
  }
  const dead = await collectOtherNames({ ...ctx, session: liveSession([], ['get_local_serp_results', 'get_serp_results']) }, inputs)
  check(dead.status === 'unavailable' && dead.reason.length > 0, `every search fails -> unavailable (${'reason' in dead ? dead.reason : ''})`)
  const partial = await collectOtherNames({ ...ctx, session: liveSession([], ['get_serp_results']) }, inputs)
  check(isOk(partial) && partial.items.some(i => i.id === 'new-look-asthetics'), 'web SERP fails, door searches work -> still a section with the door finding')
  await transientRetry(ctx, inputs)
  const again: Array<{ name: string; args: Record<string, unknown> }> = []
  const given = await collectOtherNames({ ...ctx, session: liveSession(again) }, { ...inputs, doorSerps: fixtureDiscovery().doors })
  check(isOk(given) && again.every(c => c.name !== 'get_local_serp_results'), 'door SERPs passed in are reused, not fetched again')
}

async function main(): Promise<number> {
  const ctx = await glowContext({ callStructured: () => Promise.reject(new Error('offline')) })
  out(`ctx: ${ctx.locations.map(l => `${l.id} | ${String(l.phone)} | ${String(l.address)}`).join('\n     ')}`)
  const base = fixtureDiscovery()
  const inputs = { aiAnswers: aiAnswers(), referringDomains: referringDomains() }
  out(`\n== buildOtherNames over the saved responses (${base.doors.length} door SERPs, ${base.serps.length} web SERPs, ${inputs.aiAnswers.length} AI answers, ${inputs.referringDomains.length} referring domains)`)
  itemChecks(buildOtherNames(base, ctx, inputs), (expectedAll().otherNames) as Record<string, unknown>)
  const noInputs = buildOtherNames(base, ctx)
  out(`     info without AI answers and referring domains: ${isOk(noInputs) ? noInputs.items.map(i => i.id).join(', ') : 'unavailable'}`)
  ruleChecks(ctx, base)
  duplicateRules(ctx)
  textRules(ctx, base)
  bareNameRules(ctx)
  await collectChecks(ctx, inputs)
  out(fails.length ? `\nFAIL ${fails.length} check(s): ${fails.join('; ')}` : '\nPASS all checks')
  return fails.length ? 1 : 0
}

main().then(code => process.exit(code)).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
