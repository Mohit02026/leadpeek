import type { DesignBrief, SectionMapRow } from '../types'

// Section layouts start with a code-owned family name, then the concrete
// detail: "index-list | 12 columns, numbered rows span 2-11, ...". The family
// is what neighbour, repetition and history checks compare, because free text
// always differs and so proves nothing about structure.

type SectionKind = SectionMapRow['kind']

export interface FamilySpec {
  // What the builder receives for this family: the concrete composition.
  description: string
  // Section kinds the family suits; omitted means any body section.
  suits?: readonly SectionKind[]
  // Needs at least one own photo; a client without photos cannot feed it.
  needsPhotos?: boolean
  // A label-and-rule list. Services and contact may not both be ruled (the C7b repeat).
  ruled?: boolean
  avoid?: string
}

const SPECS = {
  'full-bleed': { description: 'media or a flat colour band from edge to edge, content laid on or inside it' },
  'asymmetric-split': { description: 'two columns of unequal width (5/7, 4/8, 3/9), one side text and one side media or list' },
  'offset-column': { description: 'one narrow text column pushed off-centre on a wide grid, the rest of the width left empty' },
  'centred-column': { description: 'one narrow centred column with short lines' },
  'index-list': { description: 'numbered or labelled full-width rows, one item per row, no boxes', ruled: true, avoid: 'boxed rows; cards' },
  'spec-table': { description: 'label and value rows like a data sheet (hours, areas, contact)', ruled: true },
  'multi-column-text': { description: 'three or four columns of plain text with no boxes or icons' },
  'mosaic': { description: 'a grid of images of mixed sizes and aspect ratios', needsPhotos: true },
  'inset-media': { description: 'one inset photo inside the margins with a caption line under it', needsPhotos: true },
  'sticky-label': { description: 'a sticky label or heading on one side while the content scrolls beside it' },
  'colour-bands': { description: 'stacked full-width bands of different flat colours, one statement each' },
  'strip': { description: 'one horizontal row that scrolls or moves (marquee, film strip)' },
  'oversized-type': { description: 'one word or line set as large as the width allows' },
  'quote-block': { description: 'one large quote with its author, nothing else' },
  'bar': { description: 'a thin full-width bar (header and footer only)' },
  'footer-columns': { description: 'a footer of 2 to 4 short columns (footer only)' },
  'cards-on-photo': {
    description: 'two to four own photos as tiles of equal height, each with a solid caption panel in the ground colour under its lower edge; the photo itself carries no text',
    suits: ['services', 'gallery', 'areas'], needsPhotos: true,
    avoid: 'text laid over a photo; a gradient scrim; icon features; a three-up grid of text boxes',
  },
  'inline-sentence-list': {
    description: 'the items run as one flowing sentence at body size, the key terms in the heavier weight, separated by commas, one to three lines at the text width',
    suits: ['services', 'areas', 'about'],
    avoid: 'bullets, numbers or one item per line',
  },
  'contact-statement': {
    description: 'the phone number set at display size as the closing line on the text edge; address and hours as plain body lines under it; no table, no rules, no label column',
    suits: ['contact'],
    avoid: 'label and value rows; ruled lines; a booking card',
  },
  'split-proof-band': {
    description: 'the rating and review count set large in the left third, one verbatim review at body size in the right two-thirds, on the ground colour',
    suits: ['proof', 'reviews'],
    avoid: 'a rating that is not in Facts; a paraphrased review; star icons',
  },
  'staggered-editorial': {
    description: 'text and photo pairs offset: the text block in columns 1-6 with its photo in columns 8-12 one row lower, the next pair mirrored to the left',
    suits: ['about', 'services', 'gallery'], needsPhotos: true,
    avoid: 'the same offset repeated for every pair; photos cropped to identical boxes',
  },
  'definition-stack': {
    description: 'each service name in columns 1-4 set in the display face, one factual line in columns 6-12 at body size; rows separated by spacing only',
    suits: ['services'],
    avoid: 'rules or boxes between rows; a description longer than one line',
  },
  'pull-quote-wall': {
    description: 'two or three verbatim reviews: the strongest at a large size (never above the second display step) across columns 1-8, the others at body size side by side in one aligned row below it, columns 1-6 and 7-12, each with its author line',
    suits: ['reviews', 'proof'],
    avoid: 'a paraphrased review; more than three quotes; an invented rating; staggered or offset quotes; large empty gaps between quotes; a giant quote in a narrow column',
  },
  'areas-running-line': {
    description: 'the service-area names run as one line across the full width separated by middle dots, the client city first in the heavier weight, at most two lines',
    suits: ['areas'],
    avoid: 'one area per row; an invented area',
  },
} as const

export const LAYOUT_FAMILIES: Readonly<Record<keyof typeof SPECS, FamilySpec>> = SPECS
export type LayoutFamily = keyof typeof SPECS

const FAMILY_IDS = Object.keys(LAYOUT_FAMILIES) as LayoutFamily[]
const EDGE_ONLY: ReadonlySet<string> = new Set(['bar', 'footer-columns'])
// Families allowed once per page; the C7 trial pages repeated giant words and bands everywhere.
export const ONCE_PER_PAGE: readonly LayoutFamily[] = ['oversized-type', 'colour-bands', 'full-bleed']
export const MIN_LAYOUT_DETAIL = 40

export const familyOf = (layout: string | undefined): string => (layout ?? '').split('|')[0].trim().toLowerCase()
export const isFamily = (s: string): s is LayoutFamily => (FAMILY_IDS as string[]).includes(s)
export const isRuled = (s: string): boolean => isFamily(s) && LAYOUT_FAMILIES[s].ruled === true

const isEdge = (s: SectionMapRow): boolean => s.kind === 'header' || s.kind === 'footer'
export const bodySections = (b: DesignBrief): SectionMapRow[] => b.sections.filter(s => !isEdge(s))

// The section-structure signature: layout families of the body sections, in order.
export const layoutSignature = (b: DesignBrief): string[] => bodySections(b).map(s => familyOf(s.layout))

function suitProblem(s: SectionMapRow, fam: LayoutFamily): string[] {
  const suits = LAYOUT_FAMILIES[fam].suits
  return suits && !suits.includes(s.kind) ? [`section "${s.id}" uses "${fam}", which suits ${suits.join(', ')} sections, not ${s.kind}`] : []
}

function rowProblems(s: SectionMapRow): string[] {
  const fam = familyOf(s.layout)
  if (!s.layout) return [`section "${s.id}" has no layout; write "family | concrete detail"`]
  if (!isFamily(fam)) return [`section "${s.id}" layout family "${fam}" is not one of: ${FAMILY_IDS.join(', ')}`]
  const out: string[] = []
  if (EDGE_ONLY.has(fam) && !isEdge(s)) out.push(`section "${s.id}" uses "${fam}", which is for the header or footer only`)
  out.push(...suitProblem(s, fam))
  const detail = (s.layout.split('|')[1] ?? '').trim()
  if (detail.length < MIN_LAYOUT_DETAIL) out.push(`section "${s.id}" layout detail is too thin; name columns, alignment, density and what sits where (${MIN_LAYOUT_DETAIL}+ characters after "|")`)
  return out
}

// Adjacent sections (header and footer included) may not share a family; the
// once-per-page families count body sections only.
function neighbourProblems(all: SectionMapRow[], body: SectionMapRow[]): string[] {
  const out: string[] = []
  for (let i = 1; i < all.length; i++) {
    const a = familyOf(all[i - 1].layout), b = familyOf(all[i].layout)
    if (a && a === b) out.push(`sections "${all[i - 1].id}" and "${all[i].id}" are neighbours with the same layout family "${a}"; change one`)
  }
  for (const fam of ONCE_PER_PAGE) {
    const n = body.filter(s => familyOf(s.layout) === fam).length
    if (n > 1) out.push(`layout family "${fam}" is used ${n} times; at most once per page`)
  }
  return out
}

export function layoutProblems(b: DesignBrief): string[] {
  return [...b.sections.flatMap(rowProblems), ...neighbourProblems(b.sections, bodySections(b))]
}

// Share of positions where two signatures differ (the longer one's extra positions count as different).
export function signatureDistance(a: string[], b: string[]): number {
  const n = Math.max(a.length, b.length)
  if (n === 0) return 0
  let diff = 0
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) diff++
  return diff / n
}
