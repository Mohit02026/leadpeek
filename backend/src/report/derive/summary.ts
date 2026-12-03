import { isOk } from '../types'
import type { Finding, FindingKind, Summary } from '../types'
import { derivePlan } from './plan'
import type { Measured } from './types'

// The two page-2 picks. The stat cards read tallies held in standing, aiCheck and volumes.

// Focus location = where most of the measured monthly searches are (volumes.share, which checks.ts
// requires summary to repeat). Without a share (volumes unavailable or all null) the first location
// the client listed is the focus; there is nothing measured to prefer another.
export function focusLocation(m: Measured): string {
  if (isOk(m.volumes) && m.volumes.share) return m.volumes.share.focusLocationId
  return m.meta.locations[0].id
}

// "Fix this today" candidates are fixes a person can start today. Outcome findings (not in the map pack,
// AI not naming, a rival leading a grid, authority) are what the plan works toward, not a today fix,
// so they never take the card. When nothing eligible exists the card is null and the renderer
// shows the 'nothing urgent' variant.
export const FIX_TODAY_KINDS: ReadonlySet<FindingKind> = new Set<FindingKind>([
  'duplicate-profile', 'closed-listing', 'different-business-name',
  'profile-site-mismatch', 'profile-hours-missing',
  'site-wrong-phone', 'site-broken-booking', 'site-duplicate-pages', 'site-thin-location-page', 'site-no-schema', 'site-test-pages', 'site-audit-issues',
  'profile-category-gap',
])

const SEVERITY_RANK: Record<Finding['severity'], number> = { critical: 0, warning: 1, info: 2 }

// Reach = how much measured demand sits behind the finding's location: monthly searches when volumes are
// measured, else the number of city searches checked there. One unit is used for a whole run, so values
// compare. A finding with no location has no reach of its own: the old "whole total" made a site-wide or
// category finding beat a located one of the same severity, so pickFixToday sorts it after located ones.
export function reachOf(m: Measured): (locationId: string | null) => number {
  const volume = isOk(m.volumes) ? m.volumes.rows.map(r => ({ id: r.locationId, n: r.volume ?? 0 })) : []
  const rows = volume.some(r => r.n > 0) ? volume : isOk(m.standing) ? m.standing.citySearches.map(r => ({ id: r.locationId, n: 1 })) : []
  return id => (id === null ? 0 : rows.filter(r => r.id === id).reduce((a, r) => a + r.n, 0))
}

// The profile address and hours come first, in that order (the address is the one customers are sent to).
const FIRST_KINDS: readonly FindingKind[] = ['profile-site-mismatch', 'profile-hours-missing']
const firstRank = (f: Finding): number => { const i = FIRST_KINDS.indexOf(f.kind); return i === -1 ? FIRST_KINDS.length : i }

// A lookalike name is unconfirmed: we found it by search and cannot see who owns it. It stays a finding, but it
// never takes the card while a verifiable fix from the same plan step exists.
const isUnconfirmed = (f: Finding): boolean => f.kind === 'different-business-name'

// The card is the fix plan step 1 asks for, so the two always name the same finding. Step 1 is the first plan
// step that has a finding; every library step before the outcome steps is a fix-today step, so a card can only
// come from step 1 when step 1 carries one. Inside that step: profile address and hours first, then the unconfirmed
// lookalike last, then severity, located before unlocated, reach of the located finding (larger first), then rule order.
export function pickFixToday(m: Measured, findings: Finding[]): number | null {
  const step = derivePlan(findings, focusLocation(m)).steps[0]
  if (!step) return null
  const reach = reachOf(m)
  const ranked = findings.filter(f => FIX_TODAY_KINDS.has(f.kind) && step.cites.includes(f.id))
    .sort((a, b) => firstRank(a) - firstRank(b) || Number(isUnconfirmed(a)) - Number(isUnconfirmed(b)) || SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || Number(a.locationId === null) - Number(b.locationId === null) || reach(b.locationId) - reach(a.locationId) || a.id - b.id)
  return ranked[0]?.id ?? null
}

export function deriveSummary(m: Measured, findings: Finding[]): Summary {
  return { focusLocationId: focusLocation(m), fixTodayFindingId: pickFixToday(m, findings) }
}
