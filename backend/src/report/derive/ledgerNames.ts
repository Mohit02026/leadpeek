import { isOk } from '../types'
import type { Finding } from '../types'
import type { Measured } from './types'
import { fmt, labelOf } from './util'
import type { LedgerDraft as Draft } from './types'

// Ledger wording for the findings that come from other names, rankings, AI answers and grids.
// Every sentence is a template filled from ReportData fields: no AI, no wording that is not in the data.
// Ownership is never asserted ("a second profile uses the phone", never "an old business of yours").

const indexes = (f: Finding, prefix: string): number[] =>
  f.evidence.flatMap(e => (e.path.startsWith(`${prefix}[`) ? [Number(/\[(\d+)\]/.exec(e.path)?.[1])] : []))

const at = (f: Finding, prefix: string): number => indexes(f, prefix)[0] ?? -1

const OFF = (finding: string, evidence: string, fix: string): Draft => ({ finding, evidence, scope: 'Off-page', fix, where: 'Handoff note' })

export function duplicateProfile(m: Measured, f: Finding): Draft | null {
  const it = isOk(m.otherNames) ? m.otherNames.items[at(f, 'otherNames.items')] : undefined
  if (!it) return null
  const place = labelOf(m, it.locationId)
  const facts = [it.address, it.phone, it.reviews === null ? null : `${fmt(it.reviews)} ${it.reviews === 1 ? 'review' : 'reviews'}`].filter(Boolean).join(', ')
  const rank = it.rankings.find(r => r.surface === 'maps')
  const beats = rank ? `; #${rank.theirPosition} for "${rank.search}" at the ${place} door, the client ${rank.yourPosition === null ? 'is not listed' : `#${rank.yourPosition}`}` : ''
  return OFF(`A second Google profile, ${it.name}, is tied to the ${place} address or phone`, `${it.name}${facts ? `: ${facts}` : ''}${beats}. Owner not confirmed`, 'Find out who controls it, then merge it, mark it closed or report it. The page links only to the real profile')
}

export function closedListing(m: Measured, f: Finding): Draft | null {
  const it = isOk(m.otherNames) ? m.otherNames.items[at(f, 'otherNames.items')] : undefined
  if (!it) return null
  const rank = it.rankings[0]
  const beats = rank ? `; #${rank.theirPosition} for "${rank.search}", the client ${rank.yourPosition === null ? 'is not listed' : `#${rank.yourPosition}`}` : ''
  return OFF(`${it.name} is listed as closed at the ${labelOf(m, it.locationId)} address${it.address ? ` (${it.address})` : ''}`, `On ${it.surfaces.join(', ')}${beats}. Owner not confirmed`, 'Claim or correct the listing, and keep one name, address and phone everywhere')
}

export function differentBusiness(m: Measured, f: Finding): Draft | null {
  const it = isOk(m.otherNames) ? m.otherNames.items[at(f, 'otherNames.items')] : undefined
  if (!it) return null
  const parts = [
    it.aiNamedBy.length ? `named by ${it.aiNamedBy.join(' and ')} in place of the client` : '',
    it.mapPackSearches.length ? `holds a map pack spot for ${it.mapPackSearches.map(s => `"${s}"`).join(', ')}` : '',
  ].filter(Boolean)
  return OFF(`${it.name}, a different business, is easy to confuse with ${m.meta.company.name} in ${labelOf(m, it.locationId)}`, parts.length ? `${it.name} ${parts.join('; ')}` : `${it.name} turns up in searches for the client's name`, 'Use the full business name and the correct address and phone on the page and on every listing')
}

export function lookalikeDomain(m: Measured): Draft | null {
  const d = isOk(m.backlinks) ? m.backlinks.lookalikeDomain : null
  if (!d) return null
  return OFF(`${d.domain} links to the site ${fmt(d.links)} times${d.since ? ` since ${d.since}` : ''}`, 'OpenSEO backlink overview', 'Do not link to or from it. Treat it as part of the second-profile cleanup')
}

export function cityMapPack(m: Measured, f: Finding): Draft | null {
  if (!isOk(m.standing)) return null
  const s = m.standing
  const place = labelOf(m, f.locationId ?? '')
  const here = s.citySearches.filter(r => r.locationId === f.locationId)
  const total = here.filter(r => !r.noMapPack).length
  const noPack = here.length - total
  const queries = indexes(f, 'standing.citySearches').flatMap(i => s.citySearches[i]?.query ?? [])
  const unshown = noPack ? ` (${noPack} more showed no map pack)` : ''
  return OFF(`Not in the map pack for ${queries.length} of ${total} ${place} city searches${unshown}`, queries.map(q => `"${q}"`).join(', '),'Profile categories, reviews and one page per service per city decide the pack. Link the redesign to the right location page')
}

export function aiNotNaming(m: Measured, f: Finding): Draft | null {
  if (!isOk(m.aiCheck)) return null
  const a = m.aiCheck
  const q = a.questions.find(x => x.locationId === f.locationId)
  const rows = indexes(f, 'aiCheck.answers').flatMap(i => a.answers[i] ?? [])
  const picked = [...new Set(rows.flatMap(r => r.pickedInstead))]
  return OFF(`None of ${rows.length} AI assistants named ${m.meta.company.name}${q ? ` for "${q.text}"` : ''}`, picked.length ? `Named instead: ${picked.join(', ')}. AI answers are a sample, not a rate` : 'AI answers are a sample, not a rate', 'A clear page for one service in one city, and correct listings on the directories AI reads, get quoted')
}

export function gridRival(m: Measured, f: Finding): Draft | null {
  const g = isOk(m.grids) ? m.grids.grids[at(f, 'grids.grids')] : undefined
  if (!isOk(m.grids) || !g || !g.leaders[0]) return null
  const kept = g.offViewColumns.filter(off => !off).length * 5
  const lead = g.leaders[0]
  return OFF(`${lead.name} wins ${lead.wins} of ${kept} map squares around ${labelOf(m, g.locationId)}; the client wins ${g.clientWins}`, `Top 3 at ${g.top3} of ${kept}; ${g.spacingKm} km grid for "${m.grids.search}"`, 'Reviews that name the service, matching categories and a strong page per service')
}
