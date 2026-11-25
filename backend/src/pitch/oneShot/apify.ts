// Runs Apify's Playwright Scraper actor with a page function and returns its dataset items. Every visit goes through Apify's
// residential proxy, so a client's site sees a residential address and not Railway's datacentre range. A refusal is reported as
// a status or an empty result; nothing here works around a challenge page.

type Any = Record<string, any>
const API = 'https://api.apify.com/v2'
const ACTOR = 'apify~playwright-scraper'
const sleep = (ms: number): Promise<void> => new Promise(r => setTimeout(r, ms))

export async function apiCall(token: string, p: string, init: RequestInit = {}): Promise<Any> {
  const res = await fetch(`${API}${p}`, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } })
  if (!res.ok) throw new Error(`apify ${p.split('?')[0]} -> HTTP ${res.status}`)
  return (await res.json()) as Any
}

// failure: why the visit produced nothing (for example net::ERR_CERT_COMMON_NAME_INVALID), read from the actor's own log.
export interface ScrapeResult { items: Any[]; usd: number; runId: string; status: string; failure: string | null }

async function failureOf(token: string, runId: string): Promise<string | null> {
  try {
    const res = await fetch(`${API}/actor-runs/${runId}/log`, { headers: { Authorization: `Bearer ${token}` } })
    const m = (await res.text()).match(/Last Error Message: ([^\n]+)/)
    return m ? m[1].replace(/\s+/g, ' ').slice(0, 200) : null
  } catch { return null }
}

export async function runPlaywright(token: string, pageFunction: string, urls: string[], opts: { memoryMb?: number; timeoutSecs?: number; pageFunctionSecs?: number; concurrency?: number } = {}): Promise<ScrapeResult> {
  const input = {
    startUrls: urls.map(url => ({ url })), pageFunction, launcher: 'chromium', waitUntil: 'load', headless: true,
    maxRequestRetries: 1, maxPagesPerCrawl: urls.length, maxConcurrency: opts.concurrency ?? 1, pageLoadTimeoutSecs: 60, pageFunctionTimeoutSecs: opts.pageFunctionSecs ?? 170,
    proxyConfiguration: { useApifyProxy: true, apifyProxyGroups: ['RESIDENTIAL'], apifyProxyCountry: 'US' }, closeCookieModals: false,
  }
  const started = (await apiCall(token, `/acts/${ACTOR}/runs?memory=${opts.memoryMb ?? 4096}&timeout=${opts.timeoutSecs ?? 420}`, { method: 'POST', body: JSON.stringify(input) })).data
  let run: Any = started
  for (let i = 0; i < 120 && !['SUCCEEDED', 'FAILED', 'ABORTED', 'TIMED-OUT'].includes(run.status); i++) { await sleep(5000); run = (await apiCall(token, `/actor-runs/${started.id}`)).data }
  const items = (await apiCall(token, `/datasets/${run.defaultDatasetId}/items?clean=true`)) as unknown as Any[]
  return { items, usd: Number(run.usageTotalUsd ?? 0), runId: String(run.id), status: String(run.status), failure: items.length ? null : await failureOf(token, String(run.id)) }
}
