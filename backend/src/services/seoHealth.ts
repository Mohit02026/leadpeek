import { openSeoSession } from './openseo'
import type { OpenSeoSession } from './openseo'

// The "Check services" button of the report form: is each paid service the report run depends on usable right now.
// Each check returns a fixed plain sentence. Keys, tokens and provider error text are never put in the result.

export type ServiceName = 'anthropic' | 'openseo' | 'apify'
export type ServiceState = 'ok' | 'empty' | 'down'

export interface ServiceHealth { service: ServiceName; label: string; state: ServiceState; message: string }
export interface HealthResult { ok: boolean; checkedAt: string; services: ServiceHealth[] }

export interface HealthDeps {
  fetch: typeof fetch
  env: Record<string, string | undefined>
  openSeo: () => Promise<OpenSeoSession>
  now: () => number
  timeoutMs: number
}

const defaults = (): HealthDeps => ({ fetch, env: process.env, openSeo: openSeoSession, now: Date.now, timeoutMs: 10_000 })

const LABELS: Record<ServiceName, string> = { anthropic: 'Anthropic (report wording)', openseo: 'OpenSEO (rankings and data)', apify: 'Apify (Google profiles and site reads)' }
const result = (service: ServiceName, state: ServiceState, message: string): ServiceHealth => ({ service, label: LABELS[service], state, message })

// The cheapest model and one output token: a probe that costs a fraction of a cent. Anthropic has no balance endpoint, so an
// empty balance only shows as the error of a real call.
const PROBE_MODEL = 'claude-haiku-5-5'
const CREDIT_ERROR = /credit balance|insufficient|billing|payment/i

async function checkAnthropic(d: HealthDeps): Promise<ServiceHealth> {
  const key = d.env.ANTHROPIC_API_KEY?.trim()
  if (!key) return result('anthropic', 'down', 'No Anthropic key is set. Reports will use template wording.')
  const res = await d.fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: PROBE_MODEL, max_tokens: 1, messages: [{ role: 'user', content: 'hi' }] }),
    signal: AbortSignal.timeout(d.timeoutMs),
  })
  if (res.ok) return result('anthropic', 'ok', 'Ready.')
  const text = await res.text().catch(() => '')
  if (res.status === 400 && CREDIT_ERROR.test(text)) return result('anthropic', 'empty', 'No credits left. Reports will use template wording until credits are added.')
  if (res.status === 401 || res.status === 403) return result('anthropic', 'down', 'The Anthropic key was refused. Reports will use template wording.')
  return result('anthropic', 'down', `Anthropic did not answer normally (status ${res.status}).`)
}

async function checkApify(d: HealthDeps): Promise<ServiceHealth> {
  const token = d.env.APIFY_API_TOKEN?.trim()
  if (!token) return result('apify', 'down', 'No Apify token is set.')
  const res = await d.fetch('https://api.apify.com/v2/users/me/limits', { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(d.timeoutMs) })
  if (res.status === 401 || res.status === 403) return result('apify', 'down', 'The Apify token was refused.')
  if (!res.ok) return result('apify', 'down', `Apify did not answer normally (status ${res.status}).`)
  const body = await res.json().catch(() => null) as { data?: { limits?: { maxMonthlyUsageUsd?: number }; current?: { monthlyUsageUsd?: number } } } | null
  const max = body?.data?.limits?.maxMonthlyUsageUsd
  const used = body?.data?.current?.monthlyUsageUsd
  if (typeof max === 'number' && typeof used === 'number' && max > 0 && used >= max) return result('apify', 'empty', 'The monthly Apify usage limit is used up.')
  return result('apify', 'ok', 'Ready.')
}

// Self-hosted OpenSEO reports no balance (creditsRemaining is null), so this proves it is reachable and signed in; a number at
// or below zero, or a depleted-credits message, is "empty".
const OPENSEO_EMPTY = /credit|depleted|insufficient|quota|billing/i

function creditsOf(text: string, structured: unknown): number | null {
  const fromStructured = (structured as { creditsRemaining?: unknown } | null | undefined)?.creditsRemaining
  if (typeof fromStructured === 'number') return fromStructured
  try {
    const parsed = JSON.parse(text) as { creditsRemaining?: unknown }
    return typeof parsed.creditsRemaining === 'number' ? parsed.creditsRemaining : null
  } catch { return null }
}

async function checkOpenSeo(d: HealthDeps): Promise<ServiceHealth> {
  if (!d.env.OPENSEO_MCP_URL || !d.env.OPENSEO_MCP_TOKEN) return result('openseo', 'down', 'OpenSEO is not configured.')
  let session: OpenSeoSession | null = null
  try {
    session = await d.openSeo()
    const reply = await session.callStructured('whoami', {})
    const credits = creditsOf(reply.text, reply.structured)
    if (credits !== null && credits <= 0) return result('openseo', 'empty', 'No OpenSEO credits left.')
    return result('openseo', 'ok', 'Ready.')
  } catch (e) {
    const message = e instanceof Error ? e.message : ''
    if (OPENSEO_EMPTY.test(message)) return result('openseo', 'empty', 'OpenSEO reports no credits left.')
    return result('openseo', 'down', 'OpenSEO could not be reached or refused the sign-in.')
  } finally { session?.close() }
}

// A failed check is a "down" line, never a thrown error: the button must always get an answer.
async function guarded(service: ServiceName, run: () => Promise<ServiceHealth>): Promise<ServiceHealth> {
  try { return await run() } catch { return result(service, 'down', 'The check did not finish in time or could not connect.') }
}

// The Anthropic probe is the only one that costs anything, so one answer is kept for a minute.
const ANTHROPIC_TTL_MS = 60_000
let anthropicCache: { at: number; value: ServiceHealth } | null = null

export function resetHealthCache(): void { anthropicCache = null }

export async function checkServices(deps: Partial<HealthDeps> = {}): Promise<HealthResult> {
  const d = { ...defaults(), ...deps }
  const anthropic = (): Promise<ServiceHealth> => {
    if (anthropicCache && d.now() - anthropicCache.at < ANTHROPIC_TTL_MS) return Promise.resolve(anthropicCache.value)
    return guarded('anthropic', () => checkAnthropic(d)).then(value => { anthropicCache = { at: d.now(), value }; return value })
  }
  const services = await Promise.all([
    anthropic(),
    guarded('openseo', () => checkOpenSeo(d)),
    guarded('apify', () => checkApify(d)),
  ])
  return { ok: services.every(s => s.state === 'ok'), checkedAt: new Date(d.now()).toISOString(), services }
}
