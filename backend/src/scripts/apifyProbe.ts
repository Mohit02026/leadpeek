import fs from 'node:fs'
import path from 'node:path'
import { extractSite } from '../pitch/oneShot/extract'

// Local CLI over the production extraction: design record + screenshots of live sites through Apify's residential proxy,
// one run per site so cost and blocks are measured per site. The token is read from backend/.env and sent only to api.apify.com.
//   APIFY_CAP_USD=2 npx tsx src/scripts/apifyProbe.ts <outDir> <url> [url...]

const CAP = Number(process.env.APIFY_CAP_USD ?? '')

function token(): string {
  const env = fs.readFileSync(path.resolve(__dirname, '../../.env'), 'utf8')
  const m = env.match(/^APIFY_API_TOKEN1=(.+)$/m)
  if (!m) throw new Error('APIFY_API_TOKEN1 missing in backend/.env')
  return m[1].trim().replace(/^["']|["']$/g, '')
}

async function main(): Promise<void> {
  const [outDir, ...urls] = process.argv.slice(2)
  if (!outDir || !urls.length) { console.log('usage: apifyProbe.ts <outDir> <url> [url...]'); process.exit(1) }
  if (!(CAP > 0)) { console.error('APIFY_CAP_USD is required (dollars, e.g. 2)'); process.exit(1) }
  fs.mkdirSync(outDir, { recursive: true })
  const tok = token()
  let spent = 0
  for (const url of urls) {
    if (spent >= CAP) { console.log(`cap reached ($${spent.toFixed(3)}), skipping ${url}`); continue }
    const host = new URL(url).hostname
    const t0 = Date.now()
    try {
      const x = await extractSite(tok, url)
      spent += x.usd
      const dir = path.join(outDir, host)
      fs.mkdirSync(dir, { recursive: true })
      fs.writeFileSync(path.join(dir, 'dna.md'), x.dna)
      fs.writeFileSync(path.join(dir, 'sources.json'), JSON.stringify({ dembrandt: x.raw.tokens, ours: x.raw.ours, motion: x.raw.motion }, null, 1))
      x.shots.forEach(s => fs.writeFileSync(path.join(dir, `shot-${s.y}.jpg`), s.jpg))
      console.log(JSON.stringify({ host, secs: Math.round((Date.now() - t0) / 1000), usd: +x.usd.toFixed(4), http: x.http, bodyChars: x.bodyChars, shots: x.shots.length, sections: x.cov.sections, colours: x.cov.colours, typeStyles: x.cov.typeStyles, gaps: x.cov.gaps.length }))
    } catch (e) { console.log(JSON.stringify({ host, error: e instanceof Error ? e.message : String(e) })) }
  }
  console.log(`total spent $${spent.toFixed(3)} of cap $${CAP}`)
}
main().catch(e => { console.error('failed:', e instanceof Error ? e.message : e); process.exit(1) })
