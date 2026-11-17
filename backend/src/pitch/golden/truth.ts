import type { Truth } from './types'

// expected.json is written by hand and its truth block has no fixed schema, so
// this reads it tolerantly: a field may be a string, a list of strings, a list
// of objects, a count or null. Anything unreadable counts as "not on the site".

type Raw = Record<string, unknown>
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)
const pick = (r: Raw, ...keys: string[]): unknown => keys.map(k => r[k]).find(v => v !== undefined && v !== null)

function textOf(v: unknown, keys: string[]): string | null {
  if (typeof v === 'string') return v.trim() || null
  if (isObj(v)) {
    const hit = keys.map(k => v[k]).find(x => typeof x === 'string' && x.trim())
    return typeof hit === 'string' ? hit.trim() : null
  }
  return null
}

// An address may be one string or { line, city, region, postcode }.
function addressOf(v: unknown): string | null {
  if (!isObj(v)) return textOf(v, ['value', 'full'])
  const nested = isObj(v.value) ? v.value : v
  const joined = ['line', 'city', 'region', 'postcode'].map(k => nested[k]).filter((x): x is string => typeof x === 'string' && !!x).join(', ')
  return joined || textOf(v, ['value', 'full'])
}

function listOf(v: unknown, keys: string[] = ['name', 'value', 'text']): string[] {
  if (v === undefined || v === null || v === false) return []
  const items = Array.isArray(v) ? v : [v]
  return items.map(i => textOf(i, keys)).filter((s): s is string => !!s)
}

function reviewsOf(v: unknown): { list: Truth['reviews']; count: number } {
  if (typeof v === 'number') return { list: [], count: v }
  const items = Array.isArray(v) ? v : []
  const list = items.map(i => ({ author: textOf(isObj(i) ? i.author : i, ['name']) ?? '', text: isObj(i) ? textOf(i.text, []) ?? '' : '' }))
  const nested = isObj(v) && Array.isArray(v.items) ? reviewsOf(v.items).list : []
  const all = list.length ? list : nested
  return { list: all.filter(r => r.author || r.text), count: isObj(v) && typeof v.count === 'number' ? v.count : all.length }
}

function photosOf(v: unknown): { urls: string[] | null; has: boolean } {
  if (typeof v === 'boolean') return { urls: null, has: v }
  if (typeof v === 'number') return { urls: null, has: v > 0 }
  const urls = listOf(isObj(v) && Array.isArray(v.own) ? v.own : v, ['url', 'src', 'value'])
  if (urls.length) return { urls, has: true }
  return { urls: null, has: isObj(v) && (v.exists === true || v.own === true) }
}

export function readTruth(raw: Raw): Truth {
  const reviews = reviewsOf(pick(raw, 'reviews'))
  const photos = photosOf(pick(raw, 'photos', 'ownPhotos'))
  return {
    name: textOf(pick(raw, 'name'), ['value']),
    phones: listOf(pick(raw, 'phones', 'phone'), ['value', 'number']),
    address: addressOf(pick(raw, 'address')),
    hours: listOf(pick(raw, 'hours'), ['value', 'text']),
    services: listOf(pick(raw, 'services')),
    reviews: reviews.list,
    reviewCount: reviews.count,
    areas: listOf(pick(raw, 'areas', 'cities')),
    photos: photos.urls,
    hasPhotos: photos.has,
  }
}
