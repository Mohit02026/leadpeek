import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import type { AddressInfo } from 'node:net'
import { collectWebsite } from '../report/collect/website'
import type { CollectContext } from '../report/collect/context'
import { chromeOpener, judgePage } from '../report/collect/website/browser'
import { crawlUrls, smallestGapMs } from '../report/collect/website/crawl'
import { bookingDefect, pickBookingLinks } from '../report/collect/website/defects/bookingLinks'
import { duplicatesDefect } from '../report/collect/website/defects/duplicates'
import { localPhoneDefect } from '../report/collect/website/defects/localPhone'
import { missingSchemaDefect } from '../report/collect/website/defects/missingSchema'
import { testPagesDefect } from '../report/collect/website/defects/testPages'
import { thinLocationDefect } from '../report/collect/website/defects/thinLocation'
import { findLocationPages } from '../report/collect/website/locationPages'
import { factsFromResponse } from '../report/collect/website/pageFacts'
import { parseRobots, robotsAllows } from '../report/collect/website/robots'
import { parseSitemap, walkSitemaps } from '../report/collect/website/sitemap'
import type { Fetched, Getter } from '../report/collect/website/http'
import type { LocationRef, PageFacts } from '../report/collect/website/types'

// Usage: npx ts-node --transpile-only src/scripts/checkWebsite.ts [--no-browser] [--no-live]
// --no-live skips the one request to glowmedspa.com (the only network call; it can hang on a reset host).
// Runs the six defect functions on two golden pitch sites (no network), then planted
// defects, the polite-crawl rules against fake hosts, a local-server browser check and
// the one robots.txt request that confirms glowmedspa.com is still unreachable.
// Exit 1 on any failed assertion or schema failure.

const ROOT = path.resolve(__dirname, '../../../research')
const GOLDEN = path.join(ROOT, 'pitch-pipeline/golden')
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const failures: string[] = []
const check = (ok: boolean, msg: string): void => { if (!ok) failures.push(msg); out(`  ${ok ? 'ok  ' : 'FAIL'} ${msg}`) }
const NOW = '2026-11-16T12:00:00Z'

interface Site { host: string; url: string; pages: PageFacts[] }

function loadSite(dir: string, host: string): Site {
  const idx = JSON.parse(fs.readFileSync(path.join(GOLDEN, dir, 'pages/index.json'), 'utf8')) as Array<{ file: string; url: string; status: number }>
  const pages = idx.map(p => factsFromResponse(p.url, p.url, p.status, 'text/html', fs.readFileSync(path.join(GOLDEN, dir, 'pages', p.file), 'utf8')))
  return { host, url: `https://${host}`, pages }
}

const page = (p: string, over: Partial<PageFacts> = {}): PageFacts => ({
  url: `https://example.test${p}`, path: p, title: p, status: 'ok', httpStatus: 200, redirected: false, words: 900, bodyHash: p,
  headings: ['A', 'B'], phones: [], schemaTypes: [], localBusinessTypes: [], links: [], ...over,
})

function ctxFor(site: Site, loc: LocationRef): CollectContext {
  return {
    company: { name: site.host, domain: site.host, url: site.url },
    locations: [{ id: loc.id, label: loc.city, city: loc.city, region: loc.region, address: null, phone: loc.phone, profileUrl: null, latitude: 0, longitude: 0, cid: '0', profileTitle: loc.city, serpLocationName: loc.city }],
    treatments: [], now: () => NOW,
    session: { callStructured: () => Promise.reject(new Error('this collector makes no OpenSEO calls')) },
  }
}

function topPhone(pages: PageFacts[]): string | null {
  const c = new Map<string, number>()
  pages.forEach(p => p.phones.forEach(ph => c.set(ph, (c.get(ph) ?? 0) + 1)))
  return [...c.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
}

async function goldenSites(browser: boolean): Promise<void> {
  const sites: Array<[Site, LocationRef, Record<string, string>]> = [
    [loadSite('juanandonlyplumber.com', 'juanandonlyplumber.com'), { id: 'austin', city: 'Austin', region: 'Texas', phone: null }, { austin: 'https://juanandonlyplumber.com/contact-plumber-austin-tx/' }],
    [loadSite('www.trianglecrc.com', 'www.trianglecrc.com'), { id: 'raleigh', city: 'Raleigh', region: 'North Carolina', phone: null }, {}],
  ]
  for (const [site, base, urls] of sites) {
    out(`\n== golden site ${site.host} (${site.pages.length} pages)`)
    const loc: LocationRef = { ...base, phone: topPhone(site.pages) }
    const lp = findLocationPages([loc], site.pages, urls)
    out(`  location page for ${loc.id}: ${lp.get(loc.id)?.path ?? 'none'}; profile phone used: ${loc.phone}`)
    out(`  localPhone       ${JSON.stringify(localPhoneDefect({ pages: site.pages, locations: [loc], locationPages: lp }))}`)
    const wrong = localPhoneDefect({ pages: site.pages, locations: [{ ...loc, phone: '(212) 867-5309' }], locationPages: lp })
    check(wrong.status === 'found', `${site.host}: a profile phone the site does not show is found`)
    const dup = duplicatesDefect(site.pages, [loc])
    out(`  duplicatePages   ${JSON.stringify(dup)}`)
    out(`  thinLocationPage ${JSON.stringify(thinLocationDefect([loc], lp))}`)
    out(`  missingSchema    ${JSON.stringify(missingSchemaDefect(site.pages, [loc], lp))}`)
    out(`  testPages        ${JSON.stringify(testPagesDefect(site.pages.map(p => ({ path: p.path, page: p })), [loc]))}`)
    const cands = pickBookingLinks(site.pages)
    out(`  booking links    ${cands.map(c => `${c.url} (on ${c.foundOnPath}, ${c.pages} pages)`).join(' | ')}`)
    check(cands.length > 0, `${site.host}: booking links found`)
    if (browser && cands.length) await openGolden(site, cands.slice(0, 2).map(c => c.url))
  }
}

async function openGolden(site: Site, urls: string[]): Promise<void> {
  try {
    const results = await chromeOpener()(urls)
    results.forEach(r => out(`  browser open     ${r.url} -> ${r.finalUrl} status ${r.httpStatus} error ${r.errorText ?? 'none'} inconclusive ${r.inconclusive}`))
    out(`  brokenBooking    ${JSON.stringify(bookingDefect(pickBookingLinks(site.pages).slice(0, 2), results, site.host))}`)
    check(results.length === urls.length, `${site.host}: every booking link was opened in Chrome`)
  } catch (e) {
    check(false, `${site.host}: Chrome could not open the links (${(e as Error).message})`)
  }
}

function planted(): void {
  out('\n== planted defects')
  const loc = (id: string, city: string, phone: string): LocationRef => ({ id, city, region: 'Texas', phone })
  const locs = [loc('houston', 'Houston', '(713) 783-2000'), loc('colleyville', 'Colleyville', '(817) 424-4300'), loc('mckinney', 'McKinney', '(817) 934-1200')]
  const wrongPhone = ['(833) 456-9633']
  const pages = [
    page('/', { phones: wrongPhone }), page('/houston/', { phones: wrongPhone, words: 1200 }), page('/colleyville/', { phones: wrongPhone, words: 321, headings: ['Colleyville, Texas'] }),
    page('/mckinney/', { phones: wrongPhone, words: 1100 }),
    page('/laser-fungus-removal-houston/', { bodyHash: 'same', title: 'Fungus' }), page('/laser-fungus-removal-houston-2/', { bodyHash: 'same', title: 'Fungus 2' }),
    page('/home-2/', { bodyHash: '/', title: '/' }), page('/thank-you/', { words: 20 }),
  ]
  const lp = findLocationPages(locs, pages)
  check(['houston', 'colleyville', 'mckinney'].every(id => lp.get(id)?.path === `/${id}/`), 'location pages found by path')
  const phone = localPhoneDefect({ pages, locations: locs, locationPages: lp })
  check(phone.status === 'found' && phone.evidence?.sitePhone === '(833) 456-9633' && phone.evidence.pagesWithLocalPhones === 0, 'localPhone found: three pages show only the main number')
  const dup = duplicatesDefect(pages, locs)
  check(dup.status === 'found' && dup.evidence?.locationId === 'houston' && dup.evidence.example?.identicalText === true && dup.evidence.treatmentsWithDuplicates === 1, 'duplicatePages found: houston -2 page with identical text')
  const thin = thinLocationDefect(locs, lp)
  check(thin.status === 'found' && thin.evidence?.locationId === 'colleyville' && thin.evidence.onlyHeading === 'Colleyville, Texas' && thin.evidence.othersAbove?.words === 1100, 'thinLocationPage found: colleyville 321 words, one heading, others above 1,000')
  const schema = missingSchemaDefect([...pages, page('/category/blog/', { localBusinessTypes: ['LocalBusiness'] })], locs, lp)
  check(schema.status === 'found' && schema.evidence?.locationPagesWithSchema === 0 && schema.evidence.pagesWithLocalBusinessKind === 'blog category pages', 'missingSchema found: only a blog category page has LocalBusiness')
  const withSchema = pages.map(p => (p.path === '/colleyville/' || p.path === '/houston/' || p.path === '/mckinney/') ? { ...p, localBusinessTypes: ['MedicalBusiness'] } : p)
  check(missingSchemaDefect(withSchema, locs, findLocationPages(locs, withSchema)).status === 'clear', 'missingSchema clear when every location page has it')
  const entries = ['/test-form/', '/test-calculator/', '/utm-test/', '/elementor-6388/', '/home-2/', '/colleyvillle/', '/testimonials/', '/latest-news/', '/thank-you-one/', '/thank-you-two/', '/about/'].map(p => ({ path: p, page: null }))
  const tp = testPagesDefect(entries, locs)
  const kinds = new Map((tp.evidence?.items ?? []).map(i => [i.path, i.kind]))
  check(tp.status === 'found' && kinds.get('/test-form/') === 'test' && kinds.get('/utm-test/') === 'test' && kinds.get('/elementor-6388/') === 'test' && kinds.get('/home-2/') === 'homepage-copy' && kinds.get('/colleyvillle/') === 'typo' && tp.evidence?.thankYouCount === 2, 'testPages found with the Spec kinds, two thank-you pages counted apart')
  check(!kinds.has('/testimonials/') && !kinds.has('/latest-news/') && !kinds.has('/about/'), 'testimonials, latest-news and about are not test pages')
  check(testPagesDefect([{ path: '/', page: null }, { path: '/about/', page: null }], locs).status === 'clear', 'testPages clear for a clean sitemap')
  check(thinLocationDefect(locs, findLocationPages(locs, [])).status === 'unchecked' && localPhoneDefect({ pages: [], locations: locs, locationPages: findLocationPages(locs, []) }).status === 'unchecked', 'defects are unchecked, not clear, when no location page exists')
  const jsOnly = pages.map(p => p.path === '/colleyville/' ? { ...p, status: 'needs-js' as const } : p)
  check(thinLocationDefect(locs, findLocationPages(locs, jsOnly)).evidence?.locationId !== 'colleyville', 'a JavaScript-only page is not judged thin')
}

// Bugs 3 and 6a (log BUGS): thank-you pages only, and a homepage that must not stand in for a location page.
function bugRegressions(): void {
  out('\n== BUGS: thank-you-only sitemap and no-profile homepage')
  const loc = (hasProfile: boolean): LocationRef => ({ id: 'columbus', city: 'Columbus', region: 'Ohio', phone: null, hasProfile })
  const home = page('/', { words: 124, headings: ['Columbus Pregnancy Massage'] })
  const withProfile = thinLocationDefect([loc(true)], findLocationPages([loc(true)], [home]))
  check(withProfile.status === 'found' && withProfile.evidence?.words === 124, 'with a Google profile a single-location homepage is judged as the location page (124 words, thin)')
  const lp = findLocationPages([loc(false)], [home])
  const noProfile = thinLocationDefect([loc(false)], lp)
  check(lp.get('columbus') === null && noProfile.status === 'unchecked' && /no profile links to a location page/.test(noProfile.note ?? ''), `with no Google profile the homepage is not a location page: thinLocationPage unchecked with a note (${noProfile.note})`)
  const byPath = findLocationPages([loc(false)], [home, page('/columbus/', { words: 900 })])
  check(byPath.get('columbus')?.path === '/columbus/', 'a page whose path is the city is still found without a profile')
  const thanks = testPagesDefect(['/', '/about/', '/thank-you/', '/thank-you-booking/'].map(p => ({ path: p, page: null })), [loc(false)])
  check(thanks.status === 'found' && thanks.evidence?.items.length === 0 && thanks.evidence.thankYouCount === 2 && thanks.evidence.thankYouPaths?.join(',') === '/thank-you/,/thank-you-booking/', 'thank-you pages in the sitemap are found (the Spec counts them with the pages that should not be public) with their paths, and no test items')
}

function judgements(): void {
  out('\n== judging a loaded page')
  const base = { url: 'https://x.test/booking/', finalUrl: 'https://tenant.example/err', title: '', navError: null }
  const tenant = judgePage({ ...base, httpStatus: 200, text: 'Redirect Error.\nTenant Not provided.' })
  check(tenant.errorText === 'Redirect Error.' && !tenant.inconclusive, 'a short page that prints "Redirect Error" is broken')
  check(judgePage({ ...base, httpStatus: 404, text: '' }).errorText === 'HTTP 404', 'HTTP 404 with no text is broken')
  check(judgePage({ ...base, httpStatus: 200, text: 'Book your visit\nChoose a service\nPick a time' }).errorText === null, 'a working booking page is clean')
  check(judgePage({ ...base, httpStatus: 403, title: 'Just a moment...', text: 'Checking your browser before accessing' }).inconclusive, 'a bot wall is inconclusive, never broken and never bypassed')
  check(judgePage({ ...base, httpStatus: null, text: '', navError: 'net::ERR_NAME_NOT_RESOLVED' }).errorText !== null, 'a domain that does not resolve is broken')
  check(judgePage({ ...base, httpStatus: null, text: '', navError: 'net::ERR_CONNECTION_RESET' }).inconclusive, 'a connection reset is inconclusive')
}

async function localBrowser(browser: boolean): Promise<void> {
  if (!browser) return out('\n== local browser check skipped (--no-browser)')
  out('\n== browser against a local server')
  const server = http.createServer((req, res) => {
    if (req.url === '/redirect') { res.writeHead(302, { Location: '/tenant' }); return res.end() }
    if (req.url === '/gone') { res.writeHead(404, { 'Content-Type': 'text/html' }); return res.end('<html><body><h1>Nothing here</h1></body></html>') }
    const body = req.url === '/tenant' ? '<h2>Redirect Error.</h2><p>Tenant Not provided.</p>' : '<h1>Book a visit</h1><p>Pick a service and a time for your appointment with us.</p>'
    res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(`<html><body>${body}</body></html>`)
  })
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r))
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  try {
    const [ok, forward, gone] = await chromeOpener()([`${base}/ok`, `${base}/redirect`, `${base}/gone`])
    check(ok.errorText === null && ok.httpStatus === 200, `clean page opens with 200 (got ${ok.httpStatus}, ${ok.errorText})`)
    check(forward.errorText === 'Redirect Error.' && forward.finalUrl === `${base}/tenant`, `a redirect that lands on an error page is broken, final url recorded (${forward.finalUrl}, ${forward.errorText})`)
    check(gone.errorText !== null && gone.httpStatus === 404, `a 404 is broken (${gone.httpStatus}, ${gone.errorText})`)
    const d = bookingDefect([{ url: `${base}/redirect`, foundOnPath: '/membership-programs/', pages: 1 }], [forward], '127.0.0.1')
    check(d.status === 'found' && d.evidence?.openedInBrowser === true && d.evidence.errorText === 'Redirect Error.', 'bookingDefect found with typed evidence')
  } catch (e) {
    check(false, `Chrome run failed: ${(e as Error).message}`)
  } finally {
    server.close()
  }
}

function fetched(url: string, over: Partial<Fetched>): Fetched {
  return { url, finalUrl: url, httpStatus: 200, contentType: 'text/html', bytes: Buffer.from(''), failure: null, ...over }
}

async function crawlRules(): Promise<void> {
  out('\n== polite crawl rules')
  const r = parseRobots('User-agent: *\nDisallow: /private/\nAllow: /private/ok\nCrawl-delay: 3\nSitemap: https://a.test/s.xml\n\nUser-agent: SiteAudit\nDisallow: /nope\nCrawl-delay: 5')
  check(r.crawlDelaySec === 5 && !robotsAllows(r, '/nope/x') && robotsAllows(r, '/private/'), 'robots: our own group wins over *, crawl-delay read')
  const star = parseRobots('User-agent: *\nDisallow: /private/\nAllow: /private/ok\nDisallow: /*.pdf$')
  check(!robotsAllows(star, '/private/a') && robotsAllows(star, '/private/ok') && !robotsAllows(star, '/x/y.pdf') && robotsAllows(star, '/x/y.pdfs'), 'robots: longest match, wildcard and end anchor')
  check(parseSitemap('<sitemapindex><sitemap><loc>https://a.test/p1.xml</loc></sitemap></sitemapindex>').kind === 'index', 'sitemap index recognised')
  const xml: Record<string, string> = {
    'https://a.test/i.xml': '<sitemapindex><sitemap><loc>https://a.test/p1.xml</loc></sitemap><sitemap><loc>https://a.test/p2.xml</loc></sitemap></sitemapindex>',
    'https://a.test/p1.xml': '<urlset><url><loc>https://a.test/1</loc></url><url><loc>https://a.test/2?a=1&amp;b=2</loc></url></urlset>',
    'https://a.test/p2.xml': '<urlset><url><loc>https://a.test/3</loc></url><url><loc>https://a.test/1</loc></url></urlset>',
  }
  const walk = await walkSitemaps(['https://a.test/i.xml'], async u => xml[u] ?? null, 2)
  check(walk.urls.length === 2 && walk.totalFound === 3 && walk.urls[1] === 'https://a.test/2?a=1&b=2', 'nested sitemaps walked, capped at 2 of 3 distinct URLs, entities decoded')
  const clock = { t: 0 }
  const live = { now: 0, max: 0 }
  const get: Getter = async u => { live.now++; live.max = Math.max(live.max, live.now); clock.t += 0; await Promise.resolve(); live.now--; return fetched(u, {}) }
  const urls = Array.from({ length: 10 }, (_, i) => `https://a.test/${i}`)
  const run = await crawlUrls(urls, get, f => page(new URL(f.url).pathname), { delayMs: 3000, concurrency: 2, budgetMs: 1e9, now: () => clock.t, sleep: async ms => { clock.t += ms } })
  check(run.pages.length === 10 && (smallestGapMs(run.startTimes) ?? 0) >= 3000, `crawl-delay 3 s kept across two workers (smallest gap ${smallestGapMs(run.startTimes)} ms)`)
  const slow: Getter = async u => { live.now++; live.max = Math.max(live.max, live.now); await new Promise(r => setTimeout(r, 15)); live.now--; return fetched(u, {}) }
  live.max = 0
  await crawlUrls(urls, slow, f => page(new URL(f.url).pathname), { delayMs: 0, concurrency: 2, budgetMs: 1e9 })
  check(live.max === 2, `concurrency is 2 (max in flight ${live.max})`)
  const wall: Getter = async u => fetched(u, { httpStatus: u.endsWith('/3') ? 403 : 200, bytes: Buffer.from(u.endsWith('/3') ? '<title>Just a moment...</title>cf-chl' : '<p>hi</p>') })
  const walled = await crawlUrls(urls, wall, f => factsFromResponse(f.url, f.finalUrl, f.httpStatus, f.contentType, f.bytes.toString()), { delayMs: 0, concurrency: 1, budgetMs: 1e9 })
  check(walled.stopped?.reason === 'bot-wall' && walled.attempted === 4, `a bot wall stops the crawl at once (attempted ${walled.attempted})`)
  const rate = await crawlUrls(urls, async u => fetched(u, { httpStatus: 429 }), () => page('/'), { delayMs: 0, concurrency: 2, budgetMs: 1e9 })
  check(rate.stopped?.reason === 'rate-limited' && rate.attempted <= 2, 'HTTP 429 stops the crawl')
}

async function endToEnd(): Promise<void> {
  out('\n== collectWebsite end to end on a fake host serving the golden pages')
  const site = loadSite('www.trianglecrc.com', 'www.trianglecrc.com')
  const idx = JSON.parse(fs.readFileSync(path.join(GOLDEN, 'www.trianglecrc.com/pages/index.json'), 'utf8')) as Array<{ file: string; url: string }>
  const html = new Map(idx.map(p => [p.url, fs.readFileSync(path.join(GOLDEN, 'www.trianglecrc.com/pages', p.file), 'utf8')]))
  const sitemap = `<urlset>${[...html.keys(), 'https://www.trianglecrc.com/test-form/', 'https://www.trianglecrc.com/private/x'].map(u => `<url><loc>${u}</loc></url>`).join('')}</urlset>`
  const ctx = ctxFor(site, { id: 'raleigh', city: 'Raleigh', region: 'North Carolina', phone: '(919) 792-8682' })
  const serve = (cfg: { robots: string; blockAt?: string }): Getter => async u => {
    const p = new URL(u).pathname
    if (p === '/robots.txt') return fetched(u, { contentType: 'text/plain', bytes: Buffer.from(cfg.robots) })
    if (p === '/sitemap.xml') return fetched(u, { contentType: 'application/xml', bytes: Buffer.from(sitemap) })
    if (cfg.blockAt && p === cfg.blockAt) return fetched(u, { httpStatus: 403, bytes: Buffer.from('<title>Just a moment...</title> cf-chl') })
    const body = html.get(u)
    return body ? fetched(u, { bytes: Buffer.from(body) }) : fetched(u, { httpStatus: 404, bytes: Buffer.from('<title>Not found</title>') })
  }
  const robots = 'User-agent: *\nDisallow: /private/\nCrawl-delay: 0.05\nSitemap: https://www.trianglecrc.com/sitemap.xml'
  const res = await collectWebsite(ctx, { get: serve({ robots }), openLinks: null })
  if (res.status !== 'ok') return check(false, `expected ok, got unavailable: ${res.status === 'unavailable' ? res.reason : ''}`)
  out(`  sitemap ${JSON.stringify(res.sitemap)}`)
  check(res.sitemap.urlsInSitemap === 10 && res.sitemap.pagesFetched === html.size && res.sitemap.crawlDelayRespected, 'sitemap counts: 10 URLs found, /private/x skipped by robots, 404 test page not counted as fetched')
  check(res.defects.testPages.status === 'found' && res.defects.testPages.evidence?.items.some(i => i.path === '/test-form/') === true, '/test-form/ (404 in the sitemap) is still reported as a test page')
  check(res.defects.brokenBooking.status === 'unchecked' && res.defects.brokenBooking.note !== null, 'booking is unchecked with a note when no browser is provided')
  check(res.defects.duplicatePages.status === 'found', 'trianglecrc /services and its long-named twin are duplicates (identical text)')
  for (const [k, d] of Object.entries(res.defects)) out(`  ${k.padEnd(17)} ${d.status}${d.note ? ` (${d.note})` : ''}`)
  const early = await collectWebsite(ctx, { get: serve({ robots, blockAt: '/raleigh-chiropractor-acupuncture-postpartum-rehabilitation-services' }), openLinks: null, concurrency: 1 })
  check(early.status === 'unavailable' && /bot wall/.test(early.reason), `a bot wall early in the crawl gives unavailable: ${early.status === 'unavailable' ? early.reason : 'ok?'}`)
  const late = await collectWebsite(ctx, { get: serve({ robots, blockAt: '/services' }), openLinks: null, concurrency: 1 })
  check(late.status === 'ok' && late.sitemap.pagesFetched < html.size && late.sitemap.pagesFetched >= html.size / 2, `a bot wall late in the crawl keeps the pages read so far and reports the honest count (${late.status === 'ok' ? late.sitemap.pagesFetched : 'unavailable'} of ${html.size})`)
  // Coarse pacing (200 ms a page, 1.25 s budget): machine jitter of a few tens of ms cannot move the page count out of 5 to 7 of 8.
  const slowRobots = robots.replace('Crawl-delay: 0.05', 'Crawl-delay: 0.2')
  const slow = await collectWebsite(ctx, { get: serve({ robots: slowRobots }), openLinks: null, concurrency: 1, budgetMs: 1250 })
  const stopped = slow.status === 'ok' ? slow.sitemap : null
  check(stopped !== null && stopped.stoppedEarly?.reason === 'the time budget ran out' && stopped.pagesFetched < html.size && stopped.pagesFetched >= 5, `a crawl that stops on the time budget sets sitemap.stoppedEarly and keeps the honest count (${stopped?.pagesFetched ?? 'unavailable'} of ${html.size}, ${stopped?.stoppedEarly?.reason ?? 'no reason'})`)
  check(late.status === 'ok' && /bot wall appeared at \/services/.test(late.sitemap.stoppedEarly?.reason ?? ''), `a wall late in the crawl also sets stoppedEarly (${late.status === 'ok' ? late.sitemap.stoppedEarly?.reason : ''})`)
  check(res.sitemap.stoppedEarly === undefined, 'a complete crawl sets no stoppedEarly')
  const reset: Getter = async u => fetched(u, { httpStatus: null, failure: 'the server reset the connection (during the TLS handshake or the request) (ECONNRESET)' })
  const dead = await collectWebsite(ctx, { get: reset, openLinks: null })
  check(dead.status === 'unavailable' && /reset/.test(dead.reason), 'a reset host gives unavailable with the real reason, never clean')
  const forbidden = await collectWebsite(ctx, { get: async u => fetched(u, { httpStatus: 403, bytes: Buffer.from('Forbidden') }), openLinks: null })
  check(forbidden.status === 'unavailable' && /403/.test(forbidden.reason), 'a 403 on robots.txt is a refusal: unavailable, not bypassed')
}

async function glow(): Promise<void> {
  out('\n== glowmedspa.com: one robots.txt request to confirm it is still unreachable (no bypass)')
  const site: Site = { host: 'glowmedspa.com', url: 'https://glowmedspa.com', pages: [] }
  const res = await collectWebsite(ctxFor(site, { id: 'houston', city: 'Houston', region: 'Texas', phone: '(713) 783-2000' }), { openLinks: null })
  out(`  result: ${JSON.stringify(res)}`)
  check(res.status === 'unavailable' || res.status === 'ok', 'glow returns a section (unavailable with a reason today, or ok if it came back)')
  if (res.status === 'ok') out('  NOTE: glowmedspa.com answered this time; the full crawl ran.')
}

function expectedShape(): void {
  out('\n== shape against expected.json website')
  const exp = JSON.parse(fs.readFileSync(path.join(ROOT, 'seo-report/golden/glow/expected.json'), 'utf8')) as { website: { defects: Record<string, { status: string }> } }
  out(`  expected statuses: ${Object.entries(exp.website.defects).map(([k, v]) => `${k}=${v.status}`).join(', ')}`)
  out('  Spec values for Glow (118 pages, 10 duplicate treatments, 321 words, 6 test pages) need glowmedspa.com, which resets TLS from this machine; the planted run above reproduces each evidence shape.')
}

async function main(): Promise<void> {
  const browser = !process.argv.includes('--no-browser')
  await goldenSites(browser)
  planted()
  bugRegressions()
  judgements()
  await localBrowser(browser)
  await crawlRules()
  await endToEnd()
  if (!process.argv.includes('--no-live')) await glow()
  expectedShape()
  out(failures.length ? `\nFAILED (${failures.length}):\n${failures.map(f => ` - ${f}`).join('\n')}` : '\nall checks passed')
  process.exit(failures.length ? 1 : 0)
}

main().catch(e => { out(`crashed: ${(e as Error).stack ?? String(e)}`); process.exit(1) })
