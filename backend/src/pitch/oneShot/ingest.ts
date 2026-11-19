import { ledgerEntries } from '../../ai/pitchJson'
import { costOf } from '../../ai/pitchSpend'
import { classifyPhotos, demoteLogoHints, selectPhotos } from '../classifyPhotos'
import { extractFacts } from '../extract'
import { cleanHtml, pickPages } from '../fetchSite'
import { hardFacts } from '../hardFacts'
import { collectCandidates, fromFetcher, liveFetcher, probeWith, rankCandidates } from '../imageCandidates'
import { composeFacts } from '../ingest/compose'
import type { GoogleProfile } from '../ingest/compose'
import type { CleanPage, Facts } from '../types'
import { validateExtraction } from '../validateExtraction'
import { fetchPages } from './apifyFetch'

// Server-side ingestion of one client for the one-shot page job: the same steps as scripts/ingestClient.ts (hard facts by code,
// model extraction with every item quoted and checked, photo classification, composition with the Google profile), with Apify
// fetching the pages instead of a direct request. Nothing is invented: what the site does not say stays an unknown.

export interface IngestIn { url: string; name: string; trade: string; city: string; google: GoogleProfile | null }
export interface IngestOut { facts: Facts; apifyUsd: number; modelUsd: number; pages: number; unknowns: string[] }

export async function ingestSite(token: string, i: IngestIn, log: (s: string) => void = () => undefined): Promise<IngestOut> {
  const spentBefore = ledgerEntries().reduce((s, e) => s + (e.cached ? 0 : costOf(e)), 0)
  const homeFetch = await fetchPages(token, [i.url])
  let apifyUsd = homeFetch.usd
  const raw: Array<{ url: string; html: string }> = []
  const keep = (f: { url: string; httpStatus: number | null; html: string }): CleanPage => { if (f.html) raw.push({ url: f.url, html: f.html }); return cleanHtml(f.html, f.url, f.httpStatus) }
  const home = keep(homeFetch.pages[0])
  if (home.status !== 'ok') throw new Error(`the home page could not be read (${home.status}${homeFetch.pages[0].httpStatus ? `, HTTP ${homeFetch.pages[0].httpStatus}` : ''})`)
  const pages: CleanPage[] = [home]
  const more = pickPages(home).slice(1)
  if (more.length) { const rest = await fetchPages(token, more); apifyUsd += rest.usd; for (const f of rest.pages) pages.push(keep(f)) }
  log(`read ${pages.length} pages`)

  const hard = hardFacts(raw)
  const answer = await extractFacts(pages, { name: i.name, trade: i.trade, city: i.city })
  const { extraction } = validateExtraction(answer, pages, { business: i.name, at: new Date().toISOString(), city: i.city })
  const probe = fromFetcher(liveFetcher())
  const ranked = rankCandidates(await probeWith(demoteLogoHints(collectCandidates(raw)), async u => probe(u)))
  const photos = selectPhotos(await classifyPhotos(ranked, { name: i.name, trade: i.trade }))
  const facts = composeFacts({ name: i.name, trade: i.trade, city: i.city, url: pages[0].url.replace(/\/$/, '') + '/', hard, extraction, google: i.google, photos })
  const modelUsd = ledgerEntries().reduce((s, e) => s + (e.cached ? 0 : costOf(e)), 0) - spentBefore
  return { facts, apifyUsd, modelUsd, pages: pages.length, unknowns: facts.unknowns }
}
