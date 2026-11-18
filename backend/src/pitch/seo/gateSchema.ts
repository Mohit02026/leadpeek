import type { EvalFailure, Facts } from '../types'
import { fail } from '../qa/context'
import type { PageModel } from '../qa/pageModel'
import { canonicalUrl } from './head'
import { digits } from './tags'

// JSON-LD checks: it parses, one node is the business and matches Facts and the visible page,
// nothing is claimed that Facts does not hold, and FAQ schema only mirrors a visible FAQ.

const block = (check: string, msg: string): EvalFailure => fail(check, 'block', msg)
const ALLOWED = new Set(['@context', '@type', '@id', 'name', 'url', 'telephone', 'email', 'address', 'openingHours', 'openingHoursSpecification', 'areaServed', 'sameAs', 'aggregateRating'])
const strip = (u: string): string => u.replace(/\/+$/, '').toLowerCase()

function businessNode(p: PageModel, f: Facts): Record<string, unknown> | undefined {
  return p.jsonld.find(n => n.name === f.business.name.value && n['@type'] !== 'Question')
}

function fields(n: Record<string, unknown>, p: PageModel, f: Facts): EvalFailure[] {
  const out: EvalFailure[] = []
  for (const k of Object.keys(n)) if (!ALLOWED.has(k)) out.push(block('seo-jsonld-claim', `JSON-LD property "${k}" is not backed by Facts`))
  if (typeof n.url !== 'string' || ![canonicalUrl(f), f.business.url].some(u => strip(u) === strip(String(n.url)))) out.push(block('seo-jsonld-url', `JSON-LD url "${String(n.url)}" must be the client URL`))
  const tel = typeof n.telephone === 'string' ? digits(n.telephone).slice(-10) : ''
  if (f.phone && tel !== digits(f.phone.value).slice(-10)) out.push(block('seo-jsonld-phone', 'JSON-LD telephone is missing or differs from the phone in Facts'))
  if (!f.phone && tel) out.push(block('seo-jsonld-phone', 'JSON-LD has a telephone but Facts has no phone'))
  const city = (n.address as { addressLocality?: string } | undefined)?.addressLocality
  if (city && !p.text.toLowerCase().includes(city.toLowerCase())) out.push(block('seo-jsonld-address', `JSON-LD city "${city}" is not in the visible text`))
  const hrefs = new Set(p.links.map(l => l.href))
  for (const s of (Array.isArray(n.sameAs) ? n.sameAs : []) as string[]) if (!hrefs.has(s)) out.push(block('seo-jsonld-sameas', `sameAs ${s} is not linked on the page`))
  if (n.aggregateRating && f.rating?.source !== 'google') out.push(block('seo-jsonld-rating', 'aggregateRating without a Google-sourced rating in Facts'))
  return out
}

function faq(p: PageModel): EvalFailure[] {
  const text = p.text.toLowerCase()
  return p.jsonld.filter(n => n['@type'] === 'Question' && typeof n.name === 'string' && !text.includes(String(n.name).toLowerCase()))
    .map(n => block('seo-jsonld-faq', `FAQ schema question "${String(n.name).slice(0, 50)}" is not visible on the page`))
}

export function schemaFailures(p: PageModel, f: Facts): EvalFailure[] {
  if (!p.jsonldValid) return [block('seo-jsonld-invalid', 'a JSON-LD block does not parse')]
  const n = businessNode(p, f)
  if (!n) return [block('seo-jsonld-missing', 'no JSON-LD node for the business (name must equal Facts)')]
  return [...fields(n, p, f), ...faq(p)]
}
