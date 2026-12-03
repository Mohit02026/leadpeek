import { z } from 'zod'
import type { ReviewQuestion } from '../report/run/reviewStep'
import type { TermsQuestion } from '../report/run/termsStep'

// The question a running report has put to the admin (the business-type review or the search terms) and the wait for the answer. Kept in
// memory: the run itself lives in this process, so a question that outlives the process has no run left to answer it.

export const REVIEW_WAIT_MS = 15 * 60_000

type Question = ReviewQuestion | TermsQuestion
// A method, not a property: the waiter takes whatever answer kind its question takes, and answerReview has validated it before calling.
interface Pending { question: Question; resolve(answer: unknown): void }
const pending = new Map<string, Pending>()

const Text = z.string().trim().min(1).max(60)
export const AnswerBody = z.discriminatedUnion('choice', [
  z.object({ choice: z.literal('typed'), type: z.string().trim().min(2).max(80), services: z.array(Text).max(30).default([]), fresh: z.boolean().optional() }).strict(),
  z.object({ choice: z.literal('google'), fresh: z.boolean().optional() }).strict(),
  z.object({ choice: z.literal('cancel') }).strict(),
])

// Up to the 8 terms a run can search (the override limit); each is a phrase, so 2 to 60 characters.
const Term = z.string().trim().min(2).max(60)
export const TermsAnswerBody = z.discriminatedUnion('choice', [
  z.object({ choice: z.literal('suggested') }).strict(),
  z.object({ choice: z.literal('terms'), terms: z.array(Term).min(1).max(8) }).strict(),
  z.object({ choice: z.literal('cancel') }).strict(),
])

const isTermsQuestion = (q: Question): q is TermsQuestion => 'kind' in q && q.kind === 'terms'
const answerSchemaFor = (q: Question): z.ZodTypeAny => (isTermsQuestion(q) ? TermsAnswerBody : AnswerBody)

export const pendingQuestion = (id: string): Question | null => pending.get(id)?.question ?? null

// Puts the question and waits. No answer in time, or a run that is stopped, gives `cancel`: nothing more is bought.
export function askAndWait<A>(id: string, question: Question, signal: AbortSignal, cancel: A, waitMs = REVIEW_WAIT_MS): Promise<A> {
  return new Promise<A>(resolve => {
    const finish = (a: A): void => {
      clearTimeout(timer)
      signal.removeEventListener('abort', onAbort)
      pending.delete(id)
      resolve(a)
    }
    const onAbort = (): void => finish(cancel)
    const timer = setTimeout(() => finish(cancel), waitMs)
    if (signal.aborted) { finish(cancel); return }
    signal.addEventListener('abort', onAbort)
    pending.set(id, { question, resolve: finish })
  })
}

export type AnswerResult = 'ok' | 'none' | 'invalid'

export function answerReview(id: string, body: unknown): AnswerResult {
  const waiting = pending.get(id)
  if (!waiting) return 'none'
  const parsed = answerSchemaFor(waiting.question).safeParse(body)
  if (!parsed.success) return 'invalid'
  waiting.resolve(parsed.data)
  return 'ok'
}
