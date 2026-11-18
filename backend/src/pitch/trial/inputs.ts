import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { Facts, Highlights, LedgerRowSchema, PhotoVerdict } from '../types'
import type { DesignInput } from '../types'
import { photoKey } from '../classifyPhotos'
import { loadGolden } from '../floor/goldenFacts'
import type { FoldChecker } from '../build/fold'

// Trial only (card C7b): inputs for the five trial sites, the same way checkDirector reads
// them, so the director's R2 replay cache keys match. Hand-verified facts.json where it
// exists, else Facts derived from expected.json (goldenFacts adapter); hero colours from
// the round-b photo verdicts.

const GOLDEN = path.resolve(__dirname, '../../../../research/pitch-pipeline/golden')
const file = (host: string, name: string): string => path.join(GOLDEN, host, name)
const readJson = (host: string, name: string): unknown => JSON.parse(fs.readFileSync(file(host, name), 'utf8'))

function withHeroColours(host: string, facts: Facts): Facts {
  const hero = facts.photos.hero
  if (!hero || !fs.existsSync(file(host, 'photo-verdicts.json'))) return facts
  const verdicts = z.array(PhotoVerdict).parse(readJson(host, 'photo-verdicts.json'))
  const match = verdicts.find(v => photoKey(v.url) === photoKey(hero.url) && v.colors?.length)
  return match ? { ...facts, photos: { ...facts.photos, hero: { ...hero, colors: match.colors } } } : facts
}

// highlights.json (scripts/addHighlights.ts) sits beside facts.json and is attached to the Facts here.
function withHighlights(host: string, facts: Facts): Facts {
  if (facts.highlights || !fs.existsSync(file(host, 'highlights.json'))) return facts
  return { ...facts, highlights: Highlights.parse(readJson(host, 'highlights.json')) }
}

export function loadTrialInput(host: string): DesignInput & { factsFrom: string } {
  const hand = fs.existsSync(file(host, 'facts.json'))
  const facts = withHighlights(host, hand ? Facts.parse(readJson(host, 'facts.json')) : loadGolden(host).facts)
  const ledger = z.array(LedgerRowSchema).parse(readJson(host, 'ledger.json'))
  return { facts: withHeroColours(host, facts), ledger, protect: [], factsFrom: hand ? 'facts.json (hand-verified)' : 'expected.json via goldenFacts adapter' }
}

// The hero render probe measures a live page; its numbers wobble with image decode timing,
// which would change the rebuild prompt and its cache key on a resumed run. Cached per HTML.
export function cachedProbe(checker: FoldChecker, dir: string, name: string, photoLed: boolean): (html: string) => Promise<string[]> {
  fs.mkdirSync(dir, { recursive: true })
  return async html => {
    const f = path.join(dir, `${createHash('sha256').update(`${photoLed}\n${html}`).digest('hex')}.probe.json`)
    if (fs.existsSync(f)) return z.array(z.string()).parse(JSON.parse(fs.readFileSync(f, 'utf8')))
    const r = await checker.probe(name, html, photoLed)
    fs.writeFileSync(f, JSON.stringify(r))
    return r
  }
}
