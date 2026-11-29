import { judgePage } from './browser'
import type { LoadedPage } from './browser'
import type { LinkOpener } from './types'

// Production-safe stand-in for the Chrome link check. On the server Chrome would run
// without its sandbox, and the booking links belong to third-party sites, so there the
// links are fetched with plain HTTP instead and judged by the same rules. It cannot run
// a page's scripts, so a page that only shows its error after loading looks fine here.

const TIMEOUT_MS = 20_000
const RETRIES = 1

// Node's error codes mapped to the names Chrome prints, which judgePage already knows.
export function netErrorName(code: string | undefined): string {
  if (!code) return 'net::ERR_FAILED'
  // Only a name that does not exist (ENOTFOUND) and a certificate a visitor's browser would refuse are hard failures.
  // A reset, a DNS timeout (EAI_AGAIN) or a TLS error from our server's own stack says little about a visitor, so those stay unjudged.
  if (code === 'ENOTFOUND') return 'net::ERR_NAME_NOT_RESOLVED'
  if (code === 'EAI_AGAIN') return 'net::ERR_DNS_TIMED_OUT'
  if (code === 'ECONNREFUSED') return 'net::ERR_CONNECTION_REFUSED'
  if (code === 'ECONNRESET') return 'net::ERR_CONNECTION_RESET'
  if (/^(CERT_|UNABLE_TO_VERIFY|DEPTH_ZERO|SELF_SIGNED|ERR_TLS_CERT)/.test(code)) return `net::ERR_CERT_${code}`
  if (/^(EPROTO|ERR_SSL|ERR_TLS)/.test(code)) return 'net::ERR_CONNECTION_CLOSED'
  return `net::ERR_${code}`
}

const textOf = (html: string): string => html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 3000)

async function load(url: string): Promise<LoadedPage> {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(TIMEOUT_MS), headers: { accept: 'text/html,*/*;q=0.5' } })
      const body = (await res.text()).slice(0, 200_000)
      const title = /<title[^>]*>([^<]*)/i.exec(body)?.[1]?.trim() ?? ''
      return { url, finalUrl: res.url, httpStatus: res.status, title, text: textOf(body), navError: null, by: 'fetch' }
    } catch (e) {
      const cause = (e as { cause?: { code?: string } }).cause
      if (attempt < RETRIES) continue
      const timedOut = (e as Error).name === 'TimeoutError'
      return { url, finalUrl: null, httpStatus: null, title: '', text: '', navError: timedOut ? 'timeout' : netErrorName(cause?.code), by: 'fetch' }
    }
  }
}

export function fetchOpener(): LinkOpener {
  return async urls => {
    const out = []
    for (const url of urls) out.push(judgePage(await load(url)))
    return out
  }
}
