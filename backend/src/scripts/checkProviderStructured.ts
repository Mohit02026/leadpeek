import { z } from 'zod'
import { PitchApiError, json, requestBody, resetStructuredFallbacks, resetUsage, structuredFor, toApiSchema } from '../ai/provider'
import { anthropicTransport } from '../ai/pitchTransport'
import type { Transport, TransportRequest } from '../ai/pitchTransport'
import { ExtractAnswer } from '../pitch/extract/answer'
import { DesignBrief, Extraction, Facts, PhotoVerdict } from '../pitch/types'

// Structured-output checks for card R3, run by checkProvider.ts. Offline: an
// injected fake transport, plus the real transport with a stubbed fetch so the
// wire body can be inspected. Nothing touches the network.

export type Record3 = (name: string, ok: boolean, note?: string) => void

const Tiny = z.object({ answer: z.string().min(1), n: z.number().int() }).strict()
type Tiny = z.infer<typeof Tiny>
const asObj = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null ? v as Record<string, unknown> : {})
const reply = (n: number) => JSON.stringify({ answer: 'a', n })

function fake(text: string): { transport: Transport; calls: TransportRequest[] } {
  const calls: TransportRequest[] = []
  return { calls, transport: async req => { calls.push(req); return { text, inputTokens: 1, outputTokens: 1 } } }
}

async function expectThrow(run: () => Promise<unknown>): Promise<Error | null> {
  try { await run() } catch (e) { return e instanceof Error ? e : null }
  return null
}

export function converterChecks(record: Record3): void {
  const sch = asObj(toApiSchema(Tiny).schema)
  const props = asObj(sch.properties)
  record('schema: object gets additionalProperties:false and required', sch.additionalProperties === false && Array.isArray(sch.required) && sch.required.length === 2)
  record('schema: minLength is dropped and noted in the description', !('minLength' in asObj(props.answer)) && String(asObj(props.answer).description).includes('min length 1'))
  record('schema: integer kept', asObj(props.n).type === 'integer')
  const bounded = asObj(asObj(toApiSchema(z.object({ r: z.number().min(1).max(5), t: z.array(z.string()) }).strict()).schema).properties)
  record('schema: minimum/maximum dropped', !('minimum' in asObj(bounded.r)) && !('maximum' in asObj(bounded.r)) && String(asObj(bounded.r).description).includes('max 5'))
  const rec = toApiSchema(z.object({ m: z.record(z.string()) }).strict())
  record('schema: a record is unsupported (schema null, reason given)', rec.schema === null && rec.reasons.some(r => r.includes('record')), rec.reasons.join('; '))
  const any = toApiSchema(z.object({ u: z.unknown() }).strict())
  record('schema: z.unknown is unsupported', any.schema === null && any.reasons.length === 1)
  const optionals = z.object(Object.fromEntries(Array.from({ length: 25 }, (_, i) => [`o${i}`, z.string().optional()]))).strict()
  record('schema: more than 24 optional properties is unsupported', toApiSchema(optionals).schema === null)
  const unions = z.object(Object.fromEntries(Array.from({ length: 17 }, (_, i) => [`u${i}`, z.string().nullable()]))).strict()
  record('schema: more than 16 union properties is unsupported', toApiSchema(unions).schema === null)
  record('schema: a root that is not an object is unsupported', toApiSchema(z.array(z.string())).schema === null)
  const real = toApiSchema(ExtractAnswer)
  record('schema: the extraction answer converts', real.schema !== null, `${real.optional} optional, ${real.unions} unions, ${real.reasons.join('; ')}`)
  const order = Object.keys(asObj(asObj(real.schema).properties))
  record('schema: scan is the first property of the extraction answer', order[0] === 'scan', order.join(','))
  const info = [['Extraction', Extraction], ['Facts', Facts], ['DesignBrief', DesignBrief], ['PhotoVerdict', PhotoVerdict]] as const
  for (const [name, schema] of info) {
    const r = toApiSchema(schema)
    record(`schema info: ${name}`, true, r.schema ? `constrained (${r.optional} optional, ${r.unions} unions)` : `prompt-only: ${r.reasons.slice(0, 3).join('; ')}`)
  }
}

export async function requestChecks(record: Record3): Promise<void> {
  resetUsage(); resetStructuredFallbacks()
  const run = (stage: string, t: Transport) => json<Tiny>(stage, 's', 'u', Tiny, [], { mode: 'live', transport: t })
  const on = fake(reply(1))
  await run('extract', on.transport)
  const sent = asObj(on.calls[0].outputSchema)
  record('request: json() asks for constrained output (outputSchema on the transport request)', sent.additionalProperties === false && sent.type === 'object')
  process.env.PITCH_STRUCTURED_EXTRACT = 'off'
  const off = fake(reply(1))
  await run('extract', off.transport)
  const photosStillOn = structuredFor('photos', 'claude-sonnet-5-5')
  delete process.env.PITCH_STRUCTURED_EXTRACT
  record('request: PITCH_STRUCTURED_<STAGE>=off sends no schema, other stages unaffected', off.calls[0].outputSchema === undefined && photosStillOn)
  process.env.PITCH_STRUCTURED = 'off'
  const allOff = !structuredFor('photos', 'claude-sonnet-5-5')
  delete process.env.PITCH_STRUCTURED
  record('request: PITCH_STRUCTURED=off switches every stage off', allOff)
  record('request: Claude 3 models never get a schema', !structuredFor('extract', 'claude-3-5-sonnet'))
  const base = { stage: 'extract', model: 'claude-sonnet-5-5', system: 's', messages: [], maxTokens: 10 }
  const fmt = asObj(asObj(asObj(requestBody({ ...base, outputSchema: sent })).output_config).format)
  record('body: output_config.format is {type:json_schema, schema}', fmt.type === 'json_schema' && asObj(fmt.schema).additionalProperties === false)
  record('body: no output_config without a schema or effort', requestBody(base).output_config === undefined)
  process.env.PITCH_EFFORT_EXTRACT = 'high'
  const both = asObj(asObj(requestBody({ ...base, outputSchema: sent })).output_config)
  delete process.env.PITCH_EFFORT_EXTRACT
  record('body: effort and format share output_config', both.effort === 'high' && asObj(both.format).type === 'json_schema')
}

export async function fallbackChecks(record: Record3): Promise<void> {
  resetUsage(); resetStructuredFallbacks()
  const calls: TransportRequest[] = []
  const reject: Transport = async req => {
    calls.push(req)
    if (req.outputSchema) throw new PitchApiError(req.stage, 400, 'Schema is too complex for compilation')
    return { text: reply(3), inputTokens: 1, outputTokens: 1 }
  }
  const v = await json<Tiny>('repair', 's', 'u', Tiny, [], { mode: 'live', transport: reject })
  record('fallback: a 400 schema rejection retries once without the schema', v.n === 3 && calls.length === 2 && calls[0].outputSchema !== undefined && calls[1].outputSchema === undefined)
  await json<Tiny>('repair', 's', 'u', Tiny, [], { mode: 'live', transport: reject })
  record('fallback: the stage stays prompt-only afterwards (no repeat failure)', calls.length === 3 && calls[2].outputSchema === undefined)
  const other: Transport = async req => { throw new PitchApiError(req.stage, 400, 'max_tokens too large') }
  record('fallback: an unrelated 400 is not swallowed', (await expectThrow(() => json<Tiny>('director', 's', 'u', Tiny, [], { mode: 'live', transport: other }))) instanceof PitchApiError)
  const cut: Transport = async () => ({ text: '{"answer":', inputTokens: 1, outputTokens: 1, stopReason: 'max_tokens' })
  const trunc = await expectThrow(() => json<Tiny>('photos', 's', 'u', Tiny, [], { mode: 'live', transport: cut }))
  record('fallback: stop_reason max_tokens is a clear PitchApiError, not a schema retry', trunc instanceof PitchApiError && trunc.message.includes('max_tokens'))
  resetStructuredFallbacks()
}

interface Wire { body: Record<string, unknown>; headers: Record<string, unknown> }

// The real transport with a stubbed fetch: the wire body must carry the schema.
export async function wireChecks(record: Record3): Promise<void> {
  const keyName = 'ANTHROPIC_API_KEY'
  const savedKey = process.env[keyName], savedFetch = globalThis.fetch
  const placeholder = ['unit', 'test', 'placeholder'].join('-')
  process.env[keyName] = placeholder
  const seen: Wire[] = []
  globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    seen.push({ body: asObj(JSON.parse(String(init?.body))), headers: asObj(init?.headers) })
    const answer = { content: [{ type: 'text', text: JSON.stringify({ answer: 'w', n: 4 }) }], stop_reason: 'end_turn', usage: { input_tokens: 5, output_tokens: 6 } }
    return new Response(JSON.stringify(answer), { status: 200, headers: { 'content-type': 'application/json' } })
  }) as typeof fetch
  try {
    const v = await json<Tiny>('extract', 'sys', 'user text', Tiny, [], { mode: 'live', transport: anthropicTransport })
    const wire = seen[0]
    const fmt = asObj(asObj(wire?.body.output_config).format)
    record('wire: anthropicTransport sends output_config.format json_schema with additionalProperties:false', v.n === 4 && fmt.type === 'json_schema' && asObj(fmt.schema).additionalProperties === false)
    record('wire: the credential goes in the x-api-key header; the system prompt still carries the schema text', wire?.headers['x-api-key'] === placeholder && String(wire?.body.system).includes('JSON Schema'))
  } finally {
    globalThis.fetch = savedFetch
    if (savedKey === undefined) delete process.env[keyName]; else process.env[keyName] = savedKey
  }
}
