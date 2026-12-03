import { plainReason } from '../collect/reason'
import type { CityVolume, TreatmentPlan } from '../collect/treatments'
import type { RunConfig } from './config'
import type { Runner } from './runner'
import type { RunSession } from './session'
import { planFromTerms } from './setup'
import type { Located, TreatmentRun } from './setup'
import type { RunOptions } from './types'

// The search-terms step of a run (after the terms are derived and measured, before any search from them is bought): the admin sees
// the terms and answers. Whatever the answer, the report is made, unless the admin stops it. Types only in this file: reviewStep.ts
// imports them, so the two steps never import each other.

export interface TermRow { term: string; volume: number | null; primary: boolean; suggested: boolean }
export interface TermsQuestion { kind: 'terms'; businessName: string; terms: TermRow[]; primaries: string[]; typedServices: string[]; warning: string | null }
export type TermsAnswer = { choice: 'suggested' } | { choice: 'terms'; terms: string[] } | { choice: 'cancel' }

export type TermsOutcome = { plan: TreatmentPlan } | { cancelled: string }

const CANCELLED = 'The report was stopped at the search terms. Only the profile and volume checks were bought.'

// The largest measured volume of each phrase across the locations (null when none measured it). Map keeps the order of first appearance.
function volumeByKeyword(volumes: CityVolume[]): Map<string, number | null> {
  const out = new Map<string, number | null>()
  for (const v of volumes) {
    const prev = out.get(v.keyword) ?? null
    out.set(v.keyword, v.volume === null ? prev : Math.max(prev ?? 0, v.volume))
  }
  return out
}

// Words of 4 or more letters: shorter ones ("spa", "vet") cannot tell one trade from another.
const wordsOf = (s: string): string[] => s.toLowerCase().match(/[a-z]{4,}/g) ?? []

// The searches start from the primary category. When no suggested term shares a word with it, the list is probably not the business's trade.
function termsWarning(primaries: string[], suggested: Set<string>): string | null {
  const head = primaries[0]
  const headWords = new Set(primaries.flatMap(wordsOf))
  if (!head || !headWords.size) return null
  const mentions = [...suggested].some(t => wordsOf(t).some(w => headWords.has(w)))
  return mentions ? null : `None of the suggested terms mention ${head}, Google's main category for this business.`
}

export function buildTermsQuestion(got: TreatmentRun, businessName: string, typedServices: string[]): TermsQuestion {
  const suggested = new Set(got.plan.treatments.map(t => t.keyword))
  const volumes = volumeByKeyword(got.plan.volumes)
  const keywords = new Set([...volumes.keys(), ...suggested])
  const terms = [...keywords].map((term): TermRow => ({ term, volume: volumes.get(term) ?? null, primary: got.primaries.includes(term), suggested: suggested.has(term) }))
  return { kind: 'terms', businessName, terms, primaries: got.primaries, typedServices, warning: termsWarning(got.primaries, suggested) }
}

// The admin's list replaces the derived one; an empty result keeps the derived list rather than searching nothing.
async function termsPlan(config: RunConfig, session: RunSession, located: Located, terms: string[], fallback: TreatmentPlan): Promise<TreatmentPlan> {
  const plan = await planFromTerms(config, session, located, terms)
  if (!plan.treatments.length) return fallback
  // The volumes already measured for the chosen phrases stay, so the volumes page and the pair figures are not blanked by the admin's edit.
  const chosen = new Set(plan.treatments.map(t => t.keyword))
  const volumes = fallback.volumes.filter(v => chosen.has(v.keyword))
  const volumeOf = (locationId: string, keyword: string): number | null => volumes.find(v => v.locationId === locationId && v.keyword === keyword)?.volume ?? null
  return { ...plan, volumes, volumeChecked: fallback.volumeChecked, source: fallback.source, pairs: plan.pairs.map(p => ({ ...p, volume: volumeOf(p.locationId, p.keyword) })) }
}

// A failed question never stops the report: the run goes on with the derived terms.
export async function termsStep(config: RunConfig, located: Located, session: RunSession, got: TreatmentRun, o: RunOptions, run: Runner): Promise<TermsOutcome> {
  const hook = o.review
  const nothingToAsk = !got.plan.treatments.length && !got.plan.volumes.length
  if (!hook?.askTerms || config.termsConfirmed || nothingToAsk) {
    run.emit('treatments', got.plan.treatments.length ? 'done' : 'unavailable', `${got.plan.pairs.length} search pairs`)
    return { plan: got.plan }
  }
  const question = buildTermsQuestion(got, config.company.name, config.services ?? [])
  run.emit('treatments', 'waiting', question.warning ?? 'confirm the search terms')
  try {
    const answer = await hook.askTerms(question)
    if (answer.choice === 'cancel') { run.emit('treatments', 'unavailable', 'stopped by the user'); return { cancelled: CANCELLED } }
    const plan = answer.choice === 'terms' ? await termsPlan(config, session, located, answer.terms, got.plan) : got.plan
    run.emit('treatments', 'done', `${plan.pairs.length} search pairs`)
    return { plan }
  } catch (e) {
    run.emit('treatments', 'skipped', `the search terms could not be confirmed (${plainReason(e, 80)})`)
    return { plan: got.plan }
  }
}
