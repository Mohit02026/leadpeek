import fs from 'node:fs'
import path from 'node:path'
import { selectPhotos } from '../pitch/classifyPhotos'
import { GOLDEN } from '../pitch/floor/goldenFacts'
import { shortAlt } from '../pitch/seo/alt'
import { Facts, PhotoVerdict } from '../pitch/types'

// Re-picks the hero and supporting photos of an ingested client from its saved photo verdicts, with the
// current selection rules, and writes them into facts.json. No network, no model.
//   npx ts-node --transpile-only src/scripts/reselectPhotos.ts numaspa.com
const host = process.argv[2]
if (!host) { process.stdout.write('usage: reselectPhotos.ts <host>\n'); process.exit(1) }
const dir = path.join(GOLDEN, host)
const verdicts = PhotoVerdict.array().parse(JSON.parse(fs.readFileSync(path.join(dir, 'photo-verdicts.json'), 'utf8')))
const facts = Facts.parse(JSON.parse(fs.readFileSync(path.join(dir, 'facts.json'), 'utf8')))
const sel = selectPhotos(verdicts)
const clamp = (v: PhotoVerdict): PhotoVerdict => ({ ...v, alt: shortAlt(v.alt) })
const next = Facts.parse({ ...facts, photos: { hero: sel.hero ? clamp(sel.hero) : null, supporting: sel.supporting.map(clamp) } })
fs.writeFileSync(path.join(dir, 'facts.json'), JSON.stringify(next, null, 2))
process.stdout.write(`hero: ${next.photos.hero ? `${next.photos.hero.kind} | ${next.photos.hero.alt}` : 'none'}\nsupporting: ${next.photos.supporting.length}\n`)
