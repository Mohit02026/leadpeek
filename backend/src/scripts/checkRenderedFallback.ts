import { collectWebsite } from '../report/collect/website'
import type { WebsiteOptions } from '../report/collect/website'
import type { CollectContext } from '../report/collect/context'
import type { ActorInput, ActorRunner } from '../report/collect/website/apify'
import type { Getter } from '../report/collect/website/http'
import { factsFromHtml } from '../report/collect/website/pageFacts'
import { needsRenderedRead, withRenderedHomepage } from '../report/collect/website/renderedFallback'
import type { LocationRef, PageFacts } from '../report/collect/website/types'

// Usage: npx ts-node --transpile-only src/scripts/checkRenderedFallback.ts
// Offline: the browser re-read of a homepage that draws its phone in the browser. A fake Apify runner stands in for both reads.

let failed = 0
const check = (ok: boolean, label: string): void => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`)
  if (!ok) failed++
}

const PHONE = '(757) 223-5800'
const OTHER = '(804) 555-0199'
const loc = (phone: string | null): LocationRef => ({ id: 'newport-news', city: 'Newport News', region: 'Virginia', phone })

const SENTENCE = 'Relaxing spa treatments, facials and massage in a calm setting. Book a visit online today. '
const bodyWith = (extra: string): string => `<html><head><title>Numa Spa</title></head><body><main><h1>Numa Spa</h1><p>${SENTENCE.repeat(6)}</p>${extra}</main></body></html>`
const telLink = (phone: string): string => `<a href="tel:+1${phone.replace(/\D/g, '')}">${phone}</a>`

const page = (url: string, html: string, extra: Partial<PageFacts> = {}): PageFacts => ({ ...factsFromHtml(html, url, 200), ...extra })
const phoneHome = page('https://numaspa.com/', bodyWith(telLink(PHONE)))
const plainHome = page('https://numaspa.com/', bodyWith(''))
const blocked = (p: PageFacts): PageFacts => ({ ...p, status: 'blocked' })

function needsTests(): void {
  check(needsRenderedRead([phoneHome], [loc(PHONE)]) === false, 'a readable page shows the profile phone -> no browser read needed')
  check(needsRenderedRead([plainHome], [loc(PHONE)]) === true, 'no page shows any phone, a location has one -> browser read needed')
  check(needsRenderedRead([plainHome], [loc(null)]) === false, 'no location has a profile phone -> no browser read needed')
  check(needsRenderedRead([plainHome], []) === false, 'no locations at all -> no browser read needed')
  check(needsRenderedRead([blocked(phoneHome)], [loc(PHONE)]) === true, 'an unreadable page showing the phone is ignored -> browser read needed')
  check(needsRenderedRead([plainHome, page('https://numaspa.com/contact', bodyWith(telLink(PHONE)))], [loc(PHONE)]) === false, 'the phone on any readable inner page counts -> no browser read')
  check(needsRenderedRead([plainHome], [loc(OTHER), loc(PHONE)]) === true, 'phone on none of several profile phones -> browser read needed')
  check(needsRenderedRead([page('https://numaspa.com/', bodyWith(telLink(OTHER)))], [loc(PHONE)]) === true, 'a phone that is not a profile phone does not count')
}

function replaceTests(): void {
  const about = page('https://numaspa.com/about', bodyWith(''))
  const rendered = page('https://numaspa.com/', bodyWith(telLink(PHONE)))
  const pages = [about, plainHome]
  const out = withRenderedHomepage(pages, rendered)
  check(out.length === 2 && out[1] === rendered && out[0] === about, 'the page of the same path is replaced, the others kept')
  const trailing = withRenderedHomepage([page('https://numaspa.com', bodyWith(''))], rendered)
  check(trailing[0] === rendered, 'a homepage without a trailing slash matches the rendered one')
  const withQuery = withRenderedHomepage([page('https://numaspa.com/?utm=1#top', bodyWith(''))], rendered)
  check(withQuery[0] === rendered, 'query and hash are ignored when matching the page')
  const redirect = { ...about, url: 'https://numaspa.com/old', redirected: true }
  const fallback = withRenderedHomepage([redirect, about], rendered)
  check(fallback[0] === redirect && fallback[1] === rendered, 'no path match -> the first non-redirected page is replaced')
  check(withRenderedHomepage([], rendered).length === 1 && withRenderedHomepage([], rendered)[0] === rendered, 'empty array -> [rendered]')
  const input = [about, plainHome]
  const snapshot = input.slice()
  withRenderedHomepage(input, rendered)
  check(input.length === snapshot.length && input.every((p, i) => p === snapshot[i]), 'the input array is not mutated')
}

const sampleItem = (url: string, html: string): Record<string, unknown> => ({
  url,
  text: SENTENCE.repeat(6),
  html,
  crawl: { loadedUrl: url, httpStatusCode: 200, contentType: 'text/html' },
  metadata: { title: 'Numa Spa', description: 'A spa in Newport News.', jsonLd: [] },
})

function ctxFor(): CollectContext {
  const location = {
    id: 'newport-news', label: 'Newport News', city: 'Newport News', region: 'Virginia',
    address: '703 Thimble Shoals Blvd, Newport News, VA 23606', phone: PHONE, profileUrl: null,
    latitude: 0, longitude: 0, cid: '3203199201348426728', profileTitle: 'Numa Spa', serpLocationName: 'Newport News,Virginia,United States',
  }
  const session = { callStructured: async (): Promise<never> => { throw new Error('OpenSEO is not called in this check') } }
  return { company: { name: 'Numa Spa', domain: 'numaspa.com', url: 'https://numaspa.com' }, locations: [location], treatments: [], session, now: () => '2026-11-16T00:00:00.000Z' }
}

const unreachable: Getter = async url => ({ url, finalUrl: url, httpStatus: null, contentType: '', bytes: Buffer.alloc(0), failure: 'the server reset the connection (ECONNRESET)' })

// The plain read (cheerio) shows no phone; the browser read (playwright) shows the profile phone. `browser` null: the browser read fails.
function fakeRunner(browser: unknown[] | null): { run: ActorRunner; calls: ActorInput[] } {
  const calls: ActorInput[] = []
  const run: ActorRunner = async input => {
    calls.push(input)
    if (input.crawlerType === 'cheerio') return { ok: true, items: [sampleItem('https://numaspa.com/', bodyWith(''))], usd: 0.01 }
    return browser === null ? { ok: false, reason: 'the browser actor failed' } : { ok: true, items: browser, usd: 0.02 }
  }
  return { run, calls }
}

async function endToEnd(): Promise<void> {
  const rendered = fakeRunner([sampleItem('https://numaspa.com/', bodyWith(telLink(PHONE)))])
  const notes: string[] = []
  const opts: WebsiteOptions = { fetcher: 'apify', apifyToken: 'test-token', apifyRun: rendered.run, openLinks: null, get: unreachable, note: t => notes.push(t) }
  const s = await collectWebsite(ctxFor(), opts)
  check(s.status === 'ok', `hosted read with a browser re-read -> ok (${s.status === 'unavailable' ? s.reason : 'ok'})`)
  if (s.status !== 'ok') return
  check(rendered.calls.length === 2, `plain read then one browser read (${rendered.calls.length} runner calls)`)
  check(s.defects.localPhone.status !== 'found', `the browser-read phone is not reported missing (localPhone ${s.defects.localPhone.status})`)
  check(notes.some(n => n.includes('re-read with a browser')), 'a page 9 note says the homepage was re-read in a browser')

  const failing = fakeRunner(null)
  const failNotes: string[] = []
  const s2 = await collectWebsite(ctxFor(), { ...opts, apifyRun: failing.run, note: t => failNotes.push(t) })
  check(s2.status === 'ok', 'a failed browser read keeps the plain read (status ok)')
  check(failing.calls.length === 2 && !failNotes.some(n => n.includes('re-read with a browser')), 'a failed browser read adds no re-read note')
  if (s2.status === 'ok') check(s2.defects.localPhone.status !== 'found', 'a failed browser read does not report the phone as missing')
}

async function main(): Promise<void> {
  needsTests()
  replaceTests()
  await endToEnd()
  console.log(failed === 0 ? 'checkRenderedFallback: all checks passed' : `checkRenderedFallback: ${failed} check(s) failed`)
  if (failed > 0) process.exitCode = 1
}

main().catch(e => {
  console.error(e)
  process.exitCode = 1
})
