import type { ResolvedLocation, ToolSession } from '../report/collect/context'
import { collectTreatments } from '../report/collect/treatments'
import { junkReason, stripPageSuffix } from '../report/collect/termFilter'
import { combineServices } from '../report/run/services'

// Usage: ../node_modules/.bin/ts-node --transpile-only src/scripts/checkJunkTerms.ts </dev/null   (run from backend/)
// Offline. Generic page words ("offer") are not services, a page-name suffix ("results", "gallery") is cut from a service name,
// and the admin's own override list is searched as typed, with no filter applied.

let failures = 0
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'} ${what}${note ? `  (${note})` : ''}`) }

const NAMES = ['Glow Med Spa']
const site = (terms: string[]): string => combineServices(terms, [], NAMES).join('|')
const loc = (): ResolvedLocation => ({
  id: 'houston', label: 'Houston', city: 'Houston', region: 'Texas', address: null, phone: null, profileUrl: null,
  latitude: 29.7, longitude: -95.4, cid: 'cid-2', profileTitle: 'Glow Med Spa', serpLocationName: 'Houston,Texas,United States',
})
function recorder(): { session: ToolSession; sent: string[] } {
  const sent: string[] = []
  const session: ToolSession = { async callStructured(_n, args) { sent.push(...(args.keywords as string[])); return { text: '', structured: { keywords: [] } } } }
  return { session, sent }
}
const NOW = '2026-12-03T00:00:00.000Z'

function generic(): void {
  out('\nA: generic page words are not services')
  check(junkReason('offer') !== null, '"offer" is dropped by junkReason', String(junkReason('offer')))
  check(junkReason('offers') !== null, '"offers" is dropped by junkReason', String(junkReason('offers')))
  check(junkReason('Special Offers') !== null, '"Special Offers" (only generic words) is dropped')
  check(site(['offer', 'offers']) === '', 'a site page named "offer" or "offers" gives no service', site(['offer', 'offers']))
  check(junkReason('labiaplasty recovery') === null, '"labiaplasty recovery" is not generic', String(junkReason('labiaplasty recovery')))
}

function suffixes(): void {
  out('\nB: a trailing page-name suffix is cut')
  check(site(['breast augmentation results']) === 'breast augmentation', '"breast augmentation results" becomes "breast augmentation"', site(['breast augmentation results']))
  check(site(['rhinoplasty profile']) === 'rhinoplasty', '"rhinoplasty profile" becomes "rhinoplasty"', site(['rhinoplasty profile']))
  check(site(['laser hair removal gallery']) === 'laser hair removal', '"laser hair removal gallery" becomes "laser hair removal"', site(['laser hair removal gallery']))
  check(site(['breast augmentation before & after photos']) === 'breast augmentation', 'two suffixes in a row are both cut', site(['breast augmentation before & after photos']))
  check(site(['labiaplasty recovery']) === 'labiaplasty recovery', '"labiaplasty recovery" is kept as it is', site(['labiaplasty recovery']))
  check(site(['breast augmentation cost']) === 'breast augmentation cost', '"cost" is a real search and is kept', site(['breast augmentation cost']))
  check(site(['facelift']) === 'facelift', '"facelift" is kept')
  check(stripPageSuffix('facelift') === 'facelift', 'a term with no suffix comes back as given')
  check(site(['results']) === '', '"results" alone is dropped', site(['results']))
  check(site(['before and after']) === '', '"before and after" alone is dropped', site(['before and after']))
  check(site(['photos']) === '', '"photos" alone is dropped', site(['photos']))
}

function duplicates(): void {
  out('\nC: duplicates collapse after the suffix is cut')
  check(site(['rhinoplasty', 'rhinoplasty profile']) === 'rhinoplasty', '"rhinoplasty" and "rhinoplasty profile" give one "rhinoplasty"', site(['rhinoplasty', 'rhinoplasty profile']))
  check(site(['rhinoplasty profile', 'facelift', 'rhinoplasty']) === 'rhinoplasty|facelift', 'the first name keeps its place and order is kept', site(['rhinoplasty profile', 'facelift', 'rhinoplasty']))
}

async function overrides(): Promise<void> {
  out('\nD: the admin override list is searched as typed')
  const r = recorder()
  const plan = await collectTreatments({ locations: [loc()], session: r.session, now: () => NOW }, { services: [], categories: [], override: ['offer', 'hair transplant results', 'results'] })
  const keywords = plan.treatments.map(t => t.keyword).join('|')
  check(keywords === 'offer|hair transplant results|results', 'every override term is kept, including generic and suffix words', keywords)
  check(plan.pairs.length === 3 && r.sent.length === 0, 'one pair per term, and no volume lookup is made for an override', `${plan.pairs.length} pairs, ${r.sent.length} lookups`)
}

async function main(): Promise<number> {
  generic()
  suffixes()
  duplicates()
  await overrides()
  out(failures ? `\nFAIL ${failures} check(s)` : '\nPASS')
  return failures ? 1 : 0
}

main().then(c => process.exit(c)).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
