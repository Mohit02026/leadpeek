import type { Finding, Narrative } from '../types'
import type { FindingText } from './fallbackFindings'
import type { ReportBody } from './corpus'
import { locationOf } from './fallbackKit'
import { profileMismatches } from '../derive/findingRules/profileSite'

// Template text for the two profile-vs-site findings. Every number and name is read from the report: the profile's own
// address or phone and the homepage's street or telephone. Headlines and fixes keep to the budget.ts limits (page 9 rows).

type ProfileText = NonNullable<NonNullable<Narrative['profileChecks']>['siteMismatch']>

// The street line only: the city and any suite or unit are left out of the sentence (the validator reads "#115" as a number).
const streetOf = (address: string | null | undefined): string => (address ?? '').split(',')[0].replace(/\s+#\S*$/, '').trim()

function siteMismatchText(r: ReportBody, f: Finding): ProfileText | null {
  const hits = profileMismatches(r)
  const hit = hits.find(x => x.location.id === f.locationId) ?? hits[0]
  const h = r.website.status === 'ok' ? r.website.homepage : undefined
  if (!hit || !h) return null
  const label = hit.location.label
  if (hit.address === 'number' || hit.address === 'name') {
    const site = streetOf(h.address?.street ?? h.addresses?.[0]?.street) || 'a different street'
    const headline = hit.address === 'number' ? 'Street number differs on your site.' : 'Street name differs on your site.'
    return { headline, body: `Google lists ${streetOf(hit.location.address)} for ${label}; your homepage shows ${site}.`, fix: 'Make the street address the same on your site and on Google.' }
  }
  return { headline: 'Phone differs from your site.', body: `Google lists ${hit.location.phone ?? ''} for ${label}; your homepage shows ${h.telephone ?? 'a different number'}.`, fix: 'Make the phone number the same on your site and on Google.' }
}

function siteHoursText(r: ReportBody, f: Finding): ProfileText {
  const label = locationOf(r, f.locationId).label
  return { headline: 'Hours are missing from Google.', body: `Your homepage lists opening hours. ${label} has none on its Google profile.`, fix: 'Add your opening hours to the Google profile.' }
}

// The page 9 rows: one per profile check the report holds. Absent when neither finding is raised.
export function profileChecksText(r: ReportBody): Narrative['profileChecks'] {
  const site = r.findings.find(f => f.kind === 'profile-site-mismatch')
  const hours = r.findings.find(f => f.kind === 'profile-hours-missing')
  const siteMismatch = site ? siteMismatchText(r, site) ?? undefined : undefined
  const siteHours = hours ? siteHoursText(r, hours) : undefined
  if (!siteMismatch && !siteHours) return undefined
  return { siteMismatch, siteHours }
}

// The same text as a finding card: title, and body with the fix line after it.
export function profileFindingText(r: ReportBody, f: Finding): FindingText | null {
  const t = f.kind === 'profile-site-mismatch' ? siteMismatchText(r, f) : f.kind === 'profile-hours-missing' ? siteHoursText(r, f) : null
  return t ? { title: t.headline, body: `${t.body} ${t.fix}` } : null
}
