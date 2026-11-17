import { readdirSync, readFileSync, existsSync } from 'fs'
import { join } from 'path'
import { z } from 'zod'

// Signature interactions ported once to vanilla HTML/CSS/JS. The design director
// picks them by `suits`/`spectacle`/`needsPhotos`; the builder pastes `snippet`.

export const SectionKind = z.enum(['hero', 'proof', 'services', 'reviews', 'areas', 'about', 'gallery', 'contact', 'faq'])
export type SectionKind = z.infer<typeof SectionKind>

const Sel = z.string().min(1)
// One test step. `only` limits it to one motion mode when the behaviours differ.
export const TestStep = z.object({
  do: z.enum(['click', 'hover', 'focus', 'press', 'drag', 'scrollTo', 'scrollBy', 'scrollToEnd', 'wait', 'remember']).optional(),
  expect: z.enum(['attr', 'prop', 'text', 'visible', 'hidden', 'style', 'hasClass', 'count', 'cssvar', 'focused', 'changed', 'same']).optional(),
  sel: Sel.optional(),
  name: z.string().optional(),
  key: z.string().optional(),
  value: z.string().optional(),
  eq: z.number().optional(),
  gt: z.number().optional(),
  lt: z.number().optional(),
  dx: z.number().optional(),
  y: z.number().optional(),
  ms: z.number().optional(),
  align: z.enum(['start', 'center', 'end']).optional(),
  only: z.enum(['motion', 'reduced']).optional(),
}).strict()
export type TestStep = z.infer<typeof TestStep>

export const InteractionMeta = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  description: z.string().min(1),
  sourceUrl: z.string().url(),
  licence: z.string().min(1),
  suits: z.array(SectionKind).min(1),
  spectacle: z.boolean(),
  needsPhotos: z.boolean(),
  tokens: z.array(z.string().regex(/^--[a-z0-9-]+$/)).min(1),
  test: z.array(TestStep).min(1),
}).strict()
export type InteractionMeta = z.infer<typeof InteractionMeta>

export interface Interaction extends InteractionMeta { snippet: string; notes: string; dir: string }

export function loadInteractions(root: string = __dirname): Interaction[] {
  const dirs = readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('_'))
  return dirs.map((d) => {
    const dir = join(root, d.name)
    const meta = InteractionMeta.parse(JSON.parse(readFileSync(join(dir, 'interaction.json'), 'utf8')))
    const notesPath = join(dir, 'notes.txt')
    const notes = existsSync(notesPath) ? readFileSync(notesPath, 'utf8') : ''
    return { ...meta, snippet: readFileSync(join(dir, 'snippet.html'), 'utf8'), notes, dir }
  }).sort((a, b) => a.id.localeCompare(b.id))
}
