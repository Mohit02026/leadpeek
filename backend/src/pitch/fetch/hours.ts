import type { Tag } from './regions'

// Label/value joining for opening hours. Builders print hours as a day label
// and a time in separate elements (<dt>Mon - Fri</dt><dd>8:00 am - 5:00 pm</dd>,
// table cells, two divs), which the walker turns into two blocks. A quote
// cannot span two blocks, so the extractor lost those hours (B2: Conway,
// American Plumbing). The joiner puts a day label and the value that follows it
// into one block: "Mon - Fri 8:00 am - 5:00 pm". Anything else passes through.

const DAY = String.raw`(?:mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)\.?`
const SEP = String.raw`\s*(?:[-–—/&,]|to|through|thru|and)\s*`
const DAY_LABEL = new RegExp(String.raw`^${DAY}(?:${SEP}${DAY})*\s*:?$`, 'i')
const TIME = String.raw`\d{1,2}(?::\d{2})?\s*(?:[ap]\.?m\.?)?`
const WORDS = 'closed|by appointment|appointment only|open 24 hours|24 hours'
const VALUE = new RegExp(String.raw`^(?:${TIME}\s*(?:[-–—]|to)\s*${TIME}|\d{1,2}(?::\d{2})?\s*[ap]\.?m\.?|${WORDS})(?![A-Za-z])`, 'i')
const MAX_VALUE = 80

export const isDayLabel = (s: string): boolean => DAY_LABEL.test(s.trim())
export const isHoursValue = (s: string): boolean => s.length <= MAX_VALUE && VALUE.test(s.trim())

export interface Emitted { tag: Tag; text: string }

export class LabelJoiner {
  private pending: Emitted | null = null

  // The blocks to emit now, in order, for one incoming block.
  feed(tag: Tag, text: string): Emitted[] {
    const out: Emitted[] = []
    const p = this.pending
    if (p) {
      this.pending = null
      if (p.tag === tag && isHoursValue(text)) return [{ tag, text: `${p.text} ${text}` }]
      out.push(p)
    }
    if (isDayLabel(text)) this.pending = { tag, text }
    else out.push({ tag, text })
    return out
  }

  // A label at the very end of the page has no value; emit it unchanged.
  end(): Emitted[] {
    const p = this.pending
    this.pending = null
    return p ? [p] : []
  }
}
