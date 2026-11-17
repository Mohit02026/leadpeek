import { z } from 'zod'
import { Extraction } from '../types'

// What the extraction model answers: a scan first, then the Extraction. With
// schema-constrained output the properties come out in this order, so the scan
// is written before the items it justifies (quote-first grounding). The scan is
// code-checked in scan.ts and then discarded; only Extraction travels on.

export const SCAN_KINDS = ['service', 'area', 'hours', 'review'] as const
export const SCAN_BLOCKS = ['main', 'nav', 'header', 'footer', 'meta'] as const

export const ScanEntry = z.object({
  kind: z.enum(SCAN_KINDS),
  candidate: z.string().min(1).describe('service name, place, the hours line, or the review author'),
  url: z.string().url().describe('url from the PAGE line of the page the block is on'),
  block: z.enum(SCAN_BLOCKS).describe('label of the block the candidate came from'),
  source: z.string().min(1).describe('the block text the candidate was read from, copied exactly (a short stretch is enough)'),
  keep: z.boolean().describe('true when the candidate becomes an item below, false when it is rejected'),
  why: z.string().describe('at most 12 words: the rule that kept or rejected it'),
}).strict()
export type ScanEntry = z.infer<typeof ScanEntry>

export const ExtractAnswer = z.object({ scan: z.array(ScanEntry), ...Extraction.shape }).strict()
export type ExtractAnswer = z.infer<typeof ExtractAnswer>
