import dotenv from 'dotenv'
import path from 'node:path'
import { runPlaywright } from '../pitch/oneShot/apify'
import { fetchPages } from '../pitch/oneShot/apifyFetch'
import { cleanHtml } from '../pitch/fetchSite'

// Debug: what Apify returns for one URL through the HTML fetcher, and what the cleaner makes of it. Prints no credentials.
//   npx tsx src/scripts/debugFetch.ts <url>
dotenv.config({ path: path.resolve(__dirname, '../../.env') })

async function main(): Promise<void> {
  const url = process.argv[2]
  const token = process.env.APIFY_API_TOKEN1
  if (!url || !token) { console.log('usage: debugFetch.ts <url> (APIFY_API_TOKEN1 in backend/.env)'); process.exit(1) }
  const { pages, usd } = await fetchPages(token, [url])
  const p = pages[0]
  console.log(`fetchPages: url ${p.url} http ${p.httpStatus} html ${p.html.length} chars, $${usd.toFixed(4)}`)
  console.log('html head:', JSON.stringify(p.html.slice(0, 200)))
  const c = cleanHtml(p.html, p.url, p.httpStatus)
  console.log('cleanHtml status:', c.status, 'text chars', (c as { text?: string }).text?.length ?? '?')
  if (!p.html) {
    const raw = await runPlaywright(token, `async function pageFunction(context) { const { page, request, response } = context; return { requested: request.url, url: page.url(), status: response ? (typeof response.status === 'function' ? response.status() : response.status) : null, len: (await page.content()).length }; }`, [url], { memoryMb: 2048, timeoutSecs: 200, pageFunctionSecs: 60 })
    console.log('raw items:', JSON.stringify(raw.items).slice(0, 600), 'run', raw.status, raw.runId)
    const log = await (await fetch(`https://api.apify.com/v2/actor-runs/${raw.runId}/log`, { headers: { Authorization: `Bearer ${token}` } })).text()
    console.log(log.split('\n').filter(l => !/Memory|CPU|Snapshotter|AutoscaledPool/i.test(l)).slice(-25).join('\n').slice(0, 3500))
  }
}
main().catch(e => { console.error('FAILED:', e instanceof Error ? e.message : e); process.exit(1) })
