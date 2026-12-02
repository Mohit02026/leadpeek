import { resolvePlace } from '../../lib/usPlaces'
import type { CollectContext, ResolvedLocation } from './context'
import { fold } from './nameMatch'

// Which words of a business name say what the business is (generic) and which say who it is. The lists come from the
// business's own data, so the same rules work for a med spa, a vet and a roofer: no sector word is listed here.
//  generic  = a word of the business's Google categories or service names (plural s/es ignored), a word built from two of
//             them ("medspa" = med + spa), or one of the few words every sector shares (the, llc, company, center...).
//  common   = generic, or a word in 3 or more distinct business names of one search's results.
//  local    = a word of the name of a real US place within LOCAL_KM of one of the client's locations ("Bloomfield" for a
//             clinic in Pontiac). Sharing it says where a business is, not whose it is.
// The client's own first word is never generic or common: "Glow" stays the brand even when many results say "Glow".

export const UNIVERSAL_WORDS: ReadonlySet<string> = new Set([
  'the', 'and', 'of', 'a', 'an', 'llc', 'inc', 'co', 'corp', 'ltd', 'company', 'group', 'associate', 'service', 'center', 'centre',
])
const MIN_NAMES = 3
const MIN_PART = 3
const LOCAL_KM = 30
const MAX_PLACE_WORDS = 3

export const wordsOf = (s: string): string[] => fold(s).replace(/&/g, ' and ').split(/[^a-z0-9]+/).filter(Boolean)

// Plural s/es only: "spas" -> "spa", "classes" -> "class", "therapies" -> "therapy". Both sides of every comparison are stemmed.
export function stemWord(w: string): string {
  if (w.length <= 3) return w
  if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`
  if (/(?:s|x|z|ch|sh)es$/.test(w)) return w.slice(0, -2)
  return w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w
}

export interface Anchor { latitude: number; longitude: number }

export interface VocabInput {
  categories?: readonly string[]
  services?: readonly string[]
  // Business names of each search's results, one list per search.
  searches?: ReadonlyArray<readonly string[]>
  // The client's names: the first word of each is never generic.
  clientNames?: readonly string[]
  anchors?: readonly Anchor[]
}

export interface NameVocab {
  isGeneric(word: string): boolean
  isCommon(word: string): boolean
  isLocalPlace(word: string): boolean
  // The whole name is a place ("Bloomfield Hills"), so it names where, never a business.
  isPlaceName(name: string): boolean
  // Generic and common words that may end a one-word name or be cut from a domain label.
  longWords(): string[]
}

type Row = [string, number, number, number, string?]
const RAD = Math.PI / 180
const kmBetween = (a: Anchor, lat: number, lon: number): number =>
  12742 * Math.asin(Math.min(1, Math.sqrt(Math.sin(((lat - a.latitude) * RAD) / 2) ** 2 + Math.cos(a.latitude * RAD) * Math.cos(lat * RAD) * Math.sin(((lon - a.longitude) * RAD) / 2) ** 2)))

// Words of every bundled place name within LOCAL_KM of an anchor. The JSON is the one usPlaces already loaded.
function localWordsAround(anchors: readonly Anchor[]): Set<string> {
  const out = new Set<string>()
  if (!anchors.length) return out
  const data = require('../../data/usPlaces.json') as Record<string, Row[]>
  for (const rows of Object.values(data)) {
    for (const [name, lat, lon, , alias] of rows) {
      if (!anchors.some(a => Math.abs(a.latitude - lat) < 0.5 && kmBetween(a, lat, lon) <= LOCAL_KM)) continue
      for (const w of [...wordsOf(name), ...wordsOf(alias ?? '')]) if (w.length >= MIN_PART) out.add(w)
    }
  }
  return out
}

function splitsInto(word: string, has: (part: string) => boolean): boolean {
  const parts: number[] = Array(word.length + 1).fill(-1)
  parts[0] = 0
  for (let i = MIN_PART; i <= word.length; i++) {
    for (let j = 0; j + MIN_PART <= i; j++) if (parts[j] >= 0 && has(word.slice(j, i))) { parts[i] = parts[j] + 1; break }
  }
  return parts[word.length] >= 2
}

const listWords = (lists: ReadonlyArray<readonly string[]>): string[] => lists.flatMap(l => l.flatMap(wordsOf)).filter(w => w.length >= MIN_PART)

function firstWords(names: readonly string[]): Set<string> {
  return new Set(names.flatMap(n => wordsOf(n).find(w => !UNIVERSAL_WORDS.has(stemWord(w))) ?? []).map(stemWord))
}

// Stems found in MIN_NAMES or more distinct names of one search.
function commonStems(searches: ReadonlyArray<readonly string[]>, skip: ReadonlySet<string>): Set<string> {
  const out = new Set<string>()
  for (const names of searches) {
    const seen = new Map<string, Set<string>>()
    for (const n of names) {
      const k = wordsOf(n).join(' ')
      for (const w of wordsOf(n).map(stemWord)) if (w.length >= MIN_PART && !UNIVERSAL_WORDS.has(w) && !skip.has(w)) seen.set(w, (seen.get(w) ?? new Set()).add(k))
    }
    for (const [w, ks] of seen) if (ks.size >= MIN_NAMES) out.add(w)
  }
  return out
}

export function buildVocab(input: VocabInput = {}): NameVocab {
  // The client's first word is its brand ("Glow") unless its own categories or services name it ("Laser" for a laser hair removal
  // business): then it says what the business does, and every other "laser" name would read as a lookalike.
  const stated = new Set(listWords([input.categories ?? [], input.services ?? []]).map(stemWord))
  const kept = new Set([...firstWords(input.clientNames ?? [])].filter(w => !stated.has(w)))
  const declared = new Set([...UNIVERSAL_WORDS, ...listWords([input.categories ?? [], input.services ?? []]).map(stemWord)].filter(w => !kept.has(w)))
  const common = commonStems(input.searches ?? [], kept)
  const memo = new Map<string, boolean>()
  const has = (w: string): boolean => declared.has(w) || declared.has(stemWord(w))
  const isGeneric = (word: string): boolean => {
    const w = fold(word)
    const hit = memo.get(w) ?? (!kept.has(stemWord(w)) && (has(w) || (w.length >= 2 * MIN_PART && splitsInto(w, has))))
    memo.set(w, hit)
    return hit
  }
  let local: Set<string> | null = null
  const isLocalPlace = (word: string): boolean => (local ??= localWordsAround(input.anchors ?? [])).has(fold(word))
  return {
    isGeneric,
    isCommon: w => isGeneric(w) || (common.has(stemWord(fold(w))) && !kept.has(stemWord(fold(w)))),
    isLocalPlace,
    isPlaceName(name) {
      const w = wordsOf(name)
      if (!w.length || w.length > MAX_PLACE_WORDS) return false
      return w.every(x => isLocalPlace(x)) || resolvePlace(name).status === 'exact'
    },
    longWords: () => [...new Set([...declared, ...common])].filter(w => w.length >= MIN_PART),
  }
}

export const DEFAULT_VOCAB: NameVocab = buildVocab()

// A site that serves the towns around it has a page per town ("Gilbert Med Spa"). That names where it works, not what it sells, and
// "gilbert med spa chandler" is not a search anyone makes. True when a term holds the whole name of a place within TOWN_KM of one of
// the anchors, other than the client's own cities. Whole names only, near the client only: a word that is also a far-away place
// ("Brazilian", "Swedish") never matches.
const TOWN_KM = 40
const MIN_TOWN_CHARS = 4

export function nearbyTownTest(anchors: readonly Anchor[], ownCities: readonly string[], km = TOWN_KM): (term: string) => boolean {
  if (!anchors.length) return () => false
  const own = new Set(ownCities.map(c => wordsOf(c).join(' ')))
  const data = require('../../data/usPlaces.json') as Record<string, Row[]>
  const towns = new Set<string>()
  for (const rows of Object.values(data)) {
    for (const [name, lat, lon, , alias] of rows) {
      if (!anchors.some(a => Math.abs(a.latitude - lat) < 0.5 && kmBetween(a, lat, lon) <= km)) continue
      for (const n of [name, alias ?? '']) {
        const key = wordsOf(n).join(' ')
        if (key.length >= MIN_TOWN_CHARS && !own.has(key)) towns.add(key)
      }
    }
  }
  return term => {
    const padded = ` ${wordsOf(term).join(' ')} `
    for (const town of towns) if (padded.includes(` ${town} `)) return true
    return false
  }
}

// The words of a name that say who the business is: filler and generic words are cut.
export const coreWords = (name: string, vocab: NameVocab = DEFAULT_VOCAB): string[] => wordsOf(name).filter(w => !vocab.isGeneric(w))

// Local place words are cut as well, unless they are all that is left ("Pontiac Plumbing" in Pontiac keeps "pontiac").
export function distinctWords(words: readonly string[], vocab: NameVocab): string[] {
  const rest = words.filter(w => !vocab.isLocalPlace(w))
  return rest.length ? rest : [...words]
}

// A location's map point; one without coordinates (a city-only location) is placed by its city.
export function anchorOf(l: Pick<ResolvedLocation, 'latitude' | 'longitude' | 'city' | 'region'>): Anchor | null {
  if (l.latitude !== 0 || l.longitude !== 0) return { latitude: l.latitude, longitude: l.longitude }
  const r = resolvePlace(l.city, l.region)
  return r.status === 'exact' ? { latitude: r.place.lat, longitude: r.place.lon } : null
}

// The vocabulary of one run: categories and service names from the context, names of each search from the caller.
export function vocabOf(ctx: CollectContext, searches: ReadonlyArray<readonly string[]> = []): NameVocab {
  return buildVocab({
    categories: ctx.locations.flatMap(l => l.categories ?? []),
    services: ctx.treatments.map(t => t.keyword),
    searches,
    clientNames: [ctx.company.name, ...ctx.locations.map(l => l.profileTitle)],
    anchors: ctx.locations.flatMap(l => anchorOf(l) ?? []),
  })
}
