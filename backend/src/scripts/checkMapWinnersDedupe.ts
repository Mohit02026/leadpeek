import type { ResolvedLocation } from '../report/collect/context'
import { mapOutcome, type Brand } from '../report/collect/rankings'

// Usage: cd backend && ../node_modules/.bin/ts-node --transpile-only src/scripts/checkMapWinnersDedupe.ts </dev/null
// Offline check of mapOutcome: when the client is not in the map pack, a name that repeats an earlier pack name
// (case, spacing and punctuation aside) is dropped from the winners. Client-in-pack results stay as they were. Exit 1 on failure.

const out = (s: string): void => { process.stdout.write(`${s}\n`) }
let failures = 0
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'} ${what}${note ? `  (${note})` : ''}`) }

const LOCATION: ResolvedLocation = {
  id: 'houston', label: 'Houston', city: 'Houston', region: 'Texas', address: null, phone: null, profileUrl: null,
  latitude: 29.7, longitude: -95.4, cid: 'cid-houston', profileTitle: 'Glow Medspa', serpLocationName: 'Houston,Texas,United States',
}
const BRAND: Brand = { site: 'glowmedspa.com', token: 'glow', titles: ['glow medspa'], places: ['houston', 'texas'] }

const ROTH = 'Dr. Roth Plastic Surgery'
const ACPS = 'Aesthetic Center for Plastic Surgery & MedSpa (ACPS)'
const OTHER = 'Lakeside Skin Clinic'
const names = (ws: Array<{ name: string }>): string => ws.map(w => w.name).join(' | ')

function absentCases(): void {
  const dup = mapOutcome([ROTH, ACPS, ACPS], LOCATION, BRAND)
  check(dup.mapPosition === null && names(dup.mapWinners) === `${ROTH} | ${ACPS}`, 'pack [A, B, B] with the client absent gives winners [A, B]', names(dup.mapWinners))
  check(dup.mapWinners[1].position === 2, 'the kept repeat-free entry keeps its pack position', String(dup.mapWinners[1].position))

  const distinct = mapOutcome([ROTH, ACPS, OTHER], LOCATION, BRAND)
  check(names(distinct.mapWinners) === `${ROTH} | ${ACPS} | ${OTHER}` && distinct.mapWinners[2].position === 3, 'pack [A, B, C] with the client absent is unchanged', names(distinct.mapWinners))

  const variant = mapOutcome([ACPS, 'AESTHETIC CENTER FOR PLASTIC SURGERY MEDSPA ACPS', OTHER], LOCATION, BRAND)
  check(names(variant.mapWinners) === `${ACPS} | ${OTHER}` && variant.mapWinners[1].position === 3, 'same name in different case and punctuation collapses, first kept', names(variant.mapWinners))
}

function clientCases(): void {
  const first = mapOutcome(['Glow Medspa', ROTH, ACPS], LOCATION, BRAND)
  check(first.mapPosition === 1 && first.mapWinners.length === 0, 'client first in pack gives position 1 and no winners')

  const second = mapOutcome([ROTH, 'Glow Medspa', ACPS], LOCATION, BRAND)
  check(second.mapPosition === 2 && names(second.mapWinners) === ROTH, 'client second gives position 2 and winners [pack[0]]', names(second.mapWinners))
}

function main(): number {
  absentCases()
  clientCases()
  out(failures ? `\nFAIL ${failures} problem(s)` : '\nPASS map winners are de-duplicated by name when the client is absent')
  return failures ? 1 : 0
}

process.exit(main())
