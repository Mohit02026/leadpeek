import { isOk } from '../../types'
import type { CityRow, Draft, Measured, OtherNameItem as Item } from '../types'
import { norm, refs } from '../util'

// Rules that read page 5 (other names) and attach the rows that prove them.
// An item the admin has flipped to 'confirmed-client' is the client's own and never a finding.

const indexed = (m: Measured): Array<{ item: Item; i: number }> =>
  isOk(m.otherNames) ? m.otherNames.items.map((item, i) => ({ item, i })).filter(x => x.item.ownership !== 'confirmed-client') : []

const doorRows = (m: Measured, item: Item): string[] => {
  if (!isOk(m.standing)) return []
  const wanted = new Set(item.rankings.filter(r => r.surface === 'maps').map(r => norm(r.search)))
  return m.standing.doorSearches.flatMap((r, i) => (r.locationId === item.locationId && wanted.has(norm(r.treatment)) ? [`standing.doorSearches[${i}]`] : []))
}

const cityRows = (m: Measured, test: (r: CityRow) => boolean): string[] =>
  isOk(m.standing) ? m.standing.citySearches.flatMap((r, i) => (test(r) ? [`standing.citySearches[${i}]`] : [])) : []

// WHY critical: a second profile on the client's phone that outranks the real one splits reviews and
// calls, and no page edit fixes it. Warning when it does not outrank the client at the door.
export function duplicateProfiles(m: Measured): Draft[] {
  return indexed(m).filter(x => x.item.kind === 'duplicate-profile').map(({ item, i }) => {
    const beats = item.rankings.some(r => r.surface === 'maps' && (r.yourPosition === null || r.theirPosition < r.yourPosition))
    const link = isOk(m.backlinks) && m.backlinks.lookalikeDomain?.itemId === item.id ? ['backlinks.lookalikeDomain'] : []
    return { kind: 'duplicate-profile', severity: beats ? 'critical' : 'warning', locationId: item.locationId, evidence: refs([`otherNames.items[${i}]`, ...doorRows(m, item), ...link]) }
  })
}

// WHY warning: a listing marked closed at the client's suite that outranks the client's page sends people
// to a dead business. Fixing it is a claim or correction request, not a rewrite.
export function closedListings(m: Measured): Draft[] {
  return indexed(m).filter(x => x.item.kind === 'closed-listing').map(({ item, i }) => {
    const searches = new Set(item.rankings.map(r => norm(r.search)))
    const rows = cityRows(m, r => r.locationId === item.locationId && ((r.organicLeader?.kind === 'closed-listing' && norm(r.organicLeader.name) === norm(item.name)) || searches.has(norm(r.query))))
    return { kind: 'closed-listing', severity: 'warning', locationId: item.locationId, evidence: refs([`otherNames.items[${i}]`, ...rows]) }
  })
}

// WHY warning: AI and map packs that pick a similarly named business send the client's patients away.
// Evidence is every AI answer and map pack that names it, matched by normalised name, never by guess.
export function differentBusinesses(m: Measured): Draft[] {
  return indexed(m).filter(x => x.item.kind === 'different-business').map(({ item, i }) => {
    const answers = isOk(m.aiCheck) ? m.aiCheck.answers.flatMap((a, k) => (a.lookalikeNamed && a.pickedInstead.some(n => norm(n) === norm(item.name)) ? [`aiCheck.answers[${k}]`] : [])) : []
    const packs = cityRows(m, r => r.mapWinners.some(w => norm(w.name) === norm(item.name)))
    return { kind: 'different-business-name', severity: 'warning', locationId: item.locationId, evidence: refs([`otherNames.items[${i}]`, ...answers, ...packs]) }
  })
}

// WHY info: links from a lookalike domain are a symptom (the other name once pointed at the client), cheap to
// note and only worth acting on through the profile finding it is attached to.
export function lookalikeDomainLinks(m: Measured): Draft[] {
  if (!isOk(m.backlinks) || !m.backlinks.lookalikeDomain) return []
  const look = m.backlinks.lookalikeDomain
  const found = isOk(m.otherNames) ? m.otherNames.items.findIndex(it => it.id === look.itemId) : -1
  const item = found >= 0 && isOk(m.otherNames) ? m.otherNames.items[found] : null
  if (item?.ownership === 'confirmed-client') return []
  return [{ kind: 'lookalike-domain-links', severity: 'info', locationId: item?.locationId ?? null, evidence: refs(['backlinks.lookalikeDomain', ...(item ? [`otherNames.items[${found}]`] : [])]) }]
}
