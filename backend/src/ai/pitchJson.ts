import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { z } from 'zod'
import { CacheMissError, DEFAULT_CACHE_DIR, aiMode, cacheKey, cached } from '../pitch/golden/replayCache'
import { toApiSchema, toJsonSchema } from './pitchJsonSchema'
import { assertUnderCap, costOf } from './pitchSpend'
import { PitchApiError, anthropicTransport, isSchemaRejection, maxTokensFor, modelFor, structuredFor } from './pitchTransport'
import type { ContentBlock, ImageInput, Msg, Transport } from './pitchTransport'

// json<T>(stage, system, user, schema, images?): the one call every pitch stage
// makes. Returns zod-validated T. Backend comes from PITCH_AI_MODE:
//   live     Anthropic Messages API, no cache
//   record   live, and the answer is stored in the replay cache
//   replay   replay cache only; a miss is a CacheMissError (the default)
//   handoff  replay cache, then <id>.request.json / <id>.response.json in the
//            handoff dir; throws HandoffPending until a response file exists
//
// Live and record calls ask the API for schema-constrained output (see
// askModel and structuredOutput below), so a reply is schema-valid JSON by
// construction; the zod parse and the one-retry path stay as the second line.
//
// Few-shot examples are not an argument of json(): they belong in the system
// prompt text (XML <examples>), where they also reach handoff requests and the
// cache key. A separate `examples` arg would be a second place to forget them.

export type PitchMode = 'live' | 'record' | 'replay' | 'handoff'
export interface JsonOptions { mode?: PitchMode; cacheDir?: string; handoffDir?: string; transport?: Transport }
export interface UsageEntry { stage: string; model: string; inputTokens: number; outputTokens: number; ms: number; cached: boolean }

export class PitchSchemaError extends Error {
  constructor(public readonly stage: string, public readonly rawText: string, public readonly issues: string) {
    super(`Stage "${stage}" reply failed schema validation: ${issues}`)
    this.name = 'PitchSchemaError'
  }
}

export class HandoffPending extends Error {
  constructor(public readonly stage: string, public readonly id: string, public readonly requestPath: string, public readonly responsePath: string) {
    super(`Stage "${stage}" is waiting for a handoff response: write ${responsePath} (request: ${requestPath})`)
    this.name = 'HandoffPending'
  }
}

// ---------- usage ledger ----------

const ledger: UsageEntry[] = []
export const usage = (): UsageEntry[] => ledger.map(e => ({ ...e }))
export const resetUsage = (): void => { ledger.length = 0 }
// One line per live call, so a run's cost can be read per stage afterwards: PITCH_USAGE_LOG=<file.jsonl>.
export function recordUsage(entry: UsageEntry): void {
  ledger.push(entry)
  const file = process.env.PITCH_USAGE_LOG
  if (!file || entry.cached) return
  const line = { at: new Date().toISOString(), ...entry, usd: Number(costOf(entry).toFixed(4)) }
  fs.appendFileSync(file, JSON.stringify(line) + '\n')
}
export const ledgerEntries = (): readonly UsageEntry[] => ledger
const hit = (stage: string, model: string, t0: number) =>
  ledger.push({ stage, model, inputTokens: 0, outputTokens: 0, ms: Date.now() - t0, cached: model === 'replay-cache' })

// ---------- parsing and validation ----------

export type Schema<T> = z.ZodType<T, z.ZodTypeDef, unknown>
interface Ask<T> { stage: string; system: string; user: string; schema: Schema<T>; images: ImageInput[] }
type Check<T> = { ok: true; value: T } | { ok: false; issues: string }

function jsonText(text: string): string {
  const t = text.trim()
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/.exec(t)
  if (fenced) return fenced[1]
  const start = t.search(/[{[]/)
  const end = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'))
  return start > 0 && end > start ? t.slice(start, end + 1) : t
}

function check<T>(schema: Schema<T>, raw: unknown): Check<T> {
  let value = raw
  if (typeof raw === 'string') {
    try { value = JSON.parse(jsonText(raw)) } catch (e) { return { ok: false, issues: `Reply is not valid JSON: ${(e as Error).message}` } }
  }
  const r = schema.safeParse(value)
  if (r.success) return { ok: true, value: r.data }
  return { ok: false, issues: r.error.issues.map(i => `${i.path.join('.') || '(root)'}: ${i.message}`).join('\n') }
}

function parseValue<T>(a: Ask<T>, raw: unknown): T {
  const c = check(a.schema, raw)
  if (c.ok) return c.value
  throw new PitchSchemaError(a.stage, typeof raw === 'string' ? raw : JSON.stringify(raw), c.issues)
}

// ---------- prompt identity ----------

const imageRef = (img: ImageInput) =>
  typeof img === 'string' ? { url: img } : { mediaType: img.mediaType, sha256: createHash('sha256').update(img.base64).digest('hex') }

const promptText = <T>(a: Ask<T>): string =>
  JSON.stringify({ system: a.system, user: a.user, schema: toJsonSchema(a.schema), images: a.images.map(imageRef) })

function userContent(user: string, images: ImageInput[]): string | ContentBlock[] {
  if (images.length === 0) return user
  const blocks: ContentBlock[] = images.map(img => ({
    type: 'image',
    source: typeof img === 'string' ? { type: 'url', url: img } : { type: 'base64', media_type: img.mediaType, data: img.base64 },
  }))
  return [...blocks, { type: 'text', text: user }]
}

// ---------- live ----------

const schemaInstruction = (schema: z.ZodTypeAny) =>
  `Reply with one JSON value that matches this JSON Schema. No prose, no markdown fences.
${JSON.stringify(toJsonSchema(schema))}`

const retryPrompt = (issues: string) =>
  `Your previous reply did not match the schema:
${issues}
Return only the corrected JSON value.`

// Stages whose schema the API refused (400) stay on prompt-only JSON for the
// rest of the process, so one bad schema costs one failed request.
const refused = new Set<string>()
export const resetStructuredFallbacks = (): void => refused.clear()

// The API-ready schema for this stage, or null (switched off, unsupported
// feature in the schema, or refused earlier): then the reply is prompt-only JSON.
export function structuredOutput(stage: string, model: string, schema: z.ZodTypeAny): { [key: string]: unknown } | null {
  if (refused.has(stage) || !structuredFor(stage, model)) return null
  return toApiSchema(schema).schema
}

async function callOnce<T>(a: Ask<T>, transport: Transport, messages: Msg[], model: string, system: string) {
  const t0 = Date.now()
  const outputSchema = structuredOutput(a.stage, model, a.schema)
  const req = { stage: a.stage, model, system, messages, maxTokens: maxTokensFor(a.stage), ...(outputSchema ? { outputSchema } : {}) }
  assertUnderCap(ledger)
  try {
    const r = await transport(req)
    recordUsage({ stage: a.stage, model, inputTokens: r.inputTokens, outputTokens: r.outputTokens, ms: Date.now() - t0, cached: false })
    if (r.stopReason === 'max_tokens') throw new PitchApiError(a.stage, 200, `output cut off at max_tokens (${req.maxTokens}); raise PITCH_MAXTOKENS_${a.stage.toUpperCase()}`)
    return r
  } catch (e) {
    if (!outputSchema || !isSchemaRejection(e)) throw e
    refused.add(a.stage)
    return callOnce(a, transport, messages, model, system)
  }
}

async function askModel<T>(a: Ask<T>, transport: Transport): Promise<T> {
  const model = modelFor(a.stage)
  const system = `${a.system}

${schemaInstruction(a.schema)}`
  const messages: Msg[] = [{ role: 'user', content: userContent(a.user, a.images) }]
  let rawText = '', issues = ''
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await callOnce(a, transport, messages, model, system)
    const c = check(a.schema, r.text)
    if (c.ok) return c.value
    rawText = r.text
    issues = c.issues
    messages.push({ role: 'assistant', content: r.text || '(empty reply)' }, { role: 'user', content: retryPrompt(c.issues) })
  }
  throw new PitchSchemaError(a.stage, rawText, issues)
}

// ---------- cache and handoff ----------

async function fromCache<T>(a: Ask<T>, text: string, dir: string): Promise<{ found: true; value: T } | { found: false }> {
  const t0 = Date.now()
  try {
    const raw = await cached(a.stage, text, async () => { throw new CacheMissError(a.stage, '') }, { mode: 'replay', dir })
    const value = parseValue(a, raw)
    hit(a.stage, 'replay-cache', t0)
    return { found: true, value }
  } catch (e) {
    if (e instanceof CacheMissError) return { found: false }
    throw e
  }
}

const store = <T>(a: Ask<T>, text: string, dir: string, value: T) =>
  cached(a.stage, text, async () => value, { mode: 'record', dir })

function writeRequest<T>(a: Ask<T>, text: string, id: string, dir: string): string {
  const requestPath = path.join(dir, `${id}.request.json`)
  const images = a.images.map((img, i) => {
    if (typeof img === 'string') return { url: img }
    const file = path.join(dir, `${id}.image-${i}.${img.mediaType.split('/')[1] ?? 'bin'}`)
    fs.writeFileSync(file, Buffer.from(img.base64, 'base64'))
    return { file, mediaType: img.mediaType }
  })
  fs.writeFileSync(requestPath, JSON.stringify({
    id, key: id, stage: a.stage, model: modelFor(a.stage), system: a.system, user: a.user, prompt: text,
    schema: toJsonSchema(a.schema), images,
    respondWith: path.join(dir, `${id}.response.json`),
    instructions: 'Write the bare response value (JSON matching schema) to respondWith. Do not wrap it.',
  }, null, 2))
  return requestPath
}

async function handoff<T>(a: Ask<T>, text: string, cacheDir: string, dir: string): Promise<T> {
  const t0 = Date.now(), id = cacheKey(a.stage, text)
  const reply = await cached<unknown>(a.stage, text, async () => null, { mode: 'handoff', dir })
  if (reply === null) {
    const requestPath = writeRequest(a, text, id, dir)
    throw new HandoffPending(a.stage, id, requestPath, path.join(dir, `${id}.response.json`))
  }
  let value: T
  try { value = parseValue(a, reply) } catch (e) {
    fs.rmSync(path.join(dir, `${id}.json`), { force: true })
    throw e
  }
  await store(a, text, cacheDir, value)
  hit(a.stage, 'handoff', t0)
  return value
}

// ---------- entry point ----------

export function resolveMode(opts: JsonOptions = {}): PitchMode {
  return opts.mode ?? (process.env.PITCH_AI_MODE === 'live' ? 'live' : aiMode())
}

export async function json<T>(stage: string, system: string, user: string, schema: Schema<T>, images: ImageInput[] = [], opts: JsonOptions = {}): Promise<T> {
  const a: Ask<T> = { stage, system, user, schema, images }
  const mode = resolveMode(opts), transport = opts.transport ?? anthropicTransport
  if (mode === 'live') return askModel(a, transport)
  const text = promptText(a), cacheDir = opts.cacheDir ?? DEFAULT_CACHE_DIR
  const found = await fromCache(a, text, cacheDir)
  if (found.found) return found.value
  if (mode === 'replay') throw new CacheMissError(stage, cacheKey(stage, text))
  if (mode === 'handoff') {
    const dir = opts.handoffDir ?? process.env.PITCH_HANDOFF_DIR ?? path.resolve(__dirname, '../../../research/pitch-pipeline/handoff')
    return handoff(a, text, cacheDir, dir)
  }
  const value = await askModel(a, transport)
  await store(a, text, cacheDir, value)
  return value
}
