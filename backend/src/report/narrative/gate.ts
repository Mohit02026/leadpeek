import { COMMON_ENGLISH } from './commonWords'
import type { Corpus } from './corpus'
import { REPORT_TERMS } from './terms'
import { COMMON_WORDS, FIXED_WORDS } from './words'

// The vocabulary gate. Text may use a word only when it is plain English (commonWords.ts), a term the report itself needs (terms.ts), or a
// word the client's own data holds (a name, a search phrase, a category). Anything else is a word we cannot vouch for, which is how a
// word from the wrong trade ("balayage" in a plumber's report, "grout" in a clinic's) gets caught without a list of trades.
// The gate returns words and never rewrites text. Whether it is enforced is decided in validate.ts (vocabMode): 'enforce' unless REPORT_VOCAB_GATE is warn or off.

const TOKEN = /[a-z]+(?:['’][a-z]+)*/g

const known = (w: string, c: Corpus): boolean => COMMON_ENGLISH.has(w) || COMMON_WORDS.has(w) || FIXED_WORDS.has(w) || REPORT_TERMS.has(w) || c.tokens.has(w)

// Plain endings the word list may not carry as separate entries: "plumbers", "quoted", "faster", "carefully".
function stems(w: string): string[] {
  const out = [
    w.replace(/ies$/, 'y'), w.replace(/ied$/, 'y'), w.replace(/es$/, ''), w.replace(/s$/, ''), w.replace(/ed$/, ''), w.replace(/d$/, ''),
    w.replace(/ing$/, ''), w.replace(/ing$/, 'e'), w.replace(/([a-z])\1ing$/, '$1'), w.replace(/([a-z])\1ed$/, '$1'),
    w.replace(/ly$/, ''), w.replace(/er$/, ''), w.replace(/est$/, ''), w.replace(/ness$/, ''), w.replace(/ment$/, ''), w.replace(/able$/, ''),
  ]
  return out.filter(s => s !== w && s.length >= 3)
}

function plain(w: string, c: Corpus): boolean {
  if (w.length <= 2 || known(w, c)) return true
  const base = w.replace(/['’]s$/, '').replace(/n['’]t$/, '').replace(/['’](?:re|ll|ve|d|m)$/, '')
  if (base !== w && (base.length <= 2 || known(base, c))) return true
  return stems(base).some(s => known(s, c))
}

// The distinct words of `text` that are not plain English, not report terms and not in the client's data. `extra` adds words the data
// would hold (for tests that supply their own combinations).
export function unknownWords(text: string, c: Corpus, extra: ReadonlySet<string> = new Set()): string[] {
  const seen = new Set<string>()
  for (const m of text.toLowerCase().matchAll(TOKEN)) {
    const w = m[0].replace(/’/g, "'")
    if (!seen.has(w) && !extra.has(w) && !plain(w, c)) seen.add(w)
  }
  return [...seen]
}

export const vocabReason = (words: string[]): string =>
  `uses ${words.length === 1 ? 'a word' : 'words'} that ${words.length === 1 ? 'is' : 'are'} not plain English, a report term or in the data: ${words.slice(0, 6).map(w => `"${w}"`).join(', ')}. Use a plainer word or one from the data`
