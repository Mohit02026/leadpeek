import type { CityVolume, TreatmentPlan } from '../report/collect/treatments'
import type { Treatment } from '../report/collect/context'
import { parseRunConfig } from '../report/run/config'
import { makeRunner } from '../report/run/runner'
import type { Runner } from '../report/run/runner'
import type { RunSession } from '../report/run/session'
import type { Located, TreatmentRun } from '../report/run/setup'
import type { Progress, RunOptions } from '../report/run/types'
import { buildTermsQuestion, termsStep } from '../report/run/termsStep'
import type { TermsAnswer, TermsQuestion } from '../report/run/termsStep'
import { AnswerBody, TermsAnswerBody, answerReview, askAndWait, pendingQuestion } from '../services/seoReviewState'

// Usage: npx tsx src/scripts/checkTermsStep.ts   (run from backend/)
// Offline. The search-terms question: the rows and the warning built from a measured run, the admin's answer applied to the plan
// (suggested, own terms, stopped), the step's guards, and the answer bodies and the wait for them.

let failures = 0
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'} ${what}${note ? `  (${note})` : ''}`) }

const NOW = '2026-12-02T00:00:00.000Z'
const treatment = (keyword: string): Treatment => ({ key: keyword.replace(/ /g, '-'), keyword, perDoor: true, perCity: false })
const volume = (locationId: string, keyword: string, value: number | null): CityVolume => ({ locationId, keyword, query: `${keyword} ${locationId}`, volume: value })
const plan = (treatments: string[], volumes: CityVolume[]): TreatmentPlan => ({
  mode: 'derived', treatments: treatments.map(treatment), pairs: [], dropped: [], volumes, focusLocationId: null, volumeChecked: true, source: null, warnings: [],
})
const run = (p: TreatmentPlan, primaries: string[]): TreatmentRun => ({ plan: p, notes: [], services: [], derived: true, primaries })

// Houston: the primary is "plastic surgeon", which has no measured volume; the two other phrases do.
const HOUSTON_VOLUMES = [volume('houston', 'plastic surgeon', null), volume('houston', 'hair transplant', 1000), volume('houston', 'hair loss', 30)]
const HOUSTON = run(plan(['plastic surgeon', 'hair transplant', 'hair loss'], HOUSTON_VOLUMES), ['plastic surgeon'])

function rows(): void {
  out('\nThe rows and the warning')
  const q = buildTermsQuestion(HOUSTON, 'Sample Clinic', ['botox'])
  check(q.kind === 'terms' && q.terms.length === 3, 'three rows for three distinct terms', `${q.terms.length} rows`)
  const primary = q.terms.find(t => t.term === 'plastic surgeon')
  check(primary?.primary === true && primary.suggested === true && primary.volume === null, 'the primary is marked primary, its volume null is kept as null')
  check(q.terms.filter(t => t.primary).length === 1 && q.terms.find(t => t.term === 'hair loss')?.primary === false, 'only the primary is marked primary')
  check(q.terms.find(t => t.term === 'hair transplant')?.volume === 1000, 'a measured volume is shown')
  check(q.warning === null && q.primaries.join() === 'plastic surgeon' && q.businessName === 'Sample Clinic' && q.typedServices.join() === 'botox', 'no warning when a suggested term names the primary; primaries and typed services are carried')

  const hairOnly = run(plan(['hair transplant', 'hair loss'], HOUSTON_VOLUMES), ['plastic surgeon'])
  const warned = buildTermsQuestion(hairOnly, 'Sample Clinic', [])
  check(warned.warning !== null && /plastic surgeon/.test(warned.warning), 'when no suggested term mentions the primary, the warning names it', warned.warning ?? 'null')
  check(warned.terms.find(t => t.term === 'plastic surgeon')?.suggested === false, 'a measured term that is not suggested is listed as not suggested')

  const twoCities = run(plan(['hair transplant'], [volume('a', 'hair transplant', 400), volume('b', 'hair transplant', 1500), volume('b', 'plastic surgeon', null), volume('a', 'plastic surgeon', null)]), ['plastic surgeon'])
  const largest = buildTermsQuestion(twoCities, 'x', [])
  check(largest.terms.find(t => t.term === 'hair transplant')?.volume === 1500, 'the largest measured volume across the locations is shown')
  check(largest.terms.map(t => t.term).join() === 'hair transplant,plastic surgeon', 'rows keep the order of first appearance in the volumes')

  const noPrimary = buildTermsQuestion(run(plan(['hair loss'], []), []), 'x', [])
  check(noPrimary.warning === null && noPrimary.terms.length === 1 && noPrimary.terms[0].volume === null, 'no primary means no warning; a suggested term with no volume is a row with null')
  const shortWords = buildTermsQuestion(run(plan(['hair loss'], []), ['spa']), 'x', [])
  check(shortWords.warning === null, 'a primary with no word of 4 letters or more is not judged')
}

// The step's own events and the answer it gives back.
interface Harness { events: Progress[]; run: Runner; asked: TermsQuestion[] }
const harness = (): Harness => { const events: Progress[] = []; return { events, run: makeRunner(p => events.push(p)), asked: [] } }
const session = { now: () => NOW } as unknown as RunSession
const LOC = { forCity: [{ id: 'houston', city: 'Houston', region: 'Texas', latitude: 0, longitude: 0, cid: 'c', profileTitle: 'Sample Clinic', serpLocationName: 'Houston,Texas,United States' }] } as unknown as Located
const config = (extra: Record<string, unknown> = {}) => parseRunConfig({ company: { name: 'Sample Clinic', url: 'https://sample.test' }, locations: [{ city: 'Houston' }], ...extra })
const opts = (review: RunOptions['review']): RunOptions => ({ session, runDir: '', review })

async function steps(): Promise<void> {
  out('\nThe answer becomes the plan')
  const h = harness()
  const ask = (answer: TermsAnswer) => async (q: TermsQuestion): Promise<TermsAnswer> => { h.asked.push(q); return answer }

  let r = await termsStep(config(), LOC, session, HOUSTON, opts({ typedType: 'x', ask: async () => ({ choice: 'google' }), askTerms: ask({ choice: 'suggested' }) }), h.run)
  check('plan' in r && r.plan === HOUSTON.plan && h.asked.length === 1, 'suggested keeps the derived plan unchanged, and the question was asked once')
  check(h.events.map(e => e.state).join() === 'waiting,done' && h.events[1].detail === `${HOUSTON.plan.pairs.length} search pairs`, 'the stage waits, then is done', h.events.map(e => e.state).join())

  const own = await termsStep(config(), LOC, session, HOUSTON, opts({ typedType: 'x', ask: async () => ({ choice: 'google' }), askTerms: ask({ choice: 'terms', terms: ['Hair Transplant', 'hair loss'] }) }), h.run)
  check('plan' in own && own.plan.mode === 'override' && own.plan.treatments.map(t => t.keyword).join() === 'hair transplant,hair loss', "the admin's terms are searched as given, normalized, with no volume gate", 'plan' in own ? own.plan.treatments.map(t => t.keyword).join() : 'cancelled')
  check('plan' in own && own.plan.pairs.length === 2 && own.plan.volumes.length === 2, 'one pair per term and location; the volumes already measured for those terms stay', 'plan' in own ? `${own.plan.pairs.length} pairs, ${own.plan.volumes.length} volumes` : '')
  check('plan' in own && own.plan.pairs.map(p => p.volume).join() === '1000,30', 'each pair carries the volume measured for its phrase', 'plan' in own ? own.plan.pairs.map(p => p.volume).join() : '')

  const empty = await termsStep(config(), LOC, session, HOUSTON, opts({ typedType: 'x', ask: async () => ({ choice: 'google' }), askTerms: ask({ choice: 'terms', terms: ['!!'] }) }), h.run)
  check('plan' in empty && empty.plan === HOUSTON.plan, 'a list with no usable term keeps the derived plan', 'plan' in empty ? '' : 'cancelled')

  const stopped = await termsStep(config(), LOC, session, HOUSTON, opts({ typedType: 'x', ask: async () => ({ choice: 'google' }), askTerms: ask({ choice: 'cancel' }) }), h.run)
  check('cancelled' in stopped && /Only the profile and volume checks were bought/.test(stopped.cancelled), 'cancel stops the report at the terms, and says what was bought')
  check(h.events.at(-1)?.state === 'unavailable', 'a stopped run leaves the stage unavailable')

  h.asked.length = 0
  const quiet = await termsStep(config({ termsConfirmed: true }), LOC, session, HOUSTON, opts({ typedType: 'x', ask: async () => ({ choice: 'google' }), askTerms: ask({ choice: 'cancel' }) }), h.run)
  check('plan' in quiet && h.asked.length === 0, 'with termsConfirmed the question is never asked')
  const none = await termsStep(config(), LOC, session, HOUSTON, opts(undefined), h.run)
  check('plan' in none && h.asked.length === 0, 'no hook (command line, tests): no question')
  const nothing = await termsStep(config(), LOC, session, run(plan([], []), []), opts({ typedType: 'x', ask: async () => ({ choice: 'google' }), askTerms: ask({ choice: 'cancel' }) }), h.run)
  check('plan' in nothing && h.asked.length === 0, 'nothing measured and nothing suggested: nothing to ask')

  const boom = await termsStep(config(), LOC, session, HOUSTON, opts({ typedType: 'x', ask: async () => ({ choice: 'google' }), askTerms: async () => { throw new Error('screen closed') } }), h.run)
  check('plan' in boom && boom.plan === HOUSTON.plan && h.events.at(-1)?.state === 'skipped', 'a failing question never stops the report', h.events.at(-1)?.state ?? '')
}

function bodies(): void {
  out('\nThe answer bodies')
  check(TermsAnswerBody.safeParse({ choice: 'suggested' }).success && TermsAnswerBody.safeParse({ choice: 'cancel' }).success, 'suggested and cancel are accepted')
  check(TermsAnswerBody.safeParse({ choice: 'terms', terms: ['hair loss', '  hair transplant  '] }).success, 'a list of terms is accepted')
  check(!TermsAnswerBody.safeParse({ choice: 'terms', terms: [] }).success, 'an empty list is refused')
  check(!TermsAnswerBody.safeParse({ choice: 'terms', terms: Array.from({ length: 9 }, (_, i) => `term ${i}`) }).success, 'nine terms are refused')
  check(!TermsAnswerBody.safeParse({ choice: 'terms', terms: ['x'] }).success, 'a one-letter term is refused')
  check(!TermsAnswerBody.safeParse({ choice: 'suggested', extra: 1 }).success, 'an extra field is refused')
  check(!AnswerBody.safeParse({ choice: 'terms', terms: ['hair loss'] }).success, 'the business-type body does not take a terms answer')
}

async function waiting(): Promise<void> {
  out('\nThe wait for a terms answer')
  const q = buildTermsQuestion(HOUSTON, 'Sample Clinic', [])
  const live = new AbortController()
  const cancel: TermsAnswer = { choice: 'cancel' }
  const first = askAndWait<TermsAnswer>('t1', q, live.signal, cancel, 5000)
  const pq = pendingQuestion('t1')
  check(pq !== null && 'kind' in pq && pq.kind === 'terms', 'the terms question is what is waiting')
  check(answerReview('t1', { choice: 'typed', type: 'Med spa', services: [] }) === 'invalid' && pendingQuestion('t1') !== null, 'a business-type body is refused for a terms question, and the wait continues')
  check(answerReview('t1', { choice: 'terms', terms: ['hair loss'] }) === 'ok', 'a valid terms answer is taken')
  check((await first).choice === 'terms' && pendingQuestion('t1') === null, 'the wait ends with that answer')
  check(answerReview('t1', { choice: 'suggested' }) === 'none', 'a second answer finds nothing waiting')
  check((await askAndWait<TermsAnswer>('t2', q, live.signal, cancel, 20)).choice === 'cancel', 'no answer in time counts as cancel')
}

async function main(): Promise<number> {
  rows()
  await steps()
  bodies()
  await waiting()
  out(failures ? `\nFAIL ${failures} check(s)` : '\nPASS')
  return failures ? 1 : 0
}

main().then(c => process.exit(c)).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
