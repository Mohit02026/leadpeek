import type { FactIndex } from './factIndex'
import { ACRONYMS, COMMON_WORDS, DAY_ABBREVIATIONS, SMALL_WORDS, STRUCTURAL_WORDS, UI_LABEL_WORDS } from './words'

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
    return idx.hasWord(p) || STRUCTURAL_WORDS.has(p) || STRUCTURAL_WORDS.has(stem(p)) || (idx.hasHours && DAY_ABBREVIATIONS.has(p))
      || (lenient && (COMMON_WORDS.has(p) || COMMON_WORDS.has(stem(p))))
  })
}

// Leading label words are UI, so their capitals say nothing. They are cleared
// so they break the run, and a name after them is still read.
function labelPrefix(toks: Tok[]): Tok[] {
  const isLabel = (t: Tok): boolean => UI_LABEL_WORDS.has(t.word.toLowerCase()) || SMALL_WORDS.has(t.word.toLowerCase())
  let n = 0
  while (n < toks.length && isLabel(toks[n])) n++
  return toks.map((t, i) => (i < n ? { ...t, cap: false } : t))
}

// Returns each unsourced capitalised run once, as written. labelStart is set for
// buttons, links and headings, whose opening words may be UI labels.
export function checkNames(rawText: string, idx: FactIndex, labelStart: boolean): string[] {
  // "Call" or "Text" in front of a phone number is the action word of a link, in any block, never a name.
  const text = rawText.replace(/(?:Call|Text)s+(?=[(+d])/g, '')
  const title = isTitleCase(text)
  const out = new Set<string>()
  text.split(SENTENCE_BREAK).forEach((seg, s) => {
    const toks = tokenize(seg)
    for (const { toks: run, start } of runsOf(labelStart && s === 0 ? labelPrefix(toks) : toks)) {
      const words = run.filter(t => t.word !== '&')
      if (start === 0 && words.length === 1) continue
      const unknown = words.some((t, k) => !known(t.word, title || (start === 0 && k === 0), idx))
      if (unknown) out.add(run.map(t => t.word).join(' '))
    }
  })
  return [...out]
}
