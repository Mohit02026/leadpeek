import { fallbackNarrative } from '../narrative/fallback'
import type { ReportBody } from '../narrative/corpus'
import { validateNarrative } from '../narrative/validate'
import type { Narrative, ReportData } from '../types'
import { pageOrder, renderReport } from './index'
import type { PageIssue } from './inspect'

// Text that does not fit its page (a slot within its length, on a page that is full) is caught after the render, not before: the
// measurement is the one the check scripts use (inspect.ts). The pages that overflow get the template wording for their narrative
// slots, which is built from the same data and is known to fit, and the report is rendered once more. Never a second try, never a
// model call.

// The narrative section each page draws its text from. Page 12 holds only fixed text.
export const PAGE_SECTION: Readonly<Record<number, keyof Narrative>> = {
  1: 'cover', 2: 'summary', 3: 'standing', 4: 'grids', 5: 'otherNames', 6: 'profiles', 7: 'backlinks', 8: 'aiCheck', 9: 'website', 10: 'plan', 11: 'measurements', 13: 'nextStep',
}

export interface LayoutDeps { measure: (html: string) => Promise<PageIssue[]> }

// `tried`: pages given the template wording for the second render. `swapped`: pages whose template wording is in the report that is
// delivered (the second render had fewer problems). `remaining`: pages that still have a problem in the delivered render.
export interface LayoutFit { data: ReportData; html: string; problems: PageIssue[]; tried: number[]; swapped: number[]; remaining: number[] }

const pagesOf = (issues: PageIssue[]): number[] => [...new Set(issues.map(i => i.page))].sort((a, b) => a - b)

// Template wording for the sections behind `pages`, kept only where it differs from what is there and passes the same checks as
// any narrative (the numbers and names in it are the data's own).
function templateFor(data: ReportData, pages: number[]): Partial<Narrative> {
  const order = pageOrder(data)
  const { narrative, ...rest } = data
  const body = rest as ReportBody
  const template = fallbackNarrative(body)
  const sections = [...new Set(pages.flatMap(p => (PAGE_SECTION[order[p - 1]] ? [PAGE_SECTION[order[p - 1]]] : [])))]
  const swapped = sections.filter(s => JSON.stringify(template[s]) !== JSON.stringify(narrative[s]))
  const next = { ...narrative, ...Object.fromEntries(swapped.map(s => [s, template[s]])) } as Narrative
  const bad = new Set(validateNarrative(body, next).map(i => i.slot.split(/[.[]/)[0]))
  return Object.fromEntries(swapped.filter(s => !bad.has(s)).map(s => [s, template[s]]))
}

// The printed position of the page a section is drawn on.
const pageOf = (section: keyof Narrative, order: number[]): number => order.indexOf(Number(Object.entries(PAGE_SECTION).find(([, s]) => s === section)?.[0])) + 1

export async function fitLayout(data: ReportData, deps: LayoutDeps): Promise<LayoutFit> {
  const html = renderReport(data).html
  const problems = await deps.measure(html)
  const asIs: LayoutFit = { data, html, problems, tried: [], swapped: [], remaining: pagesOf(problems) }
  if (!problems.length) return asIs
  let template: Partial<Narrative>
  try { template = templateFor(data, asIs.remaining) } catch { return asIs }
  const tried = (Object.keys(template) as Array<keyof Narrative>).map(s => pageOf(s, pageOrder(data))).sort((a, b) => a - b)
  if (!tried.length) return asIs
  const swapped: ReportData = { ...data, narrative: { ...data.narrative, ...template } }
  const again = renderReport(swapped).html
  const second = await deps.measure(again)
  if (second.length >= problems.length) return { ...asIs, tried }
  return { data: swapped, html: again, problems: second, tried, swapped: tried, remaining: pagesOf(second) }
}

const pagesText = (pages: number[]): string =>
  pages.length === 1 ? `Page ${pages[0]}` : `Pages ${pages.slice(0, -1).join(', ')} and ${pages[pages.length - 1]}`

// What an admin should know about the delivered PDF; null when the layout was clean.
export function layoutNote(fit: LayoutFit): string | null {
  const used = fit.swapped.length ? `${pagesText(fit.swapped)}: the written text did not fit the page, so ${fit.swapped.length === 1 ? 'it uses' : 'they use'} the template wording. ` : ''
  const left = fit.remaining.length ? `${pagesText(fit.remaining)} still ${fit.remaining.length === 1 ? 'runs' : 'run'} past the footer. Check ${fit.remaining.length === 1 ? 'it' : 'them'} before sending.` : ''
  return `${used}${left}`.trim() || null
}
