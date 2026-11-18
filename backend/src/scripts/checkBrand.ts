import fs from 'node:fs'
import path from 'node:path'
import { Measure } from '../pitch/autoRefs/measureTypes'
import { contrast, deriveAnchors, findWordmark, toneOf } from '../pitch/brand/anchors'
import { GOLDEN } from '../pitch/floor/goldenFacts'
import { visibleText } from '../lib/pitchQa'

// Offline check of the brand anchor extraction on the two captured client homepages (research/pitch-pipeline/brand).
//   npx ts-node --transpile-only src/scripts/checkBrand.ts
const BRAND = path.resolve(__dirname, '../../../research/pitch-pipeline/brand')
let bad = 0
const check = (ok: boolean, msg: string): void => { process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${msg}\n`); if (!ok) bad++ }

function anchors(host: string, id: string, name: string, base: string): ReturnType<typeof deriveAnchors> {
  const pages = path.join(GOLDEN, host, 'pages')
  const html = fs.readFileSync(path.join(pages, fs.readdirSync(pages).filter(f => /^01-/.test(f))[0]), 'utf8')
  const measure = Measure.parse(JSON.parse(fs.readFileSync(path.join(BRAND, `${id}.measure.json`), 'utf8')))
  return deriveAnchors({ host, measure, png: fs.readFileSync(path.join(BRAND, `${id}.png`)), html, text: visibleText(html), name, base })
}

const numa = anchors('numaspa.com', 'numaspa-com', 'Numa Spa', 'https://numaspa.com')
check(numa.ground === 'light' && numa.groundHex === '#ffffff', 'Numa: light white ground')
check(!!numa.textHex && contrast(numa.textHex, numa.groundHex) >= 4.5, `Numa: text colour ${numa.textHex} is readable on the ground, not the white headline over the photo`)
check(numa.actionHex === '#000000', `Numa: black action colour (${numa.actionHex})`)
check(!!numa.accentHex && /^#b/i.test(numa.accentHex), `Numa: tan accent from the nav (${numa.accentHex})`)
check(numa.serifDisplay && numa.displayFamily === 'Ethnic Serif', `Numa: serif display face (${numa.displayFamily})`)
check(numa.photoTreatment === 'photo-led', `Numa: photo-led first screen (${numa.photoTreatment})`)
check(!!numa.wordmark.imageUrl && /logo/i.test(numa.wordmark.imageUrl), 'Numa: logo image found')
check(numa.tone.includes('clinical'), `Numa: clinical tone (${numa.tone.join('/')})`)

const ess = anchors('www.lessencedayspa.com', 'lessencedayspa-com', "L'essence Day Spa", 'https://www.lessencedayspa.com')
check(ess.accentHex === null && ess.monochrome, "L'essence: grey and white brand, the popup's blue button is not the accent")
check(ess.actionHex !== '#036ad3', "L'essence: the popup's blue is not the action colour")
check(ess.ground === 'light' && !!ess.textHex, "L'essence: light ground with readable text")

check(Math.abs(contrast('#000000', '#ffffff') - 21) < 0.1, 'contrast(): black on white is 21:1')
check(findWordmark('<header><img class="site-logo" src="/a/logo.png" alt="X"></header>', 'https://x.test', 'X').imageUrl === 'https://x.test/a/logo.png', 'findWordmark(): resolves a relative logo URL')
check(toneOf('medical clinic with a licensed nurse, safe results').includes('clinical'), 'toneOf(): clinical words give a clinical tone')
process.stdout.write(bad === 0 ? 'all checks passed\n' : `${bad} checks FAILED\n`)
process.exit(bad === 0 ? 0 : 1)
