import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { z } from 'zod'
import { ApiKeyMissingError, CacheMissError, HandoffPending, PitchSchemaError, json, modelFor, resetUsage, usage } from '../ai/provider'
import type { JsonOptions } from '../ai/provider'
import type { Transport, TransportRequest } from '../ai/pitchTransport'
import { converterChecks, fallbackChecks, requestChecks, wireChecks } from './checkProviderStructured'

// Usage: npx ts-node --transpile-only src/scripts/checkProvider.ts
// Offline check for card B1: handoff round trip, replay cache round trip and
// the schema retry path. Uses temp dirs and an injected fake transport; never
// touches the network or the real cache.

const out = (s: string) => process.stdout.write(`${s}\n`)
const Tiny = z.object({ answer: z.string().min(1), n: z.number().int() }).strict()
type Tiny = z.infer<typeof Tiny>
const tmp = (name: string) => fs.mkdtempSync(path.join(os.tmpdir(), `b1-${name}-`))

const results: Array<{ name: string; ok: boolean; note: string }> = []
const record = (name: string, ok: boolean, note = '') => results.push({ name, ok, note })

function fake(replies: string[]): { transport: Transport; calls: TransportRequest[] } {
  const calls: TransportRequest[] = []
  const transport: Transport = async req => {
    calls.push({ ...req, messages: [...req.messages] })
    return { text: replies[Math.min(calls.length - 1, replies.length - 1)], inputTokens: 11, outputTokens: 7 }
  }
  return { transport, calls }
}

async function expectThrow<E extends Error>(run: () => Promise<unknown>, type: new (...a: never[]) => E): Promise<E | null> {
  try { await run() } catch (e) { return e instanceof type ? e : null }
  return null
}

async function handoffRoundTrip(): Promise<void> {
  resetUsage()
  const opts: JsonOptions = { mode: 'handoff', cacheDir: tmp('cache'), handoffDir: tmp('handoff') }
  const ask = () => json<Tiny>('extract', 'You read pages.', 'Page: hello', Tiny, ['https://example.com/a.png'], opts)
  const pending = await expectThrow(ask, HandoffPending)
  record('handoff: first call throws HandoffPending', pending !== null)
  if (!pending) return
  const req = JSON.parse(fs.readFileSync(pending.requestPath, 'utf8')) as Record<string, unknown>
  const hasShape = req.stage === 'extract' && req.system === 'You read pages.' && req.user === 'Page: hello' && typeof req.schema === 'object' && Array.isArray(req.images)
  record('handoff: request file holds stage, system, user, schema, images', hasShape, path.basename(pending.requestPath))
  fs.writeFileSync(pending.responsePath, JSON.stringify({ answer: 'hi', n: 2, extra: true }))
  const bad = await expectThrow(ask, PitchSchemaError)
  record('handoff: invalid response throws PitchSchemaError', bad !== null)
  fs.writeFileSync(pending.responsePath, JSON.stringify({ answer: 'hi', n: 2 }))
  const value = await ask()
  record('handoff: second call returns typed value', value.answer === 'hi' && value.n === 2)
  const led = usage().filter(e => e.stage === 'extract')
  record('handoff: usage ledger has an entry', led.length === 1 && led[0].model === 'handoff' && !led[0].cached)
  const again = await ask()
  record('handoff: consumed answer now replays from cache', again.n === 2 && usage().at(-1)?.cached === true)
}

async function replayRoundTrip(): Promise<void> {
  resetUsage()
  const cacheDir = tmp('replay')
  const { transport, calls } = fake([JSON.stringify({ answer: 'recorded', n: 5 })])
  const run = (mode: 'record' | 'replay', user = 'Page: same') => json<Tiny>('photos', 'sys', user, Tiny, [], { mode, cacheDir, transport })
  const recorded = await run('record')
  record('replay: record calls the producer and stores', recorded.answer === 'recorded' && calls.length === 1 && fs.readdirSync(cacheDir).length === 1)
  const replayed = await run('replay')
  record('replay: replay returns the stored value without a call', replayed.n === 5 && calls.length === 1)
  const miss = await expectThrow(() => run('replay', 'Page: different'), CacheMissError)
  record('replay: a miss is a CacheMissError', miss !== null)
  const led = usage()
  record('replay: ledger shows live entry with tokens then a cached entry',
    led.length === 2 && led[0].inputTokens === 11 && led[0].outputTokens === 7 && !led[0].cached && led[1].cached)
}

async function schemaRetry(): Promise<void> {
  resetUsage()
  const bad = JSON.stringify({ answer: '', n: 'x' })
  const fail = fake([bad, bad])
  const err = await expectThrow(() => json<Tiny>('repair', 's', 'u', Tiny, [], { mode: 'live', transport: fail.transport }), PitchSchemaError)
  record('retry: two failures throw PitchSchemaError with stage and raw text', err !== null && err.stage === 'repair' && err.rawText === bad && fail.calls.length === 2)
  const second = fail.calls[1]?.messages ?? []
  const feedback = second.at(-1)
  const text = typeof feedback?.content === 'string' ? feedback.content : ''
  record('retry: second prompt carries the zod error and the first reply', second.length === 3 && text.includes('answer') && text.includes('n:') && second[1].content === bad)
  const heal = fake([bad, JSON.stringify({ answer: 'ok', n: 1 })])
  const value = await json<Tiny>('repair', 's', 'u', Tiny, [], { mode: 'live', transport: heal.transport })
  record('retry: success on the second attempt returns the value', value.answer === 'ok' && heal.calls.length === 2)
  record('retry: ledger has one entry per call', usage().filter(e => e.stage === 'repair').length === 4)
  const fenced = fake(['```json\n{"answer":"f","n":9}\n```'])
  const f = await json<Tiny>('repair', 's', 'u', Tiny, [], { mode: 'live', transport: fenced.transport })
  record('retry: a fenced JSON reply parses without a retry', f.n === 9 && fenced.calls.length === 1)
}

async function configChecks(): Promise<void> {
  const saved = process.env.ANTHROPIC_API_KEY
  delete process.env.ANTHROPIC_API_KEY
  const noKey = await expectThrow(() => json<Tiny>('extract', 's', 'u', Tiny, [], { mode: 'live' }), ApiKeyMissingError)
  if (saved !== undefined) process.env.ANTHROPIC_API_KEY = saved
  record('config: live mode without a key throws ApiKeyMissingError', noKey !== null)
  const defaults = ['extract', 'photos', 'director', 'builder', 'repair'].map(modelFor)
  record('config: default model table', defaults.join(',') === 'claude-sonnet-5-5,claude-sonnet-5-5,claude-fable-5-2,claude-fable-5-2,claude-sonnet-5-5', defaults.join(','))
  process.env.PITCH_MODEL_DIRECTOR = 'claude-opus-5-5'
  record('config: PITCH_MODEL_<STAGE> overrides the default', modelFor('director') === 'claude-opus-5-5')
  delete process.env.PITCH_MODEL_DIRECTOR
}

async function main(): Promise<void> {
  converterChecks(record)
  const steps: Array<[string, () => Promise<void>]> = [['handoff', handoffRoundTrip], ['replay', replayRoundTrip], ['retry', schemaRetry], ['config', configChecks],
    ['structured request', () => requestChecks(record)], ['structured fallback', () => fallbackChecks(record)], ['wire', () => wireChecks(record)]]
  for (const [name, step] of steps) {
    try { await step() } catch (e) { record(`${name}: unexpected error`, false, (e as Error).message) }
  }
  out('| check | result | note |\n|---|---|---|')
  for (const r of results) out(`| ${r.name} | ${r.ok ? 'pass' : 'FAIL'} | ${r.note} |`)
  const failed = results.filter(r => !r.ok).length
  out(`\n${results.length - failed}/${results.length} passed`)
  process.exit(failed === 0 ? 0 : 1)
}

void main()
