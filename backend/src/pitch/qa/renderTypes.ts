import { z } from 'zod'

// The contract between the measuring side (headless Chrome, local or the E3 render
// worker over HTTP) and the checks. The worker returns this JSON; it is parsed
// with RenderReport at the boundary.

export const WIDTHS = [320, 390, 600, 768, 900, 1024, 1180, 1440, 1920] as const
export const SCHEMES = ['light', 'dark'] as const
export const Scheme = z.enum(SCHEMES)
export type Scheme = z.infer<typeof Scheme>

const Hit = z.object({ selector: z.string(), value: z.number() }).strict()

// R4 layout probes. Every new field has a default so a worker that predates them still parses.
const Collision = z.object({ a: z.string(), b: z.string(), dx: z.number(), dy: z.number() }).strict()
const Hierarchy = z.object({ selector: z.string(), message: z.string() }).strict()
export const ScreenReport = z.object({
  width: z.number().int(),
  height: z.number().int(),
  // Share of the viewport covered by text lines, media and drawn figures (0..1).
  coverage: z.number(),
  // Tallest full-width run of viewport rows with no content, in px.
  maxGap: z.number(),
  // The largest image/svg/video of the hero section: where it sits relative to the fold.
  visual: z.object({ selector: z.string(), kind: z.string(), top: z.number(), height: z.number(), visibleShare: z.number() }).strict().nullable(),
  // The hero photo: its width as a share of the viewport, and whether text sits beside it.
  photo: z.object({ selector: z.string(), widthShare: z.number(), split: z.boolean(), naturalWidth: z.number() }).strict().nullable(),
  strip: z.object({ selector: z.string(), words: z.number() }).strict().nullable(),
}).strict()
export type ScreenReport = z.infer<typeof ScreenReport>

export const CellReport = z.object({
  width: z.number().int(),
  scheme: Scheme,
  overflowPx: z.number(),
  overflowCulprits: z.array(z.string()),
  // value = the smaller side in px
  tapFails: z.array(Hit),
  // value = the contrast ratio
  contrastFails: z.array(Hit),
  minContrast: z.number(),
  h1: z.object({ count: z.number().int(), aboveFold: z.boolean() }).strict(),
  brokenImages: z.array(z.string()),
  collisions: z.array(Collision).default([]),
  // Empty space after the last content element, and what the nesting padding explains.
  tail: z.object({ px: z.number(), allow: z.number() }).strict().default({ px: 0, allow: 0 }),
  hierarchy: z.array(Hierarchy).default([]),
}).strict()
export type CellReport = z.infer<typeof CellReport>

const Problems = z.object({ selector: z.string(), problems: z.array(z.string()) }).strict()

export const RenderReport = z.object({
  cells: z.array(CellReport),
  pageErrors: z.array(z.object({ kind: z.enum(['exception', 'console']), message: z.string(), width: z.number().int().optional(), scheme: Scheme.optional() }).strict()),
  resourceErrors: z.array(z.string()),
  fontErrors: z.array(z.string()),
  forms: z.array(Problems),
  // untestable: a test step could not find its element (the page changed the snippet), so it is advisory.
  interactions: z.array(z.object({ id: z.string(), problems: z.array(z.string()), untestable: z.boolean() }).strict()),
  screens: z.array(ScreenReport).default([]),
  // The tail measured the way a visitor sees the page: motion on, scrolled through once.
  motionTail: z.object({ px: z.number(), allow: z.number() }).strict().nullable().default(null),
  ms: z.number(),
}).strict()
export type RenderReport = z.infer<typeof RenderReport>

// fullPage: the whole document from the top at this width (the viewport keeps its height, so vh units stay honest).
// scrollTo: the viewport scrolled to the middle or the end of the page before the capture.
export interface ShotOptions { width: number; height: number; scheme?: Scheme; fullPage?: boolean; scrollTo?: 'mid' | 'end' }
export interface Shot { mediaType: 'image/png'; base64: string }

export interface Renderer {
  render(html: string): Promise<RenderReport>
  // Optional so existing renderers (and the E3 worker until it has one) keep working:
  // the vision review needs it and is skipped without it.
  screenshot?(html: string, opts: ShotOptions): Promise<Shot>
}
