import { validateHighlights } from '../pitch/highlights'
import type { CleanPage, HighlightsRaw } from '../pitch/types'

// Offline check of the highlights validator on an invented page. No model, no network.
//   npx ts-node --transpile-only src/scripts/checkHighlights.ts
let bad = 0
const check = (ok: boolean, msg: string): void => { process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${msg}\n`); if (!ok) bad++ }

const URL_HOME = 'https://example-spa.test/'
const URL_ABOUT = 'https://example-spa.test/about'
const page = (url: string, kind: CleanPage['kind'], blocks: string[]): CleanPage => ({
  url, kind, status: 'ok', httpStatus: 200, title: 'Example Spa', links: [], images: [], jsonld: [],
  meta: { description: null, ogSiteName: null, ogImage: null }, blocks: blocks.map(text => ({ tag: 'main' as const, text })),
})
const pages = [
  page(URL_HOME, 'home', ['EXAMPLE SPA', 'Serving Hampton Roads since 2013 with licensed estheticians.', 'Book Now', 'Free consultation for every new client.', 'Quality service you can trust.', 'We use the HydraFacial MD system for every facial.']),
  page(URL_ABOUT, 'about', ['Meet Dr. Anna Lee, Medical Director', 'Mia Torres, Lead Esthetician', 'Our team of friendly staff', 'Board certified in dermatology. Member of the American Med Spa Association.']),
]
const q = <V>(value: V, quote: string, url = URL_HOME) => ({ value, quote, url })
const raw: HighlightsRaw = {
  brandName: q('EXAMPLE SPA', 'EXAMPLE SPA'),
  founded: q('2013', 'Serving Hampton Roads since 2013 with licensed estheticians.'),
  credentials: [
    q('Licensed estheticians', 'Serving Hampton Roads since 2013 with licensed estheticians.'),
    q('Board certified in dermatology', 'Board certified in dermatology. Member of the American Med Spa Association.', URL_ABOUT),
    q('Member of the American Med Spa Association', 'Board certified in dermatology. Member of the American Med Spa Association.', URL_ABOUT),
    q('Book Now', 'Book Now'),
    q('Internationally acclaimed gold seal', 'Serving Hampton Roads since 2013 with licensed estheticians.'),
  ],
  team: [
    q({ name: 'Dr. Anna Lee', role: 'Medical Director' }, 'Meet Dr. Anna Lee, Medical Director', URL_ABOUT),
    q({ name: 'Mia Torres', role: 'Lead Esthetician' }, 'Mia Torres, Lead Esthetician', URL_ABOUT),
    q({ name: 'our team', role: 'friendly staff' }, 'Our team of friendly staff', URL_ABOUT),
    q({ name: 'Zed Invented', role: 'Owner' }, 'Mia Torres, Lead Esthetician', URL_ABOUT),
  ],
  offers: [q('Free consultation for every new client', 'Free consultation for every new client.'), q('We use the HydraFacial MD system for every facial', 'We use the HydraFacial MD system for every facial.')],
  differentiators: [
    q('Quality service you can trust', 'Quality service you can trust.'),
    q('We use the HydraFacial MD system for every facial', 'We use the HydraFacial MD system for every facial.'),
  ],
}
const { highlights: h, trail } = validateHighlights(raw, pages, { business: 'Example Spa', now: new Date('2026-11-17') })
const dropped = (s: string): boolean => trail.some(t => t.message.includes(s))

check(h.brandName?.value === 'EXAMPLE SPA', 'brand name kept as the site prints it')
check(h.founded?.value === 2013, 'founded year read from the quote')
check(h.credentials.map(c => c.value).join('|') === 'Licensed estheticians|Board certified in dermatology|Member of the American Med Spa Association', `credentials keep the three proven ones (${h.credentials.length})`)
check(dropped('Book Now'), 'a call to action is not a credential')
check(dropped('gold seal'), 'a credential whose words are not in its quote is dropped')
check(h.team.length === 2 && h.team[0].value.name === 'Dr. Anna Lee', `team keeps the two named people (${h.team.length})`)
check(dropped('our team'), 'a non-person is not team')
check(dropped('Zed Invented'), 'a person whose name is not in the quote is dropped')
check(h.offers.length === 1 && /consultation/i.test(h.offers[0].value), 'offers keep the free consultation, not the technology line')
check(h.differentiators.length === 1 && /HydraFacial/.test(h.differentiators[0].value), 'differentiators keep the named technology')
check(dropped('vague adjective'), 'a vague adjective claim is dropped')
check(h.differentiators.every(d => !h.offers.some(o => o.value === d.value)), 'an item is not listed under two kinds')

const future = validateHighlights({ ...raw, founded: q('2031', 'Serving Hampton Roads since 2031.') }, pages, { now: new Date('2026-11-17') })
check(future.highlights.founded === null, 'an implausible year is dropped')
const noWord = validateHighlights({ ...raw, founded: q('2013', 'Our team of friendly staff', URL_ABOUT) }, pages, { now: new Date('2026-11-17') })
check(noWord.highlights.founded === null, 'a year not in its quote is dropped')
const offPage = validateHighlights({ ...raw, credentials: [q('Licensed estheticians', 'Serving Hampton Roads since 2013 with licensed estheticians.', 'https://other.test/')] }, pages)
check(offPage.highlights.credentials.length === 0, 'an item citing a page that was not fetched is dropped')
const empty = validateHighlights({ credentials: [], team: [], offers: [], differentiators: [] }, pages)
check(empty.highlights.founded === null && empty.highlights.team.length === 0, 'an empty answer is a valid answer')

process.stdout.write(bad === 0 ? 'all checks passed\n' : `${bad} checks FAILED\n`)
process.exit(bad === 0 ? 0 : 1)
