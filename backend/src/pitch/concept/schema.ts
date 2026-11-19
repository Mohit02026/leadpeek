import { z } from 'zod'
import { SectionKind } from '../types'
import { DIMENSIONS } from './competitors/pattern'

// The concept brief: the one idea of the page, written before any layout is chosen. The model fills it;
// validate.ts checks every binding against Facts, the photos and the client's brand anchors.

export const QUALITY = ['quiet-luxury', 'editorial', 'clinical-premium', 'warm-craft', 'bold-modern', 'plain-trade'] as const
export const ENERGY = ['still', 'calm', 'lively'] as const
export const ANCHOR_NAMES = ['ground', 'text', 'action', 'accent', 'typeface', 'wordmark', 'photoTreatment'] as const

export const BodyKind = SectionKind.exclude(['header', 'footer'])

export const ConceptSection = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  kind: BodyKind,
  purpose: z.string().min(15),
  facts: z.array(z.string()).min(1).max(12),
  photo: z.string().nullable(),
  layoutFamily: z.string(),
  note: z.string().min(40),
}).strict()
export type ConceptSection = z.infer<typeof ConceptSection>

export const Departure = z.object({ anchor: z.enum(ANCHOR_NAMES), reason: z.string().min(15) }).strict()

// Added by the design-knowledge variants (optional, so a base concept still parses): the Design Read, the five dials
// with their consequences, the one memorable moment, the generic version the plan avoids, and how it differs from rivals.
const Dial = z.object({ value: z.number().int().min(1).max(10), consequence: z.string().min(15) }).strict()
export const DesignRead = z.object({
  audience: z.string().min(10),
  visualLanguage: z.string().min(12),
  mode: z.enum(['redesign-preserve', 'redesign-overhaul']),
  recipe: z.string().nullable(),
  recipeAdaptation: z.string().nullable(),
  dials: z.object({ variance: Dial, motion: Dial, density: Dial, assets: Dial, fidelity: Dial }).strict(),
}).strict()
export type DesignRead = z.infer<typeof DesignRead>

export const DiffersFrom = z.object({ competitor: z.string().min(2), dimensions: z.array(z.enum(DIMENSIONS)).min(2), how: z.string().min(15) }).strict()

export const ConceptBrief = z.object({
  instantImpression: z.string().min(15),
  quality: z.enum(QUALITY),
  energy: z.enum(ENERGY),
  tone: z.array(z.string().min(2)).min(1).max(3),
  concept: z.string().min(30),
  ground: z.enum(['light', 'dark']),
  accentUse: z.enum(['actions-only', 'highlights', 'none']),
  typeCharacter: z.enum(['serif', 'sans']),
  fontPair: z.array(z.string()).min(1).max(2),
  wordmark: z.enum(['logo-image', 'text']),
  heroArchetype: z.string(),
  sections: z.array(ConceptSection).min(4).max(6),
  signature: z.array(z.string()).max(3),
  departures: z.array(Departure),
  designRead: DesignRead.optional(),
  memorableMoment: z.string().min(20).optional(),
  memorableSection: z.string().optional(),
  genericVersion: z.string().min(30).optional(),
  howThisDiffers: z.string().min(30).optional(),
  differsFrom: z.array(DiffersFrom).optional(),
  layoutMoves: z.array(z.string().min(15)).min(1).max(5).optional(),
}).strict()
export type ConceptBrief = z.infer<typeof ConceptBrief>
