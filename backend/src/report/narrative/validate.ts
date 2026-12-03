import { Narrative, isOk } from '../types'
import { limitFor, slotLimits } from './budget'
import { buildCorpus } from './corpus'
import type { Corpus, ReportBody } from './corpus'
import { unknownWords, vocabReason } from './gate'
import { hedgeRule, nameRules, numberRules, specialRules, unconfirmedOthers, wordingRules } from './rules'
import { expectedKeys } from './slots'
import { directorySurgeIssues, kitLengthIssues, weakEvidenceIssues } from './validateKit'
import type { ExpectedKeys } from './slots'
import { resolvePath } from '../checks'
import type { FindingKind } from '../types'
import type { ZodIssue } from 'zod'

// The code validator. It reads a narrative and the measured data and returns
// issues with the slot and the reason. It never rewrites text. An empty list
// means every number, name, quote, phone, path and domain in the text is in the
// data, no banned wording is used, the hedge sits where another business is
// named, every slot fits its length and every list matches its keys.

export interface NarrativeIssue { slot: string; reason: string }

const SKIP_LEAF = /(?:^|\.|\])(?:locationId|questionId|assistant|id|key)$/

function leaves(v: unknown, path: string, out: Array<[string, string]>): void {
  if (typeof v === 'string') { if (!SKIP_LEAF.test(path)) out.push([path, v]); return }
  if (Array.isArray(v)) { v.forEach((x, i) => leaves(x, `${path}[${i}]`, out)); return }
  if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) leaves(x, path ? `${path}.${k}` : k, out)
}

const slotPath = (p: ReadonlyArray<string | number>): string =>
  p.reduce<string>((acc, x) => (typeof x === 'number' ? `${acc}[${x}]` : acc ? `${acc}.${x}` : String(x)), '')

function lengthIssues(n: unknown): { issues: NarrativeIssue[]; structural: boolean } {
  const r = Narrative.safeParse(n)
  if (r.success) return { issues: [], structural: false }
  const issues: NarrativeIssue[] = []
  let structural = false
  for (const i of r.error.issues as ZodIssue[]) {
    const slot = slotPath(i.path)
    if (i.code === 'too_big' && i.type === 'string') {
      const len = String(resolvePath(n, slot) ?? '').length
      issues.push({ slot, reason: `over length: ${len} characters, the limit is ${String(i.maximum)}` })
    } else {
      structural = true
      issues.push({ slot: slot || '(root)', reason: i.message })
    }
  }
  return { issues, structural }
}

// Slots whose limit is tighter than the schema's for this report (budget.ts): the layout has less room than the schema allows.
function budgetIssues(found: Array<[string, string]>, report: ReportBody, already: NarrativeIssue[]): NarrativeIssue[] {
  const limits = slotLimits(report)
  const flagged = new Set(already.map(i => i.slot))
  return found.flatMap(([slot, t]) => {
    const max = limitFor(limits, slot)
    return max !== undefined && t.length > max && !flagged.has(slot) ? [{ slot, reason: `over length: ${t.length} characters, the limit is ${max}` }] : []
  })
}

function sameList(slot: string, got: string[], want: string[], what: string): NarrativeIssue[] {
  if (got.join('|') === want.join('|')) return []
  return [{ slot, reason: `${what} must be exactly [${want.join(', ')}] in that order; got [${got.join(', ')}]` }]
}

function structureIssues(n: Narrative, e: ExpectedKeys): NarrativeIssue[] {
  const v = n.aiCheck.verdicts.map(x => `${x.questionId}/${x.assistant}`)
  return [
    ...sameList('grids.captions', n.grids.captions.map(x => x.locationId), e.captions, 'caption locationIds'),
    ...sameList('otherNames.cards', n.otherNames.cards.map(x => x.id), e.cards, 'card ids'),
    ...sameList('aiCheck.verdicts', v, e.verdicts.map(x => `${x.questionId}/${x.assistant}`), 'verdict questionId/assistant pairs'),
    ...sameList('plan.steps', n.plan.steps.map(x => x.key), e.steps, 'step keys'),
  ]
}

function textIssues(slot: string, text: string, c: Corpus, others: ReturnType<typeof unconfirmedOthers>): NarrativeIssue[] {
  if (!text.trim()) return [{ slot, reason: 'empty text' }]
  const sp = specialRules(text, c)
  const reasons = [
    ...wordingRules(text, sp.rest, c), ...sp.reasons,
    ...numberRules(sp.rest, c), ...nameRules(sp.rest, c), ...hedgeRule(text, others),
    ...(vocabMode() === 'enforce' ? vocabRule(sp.rest, c) : []),
  ]
  return reasons.map(reason => ({ slot, reason }))
}

// The vocabulary gate (gate.ts): 'enforce' makes an unknown word an issue like any other (it goes through the repair round), 'warn' only
// lists them (vocabWarnings), 'off' skips it. Default 'enforce' (checked on live narratives for four businesses); REPORT_VOCAB_GATE=warn or off overrides it.
export type VocabMode = 'off' | 'warn' | 'enforce'
export function vocabMode(): VocabMode {
  const v = process.env.REPORT_VOCAB_GATE
  return v === 'warn' || v === 'off' ? v : 'enforce'
}

function vocabRule(rest: string, c: Corpus): string[] {
  const words = unknownWords(rest, c)
  return words.length ? [vocabReason(words)] : []
}

// Every slot with a word the gate does not know, whatever the mode. Used to see what the gate would say before it is enforced.
export function vocabWarnings(report: ReportBody, narrative: Narrative): NarrativeIssue[] {
  const c = buildCorpus(report)
  const found: Array<[string, string]> = []
  leaves(narrative, '', found)
  return found.flatMap(([slot, t]) => vocabRule(specialRules(t, c).rest, c).map(reason => ({ slot, reason })))
}

// A plan step may name another business only when one of the findings it cites points at that item.
function stepScopeIssues(n: Narrative, r: ReportBody): NarrativeIssue[] {
  if (!isOk(r.otherNames)) return []
  const items = r.otherNames.items
  const out: NarrativeIssue[] = []
  n.plan.steps.forEach((s, i) => {
    const step = r.plan.steps[i]
    if (!step) return
    const covered = new Set(step.cites.flatMap(id => (r.findings.find(f => f.id === id)?.evidence ?? []).map(e => resolvePath(r, e.path))))
    const text = `${s.title} ${s.detail}`.toLowerCase().replace(/[^a-z0-9]/g, '')
    for (const it of items) {
      const named = text.includes(it.name.toLowerCase().replace(/[^a-z0-9]/g, ''))
      if (named && ![...covered].some(x => x === it)) out.push({ slot: `plan.steps[${i}]`, reason: `names "${it.name}", which none of the findings this step cites (${step.cites.join(', ')}) points at` })
    }
  })
  return out
}

// Words that name a kind of work. A plan step may use one only when a finding it cites is about it, and the intro may talk about names
// only when a step is about names, so the plan never describes work this client does not need.
const TOPICS: Array<[RegExp, FindingKind[], string]> = [
  [/\bbooking\b/i, ['site-broken-booking'], 'the booking link'],
  [/\bschema\b/i, ['site-no-schema'], 'business schema'],
  [/\baudit\b/i, ['site-audit-issues'], 'the site audit'],
  [/\btest (?:and copy )?pages?\b/i, ['site-test-pages'], 'test pages'],
  [/\bduplicate pages?\b/i, ['site-duplicate-pages'], 'duplicate pages'],
  [/\bthin\b/i, ['site-thin-location-page'], 'a thin location page'],
  [/\bcategor(?:y|ies)\b/i, ['profile-category-gap', 'grid-rival-leads'], 'profile categories'],
  [/\bstreet address\b/i, ['profile-site-mismatch'], 'the street address'],
  [/\bopening hours\b/i, ['profile-hours-missing'], 'opening hours'],
]
const NAME_STEP = /^(second-profile|one-name-everywhere)$/

function planFitIssues(n: Narrative, r: ReportBody): NarrativeIssue[] {
  const out: NarrativeIssue[] = []
  n.plan.steps.forEach((s, i) => {
    const step = r.plan.steps[i]
    if (!step) return
    const kinds = new Set(step.cites.map(id => r.findings.find(f => f.id === id)?.kind))
    for (const [re, allowed, what] of TOPICS) {
      if (re.test(`${s.title} ${s.detail}`) && !allowed.some(k => kinds.has(k))) out.push({ slot: `plan.steps[${i}]`, reason: `talks about ${what}, but none of the findings this step cites (${step.cites.join(', ')}) is about it` })
    }
  })
  if (/\bnames?\b/i.test(n.plan.intro) && !r.plan.steps.some(s => NAME_STEP.test(s.key))) out.push({ slot: 'plan.intro', reason: 'talks about names, but no step in the plan is about names' })
  return out
}

// A profile finding the report holds needs its text: the page 9 row and the fix card read the slot. Reported at the whole
// profileChecks object, so the template fills it in as one piece.
function profileIssues(n: Narrative, r: ReportBody): NarrativeIssue[] {
  const need: Array<[FindingKind, 'siteMismatch' | 'siteHours']> = [['profile-site-mismatch', 'siteMismatch'], ['profile-hours-missing', 'siteHours']]
  return need.flatMap(([kind, key]) => (r.findings.some(f => f.kind === kind) && !n.profileChecks?.[key] ? [{ slot: 'profileChecks', reason: `a ${kind} finding needs its text in profileChecks.${key}` }] : []))
}

export function validateNarrative(report: ReportBody, narrative: Narrative): NarrativeIssue[] {
  const len = lengthIssues(narrative)
  if (len.structural) return len.issues
  const c = buildCorpus(report), others = unconfirmedOthers(report)
  const found: Array<[string, string]> = []
  leaves(narrative, '', found)
  const text = found.flatMap(([slot, t]) => textIssues(slot, t, c, others))
  const budget = budgetIssues(found, report, len.issues)
  return [
    ...len.issues, ...budget, ...kitLengthIssues(found, [...len.issues, ...budget]),
    ...structureIssues(narrative, expectedKeys(report)), ...text, ...stepScopeIssues(narrative, report), ...planFitIssues(narrative, report),
    ...profileIssues(narrative, report), ...weakEvidenceIssues(narrative, report), ...directorySurgeIssues(found),
  ]
}
