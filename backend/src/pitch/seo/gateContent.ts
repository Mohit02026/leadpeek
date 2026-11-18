import type { EvalFailure, Facts } from '../types'
import { addressView } from '../build/facts'
import { fail } from '../qa/context'
import type { PageModel } from '../qa/pageModel'
import { hasKeyword, tradeWords } from './gateHead'
import { digits, words } from './tags'

// Content checks: the H1 carries the keyword, headings are real and unique, the trade or
// city shows early, and the business's name, address and phone appear in the visible text
// exactly as in Facts. Placeholder text never ships.

const block = (check: string, msg: string, selector?: string): EvalFailure => fail(check, 'block', msg, selector ? { selector } : {})
const MIN_WORDS = 120
const PLACEHOLDER = /lorem ipsum|dolor sit amet|\bTODO\b|\bTBD\b|your (?:text|business|company|name) here|\[(?:insert|your)[^\]]*\]|click to edit|placeholder text/i

function headings(p: PageModel, f: Facts): EvalFailure[] {
  const out: EvalFailure[] = []
  const h1 = p.headings.find(h => h.level === 1)
  if (h1 && !hasKeyword(h1.text, f)) out.push(block('seo-h1-keyword', `the H1 "${h1.text.slice(0, 50)}" has neither the business name, the trade nor the city`, 'h1'))
  if (h1 && h1.text.length > 70) out.push(block('seo-h1-long', `the H1 is ${h1.text.length} characters, max 70`, 'h1'))
  if (p.headings.length > 0 && p.headings[0].level !== 1) out.push(block('seo-h1-first', `the first heading is an H${p.headings[0].level}, the H1 must come first`, `h${p.headings[0].level}`))
  if (p.headings.some(h => h.text.trim() === '')) out.push(block('seo-heading-empty', 'a heading has no text'))
  const seen = new Set<string>()
  for (const h of p.headings.filter(x => x.level <= 3 && x.text.trim())) {
    const k = `${h.level}:${h.text.trim().toLowerCase()}`
    if (seen.has(k)) out.push(block('seo-heading-duplicate', `two H${h.level} headings read "${h.text.slice(0, 40)}"`, `h${h.level}`))
    seen.add(k)
  }
  return out
}

function body(p: PageModel, f: Facts): EvalFailure[] {
  const out: EvalFailure[] = []
  const all = words(p.text)
  if (all.length < MIN_WORDS) out.push(block('seo-words', `${all.length} visible words, min ${MIN_WORDS}`))
  const early = all.slice(0, 100).join(' ')
  const key = [f.business.city.toLowerCase(), ...tradeWords(f)]
  if (!key.some(k => early.includes(k))) out.push(block('seo-keyword-early', `neither the city nor the trade appears in the first 100 words`))
  const mains = p.els.filter(e => e.tag === 'main').length
  if (mains !== 1) out.push(block('seo-main', `${mains} <main> landmarks, needs exactly one`, 'main'))
  if (PLACEHOLDER.test(p.text)) out.push(block('seo-placeholder', `placeholder text on the page: "${(PLACEHOLDER.exec(p.text) ?? [''])[0]}"`))
  return out
}

function phones(p: PageModel, f: Facts): EvalFailure[] {
  if (!f.phone) return []
  const known = [f.phone, ...f.otherPhones].map(x => digits(x.value).slice(-10))
  const out: EvalFailure[] = []
  if (!digits(p.text).includes(known[0])) out.push(block('seo-nap-phone', `the phone ${f.phone.value} is not in the visible text`))
  if (!p.tels.some(t => digits(t).endsWith(known[0]))) out.push(block('seo-nap-tel', `no tel: link for ${f.phone.value}`))
  for (const t of p.tels) if (!known.some(k => digits(t).endsWith(k))) out.push(block('seo-nap-tel', `tel: link ${t} is not a phone in Facts`))
  return out
}

function address(p: PageModel, f: Facts): EvalFailure[] {
  const a = addressView(f)
  if (!a) return []
  const text = p.text.toLowerCase()
  const out: EvalFailure[] = []
  if (a.city && !text.includes(a.city.toLowerCase())) out.push(block('seo-nap-address', `the address city "${a.city}" is not in the visible text`))
  const num = a.street && !a.disputed ? /^\d+/.exec(a.street)?.[0] : null
  if (num && !new RegExp(`\\b${num}\\b`).test(text)) out.push(block('seo-nap-address', `the street number ${num} is not in the visible text`))
  return out
}

function name(p: PageModel, f: Facts): EvalFailure[] {
  return p.text.toLowerCase().includes(f.business.name.value.toLowerCase()) ? [] : [block('seo-nap-name', `the business name "${f.business.name.value}" is not in the visible text`)]
}

export function contentFailures(p: PageModel, f: Facts): EvalFailure[] {
  return [...headings(p, f), ...body(p, f), ...phones(p, f), ...address(p, f), ...name(p, f)]
}
