import { compact, num, phoneDigits } from './corpus'
import type { Corpus, ReportBody } from './corpus'
import { unknownNames } from './names'
import { normalizeQuote, scanNumbers, splitSpecials } from './scan'
import { BANNED_PHRASES, BEST_WORD, CONTRAST_FRAMES, HEDGE, OWNER_CLAIM } from './words'
import { isOk } from '../types'

// The per-slot rules. Each returns reasons in plain words; the caller adds the slot.

type Reasons = string[]

// A count of 1 followed by a plural noun ("1 reviews", "of the 1 city searches"). Only nouns the report counts, so a business name is never flagged.
const ONE_PLURAL = /\b1 (?:[A-Za-z]+ )?(reviews|searches|grids|pages|links|answers|assistants|locations|profiles|treatments|words|points|listings|checks|websites|questions)\b/gi

// Words that fit a clinic, spa or similar practice. A report may use them only when the client's own data shows that kind of business
// (a name, a category, a search phrase), so a plumber's or a restaurant's report never talks about treatments or patients and a med
// spa's still can. Identifier-style strings (plan keys such as "one-page-per-treatment-per-city") are our labels, not the client's words.
const TRADE_WORDS = /\b(treatments?|patients?)\b/gi
const PRACTICE = /\b(treatments?|patients?|spas?|clinics?|medical|medicine|aesthetics?|dental|dentists?|doctors?|physicians?|therapy|therapists?|skin|salons?|wellness|health|care)\b/
const practiceCache = new WeakMap<Corpus, boolean>()
function isPractice(c: Corpus): boolean {
  let v = practiceCache.get(c)
  if (v === undefined) {
    v = PRACTICE.test(c.strings.filter(s => !/^[a-z0-9{}]+(?:-[a-z0-9{}]+)+$/.test(s)).join(' ').toLowerCase())
    practiceCache.set(c, v)
  }
  return v
}

function tradeWordReasons(rest: string, c: Corpus): Reasons {
  if (isPractice(c)) return []
  return [...new Set([...rest.matchAll(TRADE_WORDS)].map(x => x[1].toLowerCase().replace(/s$/, '')))]
    .map(w => `uses the word "${w}", but the data does not show a clinic, spa or similar practice; say "service" or the data's own word`)
}

export function wordingRules(text: string, rest: string, c: Corpus): Reasons {
  const out: Reasons = tradeWordReasons(rest, c)
  for (const m of rest.matchAll(ONE_PLURAL)) out.push(`says "${m[0]}": use the singular after a count of 1`)
  for (const b of BANNED_PHRASES) if (b.re.test(text)) out.push(`banned wording: ${b.why}`)
  if (CONTRAST_FRAMES.some(re => re.test(text))) out.push('uses a "not X but Y" or "not just X" contrast; state only what is true')
  if (/\bnumber one\b/i.test(rest) && !c.positions.has(1)) out.push('says "number one" but no position 1 is in the data')
  if (/—/.test(text)) out.push('uses an em dash')
  if (/\b(?:lorem|todo|undefined|null|nan)\b|\[object/i.test(text)) out.push('placeholder text')
  for (const m of rest.matchAll(BEST_WORD)) {
    const after = (rest.slice((m.index ?? 0) + 4).toLowerCase().match(/[a-z0-9]+/g) ?? []).slice(0, 4).join(' ')
    if (!c.questions.some(q => q.includes(`best ${after}`))) out.push('"best" used as a claim; it may only restate a question we asked')
  }
  return out
}

function quoteOk(q: string, c: Corpus): boolean {
  const n = normalizeQuote(q)
  if (n.length < 4) return false
  return c.strings.some(s => normalizeQuote(s) === n || normalizeQuote(s).includes(n))
}

export function specialRules(text: string, c: Corpus): { reasons: Reasons; rest: string } {
  const s = splitSpecials(text)
  const out: Reasons = []
  for (const q of s.quotes) if (!quoteOk(q, c)) out.push(`quoted text "${q}" is not in the data`)
  for (const p of s.phones) if (!c.phones.has(phoneDigits(p))) out.push(`phone number ${p} is not in the data`)
  for (const d of s.domains) {
    const k = compact(d.replace(/^www\./i, ''))
    if (!c.compact.some(x => x.includes(k))) out.push(`domain ${d} is not in the data`)
  }
  for (const p of s.paths) {
    const t = p.toLowerCase().replace(/\/+$/, '')
    if (!c.strings.some(x => x.toLowerCase().includes(t))) out.push(`path ${p} is not in the data`)
  }
  return { reasons: out, rest: s.rest }
}

function pairOk(n: number, m: number, c: Corpus): boolean {
  if (c.scopes.some(s => s.direct.has(m) && s.sub.has(n))) return true
  return n === m && c.lengths.has(m)
}

export function numberRules(rest: string, c: Corpus): Reasons {
  const { numbers, ratios } = scanNumbers(rest)
  const out: Reasons = []
  for (const t of numbers) {
    const v = num(t.value)
    if (t.kind === 'rank' ? c.positions.has(v) : c.numbers.has(v)) continue
    out.push(`${t.kind === 'rank' ? 'position' : 'number'} "${t.raw}" is not in the data`)
  }
  for (const r of ratios) {
    if (c.numbers.has(num(r.n)) && c.numbers.has(num(r.m)) && !pairOk(num(r.n), num(r.m), c)) {
      out.push(`"${r.raw}" pairs two numbers that no field pairs`)
    }
  }
  return [...new Set(out)]
}

export function nameRules(rest: string, c: Corpus): Reasons {
  return unknownNames(rest, c).map(n => `name "${n}" is not in the data`)
}

interface Other { name: string; owned: boolean }

// Names tied to another business or domain whose owner we have not confirmed.
export function unconfirmedOthers(r: ReportBody): Other[] {
  const out: Other[] = []
  if (isOk(r.otherNames)) for (const i of r.otherNames.items) out.push({ name: i.name, owned: i.ownership !== 'unconfirmed' })
  if (isOk(r.backlinks) && r.backlinks.lookalikeDomain) out.push({ name: r.backlinks.lookalikeDomain.domain, owned: false })
  return out
}

export function hedgeRule(text: string, others: Other[]): Reasons {
  if (!OWNER_CLAIM.test(text) || HEDGE.test(text)) return []
  const key = compact(text)
  const named = others.filter(o => !o.owned && key.includes(compact(o.name)))
  return named.map(o => `names "${o.name}" and talks about who owns it without the hedge ("we have not confirmed who owns it")`)
}
