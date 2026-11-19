import fs from 'node:fs'
import path from 'node:path'
import { LocalRenderer } from '../pitch/qa/localRenderer'
import { DNA_JS, md } from './extractSiteDna'

// Generality test: run the DNA extractor, unchanged, on every other saved small-business homepage.
//   npx tsx src/scripts/dnaBatch.ts
type Any = Record<string, any>
const ROOT = path.resolve(__dirname, '../../..')
const GOLDEN = path.join(ROOT, 'research/pitch-pipeline/golden')
const OUT = path.join(ROOT, 'research/pitch-pipeline/trial2/exp/dna-batch')

const platform = (h: string): string => {
  const p: string[] = []
  if (/wp-content/.test(h)) p.push('wordpress')
  if (/elementor/i.test(h)) p.push('elementor')
  if (/wixstatic|wix\.com/i.test(h)) p.push('wix')
  if (/squarespace/i.test(h)) p.push('squarespace')
  if (/webflow/i.test(h)) p.push('webflow')
  if (/godaddy|websitebuilder/i.test(h)) p.push('godaddy')
  return p.join('+') || 'custom'
}

async function main(): Promise<void> {
  fs.mkdirSync(OUT, { recursive: true })
  const hosts = fs.readdirSync(GOLDEN).filter(h => fs.existsSync(path.join(GOLDEN, h, 'pages')) && h !== 'numaspa.com')
  const r = new LocalRenderer()
  const rows: Any[] = []
  try {
    for (const h of hosts) {
      const pages = path.join(GOLDEN, h, 'pages')
      const f = fs.readdirSync(pages).find(x => /^01-/.test(x) && x.endsWith('.html'))
      if (!f) continue
      const raw = fs.readFileSync(path.join(pages, f), 'utf8')
      const html = raw.replace(/<head([^>]*)>/i, `<head$1><base href="https://${h}/">`)
      const row: Any = { host: h, platform: platform(raw) }
      try {
        const d = await r.probe<Any>(html, 1440, DNA_JS, 'light', false)
        fs.mkdirSync(path.join(OUT, h), { recursive: true })
        fs.writeFileSync(path.join(OUT, h, 'dna.json'), JSON.stringify(d, null, 2))
        fs.writeFileSync(path.join(OUT, h, 'dna.md'), md(d))
        const withHeads = d.sections.filter((s: Any) => s.headings.length).length
        Object.assign(row, { docH: d.docHeight, sections: d.sections.length, secWithHeadings: withHeads, secHeights: d.sections.map((s: Any) => s.height).slice(0, 8).join(','), animations: d.animations.length, animNames: [...new Set(d.animations.map((a: Any) => a.name))].slice(0, 5).join(','), classAdds: d.classesAddedOnScroll.length, libs: d.libs.join(','), fonts: d.fonts.length, headerLinks: d.header ? d.header.links.length : 0, sliders: d.sliders.length, scrollFx: d.scrollEffects.length, sticky: d.sticky.length, heroChars: d.heroHtml.length, mdChars: md(d).length })
      } catch (e) { row.error = e instanceof Error ? e.message.slice(0, 100) : String(e) }
      rows.push(row)
      console.log(JSON.stringify(row))
    }
  } finally { r.close() }
  fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(rows, null, 2))
}
main().catch(e => { console.error('failed:', e instanceof Error ? e.message : e); process.exit(1) })
