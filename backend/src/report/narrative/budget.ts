import { isOk } from '../types'
import type { ReportBody } from './corpus'

// Slot maximums that depend on what is on the page. The Narrative schema holds the largest a slot can ever be; where a page holds
// many items or little room, the real layout fits fewer characters, and text over that runs into the footer. These limits are listed
// to the model in the <slots> table and enforced by the validator, and the template wording is written to them.
//
// Basis (headless Chrome, 816 x 1056 px page; the measurement fails a page whose content ends less than 6 px above the footer
// rule). Text padded with real words to exactly each limit was rendered (scripts/checkHardening9Layout.ts does it on every run):
//   page 5, 4 to 6 cards (two rows of three): the two card rows get what the headline (2 lines), intro (3), why panel (2 + 3) and
//     footer leave, which is 168 px a row for a card's name (21.7 px a line, 19 characters a line) and its text (18.4 px a line,
//     23 characters counted per line, 28 seen). The names are in the footer's source line too, so long names also shrink the rows.
//     Spare room at the limits: 68 px with one-line names, 45 px with three-line names, 32 px with five-line names.
//   page 9: 96 px to spare with the audit band at the tight limits, 129 px without it at the wider ones.

export type SlotLimits = Readonly<Record<string, number>>

// "otherNames.cards[2].text" -> "otherNames.cards[].text"; a defect key becomes <key>. The same names the <slots> table uses.
export const slotPattern = (path: string): string => path.replace(/\[\d+\]/g, '[]').replace(/^website\.defects\.\w+\./, 'website.defects.<key>.')

const NAME_CHARS_PER_LINE = 19
const NAME_LINE_PX = 21.7
const BODY_LINE_PX = 18.4
const BODY_CHARS_PER_LINE = 23
// px a two-row card has for its name and its text, with the other page 5 slots at the limits below.
const CARD_ROW_PX = 168
const SOURCE_BASE_CHARS = 190
const SOURCE_CHARS_PER_LINE = 120
const SOURCE_LINE_PX = 13.8
const MIN_CARD = 44
const MAX_CARD = 280

// Words fill a line up to NAME_CHARS_PER_LINE; a longer word breaks across lines.
function nameLines(name: string): number {
  let lines = 1
  let used = 0
  for (const word of name.split(/\s+/).filter(Boolean)) {
    const need = used === 0 ? word.length : used + 1 + word.length
    if (need <= NAME_CHARS_PER_LINE) { used = need; continue }
    if (used > 0) lines++
    lines += Math.floor((word.length - 1) / NAME_CHARS_PER_LINE)
    used = word.length % NAME_CHARS_PER_LINE || NAME_CHARS_PER_LINE
  }
  return lines
}

// The page's source line lists the names (we have not confirmed who owns them) and grows the footer upward by a line for every
// SOURCE_CHARS_PER_LINE characters past two lines; that space comes out of the two card rows.
function footerPx(names: string[]): number {
  const chars = SOURCE_BASE_CHARS + names.reduce((n, x) => n + x.length + 2, 0)
  return Math.max(0, Math.ceil(chars / SOURCE_CHARS_PER_LINE) - 2) * SOURCE_LINE_PX
}

function cardLimit(names: string[]): number {
  const lines = Math.max(...names.map(nameLines))
  const rowPx = CARD_ROW_PX - footerPx(names) / 2
  const room = Math.floor((rowPx - lines * NAME_LINE_PX) / BODY_LINE_PX)
  return Math.min(MAX_CARD, Math.max(MIN_CARD, room * BODY_CHARS_PER_LINE))
}

// Up to three cards fit in one row with the schema limits. Four to six make a second row.
function otherNamesLimits(r: ReportBody): Record<string, number> {
  if (!isOk(r.otherNames) || r.otherNames.items.length <= 3) return {}
  return {
    'otherNames.headline': 56,
    'otherNames.intro': 190,
    'otherNames.cards[].text': cardLimit(r.otherNames.items.map(i => i.name)),
    'otherNames.whyHeadline': 100,
    'otherNames.whyBody': 260,
  }
}

// Page 9 holds up to six cells of defect text. With the site audit band under them the page is tight (about 96 px to spare at these
// limits): the headline and the titles keep to one line and the bodies to three. Without the band there is room for two-line
// headlines and titles and bodies of four lines (about 129 px to spare); the schema's maximums overflow the page either way.
function websiteLimits(r: ReportBody): Record<string, number> {
  if (!isOk(r.website)) return {}
  const band = (r.website.sitemap.audit?.types?.length ?? 0) > 0
  return band
    ? { 'website.headline': 28, 'website.intro': 140, 'website.defects.<key>.title': 26, 'website.defects.<key>.body': 135 }
    : { 'website.headline': 44, 'website.intro': 210, 'website.defects.<key>.title': 38, 'website.defects.<key>.body': 210 }
}

// The profile rows on page 9 (one line of headline, a short body and a fix line each). Fixed, because they render only when raised.
const PROFILE_CHECK_LIMITS: Record<string, number> = {
  'profileChecks.siteMismatch.headline': 36, 'profileChecks.siteMismatch.body': 120, 'profileChecks.siteMismatch.fix': 70,
  'profileChecks.siteHours.headline': 36, 'profileChecks.siteHours.body': 120, 'profileChecks.siteHours.fix': 70,
}

// Page 5 (where you stand): the two tables grow with the searches, and the blue callout sits under them. A page with 8 city searches
// has room for about two lines of callout (measured on a delivered 8-row report: one line left 39 px above the footer rule); with
// 6 or 7 rows about three; fewer rows leave the schema's maximum.
function standingLimits(r: ReportBody): Record<string, number> {
  if (!isOk(r.standing)) return {}
  const rows = Math.max(r.standing.citySearches.length, r.standing.doorSearches.length)
  if (rows >= 8) return { 'standing.callout': 150 }
  if (rows >= 6) return { 'standing.callout': 230 }
  return {}
}

export function slotLimits(r: ReportBody): SlotLimits {
  return { ...otherNamesLimits(r), ...websiteLimits(r), ...standingLimits(r), ...PROFILE_CHECK_LIMITS }
}

// The limit a slot has for this report, when it is tighter than the schema's.
export const limitFor = (limits: SlotLimits, path: string): number | undefined => limits[slotPattern(path)]
