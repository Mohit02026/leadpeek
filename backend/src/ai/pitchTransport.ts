import { z } from 'zod'

// Live Anthropic Messages API transport for the pitch pipeline plus the
// per-stage model table. Raw fetch, matching ai/provider.ts: the backend has no
// Anthropic SDK dependency and adding one needs approval. The key is read from
// ANTHROPIC_API_KEY on each call and never logged or put in an error message.

export type ImageInput = string | { mediaType: string; base64: string }

export type ContentBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; source: { type: 'url'; url: string } | { type: 'base64'; media_type: string; data: string } }

export interface Msg { role: 'user' | 'assistant'; content: string | ContentBlock[] }
// outputSchema: when set, the request asks the API for schema-constrained
// output (output_config.format, see structuredFor). Optional, so callers that
// only want text (build/llm.ts) are unchanged.
export interface TransportRequest {
  stage: string
  model: string
  system: string
  messages: Msg[]
  maxTokens: number
  outputSchema?: { [key: string]: unknown }
}
export interface TransportResult { text: string; inputTokens: number; outputTokens: number; stopReason?: string | null }
export type Transport = (req: TransportRequest) => Promise<TransportResult>

export class ApiKeyMissingError extends Error {
  constructor(public readonly stage: string) {
    super(`ANTHROPIC_API_KEY is not set (stage "${stage}"); set it or use PITCH_AI_MODE=replay|handoff`)
    this.name = 'ApiKeyMissingError'
  }
}

export class PitchApiError extends Error {
  constructor(public readonly stage: string, public readonly status: number, detail: string) {
    super(`Anthropic call failed for stage "${stage}" (${status}): ${detail}`)
    this.name = 'PitchApiError'
  }
}

// Defaults per stage. Override with PITCH_MODEL_<STAGE> (stage upper-cased, other
// characters to "_"). Stages not listed use PITCH_MODEL_DEFAULT or sonnet 5.5.
export const STAGE_MODELS: Readonly<Record<string, string>> = {
  extract: 'claude-sonnet-5-5',
  photos: 'claude-sonnet-5-5',
  director: 'claude-opus-5-5',
  builder: 'claude-opus-5-5',
  concept: 'claude-opus-5-5',
  repair: 'claude-sonnet-5-5',
  // SEO report narrative (card R2.1): one call per report, strict about numbers and names; PITCH_MODEL_REPORT_NARRATIVE overrides.
  'report-narrative': 'claude-opus-5-5',
}
const FALLBACK_MODEL = 'claude-sonnet-5-5'
// Non-streaming, so long outputs are bounded; raise per stage with PITCH_MAXTOKENS_<STAGE>.
const STAGE_MAX_TOKENS: Readonly<Record<string, number>> = { builder: 32_000, director: 16_000 }
const DEFAULT_MAX_TOKENS = 16_000
const API_TIMEOUT_MS = 10 * 60_000

const envKey = (prefix: string, stage: string) => `${prefix}_${stage.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`
const env = (name: string): string | undefined => process.env[name]?.trim() || undefined

export const modelFor = (stage: string): string =>
  env(envKey('PITCH_MODEL', stage)) ?? STAGE_MODELS[stage] ?? env('PITCH_MODEL_DEFAULT') ?? FALLBACK_MODEL

export function maxTokensFor(stage: string): number {
  const n = Number(env(envKey('PITCH_MAXTOKENS', stage)))
  return Number.isInteger(n) && n > 0 ? n : STAGE_MAX_TOKENS[stage] ?? DEFAULT_MAX_TOKENS
}

// Structured output (schema-constrained decoding) is on by default for every
// stage. PITCH_STRUCTURED_<STAGE>=off turns one stage off, PITCH_STRUCTURED=off
// all of them (use that for a CMEK organization on a Fable model, where the API
// does not offer it). Claude 3 models do not support it.
export function structuredFor(stage: string, model: string): boolean {
  const off = (v: string | undefined) => v?.toLowerCase() === 'off'
  return !off(env(envKey('PITCH_STRUCTURED', stage))) && !off(env('PITCH_STRUCTURED')) && !/^claude-3/.test(model)
}

// The API rejects a schema it cannot compile with a 400; the caller then falls
// back to prompt-only JSON for that stage.
export const isSchemaRejection = (e: unknown): boolean =>
  e instanceof PitchApiError && e.status === 400 && /schema|grammar|too complex|compil/i.test(e.message)

// Server-side refusal fallback is on by default for the models that support it.
const supportsFallback = (model: string) => /^claude-(fable|opus-5-5|sonnet-5-5)/.test(model) && env('PITCH_AI_FALLBACKS') !== 'off'

const ApiReply = z.object({
  content: z.array(z.object({ type: z.string(), text: z.string().optional() })),
  stop_reason: z.string().nullable().optional(),
  usage: z.object({ input_tokens: z.number(), output_tokens: z.number() }),
})

export function requestBody(req: TransportRequest): Record<string, unknown> {
  const body: Record<string, unknown> = { model: req.model, max_tokens: req.maxTokens, system: req.system, messages: req.messages }
  const effort = env(envKey('PITCH_EFFORT', req.stage))
  const config: Record<string, unknown> = {}
  if (effort) config.effort = effort
  if (req.outputSchema) config.format = { type: 'json_schema', schema: req.outputSchema }
  if (Object.keys(config).length) body.output_config = config
  if (supportsFallback(req.model)) body.fallbacks = 'default'
  return body
}

async function errorDetail(res: Response): Promise<string> {
  const body: unknown = await res.json().catch(() => null)
  const parsed = z.object({ error: z.object({ message: z.string() }) }).safeParse(body)
  return parsed.success ? parsed.data.error.message.slice(0, 200) : 'no detail'
}

export const anthropicTransport: Transport = async req => {
  const key = env('ANTHROPIC_API_KEY')
  if (!key) throw new ApiKeyMissingError(req.stage)
  const fallbacks = supportsFallback(req.model)
  const headers: Record<string, string> = { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' }
  if (fallbacks) headers['anthropic-beta'] = 'server-side-fallback-2026-07-01'
  const url = `https://api.anthropic.com/v1/messages${fallbacks ? '?beta=true' : ''}`
  const res = await fetch(url, { method: 'POST', headers, signal: AbortSignal.timeout(API_TIMEOUT_MS), body: JSON.stringify(requestBody(req)) })
  if (!res.ok) throw new PitchApiError(req.stage, res.status, await errorDetail(res))
  const reply = ApiReply.parse(await res.json())
  if (reply.stop_reason === 'refusal') throw new PitchApiError(req.stage, 200, 'model refused the request')
  const text = reply.content.filter(b => b.type === 'text').map(b => b.text ?? '').join('')
  return { text, inputTokens: reply.usage.input_tokens, outputTokens: reply.usage.output_tokens, stopReason: reply.stop_reason ?? null }
}
