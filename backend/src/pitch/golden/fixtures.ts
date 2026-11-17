import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { ExpectedSchema } from './types'
import type { Fixture } from './types'

// Fixtures live in research/pitch-pipeline/golden/<host>/ (written by T0.2).
// PITCH_GOLDEN_DIR points the runner at another folder, for self-tests.

export const GOLDEN_DIR = process.env.PITCH_GOLDEN_DIR ?? path.resolve(__dirname, '../../../../research/pitch-pipeline/golden')

// Same order as the grade table in sample-report.md; other hosts follow, sorted.
const REPORT_ORDER = [
  'columbuspregnancymassage.com', 'www.conwayelectric.com', 'www.trianglecrc.com', 'www.lessencedayspa.com',
  'www.americanplumbingla.com', 'www.stephen.photography', 'crystalclearpainting.com', 'www.circleofeventsfresno.com',
]

const PageIndex = z.array(z.object({ file: z.string(), url: z.string().url(), status: z.number().int().nullable().optional() }))
const ProbeBrand = z.object({ brand: z.string().optional(), site: z.string().url().optional() })

function readJson(file: string): unknown {
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

function orderIndex(host: string): number {
  const i = REPORT_ORDER.indexOf(host)
  return i < 0 ? REPORT_ORDER.length : i
}

export function loadFixture(host: string): Fixture {
  const dir = path.join(GOLDEN_DIR, host)
  const expected = ExpectedSchema.parse(readJson(path.join(dir, 'expected.json')))
  const pages = PageIndex.parse(readJson(path.join(dir, 'pages', 'index.json')))
  const probe = fs.existsSync(path.join(dir, 'probe.json')) ? ProbeBrand.parse(readJson(path.join(dir, 'probe.json'))) : {}
  const site = probe.site ?? pages[0]?.url ?? `https://${host}/`
  return { host, label: probe.brand ?? host, site, dir, expected, pages: pages.map(p => ({ url: p.url, file: p.file, status: p.status ?? null })) }
}

export interface Listing {
  fixtures: Fixture[]
  skipped: Array<{ host: string; reason: string }>
  invalid: Array<{ host: string; reason: string }>
}

const isMissing = (err: unknown) => (err as NodeJS.ErrnoException).code === 'ENOENT'
const describe = (err: unknown) => err instanceof z.ZodError ? `${err.issues[0]?.path.join('.')} ${err.issues[0]?.message}` : (err as Error).message.split(/\r?\n/)[0]

// A host folder without expected.json or pages/index.json is skipped with a
// reason (a half-written fixture stays visible); one that exists but does not
// parse is invalid and fails the run.
export function listFixtures(filter?: string): Listing {
  const hosts = fs.existsSync(GOLDEN_DIR) ? fs.readdirSync(GOLDEN_DIR, { withFileTypes: true }).filter(d => d.isDirectory() && d.name !== 'ai-cache').map(d => d.name) : []
  const ordered = hosts.filter(h => !filter || h.includes(filter)).sort((a, b) => orderIndex(a) - orderIndex(b) || a.localeCompare(b))
  const out: Listing = { fixtures: [], skipped: [], invalid: [] }
  for (const host of ordered) {
    try { out.fixtures.push(loadFixture(host)) } catch (err) {
      (isMissing(err) ? out.skipped : out.invalid).push({ host, reason: describe(err) })
    }
  }
  return out
}
