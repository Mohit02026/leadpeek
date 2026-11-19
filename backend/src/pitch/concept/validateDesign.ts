import type { Facts } from '../types'
import type { RivalPattern } from './competitors/pattern'
import { recipeIds } from './knowledge/recipes'
import type { ConceptBrief } from './schema'
import type { ConceptVariant } from './prompt'

// Checks for the design-knowledge variants: the Design Read is complete and honest, the dials point at the page, one
// memorable moment is named, the generic version is stated and left, and (full) the page differs from the top rivals.
// The base variant has none of these fields and passes straight through.

export interface DesignContext { variant: ConceptVariant; sector: string; rivals: RivalPattern[] }

const EMPTY_LANGUAGE = /^\s*(a\s+)?(modern|clean|sleek|minimali?st(ic)?|professional|elegant)(\s*(,|and|&)\s*(modern|clean|sleek|minimali?st(ic)?|professional|elegant))*\s*(design|look|style|page|feel)?\s*$/i

const key = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const names = (r: RivalPattern): string[] => [key(r.name), key(r.domain.replace(/\.[a-z]{2,}$/i, ''))].filter(Boolean)
const matches = (entry: string, r: RivalPattern): boolean => names(r).some(n => key(entry).includes(n) || n.includes(key(entry)))

function readProblems(c: ConceptBrief, d: DesignContext, facts: Facts): string[] {
  const r = c.designRead
  if (!r) return ['designRead is missing; write the Design Read first']
  const out: string[] = []
  if (EMPTY_LANGUAGE.test(r.visualLanguage)) out.push(`visualLanguage "${r.visualLanguage}" is an empty label; name a specific family such as "warm humanist clinic" or "quiet editorial catalogue"`)
  const ids = recipeIds(d.sector)
  if (r.recipe !== null && !ids.includes(r.recipe)) out.push(`recipe "${r.recipe}" is not one of the routed candidates: ${ids.join(', ')}`)
  if (!r.recipeAdaptation) out.push(r.recipe === null ? 'recipe is null; recipeAdaptation must give the reason' : 'a recipe needs recipeAdaptation: how it changes for this client')
  const dl = r.dials
  if (r.mode === 'redesign-preserve' && dl.fidelity.value < 8) out.push('mode redesign-preserve needs fidelity 8 or more')
  if (r.mode === 'redesign-overhaul' && dl.fidelity.value > 8) out.push('mode redesign-overhaul keeps the brand loosely: fidelity 8 or less')
  if (dl.assets.value >= 7 && !facts.photos.hero) out.push('assets 7 or more means the page fails without real photographs, and the client has none')
  return out
}

function momentProblems(c: ConceptBrief): string[] {
  const out: string[] = []
  if (!c.memorableMoment || !c.memorableSection) return ['name the memorable moment: memorableMoment and memorableSection']
  if (!c.sections.some(s => s.id === c.memorableSection)) out.push(`memorableSection "${c.memorableSection}" is not one of the section ids`)
  if (!c.genericVersion || !c.howThisDiffers) out.push('write genericVersion (what an average page for this trade would do) and howThisDiffers')
  else if (key(c.genericVersion) === key(c.howThisDiffers)) out.push('howThisDiffers repeats genericVersion; say what your plan does instead')
  return out
}

function layoutProblems(c: ConceptBrief, d: DesignContext): string[] {
  if (d.variant !== 'designer') return []
  const m = c.layoutMoves ?? []
  return m.length < 2 ? ['layoutMoves needs 2 to 4 moves taken from the layout reference, each saying how it adapts to this client'] : []
}

function rivalProblems(c: ConceptBrief, d: DesignContext): string[] {
  if (d.variant !== 'full' || d.rivals.length === 0) return []
  const out: string[] = []
  const entries = c.differsFrom ?? []
  for (const r of [...d.rivals].sort((a, b) => a.rank - b.rank).slice(0, 2)) {
    if (!entries.some(e => matches(e.competitor, r))) out.push(`differsFrom has no entry for the rival "${r.name}"; name at least two of colour, typography, imagery, layout in which you differ`)
  }
  for (const e of entries) if (!d.rivals.some(r => matches(e.competitor, r))) out.push(`differsFrom names "${e.competitor}", which is not one of the measured rivals`)
  return out
}

export function designProblems(c: ConceptBrief, d: DesignContext | undefined, facts: Facts): string[] {
  if (!d || d.variant === 'base') return []
  return [...readProblems(c, d, facts), ...momentProblems(c), ...layoutProblems(c, d), ...rivalProblems(c, d)]
}
