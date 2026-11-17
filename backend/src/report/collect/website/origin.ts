import net from 'node:net'
import { isPublicHost } from './http'
import type { Fetched, Getter } from './http'

// Which origin of a company's site answers at all. Some sites serve only one of
// example.com and www.example.com, and some answer only on plain http (which then
// redirects to the working https host). Order: https on the given host, https on its
// www/non-www twin, http on the given host, http on the twin. The first one that
// gives any HTTP response to robots.txt or to the homepage wins. Only a failure to
// get a response (reset, TLS, DNS, timeout) moves to the next candidate: a 403, a
// 429 or a bot wall is an answer, reported by the caller and never worked around.

export interface Attempt { origin: string; outcome: string }

export type Reachable =
  | { ok: true; origin: string; host: string; robots: Fetched | null; tried: Attempt[]; fallbacksTried: string[] }
  | { ok: false; reason: string; tried: Attempt[] }

export interface OriginOptions {
  // Replaces the DNS check (tests); the default refuses names that resolve to private addresses.
  isPublic?: (host: string) => Promise<boolean>
}

const bare = (h: string): string => h.replace(/^www\./, '').toLowerCase()
export const twinHost = (host: string): string => (host.startsWith('www.') ? host.slice(4) : `www.${host}`)

export function candidateOrigins(url: string): string[] {
  const u = new URL(url)
  const hosts = net.isIP(u.hostname) ? [u.hostname] : [u.hostname, twinHost(u.hostname)]
  const port = u.port ? `:${u.port}` : ''
  // An explicit port belongs to one scheme; the other scheme would be a different service.
  const schemes = u.port ? [u.protocol.replace(':', '')] : ['https', 'http']
  return schemes.flatMap(s => hosts.map(h => `${s}://${h}${port}`))
}

interface Probe { fetched: Fetched | null; kind: 'robots' | 'home'; outcome: string }

async function probe(origin: string, get: Getter): Promise<Probe> {
  const robots = await get(`${origin}/robots.txt`, { accept: 'text/plain,*/*;q=0.5' })
  if (!robots.failure) return { fetched: robots, kind: 'robots', outcome: `answered robots.txt with HTTP ${robots.httpStatus ?? 0}` }
  const home = await get(`${origin}/`)
  if (!home.failure) return { fetched: home, kind: 'home', outcome: `robots.txt failed (${robots.failure}), the homepage answered with HTTP ${home.httpStatus ?? 0}` }
  return { fetched: null, kind: 'robots', outcome: robots.failure ?? 'no answer' }
}

// A redirect to the working https host (or www) is followed: pages are then read from where they live.
function finalOrigin(f: Fetched, candidate: string): string {
  try {
    const end = new URL(f.finalUrl)
    return /^https?:$/.test(end.protocol) && bare(end.hostname) === bare(new URL(candidate).hostname) ? end.origin : candidate
  } catch { return candidate }
}

const describe = (tried: Attempt[]): string => tried.map(t => `${t.origin} (${t.outcome})`).join('; ')

export async function resolveReachableOrigin(url: string, get: Getter, o: OriginOptions = {}): Promise<Reachable> {
  const isPublic = o.isPublic ?? isPublicHost
  const candidates = candidateOrigins(url)
  const tried: Attempt[] = []
  const dns = new Map<string, boolean>()
  for (const origin of candidates) {
    const host = new URL(origin).hostname
    if (!dns.has(host)) dns.set(host, await isPublic(host))
    if (!dns.get(host)) { tried.push({ origin, outcome: 'does not resolve to a public address, not fetched' }); continue }
    const got = await probe(origin, get)
    tried.push({ origin, outcome: got.outcome })
    if (got.fetched) {
      const end = finalOrigin(got.fetched, origin)
      return { ok: true, origin: end, host: new URL(end).hostname, robots: got.kind === 'robots' ? got.fetched : null, tried, fallbacksTried: tried.slice(1).map(t => t.origin) }
    }
  }
  const first = new URL(candidates[0]).hostname
  return { ok: false, reason: `${first} could not be reached from this machine. Tried ${describe(tried)}. No page was fetched.`, tried }
}
