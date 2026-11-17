import fs from 'node:fs/promises'
import path from 'node:path'

// The one seam between the app and whatever writes the page. Production uses
// Anthropic when ANTHROPIC_API_KEY is set (key stays server-side). Locally,
// with no key, a "file handoff" provider writes the request to disk and waits
// for the answer to be dropped next to it, so a Claude Code session can act as
// the engine for testing. The file provider never runs in production.

export interface AiRequest {
  jobId: string
  system: string
  prompt: string
  maxTokens: number
}

export interface AiProvider {
  name: 'anthropic' | 'file'
  generate(req: AiRequest): Promise<string>
}

const HANDOFF_DIR = process.env.AI_HANDOFF_DIR ?? path.resolve(__dirname, '../../.ai-handoff')
const POLL_MS = 3_000
const FILE_WAIT_MS = 45 * 60_000
const API_TIMEOUT_MS = 5 * 60_000

const anthropic: AiProvider = {
  name: 'anthropic',
  async generate(req) {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal: AbortSignal.timeout(API_TIMEOUT_MS),
      headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY ?? '', 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL ?? 'claude-sonnet-5-5',
        max_tokens: req.maxTokens,
        system: req.system,
        messages: [{ role: 'user', content: req.prompt }],
      }),
    })
    if (!res.ok) throw new Error(`Anthropic request failed (${res.status})`)
    const body = await res.json() as { content?: Array<{ type: string; text?: string }> }
    const text = (body.content ?? []).filter(c => c.type === 'text').map(c => c.text ?? '').join('')
    if (!text) throw new Error('Anthropic returned no text')
    return text
  },
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

export const requestFile = (jobId: string) => path.join(HANDOFF_DIR, `${jobId}.request.md`)
export const responseFile = (jobId: string) => path.join(HANDOFF_DIR, `${jobId}.response.html`)

const fileHandoff: AiProvider = {
  name: 'file',
  async generate(req) {
    await fs.mkdir(HANDOFF_DIR, { recursive: true })
    await fs.rm(responseFile(req.jobId), { force: true })
    await fs.writeFile(requestFile(req.jobId), `# SYSTEM\n\n${req.system}\n\n# REQUEST\n\n${req.prompt}\n\n# OUTPUT\n\nWrite the complete HTML document to: ${responseFile(req.jobId)}\n`, 'utf8')
    const deadline = Date.now() + FILE_WAIT_MS
    while (Date.now() < deadline) {
      const html = await fs.readFile(responseFile(req.jobId), 'utf8').catch(() => '')
      if (html.trim()) return html
      await sleep(POLL_MS)
    }
    throw new Error('Timed out waiting for the handoff response')
  },
}

// Pitch pipeline structured-output call (card B1): json<T>(stage, system, user,
// schema, images?) with per-stage models, replay/record/handoff modes and a
// usage ledger. Lives in pitchJson.ts; re-exported so callers have one seam.
// Models per stage: see STAGE_MODELS in pitchTransport.ts (env PITCH_MODEL_<STAGE>).
export { json, usage, resetUsage, resolveMode, structuredOutput, resetStructuredFallbacks, HandoffPending, PitchSchemaError } from './pitchJson'
export type { JsonOptions, UsageEntry, PitchMode } from './pitchJson'
export { ApiKeyMissingError, PitchApiError, STAGE_MODELS, modelFor, structuredFor, requestBody } from './pitchTransport'
export { toApiSchema } from './pitchJsonSchema'
export type { ImageInput } from './pitchTransport'
export { CacheMissError } from '../pitch/golden/replayCache'

export function getProvider(): AiProvider | null {
  if (process.env.ANTHROPIC_API_KEY) return anthropic
  return process.env.NODE_ENV === 'production' ? null : fileHandoff
}
