import type { ToolSession } from '../report/collect/context'
import type { Getter } from '../report/collect/website/http'
import { collectTreatments, normalizeService } from '../report/collect/treatments'
import { nearbyTownTest } from '../report/collect/tradeWords'
import { collectVolumes } from '../report/collect/volumes'
import { combineServices, deriveServices, serviceNamesFromUrls } from '../report/run/services'
import { parseRunConfig } from '../report/run/config'
import { planTreatments } from '../report/run/setup'
import type { Located } from '../report/run/setup'
import type { RunSession } from '../report/run/session'
import type { CollectContext, ResolvedLocation } from '../report/collect/context'

// Usage: npx tsx src/scripts/checkHardening3Plan.ts   (run from backend/)
// Offline. Search-plan hardening: a bad URL escape never blanks the plan, an empty service list is not "given",
// over-long phrases never reach the volumes tool, and volumes already measured are not bought twice.

let failures = 0
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'} ${what}${note ? `  (${note})` : ''}`) }

const NOW = '2026-11-16T00:00:00.000Z'
const loc = (id: string, city: string): ResolvedLocation => ({
  id, label: city, city, region: 'Texas', address: null, phone: null, profileUrl: null,
  latitude: 30, longitude: -95, cid: `cid-${id}`, profileTitle: 'Glow', serpLocationName: `${city},Texas,United States`,
})
const LOCS = [loc('houston', 'Houston'), loc('dallas', 'Dallas')]

function badEscapes(): void {
  out('\nF9: a bad URL escape never blanks the plan')
  const urls = ['not a url', 'https://a.test/services/50%-off-laser/', 'https://a.test/caf%E9/', 'https://a.test/services/botox/', 'https://a.test/services/caf%C3%A9-facial/']
  let names: string[] = []
  let threw = ''
  try { names = serviceNamesFromUrls(urls, []) } catch (e) { threw = e instanceof Error ? e.message : String(e) }
  check(threw === '', 'serviceNamesFromUrls does not throw on a bad escape', threw)
  check(names.includes('botox'), 'the readable pages are still found', names.join(', '))
  check(names.some(n => n.includes('café') || n.includes('cafe')), 'a valid escape is decoded', names.join(', '))
}

// discover() refuses a host that does not resolve to a public address, so these reads end in a warning and the profile categories stay.
const unreachable: Getter = async () => { throw new Error('socket exploded') }

async function derived(): Promise<void> {
  const none = await deriveServices('https://a.test', [['Med spa', 'Laser hair removal']], ['Houston'], unreachable)
  check(none.services.includes('Laser hair removal') && none.warnings.length > 0, 'a failing site read is a warning and the profile categories remain', none.warnings.length ? 'warned' : 'no warning')
}

function located(): Located {
  const profiles = new Map(LOCS.map(l => [l.cid, { categories: ['Med spa', 'Botox'] }]))
  return { config: parseRunConfig({ company: { name: 'Glow', url: 'https://a.test' }, locations: [{ city: 'Houston' }] }), forCity: LOCS, resolved: LOCS, resolution: { items: [], resolved: LOCS, profiles, warnings: [] } } as unknown as Located
}
const session = (): { session: RunSession; metrics: string[][] } => {
  const metrics: string[][] = []
  const s = { now: () => NOW, callStructured: async (name: string, args: Record<string, unknown>) => {
    if (name === 'get_keyword_metrics') {
      metrics.push(args.keywords as string[])
      if ((args.keywords as string[]).some(k => k.length > 80)) throw new Error('keyword longer than 80 characters')
    }
    return { text: '', structured: { keywords: (args.keywords as string[]).map(k => ({ keyword: k, search_volume: 100 })) } }
  } }
  return { session: s as unknown as RunSession, metrics }
}

async function emptyServices(): Promise<void> {
  out('\nF10: an empty service list is not a given list')
  const cfg = parseRunConfig({ company: { name: 'Glow', url: 'https://a.test' }, locations: [{ city: 'Houston' }], services: [] })
  const a = await planTreatments(cfg, session().session, located(), unreachable)
  check(a.derived && a.services.includes('Botox'), 'services: [] still derives the list from the site', a.services.join(', '))
  const cfg2 = parseRunConfig({ company: { name: 'Glow', url: 'https://a.test' }, locations: [{ city: 'Houston' }] })
  const b = await planTreatments(cfg2, session().session, located(), unreachable, [])
  check(b.derived && b.services.includes('Botox'), 'a saved empty list is derived again on resume', b.services.join(', '))
  const c = await planTreatments(cfg2, session().session, located(), unreachable, ['laser hair removal'])
  check(!c.derived && c.services.join() === 'laser hair removal', 'a saved non-empty list is reused', c.services.join(', '))
}

async function longPhrases(): Promise<void> {
  out('\nF11: over-long phrases stay out of the volumes call')
  const { session: s, metrics } = session()
  const long = 'word '.repeat(4).trim().replace(/word/g, 'extraordinarilylongtreatmentword')
  const ctx = { locations: LOCS, session: s as unknown as ToolSession, now: () => NOW }
  const plan = await collectTreatments(ctx, { services: ['botox', long], categories: ['Med spa'] })
  check(metrics.flat().every(q => q.length <= 80), 'no phrase sent to the tool is over 80 characters', `${Math.max(...metrics.flat().map(q => q.length))} max`)
  check(plan.volumeChecked && plan.treatments.some(t => t.keyword === 'botox'), 'the plan is still measured')
  check(normalizeService(long) === null, 'a service name over 60 characters is not a candidate')
  const bigCity = [loc('town', 'Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliogogogoch')]
  const before = metrics.length
  const wide = await collectTreatments({ ...ctx, locations: bigCity }, { services: ['extraordinarily long treatment name', 'botox'], categories: ['Med spa'] })
  const sent = metrics.slice(before).flat()
  check(sent.length > 0 && sent.every(q => q.length <= 80), 'a long city name keeps the phrase out of the batch instead of failing it', sent.join(' | '))
  check(wide.volumeChecked && wide.pairs.length > 0, 'the batch still measures the short phrases', `checked ${wide.volumeChecked}`)
}

async function knownVolumes(): Promise<void> {
  out('\nF11: volumes already measured are not bought twice')
  const { session: s, metrics } = session()
  const ctx = { company: { name: 'Glow', domain: 'a.test', url: 'https://a.test' }, locations: LOCS, treatments: [], session: s, now: () => NOW } as unknown as CollectContext
  const queries = [{ locationId: 'houston', query: 'botox houston' }, { locationId: 'dallas', query: 'botox dallas' }]
  const known = [{ query: 'botox houston', volume: 40 }, { query: 'botox dallas', volume: null }]
  const r = await collectVolumes(ctx, { queries, known })
  check(metrics.length === 0, 'every phrase known: no call is made', `${metrics.length} calls`)
  check(r.status === 'ok' && r.rows.find(x => x.query === 'botox houston')?.volume === 40 && r.rows.find(x => x.query === 'botox dallas')?.volume === null, 'the rows come from the plan volumes')
  const fresh = await collectVolumes(ctx, { queries: [...queries, { locationId: 'dallas', query: 'botox dallas tx' }], known })
  check(metrics.length === 1 && metrics[0].join() === 'botox dallas tx', 'only the phrases not known are asked', JSON.stringify(metrics))
  check(fresh.status === 'ok' && fresh.rows.find(x => x.query === 'botox houston')?.volume === 40, 'known and fresh volumes are merged')
  const failing = { ...ctx, session: { callStructured: async () => { throw new Error('provider down') } } } as unknown as CollectContext
  const kept = await collectVolumes(failing, { queries, known })
  check(kept.status === 'ok', 'a failing tool does not matter when every number is in hand')
}

// A production site (thelaserloungechandler.com) uses page files; "services.html" became the search "services html chandler".
function pageFiles(): void {
  out('\nPage files: an extension is never part of a service name')
  const urls = ['https://a.test/index.html', 'https://a.test/services.html', 'https://a.test/contact.html', 'https://a.test/tribella.html',
    'https://a.test/neck-tightening.html', 'https://a.test/arm-tightening.htm', 'https://a.test/laser-hair-removal.php', 'https://a.test/about-us.html']
  const names = serviceNamesFromUrls(urls, ['Chandler'])
  check(!names.some(n => /html|htm|php/.test(n)), 'no name carries an extension', names.join(', '))
  check(['neck tightening', 'arm tightening', 'laser hair removal', 'tribella'].every(n => names.includes(n)), 'the real pages are found by their names', names.join(', '))
  const shown = combineServices(names, [], [])
  check(!shown.some(n => /^(services|contact|index|about us)$/.test(n)) && !names.some(n => /^(contact|index|about us)$/.test(n)), 'services, contact, index and about pages are navigation', shown.join(', '))
  const kept = combineServices(['services html', 'contact html', 'neck tightening'], [], [])
  check(kept.join('|') === 'neck tightening', 'a stray "html" term is dropped even if it reaches the filter', kept.join(', '))
}

// The same site listed Gilbert, Mesa, Tempe and Ahwatukee as services: they are the towns it serves.
function neighbouringTowns(): void {
  out('\nNeighbouring towns are not services')
  const chandler = { latitude: 33.3281636, longitude: -111.8755097 }
  const near = nearbyTownTest([chandler], ['Chandler'])
  check(near('gilbert med spa') && near('mesa med spa') && near('tempe med spa') && near('Scottsdale Laser'), 'a term holding a town within 40 km is a town page')
  check(!near('laser hair removal') && !near('med spa') && !near('microneedling') && !near('chandler laser hair removal'), 'services, and the client own city, are kept')
  check(!near('brazilian wax') && !near('swedish massage') && !near('boston terrier grooming') && !near('french manicure'), 'a word that is a far-away place never matches')
  check(!nearbyTownTest([], ['Chandler'])('gilbert med spa'), 'with no known location nothing is dropped')
  const kept = combineServices(['laser hair removal', 'gilbert med spa', 'mesa med spa', 'neck tightening', 'tempe med spa'], ['Facial spa'], [], near)
  check(kept.join('|') === 'laser hair removal|neck tightening|Facial spa', 'combineServices drops the town pages and keeps the rest in order', kept.join('|'))
  check(combineServices(['gilbert med spa'], [], []).join('|') === 'gilbert med spa', 'without the test (a typed list, a run with no coordinates) nothing changes')
}

async function main(): Promise<number> {
  badEscapes()
  neighbouringTowns()
  pageFiles()
  await derived()
  await emptyServices()
  await longPhrases()
  await knownVolumes()
  out(failures ? `\nFAIL ${failures} check(s)` : '\nPASS')
  return failures ? 1 : 0
}

main().then(c => process.exit(c)).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
