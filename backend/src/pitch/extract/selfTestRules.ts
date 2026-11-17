import { cleanHtml } from '../fetchSite'
import type { Extraction } from '../types'
import { validateExtraction } from '../validateExtraction'
import type { ScanEntry } from './answer'
import { MAX_REVIEWS } from './reviews'
import { MAX_SERVICES } from './cap'

// Synthetic cases for the R3 rules: the scan gate, the service and review caps
// and the area context rules. Returns the names of cases that did not behave.

const URL = 'https://example-hvac.test/'
const SERVICES = Array.from({ length: 20 }, (_, i) => `Service Number${String.fromCharCode(65 + i)}`)
const REVIEWS = Array.from({ length: 15 }, (_, i) => `Review ${String.fromCharCode(65 + i)} says ${'very good work '.repeat(i + 1)}done.`)
const HTML = `<html><head><title>Northgate Heating</title></head><body>
<nav><a href="/">Home</a><a href="/s">Menu Item</a></nav>
<main><h2>Our Services</h2><ul>${SERVICES.map(s => `<li>${s}</li>`).join('')}</ul>
<p>We offer prose phrase one, and we also do an extra prose phrase two for customers who ask us nicely every spring.</p>
<p>Lakeview is the most trusted name in comfort and our customers have loved us for a very long time now.</p>
<p>The doctors continue their education to better support their patients, and serve the Triangle as the most comprehensive manual therapy office.</p>
<p>Elm Grove</p><p>Butler</p><p>Tulsa, OK</p><p>Fairfield, OH</p>
${REVIEWS.map((r, i) => `<blockquote>${r}</blockquote><p>- Person ${String.fromCharCode(65 + i)}</p>`).join('')}
</main></body></html>`

const it = <T>(value: T, quote: string) => ({ value, quote, url: URL })
const sc = (kind: ScanEntry['kind'], candidate: string, source: string, keep = true): ScanEntry =>
  ({ kind, candidate, url: URL, block: 'main', source, keep, why: 'test' })

type Run = (raw: Extraction, scan?: ScanEntry[], city?: string) => ReturnType<typeof validateExtraction>
type Expect = (ok: boolean, name: string) => void

export function selfTestRules(): string[] {
  const fails: string[] = []
  const expect: Expect = (ok, name) => { if (!ok) fails.push(name) }
  const page = cleanHtml(HTML, URL, 200)
  const run: Run = (raw, scan, city = 'Lakeview, OH') =>
    validateExtraction({ ...raw, ...(scan ? { scan } : {}) }, [page], { business: 'Northgate Heating', at: 'test', city })
  capCases(run, expect)
  areaCases(run, expect)
  scanCases(run, expect)
  return fails
}

function capCases(run: Run, expect: Expect): void {
  const many: Extraction = { services: SERVICES.map(s => it({ name: s }, s)), areas: [], hours: [], reviews: [] }
  expect(run(many).extraction.services.length === MAX_SERVICES, `service cap keeps ${MAX_SERVICES}`)
  const mixed: Extraction = { ...many, services: [it({ name: 'Prose Phrase One' }, 'prose phrase one'), ...many.services] }
  const kept = run(mixed).extraction.services.map(s => s.value.name)
  expect(!kept.includes('Prose Phrase One'), 'cap drops the prose phrase before list items')

}

function areaCases(run: Run, expect: Expect): void {
  const areas: Extraction = { services: [], hours: [], reviews: [], areas: [
    it('Elm Grove', 'Elm Grove'), it('Butler', 'Butler'), it('Tulsa', 'Tulsa, OK'), it('Fairfield', 'Fairfield, OH'),
    it('Lakeview', 'Lakeview is the most trusted name in comfort'), it('Triangle', 'serve the Triangle as the most comprehensive manual therapy office'),
  ] }
  const got = run(areas).extraction.areas.map(a => a.value).join('|')
  expect(got === 'Elm Grove|Butler|Fairfield', `area context rules kept: ${got}`)
  expect(run(areas, undefined, 'Tulsa, OK').extraction.areas.some(a => a.value === 'Tulsa'), 'branch rule follows the business state')

  reviewCases(run, expect)
}

function reviewCases(run: Run, expect: Expect): void {
  const rev: Extraction = { services: [], areas: [], hours: [], reviews: REVIEWS.map((t, i) => it({ author: `Person ${String.fromCharCode(65 + i)}`, text: t }, t)) }
  const kr = run(rev).extraction.reviews
  expect(kr.length === MAX_REVIEWS, `review cap keeps ${MAX_REVIEWS}, got ${kr.length}`)
  expect(kr.every(r => r.value.text.length >= REVIEWS[3].length), 'review cap keeps the longest texts')

}

function scanCases(run: Run, expect: Expect): void {
  const one: Extraction = { services: [it({ name: 'Service NumberA' }, 'Service NumberA'), it({ name: 'Service NumberB' }, 'Service NumberB'), it({ name: 'Service NumberC' }, 'Service NumberC')], areas: [], hours: [], reviews: [] }
  const scan = [sc('service', 'Service NumberA', 'Service NumberA'), sc('service', 'Service NumberB', 'Service NumberB', false), sc('service', 'Service NumberC', 'text that is not on the page')]
  const gated = run(one, scan).extraction.services.map(s => s.value.name)
  expect(gated.join('|') === 'Service NumberA', `scan gate kept: ${gated.join('|')}`)
  expect(run(one, [sc('service', 'Service NumberA', 'Service NumberA')]).extraction.services.length === 1, 'items missing from the scan are dropped')
}
