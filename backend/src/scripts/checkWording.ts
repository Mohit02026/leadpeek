import fs from 'node:fs'
import { fallbackNarrative } from '../report/narrative/fallback'
import type { ReportBody } from '../report/narrative/corpus'
import { renderReport } from '../report/render'
import type { ReportData } from '../report/types'

// Finds wording that does not fit the data, in the report's fixed template text. For each report file it writes the fallback narrative,
// then sets every number in the measured data to 1 in turn and writes it again: a sentence that now reads "1 treatments" or "of the 1
// city searches" is printed with the field that caused it. Also lists the plan (steps, titles, intro) so a step can be read against the
// findings it cites.
//   npx tsx src/scripts/checkWording.ts <report.json> [more.json ...]
type Json = null | boolean | number | string | Json[] | { [k: string]: Json }

const SKIP = new Set(['narrative', 'findings', 'plan', 'summary', 'meta', 'measurements', 'caveats'])
const OK_S = /^(address|business|process|us|is|as|has|this|was|plus|status|class|across|less|express|focus|loss|miss|pass|press|access|success|guess|cross)$/i

const BAD: Array<[string, RegExp]> = [
  ['1 + plural noun', /\b1 (?!of\b)([A-Za-z-]+s)\b/g],
  ['of the 1 + plural', /\bof the 1 [A-Za-z -]+?s\b/g],
  ['1 of 1 + plural', /\b1 of 1 [A-Za-z-]+s\b/g],
  ['broken text', /undefined|NaN|\bnull\b|\[object|\(s\)|\s,|,,|\.\.(?!\.)/g],
]

function leaves(v: Json, path: string, out: string[]): void {
  if (typeof v === 'string') out.push(`${path}\t${v}`)
  else if (Array.isArray(v)) v.forEach((x, i) => leaves(x, `${path}[${i}]`, out))
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) leaves(x, path ? `${path}.${k}` : k, out)
}

function hits(body: ReportBody): Set<string> {
  const lines: string[] = []
  const narrative = fallbackNarrative(body)
  leaves(narrative as unknown as Json, '', lines)
  // The rendered pages carry wording of their own (cards, tables, notes) around the narrative text.
  try {
    renderReport({ ...body, narrative } as unknown as ReportData).pages.forEach((html, i) => {
      lines.push(`page ${i + 1}\t${html.replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ')}`)
    })
  } catch { /* an impossible combination of counts can fail to render; the narrative text above is still checked */ }
  const found = new Set<string>()
  for (const line of lines) {
    const [path, text] = line.split('\t')
    for (const [name, re] of BAD) {
      for (const m of text.matchAll(re)) {
        if (name === '1 + plural noun' && OK_S.test(m[1])) continue
        found.add(`${path}: [${name}] …${text.slice(Math.max(0, (m.index ?? 0) - 25), (m.index ?? 0) + m[0].length + 25)}…`)
      }
    }
  }
  return found
}

function numberPaths(v: Json, path: string[], out: string[][]): void {
  if (typeof v === 'number') { if (v > 1 && Number.isInteger(v)) out.push(path) }
  else if (Array.isArray(v)) v.forEach((x, i) => numberPaths(x, [...path, String(i)], out))
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (path.length || !SKIP.has(k)) numberPaths(x, [...path, k], out)
}

function setAt(root: Json, path: string[], value: number): void {
  let cur = root as Record<string, Json>
  for (const p of path.slice(0, -1)) cur = cur[p] as Record<string, Json>
  cur[path[path.length - 1]] = value
}

function check(file: string): number {
  const full = JSON.parse(fs.readFileSync(file, 'utf8')) as ReportData
  const { narrative: _n, ...body } = full
  const base = hits(body as ReportBody)
  console.log(`\n== ${file}: ${base.size} issue(s) in the data as it is`)
  base.forEach(h => console.log(`  ${h}`))
  const paths: string[][] = []
  numberPaths(body as unknown as Json, [], paths)
  const seen = new Map<string, string>()
  for (const p of paths) {
    const copy = structuredClone(body) as unknown as Json
    setAt(copy, p, 1)
    let now: Set<string>
    try { now = hits(copy as unknown as ReportBody) } catch { continue }
    for (const h of now) if (!base.has(h) && !seen.has(h)) seen.set(h, p.join('.'))
  }
  console.log(`-- ${seen.size} more issue(s) when a count is 1 (${paths.length} counts tried)`)
  for (const [h, p] of seen) console.log(`  ${h}\n      caused by ${p}`)
  return base.size + seen.size
}

function plan(file: string): void {
  const r = JSON.parse(fs.readFileSync(file, 'utf8')) as ReportData
  const n = fallbackNarrative(r as ReportBody).plan
  console.log(`\n== plan of ${file}\n  intro: ${n.intro}\n  protect: ${n.protect}`)
  r.plan.steps.forEach((s, i) => {
    const kinds = s.cites.map(id => r.findings.find(f => f.id === id)?.kind).join(', ')
    console.log(`  ${s.when} | ${n.steps[i]?.title} | ${n.steps[i]?.detail}\n      cites: ${kinds}`)
  })
}

const files = process.argv.slice(2)
if (!files.length) { console.log('usage: checkWording.ts <report.json> [more.json ...]'); process.exit(1) }
const total = files.reduce((n, f) => n + check(f), 0)
console.log(`\n${total === 0 ? 'PASS' : `FAIL: ${total} wording issue(s)`}`)
if (process.env.PLAN) files.forEach(plan)
process.exit(total === 0 ? 0 : 1)
