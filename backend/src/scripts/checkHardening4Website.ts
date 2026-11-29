import { collectWebsite } from '../report/collect/website'
import type { CollectContext } from '../report/collect/context'
import { fetchOpener, netErrorName } from '../report/collect/website/fetchOpener'
import { judgePage } from '../report/collect/website/browser'
import { bookingDefect } from '../report/collect/website/defects/bookingLinks'
import { duplicatesDefect } from '../report/collect/website/defects/duplicates'
import { localPhoneDefect } from '../report/collect/website/defects/localPhone'
import { missingSchemaDefect } from '../report/collect/website/defects/missingSchema'
import { discover } from '../report/collect/website/discover'
import { makeGetter } from '../report/collect/website/http'
import type { Fetched, Getter } from '../report/collect/website/http'
import { factsFromResponse } from '../report/collect/website/pageFacts'
import { walkSitemaps } from '../report/collect/website/sitemap'
import type { LocationRef, PageFacts } from '../report/collect/website/types'

// Usage: npx tsx src/scripts/checkHardening4Website.ts
// Offline checks for the website half: how a failed link fetch is judged, truncated pages and sitemaps,
// the phone match, sitemap limits, duplicate pages, and the wording of a robots.txt that blocks everything.

const fails: string[] = []
const check = (ok: boolean, what: string): void => { if (!ok) fails.push(what); process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${what}\n`) }

const HOST = 'https://glowmedspa.com'
const loc = (over: Partial<LocationRef> = {}): LocationRef => ({ id: 'houston', city: 'Houston', region: 'Texas', phone: '(713) 783-2000', hasProfile: true, ...over })

function ctxFor(): CollectContext {
  const l = { id: 'houston', label: 'Houston', city: 'Houston', region: 'Texas', address: null, phone: '(713) 783-2000', profileUrl: null, latitude: 0, longitude: 0, cid: '1', profileTitle: 'Glow', serpLocationName: 'Houston,Texas,United States' }
  return { company: { name: 'Glow MedSpa', domain: 'glowmedspa.com', url: HOST }, locations: [l], treatments: [], session: { callStructured: async (): Promise<never> => { throw new Error('no OpenSEO here') } }, now: () => '2026-11-16T00:00:00.000Z' }
}

interface Doc { status?: number; body: string; contentType?: string; truncated?: boolean }

function getterFor(docs: Record<string, Doc>): Getter {
  return async url => {
    const d = docs[url]
    const base: Fetched = { url, finalUrl: url, httpStatus: 404, contentType: 'text/plain', bytes: Buffer.from('not found'), failure: null }
    return d ? { ...base, httpStatus: d.status ?? 200, contentType: d.contentType ?? 'text/html', bytes: Buffer.from(d.body), ...(d.truncated ? { truncated: true } : {}) } : base
  }
}

const words = (seed: string, n: number): string => Array.from({ length: n }, (_, i) => `${seed}${i}`).join(' ')
const html = (title: string, body: string, extra = ''): string => `<html><head><title>${title}</title>${extra}</head><body><main><h1>${title}</h1><p>${body}</p></main></body></html>`
const sitemapOf = (paths: string[]): string => `<urlset>${paths.map(p => `<url><loc>${HOST}${p}</loc></url>`).join('')}</urlset>`

const realFetch = globalThis.fetch
function stubFetch(impl: (url: string) => Promise<Response>): void { globalThis.fetch = (async (u: string) => impl(String(u))) as unknown as typeof fetch }
const restore = (): void => { globalThis.fetch = realFetch }
const netError = (code: string): TypeError => Object.assign(new TypeError('fetch failed'), { cause: { code } })

async function linkCases(): Promise<void> {
  check(netErrorName('ECONNRESET') === 'net::ERR_CONNECTION_RESET', 'ECONNRESET is named a connection reset, not a TLS failure')
  const base = { url: 'https://x.test/book', finalUrl: null, httpStatus: null, title: '', text: '' }
  for (const code of ['ECONNRESET', 'EAI_AGAIN', 'EPROTO', 'ETIMEDOUT']) {
    const j = judgePage({ ...base, navError: netErrorName(code) })
    check(j.inconclusive && j.errorText === null, `${code} from a plain request is not judged broken`)
  }
  for (const code of ['ENOTFOUND', 'CERT_HAS_EXPIRED', 'DEPTH_ZERO_SELF_SIGNED_CERT']) {
    const j = judgePage({ ...base, navError: netErrorName(code) })
    check(!j.inconclusive && j.errorText !== null, `${code} is a hard failure a visitor would see`)
  }
  stubFetch(async () => { throw netError('ENOTFOUND') })
  const [dead] = await fetchOpener()(['https://gone.test/book'])
  check(dead.errorText !== null && !/chrome/i.test(dead.errorText), 'a fetch failure does not say Chrome opened the page')
  const d = bookingDefect([{ url: 'https://gone.test/book', foundOnPath: '/', pages: 1 }], [dead], 'glowmedspa.com')
  check(d.status === 'found' && d.evidence?.openedInBrowser === false, 'a link checked by a plain request is not reported as opened in a browser')
  stubFetch(async () => { throw netError('ECONNRESET') })
  const [reset] = await fetchOpener()(['https://reset.test/book'])
  check(reset.inconclusive && reset.errorText === null, 'a reset link is inconclusive end to end')
  restore()
}

async function truncationCases(): Promise<void> {
  stubFetch(async () => new Response(Buffer.alloc(1_000_000, 97), { status: 200, headers: { 'content-type': 'text/html' } }))
  const big = await makeGetter(5000)('https://big.test/')
  check(big.truncated === true && big.bytes.length === 900_000, 'a page over the cap is flagged truncated')
  stubFetch(async () => new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html' } }))
  const small = await makeGetter(5000)('https://small.test/')
  check(!small.truncated, 'a small page is not flagged')
  restore()

  const cut: PageFacts = { ...factsFromResponse(`${HOST}/houston/`, `${HOST}/houston/`, 200, 'text/html', html('Houston', words('a', 200))), truncated: true }
  const l = loc()
  const schema = missingSchemaDefect([cut], [l], new Map([['houston', cut]]))
  check(schema.status === 'unchecked', 'a truncated location page is not reported as missing LocalBusiness schema')
  const phone = localPhoneDefect({ pages: [cut], locations: [l], locationPages: new Map([['houston', cut]]) })
  check(phone.status === 'unchecked', 'a truncated location page is not reported as missing the profile phone')

  const docs: Record<string, Doc> = {
    [`${HOST}/robots.txt`]: { body: `User-agent: *\nCrawl-delay: 0.01\nSitemap: ${HOST}/sitemap.xml`, contentType: 'text/plain' },
    [`${HOST}/sitemap.xml`]: { body: sitemapOf(['/', '/houston/']), contentType: 'application/xml' },
    [`${HOST}/`]: { body: html('Home', words('h', 200)) },
    [`${HOST}/houston/`]: { body: html('Houston', words('x', 200)), truncated: true },
  }
  const s = await collectWebsite(ctxFor(), { fetcher: 'direct', get: getterFor(docs), isPublic: async () => true, openLinks: null, apifyToken: '' })
  check(s.status === 'ok' && s.defects.missingSchema.status !== 'found' && s.defects.localPhone.status !== 'found', 'a collected site with a truncated location page reports no false missing findings')

  const notes: string[] = []
  const bigMap = { ...docs, [`${HOST}/sitemap.xml`]: { body: sitemapOf(['/', '/houston/']), contentType: 'application/xml', truncated: true } }
  const t = await discover(HOST, getterFor(bigMap), 500, { isPublic: async () => true })
  check(t.ok && (t as { truncatedSitemaps?: string[] }).truncatedSitemaps?.length === 1, 'a truncated sitemap is flagged by discovery')
  await collectWebsite(ctxFor(), { fetcher: 'direct', get: getterFor(bigMap), isPublic: async () => true, openLinks: null, apifyToken: '', note: n => notes.push(n) })
  check(notes.some(n => /sitemap/i.test(n) && /part|floor|cut|too large/i.test(n)), 'the report is told the sitemap count is a floor')
}

function phoneCase(): void {
  const l = loc()
  const phones = Array.from({ length: 7 }, (_, i) => `(8${i}0) 555-01${i}0`).map(p => p.replace('555', '456')).concat('(713) 783-2000')
  const p: PageFacts = { ...factsFromResponse(`${HOST}/houston/`, `${HOST}/houston/`, 200, 'text/html', html('Houston', words('a', 200))), phones }
  const r = localPhoneDefect({ pages: [p], locations: [l], locationPages: new Map([['houston', p]]) })
  check(r.status === 'clear', 'the profile phone is found among all phones on the page, not only the first six')
}

async function sitemapCases(): Promise<void> {
  const kids = Array.from({ length: 35 }, (_, i) => `${HOST}/s${i}.xml`)
  const fetchXml = async (u: string): Promise<string | null> => (u.endsWith('index.xml') ? `<sitemapindex>${kids.map(k => `<sitemap><loc>${k}</loc></sitemap>`).join('')}</sitemapindex>` : `<urlset><url><loc>${u}.page</loc></url></urlset>`)
  const walk = await walkSitemaps([`${HOST}/index.xml`], fetchXml, 1000)
  check(walk.sitemapsRead.length <= 30 && ((walk as { sitemapsSkipped?: number }).sitemapsSkipped ?? 0) > 0, 'sitemaps left unread at the limit are counted, not dropped silently')

  const docs: Record<string, Doc> = {
    [`${HOST}/robots.txt`]: { body: `User-agent: *\nCrawl-delay: 0.01\nSitemap: ${HOST}/index.xml`, contentType: 'text/plain' },
    [`${HOST}/index.xml`]: { body: `<sitemapindex><sitemap><loc>${HOST}/ok.xml</loc></sitemap><sitemap><loc>${HOST}/bad.xml</loc></sitemap></sitemapindex>`, contentType: 'application/xml' },
    [`${HOST}/ok.xml`]: { body: sitemapOf(['/', '/houston/']), contentType: 'application/xml' },
  }
  const d = await discover(HOST, getterFor(docs), 500, { isPublic: async () => true })
  check(d.ok && ((d as { sitemapsFailed?: string[] }).sitemapsFailed?.length ?? 0) === 1, 'discovery reports a sitemap that could not be read')
  const notes: string[] = []
  await collectWebsite(ctxFor(), { fetcher: 'direct', get: getterFor({ ...docs, [`${HOST}/`]: { body: html('Home', words('h', 200)) }, [`${HOST}/houston/`]: { body: html('Houston', words('x', 200)) } }), isPublic: async () => true, openLinks: null, apifyToken: '', note: n => notes.push(n) })
  check(notes.some(n => /sitemap/i.test(n) && /could not be read|unread/i.test(n)), 'the report is told a sitemap could not be read')
}

function duplicateCases(): void {
  const page = (path: string, title: string, body: string): PageFacts => factsFromResponse(`${HOST}${path}`, `${HOST}${path}`, 200, 'text/html', html(title, body))
  const siteWide = ['/a/', '/b/', '/c/'].map((p, i) => page(p, 'Glow MedSpa', words(`u${i}x`, 150)))
  check(duplicatesDefect(siteWide, [loc()]).status === 'clear', 'pages sharing only a site-wide title are not duplicates')
  const shared = words('same', 150)
  const near = [page('/houston/laser/', 'Laser Hair Removal', shared), page('/dallas/laser/', 'Laser Hair Removal', shared.replace('same0', 'other'))]
  check(duplicatesDefect(near, [loc()]).status === 'found', 'pages with one title and a near-identical body are still duplicates')
}

async function robotsCase(): Promise<void> {
  const docs: Record<string, Doc> = {
    [`${HOST}/robots.txt`]: { body: `User-agent: *\nDisallow: /\nSitemap: ${HOST}/sitemap.xml`, contentType: 'text/plain' },
    [`${HOST}/sitemap.xml`]: { body: sitemapOf(['/', '/houston/', '/dallas/']), contentType: 'application/xml' },
  }
  const s = await collectWebsite(ctxFor(), { fetcher: 'direct', get: getterFor(docs), isPublic: async () => true, openLinks: null, apifyToken: '' })
  const reason = s.status === 'unavailable' ? s.reason : ''
  check(s.status === 'unavailable' && /robots/i.test(reason) && !/None of the 0|could not be fetched/.test(reason), `robots.txt that blocks everything gives a plain reason (${reason.slice(0, 110)})`)
}

async function main(): Promise<void> {
  try {
    await linkCases()
    await truncationCases()
    phoneCase()
    await sitemapCases()
    duplicateCases()
    await robotsCase()
  } finally { restore() }
  process.stdout.write(fails.length ? `\nFAIL ${fails.length} checks:\n${fails.map(f => `  - ${f}`).join('\n')}\n` : '\nPASS all checks\n')
  process.exit(fails.length ? 1 : 0)
}

main().catch(e => { process.stdout.write(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}\n`); process.exit(1) })
