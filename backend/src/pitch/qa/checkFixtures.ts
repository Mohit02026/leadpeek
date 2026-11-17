import { readFileSync, existsSync } from 'fs'
import { join } from 'path'
import { DesignBrief, Facts } from '../types'
import type { LedgerRow } from './context'

// Fixtures for scripts/checkQaLoop.ts: golden Facts, the ledgers of the two reference
// pages, a section map for Conway, the crawl URL list. Check-only, never used in production.

const ROOT = join(__dirname, '..', '..', '..', '..', 'research', 'pitch-pipeline')
export const REFERENCE_BUILD = join(ROOT, 'reference-build')

export const readReference = (name: string): string => readFileSync(join(REFERENCE_BUILD, name), 'utf8')

export function loadFacts(host: string): Facts {
  return Facts.parse(JSON.parse(readFileSync(join(ROOT, 'golden', host, 'facts.json'), 'utf8')))
}

// Every URL the saved crawl pages link to or were fetched from.
export function crawlUrls(host: string): string[] {
  const dir = join(ROOT, 'golden', host, 'pages')
  const index = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8')) as Array<{ file: string; url: string }>
  const urls = new Set<string>()
  for (const e of index) {
    urls.add(e.url)
    const file = join(dir, e.file)
    if (!existsSync(file)) continue
    for (const m of readFileSync(file, 'utf8').matchAll(/href=["']([^"'#]+)["']/gi)) {
      try { urls.add(new URL(m[1], e.url).href) } catch { /* not a URL */ }
    }
  }
  return [...urls]
}

// v3 predates the Facts file: three of its five quoted reviews are on the saved home
// page but not in facts.json. Add only those found verbatim there.
export function withPageReviews(facts: Facts, host: string, html: string): Facts {
  const home = readFileSync(join(ROOT, 'golden', host, 'pages', '01-home.html'), 'utf8').replace(/<[^>]+>/g, ' ').replace(/&[#\w]+;/g, ' ').replace(/\s+/g, ' ')
  const have = facts.reviews.map(r => r.value.text)
  const added = [...html.matchAll(/<blockquote[^>]*>(?:<p>)?\s*&ldquo;([\s\S]*?)&rdquo;[\s\S]*?<cite>([^<,]+),/g)]
    .map(m => ({ text: m[1].trim(), author: m[2].trim() }))
    .filter(r => home.includes(r.text) && !have.includes(r.text))
  return { ...facts, reviews: [...facts.reviews, ...added.map(r => ({ value: r, source: 'page' as const, quote: r.text, url: facts.business.url }))] }
}

const row = (id: number, finding: string, fix: string, where: string, evidence = ''): LedgerRow => ({ id, finding, evidence, scope: 'On-page', fix, where })

// Conway: the SEO fixes recorded for C0 in log.md, written as ledger rows.
export const CONWAY_LEDGER: LedgerRow[] = [
  row(1, 'Title and H1 do not name the towns served', 'title and H1 name Albuquerque and Rio Rancho', 'title, H1'),
  row(2, 'No meta description with phone and hours', '<=155 chars naming the phone and the hours', 'meta description'),
  row(3, 'No Electrician schema', 'Electrician JSON-LD: name, url, telephone, email, address (no street number), openingHours, areaServed = the 3 towns. No foundingDate, no rating', 'head'),
  row(4, 'Phone is not a tel: link everywhere, fax listed', 'tel: link for 505-344-6096 in header, hero and contact; fax omitted', 'header, hero CTA, contact'),
  row(5, 'Town pages not linked with descriptive anchors', 'link each town to its existing URL with a descriptive anchor', 'areas section'),
  row(6, 'Heading outline is flat', 'one H1, H2 per section, H3 per service group', 'whole page'),
  row(7, 'Placeholder social link (VIDEO_ID)', 'remove the placeholder social link', 'footer', 'youtube embed/VIDEO_ID'),
  row(8, 'Home page says 24/7 while office hours are Mon-Fri', 'state the office hours exactly; do not repeat "24/7"', 'hero, contact'),
  row(9, 'Address conflict 529 vs 567 Comanche Ln NE', 'show only the address parts every source agrees on', 'contact'),
]

// Juan & Only: ledger.txt On-page rows 1 to 9, verbatim fix and where text.
export const JUAN_LEDGER: LedgerRow[] = [
  row(1, 'Title and H1 target Round Rock only', 'title "Plumber in Austin & Round Rock, TX | Juan & Only Plumber"; one H1 "Plumber in Austin and Round Rock, TX"; keep "Round Rock" prominent so #9/#10 are not lost', 'title, H1, first H2'),
  row(2, 'Meta description is generic', '<=155 chars naming Austin, Round Rock, the phone and the licence', 'meta description'),
  row(3, 'Two phone numbers and two street addresses across the site', "Google's NAP as the primary (512-222-7311 as tel: link, 1834 Ferguson Ln Suite 1000). Cameron Road and 936-5200 are NOT shown until the client confirms them", 'header, hero CTA, contact, footer, JSON-LD'),
  row(4, 'No Plumber/LocalBusiness schema', 'Plumber JSON-LD: name, url, telephone, address (Ferguson Ln), openingHours Mon-Sat 08:00-17:00 (their footer), areaServed = the 10 cities in their nav. No geo, no priceRange, no rating', 'head'),
  row(5, 'Template placeholder text live on the homepage', 'remove all three. Use only real Google reviews from their own page (verbatim, with names)', 'reviews section, contact section',
    '"Purus ipsum vivamus ultricies eget..." under "Don\'t Just Take Our Word For It"; "Porta varius nulla vestibulum..." under "Get in Touch"; a demo testimonial "Mark Johnson, Homeowner, 5.0, Quick and Reliable Service"'),
  row(6, 'Review count conflict: widget says 256, Google profile says 490', 'show Google profile figures (4.9, 490) and label the source', 'proof section'),
  row(7, 'Hours and emergency claims conflict', 'state the footer hours exactly; do not repeat "24/7" or "Guaranteed" (unverified, conflicting)', 'hero, contact, footer'),
  row(8, 'Service and location URLs not linked with descriptive anchors', 'link each service and each of the 10 cities to its existing URL with a descriptive anchor ("Plumber in Cedar Park, TX")', 'services section, service-area section'),
  row(9, 'Heading outline: levels skip, H1 has a pipe and repeats the brand', 'one H1, H2 per section, H3 per service', 'whole page'),
]

const ref = (id: string, why: string) => ({ id, why, outsideTrade: true })
const sec = (id: string, kind: string, move: string, facts: string[]) => ({ id, kind, referenceId: 'oatly', referenceMove: move, ledgerRows: [], facts })

// The section map Conway C0 was built from (log.md: Oatly frame, amber field, spec-sheet groups).
export const CONWAY_BRIEF: DesignBrief = DesignBrief.parse({
  tier: 'B',
  references: [ref('oatly', 'hairline frame and giant display type'), ref('sweetgreen', 'ruled groups and one accent')],
  lead: 'the phone number and the towns served',
  heroPattern: 'framed type-led hero with a drawn panel on an amber field',
  fontPair: ['Archivo', 'JetBrains Mono'],
  paletteNote: 'warm grey ground, amber accent',
  sections: [
    sec('header', 'header', 'sticky bar with call pill', ['phone']), sec('hero', 'hero', 'hairline frame, giant type', ['business.name', 'city']),
    sec('proof', 'proof', 'ruled strip, unequal columns', ['hours']), sec('services', 'services', 'sticky heading, ruled groups', ['services']),
    sec('areas', 'areas', 'type as the map', ['areas']), sec('contact', 'contact', 'dark box, giant phone number', ['phone', 'email', 'hours']),
    sec('footer', 'footer', 'one line', ['business.name']),
  ],
  spectacle: null,
})
