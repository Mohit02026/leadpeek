import { isOk } from '../types'
import { endSentence, listAnd, plural, shortDate } from './format'
import { placesLine, type Ctx } from './ctx'

// The Source line printed in each page's footer: fixed wording built from the
// tools the run listed, the run date and which sections returned data. Caveats
// that depend on the run come from meta.caveats for that page and are appended.

const caveatsFor = (c: Ctx, page: number): string[] => c.d.meta.caveats.filter(x => x.page === page).map(x => x.text)
const withCaveats = (c: Ctx, page: number, base: string, extra: string[] = []): string =>
  [base, ...caveatsFor(c, page), ...extra].join(' ')

function p2(c: Ctx): string {
  const d = c.d
  const parts: string[] = []
  if (isOk(d.profiles)) parts.push('Google Business Profiles')
  if (isOk(d.standing)) parts.push('Google and Google Maps results')
  if (isOk(d.aiCheck)) parts.push('AI answers')
  const head = parts.length ? `Source: ${listAnd(parts)} via ${c.via}, ${c.date}.` : `Source: ${c.via}, ${c.date}.`
  const vol = isOk(d.volumes) ? ' Search volume: Google Ads estimates via OpenSEO.' : ''
  const site = isOk(d.website) ? ` ${siteSentence(c)}` : ''
  return withCaveats(c, 2, head + vol + site)
}

function siteSentence(c: Ctx): string {
  const w = c.d.website
  if (!isOk(w)) return ''
  const { pagesFetched, urlsInSitemap } = w.sitemap
  if (w.sitemap.sitemapSizeKnown === false) return `${pagesFetched} ${pagesFetched === 1 ? 'page' : 'pages'} of ${c.d.meta.company.domain} fetched ${c.date}.`
  const which = pagesFetched === urlsInSitemap ? 'All sitemap pages' : `${pagesFetched} of ${urlsInSitemap} sitemap ${urlsInSitemap === 1 ? 'page' : 'pages'}`
  return `${which} of ${c.d.meta.company.domain} fetched ${c.date}.`
}

function p3(c: Ctx): string {
  const s = c.d.standing
  const reads = s.status === 'ok' ? readsPhrase(c) : 'three reads'
  const door = `Source: ${c.via}, ${c.date}. Front door: Google Maps, mobile, from each location’s address.`
  // No city search was run: the line must not describe city columns the page does not show.
  const city = isOk(s) && !s.citySearches.length ? '' : ` City: Google desktop, city location, top 20; website column = best position across ${reads};`
  const base = `${door}${city} “Not ranked” = not in the results returned. A snapshot; positions move daily.`
  return withCaveats(c, 3, base)
}

function readsPhrase(c: Ctx): string {
  const s = c.d.standing
  const sizes = isOk(s) ? s.citySearches.map(r => r.websiteReads?.length ?? 0) : []
  const n = Math.max(0, ...sizes)
  const words = ['', 'one read', 'two reads', 'three reads', 'four reads', 'five reads']
  return n >= 2 ? words[n] : 'three reads'
}

function p4(c: Ctx): string {
  const g = c.d.grids
  if (!isOk(g)) return withCaveats(c, 4, `Source: ${c.via} local rank grid, ${c.date}.`)
  const base = `Source: ${c.via} local rank grid, “${g.search}”, 5×5, ${g.device}, ${c.date}.`
  const anyOff = g.grids.some(x => x.offViewColumns.some(Boolean))
  const fallback = anyOff && caveatsFor(c, 4).length === 0 ? ['Columns marked “off view” came back empty and are left out of the counts.'] : []
  return withCaveats(c, 4, base, fallback)
}

function p5(c: Ctx): string {
  const o = c.d.otherNames
  const base = `Source: Google Maps and Google results via ${c.via}, ${c.date}; backlink data via ${c.via}; AI answers via ${c.via} prompt explorer, ${c.date}.`
  const unconfirmed = isOk(o) ? o.items.filter(i => i.ownership === 'unconfirmed').map(i => i.name) : []
  const mentioned = caveatsFor(c, 5).some(t => /confirm/i.test(t))
  const extra = unconfirmed.length && !mentioned ? [`We have not confirmed who owns ${listAnd(unconfirmed)}.`] : []
  const notes = isOk(o) && o.notes ? [`Not completed: ${o.notes.join('; ')}.`] : []
  return withCaveats(c, 5, base, [...extra, ...notes])
}

function p6(c: Ctx): string {
  const s = c.d.standing
  const term = isOk(s) && s.doorSearches[0] ? `“${s.doorSearches[0].treatment}” ` : ''
  const many = c.d.meta.locations.length > 1
  return withCaveats(c, 6, `Source: Google Business Profiles via ${c.via}, ${c.date}. Competitors are the largest profile in ${many ? 'each location’s' : 'the location’s'} ${term}door search. Bars drawn to scale.`)
}

function p7(c: Ctx): string {
  const b = c.d.backlinks
  const filtered = isOk(b) && b.overview.spamFiltered ? ', spam-filtered,' : ''
  return withCaveats(c, 7, `Source: ${c.via} backlink overview for ${c.d.meta.company.domain}${filtered} and keyword volumes (Google Ads estimates), ${c.date}.`)
}

function p8(c: Ctx): string {
  const dropped = isOk(c.d.aiCheck) && c.d.aiCheck.dropped?.length ? [`Left out after a failed answer: ${listAnd(c.d.aiCheck.dropped)}.`] : []
  return withCaveats(c, 8, `Source: ${c.via} prompt explorer, ${c.date}. One answer per assistant through each model’s API with web search on. A sample, not a rate.`, dropped)
}

function p9(c: Ctx): string {
  const w = c.d.website
  if (!isOk(w)) return withCaveats(c, 9, `Source: ${c.d.meta.company.domain} sitemap, ${c.date}.`)
  const { pagesFetched: got, urlsInSitemap: all, crawlDelayRespected } = w.sitemap
  const unknownSize = w.sitemap.sitemapSizeKnown === false
  const urls = unknownSize ? `${got} ${plural(got, 'page', 'pages')}` : got === all ? `all ${all} ${plural(all, 'URL', 'URLs')}` : `${got} of ${all} ${plural(all, 'URL', 'URLs')}`
  const delay = crawlDelayRespected ? ' (crawl delay respected)' : ''
  const stop = w.sitemap.stoppedEarly ? ` The crawl stopped early: ${endSentence(w.sitemap.stoppedEarly.reason)}` : ''
  const b = w.defects.brokenBooking.evidence
  const opened = b?.openedInBrowser ? `; ${b.linkPath} opened in a browser ${c.date}` : ''
  const a = w.sitemap.audit
  const audit = !a ? '' : a.via === 'crawl'
    ? ` Audit notices from our own crawl of ${a.pages} ${plural(a.pages, 'page', 'pages')} (the site blocks the OpenSEO audit crawler).`
    : ` OpenSEO audit of ${a.pages} ${plural(a.pages, 'page', 'pages')} from ${shortDate(a.auditedOn)} (${a.reused ? 'reused' : 'new'}).`
  const base = `Source: ${urls} ${unknownSize ? 'of' : 'in'} the ${c.d.meta.company.domain} ${unknownSize ? 'site' : 'sitemap'} fetched ${c.date}${delay}${opened}.${stop}${audit} Phone numbers from your Google profiles via ${c.via}.`
  return withCaveats(c, 9, base)
}

function p13(c: Ctx): string {
  const m = c.d.meta
  const count = m.locations.length
  const where = `${placesLine(c)}`
  const lead = `Prepared ${c.dateLong} for ${m.company.name}${count ? `: ${where}` : ''}.`
  return withCaveats(c, 13, `${lead} All data collected with ${c.via} on ${c.date}. Rankings change daily; nothing here guarantees a future position.`)
}

export function sourceFor(c: Ctx, n: number): string {
  const sc = c.d.staticContent
  switch (n) {
    case 1: return sc.brand.footerLine
    case 2: return p2(c)
    case 3: return p3(c)
    case 4: return p4(c)
    case 5: return p5(c)
    case 6: return p6(c)
    case 7: return p7(c)
    case 8: return p8(c)
    case 9: return p9(c)
    case 10: return c.d.narrative.plan.protect
    case 11: return `${sc.brand.name} · ${sc.brand.domain}`
    case 12: return /^source/i.test(sc.proof.source) ? sc.proof.source : `Source: ${sc.proof.source}`
    default: return p13(c)
  }
}

