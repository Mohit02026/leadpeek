import type { Json } from '../../../pitch/fetch/meta'
import type { HomepageFacts } from '../../types'

// Every address the homepage lists. JSON-LD wins; plain text is read only when the page has no structured street address,
// and only for a street pattern followed by a real US state or nothing, so a guessed address never reaches the profile check.

export type Address = NonNullable<HomepageFacts['address']>

export const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)
export const obj = (v: unknown): Json | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : null)

const MAX_ADDRESSES = 5
const STATES = new Set(['AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'DC', 'FL', 'GA', 'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD', 'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ', 'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC', 'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY'])
// A house number, up to three capitalised street words, then the suffix. The number is not part of a larger figure.
const STREET = /(?<![\w.,#$-])(\d{1,6}(?:\s+[A-Z][A-Za-z]*\.?){0,3}\s+(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Drive|Dr|Lane|Ln|Court|Ct|Highway|Hwy|Parkway|Pkwy|Way)\b\.?)/g
// What may follow the street on the same line: ", City, ST 12345" and/or a ZIP. Each part is optional.
const TAIL = /^(?:,?\s*([A-Z][A-Za-z]+(?:\s[A-Z][A-Za-z]+){0,2}),?\s+([A-Z]{2})\b)?(?:,?\s*(\d{5})(?:-\d{4})?\b)?/
const TAIL_CHARS = 60

const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

// Walks every object in the JSON-LD, so nested location, address, department and subOrganization nodes are reached.
function everyObject(values: unknown[]): Json[] {
  return values.flatMap(v => {
    if (Array.isArray(v)) return everyObject(v)
    const o = obj(v)
    return o ? [o, ...everyObject(Object.values(o))] : []
  })
}

function postalOf(a: Json): Address | null {
  const out: Address = { street: str(a.streetAddress), locality: str(a.addressLocality), region: str(a.addressRegion), postal: str(a.postalCode) }
  return Object.values(out).some(v => v !== null) ? out : null
}

// A node's own address: a plain string, or a PostalAddress object. The node itself is read when it is a PostalAddress.
function addressOf(n: Json): Address | null {
  if (typeof n.address === 'string') return str(n.address) ? { street: str(n.address), locality: null, region: null, postal: null } : null
  return postalOf(obj(n.address) ?? n)
}

function dedupe(list: Address[]): Address[] {
  const seen = new Set<string>()
  return list
    .filter(a => {
      const key = `${norm(a.street ?? '')}|${norm(a.postal ?? '')}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .slice(0, MAX_ADDRESSES)
}

export function jsonLdAddresses(nodes: Json[]): Address[] {
  return everyObject(nodes).flatMap(n => {
    const a = addressOf(n)
    return a ? [a] : []
  })
}

// Only confident matches: the street pattern, and a state from the US list when one follows it.
function streetAt(text: string, match: RegExpMatchArray): Address {
  const street = match[1].replace(/\.$/, '').replace(/\s+/g, ' ')
  const start = (match.index ?? 0) + match[0].length
  const tail = TAIL.exec(text.slice(start, start + TAIL_CHARS))
  const state = tail?.[2] ?? null
  const postal = tail?.[3] ?? null
  if (state !== null && !STATES.has(state)) return { street, locality: null, region: null, postal: null }
  return { street, locality: state !== null ? (tail?.[1] ?? null) : null, region: state, postal }
}

export function textAddresses(text: string): Address[] {
  return [...text.matchAll(STREET)].map(m => streetAt(text, m))
}

// The addresses the homepage lists, deduplicated and capped. Empty when nothing was found.
export function homepageAddresses(nodes: Json[], visibleText: string): Address[] {
  const structured = jsonLdAddresses(nodes).filter(a => a.street !== null)
  return dedupe(structured.length ? structured : textAddresses(visibleText))
}
