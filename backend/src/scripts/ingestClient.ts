import fs from 'node:fs'
import path from 'node:path'
import { HandoffPending } from '../ai/pitchJson'
import { classifyPhotos, demoteLogoHints, selectPhotos } from '../pitch/classifyPhotos'
import { extractFacts } from '../pitch/extract'
import { fetchSite } from '../pitch/fetchSite'
import { hardFacts } from '../pitch/hardFacts'
import { collectCandidates, fromFetcher, liveFetcher, probeWith, rankCandidates } from '../pitch/imageCandidates'
import { composeFacts } from '../pitch/ingest/compose'
import type { GoogleProfile } from '../pitch/ingest/compose'
import { buildLedger } from '../pitch/ingest/ledger'
import { GOLDEN } from '../pitch/floor/goldenFacts'
import { validateExtraction } from '../pitch/validateExtraction'
import { leadProfileOf, parseRunData } from '../lib/seoFactsRun'

// Ingest one new client for the pitch pipeline: fetch the site, read the hard facts by code, extract
// the rest with the model (every item quoted and checked), add the Google profile numbers from the
// SEO report, classify and pick photos, and write the same files a golden client has.
//   npx ts-node --transpile-only src/scripts/ingestClient.ts --url https://numaspa.com --trade "med spa" \
//     --city "Newport News" --name "Numa Spa" [--report <data.json>] [--pages-only]
// Writes research/pitch-pipeline/golden/<host>/{facts.json,ledger.json,photo-verdicts.json,ingest.json}.
// Needs ANTHROPIC_API_KEY with PITCH_AI_MODE=live. The site is read politely (one request at a time).

const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const arg = (n: string): string | null => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] ?? null : null }

function need(n: string): string {
  const v = arg(n)
  if (!v) { out(`missing --${n}`); process.exit(1) }
  return v
}

// The raw pages are kept like a golden client's, so the QA's invented-URL check knows which URLs exist on the site.
function savePages(dir: string, raw: Array<{ url: string; html: string }>, status: Array<number | null>): void {
  const pages = path.join(dir, 'pages')
  fs.mkdirSync(pages, { recursive: true })
  const index = raw.map((r, i) => {
    const slug = new URL(r.url).pathname.replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '') || 'home'
    const file = `${String(i + 1).padStart(2, '0')}-${slug.slice(0, 40)}.html`
    fs.writeFileSync(path.join(pages, file), r.html)
    return { url: r.url, file, status: status[i] ?? 200 }
  })
  fs.writeFileSync(path.join(pages, 'index.json'), JSON.stringify(index, null, 2))
}

function profileFrom(file: string | null): GoogleProfile | null {
  if (!file) return null
  const data = parseRunData(JSON.parse(fs.readFileSync(path.resolve(file), 'utf8')))
  return data ? leadProfileOf(data) : null
}

async function main(): Promise<void> {
  const url = need('url'), trade = need('trade'), city = need('city'), name = need('name')
  const host = new URL(url).hostname
  const dir = path.join(GOLDEN, host)
  fs.mkdirSync(dir, { recursive: true })
  const raw: Array<{ url: string; html: string }> = []
  const pages = await fetchSite(url, { raw })
  if (pages[0].status !== 'ok') { out(`the home page could not be read (${pages[0].status}); no ingestion`); process.exit(3) }
  out(`read ${pages.length} pages, ${raw.length} with html`)
  savePages(dir, raw, pages.filter(p => p.status === 'ok' || p.httpStatus !== null).map(p => p.httpStatus))
  if (process.argv.includes('--pages-only')) { out('pages saved'); return }
  const hard = hardFacts(raw)
  const ctx = { name, trade, city }
  const answer = await extractFacts(pages, ctx)
  const { extraction, trail } = validateExtraction(answer, pages, { business: name, at: new Date().toISOString(), city })
  out(`extraction kept: ${extraction.services.length} services, ${extraction.reviews.length} reviews, ${extraction.areas.length} areas, ${extraction.hours.length} hours`)
  const real = fromFetcher(liveFetcher())
  const ranked = rankCandidates(await probeWith(demoteLogoHints(collectCandidates(raw)), async u => real(u)))
  const verdicts = await classifyPhotos(ranked, { name, trade })
  const photos = selectPhotos(verdicts)
  out(`photos: ${ranked.length} candidates, hero ${photos.hero ? photos.hero.url.slice(-50) : 'none'}, ${photos.supporting.length} supporting`)
  const facts = composeFacts({ name, trade, city, url: pages[0].url.replace(/\/$/, '') + '/', hard, extraction, google: profileFrom(arg('report')), photos })
  const ledger = buildLedger(facts, raw[0]?.html ?? '', `${host} home page`)
  fs.writeFileSync(path.join(dir, 'facts.json'), JSON.stringify(facts, null, 2))
  fs.writeFileSync(path.join(dir, 'ledger.json'), JSON.stringify(ledger, null, 2))
  fs.writeFileSync(path.join(dir, 'photo-verdicts.json'), JSON.stringify(verdicts, null, 2))
  fs.writeFileSync(path.join(dir, 'ingest.json'), JSON.stringify({ at: new Date().toISOString(), url, pages: pages.map(p => ({ url: p.url, status: p.status })), dropped: hard.dropped, trail, unknowns: facts.unknowns, conflicts: facts.conflicts }, null, 2))
  out(`written to ${dir}`)
  out(`facts: phone ${facts.phone?.value ?? 'none'} (${facts.phone?.source ?? '-'}), address ${facts.address?.value.line ?? 'none'}, rating ${facts.rating?.value ?? 'none'}, ${facts.services.length} services, ${facts.photos.supporting.length + (facts.photos.hero ? 1 : 0)} photos`)
  out(`unknowns: ${facts.unknowns.join(', ') || 'none'}; conflicts: ${facts.conflicts.length}; ledger rows: ${ledger.length}`)
}

main().catch(e => {
  if (e instanceof HandoffPending) { out('an AI answer is pending (set PITCH_AI_MODE=live and ANTHROPIC_API_KEY)'); process.exit(2) }
  out(`ingestion failed: ${e instanceof Error ? e.stack ?? e.message : String(e)}`)
  process.exit(1)
})
