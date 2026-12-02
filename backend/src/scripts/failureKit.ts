import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { parseRunConfig } from '../report/run/config'
import type { RunConfig } from '../report/run/config'
import { expectedPageCount, renderReport } from '../report/render'
import { buildCorpus } from '../report/narrative/corpus'
import { validateNarrative } from '../report/narrative/validate'
import type { ReportData } from '../report/types'

// Shared by the failure-injection checks (checkFailures.ts, checkFailuresSite.ts): the Glow config, the rules every ended run must satisfy,
// and a one-line result row.

export const out = (s: string): void => { process.stdout.write(`${s}\n`) }
export const tmp = (name: string): string => fs.mkdtempSync(path.join(os.tmpdir(), `lp-fail-${name}-`))

export const GLOW: RunConfig = parseRunConfig({
  company: { name: 'Glow MedSpa', url: 'https://glowmedspa.com' },
  locations: [{ name: 'Glow Medspa Houston', phone: '(713) 783-2000' }, { name: 'Glow Medspa - Colleyville', address: '7153 Colleyville Blvd, Ste 102', city: 'Colleyville', region: 'Texas' }, { profileUrl: 'https://www.google.com/maps?cid=13255917399222464861' }],
  services: ['Laser Hair Removal', 'Microneedling', 'Laser Tattoo Removal', 'Laser Nail Fungus Removal'],
})
export const BAD_TEXT = /\bundefined\b|\bNaN\b|\[object|\bnull\b|\b(?:of|in|for)\s+(?:,|\.|$)|invalid_type|"path"|ZodError|"received"/i
export const instant = async (): Promise<void> => undefined

export function strings(v: unknown, path: string, acc: Array<[string, string]>): void {
  if (typeof v === 'string') acc.push([path, v])
  else if (Array.isArray(v)) v.forEach((x, i) => strings(x, `${path}[${i}]`, acc))
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) strings(x, path ? `${path}.${k}` : k, acc)
}

export const SECTIONS = ['standing', 'grids', 'aiCheck', 'otherNames', 'profiles', 'backlinks', 'volumes', 'website'] as const

export function dataProblems(d: ReportData): string[] {
  const found: string[] = []
  for (const k of SECTIONS) {
    const s = d[k] as { status: string; reason?: string }
    if (s.status !== 'ok' && !(typeof s.reason === 'string' && s.reason.trim().length > 12)) found.push(`${k} is ${s.status} with no usable reason`)
  }
  const all: Array<[string, string]> = []
  strings(d.narrative, 'narrative', all)
  strings(d.meta.caveats, 'caveats', all)
  for (const [p, t] of all) if (BAD_TEXT.test(t)) found.push(`${p} reads "${t.slice(0, 80)}"`)
  const body = d as unknown as Parameters<typeof buildCorpus>[0]
  const issues = validateNarrative(body, d.narrative)
  for (const i of issues.slice(0, 4)) found.push(`template wording fails the validator at ${i.slot}: ${i.reason.slice(0, 120)}`)
  return found
}

export function renderProblems(d: ReportData): string[] {
  try {
    const r = renderReport(d)
    const found: string[] = []
    if (r.pages.length !== expectedPageCount(d)) found.push(`rendered ${r.pages.length} pages, not ${expectedPageCount(d)}`)
    const text = r.html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ')
    const m = text.match(/\bundefined\b|\bNaN\b|\[object [A-Za-z]+\]|\bnull\b/)
    if (m) found.push(`the page text holds "${m[0]}" near "${text.slice(Math.max(0, (m.index ?? 0) - 40), (m.index ?? 0) + 40).replace(/\s+/g, ' ')}"`)
    return found
  } catch (e) {
    return [`render threw: ${e instanceof Error ? e.message : String(e)}`]
  }
}

export interface Row { name: string; problems: string[]; status: string; ms: number }
