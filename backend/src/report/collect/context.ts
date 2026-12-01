import type { OpenSeoResult } from '../../services/openseo'
import type { Location, Provenance, RunMeta } from '../types'

// What every collector receives. Collectors never call the network except
// through `session`, and never read process.env, so a test can pass a stub that
// replays the saved responses in research/seo-report/golden/<company>/raw/.

export interface ToolSession {
  callStructured(name: string, args: Record<string, unknown>): Promise<OpenSeoResult>
  // A repeat of the same call that must reach the provider again (a poll), not be answered from the run's memory.
  callFresh?(name: string, args: Record<string, unknown>): Promise<OpenSeoResult>
}

// A location after the profile lookup: coordinates and cid come from the Google
// profile (structuredContent), never from a geocoder or a guess. Door searches
// and grids must be centred on these.
export interface ResolvedLocation extends Location {
  latitude: number
  longitude: number
  cid: string
  profileTitle: string
  // Google categories of the profile, primary first; the words of a name that say what the business is come from them.
  categories?: string[]
  // Google location name for desktop SERP calls, e.g. "Houston,Texas,United States".
  serpLocationName: string
  // The website the Google profile lists for this clinic (structuredContent), used to find its location page.
  websiteUrl?: string
}

// One search the report checks: a treatment phrase and the city searches built from it.
export interface Treatment {
  key: string
  keyword: string
  // Exact phrase searched from each front door (map pack) and, with the city name, across the city.
  perDoor: boolean
  perCity: boolean
}

export interface CollectContext {
  company: RunMeta['company']
  locations: ResolvedLocation[]
  treatments: Treatment[]
  session: ToolSession
  // The booking link the profile lists, checked by the website collector.
  contactUrl?: string
  // ISO datetime, injected so tests are stable.
  now: () => string
}

export const stamp = (ctx: CollectContext, tool: string, query?: string): Provenance =>
  ({ tool, ...(query === undefined ? {} : { query }), at: ctx.now() })
