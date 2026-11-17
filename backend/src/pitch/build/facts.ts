import type { Facts, PhotoVerdict } from '../types'
import type { LedgerRow } from './types'

// What the builder may say and link, taken from Facts (and the SEO ledger's
// evidence, which is measured from the client's own pages). Nothing here is
// written by a model.

export const digits = (s: string): string => s.replace(/\D/g, '')

// Phone as the page shows it: the Facts value without a +1 country prefix.
export function phoneDisplay(f: Facts): string | null {
  if (!f.phone) return null
  return f.phone.value.replace(/^\s*\+?1[\s.-]+(?=\(?\d{3})/, '').trim()
}

export function phoneHref(f: Facts): string | null {
  if (!f.phone) return null
  const d = digits(f.phone.value)
  return d.length === 10 ? `tel:+1${d}` : `tel:+${d}`
}

// Street words every address source agrees on (no street number when they differ).
function agreedStreet(chosen: string, rejected: string[]): string {
  const words = chosen.split(/\s+/).filter(w => !/\d/.test(w))
  return words.filter(w => rejected.every(r => r.split(/[\s,]+/).includes(w))).join(' ')
}

export interface AddressView { street: string | null; city?: string; region?: string; postcode?: string; disputed: boolean; display: string }

export function addressView(f: Facts): AddressView | null {
  if (!f.address) return null
  const a = f.address.value
  const conflict = f.conflicts.find(c => c.field === 'address')
  const street = conflict ? agreedStreet(a.line, conflict.rejected.map(r => r.value)) || null : a.line
  const tail = [a.city, [a.region, a.postcode].filter(Boolean).join(' ')].filter(Boolean).join(', ')
  return { street, city: a.city, region: a.region, postcode: a.postcode, disputed: !!conflict, display: [street, tail].filter(Boolean).join(', ') }
}

// Root-relative paths as quoted evidence; "</title>" and "file.html" are not paths.
const URL_IN_TEXT = /https?:\/\/[^\s"'<>)]+|(?<![\w.:/<])\/[a-z0-9][a-z0-9\-_/]*[a-z0-9/](?![\w.>])/gi

function ledgerUrls(ledger: LedgerRow[], base: string): string[] {
  const out: string[] = []
  for (const row of ledger) {
    for (const m of row.evidence.matchAll(URL_IN_TEXT)) {
      try { out.push(new URL(m[0], base).toString()) } catch { /* not a URL */ }
    }
  }
  return out
}

const sameSite = (url: string, base: string): boolean => {
  try { return new URL(url).hostname.replace(/^www\./, '') === new URL(base).hostname.replace(/^www\./, '') } catch { return false }
}

// Every URL the page may link to: the site itself, Facts URLs, service URLs,
// socials, and same-site paths quoted as evidence in the SEO ledger.
export function clientUrls(f: Facts, ledger: LedgerRow[]): string[] {
  const base = f.business.url
  const factUrls = [base, ...f.services.flatMap(s => [s.value.url, s.url]), ...f.areas.map(a => a.url), ...f.reviews.map(r => r.url)]
  const site = [...factUrls, ...ledgerUrls(ledger, base)].filter((u): u is string => !!u && sameSite(u, base))
  const all = [...site, ...f.socials.map(s => s.value)].map(u => u.replace(/#.*$/, ''))
  return [...new Set(all)].sort()
}

export const normaliseUrl = (u: string): string => u.replace(/#.*$/, '').replace(/\/$/, '').toLowerCase()

export interface PhotoRef { url: string; alt: string; width: number | null; height: number | null; focal: string; role: 'hero' | 'supporting' }

const ref = (p: PhotoVerdict, role: PhotoRef['role']): PhotoRef =>
  ({ url: p.url, alt: p.alt, width: p.width, height: p.height, focal: `${p.focal.x} ${p.focal.y}`, role })

export function photos(f: Facts): PhotoRef[] {
  return [...(f.photos.hero ? [ref(f.photos.hero, 'hero')] : []), ...f.photos.supporting.map(p => ref(p, 'supporting'))]
}

// Unverified claims the page must not repeat: the facts half's unknowns and conflicts.
export function doNotSay(f: Facts): string[] {
  return [...f.unknowns, ...f.conflicts.map(c => `${c.field}: ${c.reason}`)]
}
