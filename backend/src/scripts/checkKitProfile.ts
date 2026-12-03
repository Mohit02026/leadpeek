import { parseBusinessProfile } from '../report/collect/locations'
import { hasOpeningHours } from '../report/collect/profileHours'
import { factsFromResponse } from '../report/collect/website/pageFacts'
import { factsFromItem } from '../report/collect/website/apify'
import { homepageFactsOf, isHomepage } from '../report/collect/website/homepageFacts'
import { homepageOf } from '../report/collect/website/assemble'
import { HomepageFacts, Profile, Website } from '../report/types'

// Usage: npx tsx src/scripts/checkKitProfile.ts
// Offline (fixtures only, no network). A1: profile hours and website link are read and stay optional.
// A2: homepage facts from JSON-LD, visible text, years and placeholders, on the crawl path and the hosted path.

const fails: string[] = []
const check = (ok: boolean, what: string): void => { if (!ok) fails.push(what); process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${what}\n`) }
const at = '2026-12-02T00:00:00.000Z'
const src = { tool: 'get_business_profile', at }

const HOURS_WORK_TIME = { work_hours: { timetable: { MONDAY: [{ open_time: '09:00', close_time: '17:00' }] } } }
const CLOSED_WORK_TIME = { work_hours: { timetable: { MONDAY: [], SUNDAY: [] } } }
const profileReply = (over: Record<string, unknown>): unknown => ({
  profile: {
    title: 'Fixture Clinic', cid: '111', address: '1 Main St, Austin, TX 78701', phone: '(512) 555-0100', category: 'Med spa',
    latitude: 30.2, longitude: -97.7, rating: { value: 4.8, votes_count: 40 }, rating_distribution: { '1': 1, '5': 39 },
    ...over,
  },
})

// A1: hours and link on the profile.
const withHours = parseBusinessProfile(profileReply({ work_time: HOURS_WORK_TIME, url: 'http://www.fixture-clinic.test/' }), src)
check(withHours?.hasHours === true, 'profile with clock times reads hasHours true')
check(withHours?.websiteUrl === 'http://www.fixture-clinic.test/', 'profile url is kept as given (http stays http for B3)')
const closed = parseBusinessProfile(profileReply({ work_time: CLOSED_WORK_TIME, url: '  https://fixture-clinic.test  ' }), src)
check(closed?.hasHours === false, 'profile with only closed days reads hasHours false')
check(closed?.websiteUrl === 'https://fixture-clinic.test', 'profile url is trimmed')
const bare = parseBusinessProfile(profileReply({}), src)
check(bare?.hasHours === false && bare?.websiteUrl === null, 'profile with no work_time or url: hasHours false, websiteUrl null')
check(hasOpeningHours(undefined) === false && hasOpeningHours(null) === false, 'missing work_time is not hours')
check(hasOpeningHours('Mon 8am-5pm') === true && hasOpeningHours('Mon 8 PM') === true, 'am/pm times count as hours')
check(hasOpeningHours('closed') === false, 'the word closed is not hours')
check(hasOpeningHours({ work_hours: { timetable: { monday: [{ open: { hour: 9, minute: 0 }, close: { hour: 17, minute: 0 } }], sunday: null } } }) === true, 'numeric hour parts (real provider shape) count as hours')
check(hasOpeningHours({ work_hours: { timetable: { monday: null, sunday: null } } }) === false, 'an all-closed week is not hours')
const stored = Profile.safeParse({ locationId: 'austin', label: 'Fixture Austin', reviews: 40, rating: 4.8, oneStar: 1, claimed: true, categories: ['Med spa'], phone: null, rival: null, source: src })
check(stored.success, 'a stored Profile row without hasHours or websiteUrl still parses')
const fresh = Profile.safeParse({ locationId: 'austin', label: 'Fixture Austin', reviews: 40, rating: 4.8, oneStar: 1, claimed: true, categories: [], phone: null, rival: null, hasHours: true, websiteUrl: null, source: src })
check(fresh.success, 'a Profile row with the new fields parses')

// A2: homepage facts from a fixture page (crawl path).
const HOME_URL = 'https://fixture-clinic.test/'
const LD_JSON = { '@context': 'https://schema.org', '@type': 'MedicalSpa', name: 'Fixture Clinic', telephone: '+1-512-555-0100', geo: { '@type': 'GeoCoordinates', latitude: '30.2672', longitude: '-97.7431' }, address: { '@type': 'PostalAddress', streetAddress: '1 Main St', addressLocality: 'Austin', addressRegion: 'TX', postalCode: '78701' }, openingHoursSpecification: [{ '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday'], opens: '09:00', closes: '17:00' }] }
const LD = `<script type="application/ld+json">${JSON.stringify(LD_JSON)}</script>`
const BODY = '<p>Fixture Clinic offers laser hair removal, facials and injectables in Austin. Our team has served the community since 2014. Book a consultation today and meet the staff. © 2024 Fixture Clinic. Opening 2019. Reviews from 2024 and 1999 archive. [street name] and [city] are placeholders that should be replaced. Lorem ipsum dolor sit amet, consectetur adipiscing elit.</p>'
const HOME_HTML = `<!doctype html><html><head><title>Fixture Clinic Austin</title>${LD}</head><body><header><nav><a href="/x">Menu</a></nav></header><main><h1>Fixture Clinic</h1>${BODY}<p>Call us to book a visit with our practitioners. We are open weekdays for walk in consultations and deliver friendly care to every patient who visits us in Austin each week.</p></main></body></html>`

const home = factsFromResponse(HOME_URL, HOME_URL, 200, 'text/html', HOME_HTML).home
check(home !== undefined, 'homepage read carries home facts')
check(home?.address?.street === '1 Main St' && home?.address?.locality === 'Austin' && home?.address?.region === 'TX' && home?.address?.postal === '78701', 'JSON-LD address parsed')
check(home?.telephone === '+1-512-555-0100', 'JSON-LD telephone parsed')
check(home?.geo?.latitude === 30.2672 && home?.geo?.longitude === -97.7431, 'JSON-LD geo parsed (string numbers accepted)')
check(home?.hours?.present === true && home?.hours?.raw[0] === 'Monday, Tuesday 09:00-17:00', 'opening hours present, raw string kept')
check(JSON.stringify(home?.years) === JSON.stringify([2014, 2024, 2019]), 'years 2000-2099 captured in order, deduped, 1999 excluded')
check(home?.placeholders?.includes('[street name]') === true && home?.placeholders?.includes('[city]') === true, 'template placeholders captured')
check(home?.placeholders?.includes('lorem ipsum') === true, 'lorem ipsum captured')
check(home?.textExcerpt !== undefined && home.textExcerpt.length > 0 && home.textExcerpt.length <= 600, 'visible-text excerpt is set and at most 600 chars')
check(!(home?.textExcerpt ?? '').includes('Menu'), 'nav text stays out of the excerpt')
check(HomepageFacts.safeParse(home).success, 'homepage facts pass the contract schema')

// Undefined when the page is not the homepage, or the homepage was not read cleanly.
const inner = factsFromResponse('https://fixture-clinic.test/laser', 'https://fixture-clinic.test/laser', 200, 'text/html', HOME_HTML).home
check(inner === undefined, 'an inner page carries no homepage facts')
check(isHomepage('https://fixture-clinic.test/index.html') && !isHomepage('https://fixture-clinic.test/services'), 'isHomepage accepts / and index.html only')
check(homepageFactsOf(HOME_HTML, 'https://fixture-clinic.test/blog/', 'x') === undefined, 'homepageFactsOf refuses a non-root URL')
const homePage = factsFromResponse(HOME_URL, HOME_URL, 200, 'text/html', HOME_HTML)
check(homepageOf([{ ...homePage, truncated: true }]) === undefined, 'a truncated homepage is unchecked, not clear')
check(homepageOf([factsFromResponse('https://fixture-clinic.test/a', 'https://fixture-clinic.test/a', 200, 'text/html', HOME_HTML)]) === undefined, 'no homepage among the pages gives undefined')
const noLd = factsFromResponse(HOME_URL, HOME_URL, 200, 'text/html', HOME_HTML.replace(LD, '')).home
check(noLd?.address === null && noLd?.telephone === null && noLd?.geo === null && noLd?.hours?.present === false, 'no JSON-LD: checked and empty (null, not invented)')

// Hosted (Apify) path: the same page arrives as an item with its JSON-LD in metadata.
const item = { url: HOME_URL, html: HOME_HTML.replace(LD, ''), text: '', metadata: { jsonLd: [LD_JSON] }, crawl: { httpStatusCode: 200, contentType: 'text/html', loadedUrl: HOME_URL } }
const hosted = factsFromItem(item as unknown as Parameters<typeof factsFromItem>[0]).home
check(hosted?.address?.street === '1 Main St' && hosted?.hours?.present === true, 'hosted read: JSON-LD from metadata reaches the homepage facts')
check(hosted?.placeholders?.includes('[city]') === true, 'hosted read: placeholders found in its html')

// A2 addresses: every address the homepage lists (JSON-LD graph, nested nodes, duplicates, cap), and text-only fallback.
const pa = (street: string, city: string, zip: string): Record<string, unknown> => ({ '@type': 'PostalAddress', streetAddress: street, addressLocality: city, addressRegion: 'TX', postalCode: zip })
const GRAPH_LD = { '@context': 'https://schema.org', '@graph': [
  { '@type': 'Dentist', name: 'Fixture Clinic Main', address: pa('1 Main St', 'Austin', '78701') },
  { '@type': 'Place', name: 'North', address: pa('200 Oak Ave', 'Round Rock', '78664') },
  { '@type': 'Organization', name: 'Fixture Group', department: [{ '@type': 'MedicalClinic', location: { '@type': 'Place', address: pa('9 Pine Rd', 'Cedar Park', '78613') } }] },
  { '@type': 'Organization', name: 'Duplicate of the first', subOrganization: { '@type': 'Place', location: { '@type': 'Place', address: pa('1 MAIN ST.', 'Austin', '78701') } } },
] }
const graphHome = (ld: unknown, body = '<p>Fixture Clinic.</p>'): HomepageFacts | undefined => factsFromResponse(HOME_URL, HOME_URL, 200, 'text/html', `<html><head><script type="application/ld+json">${JSON.stringify(ld)}</script></head><body><main>${body}</main></body></html>`).home
const streetsOfHome = (h: HomepageFacts | undefined): string[] => (h?.addresses ?? []).map(a => a.street ?? '')
const graphed = graphHome(GRAPH_LD)
check(JSON.stringify(streetsOfHome(graphed)) === JSON.stringify(['1 Main St', '200 Oak Ave', '9 Pine Rd']), 'JSON-LD @graph with three locations: three addresses, duplicate collapsed, nested ones read')
check(graphed?.address?.street === '1 Main St', 'the first JSON-LD address also stays as address')
const many = graphHome({ '@graph': Array.from({ length: 7 }, (_, i) => ({ '@type': 'Place', address: pa(`${i + 10} Elm St`, 'Austin', '78701') })) })
check(many?.addresses?.length === 5 && many.addresses[4].street === '14 Elm St', 'more than five addresses: capped at five, in page order')
const textOnly = graphHome(undefined as unknown as Record<string, unknown>, '<footer><p>Visit us at 500 Oak Ridge Rd, Dallas, TX 75201 or 42 Pine Street, Houston TX 77002.</p><p>Call 555-0100</p></footer>')
check(JSON.stringify(textOnly?.addresses) === JSON.stringify([
  { street: '500 Oak Ridge Rd', locality: 'Dallas', region: 'TX', postal: '75201' },
  { street: '42 Pine Street', locality: 'Houston', region: 'TX', postal: '77002' },
]), 'text-only addresses found with city, state and ZIP')
const unknownState = graphHome(undefined as unknown as Record<string, unknown>, '<p>Our office is at 12 Main St, Springfield, XX 12345.</p>')
check(JSON.stringify(unknownState?.addresses) === JSON.stringify([{ street: '12 Main St', locality: null, region: null, postal: null }]), 'a state that is not a US state: street only, nothing guessed')
const structuredWins = graphHome(GRAPH_LD, '<p>Also at 500 Oak Ridge Rd, Dallas, TX 75201.</p>')
check(streetsOfHome(structuredWins).every(s => s !== '500 Oak Ridge Rd'), 'JSON-LD addresses win; text addresses are read only when JSON-LD has none')
const noAddress = graphHome(undefined as unknown as Record<string, unknown>, '<p>Book a consultation today. Since 2014 we have served Austin.</p>')
check(noAddress !== undefined && noAddress.addresses === undefined && noAddress.address === null, 'no address anywhere: addresses undefined, not an empty array')

// Old stored website sections still parse, with or without the homepage block.
const unchecked = { status: 'unchecked', evidence: null, note: 'not run', source: null }
const oldSection = { status: 'ok', sitemap: { urlsInSitemap: 3, pagesFetched: 3, crawlDelayRespected: true, treatmentPageWords: null, source: src }, defects: { localPhone: unchecked, duplicatePages: unchecked, thinLocationPage: unchecked, missingSchema: unchecked, testPages: unchecked, brokenBooking: unchecked } }
check(Website.safeParse(oldSection).success, 'an old website section without homepage still parses')
check(Website.safeParse({ ...oldSection, homepage: home }).success, 'a website section with homepage facts parses')
check(Website.safeParse({ ...oldSection, homepage: { unknownKey: 1 } }).success === false, 'homepage block rejects unknown keys (strict)')

process.stdout.write(fails.length ? `\n${fails.length} FAILED\n` : '\nall checks passed\n')
process.exit(fails.length ? 1 : 0)
