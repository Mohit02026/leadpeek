import { isOk } from '../../types'
import type { HomepageFacts, Location } from '../../types'
import type { Draft, Measured } from '../types'
import { refs } from '../util'
import { addressVerdict, phonesDiffer } from '../profileSiteMatch'
import type { AddressVerdict } from '../profileSiteMatch'

// Profile against homepage. Unknown on either side is no claim: no homepage facts, no profile address, or no
// street number or name to compare means no finding. The phone is left to site-wrong-phone when that finding
// already reports the site's numbers, so one wrong phone is not reported twice.
// Severity WHY: a different street number sends customers and maps to another building (critical); a street name
// or a phone that differs is a warning.

const siteStreets = (h: HomepageFacts): string[] =>
  [h.address, ...(h.addresses ?? [])].flatMap(a => (a?.street ? [a.street] : []))

export interface Mismatch { location: Location; index: number; address: AddressVerdict | null; phone: boolean }

// The locations whose profile disagrees with the homepage. Empty when nothing can be compared.
export function profileMismatches(m: Measured): Mismatch[] {
  if (!isOk(m.website) || !m.website.homepage) return []
  const h = m.website.homepage
  const streets = siteStreets(h)
  if (!streets.length) return []
  const phoneChecked = m.website.defects.localPhone.status !== 'found'
  return m.meta.locations.flatMap((location, index) => {
    if (!location.address) return []
    const address = addressVerdict(location.address, streets)
    const phone = phoneChecked && !!location.phone && !!h.telephone && phonesDiffer(location.phone, h.telephone) === true
    const wrongAddress = address === 'number' || address === 'name'
    return wrongAddress || phone ? [{ location, index, address, phone }] : []
  })
}

export function profileSiteRule(m: Measured): Draft[] {
  const found = profileMismatches(m)
  if (!found.length) return []
  const critical = found.some(x => x.address === 'number')
  const evidence = found.flatMap(x => [`meta.locations[${x.index}]`, ...profileRow(m, x.location.id)])
  return [{ kind: 'profile-site-mismatch', severity: critical ? 'critical' : 'warning', locationId: found[0].location.id, evidence: refs([...evidence, 'website.homepage']) }]
}

function profileRow(m: Measured, locationId: string): string[] {
  if (!isOk(m.profiles)) return []
  const i = m.profiles.rows.findIndex(r => r.locationId === locationId)
  return i === -1 ? [] : [`profiles.rows[${i}]`]
}

// The profile says it has no hours while the homepage prints them. Only a profile that says false counts: unknown is no claim.
export function profileHoursRule(m: Measured): Draft[] {
  if (!isOk(m.profiles) || !isOk(m.website) || m.website.homepage?.hours?.present !== true) return []
  const missing = m.profiles.rows.flatMap((r, i) => (r.hasHours === false ? [{ id: r.locationId, i }] : []))
  if (!missing.length) return []
  return [{ kind: 'profile-hours-missing', severity: 'warning', locationId: missing[0].id, evidence: refs([...missing.map(x => `profiles.rows[${x.i}]`), 'website.homepage.hours']) }]
}

export const profileSiteRules = [profileSiteRule, profileHoursRule]
