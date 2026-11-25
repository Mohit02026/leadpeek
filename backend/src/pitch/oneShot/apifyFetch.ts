import { runPlaywright } from './apify'

// Fetches the rendered HTML of a few pages of a client's site through Apify (see apify.ts). Used by server-side ingestion in place
// of the direct fetch, which a client's host may refuse from Railway's address range.

export interface FetchedPage { url: string; httpStatus: number | null; html: string }

const MAX_HTML = 1_500_000
const PAGE_FUNCTION = `async function pageFunction(context) {
  const { page, request, response } = context;
  await page.waitForTimeout(2000);
  const status = response ? (typeof response.status === 'function' ? response.status() : response.status) : null;
  const html = (await page.content()).slice(0, ${MAX_HTML});
  return { requested: request.url, url: page.url(), status, html };
}`

// Returns pages in the order requested. A page the site refused comes back with its HTTP status and no HTML.
export async function fetchPages(token: string, urls: string[]): Promise<{ pages: FetchedPage[]; usd: number; failure: string | null }> {
  const r = await runPlaywright(token, PAGE_FUNCTION, urls, { memoryMb: 2048, timeoutSecs: 300, pageFunctionSecs: 60, concurrency: 2 })
  const byRequested = new Map(r.items.map(i => [String(i.requested), i]))
  return {
    usd: r.usd, failure: r.failure,
    pages: urls.map(u => {
      const it = byRequested.get(u)
      return { url: String(it?.url ?? u), httpStatus: typeof it?.status === 'number' ? it.status : null, html: typeof it?.html === 'string' ? it.html : '' }
    }),
  }
}
