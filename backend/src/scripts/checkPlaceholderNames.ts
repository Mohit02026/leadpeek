import { isMissingName } from '../report/collect/placeholderName'
import { parseDoorRows } from '../report/collect/rankParsers'
import { mapPack } from '../report/collect/rankings'
import { parseBusinessProfile } from '../report/collect/locations'
import type { SerpItem } from '../report/collect/rankParsers'

// Offline check: a provider string that is a stringified null or a JS artifact reads as a missing name,
// and real names that merely contain those words are untouched. Usage: npx ts-node --transpile-only src/scripts/checkPlaceholderNames.ts
let bad = 0
const check = (ok: boolean, msg: string): void => { process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${msg}\n`); if (!ok) bad++ }

const PROVENANCE = { tool: 'get_business_profile', at: '2026-01-01T00:00:00Z', ref: 'x' } as const

const PLACEHOLDER_NAMES = ['null', 'undefined', 'NaN', '[object Object]', ' Null ', 'UNDEFINED', '', '   ']
for (const name of PLACEHOLDER_NAMES) {
  check(isMissingName(name), `isMissingName: ${JSON.stringify(name)} is missing`)
}
check(isMissingName(null) && isMissingName(undefined), 'isMissingName: null and undefined are missing')

const REAL_NAMES = ['Nullarbor Pest Control', 'Undefined Brewing Co', 'NaNa Hair Studio', 'Null Street Dental', 'Glow Med Spa']
for (const name of REAL_NAMES) {
  check(!isMissingName(name), `isMissingName: real name ${JSON.stringify(name)} is kept`)
}

const doorRow = (title: string, rank: number): Record<string, unknown> => ({ rank_group: rank, title, cid: `cid${rank}`, rating: { value: 4.5, votes_count: 10 } })
const doorRows = parseDoorRows({ results: [doorRow('null', 1), doorRow('undefined', 2), doorRow('Nullarbor Pest Control', 3), doorRow('', 4)] })
check(doorRows.length === 1 && doorRows[0].title === 'Nullarbor Pest Control', `door rows: placeholder titles skipped, real name kept (${doorRows.map(r => r.title).join(' | ')})`)

const item = (type: string, title: string | null): SerpItem => ({ type, rank: 1, organicRank: 0, title, domain: '', description: '' } as unknown as SerpItem)
const pack = mapPack([item('local_pack', 'null'), item('local_pack', 'Nullarbor Pest Control'), item('local_pack', 'NaN'), item('local_pack', 'Acme Pest')])
check(JSON.stringify(pack) === JSON.stringify(['Nullarbor Pest Control', 'Acme Pest']), `map pack: placeholder rows dropped, real names kept (${pack.join(' | ')})`)

const profile = (title: string): unknown => ({ profile: { title, cid: '123', rating: { value: 4.8, votes_count: 20 } } })
let placeholderProfileRejected = false
try { parseBusinessProfile(profile('null'), PROVENANCE) } catch { placeholderProfileRejected = true }
check(placeholderProfileRejected, 'business profile: title "null" is rejected like a missing title')

const realProfile = parseBusinessProfile(profile('Nullarbor Pest Control'), PROVENANCE)
check(realProfile?.title === 'Nullarbor Pest Control', 'business profile: real name containing "null" is read')

if (bad) { process.stdout.write(`${bad} check(s) failed\n`); process.exit(1) }
process.stdout.write('all checks passed\n')
