import fs from 'node:fs'
import path from 'node:path'
import type { OpenSeoResult } from '../../services/openseo'

// What a run keeps on disk so every datum can be traced and a run can resume
// without paying again: calls.json (one record per call) and raw/NNN-<tool>.json
// (the full response of that call). The OpenSEO token never reaches these files:
// the transport adds it to the request header, and projectId is dropped from the
// recorded arguments (it is kept once in run.json).

export interface CallRecord {
  n: number
  tool: string
  args: Record<string, unknown>
  startedAt: string
  endedAt: string
  ok: boolean
  error: string | null
  // Size of the saved response: characters of text plus characters of the structured JSON.
  bytes: number
  file: string
  // A step run on this machine (sitemap crawl), not an OpenSEO call; it never counts against the cap.
  local?: true
  // The answer came from the call cache, stored at this time; nothing was bought and it never counts against the cap.
  cachedAt?: string
}

export interface StoredCall { record: CallRecord; result: OpenSeoResult | null }

interface RawFile { text: string; structured: unknown }

export function stableStringify(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(',')}]`
  if (v !== null && typeof v === 'object') {
    const o = v as Record<string, unknown>
    return `{${Object.keys(o).filter(k => o[k] !== undefined).sort().map(k => `${JSON.stringify(k)}:${stableStringify(o[k])}`).join(',')}}`
  }
  return JSON.stringify(v) ?? 'null'
}

// highlightBrand only asks OpenSEO to mark the brand in an answer; the verdicts are read from the answer text, so the same
// question must find its saved answer whatever name the report carries.
export const callKey = (tool: string, args: Record<string, unknown>): string => {
  if (tool !== 'explore_prompt' || !('highlightBrand' in args)) return `${tool}|${stableStringify(args)}`
  const { highlightBrand: _brand, ...rest } = args
  return `${tool}|${stableStringify(rest)}`
}

export const rawName = (n: number, tool: string): string => `raw/${String(n).padStart(3, '0')}-${tool.replace(/[^a-z0-9_]+/gi, '_')}.json`

export function writeRaw(runDir: string, rec: CallRecord, payload: { text: string; structured: unknown } | null): void {
  fs.mkdirSync(path.join(runDir, 'raw'), { recursive: true })
  const body = { ...rec, text: payload?.text ?? null, structured: payload?.structured ?? null }
  fs.writeFileSync(path.join(runDir, rec.file), JSON.stringify(body, null, 2))
}

export function writeCalls(runDir: string, records: CallRecord[]): void {
  const sorted = [...records].sort((a, b) => a.n - b.n)
  fs.writeFileSync(path.join(runDir, 'calls.json'), JSON.stringify(sorted, null, 2))
}

export function readCalls(runDir: string): CallRecord[] {
  const file = path.join(runDir, 'calls.json')
  return fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, 'utf8')) as CallRecord[]) : []
}

export function loadStored(runDir: string): StoredCall[] {
  return readCalls(runDir).map(record => {
    const file = path.join(runDir, record.file)
    if (!record.ok || !fs.existsSync(file)) return { record, result: null }
    const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as RawFile
    return { record, result: { text: raw.text ?? '', structured: raw.structured ?? undefined } }
  })
}

export interface RunManifest { startedAt: string; runDate: string; projectId: string | null; maxCalls: number }

export function writeManifest(runDir: string, m: RunManifest): void {
  fs.writeFileSync(path.join(runDir, 'run.json'), JSON.stringify(m, null, 2))
}

export function readManifest(runDir: string): RunManifest | null {
  const file = path.join(runDir, 'run.json')
  return fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, 'utf8')) as RunManifest) : null
}
