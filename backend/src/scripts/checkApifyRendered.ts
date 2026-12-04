import { apifyRenderedPage, renderedActorInput } from '../report/collect/website/apify'
import type { ActorInput, ActorRunResult, ActorRunner } from '../report/collect/website/apify'

// Usage: npx ts-node --transpile-only src/scripts/checkApifyRendered.ts
// Offline: the browser-rendered one-page read on synthetic actor output. No network, no Apify.

let failed = 0
const check = (ok: boolean, label: string): void => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`)
  if (!ok) failed++
}

const URL_ = 'https://ex.com/'

// The phone sits in the body only after a script has drawn it, so it reaches the read only through the rendered HTML.
const RENDERED_HTML = '<html><head><title>Ex Plumbing</title></head><body><main><h1>Ex Plumbing</h1>' +
  '<p>Fast drain repair and water heater service for homes across the region. We are open weekdays and weekends for emergencies.</p>' +
  '<p>Call (727) 870-7546 today for a free estimate.</p></main></body></html>'

const renderedItem = (): Record<string, unknown> => ({
  url: URL_,
  text: 'Ex Plumbing Fast drain repair and water heater service for homes across the region. Call (727) 870-7546 today for a free estimate.',
  html: RENDERED_HTML,
  crawl: { loadedUrl: URL_, httpStatusCode: 200, contentType: 'text/html' },
  metadata: { title: 'Ex Plumbing', description: 'Drain repair and water heaters.', jsonLd: [] },
})

const wallItem = (): Record<string, unknown> => ({
  url: URL_,
  text: 'Checking your browser before accessing the site.',
  html: '<html><head><title>Just a moment...</title></head><body><h1>Checking your browser</h1></body></html>',
  crawl: { loadedUrl: URL_, httpStatusCode: 403, contentType: 'text/html' },
  metadata: { title: 'Just a moment...', description: null, jsonLd: [] },
})

// A runner that records the input it was given and answers with a fixed result.
function fakeRunner(result: ActorRunResult): { run: ActorRunner; inputs: ActorInput[] } {
  const inputs: ActorInput[] = []
  const run: ActorRunner = async input => { inputs.push(input); return result }
  return { run, inputs }
}

async function inputShape(): Promise<void> {
  const input = renderedActorInput(URL_)
  const expected = {
    startUrls: [{ url: URL_ }],
    useSitemaps: false,
    respectRobotsTxtFile: true,
    maxCrawlPages: 1,
    maxCrawlDepth: 0,
    crawlerType: 'playwright:adaptive',
    saveHtml: true,
    htmlTransformer: 'none',
    removeElementsCssSelector: 'script, style, noscript',
    saveMarkdown: false,
    removeCookieWarnings: false,
  }
  check(JSON.stringify(input) === JSON.stringify(expected), 'renderedActorInput: one page, no depth, browser crawler, exact fields')
  const { run, inputs } = fakeRunner({ ok: true, items: [renderedItem()], usd: 0.01 })
  await apifyRenderedPage(URL_, { run, maxUsd: 1 })
  check(inputs.length === 1 && JSON.stringify(inputs[0]) === JSON.stringify(expected), 'apifyRenderedPage starts the run with renderedActorInput')
}

async function renderedPhone(): Promise<void> {
  const { run } = fakeRunner({ ok: true, items: [renderedItem()], usd: 0.01 })
  const r = await apifyRenderedPage(URL_, { run, maxUsd: 1 })
  check(r.ok && r.usd === 0.01, 'a rendered page is read ok and its cost is returned')
  const phones = r.ok ? r.page.phones : []
  check(phones.some(p => p.replace(/\D/g, '').endsWith('7278707546')), `the rendered phone is found (phones: ${JSON.stringify(phones)})`)
}

async function failedRun(): Promise<void> {
  const { run } = fakeRunner({ ok: false, reason: 'the run ended as FAILED' })
  const r = await apifyRenderedPage(URL_, { run, maxUsd: 1 })
  check(!r.ok && r.reason === 'The browser read of ex.com failed: the run ended as FAILED.', 'a failed run is not ok, with the reason')
}

async function noItems(): Promise<void> {
  const { run } = fakeRunner({ ok: true, items: [], usd: 0.01 })
  const r = await apifyRenderedPage(URL_, { run, maxUsd: 1 })
  check(!r.ok, 'an empty dataset is not ok')
}

async function wall(): Promise<void> {
  const { run } = fakeRunner({ ok: true, items: [wallItem()], usd: 0.01 })
  const r = await apifyRenderedPage(URL_, { run, maxUsd: 1 })
  check(!r.ok && r.reason === 'a bot wall appeared', 'a challenge page is not ok, reported as a bot wall')
}

async function overCap(): Promise<void> {
  const { run } = fakeRunner({ ok: true, items: [renderedItem()], usd: 5 })
  const r = await apifyRenderedPage(URL_, { run, maxUsd: 1 })
  check(!r.ok && r.reason.includes('above the 1 USD cap'), 'a run above the cost cap is not ok')
}

async function main(): Promise<void> {
  await inputShape()
  await renderedPhone()
  await failedRun()
  await noItems()
  await wall()
  await overCap()
  console.log(failed === 0 ? 'checkApifyRendered: all checks passed' : `checkApifyRendered: ${failed} check(s) failed`)
  if (failed > 0) process.exitCode = 1
}

main().catch(e => {
  console.error('checkApifyRendered crashed:', e instanceof Error ? e.message : 'unknown error')
  process.exitCode = 1
})
