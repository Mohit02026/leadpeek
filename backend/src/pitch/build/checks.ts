import type { EvalFailure, Facts } from '../types'
import { kitLint } from '../kit/kitLint'
import { evalStatic } from '../../lib/pitchEval'
import { copyCheck } from './copyCheck'
import { PAGE_LEVEL } from './snippets'
import type { Issue, Part } from './types'

// Checks run on the builder's output before it is accepted: copy (B5), kit
// lint (attributed to the block whose id it names), structure, the static
// rubric items a hero can fail on its own, and the injected measure loop.

export function copyIssues(part: Part, facts: Facts): Issue[] {
  return copyCheck(part.html, facts).map(i => ({ rowId: part.row.id, source: 'copy' as const, message: `${i.kind}: "${i.text}"${i.selector ? ` (in ${i.selector})` : ''} - ${i.message}` }))
}

export function structureIssues(part: Part): Issue[] {
  const out: Issue[] = []
  const ix = part.row.interaction
  if (ix && !PAGE_LEVEL.has(ix) && !part.html.includes(`data-ix="${ix}"`)) {
    out.push({ rowId: part.row.id, source: 'structure', message: `the row names interaction ${ix} but its markup (data-ix="${ix}") is missing` })
  }
  if (/\b(lorem ipsum|placeholder|Service one|Reviewer name|Review text goes here|Describe photo)\b/i.test(part.html)) {
    out.push({ rowId: part.row.id, source: 'structure', message: 'placeholder text from the snippet is still in the markup' })
  }
  return out
}

// Kit lint on a probe page. The probe holds the accepted blocks (lint clean)
// plus the block under test, so every failure belongs to that block.
export function lintIssues(page: string, rowId: string): Issue[] {
  return kitLint(page).map(f => ({ rowId, source: 'lint' as const, message: `kit ${f.rule}: ${f.message}${f.selector ? ` (${f.selector})` : ''}` }))
}

// On the final page: the blocks a lint failure names by id.
export function blamed(page: string, parts: Part[]): Set<string> {
  const out = new Set<string>()
  for (const f of kitLint(page)) {
    const text = `${f.selector ?? ''} ${f.message}`
    for (const p of parts) if (new RegExp(`#${p.row.id}(?![\\w-])`).test(text)) out.add(p.row.id)
  }
  return out
}

const HERO_RUBRIC = new Set(['media', 'type-scale', 'tell-centered', 'tell-chrome', 'tell-gradient', 'type-families'])

export function heroRubricIssues(page: string, heroId: string): Issue[] {
  return evalStatic(page).filter(r => HERO_RUBRIC.has(r.id) && !r.ok).map(r => ({ rowId: heroId, source: 'rubric' as const, message: `${r.id}: ${r.detail}` }))
}

// Failures that only make sense for the whole page are ignored on the hero page.
const PAGE_ONLY = /^(sections|copy|content-depth|interaction|section-|seo-anchors|seo-outline|seo-words|seo-nap-address|tell-skeleton|tell-cards|palette|claim-|ledger|concept-label|tail-empty)/

export function measureIssues(failures: EvalFailure[], heroId: string): Issue[] {
  return failures.filter(f => f.severity === 'block' && !PAGE_ONLY.test(f.check))
    .map(f => ({ rowId: heroId, source: 'measure' as const, message: `${f.check}${f.width ? ` at ${f.width}px` : ''}${f.scheme ? ` ${f.scheme}` : ''}: ${f.message}${f.selector ? ` (${f.selector})` : ''}` }))
}

export const issueText = (issues: Issue[]): string[] => [...new Set(issues.map(i => `[${i.source}] ${i.message}`))]
