import fs from 'node:fs'
import path from 'node:path'
import { Measure } from '../pitch/autoRefs/measureTypes'
import { deriveAnchors } from '../pitch/brand/anchors'
import { GOLDEN } from '../pitch/floor/goldenFacts'
import { visibleText } from '../lib/pitchQa'

// Reads a client's homepage capture and saved pages and writes its brand anchors. No model.
//   npx ts-node --transpile-only src/scripts/brandAnchors.ts <goldenHost> <captureId> "<Business name>" <baseUrl>
//   e.g. brandAnchors.ts numaspa.com numaspa-com "Numa Spa" https://numaspa.com
// Needs research/pitch-pipeline/brand/<captureId>.{measure.json,png} (scripts/captureReference.ts) and
// golden/<goldenHost>/pages/01-*.html (scripts/ingestClient.ts).
const [host, id, name, base] = process.argv.slice(2)
if (!host || !id || !name || !base) { process.stdout.write('usage: brandAnchors.ts <goldenHost> <captureId> "<name>" <baseUrl>\n'); process.exit(1) }
const BRAND = path.resolve(__dirname, '../../../research/pitch-pipeline/brand')
const pages = path.join(GOLDEN, host, 'pages')
const home = fs.readdirSync(pages).filter(f => /^01-/.test(f) && f.endsWith('.html'))[0]
const html = fs.readFileSync(path.join(pages, home), 'utf8')
const measure = Measure.parse(JSON.parse(fs.readFileSync(path.join(BRAND, `${id}.measure.json`), 'utf8')))
const pngFile = path.join(BRAND, `${id}.png`)
const anchors = deriveAnchors({ host, measure, png: fs.existsSync(pngFile) ? fs.readFileSync(pngFile) : null, html, text: visibleText(html), name, base })
fs.writeFileSync(path.join(BRAND, `${id}.anchors.json`), JSON.stringify(anchors, null, 2))
process.stdout.write(`${JSON.stringify(anchors, null, 2)}\n`)
