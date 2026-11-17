import { readFileSync } from 'fs'
import { join, resolve } from 'path'
import { ReportData } from '../report/types'
import { crossChecks } from '../report/checks'
import { writeArtifacts } from '../report/render/artifacts'
import { longNames, unavailableSections } from './variantBuilders'
import { singleLocation } from './variantSingle'
import { crawlStopped, noProfileRender, standingAndAiDown, textChecks, thankYouOnly } from './variantBugs'

// Usage: npx ts-node --transpile-only src/scripts/renderVariants.ts [data.json] [outDir]
// Builds three degraded inputs from the Glow golden (single location, grids + AI check +
// website unavailable, very long names), validates each, renders it to <outDir>/<name>/
// and prints the PDF page count and any overflow. Exit 1 on a schema or check failure,
// a page count other than 13 or an overflow.

const DEFAULT_IN = '../research/seo-report/golden/glow/expected.json'
const DEFAULT_OUT = '../research/seo-report/golden/glow/out/degraded'
const out = (s: string): void => { process.stdout.write(`${s}\n`) }

function loadBase(file: string): ReportData {
  const { _notes: _dropped, ...rest } = JSON.parse(readFileSync(resolve(file), 'utf8')) as Record<string, unknown>
  return ReportData.parse(rest)
}

async function runOne(name: string, data: ReportData, outDir: string): Promise<boolean> {
  const parsed = ReportData.safeParse(data)
  if (!parsed.success) { parsed.error.issues.forEach(i => out(`schema ${name} ${i.path.join('.')}: ${i.message}`)); return false }
  const issues = crossChecks(parsed.data)
  issues.forEach(i => out(`check  ${name}: ${i}`))
  const r = await writeArtifacts(parsed.data, join(resolve(outDir), name))
  out(`${name}: html pages ${r.htmlPages}, pdf pages ${r.pdfPages}, ${Math.round(r.pdfBytes / 1024)} KB, overflow ${r.issues.length}`)
  r.issues.forEach(i => out(`  OVERFLOW p${i.page} ${i.kind}: ${i.detail}`))
  return issues.length === 0 && r.pdfPages === 13 && r.htmlPages === 13 && r.issues.length === 0
}

async function main(): Promise<number> {
  const base = loadBase(process.argv[2] ?? DEFAULT_IN)
  const outDir = process.argv[3] ?? DEFAULT_OUT
  const cases: Array<[string, ReportData]> = [
    ['single-location', singleLocation(base)],
    ['unavailable', unavailableSections(base)],
    ['long-names', longNames(base)],
    ['no-profile', noProfileRender(base)],
    ['thank-you-only', thankYouOnly(base)],
    ['crawl-stopped', crawlStopped(base)],
    ['standing-ai-down', standingAndAiDown(base)],
  ]
  const results: boolean[] = []
  for (const [name, data] of cases) results.push(await runOne(name, data, outDir))
  const texts = textChecks(base)
  texts.forEach(([what, ok]) => out(`${ok ? 'ok  ' : 'FAIL'} ${what}`))
  return results.every(Boolean) && texts.every(([, ok]) => ok) ? 0 : 1
}

main().then(code => process.exit(code)).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.stack : String(e)}`); process.exit(1) })
