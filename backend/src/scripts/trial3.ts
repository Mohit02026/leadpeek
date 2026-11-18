import fs from 'node:fs'
import path from 'node:path'
import { autoSelect, profileOf } from '../pitch/autoRefs/select'
import { loadLibrary } from '../pitch/autoRefs/load'
import { floorPage } from '../pitch/floorPage'
import { launchVariant } from '../pitch/seo/head'
import { gateSummary, seoGateFailures } from '../pitch/seo/gate'
import { seedOf } from '../pitch/director/seed'
import { loadTrialInput } from '../pitch/trial/inputs'
import type { Tier } from '../pitch/types'

// L1 local end-to-end trial, no API key, no model: for each cached client, select references
// by code, build the floor page in both variants (preview noindex, launch indexable) and run
// the SEO gate on both. Writes research/pitch-pipeline/trial3/<host>/ (picks.json, preview.html,
// launch.html, seo.json). Exit 1 when any gate failure remains.
//   npx ts-node --transpile-only src/scripts/trial3.ts [--auto-dir <dir>]

const OUT = path.resolve(__dirname, '../../../research/pitch-pipeline/trial3')
const SITES: Array<{ host: string; tier: Tier }> = [
  { host: 'www.conwayelectric.com', tier: 'B' }, { host: 'www.trianglecrc.com', tier: 'A' }, { host: 'www.stephen.photography', tier: 'A' },
  { host: 'crystalclearpainting.com', tier: 'B' }, { host: 'www.lessencedayspa.com', tier: 'C' },
  { host: 'numaspa.com', tier: 'A' },
]
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const argIdx = process.argv.indexOf('--auto-dir')
const library = argIdx > 0 ? loadLibrary(path.resolve(process.argv[argIdx + 1])) : loadLibrary()

let failures = 0
out(`library: ${library.length} references (${library.filter(t => t.source === 'auto').length} code-derived)`)
for (const s of SITES) {
  const { facts } = loadTrialInput(s.host)
  const profile = profileOf(facts, s.tier, seedOf(s.host))
  const pick = autoSelect(library, profile)
  const preview = floorPage(facts, s.tier, { noindex: true }).html
  const launch = launchVariant(preview, facts)
  const a = seoGateFailures(preview, facts, 'preview')
  const b = seoGateFailures(launch, facts, 'launch')
  failures += a.length + b.length
  const dir = path.join(OUT, s.host)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'preview.html'), preview)
  fs.writeFileSync(path.join(dir, 'launch.html'), launch)
  fs.writeFileSync(path.join(dir, 'seo.json'), JSON.stringify({ preview: a, launch: b }, null, 1))
  fs.writeFileSync(path.join(dir, 'picks.json'), JSON.stringify({ profile, picked: pick.picked.map(x => ({ id: x.ref.id, source: x.ref.source ?? 'hand', score: x.score, parts: x.parts, hero: x.hero, url: x.ref.url })), dropped: pick.dropped.length }, null, 1))
  out(`${s.host} [${facts.business.trade}/${profile.sector}, tier ${s.tier}, hero photo ${profile.hasHeroPhoto}]`)
  for (const x of pick.picked) out(`   pick ${x.ref.id.padEnd(22)} ${(x.ref.source ?? 'hand').padEnd(5)} score ${String(x.score).padEnd(3)} hero ${x.hero.padEnd(10)} ${x.ref.url}`)
  out(`   seo gate: preview ${a.length} failures, launch ${b.length} failures ${JSON.stringify(gateSummary([...a, ...b]))}`)
}
out(failures === 0 ? 'L1 trial passed: zero SEO gate failures in both variants for every client' : `L1 trial: ${failures} SEO gate failures`)
process.exit(failures === 0 ? 0 : 1)
