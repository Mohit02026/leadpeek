// Reads "Mon-Fri 8:00 am-5:00 pm" style claims into comparable records, so a page's
// hours can be checked against the Facts hours whatever the wording or format.

export interface HourClaim { days: string; open: number; close: number }

const DAY_NAMES = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const DAY = '(mon|tue|wed|thu|fri|sat|sun)[a-z]*\\.?'
const MER = '(a\\.?m\\.?|p\\.?m\\.?)'
const SEP = '\\s*(?:-|\u2013|\u2014|to|through|thru)\\s*'
const CLAIM = new RegExp(`\\b${DAY}(?:${SEP}${DAY})?[\\s,:;]*(\\d{1,2})(?::(\\d{2}))?\\s*${MER}?${SEP}(\\d{1,2})(?::(\\d{2}))?\\s*${MER}?`, 'gi')

const isPm = (m: string | undefined): boolean | null => (m ? m.toLowerCase().startsWith('p') : null)

function minutes(h: number, m: string | undefined, pm: boolean): number {
  return ((h % 12) + (pm ? 12 : 0)) * 60 + (m ? parseInt(m, 10) : 0)
}

// "8-5" has no am/pm: an end hour of 7 or less is the evening, the start is the morning.
function resolve(h1: number, m1: string | undefined, a1: boolean | null, h2: number, m2: string | undefined, a2: boolean | null): [number, number] {
  const endPm = a2 ?? (h2 <= 7 || h2 === 12 || h2 < h1)
  const startPm = a1 ?? ((endPm && h1 <= h2 && h2 !== 12) || h1 === 12)
  return [minutes(h1, m1, startPm), minutes(h2, m2, endPm)]
}

export function dayIndexes(from: string, to?: string): string {
  const a = DAY_NAMES.indexOf(from.slice(0, 3).toLowerCase())
  const b = to ? DAY_NAMES.indexOf(to.slice(0, 3).toLowerCase()) : a
  const out: number[] = []
  for (let d = a; ; d = (d + 1) % 7) { out.push(d); if (d === b || out.length > 7) break }
  return out.sort().join('')
}

export function parseHours(text: string): HourClaim[] {
  const out: HourClaim[] = []
  for (const m of text.matchAll(CLAIM)) {
    const [open, close] = resolve(+m[3], m[4], isPm(m[5]), +m[6], m[7], isPm(m[8]))
    out.push({ days: dayIndexes(m[1], m[2]), open, close })
  }
  return out
}

export const claimKey = (c: HourClaim): string => `${c.days}|${c.open}|${c.close}`

const FULL_DAYS: Record<string, number> = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 }

// schema.org openingHoursSpecification entry -> the same record.
export function specClaim(days: unknown, opens: unknown, closes: unknown): HourClaim | null {
  const list = (Array.isArray(days) ? days : [days]).map(d => FULL_DAYS[String(d).replace(/^.*\//, '').toLowerCase()])
  const t = (v: unknown): number | null => { const m = /^(\d{1,2}):(\d{2})/.exec(String(v)); return m ? +m[1] * 60 + +m[2] : null }
  const open = t(opens)
  const close = t(closes)
  if (open === null || close === null || list.some(d => d === undefined)) return null
  return { days: [...new Set(list)].sort().join(''), open, close }
}
