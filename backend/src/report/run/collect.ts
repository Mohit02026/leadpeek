import { collectAiCheck } from '../collect/aiCheck'
import { buildBacklinks, brandNames, fetchBacklinks } from '../collect/backlinks'
import type { FetchedBacklinks, NameRef } from '../collect/backlinks'
import type { CollectContext, Treatment } from '../collect/context'
import { collectGrids } from '../collect/grids'
import { collectOtherNames } from '../collect/otherNames'
import { collectProfiles } from '../collect/profiles'
import { collectSiteAudit } from '../collect/siteAudit'
import type { AuditResult } from '../collect/siteAudit/types'
import { buildStanding, collectStanding } from '../collect/rankings'
import type { TreatmentPlan } from '../collect/treatments'
import { collectVolumes } from '../collect/volumes'
import { collectWebsite } from '../collect/website'
import { makeGetter } from '../collect/website/http'
import { isOk } from '../types'
import type { ReportData, Unavailable } from '../types'
import { allowsNewAudit } from './config'
import type { RunConfig } from './config'
import { aiAnswerTexts, citySerps, doorRows, doorSerps, knownNames } from './recorded'
import { Notes } from './runner'
import type { Located } from './setup'
import { makeContext } from './setup'
import { cachedActorRunner, keptHook, withStopSignal } from './apifyCache'
import type { CallCache } from './callCache'
import type { RunSession } from './session'
import { gone } from './types'
import type { RunOptions } from './types'

// The collector stages, in dependency order (run/runReport.ts schedules them).
// Each returns a section or `unavailable`; none throws for a data problem.

type Section<K extends keyof ReportData> = ReportData[K]
export interface Env { config: RunConfig; located: Located; plan: TreatmentPlan; session: RunSession; o: RunOptions; notes: Notes }

const NO_PROFILE = 'No location has a Google Business Profile that could be matched, and this section needs one.'
const treatmentsOf = (plan: TreatmentPlan): Treatment[] => plan.treatments

const ctxFor = (e: Env, locations: Located['resolved'], treatments: Treatment[] = treatmentsOf(e.plan)): CollectContext =>
  makeContext(e.config, e.session, locations, treatments, e.located.contactUrl)

const warnTo = (e: Env, page: 3 | 4 | 6): ((m: string) => void) => m => e.notes.warn(page, m)

export async function standing(e: Env): Promise<Section<'standing'>> {
  const { resolved, forCity } = e.located
  if (!forCity.length) return gone('No location has a Google city name to search in, so no ranking could be read.')
  const pairs = e.plan.pairs.map(p => ({ locationId: p.locationId, treatment: p.treatmentKey }))
  const warn = warnTo(e, 3)
  const main = resolved.length ? await collectStanding(ctxFor(e, resolved), { pairs, warn }) : null
  const rest = forCity.filter(l => !resolved.some(r => r.id === l.id))
  if (!rest.length && main) return main
  // Locations without a profile still get their city searches (no front door to search from), also when the
  // profiled locations returned nothing. A company with no profile at all gets city searches only and zero door
  // searches, which the contract allows; the reverse (door searches, no city search) is ok too, see buildStanding.
  const cityOnly = await collectStanding(ctxFor(e, rest, treatmentsOf(e.plan).map(t => ({ ...t, perDoor: false }))), { pairs, warn })
  const kept = main && isOk(main) ? main : null
  if (!isOk(cityOnly)) return main ?? cityOnly
  return buildStanding(kept?.doorSearches ?? [], [...(kept?.citySearches ?? []), ...cityOnly.citySearches], forCity.map(l => l.id))
}

export async function grids(e: Env): Promise<Section<'grids'>> {
  if (!e.located.resolved.length) return gone(`${NO_PROFILE} A grid is centred on the profile's coordinates.`)
  return collectGrids(ctxFor(e, e.located.resolved), { warn: warnTo(e, 4), ...(e.o.auditSleep ? { sleep: e.o.auditSleep } : {}) })
}

export async function volumes(e: Env): Promise<Section<'volumes'>> {
  const queries = e.plan.pairs.map(p => ({ locationId: p.locationId, query: p.cityQuery }))
  const focus = e.plan.focusLocationId
  const dropped = e.plan.dropped.filter(d => d.locationId === (focus ?? e.located.forCity[0]?.id)).map(d => ({ locationId: d.locationId, query: d.query }))
  // The treatments stage already bought these numbers; asking again would cost a second call and could lose them if it failed.
  const known = e.plan.volumeChecked ? e.plan.volumes.map(v => ({ query: v.query, volume: v.volume })) : []
  // An answer with no row for any phrase is also an answer: the plan holds a source when the tool was asked and no measured number when it had none.
  const answeredEmpty = e.plan.source !== null && !e.plan.volumeChecked
  return collectVolumes(ctxFor(e, e.located.forCity), { queries: [...queries, ...dropped], focusLocationId: focus, known, answeredEmpty })
}

export async function siteAudit(e: Env, runDate: string): Promise<AuditResult> {
  const allowNew = allowsNewAudit(e.config, e.session.isLive())
  const ctx = ctxFor(e, e.located.forCity)
  return collectSiteAudit({ ...ctx, session: e.session }, {
    runDate, maxAgeDays: e.config.reuseAuditDays, allowNew, get: e.o.get ?? makeGetter(),
    ...(e.o.isPublic ? { isPublic: e.o.isPublic } : {}), ...(e.o.auditSleep ? { sleep: e.o.auditSleep } : {}),
    paid: fn => e.session.withPaidAudit(allowNew, fn),
  })
}

export async function website(e: Env, audit: AuditResult | null): Promise<Section<'website'>> {
  const { contactUrl, locationUrls } = e.located
  return collectWebsite(ctxFor(e, e.located.forCity), {
    contactUrl, locationUrls, ...(audit?.state === 'ok' ? { audit: audit.evidence } : {}),
    ...(e.o.get ? { get: e.o.get } : {}), ...(e.o.isPublic ? { isPublic: e.o.isPublic } : {}), ...(e.o.openLinks !== undefined ? { openLinks: e.o.openLinks } : {}),
    note: text => e.notes.add(9, text),
    ...(e.o.apifyRun ? { apifyRun: e.o.apifyRun, apifyToken: 'test-token', fetcher: 'apify' as const } : {}),
    wrapRun: run => withStopSignal(e.o.apifyCache ? cachedActorRunner(run, e.session.guard(e.o.apifyCache as CallCache), keptHook(e.session)) : run, e.session.stopSignal()),
  })
}

export async function aiCheck(e: Env, st: Section<'standing'>): Promise<Section<'aiCheck'>> {
  const names = knownNames(e.session, e.located.resolved, isOk(st) ? st : null)
  const answers = await collectAiCheck(ctxFor(e, e.located.forCity), { focusLocationId: e.plan.focusLocationId ?? undefined, knownNames: names })
  return isOk(answers) ? withDropped(answers) : answers
}

const ASSISTANTS = ['ChatGPT', 'Perplexity', 'Gemini', 'Claude']

// The collector keeps only assistants that answered every question; the page says which were left out.
function withDropped(a: Extract<Section<'aiCheck'>, { status: 'ok' }>): Section<'aiCheck'> {
  const missing = ASSISTANTS.filter(x => !a.assistants.includes(x))
  return missing.length ? { ...a, dropped: missing } : a
}

export const backlinksFetch = (e: Env): Promise<FetchedBacklinks | Unavailable> => fetchBacklinks(ctxFor(e, e.located.forCity))

export async function otherNames(e: Env, st: Section<'standing'>, ai: Section<'aiCheck'>, fetched: Awaited<ReturnType<typeof backlinksFetch>>): Promise<Section<'otherNames'>> {
  if (!e.located.resolved.length) return gone(`${NO_PROFILE} Name discovery searches by the profile's phone and address.`)
  const questions = isOk(ai) ? ai.questions : []
  const kept = isOk(ai) ? ai.assistants : []
  return collectOtherNames(ctxFor(e, e.located.resolved), {
    aiAnswers: aiAnswerTexts(e.session, questions, kept),
    referringDomains: 'parsed' in fetched && fetched.parsed.domainsRead ? fetched.parsed.domains : null,
    doorSerps: doorSerps(e.session, e.located.resolved),
    citySerps: citySerps(e.session, isOk(st) ? st : null),
  })
}

export async function profiles(e: Env): Promise<Section<'profiles'>> {
  if (!e.located.resolved.length) return gone(`${NO_PROFILE} Page 6 compares profiles.`)
  return collectProfiles(ctxFor(e, e.located.resolved), { profiles: e.located.resolution.profiles, doorRows: doorRows(e.session, e.located.resolved), warn: warnTo(e, 6) })
}

export function backlinks(e: Env, fetched: Awaited<ReturnType<typeof backlinksFetch>>, names: Section<'otherNames'>): Section<'backlinks'> {
  if (!('parsed' in fetched)) return fetched
  const found: NameRef[] = isOk(names) ? names.items.map(i => ({ id: i.id, name: i.name })) : []
  const ctx = ctxFor(e, e.located.forCity)
  return buildBacklinks(fetched.parsed, fetched.source, [...brandNames(ctx), ...found], ctx)
}
