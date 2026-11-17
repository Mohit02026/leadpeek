import { mkdirSync, writeFileSync } from 'fs'
import { join } from 'path'
import type { EvalFailure, Facts, Tier } from '../pitch/types'
import { LocalRenderer, runChecks } from '../pitch/qaLoop'
import type { QaContext } from '../pitch/qaLoop'
import { crawlUrls } from '../pitch/qa/checkFixtures'
import { kitLint } from '../pitch/kit/kitLint'
import { validateCopy } from '../pitch/validateCopy'
import { floorPage } from '../pitch/floorPage'
import { GOLDEN, goldenHosts, loadGolden } from '../pitch/floor/goldenFacts'
import { longVariant, shortVariant } from '../pitch/floor/variants'
import { visibleText } from '../lib/pitchQa'
import { evalStatic } from '../lib/pitchEval'

// Usage: npx ts-node --transpile-only src/scripts/checkFloor.ts [host-substring]
// Card C6 check: a floor page for all 10 golden sites, each in a SHORT variant (3 services, no
// reviews, no areas) and a LONG one (14+ services, 12 reviews, 10 areas, long text), 20 pages.
// Each goes through runChecks (static rubric, kit lint, anti-AI parts, claims, headless Chrome at
// 9 widths x 2 schemes), kitLint and validateCopy. Exit 1 if any page has a block failure, a kit
// lint failure or a copy issue. Pages are written to research/pitch-pipeline/builds/floor/.

const OUT = join(GOLDEN, '..', 'builds', 'floor')
const out = (s: string): void => { process.stdout.write(`${s}\n`) }

interface Row { site: string; variant: string; tier: Tier; blocks: number; warns: number; kit: number; copy: number; words: number; sections: number; floor: number; detail: string[] }

const count = (re: RegExp, s: string): number => (s.match(re) ?? []).length

function summarise(fs: EvalFailure[]): string[] {
  const by = new Map<string, number>()
  for (const f of fs.filter(x => x.severity === 'block')) by.set(f.check, (by.get(f.check) ?? 0) + 1)
  return [...by].map(([k, n]) => `${k}x${n}`)
}

async function measure(host: string, variant: string, tier: Tier, facts: Facts, renderer: LocalRenderer): Promise<Row> {
  const { html } = floorPage(facts, tier)
  writeFileSync(join(OUT, `${host}-${variant}.html`), html)
  const ctx: QaContext = { facts, ledger: [], knownUrls: crawlUrls(host), renderer }
  const failures = await runChecks(html, ctx)
  const blocks = failures.filter(f => f.severity === 'block')
  blocks.slice(0, 6).forEach(b => out(`    BLOCK ${b.check} ${b.width ?? ''} ${b.scheme ?? ''} ${b.selector ?? ''}: ${b.message.slice(0, 200)}`))
  const copy = validateCopy(html, facts)
  copy.slice(0, 5).forEach(c => out(`    COPY ${c.kind} ${c.selector ?? ''}: ${c.message.slice(0, 160)}`))
  const kit = kitLint(html)
  kit.slice(0, 5).forEach(k => out(`    KIT ${k.rule}: ${k.message.slice(0, 160)}`))
  const words = visibleText(html).split(/\s+/).filter(w => /[a-z]{2,}/i.test(w)).length
  // Judged on the page's own tier floor (TT6): tier C needs 120 words, not the tier A 350.
  const floor = evalStatic(html, undefined, { tier }).filter(r => (r.id === 'copy' || r.id === 'sections') && !r.ok).length
  return { site: host, variant, tier, blocks: blocks.length, warns: failures.length - blocks.length, kit: kit.length, copy: copy.length, words, sections: count(/<section\b/gi, html), floor, detail: summarise(failures) }
}

function table(rows: Row[]): void {
  out(`\n${'site'.padEnd(34)}${'variant'.padEnd(7)}${'tier'.padEnd(5)}${'block'.padEnd(6)}${'warn'.padEnd(5)}${'kit'.padEnd(4)}${'copy'.padEnd(5)}${'words'.padEnd(6)}${'sec'.padEnd(4)}${'floor'.padEnd(6)}block detail`)
  for (const r of rows) out(`${r.site.padEnd(34)}${r.variant.padEnd(7)}${r.tier.padEnd(5)}${String(r.blocks).padEnd(6)}${String(r.warns).padEnd(5)}${String(r.kit).padEnd(4)}${String(r.copy).padEnd(5)}${String(r.words).padEnd(6)}${String(r.sections).padEnd(4)}${String(r.floor).padEnd(6)}${r.detail.join(' ')}`)
}

async function main(): Promise<void> {
  const only = process.argv[2]
  mkdirSync(OUT, { recursive: true })
  const renderer = new LocalRenderer()
  const rows: Row[] = []
  try {
    for (const host of goldenHosts().filter(h => !only || h.includes(only))) {
      const site = loadGolden(host)
      out(`${host} (tier ${site.tier}, ${site.handVerified ? 'facts.json' : 'expected.json adapter'}, hero ${site.facts.photos.hero ? 'photo' : 'none'})`)
      for (const [variant, facts] of [['short', shortVariant(site.facts)], ['long', longVariant(site.facts)]] as const) {
        const t0 = Date.now()
        rows.push(await measure(host, variant, site.tier, facts, renderer))
        out(`  ${variant}: ${rows[rows.length - 1].blocks} block, ${Date.now() - t0}ms`)
      }
    }
  } finally {
    renderer.close()
  }
  table(rows)
  const bad = rows.filter(r => r.blocks > 0 || r.kit > 0 || r.copy > 0 || r.floor > 0)
  out(bad.length ? `\nRESULT: FAIL (${bad.length} of ${rows.length} pages)` : `\nRESULT: PASS (${rows.length} pages, 0 block failures, kitLint 0, validateCopy 0, tier floors 0)`)
  process.exit(bad.length ? 1 : 0)
}

main().catch((e: Error) => { out(`check crashed: ${e.stack ?? e.message}`); process.exit(2) })
