import type { ResolvedLocation, ToolSession } from '../report/collect/context'
import type { Getter } from '../report/collect/website/http'
import { collectTreatments } from '../report/collect/treatments'
import { junkReason } from '../report/collect/termFilter'
import { combineServices } from '../report/run/services'
import { parseRunConfig } from '../report/run/config'
import { planTreatments } from '../report/run/setup'
import type { Located } from '../report/run/setup'
import type { RunSession } from '../report/run/session'

// Usage: npx tsx src/scripts/checkHardening7Terms.ts   (run from backend/)
// Offline. Search terms read from the site and the Google profile: page furniture, the business name, generic category fillers and
// bare generic words never reach the paid stages, no more than 6 derived treatments are searched, and a term the user typed is
// never filtered. Fixtures are small copies of what two live runs derived (a vet in Pontiac MI, a bee remover in Knoxville TN).

let failures = 0
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'} ${what}${note ? `  (${note})` : ''}`) }
async function safe<T>(what: string, fn: () => Promise<T> | T): Promise<T | null> {
  try { return await fn() } catch (e) { check(false, `${what} did not throw`, e instanceof Error ? e.message : String(e)); return null }
}

const NOW = '2026-12-01T00:00:00.000Z'
const VET_NAMES = ['bloomfieldpointeveterinaryhospital', 'Bloomfield Pointe & Animal Clinic East']
const BEE_NAMES = ['bbhoneybeeremoval', "Bee Buster's Honey Bee Removal"]
const VET_SITE = ['animal clinic east', 'fracture repair bone plating', 'cruciate ligament repair', 'boarding services', 'cat services', 'dog services', 'general surgery services', 'grooming', 'our story', 'bloomfield pointe', 'meet our team', 'fishy business', 'femoral head ostectomy fho']
const VET_PROFILE = ['Animal hospital', 'Dog day care center', 'Pet boarding', 'Pet groomer']

async function rules(): Promise<void> {
  out('\nA: which terms are junk')
  const why = async (t: string, names: string[] = [], maxWords?: number): Promise<string | null> => {
    try { return junkReason(t, { names, ...(maxWords ? { maxWords } : {}) }) } catch (e) { return `threw: ${e instanceof Error ? e.message : String(e)}` }
  }
  const dropped: Array<[string, string[], number?]> = [
    ['story', []], ['our story', []], ['meet our team', []], ['about us', []], ['faq', []], ['blog', []], ['gallery', []], ['privacy policy', []], ['testimonials', []],
    ['cat', []], ['dog', []], ['cat services', []], ['dog services', []], ['pet', []], ['home', []], ['spa', []],
    ['service establishment', []], ['Service establishment', []], ['fishy business', []], ['business', []], ['company', []], ['local business', []], ['organization', []],
    ['bloomfield pointe', VET_NAMES], ['animal clinic east', VET_NAMES], ['bloomfield pointe veterinary hospital', VET_NAMES], ['bloomfield', VET_NAMES], ['pointe', VET_NAMES],
    ['bee busters', BEE_NAMES], ["bee buster's honey bee removal", BEE_NAMES],
    ['femoral head ostectomy fho', [], 3], ['fracture repair bone plating', [], 3],
  ]
  for (const [t, names, max] of dropped) check(await why(t, names, max) !== null, `dropped: "${t}"`, String(await why(t, names, max)))
  const kept: Array<[string, string[], number?]> = [
    ['boarding', VET_NAMES, 3], ['grooming', VET_NAMES, 3], ['dentistry', VET_NAMES, 3], ['laser hair removal', [], 3], ['general surgery', VET_NAMES, 3], ['cruciate ligament repair', VET_NAMES, 3],
    ['home inspection', [], 3], ['contact lenses', [], 3], ['team building', [], 3], ['honey bee removal', BEE_NAMES, 3], ['veterinarian', VET_NAMES], ['animal hospital', VET_NAMES],
    ['dog day care center', VET_NAMES], ['pest control', BEE_NAMES], ['pet boarding', VET_NAMES], ['moving company', []], ['bee removal', BEE_NAMES, 3],
  ]
  for (const [t, names, max] of kept) check(await why(t, names, max) === null, `kept: "${t}"`, String(await why(t, names, max)))
}

async function combined(): Promise<void> {
  out('\nB: the term lists the two live runs would now get')
  const vet = await safe('combineServices vet', () => combineServices(VET_SITE, VET_PROFILE, VET_NAMES))
  check(JSON.stringify(vet) === JSON.stringify(['cruciate ligament repair', 'boarding services', 'general surgery services', 'grooming', 'Animal hospital', 'Dog day care center', 'Pet boarding', 'Pet groomer']), 'Bloomfield list is the real services only', JSON.stringify(vet))
  const bee = await safe('combineServices bee', () => combineServices([], ['Service establishment'], BEE_NAMES))
  check(JSON.stringify(bee) === '[]', 'bbhoneybee list: "Service establishment" is gone', JSON.stringify(bee))
  const real = await safe('combineServices real', () => combineServices(['laser hair removal', 'botox', 'dentistry'], ['Skin care clinic'], ['Glow Med Spa']))
  check(JSON.stringify(real) === JSON.stringify(['laser hair removal', 'botox', 'dentistry', 'Skin care clinic']), 'real services pass untouched', JSON.stringify(real))
}

const loc = (): ResolvedLocation => ({
  id: 'pontiac', label: 'Pontiac', city: 'Pontiac', region: 'Michigan', address: null, phone: null, profileUrl: null,
  latitude: 42.6, longitude: -83.2, cid: 'cid-1', profileTitle: 'Bloomfield Pointe & Animal Clinic East', serpLocationName: 'Pontiac,Michigan,United States',
})
function recorder(): { session: ToolSession; sent: string[] } {
  const sent: string[] = []
  const session: ToolSession = { async callStructured(_n, args) { sent.push(...(args.keywords as string[])); return { text: '', structured: { keywords: (args.keywords as string[]).map(k => ({ keyword: k, search_volume: 100 })) } } } }
  return { session, sent }
}
const TEN = ['alpha repair', 'bravo repair', 'charlie repair', 'delta repair', 'echo repair', 'foxtrot repair', 'golf repair', 'hotel repair', 'india repair', 'juliet repair']

async function caps(): Promise<void> {
  out('\nC: at most 6 derived treatments reach the paid stages')
  const a = recorder()
  const capped = await safe('collectTreatments capped', () => collectTreatments({ locations: [loc()], session: a.session, now: () => NOW }, { services: TEN, categories: ['Veterinarian'], maxTreatments: 6 }))
  check(a.sent.length === 6 && a.sent[0] === 'veterinarian pontiac' && a.sent[5] === 'echo repair pontiac', 'six phrases: the primary category, then the first five services in order', a.sent.join(' | '))
  check(!!capped && capped.pairs.length === 6, 'six pairs', String(capped?.pairs.length))
  const b = recorder()
  await safe('collectTreatments uncapped', () => collectTreatments({ locations: [loc()], session: b.session, now: () => NOW }, { services: TEN, categories: ['Veterinarian'] }))
  check(b.sent.length === 11, 'without a cap every candidate is measured, as before', String(b.sent.length))
  const c = recorder()
  const none = await safe('generic primary category', () => collectTreatments({ locations: [loc()], session: c.session, now: () => NOW }, { services: [], categories: ['Service establishment'] }))
  check(c.sent.length === 0 && !!none && none.treatments.length === 0, 'a generic Google category is never a head term', c.sent.join(' | '))
  const e = recorder()
  await safe('short primary category', () => collectTreatments({ locations: [loc()], session: e.session, now: () => NOW }, { services: [], categories: ['Spa'] }))
  check(e.sent.join() === 'spa pontiac', 'a short real trade ("Spa") stays a head term', e.sent.join(' | '))
  const d = recorder()
  await safe('vet end to end', () => collectTreatments({ locations: [loc()], session: d.session, now: () => NOW }, { services: combineServices(VET_SITE, VET_PROFILE, VET_NAMES), categories: ['Veterinarian'], maxTreatments: 6 }))
  check(d.sent.join('|') === 'veterinarian pontiac|cruciate ligament repair pontiac|boarding pontiac|general surgery pontiac|grooming pontiac|animal hospital pontiac', 'Bloomfield: the six phrases sent for volume', d.sent.join(' | '))
}

const unreachable: Getter = async () => { throw new Error('offline') }
function located(): Located {
  const profiles = new Map([['cid-1', { categories: ['Veterinarian', 'Animal hospital'], title: 'Bloomfield Pointe & Animal Clinic East' }]])
  return { config: parseRunConfig({ company: { name: 'bloomfieldpointeveterinaryhospital', url: 'https://a.test' }, locations: [{ city: 'Pontiac' }] }), forCity: [loc()], resolved: [loc()], resolution: { items: [], resolved: [loc()], profiles, warnings: [] } } as unknown as Located
}

async function typed(): Promise<void> {
  out('\nD: what the user typed is never filtered or capped')
  const words = ['cat', 'story', 'bloomfield pointe', 'meet our team', 'fishy business', 'grooming', 'boarding', 'dentistry', 'femoral head ostectomy fho']
  const a = recorder()
  const cfg = parseRunConfig({ company: { name: 'bloomfieldpointeveterinaryhospital', url: 'https://a.test' }, locations: [{ city: 'Pontiac' }], services: words })
  const run = await safe('planTreatments typed', () => planTreatments(cfg, a.session as unknown as RunSession, located(), unreachable))
  check(!!run && !run.derived && run.services.join() === words.join(), 'the typed list is used as typed', run?.services.join(', '))
  check(a.sent.length === 10 && a.sent.includes('cat pontiac') && a.sent.includes('story pontiac') && a.sent.includes('bloomfield pointe pontiac'), 'every typed term is measured, none capped', `${a.sent.length} phrases`)
  const b = recorder()
  const cfg2 = parseRunConfig({ company: { name: 'bloomfieldpointeveterinaryhospital', url: 'https://a.test' }, locations: [{ city: 'Pontiac' }] })
  const saved = await safe('planTreatments saved', () => planTreatments(cfg2, b.session as unknown as RunSession, located(), unreachable, TEN))
  check(!!saved && b.sent.length === 6, 'a derived list (saved by the first attempt of a run) is capped at 6', `${b.sent.length} phrases`)
  const c = recorder()
  const derived = await safe('planTreatments derived', () => planTreatments(cfg2, c.session as unknown as RunSession, located(), unreachable))
  check(!!derived && c.sent.length <= 6 && c.sent.every(k => !/story|meet our|fishy|bloomfield/.test(k)), 'a derived list is at most 6 and carries no junk', c.sent.join(' | '))
}

async function main(): Promise<number> {
  await rules()
  await combined()
  await caps()
  await typed()
  out(failures ? `\nFAIL ${failures} check(s)` : '\nPASS')
  return failures ? 1 : 0
}

main().then(c => process.exit(c)).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
