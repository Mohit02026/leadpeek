import type { FactIndex } from './factIndex'
import { ACRONYMS, COMMON_WORDS, SMALL_WORDS, STRUCTURAL_WORDS } from './words'

// Proper nouns (business names, places, people) must exist in Facts or be a
// structural word. Capitalised runs are read per sentence: the first word of a
// sentence is only judged when a capitalised run starts there, because "Smith
// Brothers Electric" at the start of a block is a name and "Call" is not.

interface Tok { word: string; cap: boolean; endsRun: boolean }

const SENTENCE_BREAK = /(?<=[.!?])(?<!\b(?:St|Mt|Dr|Mr|Mrs|Ms|Jr|Sr|Ave|Rd|Ln|Blvd|Ct|Ste|No|Inc|Co)\.)\s+|\s*[:;|•·–—]\s+|[“”"(]/
const stem = (w: string): string => w.replace(/['’]s$/, '').replace(/s$/, '')

function tokenize(segment: string): Tok[] {
  return segment.split(/\s+/).filter(Boolean).map(raw => {
    const word = raw.replace(/^[^\p{L}\p{N}&~]+/u, '').replace(/[^\p{L}\p{N}&~]+$/u, '')
    const cap = /^\p{Lu}/u.test(word) && !/\d/.test(word) && word.length > 1
    return { word, cap, endsRun: /[,;:.!?)\]"”]$/.test(raw) }
  })
}

function runsOf(tokens: Tok[]): Array<{ toks: Tok[]; start: number }> {
  const runs: Array<{ toks: Tok[]; start: number }> = []
  let cur: Tok[] = []
  let start = 0
  const flush = (): void => {
    while (cur.length && cur[cur.length - 1].word === '&') cur.pop()
    if (cur.length) runs.push({ toks: cur, start })
    cur = []
  }
  tokens.forEach((t, i) => {
    if (t.cap || (t.word === '&' && cur.length)) { if (!cur.length) start = i; cur.push(t) } else flush()
    if (t.endsRun) flush()
  })
  flush()
  return runs
}

function isTitleCase(text: string): boolean {
  const content = (text.match(/\p{L}[\p{L}'’-]*/gu) ?? []).filter(w => !SMALL_WORDS.has(w.toLowerCase()))
  return content.length >= 2 && content.every(w => /^\p{Lu}/u.test(w))
}

function known(word: string, lenient: boolean, idx: FactIndex): boolean {
  if (word === '&') return true
  if (word === word.toUpperCase() && ACRONYMS.has(word.replace(/\./g, ''))) return true
  return word.toLowerCase().split(/[-‐-―/]/).every(part => {
    const p = part.replace(/['’]s$/, '')
    return idx.hasWord(p) || STRUCTURAL_WORDS.has(p) || STRUCTURAL_WORDS.has(stem(p)) || (lenient && (COMMON_WORDS.has(p) || COMMON_WORDS.has(stem(p))))
  })
}

// Returns each unsourced capitalised run once, as written.
export function checkNames(text: string, idx: FactIndex): string[] {
  const title = isTitleCase(text)
  const out = new Set<string>()
  for (const seg of text.split(SENTENCE_BREAK)) {
    for (const { toks, start } of runsOf(tokenize(seg))) {
      const words = toks.filter(t => t.word !== '&')
      if (start === 0 && words.length === 1) continue
      const unknown = words.some((t, k) => !known(t.word, title || (start === 0 && k === 0), idx))
      if (unknown) out.add(toks.map(t => t.word).join(' '))
    }
  }
  return [...out]
}
