import { expectedPageCount, pageOf, pageOrder, renderReport } from '../report/render'
import { pageIssues } from '../report/render/inspect'
import { fallbackNarrative } from '../report/narrative/fallback'
import type { ReportBody } from '../report/narrative/corpus'
import type { ReportData } from '../report/types'
import { asData, clone, glowBody, withAudit } from './checkHardening9Kit'

// Usage: npx tsx src/scripts/checkHardening12AuditPage.ts   (add --no-chrome to skip the overflow measurement)
// The report's page order and the site audit page: the website page is third, the audit page follows it when the audit has a problem
// list, every footer prints the page's place, nothing the report keeps back (exact pages, fix text) reaches the page.

let failures = 0
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'} ${what}${note ? `  (${note})` : ''}`) }

const dataOf = (body: ReportBody): ReportData => asData(body, fallbackNarrative(body))
const footers = (html: string): number[] => [...html.matchAll(/<div class="pn">[^<]*· (\d+)<\/div>/g)].map(m => Number(m[1]))
const plain = (html: string): string => html.replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ')
const upTo = (n: number): string => Array.from({ length: n }, (_, i) => i + 1).join()

type Types = Array<{ type: string; title: string; severity: string; pages: number; examples: string[]; fix: string | null }>
function withTypes(body: ReportBody, types: Types): ReportBody {
  const b = clone(withAudit(body)) as unknown as { website: { sitemap: { audit: { types: Types } } } }
  b.website.sitemap.audit.types = types
  return b as unknown as ReportBody
}

const KINDS: Types = [
  { type: 'canonicalized-page', title: 'Canonicalized to another URL', severity: 'notice', pages: 12, examples: ['https://glowmedspa.com/secret-page-xyz', 'https://glowmedspa.com/about'], fix: 'Set the canonical to itself SECRET-FIX-TEXT.' },
  { type: 'title-too-long', title: 'Title too long', severity: 'notice', pages: 4, examples: ['https://glowmedspa.com/'], fix: null },
  { type: 'noindex-page', title: 'Page is noindex', severity: 'notice', pages: 3, examples: [], fix: null },
  { type: 'meta-description-too-long', title: 'Meta description too long', severity: 'notice', pages: 4, examples: [], fix: null },
  { type: 'image-alt', title: 'Image without alt text', severity: 'notice', pages: 9, examples: [], fix: null },
  { type: 'missing-h1', title: 'Missing H1 heading', severity: 'warning', pages: 2, examples: [], fix: null },
]

function order(): void {
  out('\nPage order')
  const none = dataOf(glowBody())
  check(pageOrder(none).join() === '1,2,9,3,4,5,6,7,8,10,11,12,13' && expectedPageCount(none) === 13, 'with no audit list: 13 pages, the website page third', pageOrder(none).join())
  const r0 = renderReport(none)
  check(r0.pages.length === 13 && footers(r0.html).join() === upTo(13), 'every footer prints its place, 1 to 13', footers(r0.html).join())
  const d = dataOf(withAudit(glowBody()))
  check(pageOrder(d).join() === '1,2,9,14,3,4,5,6,7,8,10,11,12,13' && expectedPageCount(d) === 14, 'with an audit list: 14 pages, the audit page fourth', pageOrder(d).join())
  const r = renderReport(d)
  check(r.pages.length === 14 && footers(r.html).join() === upTo(14), 'every footer prints its place, 1 to 14', footers(r.html).join())
  check(/data-page="9"/.test(r.pages[2]) && /data-page="14"/.test(r.pages[3]) && /data-page="3"/.test(r.pages[4]), 'places 3, 4 and 5 hold the website page, the audit page and the rankings page')
  check(pageOf(r, 3) === r.pages[4] && pageOf(r, 14) === r.pages[3], 'a page is found by its identity, not its place')
  const noList = clone(d) as unknown as { website: { sitemap: { audit?: { types?: unknown } } } }
  if (noList.website.sitemap.audit) delete noList.website.sitemap.audit.types
  check(expectedPageCount(noList as unknown as ReportData) === 13, 'an audit without its problem list gives no audit page')
}

function content(): void {
  out('\nThe audit page')
  const r = renderReport(dataOf(withTypes(glowBody(), KINDS)))
  const p = r.pages[3]
  const t = plain(p)
  check(p.includes('data-page="14"') && /problems on 24 pages/.test(t), 'headline counts the problems and the pages', (/\d+ problems? on \d+ pages?/.exec(t) ?? [''])[0])
  const redAt = p.indexOf('ap-card red')
  const orangeAt = p.indexOf('ap-card orange')
  check(redAt >= 0 && orangeAt > redAt && p.lastIndexOf('ap-card red') < orangeAt, 'red problems come before orange ones')
  check(t.indexOf('Canonicalized to another URL') < t.indexOf('Page is noindex') && t.indexOf('Page is noindex') < t.indexOf('Image without alt text') && !t.includes('Missing H1 heading'), 'red kinds (canonical, noindex) lead, then the biggest orange; the smallest is not shown')
  check((p.match(/class="ap-card /g) ?? []).length === 4 && /2 more kinds in the full audit/.test(t), 'at most four cards, and the rest are counted', (/\d+ more kinds? in the full audit/.exec(t) ?? ['none'])[0])
  check(!p.includes('secret-page-xyz') && !t.includes('/about') && !t.includes('SECRET-FIX-TEXT'), 'no exact page and no fix text reaches the page')
  check((p.match(/class="ap-bar"/g) ?? []).length >= 4 && /glowmedspa\.com\//.test(t), 'addresses show as the domain followed by bars', (/[a-z]+\.com\//.exec(t) ?? [''])[0])
  check(/up to 15 of your 24 pages/.test(t), 'the red summary adds the red kinds and says "up to"', (/up to \d+ of your \d+ pages/.exec(t) ?? [''])[0])
  check(!/What the site audit found/.test(plain(pageOf(r, 9))), 'the website page no longer carries the small audit box')
  const orange = renderReport(dataOf(withTypes(glowBody(), KINDS.slice(1, 2)))).pages[3]
  check(/ap-card orange/.test(orange) && !/ap-card red/.test(orange) && !/class="ap-sum red/.test(orange), 'with only an orange kind there is no red strip')
  const crit = renderReport(dataOf(withTypes(glowBody(), [{ ...KINDS[1], severity: 'critical' }]))).pages[3]
  check(/ap-card red/.test(crit), 'a critical problem is red whatever it is')
}

async function fits(): Promise<void> {
  out('\nOverflow (real Chrome)')
  for (const [label, types] of [['4 kinds', KINDS.slice(0, 4)], ['6 kinds', KINDS], ['1 kind', KINDS.slice(0, 1)]] as Array<[string, Types]>) {
    const issues = await pageIssues(renderReport(dataOf(withTypes(glowBody(), types))).html)
    check(issues.length === 0, `${label}: no page runs past its footer`, issues.slice(0, 2).map(i => `page ${i.page} ${i.kind}`).join(', '))
  }
}

async function main(): Promise<number> {
  order()
  content()
  if (!process.argv.includes('--no-chrome')) await fits()
  out(failures ? `\nFAIL ${failures} check(s)` : '\nPASS')
  return failures ? 1 : 0
}

main().then(c => process.exit(c)).catch(e => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
