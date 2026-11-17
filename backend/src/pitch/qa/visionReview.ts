import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { HandoffPending, json } from '../../ai/pitchJson'
import type { JsonOptions } from '../../ai/pitchJson'
import type { ImageInput } from '../../ai/pitchTransport'
import type { DesignBrief, EvalFailure } from '../types'
import { fail } from './context'
import type { Renderer, Shot } from './renderTypes'
import { REVIEW_SYSTEM, reviewUser } from './visionPrompt'

// Card R4: advisory vision review of the first screen. The strong model gets screenshots of
// the page at 1440x900 and 390x844 plus the chosen reference screenshots and returns a
// structured verdict; its fixes become EvalFailures for the repair. Gating is narrow:
// only overlap, empty and scale findings block, the rest is advice.

export const STAGE = 'review'

const Finding = z.object({ region: z.string().min(1), what: z.string().min(1) }).strict()
const Fix = z.object({
  kind: z.enum(['overlap', 'empty', 'scale', 'crop', 'reference']),
  selectorHint: z.string().min(1),
  change: z.string().min(1),
}).strict()

export const VisionVerdict = z.object({
  referenceMoveVisible: z.object({ visible: z.boolean(), evidence: z.string() }).strict(),
  overlaps: z.array(Finding),
  emptyAreas: z.array(Finding),
  outOfScale: z.array(Finding),
  awkwardCrops: z.array(Finding),
  verdict: z.enum(['pass', 'fix', 'fail']),
  fixes: z.array(Fix),
}).strict()
export type VisionVerdict = z.infer<typeof VisionVerdict>
type Kind = z.infer<typeof Fix>['kind']

export interface VisionOptions { json?: JsonOptions; repoRoot?: string }

const SCREENS = [{ width: 1440, height: 900 }, { width: 390, height: 844 }] as const
const BLOCKING: ReadonlySet<Kind> = new Set<Kind>(['overlap', 'empty', 'scale'])
const MAX_IMAGE_BYTES = 4_500_000
const ROOT = path.resolve(__dirname, '../../../..')

const RefFile = z.object({ id: z.string(), name: z.string(), screenshot: z.string().optional() }).passthrough()

interface Ref { id: string; name: string; image: ImageInput }

// Chosen reference screenshots, from the brief's reference ids. A missing or oversized file is skipped.
export function referenceShots(brief: DesignBrief | undefined, root = ROOT): Ref[] {
  const out: Ref[] = []
  for (const r of brief?.references ?? []) {
    try {
      const meta = RefFile.parse(JSON.parse(fs.readFileSync(path.join(root, 'backend/src/pitch/references', `${r.id}.json`), 'utf8')))
      const file = meta.screenshot ? path.join(root, meta.screenshot) : ''
      if (!file || !fs.existsSync(file) || fs.statSync(file).size > MAX_IMAGE_BYTES) continue
      out.push({ id: meta.id, name: meta.name, image: { mediaType: 'image/png', base64: fs.readFileSync(file).toString('base64') } })
    } catch { /* a reference without a usable screenshot is left out */ }
  }
  return out
}

const asImage = (s: Shot): ImageInput => ({ mediaType: s.mediaType, base64: s.base64 })

export async function reviewPage(html: string, renderer: Renderer, brief: DesignBrief | undefined, opts: VisionOptions = {}): Promise<VisionVerdict> {
  if (!renderer.screenshot) throw new Error('the renderer has no screenshot method')
  const shots: ImageInput[] = []
  for (const s of SCREENS) shots.push(asImage(await renderer.screenshot(html, s)))
  const refs = referenceShots(brief, opts.repoRoot)
  const hero = brief?.sections.find(s => s.kind === 'hero')
  const user = reviewUser({
    referenceMove: hero?.referenceMove ?? 'none named',
    heroPattern: brief?.heroPattern ?? 'not stated',
    references: refs.map(r => ({ id: r.id, name: r.name })),
  })
  return json(STAGE, REVIEW_SYSTEM, user, VisionVerdict, [...shots, ...refs.map(r => r.image)], opts.json)
}

const at = (kind: Kind): { check: string; sev: EvalFailure['severity'] } => ({ check: `vision-${kind}`, sev: BLOCKING.has(kind) ? 'block' : 'warn' })

const FINDINGS: Array<[Exclude<keyof VisionVerdict, 'verdict' | 'fixes' | 'referenceMoveVisible'>, Kind]> = [
  ['overlaps', 'overlap'], ['emptyAreas', 'empty'], ['outOfScale', 'scale'], ['awkwardCrops', 'crop'],
]

// Fixes are the actionable part; a finding with no fix of its kind still gets one failure.
export function verdictFailures(v: VisionVerdict): EvalFailure[] {
  const out = v.fixes.map(f => fail(at(f.kind).check, at(f.kind).sev, `${f.change} (vision review)`, { selector: f.selectorHint }))
  for (const [key, kind] of FINDINGS) {
    const first = v[key][0]
    if (first && !v.fixes.some(f => f.kind === kind)) out.push(fail(at(kind).check, at(kind).sev, `${first.what}, ${first.region} (vision review)`))
  }
  if (!v.referenceMoveVisible.visible) out.push(fail('vision-reference', 'warn', `the reference move is not visible: ${v.referenceMoveVisible.evidence} (vision review)`))
  if (v.verdict === 'fail') out.push(fail('vision-fail', 'block', 'the vision review judged the first screen unusable (vision review)'))
  return out
}

// Pending handoffs propagate so a resumable run can stop; any other error is advisory.
export async function visionFailures(html: string, renderer: Renderer, brief: DesignBrief | undefined, opts: VisionOptions): Promise<EvalFailure[]> {
  try {
    return verdictFailures(await reviewPage(html, renderer, brief, opts))
  } catch (e) {
    if (e instanceof HandoffPending) throw e
    return [fail('vision-error', 'warn', `vision review skipped: ${(e as Error).message}`)]
  }
}
