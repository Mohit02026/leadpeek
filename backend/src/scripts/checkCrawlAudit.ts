import { SiteAudit } from '../report/types/website'
import type { Provenance } from '../report/types/common'
import { crawlAuditOf, type AuditPage } from '../report/collect/website/crawlAudit'

// Usage: cd backend && ../node_modules/.bin/ts-node --transpile-only src/scripts/checkCrawlAudit.ts </dev/null
// Offline check of the site audit built from our own crawl: which pages count, the length and heading rules, the
// missing-meta guard, and the examples and totals. Exit 1 on any failure.

const out = (s: string): void => { process.stdout.write(`${s}\n`) }
let failures = 0
const expect = (label: string, cond: boolean): void => {
  if (cond) out(`ok    ${label}`)
  else { failures++; out(`FAIL  ${label}`) }
}

const source: Provenance = { tool: 'crawl', query: 'checkCrawlAudit', at: '2026-12-03T00:00:00Z' }
const opts = { siteUrl: 'https://site.example/', auditedOn: '2026-12-03', source }

const BASE: AuditPage = { url: 'https://site.example/', title: 'A clean title', status: 'ok', metaDescription: 'A short description.', headingLevels: [1, 2] }
const page = (i: number, over: Partial<AuditPage> = {}): AuditPage => ({ ...BASE, url: `https://site.example/p${i}/`, ...over })
const clean = (n: number): AuditPage[] => Array.from({ length: n }, (_, i) => page(i))

function typesOf(pages: AuditPage[]): Map<string, number> {
  const r = crawlAuditOf(pages, opts)
  if (!r) throw new Error('audit is null for a set with enough readable pages')
  return new Map((r.types ?? []).map(t => [t.type, t.pages]))
}

function checkClean(): void {
  const r = crawlAuditOf(clean(6), opts)
  expect('6 clean pages: an audit is returned', r !== null)
  if (!r) return
  expect('6 clean pages: no problem types and notice 0', (r.types ?? []).length === 0 && r.issues?.notice === 0)
  expect('6 clean pages: critical and warning are 0 and carry the source', r.issues?.critical === 0 && r.issues.warning === 0 && JSON.stringify(r.issues?.source) === JSON.stringify(source))
  expect('6 clean pages: pages counts the readable pages', r.pages === 6)
  expect('6 clean pages: the result parses as SiteAudit', SiteAudit.safeParse(r).success)
}

function checkMinimum(): void {
  expect('4 readable pages: null', crawlAuditOf(clean(4), opts) === null)
  expect('4 readable and 2 blocked: null (blocked pages do not count)', crawlAuditOf([...clean(4), page(9, { status: 'blocked' }), page(10, { status: 'blocked' })], opts) === null)
  expect('5 readable pages: an audit', crawlAuditOf(clean(5), opts) !== null)
}

function checkTitle(): void {
  const withTitle = (title: string): AuditPage[] => [...clean(4), page(9, { title })]
  expect('title of 61 characters is flagged once', typesOf(withTitle('x'.repeat(61))).get('title-too-long') === 1)
  expect('title of 60 characters is not flagged', !typesOf(withTitle('x'.repeat(60))).has('title-too-long'))
  expect('title is trimmed before counting (60 plus spaces is not flagged)', !typesOf(withTitle(`${'x'.repeat(60)}   `)).has('title-too-long'))
}

function checkMeta(): void {
  const withMeta = (metaDescription: string): AuditPage[] => [...clean(4), page(9, { metaDescription })]
  expect('meta description of 161 characters is flagged once', typesOf(withMeta('y'.repeat(161))).get('meta-description-too-long') === 1)
  expect('meta description of 160 characters is not flagged', !typesOf(withMeta('y'.repeat(160))).has('meta-description-too-long'))
}

function checkMissingMeta(): void {
  const unreadable = clean(6).map(p => ({ ...p, metaDescription: undefined }))
  expect('no meta descriptions readable anywhere: missing-meta-description never claimed', !typesOf(unreadable).has('missing-meta-description'))
  expect('one empty meta description among others: missing-meta-description flagged once', typesOf([...clean(5), page(9, { metaDescription: '' })]).get('missing-meta-description') === 1)
  const mixed = [...unreadable.slice(0, 5), page(9, { metaDescription: '' })]
  expect('undefined pages are not counted as missing next to an empty one', typesOf(mixed).get('missing-meta-description') === 1)
}

function checkMissingTitle(): void {
  expect('empty title: missing-title flagged once', typesOf([...clean(4), page(9, { title: '' })]).get('missing-title') === 1)
  expect('clean titles: no missing-title', !typesOf(clean(6)).has('missing-title'))
}

function checkHeadings(): void {
  const withLevels = (headingLevels: number[] | undefined): AuditPage[] => [...clean(4), page(9, { headingLevels })]
  expect('heading levels [1,3] flagged once', typesOf(withLevels([1, 3])).get('heading-levels-skip') === 1)
  expect('heading levels [1,2,3,2,3] not flagged (going back up is fine)', !typesOf(withLevels([1, 2, 3, 2, 3])).has('heading-levels-skip'))
  expect('heading levels [2,3] not flagged', !typesOf(withLevels([2, 3])).has('heading-levels-skip'))
  expect('no heading levels read: not judged', !typesOf(withLevels(undefined)).has('heading-levels-skip'))
}

function checkNonOk(): void {
  const pages = [...clean(5), page(10, { status: 'needs-js', title: '' }), page(11, { status: 'error', title: 'z'.repeat(70) }), page(12, { status: 'blocked', title: '' })]
  const r = crawlAuditOf(pages, opts)
  expect('non-ok pages: the audit counts only the 5 readable pages', r?.pages === 5)
  expect('non-ok pages: their empty or long titles are not reported', r !== null && (r.types ?? []).length === 0)
}

function checkExamples(): void {
  const urls = ['https://site.example/', 'https://site.example/a/?q=1', 'https://site.example/b/', 'https://site.example/c/', 'https://site.example/d/']
  const r = crawlAuditOf([...clean(4), ...urls.map((url, i) => page(i + 20, { url, title: 'x'.repeat(61) }))], opts)
  const t = r?.types?.find(x => x.type === 'title-too-long')
  expect('examples: five affected pages give pages 5', t?.pages === 5)
  expect('examples: capped at 3 and written as path plus query', JSON.stringify(t?.examples) === JSON.stringify(['/', '/a/?q=1', '/b/']))
  const raw = crawlAuditOf([...clean(4), page(30, { url: 'not a url', title: 'x'.repeat(61) })], opts)
  expect('examples: an unparsable address is kept as it is', JSON.stringify(raw?.types?.[0]?.examples) === JSON.stringify(['not a url']))
}

function checkCounts(): void {
  const mixed = [
    page(0, { title: 'x'.repeat(61) }), page(1, { title: 'x'.repeat(61) }),
    page(2, { metaDescription: 'y'.repeat(170) }),
    page(3, { headingLevels: [1, 4] }),
    page(4, { title: '' }),
  ]
  const r = crawlAuditOf([...clean(4), ...mixed], opts)
  if (!r) { expect('counts: an audit is returned', false); return }
  const sum = (r.types ?? []).reduce((n, t) => n + t.pages, 0)
  expect('counts: issues.notice equals the sum of type pages', r.issues?.notice === sum && sum === 5)
  expect('counts: types are most affected first', r.types?.[0]?.type === 'title-too-long' && r.types[0].pages === 2)
  expect('counts: every type is notice severity with a fix', (r.types ?? []).every(t => t.severity === 'notice' && t.fix !== null))
  expect('counts: the result parses as SiteAudit', SiteAudit.safeParse(r).success)
}

function main(): number {
  checkClean()
  checkMinimum()
  checkTitle()
  checkMeta()
  checkMissingMeta()
  checkMissingTitle()
  checkHeadings()
  checkNonOk()
  checkExamples()
  checkCounts()
  out(failures ? `\nFAIL ${failures} problem(s)` : '\nPASS crawl audit: readable-page bar, length and heading rules, missing-meta guard, examples and totals')
  return failures ? 1 : 0
}

if (require.main === module) {
  try { process.exit(main()) } catch (e) { out(`FAIL ${e instanceof Error ? e.message : String(e)}`); process.exit(1) }
}
