// Small text helpers shared by the page functions. No data access here.

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

function ymd(iso: string): { y: string; m: number; d: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  if (!m) return { y: '', m: 0, d: 0 }
  return { y: m[1], m: Number(m[2]), d: Number(m[3]) }
}

// "11 Nov 2026"
export function shortDate(iso: string): string {
  const { y, m, d } = ymd(iso)
  return m ? `${d} ${MONTHS[m - 1].slice(0, 3)} ${y}` : iso
}

// "11 November 2026"
export function longDate(iso: string): string {
  const { y, m, d } = ymd(iso)
  return m ? `${d} ${MONTHS[m - 1]} ${y}` : iso
}

// Thousands separators on the whole part only: 18202 -> "18,202". Plain regex, so the output
// does not depend on the runtime's locale data.
export function fmtInt(n: number): string {
  const [whole, frac] = String(n).split('.')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return frac === undefined ? grouped : `${grouped}.${frac}`
}

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight']
export const numWord = (n: number): string => WORDS[n] ?? String(n)

export const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many)

// "A, B and C"
export function listAnd(items: string[]): string {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

// Headlines are stored as sentences; each sentence is one line of the headline.
export function sentences(text: string): string[] {
  return text.split(/(?<=[.!?])\s+/).filter(Boolean)
}

export function firstSentence(text: string): { first: string; rest: string } {
  const parts = sentences(text)
  return { first: parts[0] ?? '', rest: parts.slice(1).join(' ') }
}

export function humanize(key: string): string {
  const words = key.replace(/-/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function endSentence(text: string): string {
  return /[.!?”"]$/.test(text) ? text : `${text}.`
}

// The share of a value in a maximum, as a width capped so a label fits after the bar.
export function barWidth(value: number, max: number, cap: number): number {
  if (max <= 0) return 0
  return Math.round((value / max) * cap * 10) / 10
}
