import { plainReason } from '../collect/reason'
import { needsAnswer, reviewBusiness } from './reviewCheck'
import type { ModelCall, ReviewVerdict } from './reviewCheck'
import type { ReviewEvidence } from './reviewPrompt'
import type { RunConfig } from './config'
import type { Runner } from './runner'
import { deriveServices } from './services'
import type { Located } from './setup'
import type { RunOptions } from './types'
import type { TermsAnswer, TermsQuestion } from './termsStep'

// The review step of a run (after the Google profiles are found, before anything else is bought): the fit and spelling check,
// and, when it finds something, a question to the user that the run waits for. Whatever the user answers, the report is made.

export interface ReviewQuestion extends ReviewVerdict {
  typedType: string
  typedServices: string[]
  businessName: string
  google: Array<{ title: string | null; categories: string[] }>
}

// `fresh`: from here on the run does not read stored answers (it is the run's cache, not its config, that acts on it: see seoReportRun).
export type ReviewAnswer =
  | { choice: 'typed'; type: string; services: string[]; fresh?: boolean }
  | { choice: 'google'; fresh?: boolean }
  | { choice: 'cancel' }

// `ask` shows the question to the user and gives back the answer. `check` replaces the model call (tests).
// `askTerms` is the search-terms question (termsStep.ts), asked after the terms are measured; absent: no question.
export interface ReviewHook { typedType: string; ask: (q: ReviewQuestion) => Promise<ReviewAnswer>; askTerms?: (q: TermsQuestion) => Promise<TermsAnswer>; check?: ModelCall }

export type ReviewOutcome = { config: RunConfig } | { cancelled: string }

const CANCELLED = 'The report was stopped at the check before the business was searched. Nothing more was spent.'

async function evidenceOf(config: RunConfig, located: Located, typedType: string, o: RunOptions): Promise<{ ev: ReviewEvidence; google: ReviewQuestion['google'] }> {
  const google = located.resolved.map(l => {
    const p = located.resolution.profiles.get(l.cid)
    return { title: p?.title ?? null, categories: p?.categories ?? [] }
  })
  const cities = located.forCity.map(l => l.city)
  let siteServices: string[] = []
  try { siteServices = (await deriveServices(config.company.url, [], cities, o.get, [config.company.name])).services } catch { /* the site is extra evidence */ }
  const host = new URL(config.company.url).hostname
  const places = located.forCity.map(l => [l.city, l.region].filter(Boolean).join(', '))
  return { ev: { typedType, typedServices: config.services ?? [], businessName: config.company.name, host, places, profiles: google, siteServices }, google }
}

// The user's answer becomes the run's config. The typed type replaces Google's primary category; typed services are searched with the
// usual volume check, so a mistyped one is dropped there. Spelling fixes the user accepted arrive already applied in the answer.
export function applyAnswer(config: RunConfig, answer: ReviewAnswer): RunConfig | null {
  if (answer.choice === 'cancel') return null
  if (answer.choice === 'google') return { ...config, reviewed: true }
  const next: RunConfig = { ...config, reviewed: true, searchAs: answer.type.trim() }
  if (answer.services.length) next.services = answer.services
  else delete next.services
  return next
}

const summary = (answer: ReviewAnswer, searchAs?: string): string =>
  answer.choice === 'typed' ? `searching as "${searchAs}"` : "using Google's categories"

export async function reviewStep(config: RunConfig, located: Located, o: RunOptions, run: Runner): Promise<ReviewOutcome> {
  const hook = o.review
  if (!hook || config.reviewed) return { config }
  run.emit('review', 'running')
  try {
    const { ev, google } = await evidenceOf(config, located, hook.typedType, o)
    const verdict = await reviewBusiness(ev, hook.check)
    if (!needsAnswer(verdict)) { run.emit('review', 'done', verdict.reason); return { config } }
    run.emit('review', 'waiting', verdict.reason)
    const answer = await hook.ask({ ...verdict, typedType: ev.typedType, typedServices: ev.typedServices, businessName: ev.businessName, google })
    const next = applyAnswer(config, answer)
    if (!next) { run.emit('review', 'unavailable', 'stopped by the user'); return { cancelled: CANCELLED } }
    run.emit('review', 'done', summary(answer, next.searchAs))
    return { config: next }
  } catch (e) {
    // The check never stops a report by failing: the run goes on with what it was given.
    run.emit('review', 'skipped', `the check could not run (${plainReason(e, 80)})`)
    return { config }
  }
}
