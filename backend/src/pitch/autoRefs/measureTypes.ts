import { z } from 'zod'

// The .measure.json written by scripts/captureReference.ts, read leniently: a reference that
// loaded oddly still parses (empty lists), and the derivation decides whether it is usable.

const Row = z.object({ k: z.string(), n: z.number(), share: z.number() }).passthrough()
const Rows = z.array(Row).default([])

export const Measure = z.object({
  id: z.string(),
  url: z.string(),
  title: z.string().default(''),
  capturedAt: z.string().default(''),
  blocked: z.string().optional(),
  loadedInTime: z.boolean().default(true),
  docHeight: z.number().default(0),
  type: z.object({ families: Rows, sizes: Rows, weights: Rows, uppercaseShare: z.number().default(0) }).passthrough().default({}),
  textColors: Rows,
  textEdges: Rows,
  layout: z.object({ maxWidths: Rows, rowColumns: Rows, sectionPaddings: Rows, gaps: Rows, verticalGaps: Rows }).passthrough().default({}),
  radius: z.object({ button: Rows, input: Rows, image: Rows, card: Rows }).passthrough().default({}),
  detail: z.object({
    cardShadows: z.number().default(0), cardBorders: z.number().default(0), largeImages: z.number().default(0),
    animatedElements: z.number().default(0), libs: z.array(z.string()).default([]), videos: z.number().default(0), canvases: z.number().default(0),
  }).passthrough().default({}),
  colors: z.object({ page: Rows, fold: Rows }).passthrough().default({}),
  heroMedia: z.object({ share: z.number(), left: z.number(), right: z.number() }).optional(),
  nav: z.object({ linksInTopBar: z.number().default(0), menuButton: z.boolean().default(false), stickyOnScroll: z.boolean().nullable().default(null) }).passthrough().default({}),
  h1: z.object({ size: z.string().optional(), left: z.number().default(0), width: z.number().default(0), top: z.number().default(0) }).passthrough().nullable().default(null),
}).passthrough()
export type Measure = z.infer<typeof Measure>
export type Row = z.infer<typeof Row>
