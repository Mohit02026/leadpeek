import { z } from 'zod'
import type { Getter } from '../collect/website/http'
import type { CollectContext, ResolvedLocation, Treatment } from '../collect/context'
import { cidFromLink, nameFromLink, resolveLocations } from '../collect/locations'
import type { LocationInput, Resolution } from '../collect/locations'
import { collectTreatments, MAX_DERIVED_TREATMENTS, normalizeService } from '../collect/treatments'
import { anchorOf, nearbyTownTest } from '../collect/tradeWords'
import type { TreatmentContext, TreatmentPlan } from '../collect/treatments'
import { junkReason } from '../collect/termFilter'
import { Location } from '../types'
import type { RunMeta } from '../types'
import { companyHost } from './config'
import type { LocationConfig, RunConfig } from './config'
import { looksLikeDomain, readSiteIdentity } from './siteIdentity'
import type { IdentityOptions, SiteIdentity } from './siteIdentity'
import { noProfileMessage } from './siteNames'
import type { SiteHints } from './siteNames'
import { deriveServices } from './services'
import type { RunSession } from './session'
import { apifyMapsRunner, hostOf, lookupBusinessByUrl, needsWebsiteLookup } from './mapsLookup'
import type { MapsBusiness, MapsLookup, MapsRunner } from './mapsLookup'

export const MAPS_TOOL = 'google maps lookup (Apify)'
export const FOUND_BY_WEBSITE = 'The Google Business Profile was found from the website address.'

// Stages 1 and 2: which locations the report covers (and what each Google profile says),
// and which treatments are searched. Locations without a Google profile keep their place
// in the report; they get city searches only (no coordinates, so no door search or grid).

export interface Located {
  // The config as the run uses it: a website lookup may have filled the company name and the location.
  config: RunConfig
  foundByWebsite: boolean
  resolution: Resolution
  meta: Location[]
  // Locations with a Google profile: door searches, grids, profiles and name discovery use these.
  resolved: ResolvedLocation[]
  // Resolved plus profile-less locations that have a Google city name; city searches use these.
  forCity: ResolvedLocation[]
  contactUrl: string | undefined
  locationUrls: Record<string, string>
  warnings: string[]
}

const Links = z.object({ profile: z.object({ cid: z.string(), url: z.string().nullish(), contact_url: z.string().nullish() }).nullable() })
const isUrl = (s: string | null | undefined): s is string => !!s && z.string().url().safeParse(s).success

// The website and booking links of each profile sit in the structured profile the lookup already paid for.
function profileLinks(session: RunSession): Map<string, { url: string | null; contact: string | null }> {
  const out = new Map<string, { url: string | null; contact: string | null }>()
  for (const r of session.responses('get_business_profile')) {
    const p = Links.safeParse(r.result.structured)
    if (p.success && p.data.profile) out.set(p.data.profile.cid, { url: isUrl(p.data.profile.url) ? p.data.profile.url : null, contact: isUrl(p.data.profile.contact_url) ? p.data.profile.contact_url : null })
  }
  return out
}

// A stand-in for a location with no profile: it carries only what city searches read (id, city, Google city name).
const cityOnly = (location: Location, serpLocationName: string, company: string): ResolvedLocation =>
  ({ ...location, latitude: 0, longitude: 0, cid: '', profileTitle: company, serpLocationName })

export const NO_PROFILE = 'No Google Business Profile was found for this business, so the report cannot be made yet.'
export const NO_PROFILE_NO_CITY = 'No Google Business Profile was found for this name. Add the city next to the business name and try again.'
const NO_MATCH = 'No Google Business Profile matched. Enter the business name exactly as it appears on Google, and the city.'
const NO_NAME = 'Add the business name and city so the Google profile can be found.'

const registrable = (host: string): string => host.toLowerCase().replace(/^www\./, '').split('.').slice(-2).join('.')

// The website the Google profile lists, when it is another site than the one the report was run on: every website check, the audit and the
// backlinks then describe the entered site, not the client's, and the report has to say so.
export function siteMismatchNote(entered: string, listed: string[]): string | null {
  const hosts = listed.flatMap(u => { try { return [new URL(u).hostname] } catch { return [] } })
  if (!hosts.length || hosts.some(h => registrable(h) === registrable(entered))) return null
  const other = hosts[0].replace(/^www\./i, '')
  return `The Google profile lists ${other} as the website, but this report was run on ${entered}. The website checks, the site audit and the backlinks describe ${entered}.`
}

// hints: set only when neither a name nor a city was typed; they let the website lookup search by what the home page says.
export interface Identified { config: RunConfig; caveat: string | null; failure: string | null; hints?: SiteHints }

const clean = (o: LocationConfig): LocationConfig => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as LocationConfig

// The one location a blank form gets from the homepage (city, region, address, phone), or null when the page gave none.
function siteLocation(site: SiteIdentity | null): LocationConfig | null {
  const loc = clean({ city: site?.city ?? undefined, region: site?.region ?? undefined, address: site?.address ?? undefined, phone: site?.phone ?? undefined })
  return Object.keys(loc).length ? loc : null
}

function caveatFor(name: boolean, city: boolean): string | null {
  if (name && city) return 'The business name and city were read from the website because none were entered.'
  if (name) return 'The business name was read from the website because none was entered.'
  return city ? 'The city was read from the website because none was entered.' : null
}

// Runs once per run, before locate. A name that is only the domain is replaced by the homepage's name; a domain name is never searched on its own.
export async function identifyCompany(entered: RunConfig, opts: IdentityOptions = {}): Promise<Identified> {
  const { config, note } = withoutUnreadableLinks(entered)
  const result = await identifyReadable(config, opts)
  return note ? { ...result, caveat: [note, result.caveat].filter(Boolean).join(' ') } : result
}

// A pasted link that names no profile (a Google search page, a short link) can never find one; kept, it hides the location from the
// website lookup and the run ends with "no profile found". It is dropped and said so; a location left with nothing else is dropped too.
const LINK_IGNORED = 'The Google link entered is not a Google Business Profile link, so it was ignored.'

function withoutUnreadableLinks(config: RunConfig): { config: RunConfig; note: string | null } {
  let dropped = false
  const locations = config.locations.flatMap((l): LocationConfig[] => {
    if (!l.profileUrl || cidFromLink(l.profileUrl) || nameFromLink(l.profileUrl)) return [l]
    dropped = true
    const { profileUrl: _link, ...rest } = l
    return Object.values(rest).some(v => v !== undefined && v !== '') ? [rest] : []
  })
  return dropped ? { config: { ...config, locations }, note: LINK_IGNORED } : { config, note: null }
}

async function identifyReadable(config: RunConfig, opts: IdentityOptions): Promise<Identified> {
  const nameGiven = !looksLikeDomain(config.company.name, config.company.url)
  const hasLocations = config.locations.length > 0
  if (nameGiven && hasLocations) return { config, caveat: null, failure: null }
  const site = await readSiteIdentity(config.company.url, opts)
  const siteName = !nameGiven && site?.name ? site.name : null
  const identifiable = config.locations.some(l => !!l.name || !!l.profileUrl)
  if (!nameGiven && !siteName && !identifiable) return { config, caveat: null, failure: NO_NAME }
  const location = hasLocations ? null : siteLocation(site)
  const next: RunConfig = {
    ...config,
    company: { ...config.company, name: siteName ?? config.company.name },
    locations: location ? [location] : config.locations,
  }
  const hints = !nameGiven && !hasLocations && site ? site.hints : undefined
  return { config: next, caveat: caveatFor(siteName !== null, !!location?.city), failure: null, ...(hints ? { hints } : {}) }
}

export interface LocateOptions { mapsRunner?: MapsRunner; mapsToken?: string; wrapMaps?: (run: MapsRunner) => MapsRunner; hints?: SiteHints }
// noMatch: the plain error for a run whose home-page searches found nothing, used if the name search after it finds nothing too.
interface WebsiteLookup { config: RunConfig; inputs: LocationInput[]; found: boolean; warnings: string[]; noMatch?: string }

const NOT_LISTED = 'no Google Business Profile lists this website'
const SEVERAL = 'more than one Google Business Profile lists this website and the city could not tell them apart'

// Why the lookup gave no business, in words: a failed search, several branches on one site, or no listing.
const lookupError = (l: MapsLookup): string | null => (l.business ? null : l.failure ? `the search failed (${l.failure})` : l.ambiguous ? SEVERAL : NOT_LISTED)

const isBlank = (l: LocationConfig): boolean => !l.name && !l.profileUrl

// Before any name search, the profile is looked up by the website (Apify Google Maps). It runs only for a location
// with no name or profile link. Entered values are kept; blanks are filled from the match; the cid pins the exact profile.
async function websiteLookup(config: RunConfig, session: RunSession, opts: LocateOptions): Promise<WebsiteLookup> {
  const plain: WebsiteLookup = { config, inputs: config.locations, found: false, warnings: [] }
  const token = opts.mapsToken ?? process.env.APIFY_API_TOKEN ?? ''
  if (!token || !needsWebsiteLookup(config)) return plain
  const startedAt = session.now()
  const name = looksLikeDomain(config.company.name, config.company.url) ? null : config.company.name
  // The city of the location the match will fill in, so another location's city never picks this one's branch.
  const city = config.locations.find(isBlank)?.city ?? null
  const run = opts.wrapMaps ? opts.wrapMaps(opts.mapsRunner ?? apifyMapsRunner(token)) : opts.mapsRunner
  const found = await lookupBusinessByUrl(config.company.url, { token, run, name, city, hints: opts.hints })
  const error = lookupError(found)
  session.recordLocal(MAPS_TOOL, { query: hostOf(config.company.url) }, startedAt, found.business !== null, error, found.business)
  if (found.business) return { ...withMatch(config, found.business, !!found.viaSite), warnings: [] }
  const noMatch = found.searched && !found.failure && !found.ambiguous ? { noMatch: noProfileMessage(found.searched) } : {}
  return { ...plain, ...noMatch, warnings: found.failure || found.ambiguous ? [`website lookup: ${error}; the business is searched by name instead`] : [] }
}

const fillBlanks = (l: LocationConfig, m: MapsBusiness): LocationConfig => clean({
  name: l.name, profileUrl: l.profileUrl,
  city: l.city ?? m.city ?? undefined, region: l.region ?? m.region ?? undefined,
  address: l.address ?? m.address ?? undefined, phone: l.phone ?? m.phone ?? undefined,
})

// A name read from the home page (not typed) is replaced too when the profile came from the home-page searches: Google's name is the true one.
function withMatch(config: RunConfig, m: MapsBusiness, viaSite = false): WebsiteLookup {
  const base: LocationConfig[] = config.locations.length ? config.locations : [{}]
  const at = base.findIndex(isBlank)
  if (at < 0) return { config, inputs: config.locations, found: false, warnings: [] }
  const locations = base.map((l, i) => (i === at ? fillBlanks(l, m) : l))
  const inputs: LocationInput[] = locations.map((l, i) => (i === at ? { ...l, cid: m.cid } : l))
  const company = viaSite || looksLikeDomain(config.company.name, config.company.url) ? { ...config.company, name: m.name } : config.company
  return { config: { ...config, company, locations }, inputs, found: true, warnings: [] }
}

export async function locate(input: RunConfig, session: RunSession, opts: LocateOptions = {}): Promise<Located> {
  const web = await websiteLookup(input, session, opts)
  const config = web.config
  const resolution = await resolveLocations({ session, now: () => session.now() }, { company: config.company, locations: web.inputs })
  const warnings = [...web.warnings, ...resolution.warnings]
  const links = profileLinks(session)
  const meta: Location[] = []
  const resolved: ResolvedLocation[] = []
  const forCity: ResolvedLocation[] = []
  for (const item of resolution.items) {
    if (item.state === 'unresolvable') continue
    meta.push(Location.parse(item.state === 'resolved' ? pick(item.location) : item.location))
    if (item.state === 'resolved') {
      const link = links.get(item.location.cid)
      const loc = { ...item.location, ...(link?.url ? { websiteUrl: link.url } : {}) }
      resolved.push(loc)
      forCity.push(loc)
    } else if (item.serpLocationName) forCity.push(cityOnly(item.location, item.serpLocationName, config.company.name))
  }
  if (!resolved.length && !config.allowNoProfile) throw new Error(web.noMatch ?? (config.locations.some(l => l.city) ? NO_PROFILE : NO_PROFILE_NO_CITY))
  if (!meta.length) throw new Error(NO_MATCH)
  const contactUrl = resolved.map(l => links.get(l.cid)?.contact).find((c): c is string => !!c)
  const locationUrls = Object.fromEntries(resolved.flatMap(l => (l.websiteUrl ? [[l.id, l.websiteUrl] as const] : [])))
  return { config: nameFromProfile(config, resolved), foundByWebsite: web.found, resolution, meta, resolved, forCity, contactUrl, locationUrls, warnings }
}

// A company name that is only the domain (no profile link or website lookup replaced it) takes the Google profile's title, the name
// customers see on Maps. Without a profile the domain-derived name stays: it is the only name the run has.
export function nameFromProfile(config: RunConfig, resolved: ResolvedLocation[]): RunConfig {
  if (!looksLikeDomain(config.company.name, config.company.url)) return config
  const title = resolved.map(l => l.profileTitle.trim()).find(t => t !== '')
  return title ? { ...config, company: { ...config.company, name: title } } : config
}

const pick = (l: ResolvedLocation): Location => ({ id: l.id, label: l.label, city: l.city, region: l.region, address: l.address, phone: l.phone, profileUrl: l.profileUrl })

export function makeContext(config: RunConfig, session: RunSession, locations: ResolvedLocation[], treatments: Treatment[], contactUrl?: string): CollectContext {
  const company: RunMeta['company'] = { name: config.company.name, domain: companyHost(config.company.url), url: config.company.url }
  return { company, locations, treatments, session, ...(contactUrl ? { contactUrl } : {}), now: () => session.now() }
}

// Google categories of the resolved locations, primary first.
const categoriesOf = (located: Located): string[][] => located.resolved.map(l => located.resolution.profiles.get(l.cid)?.categories ?? [])

// What the business is called: the typed (or domain) name and every Google profile title, so a page named after it is not a service.
const businessNames = (config: RunConfig, located: Located): string[] =>
  [config.company.name, ...[...located.resolution.profiles.values()].map(p => p.title)].filter((n): n is string => typeof n === 'string' && n.trim() !== '')

// primaries: the head terms collectTreatments searches first, normalized the way it normalizes them.
export interface TreatmentRun { plan: TreatmentPlan; notes: string[]; services: string[]; derived: boolean; primaries: string[] }

const treatmentContext = (located: Located, session: RunSession): TreatmentContext => ({ locations: located.forCity, session, now: () => session.now() })

// The same filter collectTreatments applies to categories, so a head shown to the admin is one the search really uses.
function headTerms(primaries: string[]): string[] {
  const heads = primaries.flatMap(p => {
    const k = normalizeService(p.replace(/\s+services?$/i, ''))
    return k && junkReason(k, { listed: true }) === null ? [k] : []
  })
  return [...new Set(heads)]
}

// `saved` is the service list a first attempt of this run derived, so a resumed run asks the same keywords (the site may have changed).
export async function planTreatments(config: RunConfig, session: RunSession, located: Located, get: Getter | undefined, saved: string[] | null = null): Promise<TreatmentRun> {
  const cats = categoriesOf(located)
  // A type the user answered the review with replaces Google's primary category, and Google's extra categories stop being services.
  const primaries = config.searchAs ? [config.searchAs] : cats.flatMap(c => (c[0] ? [c[0]] : []))
  const notes: string[] = []
  // An empty list is "none given": a form's blank list or a first attempt that found nothing must not switch discovery off.
  const given = config.services?.length ? config.services : null
  const kept = saved?.length ? saved : null
  let services = given ?? kept ?? []
  const derived = !config.treatmentsOverride?.length && !given && !kept
  if (derived) {
    const nearTown = nearbyTownTest(located.forCity.flatMap(l => anchorOf(l) ?? []), located.forCity.map(l => l.city))
    const got = await deriveServices(config.company.url, config.searchAs ? [] : cats, located.forCity.map(l => l.city), get, businessNames(config, located), nearTown)
    services = got.services
    notes.push(...got.warnings)
  }
  // A list nobody typed (derived now, or saved by the first attempt) is capped; a typed list or an override is searched as given.
  const cap = given || config.treatmentsOverride?.length ? {} : { maxTreatments: MAX_DERIVED_TREATMENTS }
  const plan = await collectTreatments(treatmentContext(located, session), { services, categories: primaries, override: config.treatmentsOverride, ...cap })
  return { plan, notes: [...notes, ...plan.warnings], services, derived, primaries: headTerms(primaries) }
}

// The admin's own list, searched as given: no volume gate, no derived services (the override path of collectTreatments).
export function planFromTerms(config: RunConfig, session: RunSession, located: Located, terms: string[]): Promise<TreatmentPlan> {
  return collectTreatments(treatmentContext(located, session), { services: [], categories: [], override: terms })
}
