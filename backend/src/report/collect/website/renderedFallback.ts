import { phoneDigits } from './phones'
import { isReadable } from './types'
import type { LocationRef, PageFacts } from './types'

// A plain read with no phone on any readable page may only be missing text the browser draws, so the homepage is worth a browser read.
// A page that shows some other phone is a real mismatch, not a missing read, and costs no second run.
// A site with no profile phone has nothing to compare.
export function needsRenderedRead(pages: PageFacts[], locations: LocationRef[]): boolean {
  const profile = locations.some(l => l.phone && phoneDigits(l.phone) !== '')
  if (!profile) return false
  return !pages.some(p => isReadable(p) && p.phones.some(ph => phoneDigits(ph) !== ''))
}

// Origin and path only: the rendered page's query and hash never name a different page of the site.
const pageKey = (url: string): string => {
  const u = new URL(url)
  return `${u.origin}${u.pathname.replace(/\/+$/, '')}`
}

// Falls back to the first page that is not a redirect, so the browser's homepage still stands in for the site's front page.
export function withRenderedHomepage(pages: PageFacts[], rendered: PageFacts): PageFacts[] {
  if (pages.length === 0) return [rendered]
  const key = pageKey(rendered.url)
  const same = pages.findIndex(p => pageKey(p.url) === key)
  const at = same >= 0 ? same : Math.max(0, pages.findIndex(p => !p.redirected))
  return pages.map((p, i) => (i === at ? rendered : p))
}
