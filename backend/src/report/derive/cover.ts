import { isOk } from '../types'
import type { Cover } from '../types'
import type { Measured } from './types'

// Page 1 counters, counted from what the run did. checks.ts recounts the same rows.
// A section that is unavailable did not run, so it counts 0; the renderer prints 'not checked'
// for a 0 whose section is unavailable instead of "0 pages checked".
export function deriveCover(m: Measured): Cover {
  return {
    searchesChecked: isOk(m.standing) ? m.standing.doorSearches.length + m.standing.citySearches.length : 0,
    mapGrids: isOk(m.grids) ? m.grids.grids.length : 0,
    aiAssistants: isOk(m.aiCheck) ? m.aiCheck.assistants.length : 0,
    pagesChecked: isOk(m.website) ? m.website.sitemap.pagesFetched : 0,
  }
}
