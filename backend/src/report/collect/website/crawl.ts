import type { Fetched, Getter } from './http'
import type { PageFacts } from './types'

// Polite crawl of a URL list. Requests start at least `delayMs` apart across all
// workers (the site's crawl-delay, or our own floor), at most `concurrency` in
// flight. A bot wall or a 429 ends the crawl at once: no retry, no other identity.

export interface CrawlOpts {
  delayMs: number
  concurrency: number
  budgetMs: number
  now?: () => number
  sleep?: (ms: number) => Promise<void>
}

// 'run-stopped': the hosted run was cut short (cost cap, time limit, aborted); `detail` says how.
export type StopReason = 'bot-wall' | 'rate-limited' | 'host-silent' | 'time-budget' | 'run-stopped'

export interface CrawlResult {
  pages: PageFacts[]
  // Wall-clock start of every request, in order, so the delay can be proven.
  startTimes: number[]
  stopped: { reason: StopReason; url: string; detail?: string } | null
  failures: Array<{ url: string; reason: string }>
  attempted: number
}

const SILENT_LIMIT = 8
const realSleep = (ms: number): Promise<void> => new Promise(r => setTimeout(r, ms))

interface State { cursor: number; nextSlot: number; silent: number }

export async function crawlUrls(urls: string[], get: Getter, extract: (f: Fetched) => PageFacts, o: CrawlOpts): Promise<CrawlResult> {
  const now = o.now ?? Date.now
  const sleep = o.sleep ?? realSleep
  const res: CrawlResult = { pages: [], startTimes: [], stopped: null, failures: [], attempted: 0 }
  const t0 = now()
  const st: State = { cursor: 0, nextSlot: t0, silent: 0 }
  const stop = (reason: StopReason, url: string): void => { res.stopped ??= { reason, url } }

  // Take the next start slot; the delay is shared by all workers.
  const reserve = (url: string): boolean => {
    const start = Math.max(now(), st.nextSlot)
    st.nextSlot = start + o.delayMs
    if (start - t0 > o.budgetMs) { stop('time-budget', url); return false }
    return true
  }
  const visit = async (url: string): Promise<void> => {
    res.startTimes.push(now())
    res.attempted++
    const f = await get(url)
    if (f.failure) {
      res.failures.push({ url, reason: f.failure })
      if (++st.silent >= SILENT_LIMIT) stop('host-silent', url)
      return
    }
    st.silent = 0
    if (f.httpStatus === 429) return stop('rate-limited', url)
    const facts = extract(f)
    if (facts.status === 'blocked') return stop('bot-wall', url)
    res.pages.push(facts)
  }
  const worker = async (): Promise<void> => {
    while (!res.stopped && st.cursor < urls.length) {
      const url = urls[st.cursor++]
      if (!reserve(url)) return
      const wait = st.nextSlot - o.delayMs - now()
      if (wait > 0) await sleep(wait)
      if (!res.stopped) await visit(url)
    }
  }
  await Promise.all(Array.from({ length: o.concurrency }, worker))
  return res
}

// The smallest gap between consecutive request starts; proof the delay was kept.
export function smallestGapMs(startTimes: number[]): number | null {
  const s = [...startTimes].sort((a, b) => a - b)
  if (s.length < 2) return null
  return Math.min(...s.slice(1).map((t, i) => t - s[i]))
}
