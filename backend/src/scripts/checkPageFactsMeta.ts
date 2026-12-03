import { factsFromResponse, headingLevelsIn, headingsIn } from '../report/collect/website/pageFacts'
import { factsFromItem } from '../report/collect/website/apify'
import type { PageFacts } from '../report/collect/website/types'

// Usage: cd backend && ../node_modules/.bin/ts-node --transpile-only src/scripts/checkPageFactsMeta.ts </dev/null
// Offline check of the meta description and heading levels read from a page, direct and hosted. Exit 1 on any failure.

const HOST = 'https://glowmedspa.com'
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const ok = (m: string): void => out(`ok    ${m}`)
let failures = 0
const fail = (m: string): void => { failures++; out(`FAIL  ${m}`) }
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

const words = (seed: string, n: number): string => Array.from({ length: n }, (_, i) => `${seed}${i}`).join(' ')
const defaultBody = `<h1>Laser hair removal</h1><p>${words('spa', 120)}</p>`
// A body long enough and clean enough for the page to read as 'ok'.
const page = (head: string, body = defaultBody): string => `<html><head><title>Laser hair removal</title>${head}</head><body><main>${body}</main></body></html>`
const facts = (html: string): PageFacts => factsFromResponse(`${HOST}/laser/`, `${HOST}/laser/`, 200, 'text/html', html)

function checkDescriptions(): void {
  const cases: Array<[string, string, string]> = [
    ['double quotes', '<meta name="description" content="Laser hair removal in Houston.">', 'Laser hair removal in Houston.'],
    ['single quotes', "<meta name='description' content='Gentle laser care.'>", 'Gentle laser care.'],
    ['content before name', '<meta content="Content first." name="description">', 'Content first.'],
    ['og:description fallback', '<meta property="og:description" content="From Open Graph.">', 'From Open Graph.'],
    ['empty name falls back to og', '<meta name="description" content=""><meta property="og:description" content="Open Graph copy.">', 'Open Graph copy.'],
    ['entity decoding', '<meta name="description" content="Spa &amp; Med Spa">', 'Spa & Med Spa'],
    ['data-content is not content', '<meta data-content="wrong" name="description" content="right">', 'right'],
  ]
  for (const [label, head, want] of cases) {
    const f = facts(page(head))
    if (f.status !== 'ok') { fail(`meta ${label}: page not readable (${f.status})`); continue }
    if (f.metaDescription !== want) fail(`meta ${label}: got ${JSON.stringify(f.metaDescription)}, expected ${JSON.stringify(want)}`)
    else ok(`meta ${label}`)
  }
}

function checkDescriptionLimits(): void {
  const f = facts(page(`<meta name="description" content="${'x'.repeat(500)}">`))
  if (f.metaDescription?.length !== 400) fail(`meta cap: length ${String(f.metaDescription?.length)}, expected 400`)
  else ok('meta cap: 500 characters kept to 400')
  if ('metaDescription' in facts(page(''))) fail('meta absent: a field was set with no meta tag')
  else ok('meta absent: no metaDescription field')
}

function checkHeadingLevels(): void {
  const cases: Array<[string, string, number[]]> = [
    ['document order, repeats kept', '<h1>A</h1><h3>B</h3><h2>C</h2><h2>D</h2>', [1, 3, 2, 2]],
    ['nav and footer skipped', '<nav><h2>Menu</h2></nav><h1>Real</h1><footer><h3>Foot</h3></footer>', [1]],
    ['empty heading skipped', '<h1>A</h1><h2></h2><h3>B</h3>', [1, 3]],
    ['duplicate text keeps both levels', '<h2>Same</h2><h3>Same</h3>', [2, 3]],
  ]
  for (const [label, html, want] of cases) {
    const got = headingLevelsIn(html)
    if (!same(got, want)) fail(`levels ${label}: got ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`)
    else ok(`levels ${label}`)
  }
  if (!same(headingsIn('<h2>Same</h2><h3>Same</h3>'), ['Same'])) fail('headingsIn no longer de-duplicates')
  else ok('headingsIn still de-duplicates the same text')
}

function checkFactsFields(): void {
  const f = facts(page('<meta name="description" content="Laser &amp; spa.">', `<h1>Laser</h1><h2>Pricing</h2><h2>Pricing</h2><p>${words('spa', 120)}</p>`))
  if (f.status !== 'ok') fail(`factsFromHtml: page not readable (${f.status})`)
  else if (!same(f.headingLevels, [1, 2, 2]) || f.metaDescription !== 'Laser & spa.') fail(`factsFromHtml: headingLevels ${JSON.stringify(f.headingLevels)}, metaDescription ${JSON.stringify(f.metaDescription)}`)
  else ok('factsFromHtml: sets headingLevels and metaDescription on a readable page')
}

function checkHostedItems(): void {
  const item = (metadata: { description?: string }, html = page('<meta name="description" content="From HTML.">')): Parameters<typeof factsFromItem>[0] =>
    ({ url: `${HOST}/laser/`, html, crawl: { httpStatusCode: 200, contentType: 'text/html' }, metadata }) as unknown as Parameters<typeof factsFromItem>[0]
  const fromActor = factsFromItem(item({ description: '  From the actor.  ' }))
  if (fromActor.metaDescription !== 'From the actor.') fail(`hosted: metadata description got ${JSON.stringify(fromActor.metaDescription)}`)
  else ok('hosted: metadata description used and trimmed')
  const fromHtml = factsFromItem(item({}))
  if (fromHtml.metaDescription !== 'From HTML.') fail(`hosted: no metadata description, html fallback got ${JSON.stringify(fromHtml.metaDescription)}`)
  else ok('hosted: falls back to the HTML meta description')
  if (!same(fromHtml.headingLevels, [1])) fail(`hosted: headingLevels ${JSON.stringify(fromHtml.headingLevels)}, expected [1]`)
  else ok('hosted: headingLevels read from the item HTML')
}

function main(): number {
  checkDescriptions()
  checkDescriptionLimits()
  checkHeadingLevels()
  checkFactsFields()
  checkHostedItems()
  out(failures ? `\nFAIL ${failures} problem(s)` : '\nPASS meta description and heading levels read from direct and hosted pages')
  return failures ? 1 : 0
}

if (require.main === module) {
  try { process.exit(main()) } catch (e) { out(`FAIL ${e instanceof Error ? e.message : String(e)}`); process.exit(1) }
}
