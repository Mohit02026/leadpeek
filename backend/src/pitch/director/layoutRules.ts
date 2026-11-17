import type { DesignBrief } from '../types'
import { LAYOUT_FAMILIES, familyOf, isFamily, isRuled } from './layouts'

// Diversity rules across one brief and against the trade's recent briefs (TT3).
// Why: the C7b pages shared one ruled contact table and one label-and-rule list,
// so two sites of one trade read as one template. Each rule breaks one repeat.

export const CONTACT_HISTORY = 4
export const MIN_FAMILIES = 4
export const PADDINGS: readonly string[] = ['airy', 'normal', 'tight']

type Kind = DesignBrief['sections'][number]['kind']

const familyOfKind = (b: DesignBrief, kind: Kind): string | undefined => {
  const s = b.sections.find(x => x.kind === kind)
  return s ? familyOf(s.layout) : undefined
}

export const contactFamilyOf = (b: DesignBrief): string | undefined => familyOfKind(b, 'contact')

// Contact families of the last briefs of this trade, oldest first.
export function recentContactFamilies(recent: DesignBrief[]): string[] {
  return recent.slice(-CONTACT_HISTORY).map(contactFamilyOf).filter((f): f is string => !!f)
}

function contactHistory(b: DesignBrief, recent: DesignBrief[]): string[] {
  const c = contactFamilyOf(b)
  if (!c || !recentContactFamilies(recent).includes(c)) return []
  return [`contact layout "${c}" is the contact layout of a recent brief of this trade (last ${CONTACT_HISTORY}); pick a different contact family`]
}

function contactAgainstServices(b: DesignBrief): string[] {
  const c = contactFamilyOf(b), s = familyOfKind(b, 'services')
  if (!c || !s) return []
  if (c === s) return [`contact and services both use "${c}"; give the contact its own family`]
  if (isRuled(c) && isRuled(s)) return [`contact ("${c}") and services ("${s}") are both ruled lists; make one of them unruled (e.g. inline-sentence-list, definition-stack, contact-statement)`]
  return []
}

function footerProblems(b: DesignBrief): string[] {
  const f = familyOfKind(b, 'footer')
  return f && isRuled(f) ? [`footer uses the ruled list "${f}"; the footer takes footer-columns, bar or an unruled family`] : []
}

function distinctProblems(b: DesignBrief): string[] {
  const fams = new Set(b.sections.map(s => familyOf(s.layout)).filter(Boolean))
  return fams.size >= MIN_FAMILIES ? [] : [`the brief uses ${fams.size} distinct layout families; at least ${MIN_FAMILIES} across the page`]
}

function paddingProblems(b: DesignBrief): string[] {
  return b.sections.flatMap(s => {
    if (s.padding === undefined || PADDINGS.includes(s.padding)) return []
    return [`section "${s.id}" padding "${String(s.padding)}" is not airy, normal or tight`]
  })
}

// Layout rules that compare sections with each other or with the trade's history.
export function diversityProblems(b: DesignBrief, recent: DesignBrief[] = []): string[] {
  return [...contactHistory(b, recent), ...contactAgainstServices(b), ...footerProblems(b), ...distinctProblems(b), ...paddingProblems(b)]
}

// Families that need own photos are unusable for a client without any.
export function photoFamilyProblems(b: DesignBrief, hasPhotos: boolean): string[] {
  if (hasPhotos) return []
  return b.sections.flatMap(s => {
    const fam = familyOf(s.layout)
    return fam && isPhotoFamily(fam) ? [`section "${s.id}" uses "${fam}", which needs own photos; the client has none`] : []
  })
}

const isPhotoFamily = (fam: string): boolean => isFamily(fam) && LAYOUT_FAMILIES[fam].needsPhotos === true
