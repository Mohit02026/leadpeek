import fs from 'node:fs'
import path from 'node:path'
import type { ReportBody } from '../report/narrative/corpus'
import { fallbackNarrative } from '../report/narrative/fallback'
import { ReportData } from '../report/types'

// Makes a report for a business of another trade from a stored one, with no OpenSEO call: every string in the measured data has its
// business words swapped using a word map you supply, the numbers and shape stay as they are, and the narrative is the template text for
// the new data. The model then writes from data that no longer holds the original trade's words, which is what the vocabulary checks need.
//   npx tsx src/scripts/makeTradeVariant.ts <report.json> <wordmap.json> <out.json>
// wordmap.json: { "med spa": "plumbing company", "botox": "drain cleaning", ... }  (case is kept; longer phrases are swapped first)
const KEY_LIKE = /^[a-z0-9{}]+(?:-[a-z0-9{}]+)+$/
const esc = (s: string): string => s.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&')

function swapper(map: Record<string, string>): (s: string) => string {
  const keys = Object.keys(map).sort((a, b) => b.length - a.length)
  const re = new RegExp(`\\b(${keys.map(esc).join('|')})\\b`, 'gi')
  return s => s.replace(re, m => {
    const to = map[keys.find(k => k.toLowerCase() === m.toLowerCase()) ?? ''] ?? m
    if (m === m.toUpperCase() && m.length > 1) return to.toUpperCase()
    return m[0] === m[0].toUpperCase() ? to[0].toUpperCase() + to.slice(1) : to
  })
}

function walk(v: unknown, swap: (s: string) => string): unknown {
  if (typeof v === 'string') return KEY_LIKE.test(v) ? v : swap(v)
  if (Array.isArray(v)) return v.map(x => walk(x, swap))
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, swap)]))
  return v
}

function main(): void {
  const [file, mapFile, outFile] = process.argv.slice(2)
  if (!file || !mapFile || !outFile) { console.log('usage: makeTradeVariant.ts <report.json> <wordmap.json> <out.json>'); process.exit(1) }
  const raw = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8')) as Record<string, unknown>
  delete raw._notes
  const map = JSON.parse(fs.readFileSync(path.resolve(mapFile), 'utf8')) as Record<string, string>
  const { narrative: _n, ...body } = raw
  const swapped = walk(body, swapper(map)) as ReportBody
  const out = ReportData.safeParse({ ...swapped, narrative: fallbackNarrative(swapped) })
  if (!out.success) { out.error.issues.slice(0, 8).forEach(i => console.log(`schema  ${i.path.join('.') || '(root)'}: ${i.message}`)); process.exit(1) }
  fs.writeFileSync(path.resolve(outFile), JSON.stringify(out.data, null, 1))
  console.log(`wrote ${outFile}`)
}
main()
