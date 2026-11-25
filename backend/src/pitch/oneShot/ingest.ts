import { ledgerEntries } from '../../ai/pitchJson'
import { costOf } from '../../ai/pitchSpend'
import { classifyPhotos, demoteLogoHints, selectPhotos } from '../classifyPhotos'
import { extractFacts } from '../extract'
import { cleanHtml, pickPages } from '../fetchSite'
import { hardFacts } from '../hardFacts'
import { collectCandidates, fromFetcher, isStockUrl, liveFetcher, probeWith, rankCandidates } from '../imageCandidates'
import { composeFacts } from '../ingest/compose'
import type { GoogleProfile } from '../ingest/compose'
import type { CleanPage, Facts } from '../types'
import { validateExtraction } from '../validateExtraction'
import { fetchPages } from './apifyFetch'
import { rightSize } from './rightSize'

// Server-side ingestion of one client for the one-shot page job: the same steps as scripts/ingestClient.ts (hard facts by code,
// model extraction with every item quoted and checked, photo classification, composition with the Google profile), with Apify
// fetching the pages instead of a direct request. Nothing is invented: what the site does not say stays an unknown.

export interface IngestIn { url: string; name: string; trade: string; city: string; google: GoogleProfile | null }
export interface IngestOut { facts: Facts; apifyUsd: number; modelUsd: number; pages: number; unknowns: string[]; photoDebug: { found: number; ranked: unknown[]; verdicts: unknown[]; trail: Array<{ message: string; data?: unknown }>; fallback: boolean } }

const hostOf = (u: string): string => { try { return new URL(u).hostname.toLowerCase().replace(/^www\./, '') } catch { return '' } }

// The same site with or without "www.": a saved address is sometimes the broken one (a www host with another company's certificate,
// or none at all) while the bare domain is the real site, or the other way round.
export function alternateHost(url: string): string {
  const u = new URL(url)
  u.hostname = u.hostname.startsWith('www.') ? u.hostname.slice(4) : `www.${u.hostname}`
  return u.toString()
}

// The model's safety layer sometimes refuses ordinary business pages (stop_reason "refusal"). A refused call costs nothing and
// usually succeeds on a second or third try, so a refusal is retried twice before it is reported.
async function retryRefusal<T>(what: string, run: () => Promise<T>, log: (s: string) => void): Promise<T> {
  for (let n = 1; ; n++) {
    try { return await run() } catch (e) {
      if (!(e instanceof Error && /refused the request/.test(e.message)) || n >= 3) throw new Error(n >= 3 && e instanceof Error && /refused/.test(e.message) ? `the model declined to read this business's pages (${what}) three times; try again later` : e instanceof Error ? e.message : String(e))
      log(`${what}: the model declined, trying again (${n}/2)`)
      await new Promise(r => setTimeout(r, 2000 * n))
    }
  }
}

const why = (p: { httpStatus: number | null }, status: string, failure: string | null): string => failure ?? `${status}${p.httpStatus ? `, HTTP ${p.httpStatus}` : ''}`

export async function ingestSite(token: string, i: IngestIn, log: (s: string) => void = () => undefined): Promise<IngestOut> {
  const spentBefore = ledgerEntries().reduce((s, e) => s + (e.cached ? 0 : costOf(e)), 0)
  let homeFetch = await fetchPages(token, [i.url])
  let apifyUsd = homeFetch.usd
  const raw: Array<{ url: string; html: string }> = []
  const keep = (f: { url: string; httpStatus: number | null; html: string }): CleanPage => { if (f.html) raw.push({ url: f.url, html: f.html }); return cleanHtml(f.html, f.url, f.httpStatus) }
  let home = cleanHtml(homeFetch.pages[0].html, homeFetch.pages[0].url, homeFetch.pages[0].httpStatus)
  if (home.status !== 'ok') {
    const firstWhy = why(homeFetch.pages[0], home.status, homeFetch.failure)
    const other = alternateHost(i.url)
    log(`${i.url} could not be read (${firstWhy}); trying ${other}`)
    homeFetch = await fetchPages(token, [other])
    apifyUsd += homeFetch.usd
    home = cleanHtml(homeFetch.pages[0].html, homeFetch.pages[0].url, homeFetch.pages[0].httpStatus)
    if (home.status !== 'ok') throw new Error(`the home page could not be read at ${i.url} (${firstWhy}) or at ${other} (${why(homeFetch.pages[0], home.status, homeFetch.failure)})`)
  }
  keep(homeFetch.pages[0])
  const pages: CleanPage[] = [home]
  const more = pickPages(home).slice(1)
  if (more.length) { const rest = await fetchPages(token, more); apifyUsd += rest.usd; for (const f of rest.pages) pages.push(keep(f)) }
  log(`read ${pages.length} pages`)

  const hard = hardFacts(raw)
  const answer = await retryRefusal('facts', () => extractFacts(pages, { name: i.name, trade: i.trade, city: i.city }), log)
  const { extraction } = validateExtraction(answer, pages, { business: i.name, at: new Date().toISOString(), city: i.city })
  const probe = fromFetcher(liveFetcher())
  const found = collectCandidates(raw)
  const probed = await probeWith(demoteLogoHints(found), async u => probe(u))
  const ranked = rankCandidates(await Promise.all(probed.map(rightSize)))
  const verdicts = await retryRefusal('photos', () => classifyPhotos(ranked, { name: i.name, trade: i.trade }), log)
  let photos = selectPhotos(verdicts)
  // The visual "looks like stock" call is unreliable for clinics and studios whose own shoots feature supplier devices or staged
  // models, and it can flip between runs. When nothing survives, the client's own-domain photos that are not ads, logos or
  // known stock-library files become eligible: a page with no photo is worse than one using imagery the client chose for its own site.
  let fallback = false
  if (!photos.hero) {
    const site = hostOf(pages[0].url)
    const relaxed = verdicts.map(v => (v.kind === 'stock' && hostOf(v.url) === site && !isStockUrl(v.url) ? { ...v, kind: 'own-work' as const } : v))
    const second = selectPhotos(relaxed)
    if (second.hero || second.supporting.length) { photos = second; fallback = true; log('no photo passed the strict check: using the client\'s own-site photos') }
  }
  const facts = composeFacts({ name: i.name, trade: i.trade, city: i.city, url: pages[0].url.replace(/\/$/, '') + '/', hard, extraction, google: i.google, photos })
  const modelUsd = ledgerEntries().reduce((s, e) => s + (e.cached ? 0 : costOf(e)), 0) - spentBefore
  return { facts, apifyUsd, modelUsd, pages: pages.length, unknowns: facts.unknowns, photoDebug: { found: found.length, ranked, verdicts, trail: photos.trail, fallback } }
}
