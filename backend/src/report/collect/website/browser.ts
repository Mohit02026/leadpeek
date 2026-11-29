import { launchChrome } from '../../../pitch/kit/interactions/_check/cdp'
import type { Cdp } from '../../../pitch/kit/interactions/_check/cdp'
import { delay, evalIn } from '../../../pitch/kit/interactions/_check/steps'
import { isChallenge } from '../../../pitch/fetch/classify'
import type { LinkOpener, LinkResult } from './types'

// Opens links in the installed Chrome, headless, over the DevTools protocol (the
// same launcher the pitch QA uses), the way a visitor would click them. It never
// solves a challenge: a bot wall makes the link "could not be judged", not broken.

const LOAD_CAP_MS = 20_000
const SETTLE_MS = 3_000

const ERROR_LINE = /\b(?:redirect error|tenant not provided|not found|page (?:can(?:no|')t|could not|isn't|is not) be (?:found|displayed)|something went wrong|an error (?:has )?occurred|error \d{3}|no longer available|link (?:is )?(?:invalid|expired|broken)|invalid (?:link|url|request)|access denied|forbidden|this site can.?t be reached|bad gateway|service unavailable|unable to (?:load|find))\b/i
// Network errors that mean the visitor really cannot open the page.
const HARD_NET_ERROR = /ERR_NAME_NOT_RESOLVED|ERR_CONNECTION_REFUSED|ERR_CERT_|ERR_SSL_|ERR_ADDRESS_UNREACHABLE|ERR_TOO_MANY_REDIRECTS|ERR_INVALID_URL/

export interface LoadedPage {
  url: string
  finalUrl: string | null
  httpStatus: number | null
  title: string
  text: string
  navError: string | null
  // Who loaded it: Chrome (default) or a plain HTTP request, which is what the report may claim.
  by?: 'chrome' | 'fetch'
}

export function firstErrorLine(text: string): string | null {
  const line = text.split(/\r?\n/).map(l => l.trim()).find(l => l.length > 0 && l.length <= 200 && ERROR_LINE.test(l))
  return line ?? null
}

// What a loaded page means for a visitor. Error pages are short, so the text
// test only runs on short bodies; a status of 400 or more is an error whatever the text says.
export function judgePage(p: LoadedPage): LinkResult {
  const base = { url: p.url, finalUrl: p.finalUrl, httpStatus: p.httpStatus, ...(p.by === 'fetch' ? { viaFetch: true } : {}) }
  if (p.navError) {
    const hard = HARD_NET_ERROR.test(p.navError)
    const who = p.by === 'fetch' ? 'The page could not be opened' : 'Chrome could not open the page'
    return { ...base, errorText: hard ? `${who} (${p.navError})` : null, inconclusive: !hard }
  }
  if (isChallenge({ html: p.text, httpStatus: p.httpStatus, title: p.title, textChars: p.text.length })) return { ...base, errorText: null, inconclusive: true }
  const line = p.text.length < 1500 ? firstErrorLine(p.text) : null
  // 401, 403 and 407 with no error text are a login or an anti-bot gate, not a broken link: not judged.
  if (p.httpStatus !== null && [401, 403, 407].includes(p.httpStatus) && !line) return { ...base, errorText: null, inconclusive: true }
  if (p.httpStatus !== null && p.httpStatus >= 400) return { ...base, errorText: line ?? `HTTP ${p.httpStatus}`, inconclusive: false }
  return { ...base, errorText: line, inconclusive: false }
}

async function openOne(page: Cdp, url: string): Promise<LoadedPage> {
  let status: number | null = null
  let loaded = (): void => undefined
  const done = new Promise<void>(r => { loaded = r })
  const off = page.onEvent(e => {
    if (e.method === 'Network.responseReceived' && e.params.type === 'Document') status = Number((e.params.response as { status?: number } | undefined)?.status ?? 0) || status
    if (e.method === 'Page.loadEventFired') loaded()
  })
  try {
    const nav = await page.send('Page.navigate', { url })
    const navError = typeof nav.errorText === 'string' && nav.errorText ? nav.errorText : null
    if (navError) return { url, finalUrl: null, httpStatus: null, title: '', text: '', navError }
    await Promise.race([done, delay(LOAD_CAP_MS)])
    await delay(SETTLE_MS)
    const read = await evalIn<{ href: string; title: string; text: string }>(page, '({ href: location.href, title: document.title, text: (document.body ? document.body.innerText : "").slice(0, 3000) })')
    return { url, finalUrl: read.href, httpStatus: status, title: read.title, text: read.text, navError: null }
  } finally {
    off()
  }
}

export function chromeOpener(): LinkOpener {
  return async urls => {
    const browser = await launchChrome()
    try {
      await browser.page.send('Page.enable')
      await browser.page.send('Network.enable')
      const out: LinkResult[] = []
      for (const url of urls) out.push(judgePage(await openOne(browser.page, url).catch((e: Error): LoadedPage => ({ url, finalUrl: null, httpStatus: null, title: '', text: '', navError: `open failed: ${e.message}` }))))
      return out
    } finally {
      browser.page.close()
      browser.stop()
    }
  }
}
