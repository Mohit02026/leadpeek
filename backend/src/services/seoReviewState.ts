import { z } from 'zod'
import type { ReviewAnswer, ReviewQuestion } from '../report/run/reviewStep'

// The question a running report has put to the admin (the review step) and the wait for the answer. Kept in memory: the run itself lives
// in this process, so a question that outlives the process has no run left to answer it.

export const REVIEW_WAIT_MS = 15 * 60_000

interface Pending { question: ReviewQuestion; resolve: (a: ReviewAnswer) => void }
const pending = new Map<string, Pending>()

const Text = z.string().trim().min(1).max(60)
export const AnswerBody = z.discriminatedUnion('choice', [
  z.object({ choice: z.literal('typed'), type: z.string().trim().min(2).max(80), services: z.array(Text).max(30).default([]), fresh: z.boolean().optional() }).strict(),
  z.object({ choice: z.literal('google'), fresh: z.boolean().optional() }).strict(),
  z.object({ choice: z.literal('cancel') }).strict(),
])

export const pendingQuestion = (id: string): ReviewQuestion | null => pending.get(id)?.question ?? null

// Puts the question and waits. No answer in time, or a run that is stopped, counts as cancelling: nothing more is bought.
export function askAndWait(id: string, question: ReviewQuestion, signal: AbortSignal, waitMs = REVIEW_WAIT_MS): Promise<ReviewAnswer> {
  return new Promise<ReviewAnswer>(resolve => {
    const finish = (a: ReviewAnswer): void => {
      clearTimeout(timer)
      signal.removeEventListener('abort', onAbort)
      pending.delete(id)
      resolve(a)
    }
    const onAbort = (): void => finish({ choice: 'cancel' })
    const timer = setTimeout(() => finish({ choice: 'cancel' }), waitMs)
    if (signal.aborted) { finish({ choice: 'cancel' }); return }
    signal.addEventListener('abort', onAbort)
    pending.set(id, { question, resolve: finish })
  })
}

export type AnswerResult = 'ok' | 'none' | 'invalid'

export function answerReview(id: string, body: unknown): AnswerResult {
  const waiting = pending.get(id)
  if (!waiting) return 'none'
  const parsed = AnswerBody.safeParse(body)
  if (!parsed.success) return 'invalid'
  waiting.resolve(parsed.data)
  return 'ok'
}
