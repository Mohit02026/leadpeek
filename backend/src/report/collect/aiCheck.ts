import { z } from 'zod'
import { AiCheck, Answer } from '../types'
import { stamp, type CollectContext } from './context'
import type { OpenSeoResult } from '../../services/openseo'
import { identityWords, isBusinessName, sharesBrandWord } from './lookalike'
import { isListingSite } from './directories'
import { DEFAULT_VOCAB, vocabOf, type NameVocab } from './tradeWords'
import { plainReason } from './reason'
import { placeOf } from '../../lib/usStates'

// Page 8: 4 assistants x 2 questions. Per question, two explore_prompt calls: the three
// that take a search country (US), then Gemini alone with no country (it rejects one). Every verdict
// field is code over the answer text. brandMentioned and matchedBrand from the
// tool are never read as a verdict. No projectId here: the ToolSession adds it.

export type AiCheckSection = z.infer<typeof AiCheck>
type OkAiCheck = Extract<AiCheckSection, { status: 'ok' }>
export type AiAnswer = z.infer<typeof Answer>
type CitedSource = NonNullable<AiAnswer['citedSource']>
type AiQuestion = OkAiCheck['questions'][number]

const MODELS = [
  { id: 'chat_gpt', label: 'ChatGPT' }, { id: 'perplexity', label: 'Perplexity' },
  { id: 'gemini', label: 'Gemini' }, { id: 'claude', label: 'Claude' },
] as const
const MAX_QUOTE = 160
// Owner's decision: answers reflect US search results only.
const SEARCH_COUNTRY = 'US'
const GEMINI = 'gemini'
interface ExploreCall { models: readonly string[]; country?: string }
// Gemini's tool rejects a search country, so it is asked in a call of its own.
const EXPLORE_CALLS: readonly ExploreCall[] = [
  { models: MODELS.map(m => m.id).filter(id => id !== GEMINI), country: SEARCH_COUNTRY },
  { models: [GEMINI] },
]

const RawCitation = z.object({ url: z.string(), domain: z.string().nullish(), title: z.string().nullish() })
const RawResult = z.discriminatedUnion('status', [
  z.object({ status: z.literal('success'), model: z.string(), text: z.string(), citations: z.array(z.unknown()).nullish() }),
  z.object({ status: z.literal('error'), model: z.string(), message: z.string().nullish() }),
])
type RawCitation = z.infer<typeof RawCitation>
type RawSuccess = Extract<z.infer<typeof RawResult>, { status: 'success' }>
// knownNames: business names earlier collectors saw (SERP rows, rival profiles); an answer naming one "picked it instead".
export interface AiCheckOptions { focusLocationId?: string; knownNames?: readonly string[] }

export interface Verdict {
  named: boolean; position: number | null; pickedInstead: string[]
  lookalikeNamed: boolean; citedSource: CitedSource | null; quote: string | null
}

// Optional narrow hook for the narrative stage (R2.1). Not implemented here; the collector never calls it.
export interface AnswerFacts { questionText: string; assistant: string; answerText: string; verdict: Verdict }
export type SummariseAnswer = (facts: AnswerFacts) => Promise<string>
export interface AiCheckHooks { summariseAnswer?: SummariseAnswer }

const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, '')
const NAME_FILLER = new Set(['the', 'llc', 'inc', 'co', 'corp', 'ltd', 'company'])
const MIN_STEM = 6

// The names an answer may use for the client: each name as given, and without "the" and the company-type word ("Smith Plumbing, LLC" is
// "Smith Plumbing" in speech). A short domain stem ("glow" from glow.com) is not a name: "Glow Medical Aesthetics" would match it.
export function clientAliases(clientNames: readonly string[], ownDomain = ''): string[] {
  const bare = (n: string): string => n.toLowerCase().split(/[^a-z0-9]+/).filter(w => w && !NAME_FILLER.has(w)).join(' ')
  const stem = ownDomain.split('.')[0] ?? ''
  const names = [...clientNames, ...clientNames.map(bare), ...(norm(stem).length >= MIN_STEM ? [stem] : [])]
  return [...new Set(names.filter(n => norm(n).length >= 3))]
}
const oneLine = (s: string): string => s.replace(/\s+/g, ' ').trim()
const SEP = '[\\s\\-–—_.\'’&]*'

// Matches the name however the answer spaces or hyphenates it ("Glow Med Spa", "glowmedspa.com").
function nameRegex(name: string): RegExp | null {
  const chars = norm(name)
  return chars.length < 3 ? null : new RegExp(`(?<![a-z0-9])${[...chars].join(SEP)}(?![a-z0-9])`, 'i')
}

function firstMatch(text: string, names: readonly string[]): { index: number } | null {
  const hits = names.flatMap(n => { const m = nameRegex(n)?.exec(text); return m ? [{ index: m.index }] : [] })
  return hits.sort((a, b) => a.index - b.index)[0] ?? null
}

// Answer words without markdown, citation links and [n] markers; one line per source line.
export function plainText(raw: string): string {
  return raw
    .replace(/\[([^\]]+)\]\(https?:[^)\s]*\)/g, (_m, label: string) => (/^[\w.-]+\.[a-z]{2,}$/i.test(label.trim()) ? '' : label))
    .replace(/\[\d{1,3}\]/g, '').replace(/\(\s*\)/g, '')
    .replace(/^\s*#{1,6}\s*/gm, '').replace(/^\s*\|?[\s:|-]{3,}\|?\s*$/gm, '').replace(/^\s*[-*•]\s+/gm, '')
    .replace(/[*`|]+/g, ' ').replace(/[ \t]+/g, ' ').replace(/ ([,.;:!?])/g, '$1')
    .split('\n').map(l => l.trim()).filter(Boolean).join('\n')
}

// The line holding `at` (plus following lines while it is only a name), at most 160 characters, cut from the plain text.
export function pickQuote(plain: string, at: number): string | null {
  const lines = plain.split('\n')
  let offset = 0
  let i = 0
  while (i < lines.length - 1 && offset + lines[i].length < at) offset += lines[i++].length + 1
  let q = lines[i].replace(/^\d{1,2}[.)]\s+/, '')
  const rel = at - offset
  for (let j = i + 1; q.length < 80 && j < lines.length; j++) q += ` ${lines[j]}`
  if (q.length > MAX_QUOTE) {
    q = q.slice(rel > 40 ? q.indexOf(' ', rel - 40) + 1 : 0)
    if (q.length > MAX_QUOTE) q = q.slice(0, q.lastIndexOf(' ', MAX_QUOTE))
  }
  const quote = oneLine(q)
  return quote.length > 0 && quote.length <= MAX_QUOTE && oneLine(plain).includes(quote) ? quote : null
}

const firstBold = (t: string): string | null => /\*\*([^*]+)\*\*/.exec(t)?.[1].trim() ?? null
const isLabel = (b: string | null): boolean => b !== null && /[:：]$/.test(b)

// Offsets of the lines that open a list entry: numbered lines, else bullets and table rows led by a bold name.
function entryStarts(raw: string): number[] {
  const found: Array<{ at: number; numbered: boolean }> = []
  let at = 0
  for (const line of raw.split('\n')) {
    const t = line.trimStart()
    const bold = firstBold(t)
    const numbered = /^(\*\*)?\d{1,2}[.)]\s+\S/.test(t)
    const led = /^(?:[-*•]\s+|\|\s*)\*\*/.test(t) && bold !== null
    if (!t.startsWith('#') && (numbered || led) && !isLabel(bold)) found.push({ at, numbered })
    at += line.length + 1
  }
  const numberedOnly = found.filter(f => f.numbered)
  return (numberedOnly.length >= 2 ? numberedOnly : found).map(f => f.at)
}

// 1-based place of the entry holding the first mention; null when the answer is not a list of 2 or more.
function listPosition(raw: string, matchAt: number): number | null {
  const starts = entryStarts(raw)
  const idx = starts.filter(s => s <= matchAt).length - 1
  if (starts.length < 2 || idx < 0) return null
  return idx === starts.length - 1 && matchAt - starts[idx] > 400 ? null : idx + 1
}

const lead = (name: string, vocab: NameVocab): string | undefined => identityWords(name, vocab)[0]

// Another business whose name starts with the client's first word ("Glow Medical Aesthetics" vs "Glow MedSpa").
// A bare short form of the client ("Glow", "Juan") is the client, not a lookalike: a lookalike is a business name.
// A first word that is a place near the client ("Bloomfield" in Pontiac) says where, not whose, so it is not compared.
export function looksLikeClient(name: string, clientNames: readonly string[], known: readonly string[] = [], vocab: NameVocab = DEFAULT_VOCAB): boolean {
  const mine = clientAliases(clientNames)
  if (!isBusinessName(name, clientNames, known, vocab) || firstMatch(name, mine) !== null || mine.some(c => norm(c).startsWith(norm(name)))) return false
  return sharesBrandWord(name, clientNames, vocab)
}

const unique = (names: string[]): string[] => [...new Map(names.map(n => [norm(n), n])).values()]

function boldNames(raw: string): string[] {
  return [...raw.matchAll(/\*\*([^*\n]{3,80})\*\*/g)]
    .map(m => m[1].replace(/^\d{1,2}[.)]\s*/, '').split(/\s[–—-]\s/)[0].trim())
    .filter(n => n.length >= 3 && !isLabel(n))
}

// Businesses named in place of the client: lookalikes always, known SERP/profile names when the client is not named.
function otherBusinesses(raw: string, plain: string, input: JudgeInput, named: boolean): { names: string[]; lookalike: boolean } {
  const aliases = clientAliases(input.clientNames, input.ownDomain)
  const vocab = input.vocab ?? DEFAULT_VOCAB
  const fromBold = boldNames(raw).filter(n => looksLikeClient(n, input.clientNames, input.knownNames, vocab))
  const fromKnown = input.knownNames.filter(n => !named || looksLikeClient(n, input.clientNames, input.knownNames, vocab))
  const at = (n: string): number => nameRegex(n)?.exec(plain)?.index ?? -1
  const found = unique([...fromBold, ...fromKnown]).filter(n => firstMatch(n, aliases) === null && at(n) >= 0)
  const names = found.sort((a, b) => at(a) - at(b)).slice(0, 10)
  return { names, lookalike: names.some(n => looksLikeClient(n, input.clientNames, input.knownNames, vocab)) }
}

const stemOf = (domain: string): string => domain.replace(/\.[a-z]{2,}(\.[a-z]{2})?$/, '')
const isOwn = (domain: string, own: string): boolean => domain === own || domain.endsWith(`.${own}`)
const sharesLead = (domain: string, leads: string[]): boolean => leads.some(l => l.length >= 4 && stemOf(domain).includes(l))

interface Cite { domain: string; title: string; url: string | null }

// Gemini cites a Google redirect; its title holds the real domain.
function toCite(c: RawCitation): Cite | null {
  const title = (c.title ?? '').trim()
  let domain = (c.domain ?? '').toLowerCase().replace(/^www\./, '')
  let url: string | null = null
  try {
    const u = new URL(c.url)
    if (!u.hostname.includes('vertexaisearch')) {
      [...u.searchParams.keys()].filter(k => k.startsWith('utm_')).forEach(k => u.searchParams.delete(k))
      url = u.toString()
    }
    domain ||= u.hostname.replace(/^www\./, '')
  } catch { /* an unparsable url leaves the domain only */ }
  if (domain.includes('vertexaisearch') && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(title)) domain = title.toLowerCase().replace(/^www\./, '')
  return domain && !domain.includes('vertexaisearch') ? { domain, title, url } : null
}

function kindOf(c: Cite, own: string, leads: string[]): CitedSource['kind'] {
  if (isOwn(c.domain, own)) return 'own-site'
  if (/(^|\.)yelp\.com$/.test(c.domain)) return 'yelp'
  if (sharesLead(c.domain, leads)) return 'other-business-site'
  return isListingSite(c.domain, c.title) ? 'directory' : 'other'
}

// The first markdown link after the mention, before the next list entry (ChatGPT cites this way).
function inlineLink(raw: string, at: number): Cite | null {
  const next = entryStarts(raw).find(s => s > at) ?? Infinity
  const m = /\]\((https?:\/\/[^)\s]+)\)/.exec(raw.slice(at, Math.min(next, at + 600)))
  return m ? toCite({ url: m[1], title: '' }) : null
}

// Named: our own site if cited, else the link beside the mention. Not named: a link beside, or a citation from a lookalike's domain.
function citedSource(input: JudgeInput, t: { named: boolean; rawAt: number | null; others: string[] }): CitedSource | null {
  const cites = (input.citations ?? []).flatMap(c => toCite(c) ?? [])
  const leads = t.others.flatMap(n => lead(n, input.vocab ?? DEFAULT_VOCAB) ?? [])
  const ownCite = t.named ? cites.find(c => isOwn(c.domain, input.ownDomain)) : undefined
  const beside = t.rawAt === null ? null : inlineLink(input.text, t.rawAt)
  const related = t.named ? undefined : cites.find(c => sharesLead(c.domain, leads))
  const chosen = ownCite ?? beside ?? related
  return chosen ? { kind: kindOf(chosen, input.ownDomain, leads), label: chosen.domain, url: chosen.url } : null
}

// clientNames: the company name and its Google profile titles; the domain stem is added as an alias.
export interface JudgeInput {
  text: string; citations?: readonly RawCitation[]
  clientNames: readonly string[]; ownDomain: string; knownNames: readonly string[]
  // Words that are generic for this business and places near it; without it only the universal words are generic.
  vocab?: NameVocab
}

export function judgeAnswer(input: JudgeInput): Verdict {
  const plain = plainText(input.text)
  const aliases = clientAliases(input.clientNames, input.ownDomain)
  const named = firstMatch(plain, aliases) !== null
  const others = otherBusinesses(input.text, plain, input, named)
  const target = named ? aliases : others.names.slice(0, 1)
  const plainAt = firstMatch(plain, target)?.index ?? null
  const rawAt = firstMatch(input.text, target)?.index ?? null
  return {
    named,
    position: named && rawAt !== null ? listPosition(input.text, rawAt) : null,
    pickedInstead: others.names,
    lookalikeNamed: others.lookalike,
    citedSource: citedSource(input, { named, rawAt, others: others.names }),
    quote: plainAt === null ? null : pickQuote(plain, plainAt),
  }
}

// For the otherNames card: businesses the assistants named in place of the client, with who named them.
// Without clientNames only known businesses are returned (a lookalike cannot be told from a rival).
export interface WrongBusiness { name: string; assistants: string[]; questionIds: string[]; lookalike: boolean }

export function wrongBusinessNamed(answers: readonly AiAnswer[], knownNames: readonly string[], clientNames: readonly string[] = [], vocab: NameVocab = DEFAULT_VOCAB): WrongBusiness[] {
  const known = new Set(knownNames.map(norm))
  const out = new Map<string, WrongBusiness>()
  for (const a of answers) {
    for (const name of a.pickedInstead) {
      const lookalike = a.lookalikeNamed && looksLikeClient(name, clientNames, knownNames, vocab)
      if (!known.has(norm(name)) && !lookalike) continue
      const row = out.get(norm(name)) ?? { name, assistants: [], questionIds: [], lookalike }
      if (!row.assistants.includes(a.assistant)) row.assistants.push(a.assistant)
      if (!row.questionIds.includes(a.questionId)) row.questionIds.push(a.questionId)
      out.set(norm(name), row)
    }
  }
  return [...out.values()]
}

// A question names the place the way a person would: "Knoxville, Tennessee", never "Knoxville, tn".
function place(l: { city: string; region: string | null }): string {
  const p = placeOf(l.city, l.region)
  return p.region ? `${p.city ?? l.city}, ${p.region}` : (p.city ?? l.city)
}
// Pattern of Spec p8: the head treatment in the focus city, then another city (or a recommendation question for one city).
export function buildQuestions(ctx: CollectContext, focusLocationId?: string): AiQuestion[] {
  const focus = ctx.locations.find(l => l.id === focusLocationId) ?? ctx.locations[0]
  const head = ctx.treatments[0]?.keyword
  if (!focus || !head) return []
  const other = ctx.locations.filter(l => l.id !== focus.id).pop()
  const second = ctx.treatments[1]?.keyword ?? head
  const q1 = { id: `q-${focus.id}`, locationId: focus.id, text: `What is the best ${head} in ${place(focus)}?` }
  const q2 = other
    ? { id: `q-${other.id}`, locationId: other.id, text: `Where should I get ${second} in ${place(other)}?` }
    : { id: `q-${focus.id}-2`, locationId: focus.id, text: `Who do you recommend for ${second} in ${place(focus)}?` }
  return [q1, q2]
}

// The answer's shape (a list of results) could not be read at all. Asking again returns the same shape, so it is not asked again.
export class ExploreShapeError extends Error {}

// Each result is read on its own: one with no text or a broken citation costs that model's answer, not the other three.
export function parseExplore(r: OpenSeoResult): z.infer<typeof RawResult>[] {
  let data: unknown = r.structured
  if (data === undefined || data === null) {
    const at = r.text.indexOf('{"prompt"')
    try { data = at >= 0 ? JSON.parse(r.text.slice(at)) : undefined } catch { data = undefined }
  }
  const parsed = z.object({ results: z.array(z.unknown()) }).safeParse(data)
  if (!parsed.success) throw new ExploreShapeError('explore_prompt returned an unreadable answer')
  return parsed.data.results.flatMap(x => { const one = RawResult.safeParse(x); return one.success ? [one.data] : [] })
}

interface Asked { q: AiQuestion; got: Map<string, RawSuccess>; error: string | null }

// The country key is absent for a call with no country: the tool rejects it for Gemini.
function exploreArgs(ctx: CollectContext, prompt: string, models: string[], country?: string): Record<string, unknown> {
  return { prompt, models, highlightBrand: ctx.company.name, webSearch: true, ...(country ? { webSearchCountryCode: country } : {}) }
}

// One retry per call for models that errored or returned nothing, asking only for those; answers already held cost nothing.
// A reply whose shape cannot be read is not asked for again: it would come back the same and be paid for twice.
async function askCall(ctx: CollectContext, asked: Asked, call: ExploreCall): Promise<void> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const missing = call.models.filter(m => !asked.got.has(m))
    if (missing.length === 0) return
    try {
      const r = await ctx.session.callStructured('explore_prompt', exploreArgs(ctx, asked.q.text, missing, call.country))
      for (const x of parseExplore(r)) if (x.status === 'success' && x.text.trim()) asked.got.set(x.model, x)
    } catch (e) {
      asked.error = plainReason(e, 160)
      if (e instanceof ExploreShapeError) return
    }
  }
}

// A failed call costs only its own models: answers from the other call are kept.
async function askQuestion(ctx: CollectContext, q: AiQuestion): Promise<Asked> {
  const asked: Asked = { q, got: new Map(), error: null }
  for (const call of EXPLORE_CALLS) await askCall(ctx, asked, call)
  return asked
}

// A citation with no url is dropped on its own; the answer text and the other citations stay.
const readCitations = (raw: readonly unknown[] | null | undefined): RawCitation[] =>
  (raw ?? []).flatMap(c => { const one = RawCitation.safeParse(c); return one.success ? [one.data] : [] })

function toAnswer(ctx: CollectContext, q: AiQuestion, label: string, r: RawSuccess, known: readonly string[], vocab: NameVocab): AiAnswer {
  const clientNames = [ctx.company.name, ...ctx.locations.map(l => l.profileTitle)]
  const ownDomain = ctx.company.domain.toLowerCase().replace(/^www\./, '')
  const v = judgeAnswer({ text: r.text, citations: readCitations(r.citations), clientNames, ownDomain, knownNames: known, vocab })
  return { questionId: q.id, assistant: label, ...v, source: stamp(ctx, 'explore_prompt', q.text) }
}

const unavailable = (reason: string): AiCheckSection => ({ status: 'unavailable', reason })
export async function collectAiCheck(ctx: CollectContext, options: AiCheckOptions = {}): Promise<AiCheckSection> {
  const questions = buildQuestions(ctx, options.focusLocationId)
  if (questions.length === 0) return unavailable('No locations or treatments to build the AI questions from.')
  const asked: Asked[] = []
  for (const q of questions) asked.push(await askQuestion(ctx, q))
  // An assistant counts only when it answered every question, so the tallies stay a clean assistants x questions grid.
  const kept = MODELS.filter(m => asked.every(a => a.got.has(m.id)))
  const error = asked.find(a => a.error)?.error
  if (kept.length === 0) return unavailable(`No assistant answered both questions${error ? ` (${error})` : ''}.`)
  const vocab = vocabOf(ctx, [options.knownNames ?? []])
  const answers = asked.flatMap(a => kept.map(m => toAnswer(ctx, a.q, m.label, a.got.get(m.id) as RawSuccess, options.knownNames ?? [], vocab)))
  const perQuestion = questions.map(q => ({ questionId: q.id, asked: kept.length, named: answers.filter(a => a.questionId === q.id && a.named).length }))
  const tallies = { asked: answers.length, named: answers.filter(a => a.named).length, perQuestion }
  const dropped = MODELS.filter(m => !kept.includes(m)).map(m => m.label)
  const checked = AiCheck.safeParse({ status: 'ok', assistants: kept.map(m => m.label), questions, answers, ...(dropped.length ? { dropped } : {}), tallies })
  return checked.success ? checked.data : unavailable('The AI check result failed validation.')
}
