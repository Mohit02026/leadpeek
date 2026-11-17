import fs from 'node:fs'
import path from 'node:path'
import { Teardown } from '../pitch/types'

// Usage: npx ts-node --transpile-only src/scripts/validateReferences.ts
// Validates every pitch/references/*.json against Teardown, checks the tag
// vocabulary, and prints coverage per golden-set trade group. Exit 1 on any
// invalid file, unknown tag, or a group below 3 references / 3 without photos.
//
// Tag convention (types.ts has no field for it, so it lives in `trades`):
// plain tags are the client trades a reference suits; one `origin:<sector>`
// tag says what the reference itself is. Origin outside the local-service
// trades counts as "outside trade" for the director's at-least-one rule.

const DIR = path.join(__dirname, '..', 'pitch', 'references')
const REPO = path.join(__dirname, '..', '..', '..')

export const GROUPS: Record<string, string[]> = {
  'electrician/plumber/painter': ['electrician', 'plumber', 'painter'],
  'chiropractor/massage/spa': ['chiropractor', 'massage', 'spa'],
  photographer: ['photographer'],
  'event-planner': ['event-planner'],
}
export const TRADES = Object.values(GROUPS).flat()
export const MOODS = ['bold', 'playful', 'calm', 'warm', 'editorial', 'technical', 'minimal', 'luxurious', 'honest', 'natural', 'clinical', 'graphic']
// Origins that are themselves local-service trades; anything else is outside.
const LOCAL_ORIGINS = ['origin:trade-service', 'origin:wellness-clinic', 'origin:photo-studio', 'origin:event-studio']

interface Entry { file: string; ref: Teardown }

function load(): { entries: Entry[]; errors: string[] } {
  const entries: Entry[] = []
  const errors: string[] = []
  for (const file of fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).sort()) {
    const parsed = Teardown.safeParse(JSON.parse(fs.readFileSync(path.join(DIR, file), 'utf8')))
    if (!parsed.success) {
      errors.push(`${file}: ${parsed.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`)
      continue
    }
    entries.push({ file, ref: parsed.data })
  }
  return { entries, errors }
}

function lint({ file, ref }: Entry): string[] {
  const out: string[] = []
  if (`${ref.id}.json` !== file) out.push(`${file}: id ${ref.id} does not match file name`)
  if (!fs.existsSync(path.join(REPO, ref.screenshot))) out.push(`${file}: screenshot missing at ${ref.screenshot}`)
  const origins = ref.trades.filter((t) => t.startsWith('origin:'))
  if (origins.length !== 1) out.push(`${file}: needs exactly one origin:<sector> tag`)
  ref.trades.filter((t) => !t.startsWith('origin:') && !TRADES.includes(t)).forEach((t) => out.push(`${file}: unknown trade tag ${t}`))
  ref.moods.filter((m) => !MOODS.includes(m)).forEach((m) => out.push(`${file}: unknown mood ${m}`))
  const share = ref.palette.reduce((s, p) => s + p.share, 0)
  if (share > 1.01) out.push(`${file}: palette shares sum to ${share.toFixed(2)}`)
  return out
}

const isOutside = (ref: Teardown) => !ref.trades.some((t) => LOCAL_ORIGINS.includes(t))

function coverage(entries: Entry[]): string[] {
  const rows = ['group                         refs  no-photo  outside', '-----------------------------------------------------']
  const problems: string[] = []
  for (const [group, tags] of Object.entries(GROUPS)) {
    const fit = entries.filter((e) => e.ref.trades.some((t) => tags.includes(t)))
    const noPhoto = fit.filter((e) => !e.ref.needsPhotos).length
    rows.push(`${group.padEnd(30)}${String(fit.length).padStart(4)}${String(noPhoto).padStart(10)}${String(fit.filter((e) => isOutside(e.ref)).length).padStart(9)}`)
    if (fit.length < 3 || noPhoto < 3) problems.push(`${group}: ${fit.length} refs, ${noPhoto} without photos (need 3 and 3)`)
  }
  const outside = entries.filter((e) => isOutside(e.ref)).length
  rows.push(`total ${entries.length}, no-photo ${entries.filter((e) => !e.ref.needsPhotos).length}, outside local-service trades ${outside} (need >= ${Math.ceil(entries.length / 3)})`)
  if (outside * 3 < entries.length) problems.push('fewer than a third of references are from outside local-service trades')
  return [...rows, ...problems.map((p) => `FAIL ${p}`)]
}

function main(): void {
  const { entries, errors } = load()
  const lints = entries.flatMap(lint)
  for (const e of entries) {
    process.stdout.write(`ok   ${e.ref.id.padEnd(22)} photos:${e.ref.needsPhotos ? 'yes' : 'no '} ${e.ref.trades.join(',')}\n`)
  }
  ;[...errors, ...lints].forEach((m) => process.stdout.write(`FAIL ${m}\n`))
  const table = coverage(entries)
  process.stdout.write(`\n${table.join('\n')}\n`)
  process.exit(errors.length || lints.length || table.some((l) => l.startsWith('FAIL')) ? 1 : 0)
}

main()
