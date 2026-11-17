import { normalise } from './fetch/text'
import { Extraction } from './types'
import type { CleanPage, TrailEntry } from './types'
import { inPage, sameKey } from './extract/match'
import type { PageText } from './extract/match'
import { dedupe, makeCtx, proven } from './extract/ctx'
import type { Ctx } from './extract/ctx'
import { areaReason, hoursReason, labelReason, placeOf, serviceReason } from './extract/rules'
import { keepReviews } from './extract/reviews'
import { areaContextReason } from './extract/areas'
import { capServices } from './extract/cap'
import { gateAll } from './extract/scan'
import type { ScanEntry } from './extract/answer'

// Stage B2, the code half. Pure: no AI, no network. Every item the model
// returned must prove itself against the fetched pages:
//   - its url is one of the pages and its quote is a verbatim substring of
//     that page's normalised text (any block, or the meta description);
//   - every word of its value appears in its quote;
//   - it is not a nav/CTA label, placeholder, claim or duplicate;
//   - reviews: the text itself is verbatim on the page (extract/reviews.ts);
//   - when the answer carries a scan, a grounded, kept scan entry names the
//     item (extract/scan.ts);
//   - areas: not a branch in another state, an own-city mention or a place met
//     only in prose (extract/areas.ts); at most 15 services (extract/cap.ts) and
//     12 reviews, strongest evidence kept.
// Anything else is dropped, and every drop is a TrailEntry.

// city is the business's "City, ST" from the report; it is context for the area
// rules only, never a source of facts.
export interface ValidateOpts { business?: string; at?: string; city?: string }
export type Raw = Extraction & { scan?: ScanEntry[] }
type Areas = Extraction['areas']
type Svc = Extraction['services'][number]

function keepAreas(c: Ctx, raw: Areas): Areas {
  const ok = raw.filter(a => {
    const reason = areaReason(a.value, c.business)
    if (reason) { c.drop('areas', a.value, reason, a.url); return false }
    if (!proven(c, 'areas', a, a.value)) return false
    const context = areaContextReason(c, a, a.value)
    if (context) c.drop('areas', a.value, context, a.url)
    return !context
  })
  return dedupe(c, 'areas', ok.map(a => ({ ...a, value: normalise(a.value) })), a => a.value)
}

// A service that is really a place (city landing page, O11) is never kept as
// a service. It counts as an area only when the site lists that place as an
// area already (then it is a duplicate there); otherwise it is dropped.
function placeService(c: Ctx, s: Svc, areas: Areas): boolean {
  const place = placeOf(s.value.name, areas.map(a => a.value))
  if (!place) return false
  const listed = areas.some(a => sameKey(a.value) === sameKey(place))
  if (listed) c.note('services', s.value.name, `place name; "${place}" is already a listed area, kept there only`, s.url)
  else c.drop('services', s.value.name, `place name or city landing page ("${place}") not listed as an area`, s.url)
  return true
}

function keepDescription(c: Ctx, s: Svc, page: PageText): Svc {
  const d = s.value.description
  if (!d || inPage(page, d)) return s
  c.note('services', s.value.name, 'description not verbatim on the page, removed', s.url)
  return { ...s, value: { name: s.value.name, ...(s.value.url ? { url: s.value.url } : {}) } }
}

function keepServices(c: Ctx, raw: Svc[], areas: Areas): Svc[] {
  const ok: Svc[] = []
  for (const s of raw) {
    const reason = serviceReason(s.value.name, c.business)
    if (reason) { c.drop('services', s.value.name, reason, s.url); continue }
    const page = proven(c, 'services', s, s.value.name)
    if (!page || placeService(c, s, areas)) continue
    ok.push(keepDescription(c, { ...s, value: { ...s.value, name: normalise(s.value.name) } }, page))
  }
  return capServices(c, dedupe(c, 'services', ok, s => s.value.name))
}

function keepHours(c: Ctx, raw: Extraction['hours']): Extraction['hours'] {
  const ok = raw.filter(h => {
    const reason = hoursReason(h.value) ?? (labelReason(h.value) === 'template placeholder' ? 'template placeholder' : null)
    if (reason) { c.drop('hours', h.value, reason, h.url); return false }
    return proven(c, 'hours', h, h.value) !== null
  })
  const seen = new Set<string>()
  return ok.map(h => ({ ...h, value: normalise(h.value) })).filter(h => {
    const k = h.value.toLowerCase()
    if (seen.has(k)) { c.drop('hours', h.value, 'duplicate line'); return false }
    return !!seen.add(k)
  })
}

function keepOne(c: Ctx, field: string, item: Extraction['tagline']): Extraction['tagline'] {
  if (!item) return undefined
  const reason = labelReason(item.value, c.business)
  if (reason) { c.drop(field, item.value, reason, item.url); return undefined }
  return proven(c, field, item, item.value) ? { ...item, value: normalise(item.value) } : undefined
}

export function validateExtraction(raw: Raw, pages: CleanPage[], opts: ValidateOpts = {}): { extraction: Extraction; trail: TrailEntry[] } {
  const { scan, ...rest } = raw
  const parsed = Extraction.parse(rest)
  const c = makeCtx(pages, opts.business, opts.at ?? new Date().toISOString(), opts.city)
  const input = scan ? { ...parsed, ...gateAll(c, scan, parsed) } : parsed
  const areas = keepAreas(c, input.areas)
  const services = keepServices(c, input.services, areas)
  const tagline = keepOne(c, 'tagline', input.tagline)
  const license = keepOne(c, 'license', input.license)
  const extraction: Extraction = {
    services, areas, hours: keepHours(c, input.hours), reviews: keepReviews(c, input.reviews),
    ...(tagline ? { tagline } : {}), ...(license ? { license } : {}),
  }
  return { extraction: Extraction.parse(extraction), trail: c.trail }
}
