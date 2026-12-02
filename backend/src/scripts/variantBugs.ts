import { deriveAll } from '../report/derive'
import { pageOf, renderReport } from '../report/render'
import { isOk, type ReportData } from '../report/types'
import { assemble, noProfile, pickMeasured } from './checkDeriveCases'

// Inputs and text checks for the BUGS pass (log.md): thank-you-only sitemap, a stopped crawl, a company with no
// Google profile, page-2 cards with sections missing. Built from the Glow golden like the other variants;
// the text checks render the HTML (no PDF) and look for the exact words the bugs printed.

export function noProfileRender(base: ReportData): ReportData {
  const d = noProfile(base)
  return assemble(d, deriveAll(pickMeasured(d)))
}

export function thankYouOnly(base: ReportData): ReportData {
  const d = structuredClone(base)
  if (!isOk(d.website)) throw new Error('golden website must be ok')
  const t = d.website.defects.testPages
  t.evidence = { items: [], thankYouCount: 2, thankYouPaths: ['/thank-you/', '/thank-you-booking/'] }
  d.narrative.website.defects.testPages.body = '0 test or copy pages are in your sitemap, including .'
  return d
}

export function crawlStopped(base: ReportData): ReportData {
  const d = structuredClone(base)
  if (!isOk(d.website)) throw new Error('golden website must be ok')
  d.website.sitemap = { ...d.website.sitemap, pagesFetched: 80, stoppedEarly: { reason: 'the time budget ran out' } }
  d.cover = { ...d.cover, pagesChecked: 80 }
  return d
}

export function standingAndAiDown(base: ReportData): ReportData {
  const d = structuredClone(base)
  const reason = 'the rank tool returned HTTP 500 for every query after two attempts'
  d.standing = { status: 'unavailable', reason }
  d.aiCheck = { status: 'unavailable', reason: 'none of the four assistants answered both questions' }
  d.cover = { ...d.cover, searchesChecked: 0, aiAssistants: 0 }
  d.findings = []
  d.plan = { steps: [] }
  d.summary = { ...d.summary, fixTodayFindingId: null }
  d.measurements = []
  d.narrative.plan.steps = []
  d.narrative.aiCheck.verdicts = []
  return d
}

const text = (d: ReportData, page: number): string => pageOf(renderReport(d), page).replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/\s+/g, ' ')
const count = (hay: string, needle: string): number => hay.split(needle).length - 1

export function textChecks(base: ReportData): Array<[string, boolean]> {
  const ty = text(thankYouOnly(base), 9)
  const stop = text(crawlStopped(base), 9)
  const down = text(standingAndAiDown(base), 2)
  const np3 = text(noProfileRender(base), 3)
  const np9 = text(noProfileRender(base), 9)
  return [
    ['p9: a thank-you-only sitemap prints no empty "including ." list', !/including\s*\./.test(ty) && !/0 test or copy pages/.test(ty)],
    ['p9: thank-you pages are still reported, with their paths', /2 thank-you pages are listed in your sitemap: \/thank-you\/ and \/thank-you-booking\//.test(ty)],
    ['p9: a stopped crawl says "We read 80 of 118 pages" with the reason', /We read 80 of 118 pages in your sitemap: the time budget ran out\./.test(stop)],
    ['p2: the three cards show the short phrase, not the technical reason', count(down, 'Not checked') >= 3 && !/Not available:/.test(down)],
    ['p2: each full reason is printed once', count(down, 'the rank tool returned HTTP 500') === 1 && count(down, 'none of the four assistants answered') === 1],
    ['p3 (no profile): city searches still show and the door table has one honest line', /Searched across each city/.test(np3) && /no front door to search from/.test(np3) && count(np3, 'no front door to search from') === 1],
    ['p9 (no profile): the location page check is not claimed', !/Your profile links to a page/.test(np9) && /NOT CHECKED/.test(np9)],
  ]
}
