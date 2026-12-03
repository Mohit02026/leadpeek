import { isOk, type Ok, type ReportData } from '../../types'
import type { AuditIssueType } from '../../types/website'
import { categoryOf } from '../auditGroups'
import type { Ctx } from '../ctx'
import { html, join, raw, type Safe } from '../esc'
import { fmtInt, plural, shortDate } from '../format'
import { eyebrow, headline, pageShell } from '../parts'

// A page of its own for the site audit's findings (the audit also feeds the small band on the website page). Red problems can keep
// pages out of Google; orange ones cost clicks. The colour is ours, chosen by the kind of problem and never by a promise of results.
// Exact page addresses and the fix steps are left out on purpose: they are shown as locked lines, and come with the full audit.

type Website = Ok<ReportData['website']>
type Tier = 'red' | 'orange'

const INDEXING = 'Links and indexing'
const tierOf = (t: AuditIssueType): Tier => (t.severity === 'critical' || categoryOf(t.type) === INDEXING ? 'red' : 'orange')

interface Words { does: string; why: string }

// What a kind of problem is and why a business owner should care, in fixed wording. A kind this table does not know falls back to its
// category, and a category it does not know to a plain line, so a type the audit adds later is still shown.
const KNOWN: Array<[RegExp, Words]> = [
  [/canonical/, { does: 'These pages tell Google that a different address is the real one.', why: 'Google lists the other address and skips these. If that is not on purpose, these pages cannot bring in visitors.' }],
  [/noindex/, { does: 'These pages ask Google not to list them.', why: 'Right for private pages. It is a loss if a page you want found is on this list.' }],
  [/title.*long|long.*title/, { does: 'Page titles run past what Google shows.', why: 'Google cuts the end of the title in the results, and the end is often the service or the city.' }],
  [/(meta|description).*long|long.*(meta|description)/, { does: 'Page descriptions run past what Google shows.', why: 'The reason to click is cut off mid-sentence in the results.' }],
]
const BY_CATEGORY: Record<string, Words> = {
  Headings: { does: 'Headings are missing or repeated.', why: 'Headings tell Google and visitors what a page is about.' },
  'Titles and descriptions': { does: 'The text Google shows in results needs work.', why: 'It is the first thing a searcher reads about you.' },
  Images: { does: 'Images are missing descriptions or are too heavy.', why: 'Heavy pages load slowly, and images without descriptions cannot be found in image search.' },
  [INDEXING]: { does: 'Links or index settings send Google or visitors the wrong way.', why: 'Pages can be skipped by Google, or lead people to a dead end.' },
  'Structured data': { does: 'Structured data is missing or has errors.', why: 'Google has less to show about the business in results.' },
  'Speed and size': { does: 'Pages are heavy or slow.', why: 'Slow pages lose visitors before they read a word.' },
}

function wordsFor(t: AuditIssueType): Words {
  const key = t.type.toLowerCase()
  return KNOWN.find(([re]) => re.test(key))?.[1] ?? BY_CATEGORY[categoryOf(t.type)] ?? { does: `${t.title} was found on these pages.`, why: 'It is on the audit’s list of problems for them.' }
}

const MAX_CARDS = 4

const LOCK = raw('<svg viewBox="0 0 12 14" width="8" height="9" aria-hidden="true"><rect x="1" y="6" width="10" height="7.5" rx="1.5" fill="currentColor"/><path d="M3.2 6V4.2a2.8 2.8 0 0 1 5.6 0V6" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>')

// A line of black bars where an address or a fix would be. Widths come from the text so the lines differ, and nothing can be read back.
const barWidth = (seed: string, i: number): number => 38 + ((seed.length * 7 + i * 13) % 5) * 11

function lockedPages(domain: string, examples: string[]): Safe {
  const seeds = examples.length ? examples : ['a', 'bb']
  const rows = seeds.slice(0, 3).map((e, i) => html`<div class="ap-line"><span class="ap-dom">${domain}/</span><i class="ap-bar" style="width:${barWidth(e, i)}%"></i></div>`)
  return html`<div class="ap-lock"><span class="ap-ll">Exact pages</span>${rows}<span class="ap-ll ap-fixl">${LOCK} How we fix it</span><div class="ap-line"><i class="ap-bar" style="width:88%"></i></div></div>`
}

function card(t: AuditIssueType, total: number, domain: string): Safe {
  const tier = tierOf(t)
  const w = wordsFor(t)
  const share = Math.max(3, Math.min(100, Math.round((t.pages / Math.max(1, total)) * 100)))
  const chip = tier === 'red' ? 'Hurts indexing' : 'Costs clicks'
  return html`<div class="ap-card ${tier}">
    <div class="ap-num"><b>${fmtInt(t.pages)}</b><span>of ${fmtInt(total)} ${plural(total, 'page', 'pages')}</span><div class="ap-meter"><i style="width:${share}%"></i></div></div>
    <div class="ap-mid"><span class="ap-chip ${tier}">${chip}</span><div class="t3">${t.title}</div><p class="ap-does">${w.does}</p><p class="ap-why">${w.why}</p></div>
    ${lockedPages(domain, t.examples)}
  </div>`
}

// The problem count the audit page prints in its headline, and page 3 quotes beside its own six checks.
export const auditTotal = (a: NonNullable<Website['sitemap']['audit']>, types: AuditIssueType[]): number =>
  a.issues ? a.issues.critical + a.issues.warning + a.issues.notice : types.reduce((s, t) => s + t.pages, 0)

export function auditProblems(w: Website): AuditIssueType[] {
  const rank = { red: 0, orange: 1 } as const
  return [...(w.sitemap.audit?.types ?? [])].sort((a, b) => rank[tierOf(a)] - rank[tierOf(b)] || b.pages - a.pages)
}

function sumLine(shown: AuditIssueType[], total: number): string {
  const red = shown.filter(t => tierOf(t) === 'red')
  const pages = red.reduce((n, t) => n + t.pages, 0)
  if (!red.length || pages === 0) return ''
  const kinds = red.length === 1 ? 'The red problem appears' : `The ${red.length === 2 ? 'two' : fmtInt(red.length)} red problems appear`
  return `${kinds} on up to ${fmtInt(Math.min(pages, total))} of your ${fmtInt(total)} ${plural(total, 'page', 'pages')}, because one page can have more than one. We would look at those first.`
}

// null when there is nothing to show: no audit, or an audit whose list of problems could not be read. The caller then leaves the page out.
export const AUDIT_PAGE = 14

// Whether a report has the audit page: the website was read and the audit's problem list is there.
export const hasAuditPage = (d: ReportData): boolean => isOk(d.website) && auditProblems(d.website).length > 0

export function pageAudit(c: Ctx): Safe | null {
  const w = c.d.website
  if (!isOk(w)) return null
  const a = w.sitemap.audit
  const types = auditProblems(w)
  if (!a || !types.length) return null
  const total = auditTotal(a, types)
  const shown = types.slice(0, MAX_CARDS)
  const more = types.length - shown.length
  const reds = types.filter(t => tierOf(t) === 'red').length
  const head = `${fmtInt(total)} ${plural(total, 'problem', 'problems')} on ${fmtInt(a.pages)} ${plural(a.pages, 'page', 'pages')}.`
  const intro = 'Together, these decide which of your pages Google lists and how they look in the results.'
  const top = html`<div class="ap-top"><span class="ap-count">${fmtInt(types.length)} ${plural(types.length, 'kind', 'kinds')} · counts are pages affected</span><div class="ap-key"><span class="r"><i></i>Hurts indexing</span><span class="o"><i></i>Costs clicks</span></div></div>`
  const sum = sumLine(shown, a.pages)
  const tail = more > 0 ? html`<p class="ap-more">${fmtInt(more)} more ${plural(more, 'kind', 'kinds')} in the full audit.</p>` : html``
  const body = html`${eyebrow('Your website · site audit')}${headline(head)}<p class="lead ap-lead">${intro}</p>${top}${join(shown.map(t => card(t, a.pages, c.d.meta.company.domain)))}${tail}${sum ? html`<div class="ap-sum ${reds ? 'red' : 'orange'}">${sum}</div>` : html``}`
  const what = a.via === 'crawl'
    ? `our own crawl of ${fmtInt(a.pages)} ${plural(a.pages, 'page', 'pages')} on ${shortDate(a.auditedOn)}, because the site blocks the OpenSEO audit crawler`
    : `OpenSEO site audit of ${fmtInt(a.pages)} ${plural(a.pages, 'page', 'pages')}, ${a.reused ? 'an earlier audit, finished' : 'finished'} ${shortDate(a.auditedOn)}`
  const src = `Source: ${what}. Counts are pages affected. Exact pages and fix steps come with the full audit.`
  return pageShell(c, AUDIT_PAGE, 'navy', body, src)
}

export const AUDIT_PAGE_CSS = `
.ap-top{display:flex;justify-content:space-between;align-items:center;margin:0 0 10pt;padding-bottom:8pt;border-bottom:.75pt solid var(--rule-navy)}
.ap-lead{text-wrap:balance}
.ap-count{font-weight:700;font-size:6.6pt;letter-spacing:1.6pt;text-transform:uppercase;color:var(--muted-navy)}
.ap-key{display:flex;gap:13pt;font-weight:700;font-size:6.6pt;letter-spacing:1.3pt;text-transform:uppercase;color:#C9D2E0}
.ap-key span{white-space:nowrap}
.ap-key i{display:inline-block;width:9pt;height:9pt;border-radius:2pt;margin-right:5pt;vertical-align:-1.5pt}
.ap-key .r i{background:#E5483F}.ap-key .o i{background:#F29A2E}
.ap-card{display:grid;grid-template-columns:92pt 1fr 142pt;column-gap:14pt;align-items:start;margin-bottom:7pt;padding:9pt 13pt 9pt 15pt;border-left:4.5pt solid;background:var(--navy2)}
.ap-card.red{border-color:#E5483F;background:linear-gradient(90deg,rgba(229,72,63,.20),var(--navy2) 62%)}
.ap-card.orange{border-color:#F29A2E;background:linear-gradient(90deg,rgba(242,154,46,.16),var(--navy2) 62%)}
.ap-num b{display:block;font-family:'Barlow Condensed',sans-serif;font-weight:800;font-size:42pt;line-height:.9}
.ap-card.red .ap-num b{color:#FF6B61}.ap-card.orange .ap-num b{color:#FFB347}
.ap-num span{display:block;margin-top:3pt;font-weight:700;font-size:6.4pt;letter-spacing:1.4pt;text-transform:uppercase;color:#C9D2E0}
.ap-meter{height:5pt;margin-top:7pt;border-radius:3pt;background:#22385C;overflow:hidden}
.ap-meter i{display:block;height:100%;border-radius:3pt}
.ap-card.red .ap-meter i{background:#FF6B61}.ap-card.orange .ap-meter i{background:#FFB347}
.ap-chip{display:inline-block;margin-bottom:5pt;font-weight:700;font-size:5.9pt;letter-spacing:1.3pt;text-transform:uppercase;border-radius:6pt;padding:2.2pt 7pt}
.ap-chip.red{background:#E5483F;color:#fff}.ap-chip.orange{background:#F29A2E;color:#2A1A00}
.ap-mid .t3{font-size:17pt;color:#fff;margin-bottom:5pt}
.ap-does{font-weight:700;font-size:8.8pt;line-height:1.38;color:#fff;margin-bottom:3pt}
.ap-why{font-size:8.2pt;line-height:1.42;color:var(--muted-navy)}
.ap-lock{border:.75pt dashed #4A6389;border-radius:3pt;padding:7pt 9pt 8pt;background:rgba(11,31,58,.55)}
.ap-ll{display:flex;align-items:center;gap:4pt;font-weight:700;font-size:5.6pt;letter-spacing:1.5pt;text-transform:uppercase;color:#8FA0BA;margin-bottom:4pt}
.ap-fixl{margin-top:7pt}
.ap-line{display:flex;align-items:center;height:10pt;font-size:6.6pt;color:#8FA0BA;white-space:nowrap;overflow:hidden}
.ap-dom{flex:none;margin-right:2pt}
.ap-bar{display:block;height:6pt;border-radius:1.5pt;background:#050E1C;box-shadow:inset 0 0 0 .5pt #2D4263}
.ap-more{margin:-1pt 0 8pt;font-size:7.6pt;color:#9AA8BD}
.ap-sum{margin-top:4pt;padding:12pt 17pt 13pt;font-family:'Barlow Condensed',sans-serif;font-weight:600;font-size:12.6pt;line-height:1.3;color:#fff;border-left:4.5pt solid}
.ap-sum.red{background:#7A1F1A;border-color:#E5483F}.ap-sum.orange{background:#6B4310;border-color:#F29A2E}
`
