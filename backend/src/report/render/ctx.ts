import type { Location, ReportData } from '../types'
import { longDate, shortDate } from './format'

// What every page function reads. Built once from ReportData; nothing here is
// measured, only looked up or formatted.

export interface Ctx {
  d: ReportData
  byId: Map<string, Location>
  date: string
  dateLong: string
  // The tool name the source lines print, "OpenSEO" for the standard run.
  via: string
  // The printed page number of a page. Pages keep one fixed identity (the keys of PAGE_SECTION, the caveats and the sources); where
  // they sit in the report depends on the report, so footers print this and nothing else does.
  pos: (page: number) => number
}

export function makeCtx(d: ReportData, pos: (page: number) => number = n => n): Ctx {
  const tools = d.meta.tools
  return {
    d,
    byId: new Map(d.meta.locations.map(l => [l.id, l])),
    date: shortDate(d.meta.runDate),
    dateLong: longDate(d.meta.runDate),
    via: tools.find(t => /openseo/i.test(t)) ?? tools[0] ?? 'our tools',
    pos,
  }
}

export const labelOf = (c: Ctx, id: string): string => c.byId.get(id)?.label ?? id

export function focusLocation(c: Ctx): Location | undefined {
  return c.byId.get(c.d.summary.focusLocationId) ?? c.d.meta.locations[0]
}

export const locationCount = (c: Ctx): number => c.d.meta.locations.length

// "Houston, Colleyville and McKinney, Texas": the region is printed only when every location shares it.
export function placesLine(c: Ctx): string {
  const locs = c.d.meta.locations
  const names = locs.map(l => l.city)
  const regions = new Set(locs.map(l => l.region).filter((r): r is string => r !== null))
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : (names[0] ?? '')
  return regions.size === 1 && locs.every(l => l.region !== null) ? `${list}, ${[...regions][0]}` : list
}
