import fs from 'node:fs'
import path from 'node:path'
import { floorPage } from '../pitch/floorPage'
import { loadTrialInput } from '../pitch/trial/inputs'
import { launchVariant } from '../pitch/seo/head'
import { gateSummary, seoGateFailures } from '../pitch/seo/gate'
import { shortAlt } from '../pitch/seo/alt'
import { validateCopy } from '../pitch/validateCopy'
import type { Facts, Tier } from '../pitch/types'

// L0/L1 check for the SEO gate. Part 1: the floor page of each trial client must pass in both
// variants (preview and launch) with zero failures. Part 2: each planted defect on a clean page
// must be caught by the named check. Part 3 (information): the saved AI pages' body issues.
// Usage: npx ts-node --transpile-only src/scripts/checkSeoGate.ts

const SITES: Array<{ host: string; tier: Tier }> = [
  { host: 'www.conwayelectric.com', tier: 'B' }, { host: 'www.trianglecrc.com', tier: 'A' }, { host: 'www.stephen.photography', tier: 'A' },
  { host: 'crystalclearpainting.com', tier: 'B' }, { host: 'www.lessencedayspa.com', tier: 'C' },
  { host: 'numaspa.com', tier: 'A' },
]
const TRIAL = path.resolve(__dirname, '../../../research/pitch-pipeline/trial2')
let bad = 0
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, msg: string): void => { out(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); if (!ok) bad++ }

function part1(): { facts: Facts; html: string } {
  out('--- part 1: floor pages, both variants')
  let sample: { facts: Facts; html: string } | null = null
  for (const s of SITES) {
    const { facts } = loadTrialInput(s.host)
    const preview = floorPage(facts, s.tier, { noindex: true }).html
    const launch = floorPage(facts, s.tier, { noindex: false }).html
    const a = seoGateFailures(preview, facts, 'preview')
    const b = seoGateFailures(launch, facts, 'launch')
    const c = seoGateFailures(launchVariant(preview, facts), facts, 'launch')
    check(a.length === 0, `${s.host} preview: ${a.length} failures ${JSON.stringify(gateSummary(a))}`)
    check(b.length === 0, `${s.host} launch: ${b.length} failures ${JSON.stringify(gateSummary(b))}`)
    check(c.length === 0, `${s.host} launchVariant(preview): ${c.length} failures ${JSON.stringify(gateSummary(c))}`)
    for (const f of [...a, ...b].slice(0, 4)) out(`       ${f.check}: ${f.message}`)
    sample = sample ?? { facts, html: preview }
  }
  if (!sample) throw new Error('no sites')
  return sample
}

type Plant = [name: string, expected: string, mutate: (h: string, f: Facts) => string]
const PLANTS: Plant[] = [
  ['no lang', 'seo-lang', h => h.replace(/<html lang="[^"]*"/, '<html')],
  ['viewport blocks zoom', 'seo-viewport', h => h.replace('initial-scale=1', 'initial-scale=1, user-scalable=no')],
  ['no title keyword', 'seo-title-keyword', h => h.replace(/<title>[\s\S]*?<\/title>/, '<title>Welcome to our wonderful website today</title>')],
  ['short meta', 'seo-meta-short', h => h.replace(/(<meta name="description" content=")[^"]*/, '$1Short one')],
  ['preview indexable', 'seo-robots', h => h.replace(/<meta name="robots"[^>]*>/, '<meta name="robots" content="index, follow">')],
  ['canonical on preview', 'seo-canonical', h => h.replace('<!--seo:end-->', '<link rel="canonical" href="https://x.test/"><!--seo:end-->')],
  ['no og title', 'seo-og', h => h.replace(/<meta property="og:title"[^>]*>/, '')],
  ['no twitter card', 'seo-twitter', h => h.replace(/<meta name="twitter:card"[^>]*>/, '')],
  ['no favicon', 'seo-favicon', h => h.replace(/<link rel="icon"[^>]*>/, '')],
  ['h1 without keyword', 'seo-h1-keyword', h => h.replace(/(<h1[^>]*>)[\s\S]*?(<\/h1>)/, '$1Rest and renew$2')],
  ['placeholder text', 'seo-placeholder', h => h.replace('<main id="main">', '<main id="main"><p>Lorem ipsum dolor sit amet</p>')],
  ['wrong phone', 'seo-nap-tel', h => h.replace(/href="tel:[^"]*"/, 'href="tel:+15550001111"')],
  ['img without alt', 'seo-img-alt', h => h.replace('<main id="main">', '<main id="main"><img src="https://x.test/a.jpg" width="10" height="10">')],
  ['img without size', 'seo-img-size', h => h.replace('<main id="main">', '<main id="main"><img src="https://x.test/a.jpg" alt="a view">')],
  ['http image', 'seo-img-src', h => h.replace('<main id="main">', '<main id="main"><img src="http://x.test/a.jpg" alt="a" width="1" height="1">')],
  ['empty link', 'seo-link-name', h => h.replace('<main id="main">', '<main id="main"><a href="/x"></a>')],
  ['dead fragment', 'seo-link-target', h => h.replace('<main id="main">', '<main id="main"><a href="#nowhere">Go there now</a>')],
  ['blank without rel', 'seo-link-rel', h => h.replace('<main id="main">', '<main id="main"><a href="https://x.test" target="_blank">Elsewhere now</a>')],
  ['duplicate id', 'seo-dup-id', h => h.replace('<main id="main">', '<main id="main"><i id="main"></i>')],
  ['unclosed div', 'seo-html-balance', h => h.replace('<main id="main">', '<main id="main"><div>')],
  ['blocking script', 'seo-script-blocking', h => h.replace('</head>', '<script src="https://x.test/a.js"></script></head>')],
  ['fonts without swap', 'seo-font-swap', h => h.replace(/display=swap/g, 'display=auto')],
  ['jsonld wrong phone', 'seo-jsonld-phone', h => h.replace(/"telephone":"[^"]*"/, '"telephone":"(000) 000-0000"')],
  ['jsonld invented property', 'seo-jsonld-claim', h => h.replace('"@type"', '"priceRange":"$$","@type"')],
  ['jsonld missing', 'seo-jsonld-missing', h => h.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, '')],
]

function part2(clean: { facts: Facts; html: string }): void {
  out('--- part 2: planted defects')
  check(seoGateFailures(clean.html, clean.facts, 'preview').length === 0, 'clean sample passes')
  for (const [name, expected, mutate] of PLANTS) {
    const html = mutate(clean.html, clean.facts)
    const hit = html !== clean.html && seoGateFailures(html, clean.facts, 'preview').some(f => f.check === expected)
    check(hit, `${name} -> ${expected}`)
  }
  const launch = launchVariant(clean.html, clean.facts)
  check(seoGateFailures(launch, clean.facts, 'preview').some(f => f.check === 'seo-variant'), 'launch page checked as preview -> seo-variant')
  const noCanon = launch.replace(/<link rel="canonical"[^>]*>/, '')
  check(seoGateFailures(noCanon, clean.facts, 'launch').some(f => f.check === 'seo-canonical'), 'launch without canonical -> seo-canonical')
}

function part3(): void {
  out('--- part 3: saved AI pages (information, old heads)')
  for (const s of SITES) {
    const f = path.join(TRIAL, `${s.host}.ai.html`)
    if (!fs.existsSync(f)) continue
    const { facts } = loadTrialInput(s.host)
    const r = seoGateFailures(fs.readFileSync(f, 'utf8'), facts, 'preview')
    out(`${s.host}: ${r.length} failures ${JSON.stringify(gateSummary(r))}`)
  }
}

function part4(): void {
  out('--- part 4: alt clamp and tel link label')
  const long = 'Eight staff members, seven women and one man in a gray plaid blazer, laugh together in front of a gray-sided building with a covered entrance.'
  check(shortAlt(long).length <= 125 && !shortAlt(long).endsWith(' ') && long.startsWith(shortAlt(long)), `long alt is cut at a word boundary (${shortAlt(long).length} characters)`)
  check(shortAlt('A short alt') === 'A short alt', 'short alt is unchanged')
  const { facts } = loadTrialInput('numaspa.com')
  const page = `<main><a class="hd-call" href="tel:+17572235800" aria-label="Call (757) 223-5800"><span>Call</span></a></main>`
  check(validateCopy(page, facts).filter(i => i.kind === 'unsourced-name').length === 0, 'the word Call on a tel: link is a UI label, not an unsourced name')
}

part2(part1())
part3()
part4()
out(bad === 0 ? 'all checks passed' : `${bad} checks FAILED`)
process.exit(bad === 0 ? 0 : 1)
