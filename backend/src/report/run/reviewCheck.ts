import { z } from 'zod'
import { distance } from '../../lib/usPlaces'
import { COMMON_ENGLISH } from '../narrative/commonWords'
import { REVIEW_SYSTEM, REVIEW_TOOL, reviewUser } from './reviewPrompt'
import type { ReviewEvidence } from './reviewPrompt'

// The review check: before anything is bought, does the business suit the report, and is what was typed spelled right? One small
// model call reads the evidence; if it cannot answer (no key, no credit, a bad reply, a timeout) a word-list check answers instead.
// The result only ever starts a question to the user. Nothing here changes a run on its own.

export type Fit = 'yes' | 'maybe' | 'no'
export interface TypoFix { typed: string; suggestion: string }
export interface ReviewVerdict { fit: Fit; reason: string; fixes: TypoFix[]; source: 'ai' | 'wordlist' }
// Gives back the tool input the model produced, or null when it could not answer.
export type ModelCall = (system: string, user: string) => Promise<unknown>

const MODEL_URL = 'https://api.anthropic.com/v1/messages'
const MODEL_TIMEOUT_MS = 12_000
const REASON_CHARS = 200

const Reply = z.object({
  fit: z.enum(['yes', 'maybe', 'no']),
  reason: z.string().trim().min(1),
  fixes: z.array(z.object({ typed: z.string().trim().min(1).max(80), suggestion: z.string().trim().min(1).max(80) })).max(8),
})

type Fetcher = (url: string, init: RequestInit) => Promise<Response>

// The smallest model, a forced tool call and a few hundred output tokens: a fraction of a cent per run. Any failure is null.
export async function callHaiku(system: string, user: string, fetcher: Fetcher = fetch, env: NodeJS.ProcessEnv = process.env): Promise<unknown> {
  const key = env.ANTHROPIC_API_KEY?.trim()
  if (!key) return null
  const res = await fetcher(MODEL_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({
      // No temperature: the model refuses that setting (HTTP 400). The forced tool call is what keeps the answer to the fixed shape.
      model: env.REVIEW_MODEL ?? 'claude-haiku-5-5', max_tokens: 400, system,
      tools: [REVIEW_TOOL], tool_choice: { type: 'tool', name: REVIEW_TOOL.name }, messages: [{ role: 'user', content: user }],
    }),
    signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
  })
  if (!res.ok) return null
  const body = await res.json() as { content?: Array<{ type: string; name?: string; input?: unknown }> }
  return body.content?.find(c => c.type === 'tool_use' && c.name === REVIEW_TOOL.name)?.input ?? null
}

const lettersOf = (text: string): string[] => text.toLowerCase().match(/[a-z]{5,}/g) ?? []
const typedText = (ev: ReviewEvidence): string => [ev.typedType, ...ev.typedServices].join(' | ').toLowerCase()

// Every word the business itself uses: Google's categories and titles, the site's service pages, its name.
function evidenceWords(ev: ReviewEvidence): Set<string> {
  const parts = [ev.businessName, ev.host, ...ev.siteServices, ...ev.profiles.flatMap(p => [p.title ?? '', ...p.categories])]
  return new Set(parts.flatMap(lettersOf))
}

// "removals" and "removal" differ only in number: that is not a spelling mistake, so such a fix is never offered.
const singular = (s: string): string => s.replace(/(?:es|s)\b/g, '')

// A suggestion the model made is kept only if it is a small edit of what was typed, or is a word the business itself uses; and only for text
// that was really typed. It can never reword what the user wrote.
function soundFixes(fixes: TypoFix[], ev: ReviewEvidence): TypoFix[] {
  const typed = typedText(ev)
  const known = evidenceWords(ev)
  const keep = fixes.filter(f => {
    const from = f.typed.toLowerCase()
    const to = f.suggestion.toLowerCase()
    if (from === to || !typed.includes(from) || singular(from) === singular(to)) return false
    return distance(from, to, 3) <= 3 || lettersOf(to).every(w => known.has(w))
  })
  return keep.filter((f, i) => keep.findIndex(g => g.typed.toLowerCase() === f.typed.toLowerCase()) === i)
}

// The nearest ordinary or business word to one typed word: none unless it is a clear slip (one letter, or two on a long word).
function nearestWord(word: string, known: Set<string>): string | null {
  const max = word.length >= 8 ? 2 : 1
  let best: { w: string; d: number; own: boolean } | null = null
  const consider = (w: string, own: boolean): void => {
    if (Math.abs(w.length - word.length) > max || !/^[a-z]+$/.test(w)) return
    const d = distance(word, w, max)
    if (d > max || d === 0) return
    if (!best || d < best.d || (d === best.d && own && !best.own)) best = { w, d, own }
  }
  known.forEach(w => consider(w, true))
  COMMON_ENGLISH.forEach(w => consider(w, false))
  return (best as { w: string } | null)?.w ?? null
}

// A word that is neither ordinary English nor one the business uses, but is one slip from one that is, is a likely typing mistake.
// A word with no close match (Botox, Hydrafacial) is left alone.
function wordlistFixes(ev: ReviewEvidence): TypoFix[] {
  const known = evidenceWords(ev)
  const typed = [...new Set([ev.typedType, ...ev.typedServices].flatMap(lettersOf))]
  return typed.flatMap(w => {
    if (COMMON_ENGLISH.has(w) || known.has(w)) return []
    const near = nearestWord(w, known)
    return near ? [{ typed: w, suggestion: near }] : []
  }).slice(0, 8)
}

const NOT_LOCAL = /\b(wholesal\w*|distribut\w*|manufactur\w*|supplier|importer|exporter)\b/i

function wordlistFit(ev: ReviewEvidence): { fit: Fit; reason: string } {
  if (!ev.profiles.some(p => p.categories.length)) return { fit: 'maybe', reason: NO_CATEGORIES }
  const hits = [...new Set(ev.profiles.flatMap(p => p.categories).filter(c => NOT_LOCAL.test(c)))]
  if (hits.length) return { fit: 'no', reason: `Google lists it as ${hits.slice(0, 2).join(' and ')}, which this report does not suit.` }
  return { fit: 'yes', reason: 'No category that this report does not suit was found.' }
}

export const wordlistReview = (ev: ReviewEvidence): ReviewVerdict => ({ ...wordlistFit(ev), fixes: wordlistFixes(ev), source: 'wordlist' })

const NO_CATEGORIES = 'No Google categories were found.'

// The prompt's own rules, enforced in code so a slip of the model cannot pass: with no Google category nothing supports "yes" or "no", and
// a reason that quotes nothing from the evidence is replaced by a plain statement of it.
function guarded(data: z.infer<typeof Reply>, ev: ReviewEvidence): { fit: Fit; reason: string } {
  const categories = ev.profiles.flatMap(p => p.categories)
  if (!categories.length) return { fit: 'maybe', reason: NO_CATEGORIES }
  const reason = data.reason.slice(0, REASON_CHARS)
  const site = [ev.host, ev.host.split('.').slice(-2).join('.')]
  const terms = [ev.typedType, ...ev.typedServices, ...categories, ...site].map(t => t.trim().toLowerCase()).filter(Boolean)
  if (terms.some(t => reason.toLowerCase().includes(t))) return { fit: data.fit, reason }
  return { fit: data.fit, reason: `Google lists ${[...new Set(categories)].slice(0, 2).join(' and ')}; you typed ${ev.typedType || 'no business type'}.` }
}

export async function reviewBusiness(ev: ReviewEvidence, call: ModelCall = callHaiku): Promise<ReviewVerdict> {
  try {
    const parsed = Reply.safeParse(await call(REVIEW_SYSTEM, reviewUser(ev)))
    if (parsed.success) return { ...guarded(parsed.data, ev), fixes: soundFixes(parsed.data.fixes, ev), source: 'ai' }
  } catch { /* no answer from the model: the word-list check below answers */ }
  return wordlistReview(ev)
}

// Only a clear mismatch, an unsure one or a spelling slip is put to the user; a clean "yes" goes straight on.
export const needsAnswer = (v: ReviewVerdict): boolean => v.fit !== 'yes' || v.fixes.length > 0
