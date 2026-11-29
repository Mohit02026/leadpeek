import { isReadable, unchecked, clear, found } from '../types'
import type { Evidence, LocationPages, LocationRef, Outcome, PageFacts } from '../types'

// Defect 4: LocalBusiness structured data on the location pages. A page counts as
// having it when its JSON-LD (or microdata) names LocalBusiness or a subtype
// (Dentist, Plumber, HealthAndBeautyBusiness ...). Organization and WebSite alone do not.

type E = Evidence<'missingSchema'>

// What kind of page carries the schema, when the answer is the same for all of them.
function kindOf(pages: PageFacts[]): string | null {
  const kinds = pages.map(p => {
    const path = p.path.split('?')[0].toLowerCase()
    if (/\/(category|tag)\//.test(path)) return 'blog category pages'
    if (/\/(blog|news|articles?)\//.test(path)) return 'blog pages'
    if (path.replace(/\/+$/, '') === '') return 'the homepage'
    return null
  })
  const first = kinds[0]
  return first && kinds.every(k => k === first) ? first : null
}

export function missingSchemaDefect(pages: PageFacts[], locations: LocationRef[], locationPages: LocationPages): Outcome<E> {
  const readable = pages.filter(p => isReadable(p) && p.status === 'ok')
  const all = locations.map(l => locationPages.get(l.id) ?? null).filter((p): p is PageFacts => p !== null)
  // Schema injected by a script (tag manager) is invisible to a plain fetch, so a JS-only page cannot be judged.
  // A page cut at the byte cap may hold its schema in the part that was not read, so it is not judged either way.
  const located = all.filter(p => p.status === 'ok' && !p.truncated)
  if (!readable.length) return unchecked('No page could be read, so structured data cannot be judged.')
  if (!all.length) return unchecked('No location page could be identified in the sitemap.')
  if (!located.length) return unchecked(all.some(p => p.truncated) ? 'The location pages were too large to read in full, so structured data cannot be judged.' : 'The location pages only render with JavaScript, so structured data added by a script cannot be seen.')
  const withSchema = readable.filter(p => p.localBusinessTypes.length > 0)
  const evidence: E = {
    pagesWithLocalBusiness: withSchema.length,
    pagesWithLocalBusinessKind: kindOf(withSchema),
    locationPagesWithSchema: located.filter(p => p.localBusinessTypes.length > 0).length,
    locationPagesChecked: located.length,
  }
  return evidence.locationPagesWithSchema < evidence.locationPagesChecked ? found(evidence) : clear(evidence)
}
