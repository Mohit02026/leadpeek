import type { EvalFailure } from '../types'
import { allElements, describe, El, ownText, parseHtml } from '../kit/htmlReader'
import { fail } from './context'
import { fullText } from './antiAi'

// Card TT5: the Crystal Clear repair reached the word floor by printing its services list
// four times (hero, services section, contact table, footer). Filler (R4) cannot see that,
// since each copy is a whole list, not a phrase at the end of a row. Nav, header and footer
// lists are not counted: a header nav repeated in the footer is normal.

const MIN_ITEMS = 3
const SAME_SHARE = 0.7
const REPEATS = 3
const LONG_LIST = 6
const TERMS = 4
const CHROME = /^(nav|header|footer|head|script|style|template)$/
const LISTS = /^(ul|ol|dl)$/
const TEXT_TAGS = /^(p|li|dd|dt|h[1-6]|figcaption|span|a|small|strong|em|td|th|div|label)$/

interface Found { at: El; items: string[] }

const norm = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}\s]+/gu, ' ').replace(/\s+/g, ' ').trim()
const inChrome = (e: El): boolean => {
  for (let a: El | null = e; a; a = a.parent) if (CHROME.test(a.tag)) return true
  return false
}
const hasList = (e: El): boolean => allElements(e).some(d => LISTS.test(d.tag))

// A dt pairs with the dd that follows it in the same parent (the markup may wrap each pair in a div).
function dlPairs(dl: El): string[] {
  return allElements(dl).filter(d => d.tag === 'dt' && d.parent).map(dt => {
    const siblings = dt.parent?.children ?? []
    const dd = siblings.slice(siblings.indexOf(dt) + 1).find(c => c.tag === 'dd')
    return norm(`${fullText(dt)} ${dd ? fullText(dd) : ''}`)
  })
}

function itemsOf(list: El): string[] {
  if (list.tag === 'dl') return dlPairs(list)
  return list.children.filter(c => c.tag === 'li').map(li => norm(fullText(li)))
}

// Rows of a list drawn as sibling divs with the same class (a services list of cards).
function rowGroups(root: El): Found[] {
  const out: Found[] = []
  for (const parent of [root, ...allElements(root)]) {
    if (LISTS.test(parent.tag) || inChrome(parent)) continue
    const groups = new Map<string, El[]>()
    for (const c of parent.children) {
      if (c.classes.length === 0 || hasList(c)) continue
      const key = `${c.tag}.${c.classes.join('.')}`
      groups.set(key, [...(groups.get(key) ?? []), c])
    }
    for (const rows of groups.values()) {
      if (rows.length >= MIN_ITEMS) out.push({ at: rows[0], items: rows.map(r => norm(fullText(r))) })
    }
  }
  return out
}

function listsOf(root: El): Found[] {
  const direct = allElements(root).filter(e => LISTS.test(e.tag) && !inChrome(e)).map(e => ({ at: e, items: itemsOf(e) }))
  return [...direct, ...rowGroups(root)].filter(l => new Set(l.items).size >= MIN_ITEMS)
}

// Two lists are the same when the smaller one (3+ items) has at least 70% of its items in the other.
function same(a: string[], b: string[]): boolean {
  const [small, big] = [new Set(a), new Set(b)].sort((x, y) => x.size - y.size)
  if (small.size < MIN_ITEMS) return false
  const shared = [...small].filter(x => big.has(x)).length
  return shared >= SAME_SHARE * small.size
}

function listFailure(items: string[], els: El[]): EvalFailure {
  const shared = [...new Set(items)]
  const sample = shared.slice(0, 4).map(s => `"${s}"`).join(', ')
  const more = shared.length > 4 ? ` and ${shared.length - 4} more` : ''
  return fail('repeated-list', 'block',
    `the same list of ${shared.length} items is shown ${els.length} times (${sample}${more}) at ${els.slice(0, 6).map(describe).join(', ')}; keep one copy where it belongs and delete the rest`,
    { selector: describe(els[0]) })
}

function repeatedLists(root: El): EvalFailure[] {
  const all = listsOf(root)
  const used = new Set<number>()
  const out: EvalFailure[] = []
  all.forEach((seed, i) => {
    if (used.has(i)) return
    const members = all.map((l, j) => j).filter(j => j === i || (!used.has(j) && same(seed.items, all[j].items)))
    // A long list (6+ items) shown twice is a repeat; short lists need three copies, since two can be a summary.
    if (members.length < (seed.items.length >= LONG_LIST ? 2 : REPEATS)) return
    members.forEach(j => used.add(j))
    out.push(listFailure(seed.items, members.map(j => all[j].at)))
  })
  return out
}

// "We do A, B, C, D" written in 3+ elements: the same 4 comma-separated terms in a row.
function terms(sentence: string): string[] {
  return sentence.split(/,|\band\b|\bor\b/i).map(norm).filter(t => t.length > 0 && t.split(' ').length <= 4)
}

function repeatedSentences(root: El): EvalFailure[] {
  const windows = new Map<string, { terms: string[]; els: Set<El> }>()
  for (const e of allElements(root).filter(x => TEXT_TAGS.test(x.tag) && !inChrome(x))) {
    for (const sentence of ownText(e).split(/[.!?;:]\s+|[.!?;:]$/)) {
      const ts = terms(sentence)
      for (let i = 0; i + TERMS <= ts.length; i++) {
        const key = ts.slice(i, i + TERMS).join('|')
        const hit = windows.get(key) ?? { terms: ts.slice(i, i + TERMS), els: new Set<El>() }
        hit.els.add(e)
        windows.set(key, hit)
      }
    }
  }
  return [...windows.values()].filter(w => w.els.size >= REPEATS).map(w => fail('repeated-list', 'block',
    `the terms "${w.terms.join(', ')}" are repeated in ${w.els.size} elements; a list written as a sentence in every section is filler, keep it in one place`,
    { selector: describe([...w.els][0]) }))
}

export function repeatedListFailures(html: string): EvalFailure[] {
  const root = parseHtml(html)
  return [...repeatedLists(root), ...repeatedSentences(root)]
}
