import type { CollectContext, ResolvedLocation, Treatment } from '../report/collect/context'
import { findLookalike, type ReferringDomain } from '../report/collect/backlinks'
import { judgeAnswer, looksLikeClient } from '../report/collect/aiCheck'
import { isListingSite } from '../report/collect/directories'
import { buildOtherNames, type Discovery, type DoorSerp, type LocalRow } from '../report/collect/otherNames'
import { buildVocab, stemWord, vocabOf } from '../report/collect/tradeWords'
import { findLocationPages, locationTerms } from '../report/collect/website/locationPages'
import type { PageFacts } from '../report/collect/website/types'
import { isOk } from '../report/types'
import { placeTokens } from '../report/collect/backlinks'

// Usage: npx tsx src/scripts/checkHardening10Sector.ts   (run from backend/)
// Offline. The name, directory and location-page rules read the business's own data, not a list of spa words: a vet, a pest
// control company and a plumber get the same rules as a med spa. Fixtures are inline; nothing is read from the live runs.

let failures = 0
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'} ${what}${note ? `  (${note})` : ''}`) }

const NOW = '2026-12-01T00:00:00.000Z'
const stub = { callStructured: async (): Promise<never> => { throw new Error('offline') } }
const loc = (id: string, city: string, region: string, at: [number, number], title: string, categories: string[]): ResolvedLocation => ({
  id, label: city, city, region, address: null, phone: null, profileUrl: null, latitude: at[0], longitude: at[1], cid: `cid-${id}`,
  profileTitle: title, categories, serpLocationName: `${city},${region},United States`,
})
const treat = (...keywords: string[]): Treatment[] => keywords.map(keyword => ({ key: keyword.replace(/\W+/g, '-'), keyword, perDoor: true, perCity: true }))
const ctxOf = (name: string, domain: string, locations: ResolvedLocation[], treatments: Treatment[]): CollectContext =>
  ({ company: { name, domain, url: `https://${domain}` }, locations, treatments, session: stub, now: () => NOW })
const row = (title: string, cid: string | null = null): LocalRow => ({ rank: 5, title, address: null, phone: null, cid, reviews: 20 })
const door = (locationId: string, keyword: string, titles: string[]): DoorSerp => ({ locationId, keyword, rows: titles.map(t => row(t)) })
const namesOf = (d: Discovery, ctx: CollectContext, ai: Array<{ assistant: string; text: string }> = []): string[] => {
  const sec = buildOtherNames(d, ctx, { aiAnswers: ai })
  return isOk(sec) ? sec.items.map(i => i.name) : ['unavailable']
}

const BLOOMFIELD_SIX = ['Bloomfield Animal Hospital', 'Bloomfield Hills', 'Bloomfield Hills Surgical Center', 'Bloomfield Open Hunt', 'Bloomfield Pointe', 'Bloomfield Surgical Associates']
const VET_CATEGORIES = ['Veterinarian', 'Animal hospital', 'Dog day care center', 'Pet boarding', 'Pet groomer']
const vetCtx = (): CollectContext => ctxOf('Bloomfield Pointe & Animal Clinic East', 'bloomfieldpointeveterinaryhospital.com',
  [loc('pontiac', 'Pontiac', 'Michigan', [42.6389, -83.291], 'Bloomfield Pointe Veterinary Hospital', VET_CATEGORIES)],
  treat('veterinarian', 'animal hospital', 'boarding', 'general surgery', 'grooming'))

function listing(): void {
  out('\n1. Listing sites')
  const yes: Array<[string, string | null, string]> = [
    ['health.usnews.com', 'General Surgeons near Keego Harbor, MI', 'a news and ranking site, by its domain'],
    ['contractorsranked.com', null, 'a ranking site, by the name of its domain'],
    ['www.yelp.com', null, 'Yelp'], ['reviews.birdeye.com', null, 'a subdomain of a review platform'],
    ['petguide.example', 'Top 10 Vets in Pontiac, MI', 'a numbered roundup title'],
    ['petguide.example', 'Best Veterinarians in Pontiac | Pet Guide', 'a "Best ... in <place>" title'],
    ['petguide.example', '10 Best Dog Boarding Kennels Near Me', 'a numbered title ending near me'],
    ['petguide.example', 'Vets near me', 'a near me title'],
    ['petguide.example', 'Pontiac vet directory', 'a directory title'],
    ['petguide.example', 'Reviews of the best plumbers', 'a reviews title'],
    ['htownbest.com', '8 Houston Med Spas That Gave Us the Glow-Up', 'a number-first roundup article (the old rule caught it)'],
    ['petguide.example', '7 Places to Board Your Dog in Pontiac', 'a number-first roundup with listicle wording'],
    ['healthgrades.com', null, 'a spa-era directory that was on the old list'], ['realself.com', null, 'RealSelf, on the old list'],
  ]
  for (const [d, t, why] of yes) check(isListingSite(d, t), `${d}${t ? ` "${t}"` : ''} is a listing site`, why)
  const no: Array<[string, string | null, string]> = [
    ['24hourplumbing.example', '24 Hour Plumbing', 'a plumber whose name starts with a number'],
    ['sevenseasspa.example', '7 Seas Spa | Massage in Dallas', 'a spa whose name starts with a number'],
    ['bestplumbingco.com', 'Best Plumbing Co - Pontiac plumber', 'a plumber whose name holds "Best"'],
    ['bestplumbingco.com', 'Best Plumbing Co', 'the same, name only'],
    ['topnotchroofing.com', 'Top Notch Roofing | Roof repair in Dallas, TX', 'a roofer whose name holds "Top", with "in <place>" after the bar'],
    ['acmeplumbing.com', 'Acme Plumbing - Drain cleaning in Austin', 'a plumber, with "in <place>" in the tagline'],
    ['bloomfieldpointeveterinaryhospital.com', 'Bloomfield Pointe Veterinary Hospital', 'the client'],
    ['caninetofive.com', 'Dog Boarding in Metro Detroit', 'a dog boarding business (its own description says "Canine To Five offers premier dog boarding")'],
  ]
  for (const [d, t, why] of no) check(!isListingSite(d, t), `${d} "${t}" is not a listing site`, why)
}

function vocab(): void {
  out('\n2. Generic words come from the data')
  const v = vocabOf(vetCtx(), [['Bloomfield Animal Hospital', 'Lakes Veterinary Clinic', 'Orion Veterinary Clinic', 'Paws Veterinary Clinic', 'Pointe Pet Lodge']])
  check(v.isGeneric('hospital') && v.isGeneric('animals') && v.isGeneric('veterinarian'), 'category words are generic, plural ignored (hospital, animals, veterinarian)')
  check(!v.isGeneric('pointe') && !v.isGeneric('bloomfield') && !v.isGeneric('surgical'), 'brand and place words are not generic (pointe, bloomfield, surgical)')
  check(v.isGeneric('boarding') && v.isGeneric('surgery'), 'service names are generic (boarding, general surgery)')
  check(!v.isGeneric('clinic') && v.isCommon('clinic'), 'a word in 3 distinct names of one search is common, not generic (clinic)')
  check(!v.isCommon('lodge'), 'a word in 1 name is not common')
  const spa = buildVocab({ categories: ['Medical spa', 'Spa'], services: ['med spa'], clientNames: ['Glow Med Spa'], searches: [['Glow One', 'Glow Two', 'Glow Three']] })
  check(spa.isGeneric('medspa') && spa.isGeneric('med') && spa.isGeneric('medical'), 'a spa vocabulary makes med, medical, spa and "medspa" generic')
  check(!spa.isGeneric('glow') && !spa.isCommon('glow'), 'the client first word never becomes generic, even when 3 results use it')
  const laser = buildVocab({ categories: ['Skin care clinic'], services: ['laser hair removal'], clientNames: ['The Laser Lounge & Skin'] })
  check(laser.isGeneric('laser') && laser.isGeneric('skin') && !laser.isGeneric('lounge'), 'a first word the business names as its own service is generic (laser), the rest of the name stays the brand (lounge)')
  check(!buildVocab({ categories: ['Plumber'] , clientNames: ['Glow Plumbing'] }).isGeneric('glow'), 'a first word no category or service names is still the brand (glow)')
  check(!buildVocab({ categories: ['Plumber'] }).isGeneric('medspa') && !buildVocab({ categories: ['Plumber'] }).isGeneric('supply'), 'a plumber vocabulary does not know spa words or "supply"')
  check(stemWord('spas') === 'spa' && stemWord('classes') === 'class' && stemWord('therapies') === 'therapy' && stemWord('glass') === 'glass', 'light stemming: plural s/es only')
  const pontiac = vetCtx()
  const near = vocabOf(pontiac)
  check(near.isLocalPlace('bloomfield') && near.isLocalPlace('hills') && !near.isLocalPlace('pointe'), 'Bloomfield and Hills are places near Pontiac, Pointe is not')
  const houston = vocabOf(ctxOf('Acme Plumbing', 'acme.test', [loc('h', 'Houston', 'Texas', [29.76, -95.37], 'Acme Plumbing', ['Plumber'])], treat('plumber')))
  check(!houston.isLocalPlace('bloomfield') && houston.isLocalPlace('houston'), 'the same word is not local to a Houston business')
  check(near.isPlaceName('Bloomfield Hills') && !near.isPlaceName('Bloomfield Pointe') && !near.isPlaceName('Bloomfield Surgical Associates'), 'a plain place name is told from a business name')
}

function vet(): void {
  out('\n3. Vet: the six Bloomfield names')
  const ctx = vetCtx()
  const d: Discovery = {
    doors: [
      { locationId: 'pontiac', keyword: 'veterinarian', rows: [row('Bloomfield Pointe Veterinary Hospital', 'cid-pontiac'), row('Bloomfield Animal Hospital'), row('BluePearl Pet Hospital'), row('Companion Pet Lodge')] },
      door('pontiac', 'general surgery', ['Bloomfield Hills Surgical Center', 'Bloomfield Surgical Associates: Braddock Amy L MD', 'Oakland Surgical Group']),
      door('pontiac', 'boarding', ['Bloomfield Open Hunt', 'Orion Kennel Club', 'Pointe Pet Clinic']),
    ],
    serps: [], profiles: [],
  }
  const ai = [{ assistant: 'Gemini', text: 'In Pontiac the best choices are **Bloomfield Hills**, **Bloomfield Pointe** and **Bloomfield Animal Hospital**.' }]
  const names = namesOf(d, ctx, ai)
  out(`     reported: ${JSON.stringify(names)}`)
  for (const six of BLOOMFIELD_SIX) check(!names.some(n => n === six || n.startsWith(`${six}:`)), `"${six}" is not reported as a different business`)
  check(names.includes('Pointe Pet Clinic'), 'a genuinely similar brand ("Pointe Pet Clinic") is still reported')
  check(names.length === 1, 'nothing else is reported', names.join(' | '))
  const v = vocabOf(ctx)
  const own = ctx.locations.map(l => l.profileTitle).concat(ctx.company.name)
  check(BLOOMFIELD_SIX.every(n => !looksLikeClient(n, own, BLOOMFIELD_SIX, v)), 'looksLikeClient rejects all six')
  check(looksLikeClient('Pointe Pet Clinic', own, [], v), 'looksLikeClient accepts "Pointe Pet Clinic"')
  const text = 'The best vet is **Bloomfield Animal Hospital** in Pontiac, with **Bloomfield Hills Surgical Center** nearby.'
  const verdict = judgeAnswer({ text, clientNames: own, ownDomain: ctx.company.domain, knownNames: BLOOMFIELD_SIX, vocab: v })
  check(!verdict.named && !verdict.lookalikeNamed, 'an answer naming Bloomfield Animal Hospital is not flagged as a lookalike of the client')
  const none = judgeAnswer({ text, clientNames: own, ownDomain: ctx.company.domain, knownNames: BLOOMFIELD_SIX })
  out(`     (without the vocabulary: lookalikeNamed ${String(none.lookalikeNamed)}, only universal words known)`)
  const domains: ReferringDomain[] = [{ domain: 'bloomfieldhills.com', links: 9, rank: 10, spam: 1, since: 2019 }]
  check(findLookalike(domains, [{ id: null, name: ctx.company.name }], 'bloomfieldpointeveterinaryhospital.com', placeTokens(ctx.locations), v) === null, 'bloomfieldhills.com is not a lookalike domain')
}

function pest(): void {
  out('\n4. Pest control')
  const ctx = ctxOf('Expert Honey Bee Removal', 'bbhoneybeeremoval.com', [loc('knox', 'Knoxville', 'Tennessee', [35.9606, -83.9207], 'Expert Knoxville', ['Pest control', 'Service establishment'])], treat('pest control', 'bee removal'))
  const d: Discovery = { doors: [door('knox', 'pest control', ['Russell\'s Pest Control', 'ClearDefense Pest Control', 'Pest Ops LLC', 'Expert Pest Control', 'Expert Termite Solutions', 'Knoxville Pest Control'])], serps: [], profiles: [] }
  const names = namesOf(d, ctx)
  out(`     reported: ${JSON.stringify(names)}`)
  check(names.length === 1 && names[0] === 'Expert Termite Solutions', 'only the name that shares the brand word and adds an identity word is reported', names.join(' | '))
  check(!names.includes('Expert Pest Control'), 'the brand word plus only trade words reads as the client own short name, as Glow Medical Spa does')
  check(!isListingSite('bbhoneybeeremoval.com', 'Expert Honey Bee Removal Knoxville') && isListingSite('contractorsranked.com', 'Best Pest Control in Knoxville, TN (2026)'), 'the client is not a listing site; the ranking site is')
}

function plumber(): void {
  out('\n5. Plumber control')
  const ctx = ctxOf('Acme Plumbing', 'acmeplumbing.test', [loc('austin', 'Austin', 'Texas', [30.2672, -97.7431], 'Acme Plumbing', ['Plumber'])], treat('plumber'))
  const d: Discovery = { doors: [door('austin', 'plumber', ['Acme Plumbing Supply', 'Bright Plumbing', 'Austin Plumbing Pros'])], serps: [], profiles: [] }
  const names = namesOf(d, ctx)
  check(names.length === 1 && names[0] === 'Acme Plumbing Supply', '"Acme Plumbing Supply" is still a lookalike: "supply" is not generic here', names.join(' | '))
  const v = vocabOf(ctx)
  check(!v.isGeneric('supply') && !v.isGeneric('acme') && v.isGeneric('plumbers'), 'supply and acme are identity words; plumbers is generic')
  const hit = findLookalike([{ domain: 'acmeplumbingsupply.com', links: 4, rank: 5, spam: 0, since: 2020 }], [{ id: null, name: 'Acme Plumbing' }], 'acmeplumbing.test', placeTokens(ctx.locations), v)
  check(hit?.domain.domain === 'acmeplumbingsupply.com', 'acmeplumbingsupply.com is a lookalike domain')
}

function spa(): void {
  out('\n6. Spa control (Glow behaviour)')
  const ctx = ctxOf('Glow Med Spa', 'glowmedspa.com', [loc('houston', 'Houston', 'Texas', [29.7604, -95.3698], 'Glow Medspa Houston', ['Medical spa', 'Spa'])], treat('med spa', 'laser hair removal'))
  const d: Discovery = { doors: [door('houston', 'med spa', ['Glow Medspa Houston', 'Glow Medical Aesthetics', 'NakedMD Med Spa Houston', 'River Oaks MedSpa', 'Glow Medical Spa', 'Glow'])], serps: [], profiles: [] }
  const names = namesOf(d, ctx)
  check(names.length === 1 && names[0] === 'Glow Medical Aesthetics', 'only "Glow Medical Aesthetics" is another business; own spellings are not', names.join(' | '))
  const v = vocabOf(ctx)
  check(v.isGeneric('medspa') && v.isGeneric('med') && v.isGeneric('spa') && !v.isGeneric('aesthetics') && !v.isGeneric('glow'), 'med, spa and medspa are generic from the data; aesthetics and glow are not')
  check(looksLikeClient('Glow Medical Aesthetics', ['Glow MedSpa'], [], v) && !looksLikeClient('Glow', ['Glow MedSpa'], [], v), 'Glow Medical Aesthetics is a lookalike; bare Glow is the client')
}

const page = (path: string): PageFacts => ({
  url: `https://x.test${path}`, path, title: path, status: 'ok', httpStatus: 200, redirected: false, words: 500, bodyHash: path, headings: [],
  phones: [], schemaTypes: [], localBusinessTypes: [], links: [],
})

function locationPages(): void {
  out('\n7. Location pages')
  const ctx = vetCtx()
  const ref = { id: 'pontiac', city: 'Pontiac', region: 'Michigan', phone: null, hasProfile: false }
  const pages = [page('/'), page('/pontiac-veterinarian/'), page('/boarding-pontiac/')]
  const terms = locationTerms(ctx)
  out(`     terms: ${JSON.stringify(terms)}`)
  const found = findLocationPages([ref], pages, {}, terms).get('pontiac')
  check(found?.path === '/pontiac-veterinarian/', '/pontiac-veterinarian/ is the location page', found?.path ?? 'none')
  const board = findLocationPages([ref], [page('/boarding-pontiac/')], {}, terms).get('pontiac')
  check(board === null, '/boarding-pontiac/ alone is a treatment page, not a location page', board?.path ?? 'none')
  check(findLocationPages([ref], [page('/pontiac-veterinarian/')], {}, []).get('pontiac') === null, 'with no business terms the vet word is not assumed to be a location word')
  const spaRef = { id: 'houston', city: 'Houston', region: 'TX', phone: null, hasProfile: false }
  const spaCtx = ctxOf('Glow Med Spa', 'glowmedspa.com', [loc('houston', 'Houston', 'Texas', [29.7, -95.3], 'Glow', ['Medical spa'])], treat('med spa'))
  check(findLocationPages([spaRef], [page('/med-spa-houston-tx/')], {}, locationTerms(spaCtx)).get('houston')?.path === '/med-spa-houston-tx/', 'a med spa still finds /med-spa-houston-tx/')
  check(findLocationPages([spaRef], [page('/laser-fungus-removal-houston/')], {}, locationTerms(spaCtx)).get('houston') === null, 'a treatment page stays a treatment page')
}

function main(): number {
  listing()
  vocab()
  vet()
  pest()
  plumber()
  spa()
  locationPages()
  out(failures ? `\nFAIL ${failures} check(s)` : '\nPASS')
  return failures ? 1 : 0
}

process.exit(main())
