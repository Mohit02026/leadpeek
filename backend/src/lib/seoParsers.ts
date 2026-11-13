// OpenSEO tools answer in plain text tables. These turn that text into data;
// each returns null/empty when the shape isn't what we expect, so a format
// change degrades one section instead of breaking the whole report.

export interface Location { name: string; code: number }

export interface SerpRow {
  type: string
  organicRank: number | null
  domain: string
  title: string
}

export interface SerpResult { keyword: string; rows: SerpRow[] }

export interface Profile {
  title: string
  categories: string[]
  rating: number | null
  reviews: number | null
  breakdown: Record<number, number>
  address: string
  phone: string
  website: string
  claimed: boolean
}

export interface BacklinkStats {
  backlinks: number
  referringDomains: number
  rank: number | null
  topDomains: Array<{ domain: string; backlinks: number }>
}

const dash = (v: string | undefined) => (!v || v === '—' ? null : v)

export function parseLocation(text: string): Location | null {
  const m = /^(.+?)\s+\([A-Za-z ]+,\s*(\d+)\)/m.exec(text)
  return m ? { name: m[1].trim(), code: Number(m[2]) } : null
}

export function parseSerp(text: string): SerpResult[] {
  const results: SerpResult[] = []
  let current: SerpResult | null = null
  for (const line of text.split('\n')) {
    const head = /^"(.+)" \(\d+ results?\):/.exec(line)
    if (head) {
      current = { keyword: head[1], rows: [] }
      results.push(current)
    } else if (current && /^\d+ \| /.test(line)) {
      const c = line.split(' | ')
      const organic = dash(c[2])
      current.rows.push({ type: c[1], organicRank: organic ? Number(organic) : null, domain: dash(c[3]) ?? '', title: c[4] ?? '' })
    }
  }
  return results
}

export interface RankedKeyword { keyword: string; rank: number; volume: number }

// Rows look like: keyword | rank | volume | KD | intent | CPC | traffic | url
export function parseRanked(text: string): RankedKeyword[] {
  const out: RankedKeyword[] = []
  for (const line of text.split('\n')) {
    const c = line.split(' | ')
    if (c.length >= 7 && /^\d+$/.test(c[1]?.trim() ?? '') && /^\d+$/.test(c[2]?.trim() ?? '')) {
      out.push({ keyword: c[0].trim(), rank: Number(c[1]), volume: Number(c[2]) })
    }
  }
  return out
}

export function parseVolumes(text: string): Record<string, number> {
  const out: Record<string, number> = {}
  for (const line of text.split('\n')) {
    const c = line.split(' | ')
    if (c.length >= 4 && /^\d+$/.test(c[1]?.trim() ?? '')) out[c[0].trim().toLowerCase()] = Number(c[1])
  }
  return out
}

function field(text: string, label: string): string {
  return new RegExp(`^- ${label}:\\s*(.+)$`, 'mi').exec(text)?.[1].trim() ?? ''
}

export function parseBacklinks(text: string): BacklinkStats | null {
  const backlinks = Number(field(text, 'backlinks').replace(/,/g, ''))
  if (!Number.isFinite(backlinks) || !field(text, 'backlinks')) return null
  const rank = Number(field(text, 'rank'))
  const rows = text.split('\n').filter(l => /^[a-z0-9.-]+\.[a-z]{2,} \| \d+ \| /i.test(l))
  return {
    backlinks,
    referringDomains: Number(field(text, 'referring domains').replace(/,/g, '')) || 0,
    rank: field(text, 'rank') ? rank : null,
    // Spam score is the 5th column; low-spam domains only so the list is presentable.
    topDomains: rows
      .map(l => l.split(' | '))
      .filter(c => Number(c[4]) < 20)
      .slice(0, 5)
      .map(c => ({ domain: c[0], backlinks: Number(c[1]) })),
  }
}

export function parseProfile(text: string): Profile | null {
  const title = field(text, 'title')
  if (!title) return null
  const rating = /([\d.]+) from ([\d,]+) reviews?/.exec(field(text, 'rating'))
  const breakdown: Record<number, number> = {}
  for (const m of field(text, 'rating breakdown').matchAll(/(\d)★ (\d+)/g)) breakdown[Number(m[1])] = Number(m[2])
  const category = field(text, 'category')
  const extra = /\(\+ (.+)\)/.exec(category)?.[1].split(', ') ?? []
  return {
    title,
    categories: [category.replace(/\s*\(\+.*\)/, ''), ...extra].filter(Boolean),
    rating: rating ? Number(rating[1]) : null,
    reviews: rating ? Number(rating[2].replace(/,/g, '')) : null,
    breakdown,
    address: field(text, 'address'),
    phone: field(text, 'phone'),
    website: field(text, 'website'),
    claimed: /^yes/i.test(field(text, 'claimed')),
  }
}
