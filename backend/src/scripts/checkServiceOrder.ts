import type { ResolvedLocation, ToolSession } from '../report/collect/context'
import type { Getter } from '../report/collect/website/http'
import { collectTreatments } from '../report/collect/treatments'
import { junkReason } from '../report/collect/termFilter'
import { combineServices, deriveServices, serviceNamesFromUrls } from '../report/run/services'

// Usage: ../node_modules/.bin/ts-node --transpile-only src/scripts/checkServiceOrder.ts </dev/null   (run from backend/)
// Offline. The service list a run searches starts with the primary Google category, then the site's own service names, then the
// profile's extra categories. A listed category is kept by the rules that drop page names, and a primary category still gets searched
// when every site phrase is unusable.

let failures = 0
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'} ${what}${note ? `  (${note})` : ''}`) }

const unreachable: Getter = async () => { throw new Error('offline') }
const loc = (): ResolvedLocation => ({
  id: 'pontiac', label: 'Pontiac', city: 'Pontiac', region: 'Michigan', address: null, phone: null, profileUrl: null,
  latitude: 42.6, longitude: -83.2, cid: 'cid-1', profileTitle: 'Glow Med Spa', serpLocationName: 'Pontiac,Michigan,United States',
})
function recorder(): { session: ToolSession; sent: string[] } {
  const sent: string[] = []
  const session: ToolSession = { async callStructured(_n, args) { sent.push(...(args.keywords as string[])); return { text: '', structured: { keywords: (args.keywords as string[]).map(k => ({ keyword: k, search_volume: 100 })) } } } }
  return { session, sent }
}
const NOW = '2026-12-01T00:00:00.000Z'

async function order(): Promise<void> {
  out('\nA: combineServices puts site names first, then profile extras')
  const site = ['laser hair removal', 'botox']
  const extras = ['Hair transplantation clinic', 'Medical spa']
  const both = combineServices(site, extras, ['Glow Med Spa'])
  check(both.join('|') === 'laser hair removal|botox|Hair transplantation clinic|Medical spa', 'site names come before profile extras, each in order', both.join('|'))
  check(combineServices([], extras, ['Glow Med Spa']).join('|') === 'Hair transplantation clinic|Medical spa', 'with no site names the extras stand alone, in order')
  const derived = await deriveServices('https://a.test', [['Plastic surgeon', 'Hair transplantation clinic', 'Medical spa']], ['Pontiac'], unreachable, ['Glow Med Spa'])
  check(derived.services.join('|') === 'Hair transplantation clinic|Medical spa', 'deriveServices never repeats the primary category as an extra', derived.services.join('|'))
  check(derived.warnings.length >= 1, 'an unreadable site is a warning, the extras still make the list', String(derived.warnings.length))
}

function listedKept(): void {
  out('\nB: junkReason keeps listed profile categories')
  for (const t of ['plastic surgeon', 'medical spa', 'weight loss service', 'hair transplantation clinic', 'spa']) {
    const why = junkReason(t, { listed: true })
    check(why === null, `kept as a listed category: "${t}"`, String(why))
  }
  const dropped = junkReason('Service establishment', { listed: true })
  check(dropped !== null, 'Google catch-all "Service establishment" is still dropped', String(dropped))
}

function slugs(): void {
  out('\nC: site slugs judged by the existing rules (report only, no forced result)')
  const urls = ['https://a.test/labiaplasty-recovery/', 'https://a.test/rhinoplasty-profile/', 'https://a.test/breast-augmentation-journey/']
  const names = serviceNamesFromUrls(urls, ['Pontiac'], ['Plastic surgeon'])
  for (const u of urls) {
    const slug = new URL(u).pathname.split('/').filter(Boolean)[0].replace(/-/g, ' ')
    const read = names.includes(slug) ? 'read from the site' : 'not read from the site'
    const why = junkReason(slug, { names: ['Glow Med Spa'], maxWords: 3 })
    out(`info "${slug}": ${read}; junkReason with the business name and maxWords 3: ${why ?? 'kept'}`)
  }
}

async function searchOrder(): Promise<void> {
  out('\nD: the phrases searched start with the primary category')
  const siteNames = serviceNamesFromUrls(['https://a.test/services/botox/', 'https://a.test/services/laser-hair-removal/'], ['Pontiac'], ['Plastic surgeon'])
  const services = combineServices(siteNames, ['Hair transplantation clinic', 'Medical spa'], ['Glow Med Spa'])
  const a = recorder()
  await collectTreatments({ locations: [loc()], session: a.session, now: () => NOW }, { services, categories: ['Plastic surgeon'], maxTreatments: 6 })
  const want = 'plastic surgeon pontiac|botox pontiac|laser hair removal pontiac|hair transplantation clinic pontiac|med spa pontiac'
  check(a.sent.join('|') === want, 'primary, then site names, then extras, in that order', a.sent.join('|'))
  const b = recorder()
  const allJunk = combineServices(['story', 'our story', 'cat'], ['Hair transplantation clinic'], ['Glow Med Spa'])
  await collectTreatments({ locations: [loc()], session: b.session, now: () => NOW }, { services: allJunk, categories: ['Plastic surgeon'], maxTreatments: 6 })
  check(b.sent[0] === 'plastic surgeon pontiac', 'every site phrase unusable: the primary category is still searched first', b.sent.join('|'))
  const c = recorder()
  await collectTreatments({ locations: [loc()], session: c.session, now: () => NOW }, { services: [], categories: ['Plastic surgeon'] })
  check(c.sent.join('|') === 'plastic surgeon pontiac', 'no site names and no extras: the primary category alone is searched', c.sent.join('|'))
  const d = recorder()
  await collectTreatments({ locations: [loc()], session: d.session, now: () => NOW }, { services: ['botox'], categories: ['Service establishment'] })
  check(d.sent.join('|') === 'botox pontiac', 'a generic primary category is not searched; the site names still are', d.sent.join('|'))
}

async function main(): Promise<number> {
  await order()
  listedKept()
  slugs()
  await searchOrder()
  out(failures ? `\nFAIL ${failures} check(s)` : '\nPASS')
  return failures ? 1 : 0
}

main().then(c => process.exit(c)).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
