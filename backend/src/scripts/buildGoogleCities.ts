import { readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import type { GoogleRow } from '../lib/googlePlaces'
import { knownState } from '../lib/usStates'

// Usage: ../node_modules/.bin/ts-node --transpile-only src/scripts/buildGoogleCities.ts <path-to-csv>   (run from backend/)
// Reads the DataForSEO Google SERP locations CSV and writes src/data/googleCities.json: US places grouped by state name.
// Every row is either kept or dropped with a reason; the histogram lists each location_type so an unknown type is visible.

const DROPPED_TYPES = new Set(['Country', 'State', 'County', 'DMA Region', 'Postal Code', 'Congressional District', 'Airport', 'Territory'])
const NEEDED = ['location_code', 'location_name', 'country_iso_code', 'location_type'] as const
// A middle part that says county, parish, borough or census area is a county; any other middle part is a town.
const COUNTY = /\b(County|Parish|Borough|Census Area)$/i
const OUT = join(__dirname, '../data/googleCities.json')

export interface TypeTally { kept: number; dropped: number }
export interface BuildReport {
  rowsRead: number; kept: number; droppedNonUs: number; droppedType: number
  unparsed: string[]; townSegments: number; byType: Record<string, TypeTally>
}
export interface Built { states: Record<string, GoogleRow[]>; report: BuildReport }
export interface Place { name: string; county: string | null; state: string; towns: number }
interface Columns { code: number; name: number; country: number; type: number }

// RFC 4180 style: quoted fields may hold commas, doubled quotes and line breaks. Blank lines are dropped.
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '')
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (quoted) {
      if (c !== '"') field += c
      else if (src[i + 1] === '"') { field += '"'; i++ }
      else quoted = false
    } else if (c === '"') quoted = true
    else if (c === ',') { row.push(field); field = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++
      row.push(field); rows.push(row); row = []; field = ''
    } else field += c
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row) }
  return rows.filter(r => r.some(f => f.trim() !== ''))
}

// Columns are found by header name, so the order and the extra columns of the export do not matter.
function columnsOf(header: string[]): Columns {
  const names = header.map(h => h.trim().toLowerCase())
  const at = (n: string): number => names.indexOf(n)
  const missing = NEEDED.filter(n => at(n) < 0)
  if (missing.length) throw new Error(`the CSV has no ${missing.map(m => `"${m}"`).join(', ')} column; headers found: ${names.join(', ')}`)
  return { code: at('location_code'), name: at('location_name'), country: at('country_iso_code'), type: at('location_type') }
}

// "Warminster Township,Pennsylvania,United States", "Shelby Township,Macomb County,Michigan,United States" and
// "Hempstead,Hempstead,New York,United States": the first part is the place, the second-to-last is the state, the last is the country.
export function parsePlace(full: string): Place | null {
  const parts = full.split(',').map(p => p.trim())
  if (parts.length < 3 || parts[parts.length - 1] !== 'United States' || !parts[0]) return null
  const state = knownState(parts[parts.length - 2])
  if (!state) return null
  const middle = parts.slice(1, -2)
  const county = middle.find(p => COUNTY.test(p)) ?? null
  return { name: parts[0], county, state, towns: middle.filter(p => p !== county).length }
}

function tallyOf(r: BuildReport, type: string): TypeTally {
  if (!r.byType[type]) r.byType[type] = { kept: 0, dropped: 0 }
  return r.byType[type]
}

function addRow(f: string[], col: Columns, out: Built): void {
  const r = out.report
  r.rowsRead++
  const type = (f[col.type] ?? '').trim()
  const tally = tallyOf(r, type)
  const name = (f[col.name] ?? '').trim()
  const codeText = (f[col.code] ?? '').trim()
  if ((f[col.country] ?? '').trim().toUpperCase() !== 'US') { r.droppedNonUs++; tally.dropped++; return }
  if (DROPPED_TYPES.has(type)) { r.droppedType++; tally.dropped++; return }
  const place = parsePlace(name)
  if (!place || !/^\d+$/.test(codeText)) { r.unparsed.push(`${name} (code ${codeText}, type ${type})`); tally.dropped++; return }
  r.townSegments += place.towns
  r.kept++
  tally.kept++
  const list = out.states[place.state] ?? []
  list.push([place.name, place.county, Number(codeText), type])
  out.states[place.state] = list
}

const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)
const byRow = (a: GoogleRow, b: GoogleRow): number => cmp(a[0], b[0]) || cmp(a[1] ?? '', b[1] ?? '') || a[2] - b[2]

// Pure: no files. Throws when a needed column is missing, so the owner sees the headers that were found.
export function buildStates(csv: string): Built {
  const [header, ...lines] = parseCsv(csv)
  if (!header) throw new Error('the CSV has no rows')
  const col = columnsOf(header)
  const out: Built = {
    states: {},
    report: { rowsRead: 0, kept: 0, droppedNonUs: 0, droppedType: 0, unparsed: [], townSegments: 0, byType: {} },
  }
  for (const f of lines) addRow(f, col, out)
  for (const s of Object.keys(out.states)) out.states[s].sort(byRow)
  return out
}

// One state per line, so the file stays readable and diffs show which state changed.
export function bundleText(states: Record<string, GoogleRow[]>, meta: { built: string; source: string; rows: number }): string {
  const lines = [`  "_meta": ${JSON.stringify(meta)}`, ...Object.keys(states).sort(cmp).map(s => `  ${JSON.stringify(s)}: ${JSON.stringify(states[s])}`)]
  return `{\n${lines.join(',\n')}\n}\n`
}

function printReport(r: BuildReport): void {
  console.log(`rows read ${r.rowsRead}: kept ${r.kept}, dropped not-US ${r.droppedNonUs}, dropped by type ${r.droppedType}, unparsed ${r.unparsed.length}`)
  console.log(`town segments ignored: ${r.townSegments}`)
  console.log(`\n${'location_type'.padEnd(26)}${'kept'.padStart(8)}${'dropped'.padStart(9)}`)
  for (const t of Object.keys(r.byType).sort(cmp)) console.log(`${t.padEnd(26)}${String(r.byType[t].kept).padStart(8)}${String(r.byType[t].dropped).padStart(9)}`)
  console.log('\nTypes not on the drop list are kept; check the list if one of them should go.')
  if (r.unparsed.length) console.log(`\nUnparsed rows (not written):\n  ${r.unparsed.join('\n  ')}`)
}

function main(): void {
  const path = process.argv[2]
  if (!path) throw new Error('usage: ts-node --transpile-only src/scripts/buildGoogleCities.ts <path-to-csv>')
  const built = buildStates(readFileSync(path, 'utf8'))
  const meta = { built: new Date().toISOString().slice(0, 10), source: basename(path), rows: built.report.kept }
  writeFileSync(OUT, bundleText(built.states, meta), 'utf8')
  printReport(built.report)
  console.log(`\nWrote ${OUT}`)
}

if (require.main === module) {
  try { main() } catch (e) {
    console.error(e instanceof Error ? e.message : String(e))
    process.exit(1)
  }
}
