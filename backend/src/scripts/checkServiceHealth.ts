import { checkServices, resetHealthCache } from '../services/seoHealth'
import type { HealthDeps, HealthResult } from '../services/seoHealth'
import type { OpenSeoSession } from '../services/openseo'

// Usage: npx tsx src/scripts/checkServiceHealth.ts   (run from backend/)
// Offline. The "Check services" logic with fake providers: every state of each service, the one-minute Anthropic cache, and that no
// secret or provider text reaches the result.

let failures = 0
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'} ${what}`) }

const ENV = { ANTHROPIC_API_KEY: 'sk-ant-SECRET', APIFY_API_TOKEN: 'apify_SECRET', OPENSEO_MCP_URL: 'https://x.test/mcp', OPENSEO_MCP_TOKEN: 'tok_SECRET' }
const json = (status: number, body: unknown): Response => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })
const seo = (reply: { text: string; structured?: unknown } | Error): (() => Promise<OpenSeoSession>) => async () => ({
  call: async () => '', close: () => undefined,
  callStructured: async () => { if (reply instanceof Error) throw reply; return { text: reply.text, structured: reply.structured } },
})
const OK_ANTHROPIC = (): Response => json(200, { content: [] })
const OK_APIFY = (): Response => json(200, { data: { limits: { maxMonthlyUsageUsd: 49 }, current: { monthlyUsageUsd: 3 } } })

function fake(over: { anthropic?: () => Response; apify?: () => Response; openSeo?: HealthDeps['openSeo']; env?: Record<string, string | undefined>; now?: () => number } = {}): { deps: Partial<HealthDeps>; calls: string[] } {
  const calls: string[] = []
  const fetcher = (async (url: string | URL | Request) => {
    const u = String(url)
    calls.push(u)
    if (u.includes('anthropic')) return (over.anthropic ?? OK_ANTHROPIC)()
    return (over.apify ?? OK_APIFY)()
  }) as typeof fetch
  return { deps: { fetch: fetcher, env: over.env ?? ENV, openSeo: over.openSeo ?? seo({ text: '{"creditsRemaining":null}', structured: { creditsRemaining: null } }), now: over.now ?? Date.now, timeoutMs: 500 }, calls }
}
const state = (r: HealthResult, s: string): string | undefined => r.services.find(x => x.service === s)?.state

async function main(): Promise<void> {
  resetHealthCache()
  const all = await checkServices(fake().deps)
  check(all.ok && all.services.length === 3 && all.services.every(s => s.state === 'ok'), 'all three healthy: ok is true')

  resetHealthCache()
  const noCredit = await checkServices(fake({ anthropic: () => json(400, { error: { message: 'Your credit balance is too low to access the Anthropic API.' } }) }).deps)
  check(!noCredit.ok && state(noCredit, 'anthropic') === 'empty' && state(noCredit, 'openseo') === 'ok', 'Anthropic with no credits is "empty" and nothing else changes')

  resetHealthCache()
  check(state(await checkServices(fake({ anthropic: () => json(401, 'nope') }).deps), 'anthropic') === 'down', 'Anthropic key refused is "down"')
  resetHealthCache()
  check(state(await checkServices(fake({ anthropic: () => json(400, { error: { message: 'bad model' } }) }).deps), 'anthropic') === 'down', 'a 400 that is not about credits is "down", not "empty"')
  resetHealthCache()
  check(state(await checkServices(fake({ env: { ...ENV, ANTHROPIC_API_KEY: undefined } }).deps), 'anthropic') === 'down', 'no Anthropic key is "down"')

  resetHealthCache()
  const spent = await checkServices(fake({ apify: () => json(200, { data: { limits: { maxMonthlyUsageUsd: 49 }, current: { monthlyUsageUsd: 49.2 } } }) }).deps)
  check(state(spent, 'apify') === 'empty', 'Apify usage at the monthly limit is "empty"')
  check(state(await checkServices(fake({ apify: () => json(401, 'x') }).deps), 'apify') === 'down', 'Apify token refused (401) is "down"')
  check(state(await checkServices(fake({ apify: () => json(500, 'x') }).deps), 'apify') === 'down', 'Apify 500 is "down"')
  check(state(await checkServices(fake({ env: { ...ENV, APIFY_API_TOKEN: '' } }).deps), 'apify') === 'down', 'no Apify token is "down"')

  check(state(await checkServices(fake({ openSeo: seo({ text: '{"creditsRemaining":0}', structured: { creditsRemaining: 0 } }) }).deps), 'openseo') === 'empty', 'OpenSEO with 0 credits is "empty"')
  check(state(await checkServices(fake({ openSeo: seo({ text: '{"creditsRemaining":120}' }) }).deps), 'openseo') === 'ok', 'OpenSEO with credits (read from the text) is "ok"')
  check(state(await checkServices(fake({ openSeo: seo(new Error('Your credits are depleted')) }).deps), 'openseo') === 'empty', 'a depleted-credits error is "empty"')
  check(state(await checkServices(fake({ openSeo: seo(new Error('socket hang up')) }).deps), 'openseo') === 'down', 'a transport error is "down"')
  check(state(await checkServices(fake({ openSeo: async () => { throw new Error('connect ECONNREFUSED') } }).deps), 'openseo') === 'down', 'a failed connection is "down"')
  check(state(await checkServices(fake({ env: { ...ENV, OPENSEO_MCP_URL: undefined } }).deps), 'openseo') === 'down', 'OpenSEO not configured is "down"')

  resetHealthCache()
  const slow = await checkServices(fake({ apify: () => { throw new Error('boom') } }).deps)
  check(state(slow, 'apify') === 'down' && state(slow, 'anthropic') === 'ok', 'one check that throws does not stop the others')

  resetHealthCache()
  const a = fake()
  await checkServices(a.deps)
  await checkServices(a.deps)
  check(a.calls.filter(u => u.includes('anthropic')).length === 1 && a.calls.filter(u => u.includes('apify')).length === 2, 'the Anthropic probe is reused for a minute; the free checks run each time')
  let t = 0
  resetHealthCache()
  const b = fake({ now: () => t })
  await checkServices(b.deps)
  t = 61_000
  await checkServices(b.deps)
  check(b.calls.filter(u => u.includes('anthropic')).length === 2, 'the Anthropic probe runs again after a minute')

  resetHealthCache()
  const text = JSON.stringify(await checkServices(fake({ anthropic: () => json(400, { error: { message: 'credit balance sk-ant-SECRET' } }), openSeo: seo(new Error('tok_SECRET failed')) }).deps))
  check(!/SECRET|sk-ant|apify_|tok_/.test(text), 'no key, token or provider error text appears in the result')

  out(failures ? `\n${failures} FAILED` : '\nall passed')
  process.exit(failures ? 1 : 0)
}
void main()
