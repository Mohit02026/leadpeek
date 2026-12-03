import { isOk } from '../types'
import type { Finding } from '../types'
import type { LedgerDraft as Draft, Measured } from './types'
import { profileMismatches } from './findingRules/profileSite'

// Ledger wording for the profile against the homepage. Templates over ReportData fields only. Both fixes live on Google
// and the homepage, so they are 'Off-page' rows (the redesign can carry the homepage part, but the profile is not on it).

export function profileSiteMismatch(m: Measured, f: Finding): Draft | null {
  const hits = profileMismatches(m)
  const hit = hits.find(x => x.location.id === f.locationId) ?? hits[0]
  if (!hit || !isOk(m.website) || !m.website.homepage) return null
  const h = m.website.homepage
  const site = h.address?.street ?? h.addresses?.[0]?.street ?? null
  const label = hit.location.label
  if (hit.address === 'number' || hit.address === 'name') {
    return {
      finding: `Google lists ${hit.location.address ?? 'another address'} for ${label}, but your homepage shows ${site ?? 'a different street'}`,
      evidence: `Profile address for ${label}; homepage street ${site ?? 'not printed'}`,
      scope: 'Off-page', fix: 'Make the street address the same on your homepage and on the Google profile', where: 'Google profile and homepage footer',
    }
  }
  return {
    finding: `Google lists ${hit.location.phone ?? 'another phone'} for ${label}, but your homepage shows ${h.telephone ?? 'a different number'}`,
    evidence: `Profile phone for ${label}; homepage telephone ${h.telephone ?? 'not printed'}`,
    scope: 'Off-page', fix: 'Make the phone number the same on your homepage and on the Google profile', where: 'Google profile and homepage header',
  }
}

export function profileHoursMissing(m: Measured, f: Finding): Draft | null {
  const label = m.meta.locations.find(l => l.id === f.locationId)?.label
  if (!label) return null
  return {
    finding: `Google has no opening hours for ${label}, but your homepage prints them`,
    evidence: 'The Google profile posts no clock hours; the homepage shows hours',
    scope: 'Off-page', fix: 'Add your opening hours to the Google profile', where: 'Google profile',
  }
}
