import dns from 'node:dns/promises'
import net from 'node:net'
import { gunzipSync } from 'node:zlib'

// One polite GET. Same identity as the pitch fetcher (pitch/fetchSite.ts) and
// the site checks: a plain, honest user agent, no retry under another identity,
// no challenge solving. Failures come back as a reason, never as an empty page.

export const USER_AGENT = 'Mozilla/5.0 (compatible; SiteAudit/1.0)'
export const ROBOTS_TOKEN = 'siteaudit'

export interface Fetched {
  url: string
  finalUrl: string
  httpStatus: number | null
  contentType: string
  bytes: Buffer
  // Set when no HTTP response arrived (reset, timeout, DNS, TLS).
  failure: string | null
  // The body was longer than the byte cap and was cut: what is missing from it cannot be judged.
  truncated?: boolean
}

export type Getter = (url: string, o?: { maxBytes?: number; accept?: string }) => Promise<Fetched>

const PRIVATE_IP = /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1|f[cd])/i

export async function isPublicHost(hostname: string): Promise<boolean> {
  if (net.isIP(hostname)) return !PRIVATE_IP.test(hostname)
  try {
    const addrs = await dns.lookup(hostname, { all: true })
    return addrs.length > 0 && addrs.every(a => !PRIVATE_IP.test(a.address))
  } catch {
    return false
  }
}

const CODES: Record<string, string> = {
  ECONNRESET: 'the server reset the connection (during the TLS handshake or the request)',
  ETIMEDOUT: 'the connection timed out',
  UND_ERR_CONNECT_TIMEOUT: 'the connection timed out',
  ENOTFOUND: 'the domain name did not resolve',
  ECONNREFUSED: 'the connection was refused',
  EPROTO: 'the TLS handshake failed',
  CERT_HAS_EXPIRED: 'the TLS certificate has expired',
  DEPTH_ZERO_SELF_SIGNED_CERT: 'the TLS certificate is self-signed',
  UND_ERR_SOCKET: 'the connection closed unexpectedly',
}

export function describeFailure(e: unknown): string {
  const err = e as { name?: string; message?: string; cause?: { code?: string; message?: string } }
  if (err.name === 'TimeoutError' || err.name === 'AbortError') return 'the request timed out'
  const code = err.cause?.code ?? ''
  const known = CODES[code]
  if (known) return `${known} (${code})`
  return code ? `request failed (${code})` : `request failed (${(err.cause?.message ?? err.message ?? 'unknown error').slice(0, 120)})`
}

async function readCapped(res: Response, cap: number): Promise<{ bytes: Buffer; truncated: boolean }> {
  const reader = res.body?.getReader()
  if (!reader) { const all = Buffer.from(await res.arrayBuffer()); return { bytes: all.subarray(0, cap), truncated: all.length > cap } }
  const chunks: Uint8Array[] = []
  let size = 0
  // One read past the cap tells a body of exactly `cap` bytes from a longer one.
  while (size <= cap) {
    const { done, value } = await reader.read()
    if (done || !value) break
    chunks.push(value)
    size += value.length
  }
  await reader.cancel().catch(() => undefined)
  return { bytes: Buffer.concat(chunks).subarray(0, cap), truncated: size > cap }
}

export function makeGetter(timeoutMs = 12_000): Getter {
  return async (url, o = {}) => {
    const empty = { url, finalUrl: url, httpStatus: null, contentType: '', bytes: Buffer.alloc(0) }
    try {
      const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(timeoutMs), headers: { 'User-Agent': USER_AGENT, Accept: o.accept ?? 'text/html,application/xml;q=0.9,*/*;q=0.5' } })
      const { bytes, truncated } = await readCapped(res, o.maxBytes ?? 900_000)
      return { ...empty, finalUrl: res.url || url, httpStatus: res.status, contentType: res.headers.get('content-type') ?? '', bytes, failure: null, ...(truncated ? { truncated } : {}) }
    } catch (e) {
      return { ...empty, failure: describeFailure(e) }
    }
  }
}

// Text of a response body; sitemaps are sometimes served gzipped as a file.
export function bodyText(f: Fetched): string {
  const b = f.bytes
  const raw = b.length > 2 && b[0] === 0x1f && b[1] === 0x8b ? safeGunzip(b) : b
  return raw.toString('utf8')
}

function safeGunzip(b: Buffer): Buffer {
  try { return gunzipSync(b) } catch { return Buffer.alloc(0) }
}
