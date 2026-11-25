import dotenv from 'dotenv'
import fs from 'node:fs'
import path from 'node:path'
import { anchorsFromTokens } from '../pitch/oneShot/anchors'
import { extractSite } from '../pitch/oneShot/extract'
import { ingestSite } from '../pitch/oneShot/ingest'
import { clientFrom, runLoop } from '../pitch/oneShot/loop'
import { LocalRenderer } from '../pitch/qa/localRenderer'

// Local end-to-end test of the server job for one lead, with the same code the server runs: read the business's pages through
// Apify, build the facts (model extraction, photo classification), read the live design, write and check the page. Everything
// is saved under <outDir> so scraper and ingestion problems can be seen. Capped: PITCH_MAX_USD is required.
//   PITCH_AI_MODE=live PITCH_MAX_USD=1.5 PITCH_USAGE_LOG=<file> npx tsx src/scripts/testLeadRun.ts <outDir> <url> <name> <trade> <city> <phone> <address> <rating> <reviews>
dotenv.config({ path: path.resolve(__dirname, '../../.env') })

const t0 = Date.now()
const at = (): string => `${String(Math.round((Date.now() - t0) / 1000)).padStart(4)}s`
const say = (s: string): void => console.log(`${at()}  ${s}`)

async function main(): Promise<void> {
  const [outDir, url, name, trade, city, phone, address, rating, reviews] = process.argv.slice(2)
  if (!outDir || !url || !name || !trade || !city) { console.log('usage: testLeadRun.ts <outDir> <url> <name> <trade> <city> [phone address rating reviews]'); process.exit(1) }
  const cap = Number(process.env.PITCH_MAX_USD)
  if (!(cap > 0)) { console.error('PITCH_MAX_USD is required'); process.exit(1) }
  const token = process.env.APIFY_API_TOKEN1
  if (!token || !process.env.ANTHROPIC_API_KEY) { console.error('APIFY_API_TOKEN1 and ANTHROPIC_API_KEY must be set in backend/.env'); process.exit(1) }
  fs.mkdirSync(outDir, { recursive: true })
  const save = (f: string, d: string | Buffer): void => fs.writeFileSync(path.join(outDir, f), d)

  say('1/4 facts: reading the business site through Apify, then model extraction and photo classification')
  const g = await ingestSite(token, { url, name, trade, city, google: { phone: phone || null, address: address || null, rating: rating ? Number(rating) : null, reviews: reviews ? Number(reviews) : null } }, say)
  save('facts.json', JSON.stringify(g.facts, null, 2))
  const photos = [...(g.facts.photos.hero ? [g.facts.photos.hero] : []), ...g.facts.photos.supporting]
  say(`    ${g.pages} pages · phone ${g.facts.phone?.value ?? 'NONE'} · address ${g.facts.address?.value.line ?? 'NONE'} · ${g.facts.services.length} services · ${g.facts.reviews.length} reviews · apify $${g.apifyUsd.toFixed(3)} · model $${g.modelUsd.toFixed(3)}`)
  say(`    PHOTOS: ${photos.length} (hero ${g.facts.photos.hero ? 'yes' : 'NONE'})`)
  photos.forEach(p => say(`      ${p.width}x${p.height}  ${p.url}`))
  say(`    unknowns: ${g.unknowns.join(', ') || 'none'}`)
  save('photo-debug.json', JSON.stringify(g.photoDebug, null, 1))
  say(`    image candidates found in the html: ${g.photoDebug.found}, ranked for the classifier: ${g.photoDebug.ranked.length}, verdicts: ${g.photoDebug.verdicts.length}`)
  g.photoDebug.trail.filter(t => /^(excluded|hero|supporting)/.test(t.message)).forEach(t => say(`      ${t.message}  ${JSON.stringify(t.data ?? {}).slice(0, 110)}`))

  if (process.env.FACTS_ONLY === '1') { say('FACTS_ONLY: stopping after the facts and photos'); return }
  say('2/4 design: reading the live homepage (tokens, sections, motion, screenshots, logo)')
  const x = await extractSite(token, g.facts.business.url, say)
  save('dna.md', x.dna)
  x.shots.forEach(s => save(`shot-${s.y}.jpg`, s.jpg))
  const anchors = anchorsFromTokens(x.raw.tokens)
  save('anchors.json', JSON.stringify(anchors, null, 2))
  say(`    http ${x.http} · ${x.cov.sections} sections · ${x.shots.length} screenshots · ${x.cov.colours} colours · ${x.cov.typeStyles} type styles · gaps ${x.cov.gaps.length} · apify $${x.usd.toFixed(3)}`)
  say(`    anchors: ground ${anchors.groundHex} text ${anchors.textHex} action ${anchors.actionHex} accent ${anchors.accentHex} · logo ${anchors.wordmark?.imageUrl ?? 'none found'}`)

  say('3/4 page: the model writes it, code measures it, one repair, measure again')
  const renderer = new LocalRenderer()
  try {
    const r = await runLoop({
      client: clientFrom(g.facts, anchors as unknown as Record<string, any>), dna: x.dna, targetShots: x.shots, renderer, workDir: path.join(outDir, 'work'),
      budget: { capUsd: cap, spentUsd: g.modelUsd }, log: say,
      onStep: async (s, note) => { say(`    step ${s}${note ? ` (previous: ${note})` : ''}`) },
    })
    save('page-1.html', r.page1)
    if (r.page2) save('page-2.html', r.page2)
    save('final.html', r.html)
    const imgs = [...r.html.matchAll(/<img\b[^>]*\bsrc=["']([^"']+)/gi)].map(m => m[1])
    const used = new Set(photos.map(p => p.url))
    say('4/4 result')
    say(`    model $${(r.usd + g.modelUsd).toFixed(3)} · first check ${r.first.defects.length} defects · final ${r.measured.defects.length} · seo failures ${r.measured.seoFailures}`)
    r.measured.defects.forEach(d => say(`      defect ${d.code} ${d.where}`))
    say(`    <img> tags in the page: ${imgs.length} (${imgs.filter(u => used.has(u)).length} are the client's classified photos)`)
    imgs.slice(0, 8).forEach(u => say(`      ${u}`))
  } finally { renderer.close() }
  say('done: ' + outDir)
}
main().catch(e => { console.error('FAILED:', e instanceof Error ? e.stack : e); process.exit(1) })
