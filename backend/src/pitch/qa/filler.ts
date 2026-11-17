import type { EvalFailure, Facts } from '../types'
import { allElements, describe, El, ownText, parseHtml } from '../kit/htmlReader'
import { fail } from './context'
import { fullText } from './antiAi'

// Card R4: filler copy, found on the C7 trial: "in Raleigh" repeated on every service row
// and "Call the office during office hours, or send the office an email." Conservative
// on purpose: a repeated phrase counts only when it is its own element at the end of 4+
// sibling rows (not the anchor text itself, which the SEO ledger asks for), a sentence
// only when it matches an office boilerplate pattern or says nothing but common words.

const BOILERPLATE = [
  /during (?:our |normal |regular )?(?:office|business) hours/i, /send (?:us|the office|our office) an e-?mail/i, /we look forward to/i,
  /don'?t hesitate to/i, /feel free to (?:call|contact|reach|stop)/i, /your satisfaction is our/i, /dedicated to providing/i,
  /committed to (?:excellence|providing)/i, /for all your [\w\s]{1,30} needs/i, /look no further/i, /second to none/i, /quality service you can trust/i,
]

const STOP = new Set(('a an the and or but of to in on at for with by from as is are was were be been it its this that these those you your we our us they their i me my ' +
  'if so do does can will would should may might have has had not no any all each every more most some such than then there here when while which who whom what how also just only into over under about up out').split(' '))
const COMMON = new Set(('call office hours send email e-mail phone team help today please contact reach questions question answer need needs anytime visit schedule ' +
  'appointment appointments service services customer customers quality professional friendly expert experts reliable trusted number time times day week open ' +
  'during between before after during get give let know ask us speak talk touch free quote estimate book online form message text ready available').split(' '))

const words = (s: string): string[] => s.toLowerCase().replace(/[^\p{L}\p{N}'@.-]+/gu, ' ').split(/\s+/).map(w => w.replace(/^[.'-]+|[.'-]+$/g, '')).filter(Boolean)
const norm = (s: string): string => words(s).join(' ')

function factWords(f: Facts): Set<string> {
  const names = [f.business.name.value, f.business.city, f.business.trade, ...f.areas.map(a => a.value), ...f.services.map(s => s.value.name)]
  return new Set(names.flatMap(words).filter(w => !STOP.has(w)))
}

const inside = (e: El, tags: RegExp): boolean => { for (let a = e.parent; a; a = a.parent) if (tags.test(a.tag)) return true; return false }

function sentencesOf(root: El): Array<{ el: El; text: string }> {
  const out: Array<{ el: El; text: string }> = []
  for (const e of allElements(root).filter(x => /^(p|li|dd|figcaption|small)$/.test(x.tag) && !inside(x, /^(blockquote|script|style|template)$/))) {
    const own = [ownText(e), ...e.children.filter(c => /^(a|span|em|strong|b|i)$/.test(c.tag)).map(c => ownText(c))].join(' ').replace(/\s+/g, ' ').trim()
    for (const s of own.split(/(?<=[.!?])\s+/)) if (words(s).length >= 5) out.push({ el: e, text: s.trim() })
  }
  return out
}

function emptySentence(text: string, known: Set<string>): boolean {
  const w = words(text)
  return w.length >= 5 && w.every(x => (STOP.has(x) || COMMON.has(x)) && !known.has(x) && !/\d/.test(x))
}

function boilerplate(root: El, f: Facts): EvalFailure[] {
  const known = factWords(f)
  const count = new Map<string, { n: number; sel: string; text: string }>()
  for (const s of sentencesOf(root)) {
    if (!BOILERPLATE.some(re => re.test(s.text)) && !emptySentence(s.text, known)) continue
    const key = norm(s.text)
    const prev = count.get(key)
    count.set(key, { n: (prev?.n ?? 0) + 1, sel: describe(s.el), text: s.text })
  }
  return [...count.values()].map(c => fail('filler', c.n >= 2 ? 'block' : 'warn',
    `filler sentence${c.n >= 2 ? ` repeated ${c.n} times` : ''}: "${c.text.slice(0, 90)}" says nothing about the business, remove it or replace it with a fact`, { selector: c.sel }))
}

// The last element inside a row, when it is a short phrase of its own (not the row's anchor text).
function trailing(row: El): { phrase: string; el: El } | null {
  let cur = row
  while (cur.children.length > 0) cur = cur.children[cur.children.length - 1]
  if (cur === row || cur.tag === 'a') return null
  // The tree keeps no interleaving of text and elements: when the parent also holds text of its
  // own (<span><small>Plumber in</small> Austin</span>) the element may lead, so it is not a tail.
  if (cur.parent && ownText(cur.parent) !== '') return null
  const t = fullText(cur)
  const n = words(t).length
  const all = fullText(row)
  // It must really end the row's text: <small>Plumber in</small> Austin leads, it does not trail.
  return n >= 1 && n <= 4 && all.length > t.length + 3 && all.endsWith(t) ? { phrase: norm(t), el: cur } : null
}

function placeWords(f: Facts): string[] {
  return [f.business.city, ...f.areas.map(a => a.value)].map(norm).filter(Boolean)
}

function repeatedTails(root: El, f: Facts): EvalFailure[] {
  const out: EvalFailure[] = []
  const places = placeWords(f)
  for (const parent of [root, ...allElements(root)]) {
    const rows = parent.children.filter(c => !/^(script|style|template)$/.test(c.tag))
    if (rows.length < 4) continue
    const groups = new Map<string, El[]>()
    for (const r of rows) {
      const t = trailing(r)
      if (t) groups.set(t.phrase, [...(groups.get(t.phrase) ?? []), t.el])
    }
    for (const [phrase, els] of groups) {
      if (els.length < 4) continue
      const place = places.some(p => phrase.includes(p)) || /^(in|near|across|around|serving) /.test(phrase)
      out.push(fail('filler', place && els.length >= 5 ? 'block' : 'warn', `"${phrase}" is repeated at the end of ${els.length} rows of ${describe(parent)}; a phrase every row shares carries no information`, { selector: describe(els[0]) }))
    }
  }
  return out
}

export function fillerFailures(html: string, f: Facts): EvalFailure[] {
  const root = parseHtml(html)
  return [...repeatedTails(root, f), ...boilerplate(root, f)]
}
