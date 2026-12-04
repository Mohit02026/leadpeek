import { crawlFromItems, MAX_ACCEPTED_PAGES, MAX_PAGE_CHARS } from '../report/collect/website/apify'

// Usage: npx ts-node --transpile-only src/scripts/checkApifyCaps.ts
// Offline: the hosted read's item and page caps on synthetic actor output. No network, no Apify.

let failed = 0
const check = (ok: boolean, label: string): void => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`)
  if (!ok) failed++
}

const SENTENCE = 'spa massage facial treatment relaxing calm weekend booking call us at (757) 223-5800 visit our page today. '

const page = (url: string, html: string, text: string): Record<string, unknown> => ({
  url,
  text,
  html,
  crawl: { loadedUrl: url, httpStatusCode: 200, contentType: 'text/html' },
  metadata: { title: 'Numa Spa', description: 'A spa.', jsonLd: [] },
})

const smallHtml = (i: number): string => `<html><head><title>Page ${i}</title></head><body><main><h2>Page ${i}</h2><p>${SENTENCE.repeat(20)}</p></main></body></html>`

// A text field of about 1 MB, built once and shared so the setup itself stays cheap.
const megaText = SENTENCE.repeat(Math.ceil(1_000_000 / SENTENCE.length))

function timed<T>(fn: () => T): { value: T; ms: number } {
  const t = Date.now()
  const value = fn()
  return { value, ms: Date.now() - t }
}

function oversizedRead(): void {
  const items = Array.from({ length: 5000 }, (_, i) => page(`https://ex.com/p${i}`, smallHtml(i), megaText))
  const { value, ms } = timed(() => crawlFromItems(items))
  check(value.attempted === MAX_ACCEPTED_PAGES && value.pages.length === MAX_ACCEPTED_PAGES, `5,000 items with 1 MB text: only the first ${MAX_ACCEPTED_PAGES} are read`)
  check(ms < 2000, `5,000 items with 1 MB text processed in under 2 s (took ${ms} ms)`)
  check(value.pages[0]?.url === 'https://ex.com/p0' && value.urlsRead[MAX_ACCEPTED_PAGES - 1] === `https://ex.com/p${MAX_ACCEPTED_PAGES - 1}`, 'the pages kept are the first ones the actor returned, in order')
}

function explicitLimit(): void {
  const items = Array.from({ length: 10 }, (_, i) => page(`https://ex.com/p${i}`, smallHtml(i), 'x'))
  const value = crawlFromItems(items, 4)
  check(value.attempted === 4 && value.pages.length === 4, 'an explicit page limit of 4 keeps 4 pages')
}

function normalInputUnchanged(): void {
  const items = Array.from({ length: 3 }, (_, i) => page(`https://ex.com/p${i}`, smallHtml(i), SENTENCE.repeat(5)))
  const value = crawlFromItems(items)
  const headings = value.pages.map(p => p.headings)
  check(value.attempted === 3 && value.pages.length === 3 && headings.every((h, i) => h.length === 1 && h[0] === `Page ${i}`) && value.pages.every(p => p.words > 0), 'a normal-size read keeps every page with its headings and words')
}

function oversizedPage(): void {
  const filler = '<p>filler text here</p>'
  const heading = '<h2>Hidden heading</h2>'
  const html = `<html><head><title>Big</title></head><body><main>${filler.repeat(Math.ceil((MAX_PAGE_CHARS + 1000) / filler.length))}${heading}</main></body></html>`
  const value = crawlFromItems([page('https://ex.com/big', html, 'x')])
  check(value.pages.length === 1 && !value.pages[0].headings.includes('Hidden heading'), 'a page past the character cap is cut before its headings are parsed')
}

function main(): void {
  oversizedRead()
  explicitLimit()
  normalInputUnchanged()
  oversizedPage()
  console.log(failed === 0 ? 'checkApifyCaps: all checks passed' : `checkApifyCaps: ${failed} check(s) failed`)
  if (failed > 0) process.exitCode = 1
}

main()
