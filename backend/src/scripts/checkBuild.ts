import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { HandoffPending } from '../ai/pitchJson'
import type { JsonOptions } from '../ai/pitchJson'
import { DesignBrief, Facts, LedgerRowSchema } from '../pitch/types'
import type { EvalFailure, Tier } from '../pitch/types'
import { direct } from '../pitch/designDirector'
import { loadReferences } from '../pitch/director/library'
import { BuildPending, buildPage } from '../pitch/buildPage'
import type { BuildResult } from '../pitch/buildPage'
import { kitLint } from '../pitch/kit/kitLint'
import { evalStatic } from '../lib/pitchEval'
import { availableFactKeys } from '../pitch/qa/context'
import { adherence } from '../pitch/build/adherence'
import { copyCheck, copySource } from '../pitch/build/copyCheck'
import { FoldChecker } from '../pitch/build/fold'
import type { LedgerRow } from '../pitch/build/types'

// Card R1 check (builder re-architecture). Rebuilds the three C7 trial sites from
// golden facts.json + ledger.json and the cached DesignBriefs (trial/state/<host>.brief.json,
// or the director's replay cache when none is stored), with the render probe injected.
// Builder answers live in research/pitch-pipeline/builds/r1/{handoff,ai-cache}/<host>/ (own keys).
// Writes builds/r1/<host>.html and screenshots to builds/r1/shots/.
// Usage: PITCH_AI_MODE=handoff npx ts-node --transpile-only src/scripts/checkBuild.ts [--measure] [--only <host>] [--brief-dir <dir>]
// Exit 1 when kit lint, copy or section-map adherence fails, 2 when handoff answers are pending.

const ROOT = path.resolve(__dirname, '../../../research/pitch-pipeline')
const OUT = path.join(ROOT, 'builds', 'r1')
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const arg = (name: string): string | null => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] ?? null : null }

interface Site { host: string; trade: string; city: string; tier: Tier }
const SITES: Site[] = [
  { host: 'www.conwayelectric.com', trade: 'electrician', city: 'Albuquerque', tier: 'B' },
  { host: 'www.trianglecrc.com', trade: 'chiropractor', city: 'Raleigh', tier: 'A' },
  { host: 'www.stephen.photography', trade: 'photographer', city: 'Richmond', tier: 'A' },
]

interface Built { result: BuildResult; facts: Facts; ledger: LedgerRow[]; brief: DesignBrief }

const readJson = (file: string): unknown => JSON.parse(fs.readFileSync(file, 'utf8'))
const golden = (host: string, file: string): unknown => readJson(path.join(ROOT, 'golden', host, file))
const slug = (host: string): string => host.replace(/[^a-z0-9]+/gi, '-')
const jsonFor = (host: string): JsonOptions => ({ mode: 'handoff', cacheDir: path.join(OUT, 'ai-cache', host), handoffDir: path.join(OUT, 'handoff', host) })

async function briefFor(site: Site, facts: Facts, ledger: LedgerRow[]): Promise<{ brief: DesignBrief; from: string }> {
  const file = path.join(arg('--brief-dir') ?? path.join(ROOT, 'trial', 'state'), `${site.host}.brief.json`)
  if (fs.existsSync(file)) return { brief: DesignBrief.parse(readJson(file)), from: file }
  const { brief } = await direct({ facts, ledger, protect: [] }, { trade: site.trade, city: site.city, tier: site.tier }, { json: { mode: 'replay' } })
  return { brief, from: 'director replay cache' }
}

async function measureFor(facts: Facts, ledger: LedgerRow[], brief: DesignBrief): Promise<((html: string) => Promise<EvalFailure[]>) | undefined> {
  if (!process.argv.includes('--measure')) return undefined
  const { runChecks } = await import('../pitch/qaLoop')
  return html => runChecks(html, { facts, ledger, brief })
}

async function build(site: Site, checker: FoldChecker): Promise<Built | null> {
  const facts = Facts.parse(golden(site.host, 'facts.json'))
  const ledger = z.array(LedgerRowSchema).parse(golden(site.host, 'ledger.json'))
  const { brief, from } = await briefFor(site, facts, ledger)
  out(`\n== ${site.host}: brief from ${from}${brief.heroArchetype ? ' (has heroArchetype)' : ''}`)
  const teardowns = loadReferences().filter(t => brief.references.some(r => r.id === t.id))
  const photoLed = brief.tier === 'A' && !!facts.photos.hero
  const probe = (html: string): Promise<string[]> => checker.probe(`${slug(site.host)}-probe`, html, photoLed)
  try {
    const result = await buildPage({ facts, brief, ledger, teardowns, probe, measure: await measureFor(facts, ledger, brief), json: jsonFor(site.host), at: '2026-11-14T00:00:00.000Z' })
    return { result, facts, ledger, brief }
  } catch (e) {
    if (!(e instanceof HandoffPending)) throw e
    const all = e instanceof BuildPending ? e.all : [e]
    out(`  PENDING ${all.length} handoff answer(s)`)
    all.forEach(p => out(`  ${p.responsePath}`))
    return null
  }
}

function auditLine(result: BuildResult): string {
  const rounds = result.trail.filter(t => t.kind === 'round' || t.kind === 'floor' || t.kind === 'obstacle')
  const all = rounds.flatMap(t => z.array(z.string()).catch([]).parse(t.data?.issues ?? []))
  const open = result.trail.filter(t => t.kind === 'floor' || t.kind === 'obstacle').flatMap(t => z.array(z.string()).catch([]).parse(t.data?.issues ?? [])).filter(i => i.startsWith('[audit]'))
  return `audit: ${all.filter(i => i.startsWith('[audit]')).length} unsourced line(s) found across attempts, ${open.length} left unresolved`
}

function socialLine(html: string, facts: Facts): string {
  const body = html.replace(/<script[\s\S]*?<\/script>/gi, '')
  const slots = [...body.matchAll(/data-slot="socials">([\s\S]*?)<\/ul>/g)]
  const icons = slots.filter(m => /<svg[\s>]/.test(m[1])).length
  const raw = [...body.matchAll(/<a\b[^>]*>([^<]*)<\/a>/gi)].filter(m => /(instagram|facebook|youtube|tiktok|twitter|linkedin)\.com/i.test(m[1])).length
  return `socials: ${facts.socials.length} in Facts; filled slots ${slots.length}, with SVG icons ${icons}; raw-URL link labels ${raw}`
}

function report(b: Built): number {
  const { result, facts, ledger, brief } = b
  const lint = kitLint(result.html), copy = copyCheck(result.html, facts), adh = adherence(result.html, brief, facts, ledger)
  const calls = result.trail.find(t => t.message.startsWith('page assembled'))?.data?.builderCalls
  out(`  tier ${brief.tier}, refs ${brief.references.map(r => r.id).join(' + ')}; system ${result.system.families.join(' + ')}, accent ${result.system.light.accent}`)
  out(`  ${result.trail.find(t => t.message.startsWith('system from'))?.message ?? ''}`)
  out(`  builder calls: ${String(calls)} (target 2 plus repairs)`)
  out(`  kit lint: ${lint.length}${lint.map(f => `\n    - ${f.rule}: ${f.message}`).join('')}`)
  out(`  copy (${copySource()}): ${copy.length}${copy.map(i => `\n    - ${i.kind}: "${i.text}" ${i.message}`).join('')}`)
  out(`  ${auditLine(result)}`)
  out(`  ${socialLine(result.html, facts)}`)
  out(`  floors: ${result.trail.filter(t => t.kind === 'floor').map(f => f.message).join(' | ') || 'none'}`)
  out(`  adherence: ${adh.problems.length ? adh.problems.map(p => `\n    - ${p}`).join('') : 'all rows present in order, interactions present'}`)
  adh.ledger.forEach(l => out(`    ledger #${l.id} ${l.ok ? 'ok' : 'FAIL'}: ${l.evidence}`))
  const rubric = evalStatic(result.html, availableFactKeys(facts), { tier: brief.tier })
  out(`  evalStatic: ${rubric.filter(r => r.ok).length}/${rubric.length}${rubric.filter(r => !r.ok).map(r => `\n    - FAIL ${r.id}: ${r.detail}`).join('')}`)
  result.trail.filter(t => t.kind === 'round').forEach(t => out(`  round: ${t.message}`))
  return lint.length + copy.length + adh.problems.length
}

async function visuals(site: Site, html: string, checker: FoldChecker, photoLed: boolean): Promise<void> {
  const name = slug(site.host), shots = path.join(OUT, 'shots')
  for (const [w, h] of [[390, 844], [1440, 900]]) {
    const r = await checker.fold(name, html, w, h)
    const file = path.join(shots, `${name}-${w}.png`)
    await checker.shot(name, w, h, file)
    const photo = photoLed ? await checker.heroPhoto(name, html, w, h) : null
    const ph = photo ? `; hero photo ${photo.width}x${photo.height}, ${Math.round(photo.share * 100)}% of the first screen, natural ${photo.natural}px` : ''
    out(`  fold ${w}x${h}: ${r.visible ? 'H1 visible' : 'H1 NOT visible'} (${r.detail})${ph}; ${file}`)
  }
  await checker.shot(name, 1440, 900, path.join(shots, `${name}-1440-dark.png`), 'dark')
  await checker.full(name, 1440, path.join(shots, `full-${name}.png`))
  out(`  full page ${path.join(shots, `full-${name}.png`)}`)
}

async function main(): Promise<void> {
  const only = arg('--only')
  fs.mkdirSync(path.join(OUT, 'shots'), { recursive: true })
  const checker = new FoldChecker()
  let bad = 0, pending = 0
  try {
    for (const site of SITES.filter(s => !only || s.host === only)) {
      const b = await build(site, checker)
      if (!b) { pending++; continue }
      fs.writeFileSync(path.join(OUT, `${site.host}.html`), b.result.html)
      bad += report(b)
      await visuals(site, b.result.html, checker, b.brief.tier === 'A' && !!b.facts.photos.hero)
    }
  } finally { checker.close() }
  out(`\n${pending ? `${pending} site(s) pending; ` : ''}${bad === 0 ? 'kit lint, copy and adherence PASS' : `${bad} lint/copy/adherence problem(s)`}`)
  process.exit(bad > 0 ? 1 : pending > 0 ? 2 : 0)
}

main().catch((e: unknown) => { process.stderr.write(`${e instanceof Error ? e.stack ?? e.message : String(e)}\n`); process.exit(1) })
