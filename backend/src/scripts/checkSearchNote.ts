import type { TreatmentPlan } from '../report/collect/treatments'
import { parseRunConfig } from '../report/run/config'
import { searchNote } from '../report/run/searchNote'

// Usage: npx tsx src/scripts/checkSearchNote.ts
// The page 13 note that lists what the report searched for.

const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const fails: string[] = []
const check = (ok: boolean, what: string): void => { if (!ok) fails.push(what); out(`${ok ? 'ok  ' : 'FAIL'} ${what}`) }

const config = (extra: Record<string, unknown> = {}) => parseRunConfig({ company: { name: 'A', url: 'https://a.example' }, ...extra })
const pair = (cityQuery: string, volume: number | null, locationId = 'l1') => ({ locationId, treatmentKey: cityQuery, keyword: cityQuery.split(' ')[0], cityQuery, volume })
const dead = (query: string) => ({ locationId: 'l1', keyword: query.split(' ')[0], query, volume: null })
const plan = (pairs: ReturnType<typeof pair>[], dropped: ReturnType<typeof dead>[] = []): TreatmentPlan =>
  ({ mode: 'derived', treatments: [], pairs, dropped, volumes: [], focusLocationId: null, volumeChecked: true, source: null, warnings: [] })

const typed = searchNote(config({ searchAs: 'Med spa' }), plan([pair('med spa henderson', 1300), pair('botox henderson', 880)], [dead('laser hair remvoal henderson')]))
check(typed === 'Business type searched as typed: "Med spa". Phrases searched: med spa henderson (1,300/mo), botox henderson (880/mo). Left out, no search volume: laser hair remvoal henderson.', 'typed type, phrases with volumes, and the left-out phrase')

const plain = searchNote(config(), plan([pair('botox henderson', 880)]))
check(plain === 'Phrases searched: botox henderson (880/mo).', 'no typed type and nothing left out: only the phrases')

check(searchNote(config(), plan([])) === null, 'nothing searched: no note')

const same = searchNote(config(), plan([pair('botox henderson', 880, 'l1'), pair('botox henderson', 880, 'l2')]))
check(same === 'Phrases searched: botox henderson (880/mo).', 'the same phrase at two locations is listed once')

const unmeasured = searchNote(config(), plan([pair('botox henderson', null)]))
check(unmeasured === 'Phrases searched: botox henderson.', 'no measured volume: the phrase has no number')

const many = plan(Array.from({ length: 8 }, (_, i) => pair(`service number ${i} in a long city name`, 1000 + i)), Array.from({ length: 5 }, (_, i) => dead(`dead phrase ${i} in a long city name`)))
const long = searchNote(config({ searchAs: 'Med spa' }), many)
check(long !== null && long.length <= 320, `a long list fits the 320 character caveat limit (${long?.length})`)
check(long !== null && /and \d+ more/.test(long), 'a long list says how many more there are')

const huge = searchNote(config({ searchAs: 'x'.repeat(80) }), plan([pair('y'.repeat(70), 99999)], [dead('z'.repeat(70)), dead('w'.repeat(70))]))
check(huge !== null && huge.length <= 320, `an extreme note is cut to the limit, not dropped (${huge?.length})`)

out(fails.length ? `\nFAIL (${fails.length})` : '\nPASS')
process.exit(fails.length ? 1 : 0)
