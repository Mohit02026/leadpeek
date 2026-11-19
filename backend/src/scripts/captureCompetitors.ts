import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { Measure } from '../pitch/autoRefs/measureTypes'
import { patternOf } from '../pitch/concept/competitors/pattern'
import type { RivalPattern } from '../pitch/concept/competitors/pattern'
import { pickRivals } from '../pitch/concept/competitors/pick'
import { loadTrialInput } from '../pitch/trial/inputs'

// Picks the client's top local rivals from the SEO report's local search results, captures each homepage once
// (one polite page load, a bot wall stops that site and is never bypassed) and writes their measured visual patterns.
//   npx ts-node --transpile-only src/scripts/captureCompetitors.ts <goldenHost> <report run dir> [count]
//   e.g. captureCompetitors.ts numaspa.com ../research/seo-report/runs/numa-spa-2026-11-16 3
// Output: research/pitch-pipeline/competitors/<goldenHost>.json (+ captures under competitors/<goldenHost>/).
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const [host, runDir, countArg] = process.argv.slice(2)
if (!host || !runDir) { out('usage: captureCompetitors.ts <goldenHost> <report run dir> [count]'); process.exit(1) }

const ROOT = path.resolve(__dirname, '../../../research/pitch-pipeline')

function localSerp(dir: string): unknown {
  const raw = path.join(dir, 'raw')
  const file = fs.readdirSync(raw).filter(f => /get_local_serp_results/.test(f)).sort()[0]
  if (!file) throw new Error(`no get_local_serp_results file in ${raw}`)
  return JSON.parse(fs.readFileSync(path.join(raw, file), 'utf8'))
}

function capture(id: string, url: string, dir: string): boolean {
  // Paths hold a space ("lead peek"), so each argument is quoted for the shell.
  const q = (s: string): string => `"${s}"`
  const r = spawnSync(`npx ts-node --transpile-only ${q(path.join(__dirname, 'captureReference.ts'))} ${q(id)} ${q(url)} ${q(dir)}`, { shell: true, encoding: 'utf8', timeout: 120_000 })
  return r.status === 0 && fs.existsSync(path.join(dir, `${id}.measure.json`))
}

function main(): void {
  const { facts } = loadTrialInput(host)
  const rivals = pickRivals(localSerp(path.resolve(runDir)), facts.business.domain, Number(countArg ?? 3))
  const dir = path.join(ROOT, 'competitors', host)
  fs.mkdirSync(dir, { recursive: true })
  const patterns: RivalPattern[] = []
  for (const r of rivals) {
    const id = r.domain.replace(/[^a-z0-9]+/g, '-')
    out(`capturing ${r.domain} (rank ${r.rank})`)
    if (!capture(id, r.url, dir)) { out(`  not captured (load failed or bot wall); skipped`); continue }
    const measure = Measure.parse(JSON.parse(fs.readFileSync(path.join(dir, `${id}.measure.json`), 'utf8')))
    const pngFile = path.join(dir, `${id}.png`)
    const p = patternOf(r, measure, fs.existsSync(pngFile) ? fs.readFileSync(pngFile) : null)
    patterns.push(p)
    out(`  ${p.summary}`)
  }
  fs.writeFileSync(path.join(ROOT, 'competitors', `${host}.json`), JSON.stringify({ capturedAt: new Date().toISOString(), rivals: patterns }, null, 2))
  out(`${patterns.length} competitor pattern(s) written`)
}

main()
