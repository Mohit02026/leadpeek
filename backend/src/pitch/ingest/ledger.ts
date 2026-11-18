import type { Facts, LedgerRowSchema } from '../types'
import type { z } from 'zod'
import { schemaType } from '../build/jsonld'

// The on-page SEO gap ledger of the CURRENT site, built by code from its saved HTML: the
// rows the redesign must fix. Same row shape and fix wording as the hand-written ledgers, so
// the QA ledger check can verify each one in the new page. Only On-page rows are made here;
// site-level and off-page rows come from the SEO report's own findings.

type Row = z.infer<typeof LedgerRowSchema>
type Draft = Omit<Row, 'id'>

const strip = (s: string): string => s.replace(/<[^>]*>/g, ' ').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
const all = (re: RegExp, html: string): string[] => [...html.matchAll(re)].map(m => strip(m[1] ?? ''))

function h1Row(f: Facts, html: string, file: string): Draft | null {
  const h1 = all(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi, html)
  const t = f.business.trade.toLowerCase(), c = f.business.city.toLowerCase()
  const names = (s: string): boolean => s.toLowerCase().includes(t) || s.toLowerCase().includes(c)
  const fix = `One H1 naming the ${f.business.trade} and ${f.business.city}`
  if (h1.length !== 1) return { finding: `${h1.length} H1 headings on the home page`, evidence: `${h1.length} <h1> in ${file}${h1.length ? `: ${h1.map(x => `"${x.slice(0, 50)}"`).join(', ')}` : ''}`, scope: 'On-page', fix, where: 'H1, hero' }
  if (h1[0].split(' ').length < 3 || !names(h1[0])) return { finding: `H1 is "${h1[0].slice(0, 60)}", it does not name the ${f.business.trade} and the city`, evidence: `H1 "${h1[0].slice(0, 60)}" (${file})`, scope: 'On-page', fix, where: 'H1, hero' }
  return null
}

function telRow(f: Facts, html: string, file: string): Draft | null {
  if (!f.phone || /href=["']tel:/i.test(html)) return null
  return { finding: 'The phone is shown but there is no tel: link on the home page', evidence: `0 tel: links in ${file}`, scope: 'On-page', fix: 'The phone as a tel: link in header, hero, contact and footer', where: 'Header, hero CTA, contact, footer' }
}

function titleRow(f: Facts, html: string, file: string): Draft | null {
  const title = all(/<title\b[^>]*>([\s\S]*?)<\/title>/gi, html)[0] ?? ''
  const t = f.business.trade.toLowerCase(), c = f.business.city.toLowerCase()
  const hasPhone = /\d{3}[)\s.-]*\d{3}[\s.-]*\d{4}/.test(title)
  if (title.length > 0 && title.length <= 60 && !hasPhone && title.toLowerCase().includes(c) && title.toLowerCase().includes(t.split(' ')[0])) return null
  return { finding: `Title is ${title ? `"${title.slice(0, 70)}" (${title.length} characters) and does not lead with the ${f.business.trade} and the city` : 'missing'}`, evidence: `<title>${title}</title> (${file})`, scope: 'On-page', fix: `Title of 60 characters or fewer: ${f.business.trade} in ${f.business.city}, then the business name`, where: 'title' }
}

function schemaRow(f: Facts, html: string, file: string): Draft | null {
  const blocks = all(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi, html)
  const types = blocks.flatMap(b => [...b.matchAll(/"@type"\s*:\s*"([^"]+)"/g)].map(m => m[1]))
  const local = types.some(x => /Business|Spa|Salon|Clinic|Electrician|Plumber|Chiropractor|Painter|Photographer/.test(x))
  if (local && blocks.length === 1) return null
  const what = blocks.length === 0 ? 'No JSON-LD schema' : !local ? `Schema has no business type (${types.join(', ')})` : `${blocks.length} separate schema blocks (${types.join(', ')})`
  return { finding: what, evidence: `${blocks.length} ld+json block(s) in ${file}`, scope: 'On-page', fix: `One ${schemaType(f.business.trade)} JSON-LD with name, url, telephone and address from Facts only`, where: 'Page head' }
}

function canonicalRow(f: Facts, html: string, file: string): Draft | null {
  const c = /<link[^>]+rel=["']canonical["'][^>]*href=["']([^"']+)["']/i.exec(html)?.[1] ?? null
  const want = f.business.url.replace(/^http:/, 'https:').replace(/\/?$/, '/')
  if (c && c.startsWith('https:')) return null
  return { finding: c ? 'Canonical points to http, not https' : 'No canonical link', evidence: c ? `<link rel="canonical" href="${c}"> (${file})` : `no canonical in ${file}`, scope: 'On-page', fix: `Canonical ${want}`, where: 'Page head' }
}

function headingRow(f: Facts, html: string, file: string): Draft | null {
  if (f.services.length < 2 || all(/<h3\b[^>]*>([\s\S]*?)<\/h3>/gi, html).length > 0) return null
  return { finding: 'No H3 and no heading names a service', evidence: `0 H3 in ${file}`, scope: 'On-page', fix: 'An H2 for services with one H3 per service from Facts', where: 'Services section' }
}

export function buildLedger(f: Facts, homeHtml: string, file = 'the home page'): Row[] {
  const drafts = [h1Row, telRow, titleRow, schemaRow, canonicalRow, headingRow].map(r => r(f, homeHtml, file)).filter((r): r is Draft => r !== null)
  return drafts.map((d, i) => ({ id: i + 1, ...d }))
}
