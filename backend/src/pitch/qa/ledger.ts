import type { EvalFailure, Facts } from '../types'
import { fail, last10, LedgerRow } from './context'
import { parseHours, claimKey } from './hours'
import { allElements, El } from '../kit/htmlReader'
import { includesWord, PageModel, readPage } from './pageModel'

// Part E: every On-page ledger row needs evidence on the page. A row is classified
// by keywords in its "where" and "fix" text into evidence types (title, h1, meta,
// jsonld, tel, ...); each type has a small checker. Limits are in the file header of
// the check report: rows are free text, so the classifier is heuristic.

export interface RowEvidence { row: LedgerRow; verified: boolean; evidence: string[]; missing: string[] }
interface Ctx { p: PageModel; f: Facts; row: LedgerRow; places: string[] }
type Verdict = { ok: boolean; note: string }
type Checker = (c: Ctx) => Verdict

const v = (ok: boolean, note: string): Verdict => ({ ok, note })
const quoted = (s: string): string[] => [...s.matchAll(/"([^"]{4,})"/g)].map(m => m[1])
const words = (s: string, n: number): string => s.trim().split(/\s+/).slice(0, n).join(' ').toLowerCase()
const hostOf = (u: string): string => { try { return new URL(u).host.replace(/^www\./, '') } catch { return '' } }
const lacking = (hay: string, needles: string[]): string[] => needles.filter(n => !includesWord(hay, n))

const title: Checker = ({ p, places }) => { const m = lacking(p.title, places); return v(!m.length && !!p.title, m.length ? `<title> "${p.title}" lacks ${m.join(', ')}` : `<title> "${p.title}"`) }

const h1: Checker = ({ p, places }) => {
  const hs = p.headings.filter(h => h.level === 1)
  const m = lacking(hs[0]?.text ?? '', places)
  return v(hs.length === 1 && !m.length, hs.length !== 1 ? `${hs.length} H1 found, needs exactly one` : m.length ? `H1 "${hs[0].text}" lacks ${m.join(', ')}` : `H1 "${hs[0].text}"`)
}

const h2: Checker = ({ p, places }) => {
  const hit = p.headings.find(h => h.level === 2 && places.some(pl => includesWord(h.text, pl)))
  return v(!!hit, hit ? `H2 "${hit.text}"` : `no H2 names ${places.join(' or ')}`)
}

const meta: Checker = ({ p, f, row, places }) => {
  const miss = lacking(p.meta, places)
  if (!p.meta) return v(false, 'no meta description')
  if (p.meta.length > 155) miss.push(`(${p.meta.length} chars, max 155)`)
  if (/phone/i.test(row.fix) && f.phone && !p.meta.replace(/\D/g, '').includes(last10(f.phone.value).slice(-7))) miss.push('the phone')
  const lic = f.license?.quote ?? f.license?.value.split(' ').pop()
  if (/licen[cs]e/i.test(row.fix) && lic && !includesWord(p.meta, lic)) miss.push('the licence')
  if (/\bhours\b/i.test(row.fix) && !/\b(mon|tue|wed|thu|fri|sat|sun)/i.test(p.meta)) miss.push('the hours')
  return v(!miss.length, miss.length ? `meta description lacks ${miss.join(', ')}` : `meta description (${p.meta.length} chars)`)
}

const BUSINESS_KEY = /^(telephone|address|openingHours.*|areaServed)$/
function jsonld({ p, f, row }: Ctx): Verdict {
  const node = p.jsonld.find(n => Object.keys(n).some(k => BUSINESS_KEY.test(k)))
  if (!node) return v(false, 'no business JSON-LD node')
  const keys = Object.keys(node).map(k => k.toLowerCase())
  const want = ['name', 'url', 'telephone', 'email', 'address', 'areaServed', 'sameAs'].filter(k => new RegExp(`\\b${k}\\b`, 'i').test(row.fix))
  const miss = want.filter(k => !keys.includes(k.toLowerCase()))
  if (/openingHours/i.test(row.fix) && !keys.some(k => k.startsWith('openinghours'))) miss.push('openingHours')
  const areas = JSON.stringify(node.areaServed ?? '').toLowerCase()
  if (/areaServed/i.test(row.fix)) miss.push(...f.areas.filter(a => !areas.includes(a.value.toLowerCase())).map(a => `areaServed ${a.value}`))
  const banned = [...row.fix.matchAll(/\bno\s+([A-Za-z]+)/gi)].map(m => (m[1].toLowerCase() === 'rating' ? 'aggregaterating' : m[1].toLowerCase())).filter(k => keys.includes(k))
  return v(!miss.length && !banned.length, miss.length || banned.length ? `JSON-LD ${[...miss.map(m => `lacks ${m}`), ...banned.map(b => `has forbidden ${b}`)].join(', ')}` : `JSON-LD @type ${String(node['@type'])} with ${keys.join(', ')}`)
}

function tel({ p, f, row }: Ctx): Verdict {
  const want = f.phone ? last10(f.phone.value) : ''
  const bad = p.tels.filter(t => last10(t) !== want)
  if (!p.tels.length) return v(false, 'no tel: link')
  if (/\bheader\b/i.test(row.where) && !p.links.some(l => /^tel:/i.test(l.href) && inside(l.el, 'header'))) return v(false, 'no tel: link inside <header>')
  return v(!bad.length, bad.length ? `tel: link to ${bad[0]} is not the Facts phone` : `${p.tels.length} tel: links, all ${f.phone?.value}`)
}

function inside(el: El, tag: string): boolean {
  for (let e = el.parent; e; e = e.parent) if (e.tag === tag) return true
  return false
}

const placeholder: Checker = ({ p, row }) => {
  const seeds = quoted(`${row.finding} ${row.evidence}`).map(q => words(q, 4)).filter(s => s.length > 8)
  const text = p.text.toLowerCase()
  const left = [...seeds.filter(s => text.includes(s)), ...(/lorem ipsum|your custom text|filler@|video_id/i.exec(text) ?? [])]
  return v(!left.length, left.length ? `placeholder text still present: "${left[0]}"` : `none of ${seeds.length} placeholder strings on the page`)
}

const figures: Checker = ({ p, row }) => {
  const nums = [...row.fix.matchAll(/\(([\d.,\s]+)\)/g)].flatMap(m => m[1].split(',').map(s => s.trim()).filter(Boolean))
  const miss = nums.filter(n => !p.text.includes(n))
  return v(!!nums.length && !miss.length, miss.length ? `figures missing: ${miss.join(', ')}` : `figures ${nums.join(', ')} on the page`)
}

const hours: Checker = ({ p, f }) => {
  const want = new Set(f.hours.flatMap(h => parseHours(h.value)).map(claimKey))
  const got = parseHours(`${p.text} ${p.meta}`)
  return v(got.some(c => want.has(claimKey(c))), got.length ? 'hours on the page match Facts' : 'no opening hours written on the page')
}

const forbid: Checker = ({ p, row }) => {
  const hit = quoted(row.fix).filter(q => includesWord(p.text, q))
  return v(!hit.length, hit.length ? `forbidden wording on the page: "${hit[0]}"` : 'forbidden wording absent')
}

const GENERIC = /^(click here|read more|learn more|more|here|link|view|details)$/i
const anchors: Checker = ({ p, f, row }) => {
  const need = +(/(\d+)\s+cities/i.exec(row.fix)?.[1] ?? 3)
  const host = hostOf(f.business.url)
  const good = p.links.filter(l => hostOf(l.href) === host && l.text.split(/\s+/).length >= 2 && !GENERIC.test(l.text))
  return v(good.length >= need, `${good.length} internal links with descriptive anchors, needs ${need}`)
}

function headings({ p }: Ctx): Verdict {
  const hs = p.headings
  const ones = hs.filter(h => h.level === 1).length
  const skip = hs.find((h, i) => i > 0 && h.level > hs[i - 1].level + 1)
  const bare = p.els.filter(e => e.tag === 'section' && !e.attrs['aria-label'] && !e.attrs['aria-labelledby'] && !allElements(e).some(c => /^h[1-3]$/.test(c.tag))).length
  const ok = ones === 1 && !skip && hs.some(h => h.level === 3)
  return v(ok, ones !== 1 ? `${ones} H1` : skip ? `heading level skips to H${skip.level} at "${skip.text}"` : !hs.some(h => h.level === 3) ? 'no H3' : `one H1, no skipped levels${bare ? `, ${bare} unnamed section(s)` : ''}`)
}

const TYPES: Array<[string, (r: LedgerRow) => boolean, Checker]> = [
  ['title', r => /\btitle\b/i.test(r.where), title],
  ['h1', r => /\bH1\b/.test(r.where), h1],
  ['h2', r => /first H2/i.test(r.where), h2],
  ['meta', r => /meta description/i.test(r.where), meta],
  ['jsonld', r => /json-ld|schema|^head$/i.test(r.where), jsonld],
  ['tel', r => /tel:|\bNAP\b/.test(r.fix) && !/meta/i.test(r.where), tel],
  ['placeholder', r => /placeholder|lorem|demo/i.test(`${r.finding} ${r.fix}`), placeholder],
  ['figures', r => /\bshow\b.*\(\s*[\d.]+\s*,/i.test(r.fix), figures],
  ['hours', r => /\bhours\b/i.test(r.fix) && !/meta/i.test(r.where), hours],
  ['forbid', r => /do not repeat|never show/i.test(r.fix), forbid],
  ['anchors', r => /descriptive anchor/i.test(r.fix), anchors],
  ['headings', r => /H2 per section|outline/i.test(`${r.fix} ${r.where}`), headings],
]

// A fix often assigns places per element: "One H1 for ... Albuquerque; name Rio Rancho and
// Bernalillo in the first H2". The title/H1/H2 checks take the places named in the clause
// that mentions that element, so the H1 is not asked to carry the H2's towns (C7).
const CLAUSE: Record<string, RegExp> = { title: /\btitle\b/i, h1: /\bH1\b/, h2: /\bH2\b/ }

function placesFor(type: string, row: LedgerRow, names: string[], all: string[]): string[] {
  const re = CLAUSE[type]
  if (!re) return all
  const scoped = row.fix.split(';').filter(c => re.test(c)).flatMap(c => names.filter(n => includesWord(c, n)))
  return scoped.length ? [...new Set(scoped)] : all
}

export function rowEvidence(p: PageModel, f: Facts, row: LedgerRow): RowEvidence {
  const names = [f.business.city, ...f.areas.map(a => a.value)]
  const mentioned = names.filter(n => includesWord(`${row.fix} ${row.finding}`, n))
  const all = mentioned.length ? mentioned : [f.business.city]
  const run = (type: string, check: Checker): Verdict => check({ p, f, row, places: placesFor(type, row, names, all) })
  const checks = TYPES.filter(([, applies]) => applies(row)).map(([name, , check]) => [name, run(name, check)] as const)
  const missing = checks.filter(([, r]) => !r.ok).map(([n, r]) => `${n}: ${r.note}`)
  const evidence = checks.filter(([, r]) => r.ok).map(([n, r]) => `${n}: ${r.note}`)
  if (!checks.length) missing.push('no automated evidence rule matches this row, check it by hand')
  return { row, verified: !missing.length, evidence, missing }
}

export function ledgerTable(html: string, f: Facts, ledger: LedgerRow[]): RowEvidence[] {
  const p = readPage(html)
  return ledger.filter(r => r.scope === 'On-page').map(r => rowEvidence(p, f, r))
}

export function ledgerFailures(html: string, f: Facts, ledger: LedgerRow[]): EvalFailure[] {
  return ledgerTable(html, f, ledger).filter(r => !r.verified).map(r => {
    const manual = r.missing.length === 1 && r.missing[0].startsWith('no automated')
    return fail(manual ? 'ledger-unverifiable' : 'ledger-evidence', manual ? 'warn' : 'block', `ledger row ${r.row.id} (${r.row.finding.slice(0, 60)}): ${r.missing.join('; ')}`, { selector: `ledger#${r.row.id}` })
  })
}
