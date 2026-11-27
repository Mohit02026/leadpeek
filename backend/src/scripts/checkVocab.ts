import fs from 'node:fs'
import path from 'node:path'
import { buildCorpus } from '../report/narrative/corpus'
import type { ReportBody } from '../report/narrative/corpus'
import { fallbackNarrative } from '../report/narrative/fallback'
import { unknownWords } from '../report/narrative/gate'
import { vocabWarnings } from '../report/narrative/validate'
import type { ReportData } from '../report/types'
import { loadGolden, neutralBody } from './checkNarrativeKit'

// Tries the vocabulary gate offline, with no model call and no OpenSEO call.
//   1. The template text written from each report's own data must pass the gate (it is the fallback the gate protects).
//   2. The cases in vocabCases.json (add your own): a sentence, the words the client's data holds, and what the gate must do.
//   3. Anything on the command line is tried as one sentence for a business with no trade words in its data:
//        npx tsx src/scripts/checkVocab.ts --say "We would retile the grout and add balayage" [--data grout,tile]
//   npx tsx src/scripts/checkVocab.ts [report.json ...]
// vocabCases.json: [{ "name": "...", "text": "...", "data": ["words the client's data holds"], "expect": "ok" | "flag", "flag": ["words that must be flagged"] }]

interface Case { name: string; text: string; data?: string[]; expect: 'ok' | 'flag'; flag?: string[] }

let failed = 0
const record = (ok: boolean, name: string, note = ''): void => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${note ? `  (${note})` : ''}`) }
const asBody = (file: string): ReportBody => { const { narrative: _n, ...body } = JSON.parse(fs.readFileSync(file, 'utf8')) as ReportData; return body as ReportBody }

function templateChecks(files: string[]): void {
  const bodies: Array<[string, ReportBody]> = [['Glow data', loadGolden().body], ['Glow with no trade words', neutralBody(loadGolden().body)]]
  for (const f of files) { const b = asBody(f); bodies.push([path.basename(f), b], [`${path.basename(f)} with no trade words`, neutralBody(b)]) }
  for (const [name, body] of bodies) {
    const flagged = vocabWarnings(body, fallbackNarrative(body))
    record(flagged.length === 0, `template text for ${name} passes the gate`, flagged.map(i => `${i.slot}: ${i.reason}`).join(' | '))
  }
}

function caseChecks(file: string): void {
  const cases = JSON.parse(fs.readFileSync(file, 'utf8')) as Case[]
  const corpus = buildCorpus(neutralBody(loadGolden().body))
  for (const c of cases) {
    const extra = new Set((c.data ?? []).flatMap(d => d.toLowerCase().split(/[^a-z']+/).filter(Boolean)))
    const got = unknownWords(c.text, corpus, extra)
    const wanted = (c.flag ?? []).map(w => w.toLowerCase())
    const ok = c.expect === 'ok' ? got.length === 0 : wanted.length ? wanted.every(w => got.includes(w)) : got.length > 0
    record(ok, c.name, c.expect === 'ok' ? `flagged: ${got.join(', ') || 'none'}` : `flagged: ${got.join(', ') || 'none'}; wanted ${wanted.join(', ') || 'any'}`)
  }
}

function say(text: string, data: string): void {
  const extra = new Set(data.toLowerCase().split(/[^a-z']+/).filter(Boolean))
  const got = unknownWords(text, buildCorpus(neutralBody(loadGolden().body)), extra)
  console.log(got.length ? `flagged: ${got.join(', ')}` : 'no word flagged')
}

const args = process.argv.slice(2)
const at = args.indexOf('--say')
if (at >= 0) {
  const d = args.indexOf('--data')
  say(args[at + 1] ?? '', d >= 0 ? args[d + 1] ?? '' : '')
} else {
  templateChecks(args.filter(a => a.endsWith('.json')))
  caseChecks(path.resolve(__dirname, 'vocabCases.json'))
  console.log(failed === 0 ? '\nPASS' : `\nFAIL: ${failed}`)
  process.exit(failed === 0 ? 0 : 1)
}
