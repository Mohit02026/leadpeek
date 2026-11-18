import fs from 'node:fs'
import path from 'node:path'
import { HandoffPending } from '../ai/pitchJson'
import { cleanHtml } from '../pitch/fetchSite'
import { GOLDEN } from '../pitch/floor/goldenFacts'
import { loadTrialInput } from '../pitch/trial/inputs'
import { extractHighlights, validateHighlights } from '../pitch/highlights'

// Reads an ingested client's saved pages (no new site fetch), asks one Sonnet call for the highlights
// (brand name, founded year, credentials, team, offers, differentiators), validates every item against the
// page text and writes golden/<host>/highlights.json (loadTrialInput and loadGolden attach it to the Facts as "highlights").
//   npx ts-node --transpile-only src/scripts/addHighlights.ts <goldenHost>      e.g. numaspa.com
// Needs ANTHROPIC_API_KEY with PITCH_AI_MODE=live (a cached answer is replayed otherwise).
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const host = process.argv[2]
if (!host) { out('usage: addHighlights.ts <goldenHost>'); process.exit(1) }

async function main(): Promise<void> {
  const dir = path.join(GOLDEN, host)
  const { facts } = loadTrialInput(host)
  const pagesDir = path.join(dir, 'pages')
  const index = JSON.parse(fs.readFileSync(path.join(pagesDir, 'index.json'), 'utf8')) as Array<{ url: string; file: string; status: number }>
  const pages = index.map(e => cleanHtml(fs.readFileSync(path.join(pagesDir, e.file), 'utf8'), e.url, e.status))
  const ctx = { name: facts.business.name.value, trade: facts.business.trade, city: facts.business.city }
  const raw = await extractHighlights(pages, ctx)
  const { highlights, trail } = validateHighlights(raw, pages, { business: ctx.name })
  fs.writeFileSync(path.join(dir, 'highlights.json'), JSON.stringify(highlights, null, 2))
  fs.writeFileSync(path.join(dir, 'highlights-trail.json'), JSON.stringify({ raw, trail }, null, 2))
  out(`highlights for ${host}: brand ${highlights.brandName?.value ?? '-'}, founded ${highlights.founded?.value ?? '-'}, ${highlights.credentials.length} credentials, ${highlights.team.length} team, ${highlights.offers.length} offers, ${highlights.differentiators.length} differentiators; ${trail.length} dropped`)
  for (const k of ['credentials', 'team', 'offers', 'differentiators'] as const) for (const i of highlights[k]) out(`  ${k}: ${JSON.stringify(i.value)}`)
  for (const t of trail) out(`  drop: ${t.message}`)
}

main().catch(e => {
  if (e instanceof HandoffPending) { out('an AI answer is pending (set PITCH_AI_MODE=live and ANTHROPIC_API_KEY)'); process.exit(2) }
  out(`failed: ${e instanceof Error ? e.stack ?? e.message : String(e)}`)
  process.exit(1)
})
