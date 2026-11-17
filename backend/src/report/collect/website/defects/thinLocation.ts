import { unchecked, clear, found } from '../types'
import type { Evidence, LocationPages, LocationRef, Outcome } from '../types'

// Defect 3: a thin location page. Threshold: fewer than 400 words of main
// content (header, footer and menu text excluded). The Spec's flagged page had
// 321 words against more than 1,000 on its siblings; 400 sits well under any page
// that can rank for a local service and well over a heading plus an address.
// Pages that only render with JavaScript are not judged: their word count is not real.

type E = Evidence<'thinLocationPage'>
export const THIN_WORDS = 400
const NO_PROFILE_NOTE = 'No Google profile was found, so no profile links to a location page and the homepage is not judged as one.'

export function thinLocationDefect(locations: LocationRef[], locationPages: LocationPages): Outcome<E> {
  const rows = locations.map(l => ({ l, page: locationPages.get(l.id) ?? null })).filter(r => r.page !== null)
  if (!rows.length) return unchecked(locations.every(l => l.hasProfile === false) ? NO_PROFILE_NOTE : 'No location page could be identified in the sitemap.')
  const judged = rows.filter(r => r.page?.status === 'ok')
  if (!judged.length) return unchecked('The location pages only render with JavaScript, so their word counts are not reliable.')
  const words = (r: (typeof rows)[number]): number => r.page?.words ?? 0
  const thin = judged.filter(r => words(r) < THIN_WORDS).sort((a, b) => words(a) - words(b))
  if (!thin.length) return clear()
  const worst = thin[0]
  const others = judged.filter(r => r !== worst && words(r) >= THIN_WORDS)
  const heads = worst.page?.headings ?? []
  const note = judged.length < rows.length ? 'A location page that needs JavaScript to render was not judged.' : null
  return found({
    locationId: worst.l.id,
    words: words(worst),
    onlyHeading: heads.length === 1 ? heads[0] : null,
    othersAbove: others.length ? { words: Math.min(...others.map(words)), locationIds: others.map(r => r.l.id).slice(0, 3) } : null,
  }, note)
}
