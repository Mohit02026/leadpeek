import type { DesignBrief, Facts } from '../types'
import type { El } from '../kit/htmlReader'
import { allElements, parseHtml } from '../kit/htmlReader'
import { addressView, digits } from './facts'
import { rootTag } from './fragment'
import { PAGE_LEVEL } from './snippets'
import type { LedgerRow } from './types'

// Section-map adherence of a built page (anti-ai-qa Part C, structural): every
// row present with its id and kind, in the brief's order, its interaction on
// the page, and every On-page ledger row carried with a piece of evidence.

export interface Adherence { problems: string[]; ledger: Array<{ id: number; ok: boolean; evidence: string }> }

const text = (el: El): string => [el.text, ...el.children.map(text)].join(' ').replace(/\s+/g, ' ')

function rowProblems(brief: DesignBrief, els: El[]): string[] {
  const out: string[] = []
  for (const row of brief.sections) {
    const el = els.find(e => e.attrs.id === row.id)
    if (!el) { out.push(`row ${row.id} (${row.kind}) missing`); continue }
    if (el.tag !== rootTag(row)) out.push(`row ${row.id} is <${el.tag}>, expected <${rootTag(row)}>`)
    if (el.attrs['data-section'] !== row.kind) out.push(`row ${row.id} data-section="${el.attrs['data-section'] ?? ''}", expected ${row.kind}`)
    const ix = row.interaction
    const scope = ix && PAGE_LEVEL.has(ix) ? els : [el, ...allElements(el)]
    if (ix && !scope.some(e => e.attrs['data-ix'] === ix)) out.push(`row ${row.id} interaction ${ix} missing`)
  }
  const seen = els.filter(e => brief.sections.some(s => s.id === e.attrs.id) && e.attrs['data-section']).map(e => e.attrs.id)
  const want = brief.sections.map(s => s.id).filter(id => seen.includes(id))
  if (seen.join('>') !== want.join('>')) out.push(`order ${seen.join(' > ')} differs from the brief ${want.join(' > ')}`)
  return out
}

type Probe = (html: string, els: El[], f: Facts) => string | null

const PROBES: Array<[RegExp, Probe]> = [
  [/\btitle\b/i, h => { const t = /<title>([^<]*)<\/title>/.exec(h)?.[1] ?? ''; return t && t.length <= 60 ? `title ${t.length} chars` : null }],
  [/meta description/i, h => { const m = (/<meta name="description" content="([^"]*)"/.exec(h)?.[1] ?? '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>'); return m && m.length <= 155 ? `meta ${m.length} chars` : null }],
  [/\bH1\b/, (_h, els) => (els.filter(e => e.tag === 'h1').length === 1 ? 'one h1' : null)],
  [/json-ld|schema|page head/i, h => { try { const s = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(h); return s ? `JSON-LD @type ${(JSON.parse(s[1]) as { '@type'?: string })['@type']}` : null } catch { return null } }],
  [/\bphone|tel:|fax/i, (_h, els, f) => { const tels = els.filter(e => /^tel:/i.test(e.attrs.href ?? '')); const want = digits(f.phone?.value ?? '').slice(-10); return tels.length && tels.every(t => digits(t.attrs.href).slice(-10) === want) ? `${tels.length} tel: links, all ${want}` : null }],
  [/\balt\b/i, (_h, els) => { const imgs = els.filter(e => e.tag === 'img' && !/^data:/.test(e.attrs.src ?? '')); return imgs.every(i => i.attrs.alt !== undefined && i.attrs.width && i.attrs.height) ? `${imgs.length} photos with alt/width/height` : null }],
  [/anchor|link/i, (_h, els, f) => { const host = new URL(f.business.url).hostname; const deep = els.filter(e => e.tag === 'a' && (e.attrs.href ?? '').includes(host) && !/^(learn more|book now|click here|read more)$/i.test(text(e).trim())); return deep.length ? `${deep.length} descriptive client links` : null }],
  [/address/i, (h, _els, f) => { const a = addressView(f); if (!a) return 'no address'; const body = h.replace(/<script[\s\S]*?<\/script>/g, ''); const nums = (f.conflicts.find(c => c.field === 'address')?.rejected ?? []).map(r => /^\d+/.exec(r.value)?.[0]).filter(Boolean); return a.disputed && nums.some(n => body.includes(`${n} `)) ? null : `address "${a.display}"` }],
  [/24\/7|licen|years|best/i, h => (/24\/7|licensed|bonded|insured|\bbest\b/i.test(h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '')) ? null : 'no banned claims')],
]

function ledgerCheck(html: string, els: El[], f: Facts, brief: DesignBrief, ledger: LedgerRow[]): Adherence['ledger'] {
  return ledger.filter(l => l.scope === 'On-page').map(l => {
    const carriers = brief.sections.filter(s => s.ledgerRows.includes(l.id) && els.some(e => e.attrs.id === s.id)).map(s => s.id)
    const probes = PROBES.filter(([re]) => re.test(`${l.where} ${l.fix}`)).map(([, p]) => p(html, els, f))
    const ok = carriers.length > 0 && probes.every(p => p !== null)
    return { id: l.id, ok, evidence: `carried by ${carriers.join(', ') || 'nothing'}; ${probes.map(p => p ?? 'FAILED probe').join('; ') || 'no probe'}` }
  })
}

export function adherence(html: string, brief: DesignBrief, facts: Facts, ledger: LedgerRow[]): Adherence {
  const els = allElements(parseHtml(html))
  const problems = rowProblems(brief, els)
  const rows = ledgerCheck(html, els, facts, brief, ledger)
  return { problems: [...problems, ...rows.filter(r => !r.ok).map(r => `ledger row ${r.id}: ${r.evidence}`)], ledger: rows }
}
