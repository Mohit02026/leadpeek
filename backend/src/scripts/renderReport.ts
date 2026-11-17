import { readFileSync } from 'fs'
import { resolve } from 'path'
import { ReportData } from '../report/types'
import { crossChecks } from '../report/checks'
import { writeArtifacts } from '../report/render/artifacts'

// Usage: npx ts-node --transpile-only src/scripts/renderReport.ts <data.json> <outDir>
// Validates the file against ReportData, renders it, and writes report.html,
// report.pdf and p1.png..p13.png into outDir. Prints the PDF page count and any
// content that leaves its page. A top-level "_notes" key is dropped first.
// Exit 1 on a schema failure, a page count other than 13 or an overflow.

const out = (s: string): void => { process.stdout.write(`${s}\n`) }

function load(file: string): unknown {
  const raw: unknown = JSON.parse(readFileSync(resolve(file), 'utf8'))
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('the file must hold one JSON object')
  const { _notes: _dropped, ...rest } = raw as Record<string, unknown>
  return rest
}

async function main(): Promise<number> {
  const [file, dir] = process.argv.slice(2)
  if (!file || !dir) { out('usage: renderReport.ts <data.json> <outDir>'); return 1 }
  const parsed = ReportData.safeParse(load(file))
  if (!parsed.success) {
    parsed.error.issues.forEach(i => out(`schema  ${i.path.join('.') || '(root)'}: ${i.message}`))
    return 1
  }
  crossChecks(parsed.data).forEach(i => out(`WARN check ${i}`))
  const r = await writeArtifacts(parsed.data, resolve(dir))
  out(`wrote ${r.dir}: html pages ${r.htmlPages}, pdf pages ${r.pdfPages}, pdf ${Math.round(r.pdfBytes / 1024)} KB`)
  r.issues.forEach(i => out(`OVERFLOW p${i.page} ${i.kind}: ${i.detail}`))
  return r.pdfPages === 13 && r.htmlPages === 13 && r.issues.length === 0 ? 0 : 1
}

main().then(code => process.exit(code)).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.stack : String(e)}`); process.exit(1) })
