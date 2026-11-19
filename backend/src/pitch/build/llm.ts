import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { resolveMode } from '../../ai/pitchJson'
import type { JsonOptions } from '../../ai/pitchJson'
import { HandoffPending, ledgerEntries, recordUsage } from '../../ai/pitchJson'
import { assertUnderCap } from '../../ai/pitchSpend'
import { anthropicTransport, maxTokensFor, modelFor } from '../../ai/pitchTransport'
import { CacheMissError, DEFAULT_CACHE_DIR, cacheKey } from '../golden/replayCache'

// Plain-text model call for the builder. The builder answers with tagged blocks
// (<audit>, <block id="...">HTML + <style></block>), not JSON: HTML escaped
// inside JSON strings costs quality and tokens. Same modes and the same cache
// entry format as ai/pitchJson.json(); the handoff answer is a raw text file
// (<key>.response.txt) so a human or session writes the reply as-is.

export const TEXT_FORMAT = 'builder-tagged-text-v1'

const Entry = z.object({ stage: z.string(), key: z.string(), response: z.string() })

const promptText = (system: string, user: string): string => JSON.stringify({ system, user, format: TEXT_FORMAT })

function readCache(dir: string, key: string): string | null {
  const file = path.join(dir, `${key}.json`)
  if (!fs.existsSync(file)) return null
  const r = Entry.safeParse(JSON.parse(fs.readFileSync(file, 'utf8')))
  return r.success ? r.data.response : null
}

function writeCache(dir: string, stage: string, key: string, response: string): void {
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, `${key}.json`), JSON.stringify({ stage, key, response }, null, 2))
}

function handoff(stage: string, system: string, user: string, key: string, dir: string): string {
  const reply = path.join(dir, `${key}.response.txt`)
  if (fs.existsSync(reply)) return fs.readFileSync(reply, 'utf8')
  fs.mkdirSync(dir, { recursive: true })
  const requestPath = path.join(dir, `${key}.request.json`)
  fs.writeFileSync(requestPath, JSON.stringify({
    id: key, stage, model: modelFor(stage), system, user, respondWith: reply,
    instructions: 'Write the reply exactly as the model would: plain text in the tagged format the user prompt asks for. Not JSON.',
  }, null, 2))
  throw new HandoffPending(stage, key, requestPath, reply)
}

async function live(stage: string, system: string, user: string): Promise<string> {
  const model = modelFor(stage), t0 = Date.now()
  assertUnderCap(ledgerEntries())
  const r = await anthropicTransport({ stage, model, system, messages: [{ role: 'user', content: user }], maxTokens: maxTokensFor(stage) })
  recordUsage({ stage, model, inputTokens: r.inputTokens, outputTokens: r.outputTokens, ms: Date.now() - t0, cached: false })
  return r.text
}

export async function askText(stage: string, system: string, user: string, opts: JsonOptions = {}): Promise<string> {
  const mode = resolveMode(opts)
  if (mode === 'live') return live(stage, system, user)
  const dir = opts.cacheDir ?? DEFAULT_CACHE_DIR, key = cacheKey(stage, promptText(system, user))
  const hit = readCache(dir, key)
  if (hit !== null) return hit
  if (mode === 'replay') throw new CacheMissError(stage, key)
  const text = mode === 'handoff'
    ? handoff(stage, system, user, key, opts.handoffDir ?? process.env.PITCH_HANDOFF_DIR ?? path.resolve(__dirname, '../../../../research/pitch-pipeline/handoff'))
    : await live(stage, system, user)
  writeCache(dir, stage, key, text)
  return text
}
