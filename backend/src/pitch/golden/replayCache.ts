import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { z } from 'zod'

// Record/replay cache for every AI call in the pitch pipeline, so golden runs
// are deterministic, free and offline.
//
//   cached(stage, promptText, producer)
//
// key = sha256(stage + '\n' + promptText); entries live in
// research/pitch-pipeline/golden/ai-cache/<key>.json as { stage, key, response }.
// Mode comes from PITCH_AI_MODE:
//   replay  (default) a miss is an error
//   record  a miss calls producer and stores the response
//   handoff a miss writes <key>.request.json and returns null; a human or a
//           Claude session writes the bare response JSON into <key>.response.json
//           and the next run picks it up (and stores it as <key>.json)

export type AiMode = 'replay' | 'record' | 'handoff'

export const DEFAULT_CACHE_DIR = process.env.PITCH_AI_CACHE_DIR ?? path.resolve(__dirname, '../../../../research/pitch-pipeline/golden/ai-cache')

export const cacheKey = (stage: string, promptText: string): string =>
  createHash('sha256').update(`${stage}\n${promptText}`).digest('hex')

export function aiMode(): AiMode {
  const m = process.env.PITCH_AI_MODE ?? 'replay'
  if (m === 'replay' || m === 'record' || m === 'handoff') return m
  throw new Error(`PITCH_AI_MODE must be replay, record or handoff (got "${m}")`)
}

export class CacheMissError extends Error {
  constructor(public readonly stage: string, public readonly key: string) {
    super(`AI cache miss for stage "${stage}" (${key}); run with PITCH_AI_MODE=record or handoff`)
  }
}

function readEntry(file: string): { found: boolean; response?: unknown } {
  if (!fs.existsSync(file)) return { found: false }
  return { found: true, response: JSON.parse(fs.readFileSync(file, 'utf8')) }
}

function store(dir: string, stage: string, key: string, response: unknown): void {
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, `${key}.json`), JSON.stringify({ stage, key, response }, null, 2))
}

// A handoff reply is the bare response; an entry is { stage, key, response }.
function lookup(dir: string, key: string): { found: boolean; response?: unknown; fromHandoff?: boolean } {
  const entry = readEntry(path.join(dir, `${key}.json`))
  if (entry.found) return { found: true, response: (entry.response as { response: unknown }).response }
  const reply = readEntry(path.join(dir, `${key}.response.json`))
  return reply.found ? { found: true, response: reply.response, fromHandoff: true } : { found: false }
}

export interface CacheOptions { mode?: AiMode; dir?: string; schema?: z.ZodType<unknown> }

export async function cached<T>(stage: string, promptText: string, producer: () => Promise<T>, opts: CacheOptions = {}): Promise<T | null> {
  const mode = opts.mode ?? aiMode(), dir = opts.dir ?? DEFAULT_CACHE_DIR, key = cacheKey(stage, promptText)
  const hit = lookup(dir, key)
  if (hit.found) {
    const response = opts.schema ? opts.schema.parse(hit.response) : hit.response
    if (hit.fromHandoff) store(dir, stage, key, response)
    return response as T
  }
  if (mode === 'replay') throw new CacheMissError(stage, key)
  if (mode === 'handoff') {
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, `${key}.request.json`), JSON.stringify({ stage, key, prompt: promptText }, null, 2))
    return null
  }
  const response = await producer()
  store(dir, stage, key, response)
  return response
}
