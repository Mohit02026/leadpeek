import fs from 'node:fs'
import path from 'node:path'
import { HandoffPending } from '../ai/pitchJson'
import { judgePage } from '../pitch/judge'
import { LocalRenderer } from '../pitch/qa/localRenderer'
import { captureId } from '../pitch/concept/load'
import { loadTrialInput } from '../pitch/trial/inputs'

// Judges a built page against the client's own homepage screenshot (brand capture). Opus vision, both A/B orders.
//   npx ts-node --transpile-only src/scripts/judgePage.ts <goldenHost> <page.html> [out.json]
//   e.g. judgePage.ts numaspa.com ../research/pitch-pipeline/trial2/numaspa.com.ai.html
// Needs ANTHROPIC_API_KEY with PITCH_AI_MODE=live; set PITCH_MAX_USD.
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const [host, file, outFile] = process.argv.slice(2)
if (!host || !file) { out('usage: judgePage.ts <goldenHost> <page.html> [out.json]'); process.exit(1) }

async function main(): Promise<void> {
  const root = path.resolve(__dirname, '../../../research/pitch-pipeline')
  const { facts } = loadTrialInput(host)
  const theirs = fs.readFileSync(path.join(root, 'brand', `${captureId(host)}.png`))
  const renderer = new LocalRenderer()
  try {
    const r = await judgePage(fs.readFileSync(path.resolve(file), 'utf8'), renderer, theirs, { business: facts.business.name.value, trade: facts.business.trade }, {}, process.env.PITCH_JUDGE_GATE === '1')
    if (outFile) fs.writeFileSync(path.resolve(outFile), JSON.stringify(r, null, 2))
    out(`checklist ${r.passed}/${r.total}; pairwise ${r.pairwise.map(p => `${p.order}: ${p.winner}`).join(', ')} => ${r.winner}; beats the original: ${r.beats}`)
    for (const f of r.failed) out(`  fail ${f.id}: ${f.why}`)
    for (const p of r.pairwise) out(`  ${p.order}: ${p.reasons.join(' | ')}`)
    for (const f of r.fixes) out(`  fix [${f.region}] ${f.change}`)
  } finally { renderer.close() }
}

main().catch(e => {
  if (e instanceof HandoffPending) { out('an AI answer is pending (set PITCH_AI_MODE=live and ANTHROPIC_API_KEY)'); process.exit(2) }
  out(`failed: ${e instanceof Error ? e.stack ?? e.message : String(e)}`)
  process.exit(1)
})
